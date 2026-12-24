// @ts-check
// Coupoles à bulbe et leurs habits : côtes, torsades, pointes de diamant, chevrons, écailles. La silhouette et les
// côtes sont dans la géométrie ; les deux couleurs et le dessin sont peints par la matière (src/drive/scene/brique.ts).
// Rien n'est propre à une ville.

/** Profils de bas en haut : [part du rayon, part de la hauteur]. */
const PROFILS = {
  bulbe: [[0.72, 0], [0.87, 0.045], [0.97, 0.12], [1, 0.2], [0.97, 0.29], [0.87, 0.385], [0.69, 0.48], [0.47, 0.575], [0.28, 0.675], [0.15, 0.78], [0.07, 0.89], [0.025, 1]],
  casque: [[0.9, 0], [0.98, 0.08], [1, 0.2], [0.95, 0.35], [0.82, 0.5], [0.6, 0.64], [0.36, 0.76], [0.17, 0.87], [0.03, 1]],
  boule: [[0.25, 0.01], [0.72, 0.15], [1, 0.5], [0.72, 0.85], [0.02, 1]],
};
/** Dessins, mêmes numéros que dans src/drive/scene/brique.ts. */
export const MOTIFS = /** @type {const} */ ({ uni: 0, cotes: 1, torsade: 2, facettes: 3, chevrons: 4, ecailles: 5 });

/** Teinte sur un octet (3 bits de rouge, 3 de vert, 2 de bleu) : la matière en reçoit deux par sommet. @param {string} c '#rrggbb' */
export function octet(c) {
  const v = parseInt(c.slice(1), 16);
  return (Math.round(((v >> 16) & 255) / 36.43) << 5) | (Math.round(((v >> 8) & 255) / 36.43) << 2) | Math.round((v & 255) / 85);
}

/**
 * @typedef {object} Habit
 * @property {keyof typeof MOTIFS} [motif]
 * @property {string} [a] première couleur
 * @property {string} [b] seconde couleur
 * @property {number} [cotes] nombre de côtes, de fuseaux ou de pointes autour
 * @property {number} [relief] saillie des côtes, part du rayon
 * @property {number} [torsion] tours faits par une côte de la base à la pointe
 * @property {'bulbe' | 'casque' | 'boule'} [forme]
 * @property {boolean} [or] dorée
 * @property {number} [ampleur] rayon du bulbe, part de celui du tambour (volumes.mjs)
 */

/**
 * @param {import('./volumes.mjs').Volumes} m @param {number} x @param {number} z @param {number} y base
 * @param {number} r plus grand rayon @param {number} ht @param {Habit} [o]
 */
export function bulbe(m, x, z, y, r, ht, o = {}) {
  const motif = o.motif ?? 'uni';
  const cotes = o.cotes ?? 8;
  const n = cotes * 2;
  const relief = o.relief ?? (motif === 'uni' || motif === 'ecailles' || motif === 'chevrons' ? 0 : 0.045);
  const tour = 2 * Math.PI * (o.torsion ?? 0);
  if (o.or) m.peindre(o.a ?? '#e0a83a', 'or');
  else m.peindre([octet(o.a ?? '#ffffff'), octet(o.b ?? o.a ?? '#ffffff'), MOTIFS[motif]], 'bulbe');
  /** @type {number[]} */
  let bas = [];
  PROFILS[o.forme ?? 'bulbe'].forEach(([k = 0, h = 0], j) => {
    /** @type {number[]} */
    const rang = [];
    for (let i = 0; i <= n; i += 1) {
      const a = (2 * Math.PI * i) / n + tour * h;
      const creux = motif === 'facettes' ? (i + j) % 2 : i % 2;
      const q = r * k * (creux ? 1 - relief : 1 + relief);
      rang.push(m.s(x + q * Math.cos(a), y + ht * h, z + q * Math.sin(a), o.or ? i / 2 : i, o.or ? h : j));
    }
    for (let i = 0; i < n && bas.length; i += 1) m.quad(/** @type {number} */ (bas[i]), /** @type {number} */ (rang[i]), /** @type {number} */ (rang[i + 1]), /** @type {number} */ (bas[i + 1]));
    bas = rang;
  });
}

/** Boule dorée au bout d'une hampe : tout ce qui pointe finit ainsi. @param {import('./volumes.mjs').Volumes} m @param {number} x @param {number} z @param {number} y @param {number} r */
export function boule(m, x, z, y, r) {
  bulbe(m, x, z, y, r, 2 * r, { or: true, forme: 'boule', cotes: 3 });
}
