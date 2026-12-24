// @ts-check
// Habillage d'une carte, choisi dans carte.json (tools/README.md, « Habillage ») : devantures de bois d'un
// village, semis de plantes et de roches, miroirs au sommet des épingles. Aucun lieu n'est nommé ici.

import { hasard } from './geom2d.mjs';
import { GENRES } from './genres.mjs';

/** @typedef {import('./maillage.mjs').Assembleur} Assembleur */
/** @typedef {[number, number, number]} Point */

/** Hauteur la plus proche qui porte le genre (genres.mjs), à 5 cm près. @param {number} y @param {number} genre */
const codee = (y, genre) => Math.round(Math.round(y * 10) * 10 - genre) / 100;

/**
 * Face plane (3 ou 4 points), tournée vers (nx, ny, nz) ; son point le plus bas porte le genre.
 * @param {Assembleur} m @param {Point[]} points @param {Point} vers @param {number} genre
 */
function face(m, points, vers, genre) {
  const [a, b, c] = /** @type {[Point, Point, Point]} */ (/** @type {unknown} */ (points));
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const [ux = 0, uy = 0, uz = 0] = u;
  const [vx = 0, vy = 0, vz = 0] = v;
  const sens = (uy * vz - uz * vy) * vers[0] + (uz * vx - ux * vz) * vers[1] + (ux * vy - uy * vx) * vers[2];
  const ordre = sens >= 0 ? points : [...points].reverse();
  const bas = Math.min(...points.map((p) => p[1]));
  const ids = ordre.map((p) => m.sommet(p[0], p[1] - bas < 0.02 ? codee(bas, genre) : p[1], p[2]));
  for (let k = 2; k < ids.length; k += 1) m.tri(/** @type {number} */ (ids[0]), /** @type {number} */ (ids[k - 1]), /** @type {number} */ (ids[k]));
}

/**
 * Devanture de bois d'un étage ou deux : la façade à fronton plus haute que le toit, ses côtés, son auvent sur
 * poteaux au-dessus du trottoir de planches.
 * @param {Assembleur} mur @param {{ x: number, z: number, y: number, bas: number, tx: number, tz: number, nx: number, nz: number, largeur: number, profondeur: number, graine: number }} d
 *   milieu de la façade au sol, pied des murs, direction de la rue (tx, tz), normale vers la rue (nx, nz)
 */
