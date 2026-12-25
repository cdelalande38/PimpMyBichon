// Ville de marbre au bord d'un fleuve : colonnettes et tour penchée (tools/maps/galeries.mjs), enceinte de la donnée
// (murailles.mjs), rive avancée (rives.mjs), gazon éclairé (pelouses.mjs), parapets de pont à l'endroit (arches.mjs).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pencher, rangDeColonnes } from '../../tools/maps/galeries.mjs';
import { batirMurailles } from '../../tools/maps/murailles.mjs';
import { distanceContour, eclairerPelouses } from '../../tools/maps/pelouses.mjs';
import { batirImmeubles } from '../../tools/maps/immeubles.mjs';
import { preparerQuais, tracerQuais } from '../../tools/maps/quais.mjs';
import { avancerRives, refleterFacades } from '../../tools/maps/rives.mjs';
import { retrait, STYLES, Volumes } from '../../tools/maps/volumes.mjs';
import { Assembleur } from '../../tools/maps/maillage.mjs';
import { createRoleMaterials, createNightUniforms } from '../../src/drive/scene/materiaux.ts';

const axe = (m: { pos: number[] }, k: number) => m.pos.filter((_, i) => i % 3 === k);

describe('colonnettes et tour penchée', () => {
  it('ferme un anneau de colonnettes sans dépasser sa hauteur ni son rayon', () => {
    const m = new Volumes();
    rangDeColonnes(m, (u, v) => [u, v], 10, { anneau: [0, 0, 7, 12], de: 1, a: 6, r: 0.2 }, {});
    expect(Math.min(...axe(m, 1))).toBeCloseTo(11, 5);
    expect(Math.max(...axe(m, 1))).toBeCloseTo(16, 5);
    expect(Math.max(...axe(m, 0))).toBeLessThan(7.5);
  });

  it('penche d’un angle juste, vers le cap demandé, autour du pied', () => {
    const m = new Volumes();
    m.s(0, 0, 0, 0, 0);
    m.s(0, 50, 0, 0, 0);
    pencher(m, [0, 0, 0], 4, 180);
    const [x = 0, y = 0, z = 0] = m.pos.slice(3);
    expect(m.pos.slice(0, 3).every((v) => Math.abs(v) < 1e-9)).toBe(true);
    expect((Math.atan2(z, y) * 180) / Math.PI).toBeCloseTo(4, 5);
    expect(Math.abs(x)).toBeLessThan(1e-6);
  });
});

describe('enceinte', () => {
  it('garde les hauts murs, ignore les murets et s’ouvre sur la route', () => {
    const murs = [{ t: 1, h: 11, p: [0, 0, 200, 0] }, { t: 1, h: 1.2, p: [0, 50, 200, 50] }];
    const c = (emprise: (x: number) => number) => ({ sol: () => 0, emprise, distance: () => 20 });
    const plein = batirMurailles(murs, { min: 8 }, c(() => 20));
    const ouvert = batirMurailles(murs, { min: 8 }, c((x) => Math.abs(x - 100) - 8));
    expect(plein.objets).toHaveLength(1);
    expect(Math.max(...axe(plein.objets[0]!.maille, 1))).toBeCloseTo(12.3, 1);
    expect(ouvert.emprises.length).toBeLessThan(plein.emprises.length);
    expect(ouvert.emprises.every((e) => e.every(([x = 0]) => Math.abs(x - 100) > 8))).toBe(true);
  });
});

describe('rive et gazon', () => {
  it('avance l’eau jusqu’à la promenade, jamais au-delà, et laisse la rive loin de la route', () => {
    const eau = [[0, 0], [300, 0], [300, 80], [0, 80]];
    // Trottoir à z = −12 ; rien à moins de 40 m de l'autre rive.
    const libre = (_: number, z: number) => (z > 28 ? Infinity : z + 12);
    const an = avancerRives(eau, libre, 4);
    const z = an.map((p) => p[1] ?? 0);
    expect(Math.min(...z)).toBeGreaterThanOrEqual(-8.001);
    expect(Math.min(...z)).toBeLessThan(-7);
    expect(Math.max(...z)).toBeCloseTo(80, 5);
  });

  it('éclaire l’herbe au pied des monuments plus que loin d’eux, et rien hors de la pelouse', () => {
    const pre = [[0, 0], [100, 0], [100, 100], [0, 100]];
    expect(distanceContour(50, 50, pre)).toBe(0);
    expect(distanceContour(110, 50, pre)).toBeCloseTo(10, 5);
    const m = new Assembleur();
    for (const x of [12, 90, 150]) m.sommet(x, 0, 10);
    eclairerPelouses([new Map([['terrain' as const, m]])], [pre], [[[5, 5], [10, 5], [10, 15], [5, 15]]]);
    const [pied = 0, loin = 0, dehors = 0] = [1, 5, 9].map((i) => m.rebond?.[i] ?? -1);
    expect(pied).toBeGreaterThan(loin * 2);
    expect(loin).toBeGreaterThan(0);
    expect(dehors).toBe(0);
  });
});

