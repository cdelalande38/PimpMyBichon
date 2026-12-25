// @ts-check
// Capot du van : la tôle entre la grille d'auvent et les optiques, sur sa charnière côté pare-brise, sa variante vitrée, et
// le compartiment moteur court, vu capot ouvert, vitré ou déposé. L'app y pose le moteur de l'établi, en travers.

import { couper, fenetre, ranger, relire } from '../quatre-quatre/tole.mjs';

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number]} P2 */
/** @typedef {[number, number, number]} P3 */

/** Bords avant et arrière du capot (lignes imposées de la caisse). */
export const CAPOT = /** @type {const} */ ({ x0: 1.68, x1: 2.2 });
const VITRE = /** @type {const} */ ({ x0: 1.76, x1: 2.165, z: 0.62, coin: 0.06 });
/** Compartiment : cloison devant la planche de bord, joues entre les passages de roue, tablettes, plancher. */
const BAIE = /** @type {const} */ ({ cloison: 1.686, joue: 0.62, tablette: 0.76, plancher: 0.31 });

/**
 * @param {Kit} k
 * @param {{ tole: Parts, dessus: (x: number) => P2[], marche: (y: number) => number }} c
 *   `dessus` : demi-contour du capot en x, du flanc à l'axe, en [z, y] ; `marche` : x de la marche des phares à la hauteur y
 */
