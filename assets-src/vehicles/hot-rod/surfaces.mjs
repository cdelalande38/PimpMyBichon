// @ts-check
// Surfaces décrites par une formule f(u, v) → point : grilles à normales exactes, panneaux percés d'une
// ouverture aux coins ronds (grille en O, du bord droit du panneau au bord de l'ouverture : ni dents de
// scie ni facettes), et rubans couchés sur la surface (joints de portes et de coffre). Le côté visible est
// celui de ∂f/∂u × ∂f/∂v ; `sens` −1 le retourne.

import { BufferAttribute, BufferGeometry } from 'three';

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number]} P2 */
/** @typedef {[number, number, number]} P3 */
/** @typedef {(u: number, v: number) => P3} Surface */

const E = 1e-4;

/** Normale unitaire de la surface en (u, v). @param {Surface} f @param {number} u @param {number} v @param {number} [sens] @returns {P3} */
export function normale(f, u, v, sens = 1) {
  const [a, b, c, d] = [f(u + E, v), f(u - E, v), f(u, v + E), f(u, v - E)];
  const [ux, uy, uz] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const [vx, vy, vz] = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const l = Math.hypot(...n) || 1;
  return /** @type {P3} */ (n.map((x) => (sens * x) / l));
}

/** La surface, écartée de `d` le long de sa normale. @param {Surface} f @param {number} d @param {number} [sens] @returns {Surface} */
export const ecarter = (f, d, sens = 1) => (u, v) => {
  const [p, n] = [f(u, v), normale(f, u, v, sens)];
  return [p[0] + d * n[0], p[1] + d * n[1], p[2] + d * n[2]];
};

/**
 * Peau tendue sur des rangs de points (u, v) ; `ferme` : chaque rang se referme sur lui-même.
 * @param {Surface} f @param {P2[][]} rangs @param {string} material @param {{ sens?: number, ferme?: boolean }} [o] @returns {Parts}
 */
export function peau(f, rangs, material, { sens = 1, ferme = false } = {}) {
  const m = /** @type {P2[]} */ (rangs[0]).length;
  /** @type {number[]} */
  const pos = [];
  /** @type {number[]} */
  const nor = [];
  for (const [u, v] of rangs.flat()) {
    pos.push(...f(u, v));
    nor.push(...normale(f, u, v, sens));
  }
  /** @type {number[]} */
  const tris = [];
  const tri = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c) => {
    // Sens du triangle : celui de sa normale moyenne.
    const p = (/** @type {number} */ i, /** @type {number} */ k) => /** @type {number} */ (pos[i * 3 + k]);
    const q = (/** @type {number} */ i, /** @type {number} */ k) => /** @type {number} */ (nor[i * 3 + k]);
    const [x1, y1, z1, x2, y2, z2] = [p(b, 0) - p(a, 0), p(b, 1) - p(a, 1), p(b, 2) - p(a, 2), p(c, 0) - p(a, 0), p(c, 1) - p(a, 1), p(c, 2) - p(a, 2)];
    const n = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2];
    if (Math.hypot(...n) < 1e-10) return;
    const s = [0, 1, 2].reduce((sum, k) => sum + /** @type {number} */ (n[k]) * (q(a, k) + q(b, k) + q(c, k)), 0);
    if (s >= 0) tris.push(a, b, c);
    else tris.push(a, c, b);
  };
  for (let i = 0; i < rangs.length - 1; i += 1)
    for (let j = 0; j < (ferme ? m : m - 1); j += 1) {
      const [a, b, c, d] = [i * m + j, i * m + ((j + 1) % m), (i + 1) * m + j, (i + 1) * m + ((j + 1) % m)];
      tri(a, b, d);
      tri(a, d, c);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(tris);
  return [{ material, geometry: g }];
}

/** Grille droite de (u0, v0) à (u1, v1). @param {P2} a @param {P2} b @param {number} nu @param {number} nv @returns {P2[][]} */
export const grille = (a, b, nu, nv) => Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => /** @type {P2} */ ([a[0] + ((b[0] - a[0]) * i) / nu, a[1] + ((b[1] - a[1]) * j) / nv])));

/**
 * Ouverture aux coins ronds dans un panneau : ses points, et le point du bord droit du panneau en face de chacun.
 * @param {{ u: P2, v: P2, r: number }} trou bornes de l'ouverture et rayon de ses coins
 * @param {{ u: P2, v: P2 }} bord bornes du panneau
 * @param {number} [pas] @param {number} [coin] points par coin (pair)
 * @returns {{ dedans: P2[], dehors: P2[] }}
 */
