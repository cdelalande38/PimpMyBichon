// @ts-check
// Ville en gradins (carte.json, « fabrication.gradins ») : là où une autre carte incline un talus au bord du trottoir,
// le terrain monte et descend par paliers plats tenus par des murs. Un palier
// plus bas que la route est bordé d'une balustrade. Rien n'est propre à une ville.

/** Début de chaque palier, m depuis le bord du trottoir ; le dernier va au bout du couloir. */
export const PALIERS = Object.freeze([0.15, 9, 19, 32, 50, 75]);
/** Rangs du terrain au-delà du bord du trottoir : deux rangs à 2 cm l'un de l'autre au droit de chaque mur. */
export const DECALAGES_GRADINS = Object.freeze([0, 0.15, 0.17, 4.8, 9, 9.02, 14, 19, 19.02, 25.5, 32, 32.02, 41, 50, 50.02, 62, 75, 75.02, 90, 105, 127]);
/** Premier rang de chaque paire : les murs. */
export const RANGS_MURS = Object.freeze(PALIERS.map((p) => DECALAGES_GRADINS.indexOf(p)));
/** Hauteur du premier mur au plus, puis dénivelé gagné par mètre d'écart à la route. */
const PREMIER = 5.5;
const PENTE = 0.68;
/** Mur plus bas : le terrain garde sa marche. */
const HAUTEUR_MIN = 0.25;
/** Vide à partir duquel le trottoir est bordé d'une balustrade, m. */
const VIDE = 0.8;

/**
 * Altitude du terrain en gradins : plate en travers sur tout un palier, lue au milieu de sa largeur.
 * @param {number} d distance au bord du trottoir, m
 * @param {number} hauteur niveau du trottoir
 * @param {(d: number) => number} naturel relief à d mètres du trottoir, sur le même rayon
 */
export function gradin(d, hauteur, naturel) {
  if (d <= /** @type {number} */ (PALIERS[0]) + 0.01) return hauteur;
  let k = 0;
  while (k + 1 < PALIERS.length && d > /** @type {number} */ (PALIERS[k + 1]) + 0.01) k += 1;
  const debut = /** @type {number} */ (PALIERS[k]);
  // Le dernier palier rejoint le relief lointain : il en suit la pente.
  const lu = k + 1 < PALIERS.length ? (debut + /** @type {number} */ (PALIERS[k + 1])) / 2 : d;
  const limite = PREMIER + (k ? debut * PENTE : 0);
  return hauteur + Math.max(-limite, Math.min(limite, naturel(lu) - hauteur));
}

/** Longueur d'un palier d'un seul niveau, m. */
const PAN = 14;
/** Dénivelé avec la rue à partir duquel un palier est mis à niveau : plus bas, il suit la pente du trottoir. */
const NIVEAU_MIN = 1.5;

/**
 * Paliers de niveau par tronçons de PAN mètres : le sommet des murs est horizontal et avance par ressauts. Le dernier palier suit le relief.
 * @param {{ profils: Array<{ ground: string, ye: number }>, corde: number, at: (s: number, cc: number, k: number) => number, terY: Float64Array, butee: Uint8Array }} o
 */
export function nivelerPaliers({ profils, corde, at, terY, butee }) {
  const n = Math.max(2, Math.round(PAN / corde));
  for (const cc of [0, 1])
    for (let r = 0; r + 1 < RANGS_MURS.length; r += 1) {
      const [k0, k1] = [/** @type {number} */ (RANGS_MURS[r]) + 1, /** @type {number} */ (RANGS_MURS[r + 1])];
      for (let s0 = 0; s0 < profils.length; s0 += n) {
        const pan = profils.slice(s0, s0 + n).map((pr, j) => ({ s: s0 + j, dy: (terY[at(s0 + j, cc, k0)] ?? 0) - pr.ye, y: terY[at(s0 + j, cc, k0)] ?? 0, sol: pr.ground === 'sol' && !butee[(s0 + j) * 2 + cc] }));
        if (!pan.every((p) => p.sol) || (!pan.every((p) => p.dy > NIVEAU_MIN) && !pan.every((p) => p.dy < -NIVEAU_MIN))) continue;
        const y = pan.reduce((a, p) => a + p.y, 0) / pan.length;
        for (const { s } of pan) for (let k = k0; k <= k1; k += 1) terY[at(s, cc, k)] = y;
      }
    }
}

/** @typedef {{ x: number, z: number, dedans: number, dehors: number, s: number, rue: number, net?: boolean }} Pied Coupe d'un mur : en plan, terrain de part et d'autre, abscisse, niveau de la rue */