export function devanture(mur, d) {
  const h = (/** @type {number} */ k) => hasard(Math.round(d.graine * 1000) + k * 37, Math.round(d.x * 5) + k);
  const etages = h(1) > 0.66 ? 2 : 1;
  const H = d.y + (etages === 2 ? 6.1 : 3.7) + 0.5 * h(2);
  const F = H + 1 + 0.7 * h(3);
  const W = d.largeur / 2;
  /** Point du repère de la façade : u le long de la rue, v vers la rue. @param {number} u @param {number} v @param {number} y @returns {Point} */
  const P = (u, v, y) => [d.x + d.tx * u + d.nx * v, y, d.z + d.tz * u + d.nz * v];
  /** @param {number} u @param {number} v @param {number} [y] @returns {Point} */
  const D = (u, v, y = 0) => [d.tx * u + d.nx * v, y, d.tz * u + d.nz * v];
  /** Pièce de charpente, sans dessous ni dos s'ils ne se voient pas. @param {number} u0 @param {number} u1 @param {number} v0 @param {number} v1 @param {number} y0 @param {number} y1 */
  const poutre = (u0, u1, v0, v1, y0, y1) => {
    face(mur, [P(u0, v1, y0), P(u1, v1, y0), P(u1, v1, y1), P(u0, v1, y1)], D(0, 1), GENRES.planche);
    face(mur, [P(u0, v0, y0), P(u1, v0, y0), P(u1, v0, y1), P(u0, v0, y1)], D(0, -1), GENRES.planche);
    face(mur, [P(u0, v0, y0), P(u0, v1, y0), P(u0, v1, y1), P(u0, v0, y1)], D(-1, 0), GENRES.planche);
    face(mur, [P(u1, v0, y0), P(u1, v1, y0), P(u1, v1, y1), P(u1, v0, y1)], D(1, 0), GENRES.planche);
    face(mur, [P(u0, v0, y1), P(u1, v0, y1), P(u1, v1, y1), P(u0, v1, y1)], [0, 1, 0], GENRES.planche);
  };
  // La façade, d'un seul tenant : la matière y dessine clins, portes et vitrines.
  face(mur, [P(-W, 0, d.bas), P(W, 0, d.bas), P(W, 0, F), P(-W, 0, F)], D(0, 1), GENRES.bois);
  face(mur, [P(-W, -0.12, H - 0.3), P(W, -0.12, H - 0.3), P(W, -0.12, F), P(-W, -0.12, F)], D(0, -1), GENRES.planche);
  const pente = 0.7;
  for (const s of [-1, 1]) face(mur, [P(s * W, 0, d.bas), P(s * W, -d.profondeur, d.bas), P(s * W, -d.profondeur, H - pente), P(s * W, 0, H)], D(s, 0), GENRES.planche);
  face(mur, [P(-W, -d.profondeur, d.bas), P(W, -d.profondeur, d.bas), P(W, -d.profondeur, H - pente), P(-W, -d.profondeur, H - pente)], D(0, -1), GENRES.planche);
  face(mur, [P(-W, -d.profondeur, H - pente), P(W, -d.profondeur, H - pente), P(W, 0, H), P(-W, 0, H)], [0, 1, 0], GENRES.planche);
  // Le fronton : à gradin, en pointe, ou droit sous sa corniche.
  const forme = h(4);
  if (forme < 0.4) {
    poutre(-W * 0.5, W * 0.5, -0.12, 0.03, F - 0.05, F + 0.7);
    poutre(-W * 0.54, W * 0.54, -0.18, 0.2, F + 0.7, F + 0.84);
  } else if (forme < 0.7) {
    face(mur, [P(-W * 0.8, 0.01, F), P(W * 0.8, 0.01, F), P(0, 0.01, F + 1.25)], D(0, 1), GENRES.planche);
    face(mur, [P(-W * 0.8, -0.12, F), P(W * 0.8, -0.12, F), P(0, -0.12, F + 1.25)], D(0, -1), GENRES.planche);
  }
  poutre(-W - 0.06, W + 0.06, -0.16, 0.22, F - 0.02, F + 0.13);
  // L'auvent en pente sur ses poteaux, et le trottoir de planches dessous.
  const [haut, rive, avance] = [d.y + 3.15, d.y + 2.72, 2.1];
  for (const [vers, dy] of /** @type {Array<[Point, number]>} */ ([[[0, 1, 0], 0.07], [[0, -1, 0], 0]]))
    face(mur, [P(-W, avance, rive + dy), P(W, avance, rive + dy), P(W, 0, haut + dy), P(-W, 0, haut + dy)], vers, GENRES.planche);
  face(mur, [P(-W, avance, rive - 0.16), P(W, avance, rive - 0.16), P(W, avance, rive + 0.07), P(-W, avance, rive + 0.07)], D(0, 1), GENRES.planche);
  const poteaux = Math.max(2, Math.round(d.largeur / 3) + 1);
  for (let k = 0; k < poteaux; k += 1) {
    const u = -W + 0.15 + ((2 * W - 0.3) * k) / (poteaux - 1);
    poutre(u - 0.07, u + 0.07, avance - 0.2, avance - 0.06, d.y - 0.5, rive);
  }
  poutre(-W, W, 0, avance, d.y - 0.6, d.y + 0.12);
}

/**
 * Rangées de devantures le long de la route (carte.json, « devantures » : [{ debut, fin }], en mètres) : largeurs,
 * reculs et passages tirés au sort, toujours pareils.
 * @param {Array<{ debut: number, fin: number, cote?: 'gauche' | 'droite' }>} rangees
 * @returns {Array<{ s: number, cote: number, largeur: number, profondeur: number, recul: number, graine: number }>} `cote` : −1 à gauche, 1 à droite
 */