export function ouverture(trou, bord, pas = 0.02, coin = 8) {
  const { u: [u0, u1], v: [v0, v1], r } = trou;
  const { u: [a0, a1], v: [b0, b1] } = bord;
  /** @type {P2[]} */
  const dedans = [];
  /** @type {P2[]} */
  const dehors = [];
  const cote = (/** @type {P2} */ a, /** @type {P2} */ b, /** @type {(p: P2) => P2} */ bordDe) => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / pas));
    for (let i = 1; i < n; i += 1) {
      const p = /** @type {P2} */ ([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
      dedans.push(p);
      dehors.push(bordDe(p));
    }
  };
  // Un coin : de l'angle `de` à `de` + 90° ; en face, le bord droit va de A au sommet puis à B.
  const angle = (/** @type {P2} */ c, /** @type {number} */ de, /** @type {P2} */ A, /** @type {P2} */ S, /** @type {P2} */ B) => {
    for (let i = 0; i <= coin; i += 1) {
      const a = ((de + (90 * i) / coin) * Math.PI) / 180;
      dedans.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
      const t = (2 * i) / coin;
      const [p, q, s] = t <= 1 ? [A, S, t] : [S, B, t - 1];
      dehors.push([p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]);
    }
  };
  angle([u1 - r, v0 + r], -90, [u1 - r, b0], [a1, b0], [a1, v0 + r]);
  cote([u1, v0 + r], [u1, v1 - r], (p) => [a1, p[1]]);
  angle([u1 - r, v1 - r], 0, [a1, v1 - r], [a1, b1], [u1 - r, b1]);
  cote([u1 - r, v1], [u0 + r, v1], (p) => [p[0], b1]);
  angle([u0 + r, v1 - r], 90, [u0 + r, b1], [a0, b1], [a0, v1 - r]);
  cote([u0, v1 - r], [u0, v0 + r], (p) => [a0, p[1]]);
  angle([u0 + r, v0 + r], 180, [a0, v0 + r], [a0, b0], [u0 + r, b0]);
  cote([u0 + r, v0], [u1 - r, v0], (p) => [p[0], b0]);
  return { dedans, dehors };
}

/** Rangs intermédiaires d'un contour à l'autre. @param {P2[]} a @param {P2[]} b @param {number} n @returns {P2[][]} */
export const entre = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a.map((p, j) => /** @type {P2} */ ([p[0] + (/** @type {P2} */ (b[j])[0] - p[0]) * (i / n), p[1] + (/** @type {P2} */ (b[j])[1] - p[1]) * (i / n)])));

/** Contour rempli jusqu'à la ligne du milieu de ses bornes. @param {P2[]} c @param {number} n @returns {P2[][]} */
export function plein(c, n) {
  const vs = c.map((p) => p[1]);
  const us = c.map((p) => p[0]);
  const [v0, v1, u0, u1] = [Math.min(...vs), Math.max(...vs), Math.min(...us), Math.max(...us)];
  const [vm, um, d] = [(v0 + v1) / 2, (u0 + u1) / 2, Math.min(u1 - u0, v1 - v0) / 2];
  // Vers une arête centrale, pas vers un point : pas d'éventail dans une vitre longue.
  const [hu, hv] = [(u1 - u0) / 2 - d, (v1 - v0) / 2 - d];
  return entre(c, c.map((p) => /** @type {P2} */ ([Math.max(um - hu, Math.min(um + hu, p[0])), Math.max(vm - hv, Math.min(vm + hv, p[1]))])), n);
}

/** Une ligne de points (u, v) tous les `pas`. @param {P2[]} pts @param {number} pas @param {boolean} [ferme] @returns {P2[]} */
export function semer(pts, pas, ferme = false) {
  /** @type {P2[]} */
  const out = [];
  const n = ferme ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i += 1) {
    const [a, b] = [/** @type {P2} */ (pts[i]), /** @type {P2} */ (pts[(i + 1) % pts.length])];
    const m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / pas));
    for (let s = 0; s < m; s += 1) out.push([a[0] + ((b[0] - a[0]) * s) / m, a[1] + ((b[1] - a[1]) * s) / m]);
  }
  if (!ferme) out.push(/** @type {P2} */ (pts[pts.length - 1]));
  return out;
}

/**
 * Ruban couché sur la surface le long d'une ligne (u, v) : un joint se lit comme un trait net, coins compris.
 * @param {Surface} f @param {P2[]} ligne @param {string} material @param {{ sens?: number, ferme?: boolean, large?: number, leve?: number }} [o] @returns {Parts}
 */
export function ruban(f, ligne, material, { sens = 1, ferme = false, large = 0.005, leve = 0.0012 } = {}) {
  const n = ligne.length;
  /** @type {number[]} */
  const pos = [];
  /** @type {number[]} */
  const nor = [];
  const P = ligne.map(([u, v]) => f(u, v));
  ligne.forEach(([u, v], i) => {
    const N = normale(f, u, v, sens);
    const [a, b] = [/** @type {P3} */ (P[ferme ? (i + n - 1) % n : Math.max(0, i - 1)]), /** @type {P3} */ (P[ferme ? (i + 1) % n : Math.min(n - 1, i + 1)])];
    const T = [b[0] - a[0], b[1] - a[1], b[2] - a[2]].map((x, _, t) => x / (Math.hypot(...t) || 1));
    const [tx, ty, tz] = /** @type {P3} */ (T);
    const S = [N[1] * tz - N[2] * ty, N[2] * tx - N[0] * tz, N[0] * ty - N[1] * tx];
    for (const s of [-1, 1]) {
      for (const k of [0, 1, 2]) pos.push(/** @type {number} */ (/** @type {P3} */ (P[i])[k]) + leve * /** @type {number} */ (N[k]) + (s * large * /** @type {number} */ (S[k])) / 2);
      nor.push(...N);
    }
  });
  /** @type {number[]} */
  const tris = [];
  for (let i = 0; i < (ferme ? n : n - 1); i += 1) {
    const [a, b, c, d] = [2 * i, 2 * i + 1, 2 * ((i + 1) % n), 2 * ((i + 1) % n) + 1];
    tris.push(a, c, d, a, d, b);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(tris);
  return [{ material, geometry: g }];
}
