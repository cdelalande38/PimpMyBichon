// @ts-check
// Sol d'une ville pavée (carte.json, « sol »: « pave ») : tout le terrain est pavé, sauf les parcs et les
// jardins des données. Les triangles sont coupés le long de leur contour ; chaque sommet porte sa part de
// pavé (uv.x, de 0 à 1, 0,5 sur le contour), lue par la matière du terrain (src/drive/scene/sol.ts).

import { boite, dansPolygone } from './geom2d.mjs';

/** Largeur sur laquelle la part de pavé passe de 0 à 1 autour du contour, m (même nombre dans sol.ts). */
export const FONDU = 8;

/**
 * Distance signée au parc le plus proche, m : négative dedans, plafonnée à FONDU.
 * @param {number[][]} parcs anneaux à plat [x, z, x, z…]
 */
export function distanceParcs(parcs) {
  const l = parcs.map((f) => {
    /** @type {number[][]} */
    const an = [];
    for (let k = 0; k + 1 < f.length; k += 2) an.push([f[k] ?? 0, f[k + 1] ?? 0]);
    return { an, b: boite([an]) };
  });
  return (/** @type {number} */ x, /** @type {number} */ z) => {
    let d = FONDU;
    for (const { an, b } of l) {
      if (x < b[0] - FONDU || x > b[2] + FONDU || z < b[1] - FONDU || z > b[3] + FONDU) continue;
      let e = Infinity;
      an.forEach((p, i) => {
        const q = /** @type {number[]} */ (an[(i + 1) % an.length]);
        const [ux, uz] = [(q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)];
        const t = Math.max(0, Math.min(1, ((x - (p[0] ?? 0)) * ux + (z - (p[1] ?? 0)) * uz) / (ux * ux + uz * uz || 1)));
        e = Math.min(e, Math.hypot(x - (p[0] ?? 0) - ux * t, z - (p[1] ?? 0) - uz * t));
      });
      d = Math.min(d, dansPolygone(x, z, [an]) ? -e : e);
    }
    return Math.max(-FONDU, d);
  };
}

/**
 * Coupe le maillage le long de g = 0 et pose la part de pavé de chaque sommet. Les sommets restent
 * partagés : la normale est continue d'un sol à l'autre.
 * @param {import('./maillage.mjs').Assembleur} te @param {(x: number, z: number) => number} g @returns {number} sommets ajoutés
 */
export function paver(te, g) {
  const P = te.pos;
  const n0 = P.length / 3;
  const v = Array.from({ length: n0 }, (_, i) => g(P[i * 3] ?? 0, P[i * 3 + 2] ?? 0));
  /** @type {Map<string, number>} */
  const coupes = new Map();
  /** @param {number} a @param {number} b de part et d'autre du contour */
  const couper = (a, b) => {
    const [i, j] = a < b ? [a, b] : [b, a];
    const cle = `${i}|${j}`;
    let id = coupes.get(cle);
    if (id !== undefined) return id;
    const en = (/** @type {number} */ t) => [0, 1, 2].map((k) => (P[i * 3 + k] ?? 0) * (1 - t) + (P[j * 3 + k] ?? 0) * t);
    let [t0, t1] = [0, 1];
    for (let k = 0; k < 8; k += 1) {
      const t = (t0 + t1) / 2;
      const [x = 0, , z = 0] = en(t);
      if (g(x, z) < 0 === (v[i] ?? 0) < 0) t0 = t;
      else t1 = t;
    }
    const [x = 0, y = 0, z = 0] = en((t0 + t1) / 2);
    id = te.sommet(x, y, z);
    coupes.set(cle, id);
    return id;
  };
  const idx = te.idx;
  te.idx = [];
  for (let k = 0; k < idx.length; k += 3) {
    const t = /** @type {[number, number, number]} */ ([idx[k], idx[k + 1], idx[k + 2]]);
    const dedans = t.map((i) => (v[i] ?? 0) < 0);
    const n = dedans.filter(Boolean).length;
    if (n === 0 || n === 3) {
      te.tri(...t);
      continue;
    }
    const r = dedans.indexOf(n === 1);
    const [a, b, c] = /** @type {[number, number, number]} */ ([t[r], t[(r + 1) % 3], t[(r + 2) % 3]]);
    const [p, q] = [couper(a, b), couper(a, c)];
    te.tri(a, p, q);
    te.quad(p, b, c, q);
  }
  te.uv = Array.from({ length: (te.pos.length / 3) * 2 }, (_, i) => (i % 2 ? 0 : i / 2 < n0 ? 0.5 + (v[i / 2] ?? 0) / (2 * FONDU) : 0.5));
  return te.pos.length / 3 - n0;
}
