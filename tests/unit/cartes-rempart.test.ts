// Chemin de ronde (tools/maps/crete.mjs, pavillons.mjs) : profil roulant, pied du mur, pose des tours, passage dégagé
// sous l'arche, parapet continu ; et ce que la scène en tire (modèles, climat, balises posées sur les créneaux).
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { CLIMATS } from '../../src/data/climats.ts';
import { REGLAGES_VIRAGES } from '../../src/data/virages.ts';
import { createPose, createRail } from '../../src/drive/rail.ts';
import { Chevrons } from '../../src/drive/scene/chevrons.ts';
import { teteLampe } from '../../src/drive/scene/decor.ts';
import { createNightUniforms } from '../../src/drive/scene/materiaux.ts';
import { LANTERNE_PAPIER, lanternePapierGeometry } from '../../src/drive/scene/mobilier.ts';
import { pavillon } from '../../tools/maps/pavillons.mjs';
import { Assembleur } from '../../tools/maps/maillage.mjs';
import { batirRempart, piedDuMur, placerTours, profilRoulant, REMPART, rempartLointain, tourDeGuet, UV_REMPART } from '../../tools/maps/crete.mjs';
import { Volumes } from '../../tools/maps/volumes.mjs';
import { departsBouches } from '../../tools/maps/check.mjs';

const points = (m: { pos: number[] }) => Array.from({ length: m.pos.length / 3 }, (_, i) => m.pos.slice(3 * i, 3 * i + 3) as [number, number, number]);

describe('profil roulant', () => {
  it('ramène une crête en dents de scie sous la pente voulue, sans la quitter', () => {
    const s = Array.from({ length: 1200 }, (_, i) => i);
    const h = s.map((x) => 40 * Math.sin(x / 45) + 0.05 * x);
    const y = profilRoulant(h, s, 0.13, 45);
    const pentes = s.slice(20).map((x) => Math.abs((y[x] ?? 0) - (y[x - 20] ?? 0)) / 20);
    expect(Math.max(...pentes)).toBeLessThanOrEqual(0.14);
    expect(Math.min(...y)).toBeGreaterThanOrEqual(Math.min(...h));
    expect(Math.max(...y)).toBeLessThanOrEqual(Math.max(...h));
  });

  it('un pied de mur reste entre 6 et 25 m sous la chaussée au droit du parapet', () => {
    for (const naturel of [-200, 60, 99, 200]) {
      const y = piedDuMur(0, 100, naturel, 6.5);
      expect(100 - y).toBeGreaterThanOrEqual(6.5);
      expect(100 - y).toBeLessThanOrEqual(25);
    }
  });
});

describe('tours de guet', () => {
  it('une tous les 250 à 400 m, jamais dans un virage serré, avec ses ruines et ses pavillons', () => {
    // Un virage de 20 m de rayon tous les 330 m, pile là où le pas régulier poserait une tour.
    const R = Array.from({ length: 2000 }, (_, i) => (Math.abs(((i * 2 - 160 + 165) % 330) - 165) < 20 ? 20 : 5000));
    const tours = placerTours(R, 2, { pas: 330, marge: 160, ruines: [3], pavillons: 4 });
    expect(tours.length).toBeGreaterThanOrEqual(10);
    tours.forEach((t, k) => {
      expect(R[t.s / 2]).toBe(5000);
      if (k > 0) expect(Math.abs(t.s - tours[k - 1]!.s - 330)).toBeLessThanOrEqual(190);
    });
    expect(tours[3]?.genre).toBe('ruine');
    expect(tours[1]?.genre).toBe('pavillon');
  });

  it.each(['creneaux', 'pavillon', 'ruine'] as const)('tour « %s » : 9 m de large et 5,5 m de haut libres sous l’arche', (genre) => {
    const m = new Volumes();
    tourDeGuet(m, (a: number, b: number, y: number) => [a, y, b], { y: 0, pente: 0, passage: 4.85, demi: 7.2, bas: -9, genre });
    expect(m.triangles).toBeGreaterThan(40);
    const sous = points(m).filter(([, y, z]) => Math.abs(z) < 4.5 && y > 0.05 && y < 5);
    expect(sous).toEqual([]);
    // À la clé, au milieu de la route.
    expect(Math.min(...points(m).filter(([, y, z]) => Math.abs(z) < 0.5 && y > 0.05).map(([, y]) => y))).toBeGreaterThanOrEqual(5.5);
  });
});

