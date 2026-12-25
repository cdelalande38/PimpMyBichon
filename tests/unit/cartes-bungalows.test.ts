// Maisons basses de bord de mer (tools/maps/bungalows.mjs) : emprise lue juste, faces tournées dehors, véranda côté route.

import { describe, expect, it } from 'vitest';
import { enMaison, maison, rectangleDe } from '../../tools/maps/bungalows.mjs';
import { Assembleur } from '../../tools/maps/maillage.mjs';

const RECT = [[0, 0], [12, 0], [12, 8], [0, 8]];

describe('rectangleDe', () => {
  it('retrouve une emprise tournée', () => {
    const [c, s] = [Math.cos(0.4), Math.sin(0.4)];
    const r = rectangleDe(RECT.map(([x = 0, z = 0]) => [x * c - z * s, x * s + z * c]));
    expect(r.l).toBeCloseTo(6);
    expect(r.p).toBeCloseTo(4);
    expect(Math.abs(r.ux * c + r.uz * s)).toBeCloseTo(1);
  });

  it('écarte un hangar et une emprise trop découpée', () => {
    expect(enMaison(RECT)).toBe(true);
    expect(enMaison([[0, 0], [60, 0], [60, 30], [0, 30]])).toBe(false);
    expect(enMaison([[0, 0], [12, 0], [12, 1], [1, 1], [1, 12], [0, 12]])).toBe(false);
  });
});

describe('maison', () => {
  for (const devant of [1, -1])
    it(`toits vers le ciel, véranda du côté ${devant}`, () => {
      const [mur, toit] = [new Assembleur(), new Assembleur()];
      const r = rectangleDe(RECT);
      maison({ mur, toit }, r, { plancher: 1, bas: 0, etages: 1, devant, veranda: true, lot: 0.5 });
      for (let t = 0; t < toit.idx.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => (toit.idx[t + k] ?? 0) * 3).map((i) => [toit.pos[i] ?? 0, toit.pos[i + 2] ?? 0]);
        const haut = ((b?.[1] ?? 0) - (a?.[1] ?? 0)) * ((c?.[0] ?? 0) - (a?.[0] ?? 0)) - ((b?.[0] ?? 0) - (a?.[0] ?? 0)) * ((c?.[1] ?? 0) - (a?.[1] ?? 0));
        expect(haut).toBeGreaterThan(0);
      }
      // Le long du côté de la route seulement, les murs débordent de l'emprise de plus que le débord du toit.
      const v = mur.pos.filter((_, i) => i % 3 === 2).map((z, k) => -((mur.pos[k * 3] ?? 0) - r.x) * r.uz + (z - r.z) * r.ux);
      expect(Math.max(...v.map((q) => q * devant))).toBeGreaterThan(r.p + 2);
      expect(Math.min(...v.map((q) => q * devant))).toBeGreaterThan(-r.p - 1);
    });
});
