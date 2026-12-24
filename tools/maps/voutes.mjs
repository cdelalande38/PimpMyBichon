// @ts-check
// Mur percé d'arches en plein cintre, à jour : arc de triomphe, aqueduc, thermes en ruine. L'embrasure et
// les deux faces sont bâties ; la crête peut être brisée. Rien n'est propre à un lieu.

import { ShapeUtils, Vector2 } from 'three';

/** Pans d'un demi-cercle. */
const PANS = 8;

/**
 * Contour d'une arche, d'un pied à l'autre : [u, y]. @param {number[]} baie [milieu, largeur, hauteur sous clef]
 */
export function intrados([c = 0, l = 1, h = 1]) {
  const r = l / 2;
  const n = Math.max(0, h - r);
  return [[c - r, 0], ...Array.from({ length: PANS + 1 }, (_, k) => [c - r * Math.cos((Math.PI * k) / PANS), n + Math.min(r, h) * Math.sin((Math.PI * k) / PANS)]), [c + r, 0]];
}

/**
 * @param {import('./volumes.mjs').Volumes} m
 * @param {(u: number, v: number) => number[]} P plan local → carte @param {number} y0 sol
 * @param {{ arche: number[], a: number, de?: number, baies: number[][], crete?: number[][], travers?: boolean }} o
 *   arche : [u0, v0, u1, v1], v0-v1 l'épaisseur (travers : l'épaisseur suit u) ; a : sommet ; de : pied ;
 *   baies : [milieu, largeur, hauteur sous clef], de gauche à droite, pieds au bas du mur ; crete : sommet brisé, [u, hauteur] de u0 à u1
 * @param {import('./volumes.mjs').Face} f @param {import('./volumes.mjs').Face} [dedans] embrasures
 * @returns {number[][]} emprise au sol
 */