describe('mur', () => {
  it('parapet continu des deux côtés, à la hauteur d’un obstacle franc, et lanternes tous les 12 à 15 m', () => {
    const profils = Array.from({ length: 51 }, (_, i) => ({ p: [0, 100, -4 * i], n: [1, 0], e: 4.85, y: 100 }));
    const m = new Volumes();
    const lanternes: number[][] = [];
    const bilan = batirRempart({
      profils, corde: 4, tours: [], herbe: [], pied: () => 91, maille: () => m,
      poser: (nature: string, _s: number, x: number, y: number, z: number) => nature === 'lampadaire' && lanternes.push([x, y, z]),
    } as unknown as Parameters<typeof batirRempart>[0]);
    expect(bilan.lanternes).toBe(lanternes.length);
    for (const cote of [-1, 1]) {
      const face = points(m).filter(([x, y, z]) => Math.abs(x - cote * 4.85) < 0.01 && Math.abs(y - 100 - REMPART.plein) < 0.01 && z <= 0 && z >= -200);
      // Un joint du parapet au moins tous les 4 m : aucun trou où passer.
      const zs = [...new Set(face.map(([, , z]) => Math.round(z)))].sort((a, b) => a - b);
      zs.slice(1).forEach((z, k) => expect(z - zs[k]!).toBeLessThanOrEqual(4));
      const l = lanternes.filter(([x]) => Math.sign(x ?? 0) === cote).map(([, , z]) => -(z ?? 0)).sort((a, b) => a - b);
      l.slice(1).forEach((z, k) => expect(Math.round(z - l[k]!)).toBeGreaterThanOrEqual(12));
      l.slice(1).forEach((z, k) => expect(Math.round(z - l[k]!)).toBeLessThanOrEqual(15));
    }
    expect(Math.max(...points(m).filter(([, , z]) => z < -20 && z > -180).map(([, y]) => y))).toBeCloseTo(100 + REMPART.haut, 1);
  });

  it('aucune brèche au ras d’une tour, même quand son bord tombe entre deux profils', () => {
    const profils = Array.from({ length: 51 }, (_, i) => ({ p: [0, 100, -4 * i], n: [1, 0], e: 4.85, y: 100 }));
    const m = new Volumes();
    // Tour de 95,5 à 106,5 m : ses deux bords sont au milieu d'un segment de 4 m.
    batirRempart({ profils, corde: 4, tours: [{ s: 101, genre: 'creneaux' }], herbe: [], pied: () => 91, maille: () => m, poser: () => {} } as unknown as Parameters<typeof batirRempart>[0]);
    const p = points(m);
    /** Triangles verticaux à moins de 5 m de l'axe qui arrêtent un rayon parti de l'axe, à 50 cm du sol. */
    const arrete = (cote: number, z: number) => {
      for (let t = 0; t < m.idx.length; t += 3) {
        const [a = [], b = [], c = []]: number[][] = [0, 1, 2].map((k) => p[m.idx[t + k]!]!);
        if ([a, b, c].some(([x]) => x! * cote < 4.8 || x! * cote > 5)) continue;
        const aire = (q: number[], r: number[], s: number[]) => (r[2]! - q[2]!) * (s[1]! - q[1]!) - (s[2]! - q[2]!) * (r[1]! - q[1]!);
        const o = [0, 100.5, z];
        const signes = [aire(a, b, o), aire(b, c, o), aire(c, a, o)];
        if (Math.abs(aire(a, b, c)) > 1e-6 && (signes.every((v) => v >= -1e-9) || signes.every((v) => v <= 1e-9))) return true;
      }
      return false;
    };
    for (const cote of [-1, 1]) for (let z = -80.3; z > -122; z -= 0.5) expect(arrete(cote, z), `brèche à ${-z} m`).toBe(true);
  });

  it('le mur lointain descend jusqu’au relief, sans jamais flotter', () => {
    const profils = Array.from({ length: 51 }, (_, i) => ({ i, s: i, p: [0, 100, -4 * i], n: [1, 0], hw: 4.5, e: 4.85, y: 100, ye: 100 }));
    const sol = (_x: number, z: number) => 60 + 0.1 * z;
    const m = rempartLointain(new Assembleur(), profils, 4, [{ s: 100, genre: 'creneaux' }], sol);
    const pieds = new Map<string, number>();
    points(m).forEach(([x, y, z]) => pieds.set(`${x.toFixed(2)}|${z.toFixed(2)}`, Math.min(y, pieds.get(`${x.toFixed(2)}|${z.toFixed(2)}`) ?? Infinity)));
    for (const [k, y] of pieds) expect(y).toBeLessThanOrEqual(sol(0, Number(k.split('|')[1])) - 1.9);
    // Le socle a la matière du versant ; la pierre, elle, s'arrête à 13 m sous la chaussée.
    points(m).forEach(([, y], i) => m.uv![2 * i] === UV_REMPART && expect(y).toBeGreaterThanOrEqual(87));
  });

  it('un pavillon se dessine, toit relevé compris', () => {
    const m = new Volumes();
    pavillon(m, (a: number, b: number, y: number) => [a, y, b], { y: 10, a: 5, b: 4, h: 3, tuiles: '#3a3f3c', murs: '#7c2a1c' });
    expect(m.triangles).toBeGreaterThan(20);
    expect(m.pos.every(Number.isFinite)).toBe(true);
  });
});

