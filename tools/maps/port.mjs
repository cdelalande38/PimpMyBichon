// @ts-check
// Port de commerce (carte.json, « port ») : ce qui borde une route de docks. Glissières de béton et piles de pneus au ras
// du dégagement, murs de conteneurs, grues de quai et portiques de parc, hangars, cuves, engins, mâts d'éclairage,
// bollards ; au large, un porte-conteneurs, un remorqueur, des bouées, un pont à haubans et une ville. Tout va dans le
// rôle « neon » (teinte et style par sommet), dessiné par src/drive/scene/docks.ts : un appel de dessin par tronçon ; ce
// qui se voit de toute la carte va dans permanent.glb. Aucun mot, aucun logo. Déterministe.

import { ShapeUtils, Vector2 } from 'three';
import { aire, hasard } from './geom2d.mjs';
import { adoucirPlace, BORDS, placePermise } from './bords.mjs';
import { Assembleur } from './maillage.mjs';
import { Pinceau, STYLES } from './neons.mjs';
import { face } from './tribunes.mjs';

/** Styles du rôle « neon » sur un port : mêmes rangs dans src/drive/scene/docks.ts (0 et 5 : villeNeon.ts). */
export const DOCKS = Object.freeze({ mat: STYLES.mat, lumiere: STYLES.lumiere, conteneur: 6, acier: 7, beton: 8, pneus: 9, hangar: 10, cuve: 11, navire: 12, ville: 13 });

/**
 * @typedef {{ x: number, z: number, ux: number, uz: number, ox: number, oz: number, y?: number }} Repere origine, marche (u), dehors (o)
 * @typedef {{ de: number, a: number, cote: string, etages: number[], rangs: number }} Bord mur de conteneurs au ras du dégagement
 * @typedef {Bord & { ecart: number, files: number }} Parc blocs de conteneurs en retrait
 * @typedef {{ s?: number, x?: number, z?: number, levee: boolean }} Grue
 * @typedef {{ s: number, w?: number[], route?: boolean, cote?: string }} Portique `route` : enjambe la chaussée
 * @typedef {{ s: number, cote: string, ecart: number, longueur: number, profondeur: number, hauteur: number }} Hangar
 * @typedef {{ bords: Bord[], parcs: Parc[], grues: Grue[], navire: { s: number, longueur: number, largeur: number }, portiques: Portique[], hangars: Hangar[], vrac: number[][],
 *   enFace?: { a: number[], b: number[], grues: number[], navire?: number }, remorqueur?: number[], bouees?: number[][], pont?: { a: number[], b: number[] }, ville?: { centre: number[], de: number, a: number, n: number } }} Port
 * @typedef {import('./tribunes.mjs').Chantier & { conf: Port, batiments: Array<{ a: number[] }>, proche: (x: number, z: number) => ({ s: number, d: number } | null), rive: (x: number, z: number) => number,
 *   reflet: (x: number, z: number, y: number, teinte: string) => void,
 *   sections: Array<{ from: number, to: number, width: number }>, step: number }} Chantier rive : distance à l'eau, négative dedans
 */

const BETON = [150, 148, 142];
const ACIER = [86, 90, 94];
const JAUNE = [226, 172, 36];
const NOIR = [22, 23, 25];
const PROJECTEUR = [226, 238, 255];
const SODIUM = [255, 178, 92];
const FEU = [255, 34, 24];
/** Peintures passées des conteneurs. */
const TEINTES = [[142, 50, 38], [36, 78, 116], [52, 100, 86], [180, 112, 42], [118, 124, 126], [190, 184, 168], [92, 44, 48], [42, 112, 134], [146, 136, 58], [98, 66, 50]];
const GRUES = [[176, 58, 42], [58, 112, 148], [196, 196, 188]];
/** Un conteneur de quarante pieds et son jeu : longueur, largeur, hauteur, m. */
const [LONG, LARGE, HAUT] = [12.4, 2.6, 2.6];
/** Recul de la glissière de béton dans le dégagement, et des pneus devant elle (mêmes nombres que tribunes.mjs), m. */
const GLISSIERE = 0.3;
const PNEUS = 0.75;
/** De la face de la glissière à l'eau, au moins : elle coiffe la bordure du quai, large de 45 cm (quais.mjs), m. */
const BORD_DU_QUAI = 0.55;

/** Outils d'un repère : u le long, w dehors, y en haut, mètres. @param {Assembleur} m @param {Repere} r */
export function outils(m, r) {
  const p = new Pinceau(m);
  const y0 = r.y ?? 0;
  const P = (/** @type {number} */ u, /** @type {number} */ w, /** @type {number} */ y) => [r.x + r.ux * u + r.ox * w, y0 + y, r.z + r.uz * u + r.oz * w];
  const N = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c) => [r.ux * a + r.ox * b, c, r.uz * a + r.oz * b];
  /** Quatre coins [u, w, y] vus de `n`. */
  const pan = (/** @type {number[][]} */ c, /** @type {number[]} */ n, /** @type {number[]} */ uv, /** @type {number[]} */ teinte, /** @type {number} */ style = DOCKS.mat, variante = 0) =>
    face(p, c.map(([u = 0, w = 0, y = 0]) => P(u, w, y)), N(n[0] ?? 0, n[1] ?? 0, n[2] ?? 0), uv, teinte, style, variante);
  /** Boîte ; faces : w vers la route, W au dos, u et U aux bouts, h dessus, b dessous. */
  const boite = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ w0, /** @type {number} */ w1, /** @type {number} */ a, /** @type {number} */ b, /** @type {number[]} */ teinte, /** @type {number} */ style = DOCKS.mat, variante = 0, faces = 'wWuUh') => {
    const [L, l, h] = [u1 - u0, w1 - w0, b - a];
    for (const f of faces) {
      if (f === 'w' || f === 'W') pan([[u0, f === 'w' ? w0 : w1, a], [u1, f === 'w' ? w0 : w1, a], [u1, f === 'w' ? w0 : w1, b], [u0, f === 'w' ? w0 : w1, b]], [0, f === 'w' ? -1 : 1, 0], [0, 0, L, h], teinte, style, variante);
      else if (f === 'u' || f === 'U') pan([[f === 'u' ? u0 : u1, w0, a], [f === 'u' ? u0 : u1, w1, a], [f === 'u' ? u0 : u1, w1, b], [f === 'u' ? u0 : u1, w0, b]], [f === 'u' ? -1 : 1, 0, 0], [0, 0, l, h], teinte, style, variante);
      else pan([[u0, w0, f === 'h' ? b : a], [u1, w0, f === 'h' ? b : a], [u1, w1, f === 'h' ? b : a], [u0, w1, f === 'h' ? b : a]], [0, 0, f === 'h' ? 1 : -1], [0, 0, L, l], teinte, style, variante);
    }
  };
  /** Barre carrée de côté `l` d'un point [u, w, y] à l'autre, sans bouts. */
  const barre = (/** @type {number[]} */ A, /** @type {number[]} */ B, /** @type {number} */ l, /** @type {number[]} */ teinte, /** @type {number} */ style = DOCKS.acier, variante = 0) => {
    const d = [0, 1, 2].map((k) => (B[k] ?? 0) - (A[k] ?? 0));
    const L = Math.hypot(...d) || 1;
    const [a = 0, b = 0, c = 0] = d.map((v) => v / L);
    // Deux axes en travers : horizontal d'abord, sinon le long du quai pour un poteau.
    const plat = Math.hypot(a, b);
    const s = plat > 0.05 ? [-b / plat, a / plat, 0] : [1, 0, 0];
    const t = [b * (s[2] ?? 0) - c * (s[1] ?? 0), c * (s[0] ?? 0) - a * (s[2] ?? 0), a * (s[1] ?? 0) - b * (s[0] ?? 0)];
    const q = (/** @type {number[]} */ o, /** @type {number} */ i, /** @type {number} */ j) => [0, 1, 2].map((k) => (o[k] ?? 0) + ((s[k] ?? 0) * i + (t[k] ?? 0) * j) * l / 2);
    for (const [i0, j0, i1, j1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
      const n = [0, 1, 2].map((k) => (s[k] ?? 0) * ((i0 ?? 0) + (i1 ?? 0)) + (t[k] ?? 0) * ((j0 ?? 0) + (j1 ?? 0)));
      pan([q(A, i0 ?? 0, j0 ?? 0), q(B, i0 ?? 0, j0 ?? 0), q(B, i1 ?? 0, j1 ?? 0), q(A, i1 ?? 0, j1 ?? 0)], n, [0, 0, L, l], teinte, style, variante);
    }
  };
  /** Cylindre d'un point à l'autre, `n` pans (pair), ses deux bouts. */
  const rouleau = (/** @type {number[]} */ A, /** @type {number[]} */ B, /** @type {number} */ r1, /** @type {number} */ n, /** @type {number[]} */ teinte, /** @type {number} */ style = DOCKS.mat, variante = 0, /** @type {number[]} */ bout = teinte, bouts = 'AB') => {
    const d = [0, 1, 2].map((k) => (B[k] ?? 0) - (A[k] ?? 0));
    const L = Math.hypot(...d) || 1;
    const [a = 0, b = 0, c = 0] = d.map((v) => v / L);
    const plat = Math.hypot(a, b);
    const s = plat > 0.05 ? [-b / plat, a / plat, 0] : [1, 0, 0];
    const t = [b * (s[2] ?? 0) - c * (s[1] ?? 0), c * (s[0] ?? 0) - a * (s[2] ?? 0), a * (s[1] ?? 0) - b * (s[0] ?? 0)];
    const q = (/** @type {number[]} */ o, /** @type {number} */ k) => { const f = (k / n) * 2 * Math.PI; return [0, 1, 2].map((e) => (o[e] ?? 0) + ((s[e] ?? 0) * Math.cos(f) + (t[e] ?? 0) * Math.sin(f)) * r1); };
    const pas = (2 * Math.PI * r1) / n;
    for (let k = 0; k < n; k += 1) {
      const f = ((k + 0.5) / n) * 2 * Math.PI;
      pan([q(A, k), q(A, k + 1), q(B, k + 1), q(B, k)], [0, 1, 2].map((e) => (s[e] ?? 0) * Math.cos(f) + (t[e] ?? 0) * Math.sin(f)), [k * pas, 0, (k + 1) * pas, L], teinte, style, variante);
    }
    for (const e of bouts) for (let i = 0; i < n / 2 - 1; i += 1) pan([i, i + 1, n - 2 - i, n - 1 - i].map((k) => q(e === 'A' ? A : B, k)), e === 'A' ? [-a, -b, -c] : [a, b, c], [0, 0, r1, r1], bout, DOCKS.mat);
  };
  return { p, P, N, pan, boite, barre, rouleau };
}