describe('dallage', () => {
  it('ne couvre que les portions pavées quand la carte en déclare', () => {
    const defines = (paves?: Array<[number, number]>) => createRoleMaterials(createNightUniforms(), false, false, { modeles: { chaussee: 'dalles' }, ...(paves ? { paves } : {}) }).get('chaussee')?.defines ?? {};
    expect(defines()).toMatchObject({ PMB_DALLES: 'true' });
    expect(defines()).not.toHaveProperty('PMB_DALLES_BLONDES');
    expect(defines([[0, 560]])).toHaveProperty('PMB_DALLES_BLONDES');
    expect(defines([[0, 560]]).PMB_DALLES).toContain('560');
    expect(defines([[0, 560]])).not.toHaveProperty('PMB_PAVES');
  });
});

describe('quais et façades au bord de l’eau', () => {
  const carre = (x: number, z: number, c: number) => [[x, z], [x + c, z], [x + c, z + c], [x, z + c]];

  it('couche sur l’eau la façade qui la regarde, ni les autres côtés ni le second rang', () => {
    const lus: Array<[number, number, number, string]> = [];
    const im = (z: number) => ({ an: carre(0, z, 12), y: 1, h: 10, graine: 0 });
    // Le fleuve est au nord (z < −8) ; le second immeuble est caché par le premier.
    refleterFacades([im(0), im(14)], (_, z) => z < -8, (x, z, y, t) => lus.push([x, z, y, t]));
    expect(lus.map((l) => l.slice(0, 3))).toEqual([[3, 0, 7], [9, 0, 7]]);
    expect(lus[0]?.[3]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('garde les teintes d’enduit du nuanceur', () => {
    const nuanceur = readFileSync('src/drive/scene/pierre.ts', 'utf8');
    const outil = readFileSync('tools/maps/rives.mjs', 'utf8');
    const teintes = [...(/const ENDUITS = (.*);/.exec(outil)?.[1] ?? '').matchAll(/\[(0[^\]]+)\]/g)].map((m) => `vec3( ${m[1]} )`);
    expect(teintes).toHaveLength(6);
    const ligne = nuanceur.split('\n').find((l) => l.includes('creme = p < 1.0')) ?? '';
    expect([...ligne.matchAll(/vec3\([^)]+\)/g)].map((m) => m[0])).toEqual(teintes);
  });

  it('bâtit un mur de quai de brique éclairé quand la carte le demande, de pierre sinon', () => {
    const styles = (mur?: { teinte: string; lumiere: number }) => {
      const m = new Volumes();
      const quais = preparerQuais([{ y: -4, anneaux: [[[0, 0], [200, 0], [200, 60], [0, 60]]] }], () => 0, mur ? { mur } : {});
      tracerQuais(quais, { maille: () => m, sol: () => 0, utile: () => true, ouvert: () => false });
      return new Set((m.couleur ?? []).filter((_, i) => i % 4 === 3).map((c) => [c & 31, c >> 5].join()));
    };
    expect(styles({ teinte: '#a07c5c', lumiere: 3 })).toContain(`${STYLES.brique},3`);
    expect([...styles()].some((s) => s.startsWith(`${STYLES.brique},`))).toBe(false);
  });
});

describe('toits et bandeaux', () => {
  it('ne laisse sortir du contour aucun coin de comble borné', () => {
    // Immeuble réel dont deux côtés mitoyens sont presque alignés.
    const an = [[1.8, -41.5], [2, -40.7], [20.7, -41.2], [21.2, -37.4], [2.8, -36.7]];
    const e = [0, 0, 4.2, 0, 4.2];
    const gauche = (l: number[][] | null) => Math.min(...(l ?? []).map((p) => p[0] ?? 0));
    expect(gauche(retrait(an, e))).toBeLessThan(-2);
    expect(gauche(retrait(an, e, true))).toBeGreaterThanOrEqual(1.8);
  });

  it('n’écrit le bandeau du premier étage que près de la route', () => {
    const sommets = (o?: { bandeaux?: number }) => {
      const m = new Volumes();
      batirImmeubles([{ an: [[60, 0], [80, 0], [80, 15], [60, 15]], h: 14, y: 0, bas: -1, graine: 0.5, devant: true, boutique: false, annexe: false }], () => m, [[0, 7, 1.5]], 'ocre', o);
      return m.pos.length / 3;
    };
    expect(sommets({ bandeaux: 45 })).toBeLessThan(sommets({ bandeaux: 200 }));
    expect(sommets({ bandeaux: 200 })).toBeLessThan(sommets());
  });
});
