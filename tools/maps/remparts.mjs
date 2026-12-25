// @ts-check
// Remparts de brique et leurs tours : murs à créneaux en queue d'hirondelle qui suivent le terrain, tours carrées ou
// rondes à étages, toits en tente de tuiles vernissées, flèches à boule dorée. Tout est décrit par des nombres dans
// carte.json (repère à `remparts`, volume à `tour`) ; le dessin des briques est fait par la matière
// (src/drive/scene/brique.ts). Rien n'est propre à une ville.

import { boule } from './coupoles.mjs';
import { aire } from './geom2d.mjs';
import { cercle, dalle, disque } from './volumes.mjs';

/** @typedef {import('./volumes.mjs').Volumes} Volumes */
/** @typedef {import('./volumes.mjs').Face} Face */

const BRIQUE = '#8e4838';
const BLANC = '#ece4d3';
const TUILE = '#2f7355';

/** Créneaux : pas, largeur, hauteur, épaisseur, m. */
const PAS = 2.7;
const LARGE = 1.75;
const HAUT = 2.3;
const EPAIS = 0.7;

/** Pan incliné entre deux contours de même nombre de points, u et v en mètres (ou en travées). @param {Volumes} m @param {number[][]} a @param {number} ya @param {number[][]} b @param {number} yb @param {Face} f @param {number} [travees] par côté */
export function tronc(m, a, ya, b, yb, f, travees = 0) {
  m.peindre(f.teinte ?? BRIQUE, f.style ?? 'brique');
  a.forEach((p, i) => {
    const j = (i + 1) % a.length;
    const [q, P, Q] = /** @type {[number[], number[], number[]]} */ ([a[j], b[i], b[j]]);
    const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0));
    const l = Math.hypot((Q[0] ?? 0) - (P[0] ?? 0), (Q[1] ?? 0) - (P[1] ?? 0));
    const [u, v] = travees ? [travees, 1] : [L, yb - ya];
    const e = travees ? 0 : (L - l) / 2;
    m.carre([
      [p[0] ?? 0, ya, p[1] ?? 0, 0, 0],
      [P[0] ?? 0, yb, P[1] ?? 0, e, v],
      [Q[0] ?? 0, yb, Q[1] ?? 0, u - e, v],
      [q[0] ?? 0, ya, q[1] ?? 0, u, 0],
    ]);
  });
}

/**
 * Créneaux en queue d'hirondelle le long de p → q, la face dehors, en (uz, −ux).
 * @param {Volumes} m @param {number[]} p @param {number[]} q @param {number} yp @param {number} yq pied des créneaux à chaque bout
 * @param {{ pas?: number, h?: number, teinte?: string }} [o]
 */
export function creneaux(m, p, q, yp, yq, o = {}) {
  const [x0 = 0, z0 = 0] = p;
  const L = Math.hypot((q[0] ?? 0) - x0, (q[1] ?? 0) - z0);
  const [ux, uz] = [((q[0] ?? 0) - x0) / L, ((q[1] ?? 0) - z0) / L];
  const n = Math.max(1, Math.round(L / (o.pas ?? PAS)));
  const pas = L / n;
  const l = (pas * LARGE) / PAS;
  const h = o.h ?? HAUT;
  m.peindre(o.teinte ?? BRIQUE, 'brique');
  /** Point à t mètres le long, e vers l'intérieur. @param {number} t @param {number} e @param {number} y */
  const P = (t, e, y) => m.s(x0 + ux * t - uz * e, yp + ((yq - yp) * t) / L + y, z0 + uz * t + ux * e, t, y);
  for (let k = 0; k < n; k += 1) {
    const [a, b] = [(k + 0.5) * pas - l / 2, (k + 0.5) * pas + l / 2];
    const c = (a + b) / 2;
    // Face : deux pointes et une entaille.
    const f = [P(a, 0, 0), P(a, 0, h), P(c, 0, h * 0.64), P(b, 0, h), P(b, 0, 0)];
    m.tri(/** @type {number} */ (f[0]), /** @type {number} */ (f[1]), /** @type {number} */ (f[2]));
    m.tri(/** @type {number} */ (f[0]), /** @type {number} */ (f[2]), /** @type {number} */ (f[4]));
    m.tri(/** @type {number} */ (f[4]), /** @type {number} */ (f[2]), /** @type {number} */ (f[3]));
    // Deux joues, et le V du dessus, où tient la neige.
    m.quad(P(a, EPAIS, 0), P(a, EPAIS, h), P(a, 0, h), P(a, 0, 0));
    m.quad(P(b, 0, 0), P(b, 0, h), P(b, EPAIS, h), P(b, EPAIS, 0));
    m.quad(P(a, 0, h), P(a, EPAIS, h), P(c, EPAIS, h * 0.64), P(c, 0, h * 0.64));
    m.quad(P(c, 0, h * 0.64), P(c, EPAIS, h * 0.64), P(b, EPAIS, h), P(b, 0, h));
  }
}

