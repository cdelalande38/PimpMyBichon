// @ts-check
// Bateaux à quai (carte.json, « bateaux ») : des lignes d'amarrage en longitude et latitude, garnies de voiliers, de
// vedettes et de yachts à deux ou trois ponts, coque, mât et feux compris. Rien n'est propre à un port.

import { hasard } from './geom2d.mjs';

/** Coque : position le long de l'axe, demi-largeur et tonture, en part de la demi-longueur, du maître-bau et du franc-bord. */
const COUPES = [[-1, 0.8, 1], [-0.3, 1, 0.96], [0.35, 0.86, 1.06], [0.75, 0.46, 1.2], [1, 0.03, 1.34]];
const COQUES = ['#e8e6de', '#e8e6de', '#dcd8cc', '#1c2a40', '#e8e6de', '#5c2222', '#30363c'];

/**
 * Lignes d'amarrage → bateaux à poser. Un bateau dont l'avant, le milieu ou l'arrière ne flotte pas n'est pas gardé.
 * @param {Array<{ de: number[], a: number[], cotes?: number[], pas?: number, genres?: string[], taille?: number[], ecart?: number }>} lignes
 *   cotes : 1 à droite de la ligne, −1 à gauche ; pas : m entre deux places ; taille : longueurs mini et maxi, m ; ecart : de la ligne à la poupe, m
 * @param {(lon: number, lat: number) => number[]} versCarte @param {(x: number, z: number) => boolean} flotte
 */
export function amarrer(lignes, versCarte, flotte) {
  /** @type {Array<{ x: number, z: number, ux: number, uz: number, L: number, genre: string, graine: number }>} */
  const bateaux = [];
  for (const l of lignes) {
    const [x0 = 0, z0 = 0] = versCarte(l.de[0] ?? 0, l.de[1] ?? 0);
    const [x1 = 0, z1 = 0] = versCarte(l.a[0] ?? 0, l.a[1] ?? 0);
    const D = Math.hypot(x1 - x0, z1 - z0);
    const [dx, dz] = [(x1 - x0) / D, (z1 - z0) / D];
    const [mini = 9, maxi = 16] = l.taille ?? [];
    for (const cote of l.cotes ?? [1])
      for (let t = (l.pas ?? 6) / 2; t < D; t += l.pas ?? 6) {
        const [px, pz] = [x0 + dx * t, z0 + dz * t];
        const graine = hasard(Math.round(px * 3 + cote), Math.round(pz * 3));
        // Une place sur sept est vide.
        if (graine < 0.14) continue;
        const [ux, uz] = [-dz * cote, dx * cote];
        const L = mini + (maxi - mini) * hasard(Math.round(pz * 7), Math.round(px * 7 + cote));
        const e = (l.ecart ?? 2) + L / 2;
        const [x, z] = [px + ux * e, pz + uz * e];
        if (![-0.55, 0, 0.55].every((k) => flotte(x + ux * L * k, z + uz * L * k))) continue;
        const genres = l.genres ?? ['voilier', 'vedette'];
        bateaux.push({ x, z, ux, uz, L, genre: genres[Math.floor(graine * 977) % genres.length] ?? 'vedette', graine });
      }
  }
  return bateaux;
}

/**
 * @param {import('./volumes.mjs').Volumes} m @param {ReturnType<typeof amarrer>[0]} b @param {number} eau
 * @param {(x: number, z: number, y: number, teinte: string) => void} [feu] une lumière dont l'eau garde la traînée
 */