export function percer(m, P, y0, o, f, dedans = f) {
  const [u0 = 0, v0 = 0, u1 = 0, v1 = 0] = o.arche;
  const bas = o.de ?? 0;
  const place = (/** @type {number} */ u, /** @type {number} */ v) => (o.travers ? P(v, u) : P(u, v));
  const point = (/** @type {number} */ u, /** @type {number} */ v, /** @type {number} */ y) => {
    const [x = 0, z = 0] = place(u, v);
    return [x, y0 + y, z];
  };
  const [ox = 0, oy = 0, oz = 0] = point(0, 0, 0);
  /** Triangle ou quadrilatère tourné vers (du, dv, dy) du repère local. @param {number[][]} q [u, v, y, s, t] @param {number[]} vers */
  const face = (q, [du = 0, dv = 0, dy = 0]) => {
    const pts = q.map(([u = 0, v = 0, y = 0, s = 0, t = 0]) => [...point(u, v, y), s, t]);
    const [a, b, c] = /** @type {[number[], number[], number[]]} */ (pts);
    const e = [0, 1, 2].map((k) => (b[k] ?? 0) - (a[k] ?? 0));
    const g = [0, 1, 2].map((k) => (c[k] ?? 0) - (a[k] ?? 0));
    const n = [0, 1, 2].map((k) => (e[(k + 1) % 3] ?? 0) * (g[(k + 2) % 3] ?? 0) - (e[(k + 2) % 3] ?? 0) * (g[(k + 1) % 3] ?? 0));
    const w = point(du, dv, dy);
    if ((n[0] ?? 0) * ((w[0] ?? 0) - ox) + (n[1] ?? 0) * ((w[1] ?? 0) - oy) + (n[2] ?? 0) * ((w[2] ?? 0) - oz) < 0) pts.reverse();
    const ids = pts.map(([x = 0, y = 0, z = 0, s = 0, t = 0]) => m.s(x, y, z, s, t));
    for (let k = 2; k < ids.length; k += 1) m.tri(/** @type {number} */ (ids[0]), /** @type {number} */ (ids[k - 1]), /** @type {number} */ (ids[k]));
  };
  const cintres = o.baies.map((b) => intrados(b).map(([u = 0, y = 0]) => [u, bas + y]));
  const crete = o.crete ?? [[u0, o.a], [u1, o.a]];
  const contour = [[u0, bas], ...cintres.flat(), [u1, bas], ...[...crete].reverse()].map(([u, y]) => new Vector2(u, y));
  m.peindre(f.teinte ?? '#d9cdb4', f.style ?? 'pierre');
  // Les deux faces partagent leurs sommets : sinon, trois sommets par triangle.
  const plats = ShapeUtils.triangulateShape(contour, []);
  const [A = 0, B = 0, C = 0] = plats[0] ?? [];
  for (const [v = 0, sens = 1] of [[v0, -1], [v1, 1]]) {
    const pts = contour.map((p) => point(p.x, v, p.y));
    const [pa, pb, pc] = /** @type {[number[], number[], number[]]} */ ([pts[A], pts[B], pts[C]]);
    const e = [0, 1, 2].map((k) => (pb[k] ?? 0) - (pa[k] ?? 0));
    const g = [0, 1, 2].map((k) => (pc[k] ?? 0) - (pa[k] ?? 0));
    const w = point(0, sens, 0);
    const dehors = ((e[1] ?? 0) * (g[2] ?? 0) - (e[2] ?? 0) * (g[1] ?? 0)) * ((w[0] ?? 0) - ox) + ((e[0] ?? 0) * (g[1] ?? 0) - (e[1] ?? 0) * (g[0] ?? 0)) * ((w[2] ?? 0) - oz) > 0;
    const ids = pts.map(([x = 0, y = 0, z = 0], n) => m.s(x, y, z, contour[n]?.x ?? 0, contour[n]?.y ?? 0));
    for (const [i = 0, j = 0, k = 0] of plats) m.tri(/** @type {number} */ (ids[i]), /** @type {number} */ (ids[dehors ? j : k]), /** @type {number} */ (ids[dehors ? k : j]));
  }
  // Bouts et crête.
  for (const [u, y, sens] of [[u0, crete[0]?.[1] ?? o.a, -1], [u1, crete[crete.length - 1]?.[1] ?? o.a, 1]])
    face([[u ?? 0, v0, bas, v0, bas], [u ?? 0, v1, bas, v1, bas], [u ?? 0, v1, y ?? 0, v1, y ?? 0], [u ?? 0, v0, y ?? 0, v0, y ?? 0]], [sens ?? 0, 0, 0]);
  for (let k = 1; k < crete.length; k += 1) {
    const [[a = 0, ya = 0], [b = 0, yb = 0]] = /** @type {[number[], number[]]} */ ([crete[k - 1], crete[k]]);
    // Une marche verticale regarde vers le côté bas, le reste vers le ciel.
    face([[a, v0, ya, a, v0], [b, v0, yb, b, v0], [b, v1, yb, b, v1], [a, v1, ya, a, v1]], b - a < 0.05 ? [ya > yb ? 1 : -1, 0, 0] : [0, 0, 1]);
  }
  m.peindre(dedans.teinte ?? f.teinte ?? '#d9cdb4', dedans.style ?? 'pierre');
  cintres.forEach((c, n) => {
    const milieu = o.baies[n]?.[0] ?? 0;
    let s = 0;
    for (let k = 1; k < c.length; k += 1) {
      const [[a = 0, ya = 0], [b = 0, yb = 0]] = /** @type {[number[], number[]]} */ ([c[k - 1], c[k]]);
      const l = Math.hypot(b - a, yb - ya);
      if (l < 0.01) continue;
      face([[a, v0, ya, v0, s], [b, v0, yb, v0, s + l], [b, v1, yb, v1, s + l], [a, v1, ya, v1, s]], [milieu - (a + b) / 2, 0, k === 1 || k === c.length - 1 ? 0 : -1]);
      s += l;
    }
  });
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u = 0, v = 0]) => place(u, v));
}