describe('scène du chemin de ronde', () => {
  it('la lumière tombe de la tête de la lanterne dessinée', () => {
    const tete = teteLampe({ modeles: { lampadaire: 'papier' } });
    expect(tete).toBe(LANTERNE_PAPIER);
    const g = lanternePapierGeometry();
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeGreaterThan(tete.height);
    expect(g.boundingBox!.max.z).toBeGreaterThan(tete.reach);
    g.dispose();
  });

  it('forêt d’automne et brume basse', () => {
    expect(CLIMATS.cretes.automne).toBe(true);
    expect(CLIMATS.cretes.creux).toBeGreaterThan(6);
  });

  const fichier = 'public/assets/maps/grande-muraille/route.json';
  it.runIf(existsSync(fichier))('la voiture bute contre le parapet qu’on voit, jamais contre une paroi invisible', () => {
    const route = JSON.parse(readFileSync(fichier, 'utf8')) as MapRoute;
    const rail = createRail(route);
    for (let s = 0; s <= route.length; s += 1) {
      const p = rail.poseAt(s, createPose());
      const face = p.rive! + REMPART.caniveau;
      for (const libre of [p.libreGauche!, p.libreDroite!]) expect(face - p.width / 2 - libre, `à ${s} m`).toBeLessThanOrEqual(0.45);
    }
  });

  it.runIf(existsSync(fichier))('des panneaux aux seuls virages serrés, dressés sur les créneaux', () => {
    const rail = createRail(JSON.parse(readFileSync(fichier, 'utf8')) as MapRoute);
    const poses = (hausse: number) => {
      const c = new Chevrons(createNightUniforms(), rail, undefined, REGLAGES_VIRAGES, true, hausse);
      const n = c.plan.count;
      c.dispose();
      return n;
    };
    expect(poses(1.2)).toBeGreaterThan(0);
    expect(poses(1.2)).toBeLessThan(poses(0) / 2);
  });
});

it('au départ, rien entre le véhicule et la caméra : une porte derrière la ligne est vue, ouverte ou trop loin elle passe', () => {
  const rail = Array.from({ length: 60 }, (_, i) => [i * 2, 0, 0]).flat();
  const route = (at: number, loop = false) => ({ rail, step: 2, loop, starts: [{ id: 'essai', at }] });
  // Une porte de 8 m de large et 6 m de haut, en travers à 5,7 m derrière le début de la route.
  const porte = (role: string) => [{ role, positions: Float64Array.from([-5.7, 0, -4, -5.7, 0, 4, -5.7, 6, 4, -5.7, 6, -4]), index: Uint16Array.from([0, 1, 2, 0, 2, 3]) }];
  expect(departsBouches(route(0), porte('pierre'))).toHaveLength(1);
  expect(departsBouches(route(20), porte('pierre'))).toEqual([]);
  expect(departsBouches(route(0), porte('terrain'))).toEqual([]);
  expect(departsBouches(route(0), [])).toEqual([]);
});