export function rangerDevantures(rangees) {
  const out = [];
  for (const [k, r] of rangees.entries())
    for (const cote of r.cote === 'gauche' ? [-1] : r.cote === 'droite' ? [1] : [-1, 1]) {
      let s = r.debut + (cote > 0 ? 0 : 3);
      for (let i = 0; ; i += 1) {
        const h = (/** @type {number} */ n) => hasard(i * 71 + n * 13 + k * 401, cote * 97 + n);
        const largeur = 6.4 + 4.6 * h(1);
        if (s + largeur > r.fin) break;
        out.push({ s: s + largeur / 2, cote, largeur, profondeur: 8 + 4 * h(2), recul: 2.5 + 0.5 * h(3), graine: h(5) });
        s += largeur + (h(4) > 0.7 ? 3.2 : 0.35);
      }
    }
  return out;
}

/**
 * Sommet de chaque épingle (rayon sous 30 m, plus de 100° d'affilée) : point du rail et côté extérieur (1 : à droite).
 * @param {number[][]} T tangentes planes du rail @param {number} step
 * @returns {Array<{ i: number, cote: number }>}
 */
export function epingles(T, step) {
  const angle = (/** @type {number} */ i) => {
    const a = /** @type {number[]} */ (T[i - 1]);
    const b = /** @type {number[]} */ (T[i]);
    return Math.atan2((a[0] ?? 0) * (b[1] ?? 0) - (a[1] ?? 0) * (b[0] ?? 0), (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0));
  };
  const out = [];
  for (let i = 1; i < T.length; i += 1) {
    const sens = Math.sign(angle(i));
    let j = i;
    let somme = 0;
    while (j < T.length && Math.sign(angle(j)) === sens && Math.abs(angle(j)) > step / 45) somme += Math.abs(angle(j++));
    if (somme > 1.75) {
      let k = i;
      for (let moitie = 0; k < j && moitie < somme / 2; k += 1) moitie += Math.abs(angle(k));
      out.push({ i: k, cote: sens > 0 ? -1 : 1 });
    }
    i = Math.max(i, j);
  }
  return out;
}

/**
 * Points d'un semis (carte.json, « semis ») : `parHectare` par bande de `de` à `a` mètres du bord de l'accotement,
 * en touffes irrégulières. Rend l'écart au bord et l'abscisse, à charge de la carte d'écarter ce qui gêne.
 * @param {{ espece: string, parHectare: number, de: number, a: number, taille: [number, number], zones?: number[][] }} semis `zones` : abscisses [de, a] plantées ; absentes, partout
 * @param {number} rang @param {number} longueur @returns {Array<{ s: number, cote: number, ecart: number, taille: number, cap: number }>}
 */
export function semerBande(semis, rang, longueur) {
  const out = [];
  const pas = 10;
  const large = semis.a - semis.de;
  const attendus = (semis.parHectare * pas * large) / 1e4;
  for (let s = 0; s < longueur; s += pas) {
    if (semis.zones && !semis.zones.some(([de = 0, a = 0]) => s >= de && s < a)) continue;
    for (const cote of [-1, 1]) {
      const cle = Math.round(s / pas) * 2 + (cote > 0 ? 1 : 0);
      const touffe = 0.35 + 1.3 * hasard(Math.floor(cle / 7), rang * 53 + cote);
      const n = Math.floor(attendus * touffe + hasard(cle, rang * 17 + 5));
      for (let k = 0; k < n; k += 1) {
        const h = (/** @type {number} */ q) => hasard(cle * 31 + k, rang * 211 + q);
        // Plus serré près de la route, là où on regarde.
        out.push({ s: s + pas * h(1), cote, ecart: semis.de + large * h(2) ** 1.5, taille: semis.taille[0] + (semis.taille[1] - semis.taille[0]) * h(3) ** 1.6, cap: h(4) * Math.PI * 2 });
      }
    }
  }
  return out;
}
