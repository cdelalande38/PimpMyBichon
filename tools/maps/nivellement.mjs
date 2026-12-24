// @ts-check
// Relief réglé à la main (carte.json, « nivellement ») : là où le relevé mondial lit le haut des toits, il est
// remplacé par une surface souple qui passe par des points cotés et par la route elle-même. Fonctions pures.
//   profil : [abscisse du rail en mètres, altitude] de la route, ponts compris ;
//   sol    : [longitude, latitude, altitude] du terrain, hors de la route.

import { aire } from './geom2d.mjs';

/** Rappel vers les points cotés : un peu de jeu, deux points voisins ne creusent pas de pli. */
const JEU = 40;
/** Au-delà de cette distance de tout point, le relevé d'origine reprend la main, m. */
const PROCHE = 160;
const LOIN = 500;
/** Un plan d'eau plus petit (bassin, fontaine) suit le sol réglé ; un fleuve garde son niveau, m². */
const BASSIN = 5000;

/** Ligne brisée à l'abscisse s, refermée si `longueur` est donnée. @param {number[][]} pts @param {number} s @param {number} [longueur] */
export function altitudeProfil(pts, s, longueur) {
  const [p0 = [0, 0]] = pts;
  const l = longueur === undefined ? pts : [...pts, [longueur + (p0[0] ?? 0), p0[1] ?? 0]];
  if (s <= (p0[0] ?? 0)) return p0[1] ?? 0;
  for (let i = 1; i < l.length; i += 1) {
    const [[s0 = 0, y0 = 0], [s1 = 0, y1 = 0]] = /** @type {[number[], number[]]} */ ([l[i - 1], l[i]]);
    if (s <= s1) return y0 + ((y1 - y0) * (s - s0)) / (s1 - s0);
  }
  return l[l.length - 1]?.[1] ?? 0;
}

/**
 * Surface de plaque mince par des points [x, z, altitude].
 * @param {number[][]} pts @returns {(x: number, z: number) => number}
 */
export function surface(pts) {
  const n = pts.length;
  // Distances ramenées au kilomètre : le système reste bien conditionné.
  const phi = (/** @type {number} */ dx, /** @type {number} */ dz) => {
    const r2 = (dx * dx + dz * dz) / 1e6;
    return r2 > 0 ? r2 * Math.log(r2) : 0;
  };
  const m = n + 3;
  /** @type {Float64Array[]} */
  const A = Array.from({ length: m }, () => new Float64Array(m + 1));
  pts.forEach(([x = 0, z = 0, y = 0], i) => {
    const L = /** @type {Float64Array} */ (A[i]);
    pts.forEach(([u = 0, w = 0], j) => (L[j] = phi(x - u, z - w)));
    L[i] = (L[i] ?? 0) + JEU / 1e5;
    [1, x / 1000, z / 1000].forEach((v, k) => {
      L[n + k] = v;
      /** @type {Float64Array} */ (A[n + k])[i] = v;
    });
    L[m] = y;
  });
  for (let c = 0; c < m; c += 1) {
    let p = c;
    for (let r = c + 1; r < m; r += 1) if (Math.abs(A[r]?.[c] ?? 0) > Math.abs(A[p]?.[c] ?? 0)) p = r;
    [A[c], A[p]] = /** @type {[Float64Array, Float64Array]} */ ([A[p], A[c]]);
    const C = /** @type {Float64Array} */ (A[c]);
    if (Math.abs(C[c] ?? 0) < 1e-12) throw new Error('nivellement : points confondus ou alignés');
    for (let r = c + 1; r < m; r += 1) {
      const R = /** @type {Float64Array} */ (A[r]);
      const f = (R[c] ?? 0) / (C[c] ?? 1);
      if (f) for (let k = c; k <= m; k += 1) R[k] = (R[k] ?? 0) - f * (C[k] ?? 0);
    }
  }
  const w = new Float64Array(m);
  for (let r = m - 1; r >= 0; r -= 1) {
    const R = /** @type {Float64Array} */ (A[r]);
    let v = R[m] ?? 0;
    for (let k = r + 1; k < m; k += 1) v -= (R[k] ?? 0) * (w[k] ?? 0);
    w[r] = v / (R[r] ?? 1);
  }
  const ys = pts.map((p) => p[2] ?? 0);
  const [bas, haut] = [Math.min(...ys), Math.max(...ys)];
  return (x, z) => {
    let y = (w[n] ?? 0) + ((w[n + 1] ?? 0) * x) / 1000 + ((w[n + 2] ?? 0) * z) / 1000;
    for (let i = 0; i < n; i += 1) y += (w[i] ?? 0) * phi(x - (pts[i]?.[0] ?? 0), z - (pts[i]?.[1] ?? 0));
    return Math.max(bas, Math.min(haut, y));
  };
}

/**
 * Remplace le relief du couloir et du lointain proche par la surface des points cotés, et recale les petits plans d'eau.
 * @param {any} d donnees.json, modifié en place @param {number[][]} pts [x, z, altitude]
 */
export function niveler(d, pts) {
  const h = surface(pts);
  const relire = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ dm) => {
    const r = Math.min(...pts.map((p) => Math.hypot((p[0] ?? 0) - x, (p[1] ?? 0) - z)));
    const t = Math.max(0, Math.min(1, (r - PROCHE) / (LOIN - PROCHE)));
    return t >= 1 ? dm : Math.round(h(x, z) * 10 * (1 - t) + dm * t);
  };
  const c = d.couloir;
  let k = 0;
  for (const [j, i0, n] of c.suites) for (let t = 0; t < n; t += 1, k += 1) c.dm[k] = relire((i0 + t) * c.pas, j * c.pas, c.dm[k]);
  const g = d.lointain.proche;
  g.dm = g.dm.map((/** @type {number} */ v, /** @type {number} */ i) => relire((g.i0 + (i % g.nx)) * g.pas, (g.j0 + Math.floor(i / g.nx)) * g.pas, v));
  for (const l of d.lacs ?? []) {
    /** @type {number[][]} */
    const bord = [];
    const a = l.anneaux[0] ?? [];
    for (let i = 0; i < a.length; i += 2) bord.push([a[i] ?? 0, a[i + 1] ?? 0]);
    if (Math.abs(aire(bord)) < BASSIN) l.y = Math.round((Math.min(...bord.map(([x = 0, z = 0]) => h(x, z))) - 0.3) * 100) / 100;
  }
  return h;
}
