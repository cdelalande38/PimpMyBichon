import { describe, expect, it } from 'vitest';
import { amarrer, bateau } from '../../tools/maps/bateaux.mjs';
import { auVide, balustrade, DECALAGES_GRADINS, gradin, murer, nivelerPaliers, PALIERS, RANGS_MURS } from '../../tools/maps/soutenements.mjs';
import { Volumes } from '../../tools/maps/volumes.mjs';

/** Normale du premier triangle d'un maillage. */
const normale = (m: Volumes): number[] => {
  const p = (k: number) => m.pos.slice((m.idx[k] ?? 0) * 3, (m.idx[k] ?? 0) * 3 + 3);
  const [a, b, c] = [p(0), p(1), p(2)];
  const u = b.map((v, i) => v - (a[i] ?? 0));
  const w = c.map((v, i) => v - (a[i] ?? 0));
  return [(u[1] ?? 0) * (w[2] ?? 0) - (u[2] ?? 0) * (w[1] ?? 0), (u[2] ?? 0) * (w[0] ?? 0) - (u[0] ?? 0) * (w[2] ?? 0), (u[0] ?? 0) * (w[1] ?? 0) - (u[1] ?? 0) * (w[0] ?? 0)];
};

describe('ville en gradins', () => {
  it('chaque mur a deux rangs du terrain à 2 cm l’un de l’autre', () => {
    for (const [k, r] of RANGS_MURS.entries()) {
      expect(DECALAGES_GRADINS[r]).toBe(PALIERS[k]);
      expect((DECALAGES_GRADINS[r + 1] ?? 0) - (DECALAGES_GRADINS[r] ?? 0)).toBeCloseTo(0.02, 5);
    }
  });

  it('le trottoir garde son niveau, un palier est plat, un premier mur ne dépasse pas 5,5 m', () => {
    const pente = (d: number) => 10 + d;
    expect(gradin(0, 10, pente)).toBe(10);
    expect(gradin(PALIERS[0] ?? 0, 10, pente)).toBe(10);
    expect(gradin(1, 10, pente)).toBe(gradin(8.9, 10, pente));
    expect(gradin(5, 10, () => 80)).toBe(15.5);
    expect(gradin(5, 10, () => -80)).toBe(4.5);
    // Le dernier palier suit le relief : pas de marche au bout du couloir.
    expect(gradin(100, 10, (d) => 10 + d * 0.3)).toBeCloseTo(40);
  });

  it('un palier haut est de niveau par tronçons, un palier bas suit la rue', () => {
    const n = DECALAGES_GRADINS.length + 1;
    const profils = Array.from({ length: 16 }, (_, s) => ({ ground: 'sol', ye: s * 0.3 }));
    const at = (s: number, c: number, k: number) => (s * 2 + c) * n + k;
    const terY = Float64Array.from({ length: 32 * n }, (_, i) => Math.floor(i / n / 2) * 0.3 + (Math.floor(i / n) % 2 ? 5 : 0.4));
    nivelerPaliers({ profils, corde: 4, at, terY, butee: new Uint8Array(32) });
    const k = (RANGS_MURS[0] ?? 0) + 1;
    const droite = profils.map((_, s) => terY[at(s, 1, k)]);
    expect(new Set(droite).size).toBeLessThanOrEqual(6);
    expect(terY[at(3, 0, k)]).toBeCloseTo(1.3);
    // Le trottoir ne bouge pas.
    expect(terY[at(3, 1, 0)]).toBeCloseTo(5.9);
  });

  it('un mur se voit du palier d’en bas, des deux côtés de la route', () => {
    const pied = (s: number, dehors: number) => ({ x: s, z: 5, dedans: 0, dehors, s, rue: 0 });
    // Route le long de +x ; sa droite est à +z.
    const monte = new Volumes();
    expect(murer(monte, pied(0, 4), pied(4, 4), 1, 0, 0.3)).toBe(true);
    expect(normale(monte)[2]).toBeLessThan(0);
    const descend = new Volumes();
    expect(murer(descend, pied(0, -4), pied(4, -4), 1, 0, 0.3)).toBe(true);
    expect(normale(descend)[2]).toBeGreaterThan(0);
    // Une marche de moins de 25 cm reste au terrain ; un mur qui change de sens se voit des deux côtés.
    expect(murer(new Volumes(), pied(0, 0.1), pied(4, 0.1), 1, 0, 0.3)).toBe(false);
    const croise = new Volumes();
    murer(croise, pied(0, 2), pied(4, -2), 1, 0, 0.3);
    expect(croise.triangles).toBe(4);
  });

  it('la balustrade ne borde qu’un vide, et tient à moins d’un mètre de haut', () => {
    const a = { x: 0, z: 5, dedans: 0, dehors: -3, s: 0, rue: 0 };
    expect(auVide(a)).toBe(true);
    expect(auVide({ ...a, dehors: 3 })).toBe(false);
    const [plein, jour] = [new Volumes(), new Volumes()];
    balustrade(plein, jour, [a, { ...a, x: 4, s: 4 }], [[0, 1], [0, 1]]);
    expect(jour.triangles).toBe(2);
    expect(Math.max(...plein.pos.filter((_, i) => i % 3 === 1))).toBeLessThan(1);
  });
});

describe('bateaux à quai', () => {
  const plan = (lon: number, lat: number) => [lon, lat];
  const ligne = { de: [0, 0], a: [100, 0], pas: 5, taille: [8, 12], genres: ['voilier', 'yacht', 'vedette'] };

  it('n’amarre que ce qui flotte, du bon côté de la ligne', () => {
    const b = amarrer([ligne], plan, (_x, z) => z > 0.5);
    expect(b.length).toBeGreaterThan(10);
    for (const q of b) expect(q.z - q.L / 2).toBeGreaterThan(0);
    expect(amarrer([{ ...ligne, cotes: [-1] }], plan, (_x, z) => z > 0.5)).toHaveLength(0);
    expect(amarrer([ligne], plan, (_x, z) => z > 0.5)).toEqual(b);
  });

  it('pose une coque qui trempe dans l’eau', () => {
    for (const b of amarrer([ligne], plan, () => true)) {
      const m = new Volumes();
      bateau(m, b, 2);
      expect(Math.min(...m.pos.filter((_, i) => i % 3 === 1))).toBeCloseTo(1.7);
      expect(m.triangles).toBeLessThan(160);
    }
  });
});