/**
 * Ceinture de murs : `contour` fermé [u, v, u, v…] au nu extérieur, `h` : hauteur de chaque côté, `sauf` : rangs des
 * côtés non bâtis. Le pied suit le terrain par pans de 14 m.
 * @param {Volumes} m @param {{ contour: number[], h: number[], sauf?: number[], teinte?: string }} o
 * @param {{ P: (u: number, v: number) => number[], sol: (x: number, z: number) => number, emprises: number[][][] }} c
 */
export function tracerRemparts(m, o, c) {
  const pts = [];
  for (let i = 0; i < o.contour.length; i += 2) pts.push(c.P(o.contour[i] ?? 0, o.contour[i + 1] ?? 0));
  const droit = aire(pts) > 0;
  const n = pts.length;
  const teinte = o.teinte ?? BRIQUE;
  for (let i = 0; i < n; i += 1) {
    if (o.sauf?.includes(i)) continue;
    const [a, b] = /** @type {[number[], number[]]} */ (droit ? [pts[i], pts[(i + 1) % n]] : [pts[(i + 1) % n], pts[i]]);
    const h = o.h[i] ?? 12;
    const [ax = 0, az = 0] = a;
    const L = Math.hypot((b[0] ?? 0) - ax, (b[1] ?? 0) - az);
    const [ux, uz] = [((b[0] ?? 0) - ax) / L, ((b[1] ?? 0) - az) / L];
    const k = Math.max(1, Math.round(L / 14));
    // Le chemin de ronde est lissé : une droite d'un bout à l'autre du côté, au-dessus du terrain le plus haut de `h`.
    const [ya, yb] = [c.sol(ax, az) + h, c.sol(b[0] ?? 0, b[1] ?? 0) + h];
    const haut = (/** @type {number} */ t) => ya + ((yb - ya) * t) / L;
    const Q = (/** @type {number} */ t, /** @type {number} */ e) => [ax + ux * t + uz * e, az + uz * t - ux * e];
    for (let j = 0; j < k; j += 1) {
      const [t0, t1] = [(L * j) / k, (L * (j + 1)) / k];
      const [p, q, p1, q1] = [Q(t0, 0.7), Q(t1, 0.7), Q(t0, 0), Q(t1, 0)];
      const [y0, y1] = [c.sol(p[0] ?? 0, p[1] ?? 0) - 1.2, c.sol(q[0] ?? 0, q[1] ?? 0) - 1.2];
      m.peindre(teinte, 'brique');
      m.carre([[p[0] ?? 0, y0, p[1] ?? 0, t0, 0], [p1[0] ?? 0, haut(t0) - 1.1, p1[1] ?? 0, t0, haut(t0) - 1.1 - y0], [q1[0] ?? 0, haut(t1) - 1.1, q1[1] ?? 0, t1, haut(t1) - 1.1 - y1], [q[0] ?? 0, y1, q[1] ?? 0, t1, 0]]);
    }
    // Cordon de pierre, puis le parapet et ses créneaux.
    const bande = (/** @type {number} */ e, /** @type {number} */ d0, /** @type {number} */ d1, /** @type {Face} */ f) => {
      const [p, q] = [Q(0, e), Q(L, e)];
      m.peindre(f.teinte ?? BLANC, f.style ?? 'uni');
      m.carre([[p[0] ?? 0, ya + d0, p[1] ?? 0, 0, 0], [p[0] ?? 0, ya + d1, p[1] ?? 0, 0, d1 - d0], [q[0] ?? 0, yb + d1, q[1] ?? 0, L, d1 - d0], [q[0] ?? 0, yb + d0, q[1] ?? 0, L, 0]]);
    };
    bande(0.22, -1.1, -0.75, { teinte: '#c9b9a0' });
    // Dessus du cordon : la ligne de neige qui file le long du mur.
    const [s0, s1, s2, s3] = [Q(0, 0.22), Q(L, 0.22), Q(L, 0), Q(0, 0)];
    m.carre([[s0[0] ?? 0, ya - 0.75, s0[1] ?? 0], [s3[0] ?? 0, ya - 0.75, s3[1] ?? 0], [s2[0] ?? 0, yb - 0.75, s2[1] ?? 0], [s1[0] ?? 0, yb - 0.75, s1[1] ?? 0]]);
    bande(0, -0.75, 0, { teinte, style: 'brique' });
    creneaux(m, Q(0, 0), Q(L, 0), ya, yb, { teinte });
    c.emprises.push([Q(0, 1.5), Q(L, 1.5), Q(L, -6), Q(0, -6)]);
  }
}