/** @typedef {ReturnType<typeof outils>} Outils */

/** Un conteneur posé seul (remorque, sous une grue). @param {Outils} o @param {number} u @param {number} w @param {number} y @param {number} graine */
function conteneur(o, u, w, y, graine) {
  const teinte = TEINTES[Math.floor(hasard(graine, 5) * TEINTES.length)] ?? BETON;
  o.boite(u, u + LONG, w, w + LARGE, y, y + HAUT, teinte, DOCKS.conteneur, 0, 'wW');
  o.boite(u, u + LONG, w, w + LARGE, y, y + HAUT, teinte, DOCKS.conteneur, 2, 'uU');
  o.boite(u, u + LONG, w, w + LARGE, y, y + HAUT, teinte, DOCKS.conteneur, 4, 'h');
}

/**
 * Bloc de conteneurs : n en long, m en travers, `h(i, j)` étages. Seules les faces qui se voient sont posées.
 * @param {Outils} o @param {{ n: number, m: number, h: (i: number, j: number) => number, u: number, w: number, y?: number, graine: number }} c @returns {number} conteneurs
 */
export function pile(o, { n, m, h, u, w, y = 0, graine }) {
  const H = (/** @type {number} */ i, /** @type {number} */ j) => (i < 0 || j < 0 || i >= n || j >= m ? 0 : h(i, j));
  let total = 0;
  for (let i = 0; i < n; i += 1)
    for (let j = 0; j < m; j += 1)
      for (let k = 0; k < H(i, j); k += 1) {
        const g = graine * 131 + i * 17 + j * 5 + k * 71;
        total += 1;
        // Un sur cinq : deux conteneurs de vingt pieds bout à bout.
        const courts = hasard(g, 1) < 0.2;
        for (const d of courts ? [0, 1] : [0]) {
          const eclat = 0.82 + 0.3 * hasard(g, 7 + d);
          const teinte = (TEINTES[Math.floor(hasard(g, 3 + d) * TEINTES.length)] ?? BETON).map((v) => Math.min(255, v * eclat));
          const [a, b] = courts ? [u + (i + d / 2) * LONG, u + (i + (d + 1) / 2) * LONG] : [u + i * LONG, u + (i + 1) * LONG];
          const [w0, y0] = [w + j * LARGE, y + k * HAUT];
          const pose = (/** @type {string} */ faces, /** @type {number} */ v) => o.boite(a, b, w0, w0 + LARGE, y0, y0 + HAUT, teinte, DOCKS.conteneur, v, faces);
          const cote = (H(i, j - 1) <= k ? 'w' : '') + (H(i, j + 1) <= k ? 'W' : '');
          if (cote) pose(cote, courts ? 1 : 0);
          if (d === 0 && H(i - 1, j) <= k) pose('u', hasard(g, 9) < 0.55 ? 2 : 3);
          if ((!courts || d === 1) && H(i + 1, j) <= k) pose('U', hasard(g, 11) < 0.55 ? 2 : 3);
          if (k === H(i, j) - 1) pose('h', 4);
        }
      }
  return total;
}

/** Étages d'un bloc : une hauteur moyenne par bloc, un étage de plus ou de moins d'une colonne à l'autre. @param {number[]} etages @param {number} graine */
const etager = ([bas = 1, haut = 3], graine) => {
  const base = bas + hasard(graine, 21) * (haut - bas);
  return (/** @type {number} */ i, /** @type {number} */ j) => Math.max(bas, Math.min(haut, Math.round(base + 1.7 * (hasard(graine + i * 7, 23 + j) - 0.5))));
};

/** Grue de quai : portique sur rails, poutre, flèche baissée sur le navire ou levée, haubans. Origine au bord de l'eau, w vers l'eau. @param {Outils} o @param {{ voie: number, levee: boolean, graine: number }} c */
export function grue(o, { voie, levee, graine }) {
  const teinte = GRUES[graine % GRUES.length] ?? ACIER;
  const [E, T] = [-1.8, -1.8 - voie];
  const [H, A, U] = [33, 53, 9];
  const { barre, boite } = o;
  for (const w of [E, T]) {
    for (const u of [-U, U]) {
      barre([u, w, 2], [u, w, H + 2], 1.5, teinte);
      for (const k of [-2.6, 0.4]) boite(u + k, u + k + 2.2, w - 0.6, w + 0.6, 0, 1.1, NOIR);
      boite(u - 1.05, u + 1.05, w - 1.05, w + 1.05, 2.2, 5.4, JAUNE, DOCKS.acier, 1, 'wWuU');
    }
    boite(-U - 3, U + 3, w - 0.8, w + 0.8, 1.1, 2.5, teinte, DOCKS.acier, 0, 'wWuUhb');
    barre([-U, w, 14.5], [U, w, 14.5], 1.2, teinte);
    barre([-U, w, H + 1], [U, w, H + 1], 1.4, teinte);
  }
  for (const u of [-U, U]) {
    barre([u, T, 14.5], [u, E, 14.5], 1.4, teinte);
    barre([u, T, H + 1], [u, E, H + 1], 1.2, teinte);
    barre([u, T, 15], [u, E, H], 0.8, teinte);
    barre([u, E, H + 1], [u * 0.35, E + 1.5, A], 1, teinte);
    barre([u * 0.35, E + 1.5, A], [u, T, H + 1], 0.7, teinte);
  }
  barre([-3.6, E + 1.5, A], [3.6, E + 1.5, A], 1.1, teinte);
  // Poutre fixe et flèche, deux caissons jumeaux.
  const [w0, pied, portee, y] = [T - 14, E + 2.5, 40, H + 1.6];
  const angle = levee ? 1.38 : 0;
  const bout = (/** @type {number} */ t) => [pied + Math.cos(angle) * t, y + Math.sin(angle) * t];
  for (const u of [-3, 3]) {
    barre([u, w0, y], [u, pied, y], 1.3, teinte);
    const [bw = 0, by = 0] = bout(portee);
    barre([u, pied, y], [u, bw, by], 1.2, teinte);
    for (const t of [18, 36]) { const [sw = 0, sy = 0] = bout(t); barre([u * 0.9, E + 1.5, A], [u, sw, sy], 0.24, ACIER); }
    barre([u * 0.9, E + 1.5, A], [u, w0 + 3, y], 0.24, ACIER);
  }
  for (let t = 4; t <= portee; t += 9) { const [sw = 0, sy = 0] = bout(t); barre([-3, sw, sy], [3, sw, sy], 0.5, teinte); }
  for (let w = w0; w < pied; w += 9) barre([-3, w, y], [3, w, y], 0.5, teinte);
  // Passerelles éclairées, une lampe tous les trois mètres.
  for (const u of [-3.9, 3.9]) o.pan([[u, w0, y - 0.5], [u, pied, y - 0.5], [u, pied, y + 0.6], [u, w0, y + 0.6]], [Math.sign(u), 0, 0], [0, 0, pied - w0, 1.1], SODIUM, DOCKS.acier, 3);
  boite(-4.2, 4.2, w0 + 1, w0 + 10, y + 0.8, y + 5.6, [188, 190, 186], DOCKS.hangar, 1);
  // Chariot, cabine, palonnier et sa charge.
  const wc = levee ? -voie * 0.5 : 13;
  boite(-3.2, 3.2, wc - 2, wc + 2, y - 1.4, y - 0.7, ACIER, DOCKS.mat, 0, 'wWuUhb');
  boite(3.4, 5.8, wc - 1.2, wc + 1.4, y - 4, y - 1.4, [210, 214, 212], DOCKS.mat, 0, 'wWuUhb');
  boite(3.5, 5.7, wc + 1.42, wc + 1.44, y - 3.2, y - 1.9, [255, 226, 170], DOCKS.lumiere, 0, 'W');
  const yc = levee ? 22 : 17 + 8 * hasard(graine, 4);
  for (const a of [-2.4, 2.4]) for (const b of [-0.9, 0.9]) barre([a, wc + b, y - 1.4], [a, wc + b, yc + 0.5], 0.09, NOIR, DOCKS.mat);
  boite(-6.1, 6.1, wc - 1.2, wc + 1.2, yc, yc + 0.5, JAUNE, DOCKS.mat, 0, 'wWuUhb');
  if (!levee) conteneur(o, -LONG / 2, wc - LARGE / 2, yc - HAUT, graine);
  // Projecteurs froids sous la poutre, feux rouges aux points hauts.
  for (let w = w0 + 12; w < pied; w += 11) boite(-2, 2, w, w + 0.7, y - 0.95, y - 0.72, PROJECTEUR, DOCKS.lumiere, 1, 'wWuUb');
  if (!levee) for (const t of [10, 22, 34]) boite(-2, 2, pied + t, pied + t + 0.7, y - 0.95, y - 0.72, PROJECTEUR, DOCKS.lumiere, 1, 'wWuUb');
  const [bw = 0, by = 0] = bout(portee);
  for (const [u, w, h] of [[-3, bw, by + 0.8], [3, bw, by + 0.8], [0, E + 1.5, A + 0.8], [0, w0, y + 6]]) boite((u ?? 0) - 0.45, (u ?? 0) + 0.45, (w ?? 0) - 0.45, (w ?? 0) + 0.45, h ?? 0, (h ?? 0) + 0.9, FEU, DOCKS.lumiere, 1);
  // Échelle à crinoline le long d'une jambe.
  for (const s of [-1, 1]) o.pan([[-U - 0.8, T + 1, 2.5], [-U - 0.8, T + 2.6, 2.5], [-U - 0.8, T + 2.6, H], [-U - 0.8, T + 1, H]], [s, 0, 0], [0, 0, 1.6, H - 2.5], ACIER, DOCKS.acier, 2);
}

