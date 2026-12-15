// @ts-check
// Les accessoires sont regroupés par matière à l'écriture du GLB. Les
// dimensions sont en mètres, l'axe +Z sort du plan de chaque optique.
/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */

/** @param {Kit} k @param {number} r @param {boolean} [glace] @returns {Parts} */
export function projecteur(k, r, glace = true) {
  // Le cerclage lumineux et le cœur de la lentille restent pilotables par
  // la couleur et la puissance des phares. La parabole les sépare à l'écran.
  // Le bloc du van a déjà une glace commune aux deux lentilles.
  const rayon = 0.088;
  const verre = glace ? k.lamp(k.circle(0, 0, rayon, 32), { material: 'lamp', bulge: 0.026, depth: 0.004, rings: 5 }).filter((p) => p.material === 'glass') : [];
  const pieces = [
    ...verre,
    ...k.lathe(
      [
        [rayon, 0.001],
        [0.081, 0.003],
        [0.079, 0.004],
        [0.038, 0.004],
        [0.032, 0.013],
        [0, 0.009],
      ],
      { material: 'black', segments: 32 },
    ),
    ...k.lathe(
      [
        [0.075, 0.006],
        [0.071, 0.009],
        [0.064, 0.009],
        [0.062, 0.006],
      ],
      { material: 'lamp', segments: 36 },
    ),
    ...k.lathe(
      [
        [0.059, 0.007],
        [0.056, 0.011],
        [0.053, 0.012],
        [0.041, 0.006],
        [0.037, 0.006],
      ],
      { material: 'chrome', segments: 32 },
    ),
    ...k.lathe(
      [
        [0.032, 0.014],
        [0.029, 0.018],
        [0.021, 0.023],
        [0, 0.025],
      ],
      { material: 'lamp', segments: 28 },
    ),
  ];
  return r === rayon ? pieces : k.place(pieces, { scale: r / rayon });
}