/**
 * Mur entre deux coupes : v compte les mètres sous le couronnement. Vrai si un mur est bâti ; sinon la marche de terrain reste.
 * @param {import('./volumes.mjs').Volumes} m @param {Pied} a @param {Pied} b en avançant le long de la route
 * @param {1 | -1} cote 1 : à droite de la route @param {number} rang palier porté, 0 au bord du trottoir @param {number} graine de 0 à 1
 */
export function murer(m, a, b, cote, rang, graine) {
  const [ha, hb] = [a.dehors - a.dedans, b.dehors - b.dedans];
  if (Math.max(Math.abs(ha), Math.abs(hb)) < HAUTEUR_MIN) return false;
  // Muret d'appui au-dessus du palier qu'il tient.
  const appui = rang ? 0.35 : 0.5;
  const monte = ha + hb > 0;
  // Sommet de niveau dès que le mur est haut : le ressaut se fait d'un coup, au joint de deux tronçons.
  const niveau = monte && Math.min(ha, hb) > NIVEAU_MIN ? Math.max(a.dehors, b.dehors) : -Infinity;
  const haut = (/** @type {Pied} */ p) => Math.max(p.dedans, p.dehors, niveau) + (monte ? appui : 0);
  const bas = (/** @type {Pied} */ p) => Math.min(p.dedans, p.dehors) - 0.4;
  const teinte = /** @type {[number, number, number]} */ ([Math.round(graine * 255), Math.min(255, Math.round(Math.max(Math.abs(ha), Math.abs(hb)) * 20)), monte ? 255 : 0]);
  m.peindre(teinte, 'soutenement');
  // Vu du palier d'en bas : de la route quand le terrain monte, du dehors quand il descend.
  const [p, q] = monte === cote > 0 ? [a, b] : [b, a];
  const face = [
    [p.x, bas(p), p.z, p.s, bas(p) - haut(p)],
    [p.x, haut(p), p.z, p.s, 0],
    [q.x, haut(q), q.z, q.s, 0],
    [q.x, bas(q), q.z, q.s, bas(q) - haut(q)],
  ];
  m.carre(face);
  // Le terrain passe d'un côté à l'autre : le mur se voit des deux.
  if (ha * hb < 0) m.carre([...face].reverse());
  return true;
}

/** Le trottoir domine-t-il un vide ? @param {Pied} p */
export const auVide = (p) => p.dehors < p.rue - VIDE;

/**
 * Balustrade au bord du trottoir : socle et main courante pleins, balustres ajourés entre les deux.
 * @param {import('./volumes.mjs').Volumes} m @param {import('./volumes.mjs').Volumes} jour maillage à claire-voie
 * @param {Pied[]} t deux coupes de l'axe de la balustrade @param {number[][]} n leurs normales vers le dehors
 */
export function balustrade(m, jour, [a, b], [na = [], nb = []]) {
  if (!a || !b) return;
  const P = (/** @type {Pied} */ p, /** @type {number[]} */ n, /** @type {number} */ e, /** @type {number} */ h) => [p.x + (n[0] ?? 0) * e, p.rue + h, p.z + (n[1] ?? 0) * e, p.s, h];
  /** Boîte sans dessous ni bouts. @param {number} y0 @param {number} y1 @param {number} e demi-épaisseur */
  const lisse = (y0, y1, e) => {
    for (const [e0, h0, e1, h1] of [[-e, y0, -e, y1], [-e, y1, e, y1], [e, y1, e, y0]]) {
      const q = [P(a, na, e0 ?? 0, h0 ?? 0), P(a, na, e1 ?? 0, h1 ?? 0), P(b, nb, e1 ?? 0, h1 ?? 0), P(b, nb, e0 ?? 0, h0 ?? 0)];
      // Face visible vers l'extérieur de la boîte, quel que soit le côté de la route.
      const droite = (b.x - a.x) * (na[1] ?? 0) - (b.z - a.z) * (na[0] ?? 0) > 0;
      m.carre(droite ? q : q.reverse());
    }
  };
  m.peindre('#d9cdb4', 'uni');
  lisse(-0.3, 0.16, 0.2);
  lisse(0.82, 0.96, 0.18);
  jour.peindre('#d9cdb4', 'balustre');
  jour.carre([P(a, na, 0, 0.14), P(a, na, 0, 0.84), P(b, nb, 0, 0.84), P(b, nb, 0, 0.14)]);
}