/** Portique de parc sur pneus, de w0 à w1. @param {Outils} o @param {number} w0 @param {number} w1 @param {number} graine */
export function portique(o, w0, w1, graine) {
  const teinte = [[206, 206, 198], [214, 160, 40], [70, 118, 150]][graine % 3] ?? ACIER;
  const [U, H] = [5.4, 18.5];
  for (const w of [w0, w1]) {
    for (const u of [-U, U]) {
      o.barre([u, w, 1.5], [u * 0.72, w, H], 0.95, teinte);
      o.rouleau([u - 0.9, w - 0.42, 0.75], [u - 0.9, w + 0.42, 0.75], 0.75, 10, NOIR);
      o.rouleau([u + 0.9, w - 0.42, 0.75], [u + 0.9, w + 0.42, 0.75], 0.75, 10, NOIR);
    }
    o.boite(-U - 1.8, U + 1.8, w - 0.55, w + 0.55, 1.3, 2.4, JAUNE, DOCKS.acier, 1, 'wWuUhb');
    o.boite(-2, 1.4, w - 0.8, w + 0.8, 2.4, 4.6, [196, 198, 194], DOCKS.hangar, 1);
  }
  for (const u of [-U * 0.72, U * 0.72]) {
    o.boite(u - 0.55, u + 0.55, w0 - 1, w1 + 1, H, H + 1.7, teinte, DOCKS.acier, 0, 'wWuUhb');
    o.pan([[u + Math.sign(u) * 0.6, w0, H + 1.7], [u + Math.sign(u) * 0.6, w1, H + 1.7], [u + Math.sign(u) * 0.6, w1, H + 2.7], [u + Math.sign(u) * 0.6, w0, H + 2.7]], [Math.sign(u), 0, 0], [0, 0, w1 - w0, 1], SODIUM, DOCKS.acier, 3);
  }
  const wc = w0 + (w1 - w0) * (0.3 + 0.4 * hasard(graine, 2));
  o.boite(-U * 0.72, U * 0.72, wc - 1.8, wc + 1.8, H + 1.7, H + 3, ACIER, DOCKS.mat, 0, 'wWuUhb');
  o.boite(1, 3.2, wc + 1.9, wc + 4, H - 2.7, H - 0.3, [206, 210, 208], DOCKS.mat, 0, 'wWuUhb');
  o.boite(1.1, 3.1, wc + 4.01, wc + 4.03, H - 1.9, H - 0.8, [255, 226, 170], DOCKS.lumiere, 0, 'W');
  for (const u of [-2.4, 2.4]) o.barre([u, wc, H + 1.7], [u, wc, 13.4], 0.09, NOIR, DOCKS.mat);
  o.boite(-6.1, 6.1, wc - 1.2, wc + 1.2, 12.9, 13.4, JAUNE, DOCKS.mat, 0, 'wWuUhb');
  for (const w of [w0 + 3, (w0 + w1) / 2, w1 - 3]) for (const u of [-U * 0.72, U * 0.72]) o.boite(u - 0.5, u + 0.5, w - 0.8, w + 0.8, H - 0.3, H, PROJECTEUR, DOCKS.lumiere, 1, 'wWuUb');
  for (const w of [w0, w1]) o.boite(-0.3, 0.3, w - 0.3, w + 0.3, H + 1.7, H + 2.4, FEU, DOCKS.lumiere, 1);
}

/** Mât d'éclairage de trente mètres, couronne de projecteurs. @param {Outils} o */
function mat(o) {
  o.boite(-0.9, 0.9, -0.9, 0.9, 0, 0.7, BETON, DOCKS.beton, 2);
  o.rouleau([0, 0, 0.7], [0, 0, 16], 0.36, 8, [128, 132, 134], DOCKS.mat, 0, ACIER, '');
  o.rouleau([0, 0, 16], [0, 0, 30], 0.22, 8, [128, 132, 134], DOCKS.mat, 0, ACIER, '');
  o.boite(-1.7, 1.7, -1.7, 1.7, 29.4, 29.7, ACIER, DOCKS.mat, 0, 'wWuUhb');
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
    for (const k of [-0.9, 0.9]) {
      const [u, w] = [(a ?? 0) * 1.9 + (b ?? 0) * k, (b ?? 0) * 1.9 + (a ?? 0) * k];
      const [du, dw] = [(b ?? 0) * 0.62, (a ?? 0) * 0.62];
      o.pan([[u - du, w - dw, 28.6], [u + du, w + dw, 28.6], [u + du + (a ?? 0) * 0.5, w + dw + (b ?? 0) * 0.5, 29.6], [u - du + (a ?? 0) * 0.5, w - dw + (b ?? 0) * 0.5, 29.6]], [a ?? 0, b ?? 0, -0.6], [0, 0, 1, 1], PROJECTEUR, DOCKS.lumiere, 1);
    }
  o.boite(-0.3, 0.3, -0.3, 0.3, 30, 30.6, FEU, DOCKS.lumiere, 1);
}

/** Hangar : quai de chargement et portes sur la route, bardage, toit à deux pentes, auvent. @param {Outils} o @param {Hangar} c */
function hangar(o, { ecart: w0, longueur, profondeur, hauteur: h }) {
  const [L, w1] = [longueur / 2, w0 + profondeur];
  const faite = h + profondeur * 0.13;
  const wm = (w0 + w1) / 2;
  const bardage = [168, 174, 172];
  o.boite(-L, L, w0, w1, 0, h, bardage, DOCKS.hangar, 0, 'w');
  o.boite(-L, L, w0, w1, 0, h, bardage, DOCKS.hangar, 1, 'WuU');
  for (const [u, n] of [[-L, -1], [L, 1]]) o.pan([[u ?? 0, w0, h], [u ?? 0, w1, h], [u ?? 0, wm, faite], [u ?? 0, wm, faite]], [n ?? 0, 0, 0], [0, 0, profondeur, faite - h], bardage, DOCKS.hangar, 1);
  o.pan([[-L - 0.4, w0 - 0.6, h - 0.1], [L + 0.4, w0 - 0.6, h - 0.1], [L + 0.4, wm, faite], [-L - 0.4, wm, faite]], [0, -0.2, 1], [0, 0, 2 * L, profondeur / 2], [96, 104, 108], DOCKS.hangar, 2);
  o.pan([[-L - 0.4, w1 + 0.6, h - 0.1], [L + 0.4, w1 + 0.6, h - 0.1], [L + 0.4, wm, faite], [-L - 0.4, wm, faite]], [0, 0.2, 1], [0, 0, 2 * L, profondeur / 2], [96, 104, 108], DOCKS.hangar, 2);
  o.boite(-L, L, w0 - 2.4, w0, 0, 1.15, BETON, DOCKS.beton, 2, 'wuUh');
  o.boite(-L, L, w0 - 3.4, w0, 5.5, 5.75, [120, 126, 128], DOCKS.mat, 0, 'wuUhb');
  for (let u = -L + 4; u < L; u += 8) o.boite(u - 0.8, u + 0.8, w0 - 1.8, w0 - 1.5, 5.4, 5.48, SODIUM, DOCKS.lumiere, 1, 'wWb');
}

/** Bâtiment relevé (OpenStreetMap) : cuve s'il est rond, hangar à toit plat sinon. @param {Assembleur} m @param {number[][]} an trigonométrique ou non @param {number} graine @returns {{ x: number, z: number, r: number } | null} le centre et le rayon d'une cuve */
export function releve(m, an, graine) {
  const S = Math.abs(aire(an));
  const perimetre = an.reduce((s, p, i) => { const q = an[(i + 1) % an.length] ?? p; return s + Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)); }, 0);
  const [cx, cz] = [0, 1].map((k) => an.reduce((s, p) => s + (p[k] ?? 0), 0) / an.length);
  const o = outils(m, { x: 0, z: 0, ux: 1, uz: 0, ox: 0, oz: 1 });
  if (an.length >= 9 && (4 * Math.PI * S) / perimetre ** 2 > 0.9) {
    const r = Math.sqrt(S / Math.PI);
    const h = 9 + 5 * hasard(graine, 31);
    const [x, z] = [cx ?? 0, cz ?? 0];
    const teinte = [[206, 204, 194], [186, 192, 194], [198, 188, 164]][graine % 3] ?? BETON;
    o.rouleau([x, z, 0], [x, z, h], r, 24, teinte, DOCKS.cuve, 0, teinte.map((v) => v * 0.8), 'B');
    // Garde-corps, merlon de rétention et une lampe rouge.
    o.rouleau([x, z, h], [x, z, h + 1], r - 0.1, 24, ACIER, DOCKS.acier, 2, ACIER, '');
    o.boite(x - 0.3, x + 0.3, z - 0.3, z + 0.3, h, h + 1.6, FEU, DOCKS.lumiere, 1);
    return { x, z, r };
  }
  const h = S < 250 ? 5.5 : S < 1500 ? 8.5 : 12;
  const sens = aire(an) > 0 ? 1 : -1;
  const teinte = [[166, 172, 172], [150, 160, 150], [176, 164, 144], [132, 148, 160]][graine % 4] ?? BETON;
  an.forEach((p, i) => {
    const q = an[(i + 1) % an.length] ?? p;
    const [dx, dz] = [(q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)];
    const l = Math.hypot(dx, dz);
    if (l < 0.3) return;
    o.pan([[p[0] ?? 0, p[1] ?? 0, 0], [q[0] ?? 0, q[1] ?? 0, 0], [q[0] ?? 0, q[1] ?? 0, h], [p[0] ?? 0, p[1] ?? 0, h]], [dz * sens, -dx * sens, 0], [0, 0, l, h], teinte, DOCKS.hangar, l > 18 && S > 250 ? 0 : 1);
  });
  for (const [a = 0, b = 0, c = 0] of ShapeUtils.triangulateShape(an.map(([x = 0, z = 0]) => new Vector2(x, z)), [])) {
    const [A, B, C] = [a, b, c].map((k) => [an[k]?.[0] ?? 0, an[k]?.[1] ?? 0, h]);
    o.pan([A ?? [], B ?? [], C ?? [], C ?? []], [0, 0, 1], [0, 0, 1, 1], [104, 110, 112], DOCKS.mat, 1);
  }
  return null;
}

