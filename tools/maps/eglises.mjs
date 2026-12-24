// @ts-check
// Églises et ruines d'une vieille ville : ce qui dépasse des toits. Une coupole sur tambour posée sur le
// plan de l'église, ou un mur antique à la crête brisée. Volumes de tools/maps/volumes.mjs, sans nom de lieu.

import { aire, hasard } from './geom2d.mjs';
import { cadre, cercle, contour, mur, volume } from './volumes.mjs';
import { percer } from './voutes.mjs';

/** Plomb patiné des coupoles. */
const PLOMB = '#8b97a0';

/**
 * Coupole sur tambour à pilastres, côtes, lanternon et boule dorée.
 * @param {import('./volumes.mjs').Volumes} m @param {number} x @param {number} z @param {number} y pied du tambour
 * @param {number} r rayon du tambour @param {{ teinte?: string, tambour?: number, calotte?: number }} [o]
 */
export function coupole(m, x, z, y, r, o = {}) {
  const mur1 = { style: /** @type {const} */ ('colonnade'), teinte: '#dccdaf', travee: Math.max(1.6, (2 * Math.PI * r) / 16) };
  const t = o.tambour ?? r * 0.95;
  const c = o.calotte ?? r * 1.15;
  const plomb = { style: /** @type {const} */ ('zinc'), teinte: o.teinte ?? PLOMB };
  const pierre = { style: /** @type {const} */ ('pierre'), teinte: '#d8c9a8' };
  volume(m, { an: cercle(x, z, r, 16), y0: y - 1, y1: y + t, mur: mur1, couvert: pierre });
  volume(m, { an: cercle(x, z, r * 1.07, 16), y0: y + t - 0.12 * r, y1: y + t + 0.06 * r, mur: pierre, couvert: pierre });
  volume(m, { an: cercle(x, z, r * 0.96, 16), y0: y + t, y1: y + t + c, toit: 'dome', ht: c * 0.97, mur: pierre, couvert: plomb });
  const l = r * 0.2;
  volume(m, { an: cercle(x, z, l, 8), y0: y + t + c * 0.94, y1: y + t + c + r * 0.5, toit: 'dome', ht: l * 1.1, mur: { ...mur1, travee: l * 0.8 }, couvert: plomb });
  volume(m, { an: cercle(x, z, l * 0.22, 5), y0: y + t + c + r * 0.45, y1: y + t + c + r * 0.72, toit: 'pyramide', ht: r * 0.14, mur: { style: 'or', teinte: '#c8942c' }, couvert: { style: 'or', teinte: '#c8942c' } });
  return y + t + c + r * 0.72;
}

/**
 * Église sur l'emprise d'un bâtiment : murs clairs à grandes baies, toit de tuiles bas, coupole au tiers du long côté.
 * @param {import('./volumes.mjs').Volumes} m @param {number[][]} an @param {{ y: number, bas: number, graine: number }} b
 */
export function eglise(m, an, b) {
  const k = cadre(an);
  const h = 13 + 6 * b.graine + Math.min(5, k.V * 0.25);
  const teinte = b.graine > 0.5 ? '#d9c6a0' : '#cfa878';
  volume(m, { an, y0: b.bas, y1: b.y + h + 2.2, toit: 'croupe', ht: 2.2, mur: { style: 'fenetres', teinte, travee: 5.5, etage: h / 2 }, couvert: { style: 'tuile', teinte: '#a5603c' } });
  const r = Math.min(8.5, k.V * 0.62);
  if (r < 3) return;
  // Au tiers opposé à la façade, d'après la graine : le plan ne dit pas de quel côté est le chœur.
  const u = k.um + (b.graine * 100 % 2 > 1 ? 1 : -1) * Math.max(0, k.U - k.V) * 0.55;
  coupole(m, u * k.c - k.vm * k.n, u * k.n + k.vm * k.c, b.y + h + 1.2, r);
}

/** Édifice encore debout parmi les ruines : haut mur de brique, grandes baies, toit de tuiles. @param {import('./volumes.mjs').Volumes} m @param {number[][]} an @param {{ y: number, bas: number, graine: number }} b @param {number} h */
export function salle(m, an, b, h) {
  volume(m, { an, y0: b.bas, y1: b.y + h, toit: 'croupe', ht: 2.6, mur: { style: 'fenetres', teinte: b.graine > 0.5 ? '#a8714e' : '#b98d63', travee: 6, etage: Math.max(7, h / 2.5) }, couvert: { style: 'tuile', teinte: '#a5603c' } });
}

/**
 * Pan de brique antique sur une emprise : la crête monte et descend d'un côté à l'autre, sans toit ; un long côté
 * garde ses arches à jour.
 * @param {import('./volumes.mjs').Volumes} m @param {number[][]} plan @param {{ y: number, bas: number, graine: number }} b
 */
export function ruine(m, plan, b) {
  const an = contour(plan, 0.4);
  const s = Math.abs(aire(an));
  const plein = Math.min(12, 2.6 + Math.sqrt(s) * 0.3) * (0.6 + 0.6 * b.graine);
  const haut = an.map(([x = 0, z = 0]) => b.y + plein * (0.45 + 0.65 * hasard(Math.round(x * 3), Math.round(z * 3))));
  const f = { style: /** @type {const} */ ('pierre'), teinte: /** @type {string} */ (['#9a6f52', '#a88668', '#8d6a55', '#b39a7c'][Math.floor(b.graine * 3.99)]) };
  const dedans = { ...f, teinte: '#7d5a44' };
  an.forEach((p, i) => {
    const j = (i + 1) % an.length;
    const q = /** @type {number[]} */ (an[j]);
    const [h0 = b.y, h1 = b.y] = [haut[i], haut[j]];
    const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0));
    const pied = b.y - b.bas;
    const libre = Math.min(h0, h1) - b.y;
    if (L > 9 && libre > 4.5) {
      const [ux, uz] = [((q[0] ?? 0) - (p[0] ?? 0)) / L, ((q[1] ?? 0) - (p[1] ?? 0)) / L];
      const n = Math.min(6, Math.floor((L - 2) / 6.2));
      const pas = L / n;
      const l = Math.min(3.8, pas * 0.6);
      const cran = L * (0.3 + 0.4 * hasard(Math.round(L * 10), i));
      // Une brèche dans la crête, d'un seul côté abrupte ; l'intérieur du plan est à gauche de p → q.
      const crete = [[0, h0 - b.bas], [cran, Math.min(h0, h1) * 0.3 + Math.max(h0, h1) * 0.7 - b.bas], [cran + 0.04, libre + pied - 0.4], [Math.min(L - 0.5, cran + L * 0.22), libre + pied - 0.2], [L, h1 - b.bas]];
      percer(m, (u, v) => [(p[0] ?? 0) + ux * u - uz * v, (p[1] ?? 0) + uz * u + ux * v], b.bas, { arche: [0, 0, L, 1.1], a: 0, crete, baies: Array.from({ length: n }, (_, k) => [pas * (k + 0.5), l, pied + Math.min(7.5, libre * 0.72)]) }, f, dedans);
      return;
    }
    mur(m, p, q, b.bas, h0, h1, f);
    // Le dos du mur : sans toit, on voit dedans.
    mur(m, q, p, b.bas, h1, h0, dedans);
  });
}
