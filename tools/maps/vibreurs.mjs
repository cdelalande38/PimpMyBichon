// @ts-check
// Piste fermée (carte.json, « piste ») : les abords d'un circuit permanent. L'accotement s'élargit en dégagement dans
// les virages ; vibreurs à la corde, à l'entrée et à la sortie ; graviers ou bitume peint au dehors, herbe rase ailleurs.
// La nature du sol est portée par la teinte des sommets de l'accotement (rouge : vibreur, vert : graviers, bleu : bitume
// peint) et dessinée par src/drive/scene/circuit.ts : aucun appel de dessin en plus. Fonctions pures, déterministes.

import { rayons } from './trace.mjs';

/**
 * @typedef {{ accotement: number, virage: number, peint?: number[][], vibreurs?: boolean, jointure?: boolean }} Piste largeur de l'accotement en ligne droite et
 *   au plus large d'un virage (m) ; `vibreurs: false` : sol plat d'un bord à l'autre ; `jointure` : le virage qui passe la jointure de la boucle compte aussi ; `peint` : abscisses [de, a] où le dégagement est en bitume peint, en graviers ailleurs
 * @typedef {{ de: number, a: number, cote: number, rayon: number }} Virage abscisses, côté de la corde (1 : à droite), rayon au plus serré
 */

/** Hauteur d'un vibreur, m : assez pour la secousse du pilote (src/drive/pilote.ts), trop peu pour décoller la voiture. */
export const VIBREUR = 0.035;
/** Un virage a ses vibreurs sous ce rayon, m. */
const RAYON = 260;
/** Variation de l'accotement le long de la piste, m par m. */
const PENTE = 0.12;

/**
 * Virages du tracé, dans l'ordre : même sens, sans trou de plus de 20 m, 14 m au moins. Avec `jointure`,
 * celui qui passe la jointure d'une boucle est entier, et le dernier : sa fin dépasse la longueur du tour.
 * @param {number[][]} rail x, y, z @param {number} step @param {boolean} boucle @param {boolean} [jointure] @returns {Virage[]}
 */
export function viragesDePiste(rail, step, boucle, jointure = false) {
  const k = Math.max(1, Math.round(10 / step));
  const n = rail.length - (boucle ? 1 : 0);
  const R = boucle && jointure ? rayons([...rail.slice(n - k, n), ...rail, ...rail.slice(1, k + 1)], k).slice(k) : rayons(rail, k);
  const P = (/** @type {number} */ i) => /** @type {number[]} */ (rail[boucle ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i))]);
  /** @type {Virage[]} */
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const r = R[i] ?? Infinity;
    if (r > RAYON) continue;
    const [a, p, b] = [P(i - k), P(i), P(i + k)];
    const cote = ((p[0] ?? 0) - (a[0] ?? 0)) * ((b[2] ?? 0) - (p[2] ?? 0)) - ((p[2] ?? 0) - (a[2] ?? 0)) * ((b[0] ?? 0) - (p[0] ?? 0)) > 0 ? 1 : -1;
    const v = out[out.length - 1];
    if (v && v.cote === cote && i * step - v.a <= 20) [v.a, v.rayon] = [i * step, Math.min(v.rayon, r)];
    else out.push({ de: i * step, a: i * step, cote, rayon: r });
  }
  const [un, der] = [out[0], out[out.length - 1]];
  if (boucle && jointure && un && der && un !== der && un.cote === der.cote && un.de + n * step - der.a <= 20) {
    [der.a, der.rayon] = [un.a + n * step, Math.min(un.rayon, der.rayon)];
    out.shift();
  }
  return out.filter((v) => v.a - v.de >= 14);
}

/**
 * Largeur de l'accotement et nature du sol à chaque station.
 * @param {Piste} conf @param {{ rail: number[][], step: number, stations: number[], demi: number[], boucle: boolean, longueur: number }} o demi : demi-chaussée par point du rail
 * @returns {{ virages: Virage[], sw: number[], bordure: number[], teintes: number[][][] }} teintes[côté][station] : r, v, b, 255
 */
export function abordsDePiste(conf, { rail, step, stations, demi, boucle, longueur }) {
  const virages = viragesDePiste(rail, step, boucle, conf.jointure);
  const R = rayons(rail, Math.max(1, Math.round(10 / step)));
  const NS = stations.length;
  /** Abscisse dans l'intervalle, tour bouclé compris. @param {number} s @param {number} de @param {number} a */
  const dans = (s, de, a) => [0, longueur, -longueur].some((t) => (t === 0 || boucle) && s + t >= de && s + t <= a);
  const sw = stations.map((i) => {
    const s = i * step;
    const v = virages.filter((q) => q.rayon < 200 && dans(s, q.de - 25, q.a + 55));
    const large = v.length ? conf.virage : conf.accotement;
    // À la corde d'une épingle, l'accotement reste loin du centre du virage.
    const libre = Math.min(...[-6, -3, 0, 3, 6].map((d) => R[Math.max(0, Math.min(R.length - 1, i + d))] ?? Infinity));
    return Math.max(1.6, Math.min(large, libre - (demi[i] ?? 6) - 3));
  });
  const pas = stations.length > 1 ? (longueur / (NS - 1)) * PENTE : 0;
  for (const sens of [1, -1])
    for (let q = 1; q < NS * 2; q += 1) {
      const k = sens > 0 ? q : 2 * NS - 1 - q;
      if (!boucle && k % NS === (sens > 0 ? 0 : NS - 1)) continue;
      sw[k % NS] = Math.min(sw[k % NS] ?? 0, (sw[(k - sens + NS) % NS] ?? 0) + pas);
    }
  if (boucle) sw[NS - 1] = sw[0] ?? 0;
  const teintes = [-1, 1].map((cote) =>
    stations.map((i) => {
      const s = i * step;
      let [vib, dehors] = [0, 0];
      for (const v of virages) {
        if (conf.vibreurs !== false && (v.cote === cote ? dans(s, v.de - 4, v.a + 4) : dans(s, v.de - 32, v.de - 6) || dans(s, v.a - 24, v.a + 30))) vib = 1;
        if (v.cote !== cote && v.rayon < 200 && dans(s, v.de - 14, v.a + 45)) dehors = 1;
      }
      const peint = (conf.peint ?? []).some(([de = 0, a = 0]) => dans(s, de, a)) ? 1 : 0;
      return [vib * 255, dehors * (1 - peint) * 255, dehors * peint * 255, 255];
    }),
  );
  // Une seule hauteur par station : le pilote lit la même des deux côtés (route.json, bords.bordure).
  const bordure = stations.map((_, k) => (teintes[0]?.[k]?.[0] || teintes[1]?.[k]?.[0] ? VIBREUR : 0));
  return { virages, sw, bordure, teintes };
}