/** Ce qui traîne sur un quai, une fabrique par nature : longueur, profondeur, pose. @type {Array<{ l: number, p: number, pose: (o: Outils, g: number) => void }>} */
const VRAC = [
  // Bobines de tôle sur leurs cales.
  { l: 7, p: 2.2, pose: (o) => { for (const u of [-2.2, 0, 2.2]) { o.rouleau([u, 0.3, 0.95], [u, 1.8, 0.95], 0.85, 12, [128, 134, 140], DOCKS.mat, 1, [84, 88, 92]); o.boite(u - 0.9, u + 0.9, 0.2, 1.9, 0, 0.18, [110, 84, 54]); } } },
  // Palettes et caisses.
  { l: 6, p: 2.6, pose: (o, g) => { for (const [u, w, h] of [[-2.2, 0.2, 1.6], [-0.9, 0.3, 0.75], [0.6, 0.2, 2.1], [1.9, 0.5, 1.1]]) { const y = (h ?? 1) * (0.7 + 0.6 * hasard(g, (u ?? 0) * 10)); o.boite((u ?? 0) - 0.6, (u ?? 0) + 0.6, w ?? 0, (w ?? 0) + 1.1, 0, y, [138, 102, 62], DOCKS.beton, 3); } } },
  // Chariot élévateur.
  { l: 4.6, p: 2, pose: (o) => {
    o.boite(-1.3, 1.1, 0.3, 1.7, 0.45, 1.25, JAUNE); o.boite(-1.35, -0.6, 0.35, 1.65, 0.4, 1.5, NOIR);
    for (const [u, w] of [[-0.4, 0.4], [0.9, 0.4], [-0.4, 1.6], [0.9, 1.6]]) o.barre([u ?? 0, w ?? 0, 1.2], [(u ?? 0) - 0.1, w ?? 0, 2.4], 0.09, NOIR, DOCKS.mat);
    o.boite(-0.6, 1, 0.3, 1.7, 2.4, 2.5, NOIR); for (const w of [0.55, 1.35]) { o.barre([1.35, w, 0.1], [1.35, w, 3.1], 0.14, ACIER, DOCKS.mat); o.boite(1.4, 2.6, w - 0.07, w + 0.07, 0.12, 0.18, ACIER); }
    for (const u of [-0.85, 0.75]) o.rouleau([u, 0.25, 0.38], [u, 1.75, 0.38], 0.38, 10, NOIR, DOCKS.mat, 0, [120, 122, 120]);
    o.boite(-0.1, 0.1, 0.9, 1.1, 2.5, 2.7, [255, 150, 20], DOCKS.lumiere, 1);
  } },
  // Semi-remorque et son conteneur, le long de la route.
  { l: 15.6, p: 2.8, pose: (o, g) => {
    o.boite(-6.6, 6.2, 0.9, 1.9, 0.95, 1.25, NOIR, DOCKS.mat, 0, 'wWuUb'); conteneur(o, -6.4, 0.1, 1.25, g);
    for (const u of [3.2, 4.5, 5.8]) o.rouleau([u, 0.05, 0.5], [u, 2.75, 0.5], 0.5, 12, NOIR, DOCKS.mat, 0, [104, 106, 106]);
    for (const w of [0.5, 2.3]) o.boite(-5.2, -5, w - 0.1, w + 0.1, 0, 1, ACIER);
  } },
  // Tracteur et semi-remorque attelés.
  { l: 18.5, p: 2.8, pose: (o, g) => {
    const cabine = [[182, 184, 180], [60, 98, 132], [150, 54, 44]][g % 3] ?? ACIER;
    o.boite(-5, 8, 0.9, 1.9, 0.95, 1.25, NOIR, DOCKS.mat, 0, 'wWuUb'); conteneur(o, -4.6, 0.1, 1.25, g + 3);
    o.boite(-9, -6.7, 0.15, 2.65, 0.6, 3.1, cabine); o.boite(-9.02, -8.98, 0.35, 2.45, 1.8, 2.8, [18, 24, 30], DOCKS.mat, 0, 'u'); o.boite(-8.6, -7.6, 0.13, 2.67, 1.8, 2.7, [18, 24, 30], DOCKS.mat, 0, 'wW');
    o.boite(-6.8, -4.8, 0.7, 2.1, 0.7, 1, NOIR);
    for (const u of [-8.2, -5.6, 5, 6.3, 7.6]) o.rouleau([u, 0.05, 0.5], [u, 2.75, 0.5], 0.5, 12, NOIR, DOCKS.mat, 0, [104, 106, 106]);
  } },
  // Tourets de câble.
  { l: 6, p: 2, pose: (o) => { for (const u of [-1.6, 1.6]) { for (const w of [0.2, 1.5]) o.rouleau([u, w, 1.3], [u, w + 0.12, 1.3], 1.3, 14, [142, 108, 66], DOCKS.mat, 1, [150, 116, 72]); o.rouleau([u, 0.3, 1.3], [u, 1.5, 1.3], 0.85, 12, [30, 32, 36], DOCKS.mat, 0, NOIR, ''); } } },
  // Fûts.
  { l: 4.4, p: 2.2, pose: (o, g) => { for (let k = 0; k < 8; k += 1) o.rouleau([-1.6 + (k % 4) * 0.72, 0.5 + Math.floor(k / 4) * 0.72, 0], [-1.6 + (k % 4) * 0.72, 0.5 + Math.floor(k / 4) * 0.72, 0.9], 0.31, 8, TEINTES[(g + (k % 3 ? 1 : 0)) % TEINTES.length] ?? ACIER, DOCKS.mat, 1, ACIER, 'B'); } },
  // Groupe électrogène et sa rampe de projecteurs.
  { l: 4, p: 2.2, pose: (o) => { o.boite(-1.5, 1.5, 0.3, 1.9, 0.35, 1.9, [214, 150, 34], DOCKS.hangar, 1); o.rouleau([-0.9, 0.2, 0.35], [-0.9, 2, 0.35], 0.35, 10, NOIR); o.rouleau([0.9, 0.2, 0.35], [0.9, 2, 0.35], 0.35, 10, NOIR); o.barre([1, 1.1, 1.9], [1, 1.1, 6.4], 0.14, ACIER, DOCKS.mat); o.boite(0, 2, 1, 1.2, 6.2, 6.7, PROJECTEUR, DOCKS.lumiere, 1); } },
  // Benne.
  { l: 6.6, p: 2.6, pose: (o, g) => { o.boite(-3, 3, 0.2, 2.4, 0.2, 1.9, TEINTES[g % TEINTES.length] ?? ACIER, DOCKS.acier, 0, 'wWuU'); o.boite(-2.9, 2.9, 0.3, 2.3, 1.5, 1.55, [60, 50, 42], DOCKS.mat, 1, 'h'); } },
  // Pneus en vrac.
  { l: 4, p: 2, pose: (o) => { for (const [u, w, n] of [[-1.1, 0.7, 4], [0, 0.8, 6], [1.1, 0.6, 3]]) o.rouleau([u ?? 0, w ?? 0, 0], [u ?? 0, w ?? 0, (n ?? 1) * 0.27], 0.5, 12, [40, 40, 42], DOCKS.pneus, 0, [18, 18, 19], 'B'); } },
];

/** Demi-largeur du porte-conteneurs, de la poupe à l'étrave, part de la plus grande. @param {number} t de 0 à 1 */
export const galbe = (t) => (t < 0.06 ? 0.84 + 0.16 * (t / 0.06) : t < 0.8 ? 1 : Math.max(0.02, Math.cos(((t - 0.8) / 0.2) * (Math.PI / 2)) ** 0.8));

/** Porte-conteneurs à quai : coque, ponts, piles, château éclairé. Axe en w = 0, étrave vers +u, flottaison en y = eau. @param {Outils} o @param {{ longueur: number, largeur: number, eau: number, graine: number }} c */
export function navire(o, { longueur: L, largeur: B, eau, graine }) {
  const teinte = graine % 2 ? [120, 40, 34] : [28, 48, 72];
  const pont = eau + 11;
  const n = 26;
  const st = Array.from({ length: n + 1 }, (_, k) => { const t = k / n; return { u: (t - 0.5) * L, d: (B / 2) * galbe(t), f: (B / 2) * galbe(Math.min(1, t * 1.0 + (t > 0.75 ? (t - 0.75) * 0.22 : 0))), y: pont + (t > 0.9 ? 3.4 : 0) }; });
  for (let k = 0; k < n; k += 1) {
    const [a, b] = [st[k], st[k + 1]];
    if (!a || !b) continue;
    // Flanc : plus fin à la flottaison qu'au pont, vers l'étrave.
    for (const s of [-1, 1]) o.pan([[a.u, a.f * s, eau - 1], [b.u, b.f * s, eau - 1], [b.u, b.d * s, b.y], [a.u, a.d * s, a.y]], [0.05, s, 0], [a.u, -1, b.u, b.y - eau], teinte, DOCKS.navire, 0);
    o.pan([[a.u, -a.d, a.y], [b.u, -b.d, b.y], [b.u, b.d, b.y], [a.u, a.d, a.y]], [0, 0, 1], [0, 0, 1, 1], [92, 60, 48], DOCKS.mat, 1);
    // Garde-corps du pont.
    for (const s of [-1, 1]) o.pan([[a.u, a.d * s, a.y], [b.u, b.d * s, b.y], [b.u, b.d * s, b.y + 1.2], [a.u, a.d * s, a.y + 1.2]], [0, s, 0], [a.u, 0, b.u, 1.2], [210, 210, 204], DOCKS.acier, 2);
  }
  o.pan([[-L / 2, -(st[0]?.f ?? 0), eau - 1], [-L / 2, st[0]?.f ?? 0, eau - 1], [-L / 2, st[0]?.d ?? 0, pont], [-L / 2, -(st[0]?.d ?? 0), pont]], [-1, 0, 0], [0, -1, B * 0.84, pont - eau], teinte, DOCKS.navire, 0);
  // Château, aux deux tiers arrière : ponts vitrés, ailerons de passerelle, mât, cheminée.
  const c0 = -L * 0.33;
  o.boite(c0, c0 + 12, -B * 0.42, B * 0.42, pont, pont + 27, [214, 214, 208], DOCKS.navire, 1);
  o.boite(c0 + 1, c0 + 10, -B * 0.52, B * 0.52, pont + 27, pont + 30, [222, 222, 216], DOCKS.navire, 2, 'wWuUhb');
  o.boite(c0 - 9, c0 - 3, -4, 4, pont, pont + 27, teinte, DOCKS.acier, 0);
  o.barre([c0 + 5, 0, pont + 30], [c0 + 5, 0, pont + 39], 0.5, [214, 214, 208], DOCKS.mat);
  o.barre([c0 + 5, -4, pont + 35], [c0 + 5, 4, pont + 35], 0.3, [214, 214, 208], DOCKS.mat);
  o.boite(c0 + 4.6, c0 + 5.4, -0.4, 0.4, pont + 39, pont + 39.8, FEU, DOCKS.lumiere, 1);
  o.barre([L * 0.46, 0, pont + 3], [L * 0.46, 0, pont + 15], 0.5, [214, 214, 208], DOCKS.mat);
  o.boite(L * 0.46 - 0.4, L * 0.46 + 0.4, -0.4, 0.4, pont + 15, pont + 15.8, [255, 250, 236], DOCKS.lumiere, 1);
  for (const s of [-1, 1]) for (const u of [c0 - 0.4, c0 + 12.05]) o.boite(u, u + 0.35, s * B * 0.3 - 1.2, s * B * 0.3 + 1.2, pont + 20, pont + 20.7, PROJECTEUR, DOCKS.lumiere, 1, 'uU');
  // Piles : groupes de deux travées, entre des ponts de saisissage.
  let g = 0;
  for (let u = -L * 0.48; u + 2 * LONG < L * 0.4; u += 2 * LONG + 1.8, g += 1) {
    if (u + 2 * LONG > c0 - 10 && u < c0 + 13) { u = c0 + 13.5 - 2 * LONG - 1.8; continue; }
    const m = Math.floor((B * Math.min(galbe((u + L / 2) / L), galbe((u + 2 * LONG + L / 2) / L)) - 1) / LARGE);
    const base = 4 + 2.4 * hasard(graine + g, 41);
    pile(o, { n: 2, m, u, w: (-m * LARGE) / 2, y: pont + 1, graine: graine * 7 + g, h: (i, j) => Math.max(2, Math.round(base + 1.6 * (hasard(g * 11 + i, 43 + Math.floor(j / 3)) - 0.5))) });
  }
}