export function bateau(m, b, eau, feu) {
  const [d, B, F] = [b.L / 2, b.L * (b.genre === 'voilier' ? 0.145 : 0.125), b.L * (b.genre === 'yacht' ? 0.095 : 0.075) + 0.35];
  /** @param {number} t le long, m, + vers l'avant @param {number} v en travers @param {number} y sur l'eau */
  const P = (t, v, y) => [b.x + b.ux * t - b.uz * v, eau + y, b.z + b.uz * t + b.ux * v, t, y];
  const coque = COQUES[Math.floor(b.graine * 331) % COQUES.length] ?? '#e8e6de';
  for (let k = 0; k + 1 < COUPES.length; k += 1) {
    const [[a = 0, la = 0, ha = 0] = [], [c = 0, lc = 0, hc = 0] = []] = [COUPES[k], COUPES[k + 1]];
    m.peindre(coque, 'uni');
    m.carre([P(a * d, la * B * 0.8, -0.3), P(a * d, la * B, ha * F), P(c * d, lc * B, hc * F), P(c * d, lc * B * 0.6, -0.3)].reverse());
    m.carre([P(a * d, -la * B * 0.8, -0.3), P(a * d, -la * B, ha * F), P(c * d, -lc * B, hc * F), P(c * d, -lc * B * 0.6, -0.3)]);
    m.peindre('#a88a5e', 'uni');
    m.carre([P(a * d, -la * B, ha * F - 0.02), P(a * d, la * B, ha * F - 0.02), P(c * d, lc * B, hc * F - 0.02), P(c * d, -lc * B, hc * F - 0.02)]);
  }
  m.peindre(coque, 'uni');
  m.carre([P(-d, -0.64 * B, -0.3), P(-d, 0.64 * B, -0.3), P(-d, 0.8 * B, F), P(-d, -0.8 * B, F)]);
  /** Boîte sans dessous. @param {number} t0 @param {number} t1 @param {number} w demi-largeur @param {number} y0 @param {number} y1 @param {string} teinte @param {import('./volumes.mjs').Style} [style] @param {number} [fuite] recul du haut, à l'avant */
  const boite = (t0, t1, w, y0, y1, teinte, style = 'uni', fuite = 0) => {
    m.peindre(teinte, style);
    const bas = [P(t0, -w, y0), P(t0, w, y0), P(t1, w, y0), P(t1, -w, y0)];
    const haut = [P(t0, -w, y1), P(t0, w, y1), P(t1 - fuite, w, y1), P(t1 - fuite, -w, y1)];
    bas.forEach((p, k) => {
      const j = (k + 1) % 4;
      m.carre([p, /** @type {number[]} */ (bas[j]), /** @type {number[]} */ (haut[j]), /** @type {number[]} */ (haut[k])]);
    });
    m.carre(haut);
  };
  const allume = b.graine > 0.45;
  const vitre = allume ? '#59401f' : '#14181d';
  const verre = /** @type {import('./volumes.mjs').Style} */ (allume ? 'lueur' : 'uni');
  if (b.genre === 'voilier') {
    boite(-0.28 * d, 0.32 * d, B * 0.52, F * 0.9, F + 0.5, '#e4e0d4', 'uni', 0.8);
    boite(0.08 * d - 0.09, 0.08 * d + 0.09, 0.09, F, b.L * 1.3, '#c9c6bc');
    boite(-0.72 * d, 0.08 * d, 0.14, F + 1.35, F + 1.6, '#23344f');
    boite(0.08 * d - 0.05, 0.08 * d + 0.05, B * 0.55, b.L * 0.8, b.L * 0.8 + 0.08, '#c9c6bc');
    if (allume) boite(0.08 * d - 0.14, 0.08 * d + 0.14, 0.14, b.L * 1.3, b.L * 1.3 + 0.28, '#ffd9a0', 'lueur');
  } else {
    // Un pont tous les 2,3 m, chacun plus court : bande vitrée entre deux bandeaux clairs.
    const ponts = b.genre === 'yacht' ? (b.L > 30 ? 3 : 2) : 1;
    const e = b.genre === 'yacht' ? 2.3 : 1.7;
    for (let k = 0; k < ponts; k += 1) {
      const [t0, t1, w, y] = [(-0.72 + 0.14 * k) * d, (0.42 - 0.17 * k) * d, B * (0.8 - 0.12 * k), F * 0.95 + k * e];
      boite(t0, t1, w, y, y + e * 0.36, '#e8e6de');
      boite(t0 + 0.2, t1 - 0.15, w - 0.06, y + e * 0.36, y + e * 0.82, vitre, verre, e * 0.4);
      boite(t0 - 0.05 * d, t1 - e * 0.35, w + 0.15, y + e * 0.82, y + e, '#e8e6de');
    }
    const y = F * 0.95 + ponts * e;
    boite(-0.3 * d - 0.1, -0.3 * d + 0.1, B * 0.4, y, y + b.L * 0.075, '#e8e6de');
    if (allume) boite(-0.3 * d - 0.12, -0.3 * d + 0.12, 0.12, y + b.L * 0.075, y + b.L * 0.075 + 0.25, '#ffd9a0', 'lueur');
  }
  if (allume) feu?.(b.x, b.z, eau + (b.genre === 'voilier' ? b.L * 0.5 : F + 3), b.graine > 0.8 ? '#9fc4ff' : '#ffc98a');
}

/** Bollard de fonte au bord du quai. @param {import('./volumes.mjs').Volumes} m @param {number} x @param {number} y @param {number} z */
export function bitte(m, x, y, z) {
  m.peindre('#2a2c2e', 'uni');
  const an = [[-0.17, -0.17], [-0.17, 0.17], [0.17, 0.17], [0.17, -0.17]];
  an.forEach(([a = 0, c = 0], k) => {
    const [e = 0, f = 0] = an[(k + 1) % 4] ?? [];
    m.carre([[x + a, y - 0.1, z + c], [x + e, y - 0.1, z + f], [x + e * 1.5, y + 0.5, z + f * 1.5], [x + a * 1.5, y + 0.5, z + c * 1.5]]);
  });
  m.carre(an.map(([a = 0, c = 0]) => [x + a * 1.5, y + 0.5, z + c * 1.5]));
}
