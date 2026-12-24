// @ts-check
// Marquage du pays, peint sur la chaussée (carte.json, « marquage ») : losange avant un passage piéton, gros
// caractères 止まれ (« arrêt ») et leur ligne, carrefour piéton aux bandes en travers et en diagonale. Tout est posé
// en quadrilatères par `Route.quad`, coordonnées [u à droite de l'axe, v en avant], en mètres.

/** @typedef {{ demi: number, quad: (coins: number[][]) => void }} Route demi-largeur de la chaussée, pose d'un quadrilatère (sens trigonométrique vu d'en haut) */

/** Trait d'un point à l'autre, de largeur `l`. @param {Route} r @param {number[]} a @param {number[]} b @param {number} l @param {number} [bout] prolongement à chaque bout */
function trait(r, [au = 0, av = 0], [bu = 0, bv = 0], l, bout = 0) {
  const L = Math.hypot(bu - au, bv - av) || 1;
  const [du, dv] = [(bu - au) / L, (bv - av) / L];
  const [nu, nv] = [(-dv * l) / 2, (du * l) / 2];
  const [a, b, c, d] = [au - du * bout, av - dv * bout, bu + du * bout, bv + dv * bout];
  r.quad([[a - nu, b - nv], [c - nu, d - nv], [c + nu, d + nv], [a + nu, b + nv]]);
}

/** Losange creux de 5 m sur 1,5 m, dans la voie de `sens` (1 : la nôtre, à droite). @param {Route} r @param {number} sens */
export function peindreLosange(r, sens) {
  const u = (sens * r.demi) / 2;
  const [haut, droite, bas, gauche] = [[u, 2.5], [u + 0.75, 0], [u, -2.5], [u - 0.75, 0]];
  for (const [a, b] of [[haut, droite], [droite, bas], [bas, gauche], [gauche, haut]]) trait(r, a ?? [], b ?? [], 0.2);
}

/** Traits des trois signes, dans un carré de côté 1 (x vers la droite, y vers le haut). */
const SIGNES = [
  // 止
  [[[0.52, 0.95], [0.52, 0.08]], [[0.52, 0.56], [0.86, 0.56]], [[0.2, 0.62], [0.2, 0.08]], [[0.04, 0.06], [0.96, 0.06]]],
  // ま
  [[[0.12, 0.78], [0.88, 0.78]], [[0.16, 0.55], [0.84, 0.55]], [[0.52, 0.96], [0.52, 0.2]], [[0.52, 0.2], [0.4, 0.07]], [[0.4, 0.07], [0.22, 0.09]], [[0.22, 0.09], [0.16, 0.2]], [[0.16, 0.2], [0.27, 0.3]], [[0.27, 0.3], [0.52, 0.26]], [[0.52, 0.26], [0.9, 0.08]]],
  // れ
  [[[0.26, 0.96], [0.26, 0.04]], [[0.06, 0.7], [0.4, 0.72]], [[0.4, 0.72], [0.06, 0.24]], [[0.24, 0.48], [0.56, 0.78]], [[0.56, 0.78], [0.7, 0.7]], [[0.7, 0.7], [0.64, 0.24]], [[0.64, 0.24], [0.74, 0.08]], [[0.74, 0.08], [0.96, 0.2]]],
];

/** 止まれ dans la voie de droite, à lire en arrivant, et la ligne d'arrêt au-delà. @param {Route} r */
export function peindreStop(r) {
  const cote = Math.min(1.9, r.demi - 0.9);
  const u0 = r.demi / 2 - cote / 2;
  r.quad([[0.25, 0], [r.demi - 0.35, 0], [r.demi - 0.35, 0.45], [0.25, 0.45]]);
  // Étirés : vus en rasant, ils reprennent leurs proportions.
  SIGNES.forEach((signe, k) => {
    const v0 = -1.4 - (k + 1) * 3.1;
    for (const [a = [], b = []] of signe) trait(r, [u0 + (a[0] ?? 0) * cote, v0 + (a[1] ?? 0) * 2.6], [u0 + (b[0] ?? 0) * cote, v0 + (b[1] ?? 0) * 2.6], 0.2, 0.07);
  });
}

/**
 * Grand carrefour piéton : deux passages en travers à l'entrée et à la sortie, deux longues diagonales de barreaux qui se
 * croisent au milieu.
 * @param {Route} r @param {number} rayon de l'entrée au centre, m
 */
export function peindreCarrefour(r, rayon) {
  const bord = r.demi - 0.35;
  for (const v of [-rayon, rayon]) for (let u = -bord; u + 0.45 <= bord; u += 0.95) r.quad([[u, v - 2], [u + 0.45, v - 2], [u + 0.45, v + 2], [u, v + 2]]);
  const long = rayon - 3.2;
  const pente = (2 * bord) / (2 * long);
  for (const sens of [-1, 1])
    for (let v = -long; v <= long; v += 0.95) {
      // La seconde diagonale s'interrompt au croisement.
      if (sens > 0 && Math.abs(v) < 2.2 / pente / 2) continue;
      const u = Math.max(-bord + 1.4, Math.min(bord - 1.4, v * pente * sens));
      r.quad([[u - 1.4, v], [u + 1.4, v], [u + 1.4, v + 0.45], [u - 1.4, v + 0.45]]);
    }
}

/**
 * Grille de départ d'une piste : `rang` 0, la ligne en travers ; ensuite une place, à droite puis à gauche, son trait
 * devant la voiture et ses deux retours.
 * @param {Route} r @param {number} rang
 */
export function peindreGrille(r, rang) {
  const bande = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ v0, /** @type {number} */ v1) => r.quad([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  if (!rang) {
    // Par pans : la ligne suit le bombé de la chaussée.
    for (let u = -r.demi + 0.4; u < r.demi - 0.4; u += 1) bande(u, Math.min(u + 1, r.demi - 0.4), -0.25, 0.25);
    return;
  }
  const c = (rang % 2 ? 1 : -1) * Math.min(2.6, r.demi / 2);
  bande(c - 1.3, c + 1.3, -0.1, 0.1);
  for (const e of [-1.3, 1.16]) bande(c + e, c + e + 0.14, -1.1, -0.1);
}