/** Remorqueur. @param {Outils} o @param {number} eau */
function remorqueur(o, eau) {
  const st = [[-13, 3.6], [-9, 4.4], [4, 4.4], [9, 3.2], [13, 0.4]];
  st.forEach(([u = 0, d = 0], k) => {
    const [v = 0, e = 0] = st[k + 1] ?? [];
    if (!st[k + 1]) return;
    for (const s of [-1, 1]) o.pan([[u, d * 0.86 * s, eau - 0.6], [v, e * 0.86 * s, eau - 0.6], [v, e * s, eau + 2.6 + (v > 5 ? 1 : 0)], [u, d * s, eau + 2.6 + (u > 5 ? 1 : 0)]], [0.05, s, 0], [u, -0.6, v, 2.6], [150, 44, 34], DOCKS.navire, 0);
    o.pan([[u, -d, eau + 2.4], [v, -e, eau + 2.4], [v, e, eau + 2.4], [u, d, eau + 2.4]], [0, 0, 1], [0, 0, 1, 1], [86, 66, 54]);
  });
  o.pan([[-13, -3.1, eau - 0.6], [-13, 3.1, eau - 0.6], [-13, 3.6, eau + 2.6], [-13, -3.6, eau + 2.6]], [-1, 0, 0], [0, 0, 7, 3], [150, 44, 34], DOCKS.navire, 0);
  o.boite(-3, 6, -3, 3, eau + 2.4, eau + 5.4, [216, 216, 208], DOCKS.navire, 1);
  o.boite(0, 5, -2.4, 2.4, eau + 5.4, eau + 8, [216, 216, 208], DOCKS.navire, 2);
  o.barre([2, 0, eau + 8], [2, 0, eau + 14], 0.3, [216, 216, 208], DOCKS.mat);
  o.boite(1.7, 2.3, -0.3, 0.3, eau + 14, eau + 14.6, [255, 250, 236], DOCKS.lumiere, 1);
  for (const w of [-1.9, 1.9]) o.rouleau([-1, w, eau + 5.4], [-1, w, eau + 9], 0.6, 10, [150, 44, 34]);
}

/** Pont à haubans d'une rive à l'autre : deux pylônes en A, tablier éclairé, nappes de câbles. @param {Assembleur} m @param {number[]} a x, z @param {number[]} b */
export function pontHaubans(m, [ax = 0, az = 0], [bx = 0, bz = 0]) {
  const L = Math.hypot(bx - ax, bz - az);
  const [ux, uz] = [(bx - ax) / L, (bz - az) / L];
  const o = outils(m, { x: (ax + bx) / 2, z: (az + bz) / 2, ux, uz, ox: -uz, oz: ux });
  const [tablier, haut, travee] = [48, 168, 230];
  const gris = [150, 156, 164];
  o.boite(-L / 2, L / 2, -13, 13, tablier - 3.5, tablier, gris, DOCKS.ville, 2, 'wW');
  o.boite(-L / 2, L / 2, -13, 13, tablier - 3.5, tablier, gris, DOCKS.mat, 0, 'hb');
  for (const u of [-travee, travee]) {
    for (const s of [-1, 1]) {
      o.barre([u, s * 21, -3], [u, s * 17, tablier], 7.5, gris, DOCKS.ville, 3);
      o.barre([u, s * 17, tablier], [u, s * 3, haut], 6, gris, DOCKS.ville, 3);
      // Nappes : du haut du pylône au tablier, de part et d'autre.
      for (const d of [-1, 1]) for (const n of [-1, 1]) o.pan([[u + d * 30, s * 12, tablier], [u + d * 215, s * 12, tablier], [u, s * 3, haut - 8], [u, s * 4, haut - 62]], [0, n, 0.01], [0, 0, 185, 110], [196, 206, 220], DOCKS.ville, 1);
    }
    o.barre([u, -16, tablier - 6], [u, 16, tablier - 6], 6, gris, DOCKS.ville, 3);
    o.barre([u, -11, tablier + 52], [u, 11, tablier + 52], 5, gris, DOCKS.ville, 3);
    o.boite(u - 1.6, u + 1.6, -1.6, 1.6, haut, haut + 3.2, FEU, DOCKS.lumiere, 1);
  }
  for (let u = -L / 2 + 40; u < L / 2; u += 80) if (Math.abs(Math.abs(u) - travee) > 40 && Math.abs(u) > travee - 40) for (const w of [-9, 9]) o.barre([u, w, -3], [u, w, tablier - 3.5], 4.5, gris, DOCKS.ville, 3);
}

/** Ville de l'autre côté de l'eau : tours et barres de face, fenêtres dessinées. @param {Assembleur} m @param {{ centre: number[], de: number, a: number, n: number }} c de, a : azimuts en degrés, 0 au nord, 90 à l'est @param {(x: number, z: number) => boolean} libre */
export function ville(m, { centre: [cx = 0, cz = 0], de, a, n }, libre) {
  let posees = 0;
  for (let k = 0; k < n; k += 1) {
    const f = (k + hasard(k, 51)) / n;
    const az = ((de + (a - de) * f) * Math.PI) / 180;
    // Deux quartiers de tours, le reste en barres basses.
    const coeur = Math.max(Math.exp(-(((f - 0.3) / 0.07) ** 2)), 0.75 * Math.exp(-(((f - 0.72) / 0.05) ** 2)));
    const d = 1900 + 900 * hasard(k, 53);
    const [x, z] = [cx + Math.sin(az) * d, cz - Math.cos(az) * d];
    if (!libre(x, z)) continue;
    const h = 14 + 34 * hasard(k, 55) ** 2 + coeur * (40 + 130 * hasard(k, 57));
    const l = h > 70 ? 26 + 22 * hasard(k, 59) : 34 + 70 * hasard(k, 59);
    const o = outils(m, { x, z, ux: Math.cos(az), uz: Math.sin(az), ox: Math.sin(az), oz: -Math.cos(az) });
    o.boite(-l / 2, l / 2, 0, 24, -3, h, [90 + 60 * hasard(k, 61), 110, 130], DOCKS.ville, 0, 'w');
    if (h > 90) o.boite(-1.4, 1.4, 0, 2.8, h, h + 2.8, FEU, DOCKS.lumiere, 1, 'w');
    posees += 1;
  }
  return posees;
}

/** La mer au-delà du contour des données : trois grandes nappes, au nord, à l'est et au sud. @param {number[][]} contour @param {number} y */
export function grandLarge(contour, y) {
  const m = new Assembleur();
  const [x0, x1] = [Math.min(...contour.map((p) => p[0] ?? 0)), Math.max(...contour.map((p) => p[0] ?? 0))];
  const [z0, z1] = [Math.min(...contour.map((p) => p[1] ?? 0)), Math.max(...contour.map((p) => p[1] ?? 0))];
  const L = 9000;
  for (const [a, b, c, d] of [[x0, -L, L, z0], [x1, z0, L, L], [x0, z1, x1, L]]) {
    const [i, j, k, l] = [[a, b], [a, d], [c, d], [c, b]].map(([x, z]) => m.sommet(x ?? 0, y, z ?? 0));
    m.quad(i ?? 0, j ?? 0, k ?? 0, l ?? 0);
  }
  return m;
}

/** Trait de sept segments, dans une case 1 × 1 : haut, haut droit, bas droit, bas, bas gauche, haut gauche, milieu. */
const SEGMENTS = [[[0, 1], [1, 1]], [[1, 0.5], [1, 1]], [[1, 0], [1, 0.5]], [[0, 0], [1, 0]], [[0, 0], [0, 0.5]], [[0, 0.5], [0, 1]], [[0, 0.5], [1, 0.5]]];
const CHIFFRES = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];

/** Virages que lit le nuanceur du sol (docks.ts) : début, fin, côté, rayon ; ceux dont la gomme passe la jointure d'une boucle y sont deux fois. @param {import('./vibreurs.mjs').Virage[]} virages @param {number} tour longueur d'une boucle, 0 sinon */
export const viragesDuSol = (virages, tour) => virages.filter((v) => v.rayon < 130).flatMap((v) => (tour ? [0, tour, -tour] : [0]).filter((t) => !t || (v.a + t > -44 && v.de + t < tour + 30)).map((t) => [Math.round((v.de + t) * 10) / 10, Math.round((v.a + t) * 10) / 10, v.cote, Math.round(v.rayon)]));

/**
 * Peinture au sol : numéros d'allée, flèches en ligne droite et avant les virages, zébras à la corde.
 * @param {(s: number) => import('./marquage.mjs').Route} surRoute @param {import('./vibreurs.mjs').Virage[]} virages @param {number} longueur
 */