/**
 * @typedef {object} Tour hauteurs en mètres depuis le sol
 * @property {number} u
 * @property {number} v
 * @property {number} [cap] degrés dans le repère
 * @property {number} cote côté ou diamètre au pied
 * @property {boolean} [ronde]
 * @property {number} corps sommet du corps
 * @property {number[]} [etages] hauteur de chaque étage en retrait
 * @property {number} tente hauteur du toit (0, sans étages : la tour s'arrête à ses créneaux)
 * @property {number} [lanterne] hauteur du petit étage ajouré posé sur la tente tronquée (0 : tente pointue)
 * @property {number} [fleche]
 * @property {boolean} [horloge]
 * @property {number} [blanc] pinacles et bandeaux de pierre blanche (0 à 2)
 * @property {string} [tuile]
 * @property {string} [teinte]
 */

/** @param {Volumes} m @param {Tour} o @param {{ P: (u: number, v: number) => number[], sol: (x: number, z: number) => number, axe: number, emprises: number[][][] }} c */
export function tourRempart(m, o, c) {
  const [x = 0, z = 0] = c.P(o.u, o.v);
  const y0 = c.sol(x, z);
  const cap = c.axe + ((o.cap ?? 0) * Math.PI) / 180;
  const pas0 = o.ronde ? Math.PI / 8 : Math.PI / 2;
  /** Contour au rayon r (demi-côté d'une tour carrée), jamais dédoublonné : la pointe garde ses côtés. @param {number} r */
  const S = (r) => Array.from({ length: o.ronde ? 16 : 4 }, (_, i) => [x + (o.ronde ? r : r * Math.SQRT2) * Math.cos(cap + pas0 * (i + 0.5)), z + (o.ronde ? r : r * Math.SQRT2) * Math.sin(cap + pas0 * (i + 0.5))]);
  const brique = { teinte: o.teinte ?? BRIQUE, style: /** @type {const} */ ('brique') };
  const pierre = { teinte: BLANC, style: /** @type {const} */ ('uni') };
  const tuile = { teinte: o.tuile ?? TUILE, style: /** @type {const} */ ('tuiles') };
  const blanc = o.blanc ?? 0;
  const anneau = (/** @type {number} */ r, /** @type {number} */ y, /** @type {number} */ h, /** @type {number} */ d) => {
    tronc(m, S(r), y, S(r + d), y + h * 0.4, pierre);
    tronc(m, S(r + d), y + h * 0.4, S(r + d), y + h, pierre);
    dalle(m, S(r + d), y + h, pierre);
  };
  let r = o.cote / 2;
  c.emprises.push(S(r + 0.5));
  tronc(m, S(r * 1.07), y0 - 2.5, S(r), y0 + o.corps - 2.6, brique);
  if (blanc) anneau(r, y0 + o.corps * 0.55, 0.5, 0.18);
  // Couronne en encorbellement, créneaux, et pinacles blancs aux angles.
  tronc(m, S(r), y0 + o.corps - 2.6, S(r + 0.55), y0 + o.corps - 1.7, pierre);
  tronc(m, S(r + 0.55), y0 + o.corps - 1.7, S(r + 0.55), y0 + o.corps, brique);
  dalle(m, S(r + 0.55), y0 + o.corps, brique);
  const couronne = S(r + 0.55);
  const pas = o.ronde ? 1.9 : 2;
  couronne.forEach((p, i) => creneaux(m, p, /** @type {number[]} */ (couronne[(i + 1) % couronne.length]), y0 + o.corps, y0 + o.corps, { pas, h: 1.5, teinte: blanc > 1 ? BLANC : brique.teinte }));
  // Tour découronnée : rien au-dessus des créneaux.
  if (!o.tente && !o.etages) return;
  if (blanc)
    for (const [a = 0, b = 0] of o.ronde ? [] : couronne) {
      const k = r * 0.13;
      tronc(m, cercle(a, b, k, 4, cap + Math.PI / 4), y0 + o.corps, cercle(a, b, k, 4, cap + Math.PI / 4), y0 + o.corps + 2.6, pierre);
      tronc(m, cercle(a, b, k * 1.25, 4, cap + Math.PI / 4), y0 + o.corps + 2.6, cercle(a, b, 0.05, 4, cap + Math.PI / 4), y0 + o.corps + 6, blanc > 1 ? pierre : tuile);
    }
  let y = y0 + o.corps;
  // Étages en retrait, ajourés d'arcades.
  (o.etages ?? []).forEach((h, k) => {
    r *= k ? 0.8 : 0.74;
    const travees = o.ronde ? 1 : Math.max(2, Math.round((2 * r) / 3));
    tronc(m, S(r), y, S(r), y + h * 0.82, { teinte: brique.teinte, style: 'arcades' }, travees);
    tronc(m, S(r), y + h * 0.82, S(r), y + h, brique);
    if (o.horloge && k === 0)
      for (let q = 0; q < 4; q += 1) {
        const g = cap + (q * Math.PI) / 2;
        const [nx, nz] = [Math.cos(g), Math.sin(g)];
        const R = Math.min(r * 0.86, h * 0.46);
        disque(m, [x + nx * (r + 0.2), y + h * 0.5, z + nz * (r + 0.2)], [nx, nz], R, { style: 'horloge', teinte: '#ffe2ad' }, 24);
      }
    y += h;
    anneau(r, y - 0.35, 0.5, 0.35);
    if (blanc) for (const [a = 0, b = 0] of o.ronde ? [] : S(r)) tronc(m, cercle(a, b, r * 0.12, 4, cap + Math.PI / 4), y, cercle(a, b, 0.05, 4, cap + Math.PI / 4), y + 2.8, pierre);
  });
  // Tente de tuiles, tronquée sous sa lanterne.
  const lanterne = o.lanterne ?? 0;
  const s = lanterne ? 0.34 : 0.03;
  tronc(m, S(r * 1.08), y + 0.1, S(r * s), y + o.tente, tuile);
  y += o.tente;
  if (lanterne) {
    const q = r * s;
    tronc(m, S(q), y, S(q), y + lanterne, { teinte: brique.teinte, style: 'arcades' }, 1);
    y += lanterne;
    anneau(q, y - 0.2, 0.35, 0.25);
    r = q;
  } else r *= s;
  const f = o.fleche ?? 5;
  tronc(m, S(Math.max(0.35, r * 1.15)), y + 0.1, S(0.07), y + f, tuile);
  boule(m, x, z, y + f - 0.15, Math.max(0.55, o.cote * 0.05));
}
