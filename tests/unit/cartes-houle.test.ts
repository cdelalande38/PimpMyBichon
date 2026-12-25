// Océan à houle (tools/maps/houle.mjs) : quadrillage sans trou jusqu'au rivage, large tourné vers la mer, falaise sans marche.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { maillagesTroncon } from '../../tools/maps/check.mjs';
import { indexTriangles } from '../../tools/maps/couverture.mjs';
import { auLarge, falaise, LARGE, quadriller, traitDeCote } from '../../tools/maps/houle.mjs';

const aire = (tris: number[][]) =>
  tris.reduce((s, [ax = 0, az = 0, , bx = 0, bz = 0, , cx = 0, cz = 0]) => s + ((bz - az) * (cx - ax) - (bx - ax) * (cz - az)) / 2, 0);

describe('quadriller', () => {
  it('couvre toute la mer, passe sous la terre, et laisse la terre lointaine sèche', () => {
    // Rivage droit à x = 0, mer à l'est.
    const tris = quadriller([-512, 0, 512, 512], (x) => x, { fin: 8, max: 256 });
    const xs = tris.flatMap((t) => [t[0] ?? 0, t[3] ?? 0, t[6] ?? 0]);
    expect(Math.min(...xs)).toBeLessThan(0);
    expect(Math.min(...xs)).toBeGreaterThan(-256);
    expect(Math.max(...xs)).toBe(512);
    const enMer = tris.filter((t) => ((t[0] ?? 0) + (t[3] ?? 0) + (t[6] ?? 0)) / 3 > 0);
    expect(aire(enMer)).toBeCloseTo(512 * 512, 3);
    expect(tris.every((t) => [t[2], t[5], t[8]].every((d) => (d ?? -1) >= 0 && (d ?? 0) <= LARGE))).toBe(true);
    // Fin au rivage, large au loin : très loin des 8 192 triangles d'une grille de 8 m.
    expect(tris.length).toBeLessThan(2000);
  });
});

describe('mer refermée sur l’emprise', () => {
  // Terre au nord, mer au sud : la côte traverse l'emprise de 1 km d'ouest en est.
  const mer = [[0, 450], [500, 400], [1000, 420], [1000, 1000], [0, 1000]];

  it('le large part des bords en mer seulement', () => {
    const r = auLarge(mer, 5000);
    expect(r).toContainEqual([0, 1000, 1000, 6000]);
    expect(r).toContainEqual([1000, 420, 6000, 1000]);
    expect(r.some(([, z0]) => z0 < 400)).toBe(false);
  });

  it('le trait de côte ne garde que le rivage', () => {
    const cote = traitDeCote(mer);
    const pres = cote.filter((p) => Math.abs(p[0] ?? 0) < 2000 && Math.abs(p[1] ?? 0) < 2000);
    expect(pres).toEqual([[0, 450], [500, 400], [1000, 420]].filter((p) => pres.some((q) => q[0] === p[0] && q[1] === p[1])));
    expect(pres.length).toBe(3);
  });
});

describe('falaise', () => {
  it('rejoint l’eau sans marche et rend le relevé au bout', () => {
    expect(falaise(40, 11, -4, 11)).toBeCloseTo(40);
    let avant = falaise(40, -5, -4, 11);
    for (let d = -5; d <= 11; d += 0.25) {
      const h = falaise(40, d, -4, 11);
      expect(h).toBeGreaterThanOrEqual(avant - 1e-9);
      expect(h - avant).toBeLessThan(1.6);
      avant = h;
    }
    expect(falaise(40, 0, -4, 11)).toBeLessThan(-4);
  });

  it('une plage reste basse sur toute sa largeur', () => {
    expect(falaise(20, 18, 0, 42, 20)).toBeLessThan(2);
    expect(falaise(20, 42, 0, 42, 20)).toBeCloseTo(20);
  });
});

describe('cartes fabriquées au bord d’un océan', () => {
  const DOSSIER = 'public/assets/maps';
  const lues = (existsSync(DOSSIER) ? readdirSync(DOSSIER) : []).filter((id) => existsSync(`${DOSSIER}/${id}/route.json`)).map((id) => [id, JSON.parse(readFileSync(`${DOSSIER}/${id}/route.json`, 'utf8')) as MapRoute] as const);
  it.each(lues.filter(([, r]) => r.mer))('%s : la végétation tient au terrain détaillé, hors de la plage', (id, r) => {
    const sols = indexTriangles(r.chunks.flatMap((c) => maillagesTroncon(new Uint8Array(readFileSync(`${DOSSIER}/${id}/${c.file}`)), c.origin).filter((m) => m.role === 'terrain')), 12);
    let n = 0;
    const fautes: string[] = [];
    // Côte plate : la végétation s'arrête au sable mouillé, il n'y a pas de haut de plage.
    const sec = (JSON.parse(readFileSync(`assets-src/maps/${id}/carte.json`, 'utf8')) as { relief?: string }).relief === 'plat' ? 0.8 : 2.9;
    for (const c of r.chunks)
      for (const nature of ['arbre', 'massif', 'fougere', 'bloc'] as const) {
        const l = c.instances[nature] ?? [];
        for (let k = 0; k < l.length; k += 5) {
          const [x, y, z] = [l[k]! + c.origin[0], l[k + 1]! + c.origin[1], l[k + 2]! + c.origin[2]];
          let h = -Infinity;
          sols.au(x, z, (_, v) => (h = Math.max(h, v)));
          if (!(Math.abs(y - h) < 0.5) || (nature !== 'bloc' && y < r.mer!.niveau + sec)) fautes.push(`${nature} vers ${c.from} m : ${(y - h).toFixed(2)} m au-dessus du sol`);
          n += 1;
        }
      }
    expect(fautes).toEqual([]);
    expect(n).toBeGreaterThan(100);
  }, 180_000);
});