export default function capot(k, { tole, dessus, marche }) {
  const axe = (/** @type {number} */ x) => /** @type {P2} */ (dessus(x).at(-1))[1];
  /** @type {P3} */
  const charniere = [CAPOT.x0, axe(CAPOT.x0) - 0.004, 0];
  const auPivot = (/** @type {Parts} */ p) => k.place(p, { position: [-charniere[0], -charniere[1], 0] });
  const a = (/** @type {Parts} */ p, /** @type {P3} */ position) => k.place(p, { position });
  /** @param {string} material @param {P3} taille @param {P3} position @param {number} [r] */
  const boite = (material, [l, h, p], position, r = 0) => a(k.roundedExtrude(k.roundedRect(l, h, Math.max(r, 0.001), r > 0 ? 3 : 1), { material, depth: p, bevel: r / 3, bevelSegments: 1 }), position);

  const { plans, dedans, jonc } = fenetre(k, VITRE, (x, z) => {
    const [bord, milieu] = [dessus(x).at(-7), dessus(x).at(-1)];
    return (milieu?.[1] ?? 0) - ((milieu?.[1] ?? 0) - (bord?.[1] ?? 0)) * (z / (bord?.[0] ?? 1)) ** 2 + 0.001;
  });
  const vitre = [...ranger(k, couper(relire(tole), plans), (f) => (dedans(f) ? 'glass' : 'paint_capot')), ...jonc];

  // --- Compartiment : tôle peinte de la caisse, sous le bord du capot --------------------------------------
  const [bas, haut] = [BAIE.plancher, BAIE.tablette];
  // Cloison : son haut suit le dessous du capot, elle se resserre entre les passages de roue.
  const bord = dessus(BAIE.cloison).map(([z, y]) => /** @type {P2} */ ([z - 0.003, y - 0.003]));
  /** @type {P2[]} */
  const droite = [[BAIE.joue, bas], [BAIE.joue, haut - 0.005], [(bord[0]?.[0] ?? 0), haut - 0.005], ...bord];
  const cloison = [...droite, ...droite.slice(0, -1).reverse().map(([z, y]) => /** @type {P2} */ ([-z, y]))];
  /** Joue droite : aile, tablette au-dessus de la roue, paroi. @param {number} x @returns {P2[]} */
  const joue = (x) => {
    const [z = 0, y = 0] = dessus(x)[0] ?? [];
    return [[z - 0.001, y], [z - 0.001, haut - 0.01], [BAIE.joue + 0.006, haut - 0.01], [BAIE.joue + 0.006, bas], [BAIE.joue, bas], [BAIE.joue, haut], [z - 0.012, haut], [z - 0.012, y]];
  };
  // Devant, la paroi passe sous la lèvre du capot et suit la marche des phares, à 12 mm derrière elle.
  const nez = marche(0.96) - 0.012;
  const pied = marche(0.79) - 0.012;
  /** @type {Parts} */
  const compartiment = [
    ...a(k.roundedExtrude(cloison, { material: 'paint_carrosserie', depth: 0.006, axis: 'x' }), [BAIE.cloison, 0, 0]),
    ...k.symmetric([
      ...k.loft({ sectionAt: joue, xs: [BAIE.cloison, 1.76, 1.84, 1.93, 2.02, 2.1, 2.15, CAPOT.x1], material: 'paint_carrosserie', crease: 30 }),
      ...a(k.roundedExtrude([[BAIE.cloison, bas], [pied, bas], [pied, 0.79], [nez, 0.96], [CAPOT.x1 - 0.002, 0.985], [CAPOT.x1 - 0.002, haut], [BAIE.cloison, haut]], { material: 'paint_carrosserie', depth: 0.005 }), [0, 0, BAIE.joue - 0.002]),
      ...boite('paint_carrosserie', [0.006, 0.25, 0.27], [CAPOT.x1 - 0.004, haut + 0.115, 0.785]),
      // Tête de suspension, au-dessus de la roue.
      ...a(k.lathe([[0.085, 0], [0.08, 0.02], [0.068, 0.032], [0.04, 0.036], [0, 0.036]], { material: 'paint_carrosserie', axis: 'y', segments: 26 }), [1.8, haut, 0.775]),
      ...a(k.lathe([[0.034, 0], [0.034, 0.01], [0.02, 0.016], [0.01, 0.03], [0, 0.03]], { material: 'black', axis: 'y', segments: 18 }), [1.8, haut + 0.034, 0.775]),
    ]),
    ...k.roundedExtrude([[pied, bas], [pied + 0.005, bas], [pied + 0.005, 0.79], [nez + 0.005, 0.965], [CAPOT.x1, 0.99], [CAPOT.x1 - 0.004, 0.985], [nez, 0.96], [pied, 0.79]], { material: 'paint_carrosserie', depth: 2 * BAIE.joue }),
    ...boite('black', [pied - BAIE.cloison, 0.006, 2 * BAIE.joue], [(pied + BAIE.cloison) / 2, bas, 0]),
  ];
  // Batterie à gauche, bocal à droite, servo de frein et faisceau sur la cloison.
  compartiment.push(
    ...boite('black', [0.17, 0.15, 0.21], [2.05, haut + 0.078, -0.775], 0.01),
    ...boite('paint_carrosserie', [0.19, 0.006, 0.03], [2.05, haut + 0.157, -0.775]),
    ...[-0.07, 0.07].flatMap((dz) => a(k.lathe([[0.014, 0], [0.012, 0.018], [0, 0.018]], { material: 'black', axis: 'y', segments: 12 }), [2.0, haut + 0.15, -0.775 + dz])),
    ...boite('black', [0.13, 0.12, 0.18], [2.06, haut + 0.062, 0.775], 0.03),
    ...a(k.lathe([[0.03, 0], [0.03, 0.02], [0.022, 0.026], [0, 0.026]], { material: 'black', axis: 'y', segments: 18 }), [2.06, haut + 0.12, 0.775]),
    ...a(k.lathe([[0.085, 0], [0.092, 0.01], [0.092, 0.026], [0.076, 0.046], [0.038, 0.056], [0.022, 0.058], [0.022, 0.12], [0, 0.122]], { material: 'black', axis: 'x', segments: 28 }), [BAIE.cloison, 1.08, -0.46]),
    ...boite('black', [0.075, 0.026, 0.045], [BAIE.cloison + 0.092, 1.115, -0.46], 0.007),
    // Isolant piqué contre la cloison, et le faisceau qui le longe jusqu'à la batterie.
    ...boite('black', [0.014, 0.25, 0.94], [BAIE.cloison + 0.009, 1.09, 0.2], 0.012),
    ...[-0.35, -0.12, 0.12, 0.35].flatMap((dz) => boite('black', [0.012, 0.2, 0.012], [BAIE.cloison + 0.019, 1.09, 0.2 + dz], 0.005)),
    ...k.tube([[BAIE.cloison + 0.02, 0.93, 0.6], [BAIE.cloison + 0.03, 0.925, 0.2], [BAIE.cloison + 0.03, 0.915, -0.3], [BAIE.cloison + 0.04, 0.88, -0.6], [1.86, haut + 0.05, -0.68], [1.98, haut + 0.1, -0.7]], { material: 'black', radius: 0.011, segments: 40, radial: 8 }),
  );
  return { charniere, origine: auPivot(tole), vitre: auPivot(vitre), compartiment };
}