export function marquerPort(surRoute, virages, longueur) {
  const loin = (/** @type {number} */ s) => virages.every((v) => [s, s + longueur].every((q) => q < v.de - 30 || q > v.a + 24));
  const tour = (/** @type {number} */ s) => ((s % longueur) + longueur) % longueur;
  const bande = (/** @type {import('./marquage.mjs').Route} */ r, /** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ v0, /** @type {number} */ v1) => r.quad([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  let allee = 0;
  for (let s = 40; s < longueur - 30; s += 62) {
    if (!loin(s) || !loin(s + 12)) continue;
    const r = surRoute(s);
    allee += 1;
    if (allee % 2) {
      // Deux chiffres de 5 m, étirés pour l'œil du pilote.
      String((allee + 1) / 2).padStart(2, '0').split('').forEach((c, k) => {
        const u = -r.demi / 2 + (k ? 0.35 : -1.75);
        SEGMENTS.forEach(([[a = 0, b = 0] = [], [d = 0, e = 0] = []], q) => {
          if (!((CHIFFRES[Number(c)] ?? 0) & (1 << q))) return;
          bande(r, u + a * 1.4 - (a === d ? 0.12 : 0), u + d * 1.4 + (a === d ? 0.12 : 0), b * 5 - (b === e ? 0.22 : 0), e * 5 + (b === e ? 0.22 : 0));
        });
      });
    } else for (const u of [-r.demi / 2, r.demi / 2]) {
      bande(r, u - 0.14, u + 0.14, -3, 1.4);
      r.quad([[u - 0.5, 1.4], [u + 0.5, 1.4], [u, 3.6], [u, 3.6]]);
    }
  }
  for (const v of virages) {
    if (v.rayon > 60) continue;
    // Flèche coudée du côté du virage, puis zébras sur l'intérieur.
    for (const d of [34, 22]) {
      const r = surRoute(tour(v.de - d));
      const u = -v.cote * r.demi * 0.35;
      bande(r, u - 0.15, u + 0.15, -2.6, 0.9);
      bande(r, Math.min(u - 0.15 * v.cote, u + 1.1 * v.cote), Math.max(u - 0.15 * v.cote, u + 1.1 * v.cote), 0.9, 1.4);
      const t = [[u + 1.1 * v.cote, 0.35], [u + 2.2 * v.cote, 1.15], [u + 1.1 * v.cote, 1.95]];
      r.quad(v.cote > 0 ? [t[0] ?? [], t[1] ?? [], t[2] ?? [], t[2] ?? []] : [t[2] ?? [], t[1] ?? [], t[0] ?? [], t[0] ?? []]);
    }
    for (let s = v.de - 2; s < v.a + 2; s += 1.7) {
      const r = surRoute(tour(s));
      const [a, b] = [v.cote * (r.demi - 1.7), v.cote * (r.demi - 0.5)];
      r.quad(v.cote > 0 ? [[a, 0], [b, 0.7], [b, 1.4], [a, 0.7]] : [[b, 0.7], [a, 0], [a, 0.7], [b, 1.4]]);
    }
  }
}

/**
 * Pose tout le port. Même contrat que `poserCircuit` (tools/maps/tribunes.mjs), et les objets vus de toute la carte.
 * @param {Chantier} ch
 * @returns {{ place: number[][], emprises: number[][][], bilan: string, objets: Array<{ nom: string, role: 'neon', maille: Assembleur, portee: number }> }}
 */
export function poserPort(ch) {
  const { conf, virages, sw, longueur, pas } = ch;
  const tour = (/** @type {number} */ s) => ((s % longueur) + longueur) % longueur;
  const sens = (/** @type {string | undefined} */ c) => (c === 'gauche' ? -1 : 1);
  const bord = (/** @type {number} */ s, /** @type {number} */ cote) => {
    const q = ch.rail(tour(s));
    const [ox, oz] = [-q.tz * cote, q.tx * cote];
    return { x: q.x + ox * q.e, z: q.z + oz * q.e, ux: q.tx, uz: q.tz, ox, oz, c: q.c, y: q.ye, demi: q.e };
  };
  const NS = sw.length;
  const rang = (/** @type {number} */ s) => Math.min(NS - 1, Math.round(tour(s) / pas));

  // --- Occupation du sol : rectangles orientés ; rien ne se chevauche ni ne mord la route ou l'eau.
  /** @type {number[][][]} */
  const pris = [];
  const contour = (/** @type {Repere} */ r, /** @type {number[]} */ [u0 = 0, u1 = 0, w0 = 0, w1 = 0]) => [[u0, w0], [u1, w0], [u1, w1], [u0, w1]].map(([u = 0, w = 0]) => [r.x + r.ux * u + r.ox * w, r.z + r.uz * u + r.oz * w]);
  const separes = (/** @type {number[][]} */ A, /** @type {number[][]} */ B) => [A, B].some((P) => P.some((p, i) => {
    const q = P[(i + 1) % P.length] ?? p;
    const [nx, nz] = [(q[1] ?? 0) - (p[1] ?? 0), (p[0] ?? 0) - (q[0] ?? 0)];
    const [a, b] = [A, B].map((T) => T.map((t) => (t[0] ?? 0) * nx + (t[1] ?? 0) * nz));
    return Math.max(...(a ?? [])) <= Math.min(...(b ?? [])) || Math.max(...(b ?? [])) <= Math.min(...(a ?? []));
  }));
  const convexe = (/** @type {number[][]} */ e) => { const xs = e.map((p) => p[0] ?? 0); const zs = e.map((p) => p[1] ?? 0); return [[Math.min(...xs), Math.min(...zs)], [Math.max(...xs), Math.min(...zs)], [Math.max(...xs), Math.max(...zs)], [Math.min(...xs), Math.max(...zs)]]; };
  const libre = (/** @type {Repere} */ r, /** @type {number[]} */ b, marge = 0.6, eau = 3) => {
    const [u0 = 0, u1 = 0, w0 = 0, w1 = 0] = b;
    const [nu, nw] = [Math.max(1, Math.ceil((u1 - u0) / 5)), Math.max(1, Math.ceil((w1 - w0) / 5))];
    for (let i = 0; i <= nu; i += 1) for (let j = 0; j <= nw; j += 1) {
      const [u, w] = [u0 + ((u1 - u0) * i) / nu, w0 + ((w1 - w0) * j) / nw];
      const [x, z] = [r.x + r.ux * u + r.ox * w, r.z + r.uz * u + r.oz * w];
      if (!ch.libre(x, z, marge) || ch.rive(x, z) < eau) return false;
    }
    const e = contour(r, b);
    return pris.every((q) => separes(e, q));
  };
  const prendre = (/** @type {Repere} */ r, /** @type {number[]} */ b, marge = 0.6, eau = 3) => {
    if (!libre(r, b, marge, eau)) return false;
    pris.push(contour(r, b));
    return true;
  };

  const objets = /** @type {Array<{ nom: string, role: 'neon', maille: Assembleur, portee: number }>} */ ([]);
  const objet = (/** @type {string} */ nom, /** @type {number} */ portee) => { const maille = new Assembleur(); objets.push({ nom, role: 'neon', maille, portee }); return maille; };
  const eau = -2.64 + 0;
  const compte = { conteneurs: 0, grues: 0, portiques: 0, mats: 0, lampes: 0, vrac: 0, hangars: 0, cuves: 0 };

  // --- Grues de quai, à cheval sur la route : une voie de roulement au bord de l'eau, l'autre côté terre.
  const quaiEst = objet('port_quai', 6000);
  /** Bord du quai en face de la station : distance depuis le dégagement, m. */
  const versEau = (/** @type {Repere} */ r) => { let w = 0; while (w < 60 && ch.rive(r.x + r.ox * w, r.z + r.oz * w) > 0) w += 0.1; return w; };
  conf.grues.forEach((g, k) => {
    const r = bord(g.s ?? 0, 1);
    const w = versEau(r);
    const quai = { ...r, x: r.x + r.ox * w, z: r.z + r.oz * w, y: 0 };
    // Voie de roulement au plus court : l'écart grandit là où le dégagement s'élargit.
    const pied = (/** @type {number} */ wl) => [-12.2, 12.2, wl - 1.1, wl + 1.1];
    let voie = w - 1.8 + 2 * r.demi + 1.6;
    const max = voie + 8;
    while (voie < max && !libre(quai, pied(-1.8 - voie), 0.2)) voie += 0.5;
    if (voie >= max || !prendre(quai, pied(-1.8), 0.2, 0.3)) return void console.log(`  port : grue à ${g.s} m sans place`);
    prendre(quai, pied(-1.8 - voie), 0.2);
    grue(outils(quaiEst, quai), { voie, levee: g.levee, graine: k });
    const [x, z] = [quai.x - quai.ox * voie * 0.45, quai.z - quai.oz * voie * 0.45];
    ch.lueur(r.c, x, 24, z, [9, 10.4, 12]);
    ch.reflet(quai.x + quai.ox * 3, quai.z + quai.oz * 3, 30, '#dfe9ff');
    compte.grues += 1;
  });
  // Rails des grues, noyés dans le béton.
  const estQuai = (/** @type {number} */ s) => { const r = bord(s, 1); const w = versEau(r); return w < 22 && ch.libre(r.x + r.ox * (w - 1.8), r.z + r.oz * (w - 1.8), 0.4) ? { r, w } : null; };
  // --- Navire, remorqueur, bouées.
  {
    const r = bord(conf.navire.s, 1);
    const w = versEau(r) + conf.navire.largeur / 2 + 1.4;
    const n = { ...r, x: r.x + r.ox * w, z: r.z + r.oz * w, y: 0 };
    const o = outils(quaiEst, n);
    navire(o, { longueur: conf.navire.longueur, largeur: conf.navire.largeur, eau, graine: 1 });
    // Amarres.
    for (const [u, v] of [[0.47, 0.56], [0.45, 0.3], [-0.49, -0.58], [-0.46, -0.3]]) o.barre([(u ?? 0) * conf.navire.longueur, -conf.navire.largeur * (Math.abs(u ?? 0) > 0.46 && (u ?? 0) > 0 ? 0.14 : 0.4), eau + 12], [(v ?? 0) * conf.navire.longueur, -conf.navire.largeur / 2 - 2.6, 0.7], 0.13, [166, 158, 130], DOCKS.mat);
    for (let u = -0.4; u <= 0.4; u += 0.1) ch.reflet(n.x + n.ux * u * conf.navire.longueur - n.ox * 0, n.z + n.uz * u * conf.navire.longueur, 26, '#ffd9a0');
  }
  const boussole = (/** @type {number[]} */ [x = 0, z = 0, cap = 0]) => { const f = (cap * Math.PI) / 180; return { x, z, ux: Math.sin(f), uz: -Math.cos(f), ox: Math.cos(f), oz: Math.sin(f), y: 0 }; };
  if (conf.remorqueur) {
    const r = boussole(conf.remorqueur);
    remorqueur(outils(quaiEst, r), eau);
    ch.reflet(r.x, r.z, 9, '#ffe2b0');
  }
  (conf.bouees ?? []).forEach(([x = 0, z = 0], k) => {
    const o = outils(quaiEst, { x, z, ux: 1, uz: 0, ox: 0, oz: 1, y: eau });
    const teinte = k % 2 ? [30, 122, 62] : [176, 36, 28];
    o.rouleau([0, 0, -0.4], [0, 0, 0.9], 1.5, 12, teinte);
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) o.barre([a ?? 0, b ?? 0, 0.9], [(a ?? 0) * 0.3, (b ?? 0) * 0.3, 4], 0.14, teinte, DOCKS.mat);
    o.boite(-0.35, 0.35, -0.35, 0.35, 4, 4.7, k % 2 ? [40, 255, 120] : FEU, DOCKS.lumiere, 1);
    ch.reflet(x, z, 4, k % 2 ? '#28ff78' : '#ff2a1c');
  });
  // --- L'autre bassin : grues et navire en face, vus par-dessus les conteneurs.
  if (conf.enFace) {
    const m = objet('port_bassin', 6000);
    const { a: [ax = 0, az = 0], b: [bx = 0, bz = 0] } = conf.enFace;
    const L = Math.hypot(bx - ax, bz - az);
    const [ux, uz] = [(bx - ax) / L, (bz - az) / L];
    const en = (/** @type {number} */ t) => ({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, ux, uz, ox: -uz, oz: ux, y: 0 });
    const cote = ch.rive(en(0.5).x - uz * 6, en(0.5).z + ux * 6) < 0 ? 1 : -1;
    conf.enFace.grues.forEach((t, k) => {
      const r = en(t);
      const q = { ...r, ox: r.ox * cote, oz: r.oz * cote };
      grue(outils(m, q), { voie: 24, levee: k % 3 !== 1, graine: k + 1 });
      pris.push(contour(q, [-13, 13, -28, 0]));
      ch.reflet(q.x + q.ox * 4, q.z + q.oz * 4, 30, '#dfe9ff');
      compte.grues += 1;
    });
    if (conf.enFace.navire !== undefined) {
      const r = en(conf.enFace.navire);
      navire(outils(m, { ...r, ox: r.ox * cote, oz: r.oz * cote, x: r.x + r.ox * cote * 16, z: r.z + r.oz * cote * 16 }), { longueur: 190, largeur: 28, eau, graine: 2 });
    }
  }
  if (conf.pont || conf.ville) {
    const m = objet('port_large', 9000);
    if (conf.pont) pontHaubans(m, conf.pont.a, conf.pont.b);
    if (conf.ville) ville(m, conf.ville, () => true);
  }

  // --- Bâtiments relevés : hangars et cuves au même dessin que le reste ; ceux qui touchent la route disparaissent.
  /** @type {number[][][]} */
  const emprises = [];
  ch.batiments.forEach((b, k) => {
    /** @type {number[][]} */
    const an = [];
    for (let i = 0; i < b.a.length; i += 2) an.push([b.a[i] ?? 0, b.a[i + 1] ?? 0]);
    const [x, z] = [0, 1].map((q) => an.reduce((s, p) => s + (p[q] ?? 0), 0) / an.length);
    const pr = ch.proche(x ?? 0, z ?? 0);
    if (!pr) return;
    emprises.push(an);
    if (Math.abs(aire(an)) < 60 || an.some((p, i) => { const q = an[(i + 1) % an.length] ?? p; return [0, 0.25, 0.5, 0.75].some((t) => !ch.libre((p[0] ?? 0) * (1 - t) + (q[0] ?? 0) * t, (p[1] ?? 0) * (1 - t) + (q[1] ?? 0) * t, 1.2)); })) return;
    const cuve = releve(ch.maille(ch.rail(pr.s).c), an, k);
    if (cuve) compte.cuves += 1;
    else compte.hangars += 1;
    pris.push(convexe(an));
  });

  // --- Portiques de parc : ceux qui enjambent la route d'abord, les conteneurs se rangent autour.
  conf.portiques.forEach((g, k) => {
    const r = bord(g.s, sens(g.cote));
    const [w0 = 0, w1 = 0] = g.route ? [-2 * r.demi - 1.3, 1.3] : (g.w ?? []);
    if ([w0, w1].every((w) => prendre(r, [-7.6, 7.6, w - 1, w + 1], 0.1))) {
      portique(outils(ch.maille(r.c), r), w0, w1, k);
      const wm = (w0 + w1) / 2;
      ch.lueur(r.c, r.x + r.ox * wm, r.y + 16, r.z + r.oz * wm, [5, 5.8, 6.8]);
      compte.portiques += 1;
    } else console.log(`  port : portique à ${g.s} m sans place`);
  });
  conf.hangars.forEach((h) => {
    const r = bord(h.s, sens(h.cote));
    if (!prendre(r, [-h.longueur / 2 - 1, h.longueur / 2 + 1, h.ecart - 3.6, h.ecart + h.profondeur + 1])) return void console.log(`  port : hangar à ${h.s} m sans place`);
    hangar(outils(ch.maille(r.c), r), h);
    for (const u of [-h.longueur / 3, h.longueur / 3]) ch.lueur(r.c, r.x + r.ux * u + r.ox * (h.ecart - 3), r.y + 5, r.z + r.uz * u + r.oz * (h.ecart - 3), [1.6, 0.95, 0.42]);
    compte.hangars += 1;
  });

  // --- Murs de conteneurs au ras du dégagement : ils tiennent lieu de glissière.
  const mur = [-1, 1].map(() => new Float64Array(NS).fill(NaN));
  const demiChaussee = (/** @type {number} */ s) => ch.rail(tour(s)).e - (sw[rang(s)] ?? 0);
  conf.bords.forEach((b, kb) => {
    for (const cote of b.cote === 'deux' ? [-1, 1] : [sens(b.cote)]) {
      let s = b.de + (cote > 0 ? 9 : 0);
      for (let k = 0; s < b.a; k += 1) {
        const g = kb * 1000 + k * 2 + (cote > 0 ? 1 : 0);
        let pose = 0;
        for (const n of [3 + Math.floor(hasard(g, 61) * 3), 2, 1]) {
          const L = n * LONG;
          if (s + L > b.a) continue;
          const r = bord(s + L / 2, cote);
          // Façade tangente au dégagement : au plus loin de ses points, le long d'une ligne droite seulement.
          const ecarts = Array.from({ length: Math.ceil(L / pas) + 1 }, (_, i) => bord(s + Math.min(L, i * pas), cote)).map((q) => ({ w: (q.x - r.x) * r.ox + (q.z - r.z) * r.oz, t: q.ux * r.ux + q.uz * r.uz }));
          const w0 = Math.max(...ecarts.map((e) => e.w)) - GLISSIERE;
          if (ecarts.some((e) => e.t < 0.9992) || w0 > 1.4 || !prendre(r, [-L / 2, L / 2, w0, w0 + b.rangs * LARGE], -0.6)) continue;
          compte.conteneurs += pile(outils(ch.maille(r.c), r), { n, m: b.rangs, h: etager(b.etages, g), u: -L / 2, w: w0, graine: g });
          // Les stations que la façade couvre, pas la suivante : la glissière reprend sans trou.
          for (let k0 = Math.ceil(s / pas); k0 * pas <= s + L; k0 += 1) {
            const p = ch.rail(tour(k0 * pas));
            /** @type {Float64Array} */ (mur[cote > 0 ? 1 : 0])[k0 % (NS - 1)] = (r.x + r.ox * w0 - p.x) * r.ox + (r.z + r.oz * w0 - p.z) * r.oz - demiChaussee(k0 * pas);
          }
          pose = L;
          break;
        }
        s += pose ? pose + 3.4 + 2.5 * hasard(g, 63) : 4;
      }
    }
  });

  // --- Glissières de béton d'un bout à l'autre, pneus en dehors des virages.
  const pneus = [-1, 1].map(() => new Uint8Array(NS));
  for (const v of virages) if (v.rayon < 130) for (let s = v.de - 6; s <= v.a + 30; s += pas) /** @type {Uint8Array} */ (pneus[v.cote > 0 ? 0 : 1])[rang(s)] = 1;
  if (ch.boucle) for (const l of [...pneus, ...mur]) l[NS - 1] = l[0] ?? 0;
  // Où le quai mord le dégagement, la glissière coiffe sa bordure, jamais au-dessus de l'eau, et sans pneus devant : la
  // place y est comptée.
  const auBord = [-1, 1].map((cote, c) => sw.map((w, k) => {
    const r = bord(Math.min(k * pas, longueur - 1e-6), cote);
    let d = w - GLISSIERE;
    while (d > 1 && ch.rive(r.x + r.ox * (d - w), r.z + r.oz * (d - w)) < BORD_DU_QUAI) d -= 0.05;
    if (d < w - GLISSIERE - 0.01) /** @type {Uint8Array} */ (pneus[c])[k] = 0;
    return d;
  }));
  const brut = auBord.map((l, c) => l.map((d, k) => { const m = mur[c]?.[k] ?? NaN; return m === m ? m : d - (pneus[c]?.[k] ? PNEUS : 0); }));
  // Ce qui se voit suit la limite de la voiture (bords.mjs), qui varie de 10 cm par mètre au plus : là où le dégagement ou
  // une façade s'en écarte, la glissière avance jusqu'à elle, en biais. La limite, elle, n'y change pas.
  const route = { step: ch.step, length: longueur, loop: ch.boucle, sections: ch.sections, piste: { place: brut } };
  const n = ch.boucle ? NS - 1 : NS;
  const loin = Array(Math.round(longueur / ch.step)).fill(Infinity);
  /** Demi-chaussée déclarée autour d'une station, travées voisines comprises. */
  const declaree = (/** @type {number} */ s) => Math.max(...[0, longueur, -longueur].flatMap((t) => ch.sections.filter((q) => (t === 0 || ch.boucle) && q.to > s + t - pas + 0.05 && q.from < s + t + pas - 0.05).map((q) => q.width))) / 2;
  const passage = Math.ceil((BORDS.demiLongueur + pas) / pas);
  const limites = placePermise(route, /** @type {any} */ ({ gauche: loin, droite: loin }), demiChaussee).map((p) => adoucirPlace(route, p, n, pas));
  const place = brut.map((l, c) => l.map((w, k) => {
    const autour = Array.from({ length: 2 * passage + 1 }, (_, i) => k + i - passage).map((i) => limites[c]?.[ch.boucle ? (i + n) % n : Math.max(0, Math.min(n - 1, i))] ?? 0);
    return Math.min(w, Math.max(...autour) + declaree(k * pas) + BORDS.garde - demiChaussee(k * pas));
  }));
  /** Retrait de ce qui se voit, compté du bord du dégagement. */
  const retrait = (/** @type {number} */ c, /** @type {number} */ k) => (place[c]?.[k] ?? 0) - (sw[k] ?? 0);
  const saut = 2;
  for (const cote of [-1, 1])
    for (let k = 0, l = 1; k < NS - 1; k += l) {
      const c = cote > 0 ? 1 : 0;
      const P = (/** @type {number} */ i) => { const r = bord(Math.min(i * pas, longueur - 1e-6), cote); const w = retrait(c, i); return [r.x + r.ox * w, r.z + r.oz * w]; };
      l = Math.min(saut, NS - 1 - k);
      // Une travée de deux stations là où elle reste droite.
      const [p0, p1, p2] = [P(k), P(k + 1), P(k + l)];
      if (l > 1 && Math.hypot(((p0[0] ?? 0) + (p2[0] ?? 0)) / 2 - (p1[0] ?? 0), ((p0[1] ?? 0) + (p2[1] ?? 0)) / 2 - (p1[1] ?? 0)) > 0.04) l = 1;
      // Une façade de conteneurs à la limite tient lieu de glissière.
      if (Array.from({ length: l + 1 }, (_, i) => k + i).every((i) => !Number.isNaN(mur[c]?.[i] ?? NaN) && (brut[c]?.[i] ?? 0) - (place[c]?.[i] ?? 0) < 0.1)) continue;
      const [a, b] = [bord(k * pas, cote), bord((k + l) * pas - 1e-6, cote)];
      const p = new Pinceau(ch.maille(a.c));
      const u0 = (k * pas) % 432;
      const uv = (/** @type {number} */ v0, /** @type {number} */ v1) => [u0, v0, u0 + l * pas, v1];
      const virage = virages.some((v) => [0, longueur, -longueur].some((t) => k * pas + t > v.de - 45 && k * pas + t < v.a + 30));
      const v = virage ? 1 : 0;
      const enPneus = pneus[c]?.[k] && pneus[c]?.[k + l];
      const w = enPneus ? PNEUS : 0;
      /** w compté de ce qui se voit. */
      const A = (/** @type {Repere} */ r, /** @type {number} */ e, /** @type {number} */ y) => { const d = retrait(c, r === a ? k : k + l) + e; return [r.x + r.ox * d, (r.y ?? 0) + y, r.z + r.oz * d]; };
      const vers = [-a.ox, 0.3, -a.oz];
      if (!enPneus) {
        face(p, [A(a, w, -0.05), A(b, w, -0.05), A(b, w + 0.16, 0.32), A(a, w + 0.16, 0.32)], vers, uv(0, 0.36), BETON, DOCKS.beton, v);
        face(p, [A(a, w + 0.16, 0.32), A(b, w + 0.16, 0.32), A(b, w + 0.24, 0.92), A(a, w + 0.24, 0.92)], vers, uv(0.36, 0.96), BETON, DOCKS.beton, v);
      } else {
        face(p, [A(a, 0, -0.05), A(b, 0, -0.05), A(b, 0, 1.08), A(a, 0, 1.08)], [-a.ox, 0, -a.oz], uv(0, 1.13), [206, 34, 30], DOCKS.pneus);
        face(p, [A(a, 0, 1.08), A(b, 0, 1.08), A(b, w + 0.2, 1.08), A(a, w + 0.2, 1.08)], [0, 1, 0], uv(0, 0.95), [206, 34, 30], DOCKS.pneus, 1);
      }
      face(p, [A(a, w + 0.24, 0.92), A(b, w + 0.24, 0.92), A(b, w + 0.44, 0.92), A(a, w + 0.44, 0.92)], [0, 1, 0], uv(1, 1.2), BETON, DOCKS.beton, v);
      face(p, [A(a, w + 0.44, 0.92), A(b, w + 0.44, 0.92), A(b, w + 0.6, -0.05), A(a, w + 0.6, -0.05)], [a.ox, 0.1, a.oz], uv(0, 0.96), BETON, DOCKS.beton);
    }

  // --- Mâts de trente mètres, un tous les 130 m environ, un côté puis l'autre.
  for (let s = 24, k = 0; s < longueur - 40; s += 65, k += 1) {
    const cote = k % 2 ? 1 : -1;
    // En face des grues et des portiques, déjà éclairés, rien.
    for (const w of [2.6, 5, 9, 15]) {
      const r = bord(s, cote);
      if (!prendre(r, [-1, 1, w - 1, w + 1])) continue;
      const q = { ...r, x: r.x + r.ox * w, z: r.z + r.oz * w };
      mat(outils(ch.maille(r.c), q));
      ch.lueur(r.c, q.x - q.ox * 7, r.y + 21, q.z - q.oz * 7, [6.4, 7.4, 8.8]);
      compte.mats += 1;
      break;
    }
  }
  // --- Lampadaires au sodium, au dehors du dégagement.
  let derniere = -40;
  for (let s = 0; s < longueur - 12; s += 3) {
    if (s - derniere < 27) continue;
    for (const cote of [compte.lampes % 2 ? 1 : -1, compte.lampes % 2 ? -1 : 1]) {
      const r = bord(s, cote);
      if (!prendre(r, [-0.35, 0.35, 0.65, 1.35], 0.4, 0.8)) continue;
      ch.lampe(r.c, r.x + r.ox, r.y, r.z + r.oz, 1.25, Math.atan2(-r.ox, -r.oz));
      compte.lampes += 1;
      derniere = s;
      break;
    }
  }

  // --- Ce qui traîne au bord de la route.
  for (const [de = 0, a = 0] of conf.vrac)
    for (const cote of [-1, 1])
      for (let s = de; s < a; s += 4) {
        const g = Math.round(s) * 2 + (cote > 0 ? 1 : 0);
        if (hasard(g, 71) < 0.45) continue;
        const v = VRAC[Math.floor(hasard(g, 73) * VRAC.length)];
        const r = bord(s, cote);
        const w = 0.9 + 3.5 * hasard(g, 77) ** 2;
        if (!v || !prendre(r, [-v.l / 2 - 0.5, v.l / 2 + 0.5, w, w + v.p], 0.5, 2.2)) continue;
        v.pose(outils(ch.maille(r.c), { ...r, x: r.x + r.ox * w, z: r.z + r.oz * w }), g);
        compte.vrac += 1;
      }

  // --- Parcs de conteneurs en retrait, plusieurs files.
  conf.parcs.forEach((b, kb) => {
    for (const cote of b.cote === 'deux' ? [-1, 1] : [sens(b.cote)])
      for (let f = 0; f < b.files; f += 1) {
        const w0 = b.ecart + f * (b.rangs * LARGE + 8);
        for (let s = b.de, k = 0; s < b.a; k += 1) {
          const g = 9000 + kb * 900 + f * 220 + k;
          const r = bord(s + 25, cote);
          const n = [4, 3, 2, 5].find((q) => prendre(r, [(-q * LONG) / 2, (q * LONG) / 2, w0, w0 + b.rangs * LARGE], 1.4)) ?? 0;
          if (n) compte.conteneurs += pile(outils(ch.maille(r.c), r), { n, m: b.rangs, h: etager(b.etages, g), u: (-n * LONG) / 2, w: w0, graine: g });
          s += n ? n * LONG + 6 : 12;
        }
      }
  });

  // --- Bord du quai : bollards, défenses de caoutchouc, rails de grue.
  let bollards = 0;
  for (let s = 0; s < longueur; s += 12) {
    const q = estQuai(s);
    if (!q) continue;
    const { r, w } = q;
    const o = outils(ch.maille(r.c), { ...r, x: r.x + r.ox * w, z: r.z + r.oz * w, y: 0 });
    o.rouleau([0, -0.9, 0], [0, -0.9, 0.55], 0.24, 8, [44, 46, 48], DOCKS.mat, 1, NOIR, 'B');
    o.rouleau([0, -0.9, 0.55], [0, -0.9, 0.75], 0.36, 8, [44, 46, 48], DOCKS.mat, 1, [70, 72, 72], 'AB');
    o.boite(5.2, 6.6, 0.05, 0.75, -2.3, 0.1, NOIR, DOCKS.mat, 0, 'WuUh');
    bollards += 1;
    const v = estQuai(s + 12);
    if (!v || v.r.ux * r.ux + v.r.uz * r.uz < 0.999) continue;
    for (const e of [-1.95, -1.65]) {
      const [A, B] = [[r, w], [v.r, v.w]].map(([t, l]) => { const b = /** @type {Repere} */ (t); return [0, 0.09].map((d) => [b.x + b.ox * (Number(l) + e + d), 0.045, b.z + b.oz * (Number(l) + e + d)]); });
      face(o.p, [A?.[0] ?? [], B?.[0] ?? [], B?.[1] ?? [], A?.[1] ?? []], [0, 1, 0], [0, 0, 12, 0.09], [150, 152, 154], DOCKS.mat);
    }
  }
  return {
    place, emprises, objets,
    bilan: `${compte.conteneurs} conteneurs, ${compte.grues} grues, ${compte.portiques} portiques, ${compte.hangars} hangars, ${compte.cuves} cuves, ${compte.mats} mâts, ${compte.lampes} lampadaires, ${compte.vrac} engins et tas, ${bollards} bollards`,
  };
}
