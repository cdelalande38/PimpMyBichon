// @ts-check
// Capot du 4x4 : le panneau d'origine et son bombé sur leur charnière, la variante vitrée (la vitre tient dans le bombé), et
// le compartiment moteur vu capot ouvert, vitré ou déposé. L'app fait tourner les capots et y pose le moteur de l'établi.

import { couper, fenetre, ranger, relire } from './tole.mjs';

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number]} P2 */
/** @typedef {[number, number, number]} P3 */

/** Vitre dans le bombé : bords et coins abattus. */
const VITRE = /** @type {const} */ ({ x0: 0.67, x1: 1.63, z: 0.455, coin: 0.05 });
/** Compartiment : cloison devant le tablier, paroi avant, joues entre les passages de roue, tablettes au-dessus d'eux, plancher. */
const BAIE = /** @type {const} */ ({ cloison: 0.676, avant: 1.794, joue: 0.4, tablette: 0.858, plancher: 0.47 });

/**
 * @param {Kit} k
 * @param {{ tole: Parts, bombe: Parts, pente: (x: number) => number, x0: number, x1: number, z: number }} c
 */
export default function capot(k, { tole, bombe, pente, x0, x1, z }) {
  /** @type {P3} */
  const charniere = [x0, pente(x0) - 0.004, 0];
  const auPivot = (/** @type {Parts} */ p) => k.place(p, { position: [-charniere[0], -charniere[1], 0] });
  const a = (/** @type {Parts} */ p, /** @type {P3} */ position) => k.place(p, { position });
  /** @param {string} material @param {P3} taille @param {P3} position @param {number} [r] */
  const boite = (material, [l, h, p], position, r = 0) => a(k.roundedExtrude(k.roundedRect(l, h, Math.max(r, 0.001), r > 0 ? 3 : 1), { material, depth: p, bevel: r / 3, bevelSegments: 1 }), position);

  // --- Capot vitré ---------------------------------------------------------------------------------
  const { plans, dedans, jonc } = fenetre(k, VITRE, (x) => pente(x) + 0.0165);
  const vitre = [
    ...ranger(k, couper(relire(tole), plans), (f) => (dedans(f) ? null : 'paint_capot')),
    ...ranger(k, couper(relire(bombe), plans), (f) => (dedans(f) ? (f.ny > 0 ? 'glass' : null) : 'paint_capot')),
    ...jonc,
  ];

  // --- Compartiment : tôle peinte de la caisse ---------------------------------------------------------
  const long = BAIE.avant - BAIE.cloison;
  const centre = (BAIE.avant + BAIE.cloison) / 2;
  const bord = z - 0.008;
  // Le capot est bombé en travers (12 mm du milieu au bord) : cloisons et joues restent dessous.
  const BORD = 0.0155;
  const cloison = (/** @type {number} */ x) => a(k.roundedExtrude([[-bord, BAIE.plancher], [bord, BAIE.plancher], [bord, pente(x) - BORD], [0, pente(x) - 0.004], [-bord, pente(x) - BORD]], { material: 'paint_carrosserie', depth: 0.006, axis: 'x' }), [x, 0, 0]);
  const hauts = [x0 + 0.004, 0.7, 0.95, 1.2, 1.45, 1.65, BAIE.avant].map((x) => /** @type {P2} */ ([x, pente(x) - BORD]));
  /** @type {Parts} */
  const compartiment = [
    ...cloison(BAIE.cloison),
    ...cloison(BAIE.avant),
    ...boite('paint_carrosserie', [BAIE.cloison - x0, 0.005, 2 * bord], [(BAIE.cloison + x0) / 2, 1.0885, 0]), // tablette d'auvent, sur le tablier
    ...boite('black', [long, 0.006, 2 * BAIE.joue], [centre, BAIE.plancher, 0]),
    ...k.symmetric([
      ...a(k.roundedExtrude([...hauts, [BAIE.avant, BAIE.tablette], [x0 + 0.004, BAIE.tablette]], { material: 'paint_carrosserie', depth: 0.005 }), [0, 0, bord]),
      ...boite('paint_carrosserie', [long, 0.016, bord - BAIE.joue + 0.01], [centre, BAIE.tablette, (bord + BAIE.joue) / 2], 0.007),
      ...boite('paint_carrosserie', [long, BAIE.tablette - BAIE.plancher, 0.006], [centre, (BAIE.tablette + BAIE.plancher) / 2, BAIE.joue]),
      ...[0.86, 1.1, 1.34, 1.58].flatMap((x) => boite('paint_carrosserie', [0.05, 0.3, 0.012], [x, 0.67, BAIE.joue - 0.004], 0.012)),
      // Tours d'amortisseur : un dôme et sa coupelle.
      ...a(k.lathe([[0.105, 0], [0.1, 0.03], [0.088, 0.045], [0.05, 0.05], [0, 0.05]], { material: 'paint_carrosserie', axis: 'y', segments: 28 }), [1.197, BAIE.tablette + 0.004, 0.555]),
      ...a(k.lathe([[0.04, 0], [0.04, 0.01], [0.022, 0.018], [0.01, 0.034], [0, 0.034]], { material: 'black', axis: 'y', segments: 18 }), [1.197, BAIE.tablette + 0.052, 0.555]),
    ]),
  ];
  // Radiateur devant, batterie et sa bride à gauche, bocal à droite, servo de frein sur la cloison.
  compartiment.push(
    ...boite('black', [0.034, 0.4, 0.68], [1.735, 0.77, 0]),
    ...[0.565, 0.985].flatMap((y) => boite('black', [0.056, 0.05, 0.74], [1.735, y, 0], 0.016)),
    ...Array.from({ length: 12 }, (_, i) => boite('black', [0.046, 0.006, 0.68], [1.735, 0.61 + i * 0.03, 0])).flat(),
    ...a(k.lathe([[0.024, 0], [0.024, 0.014], [0.018, 0.02], [0, 0.02]], { material: 'black', axis: 'y', segments: 16 }), [1.735, 1.01, 0.26]),
    ...boite('black', [0.24, 0.14, 0.165], [1.53, 0.936, -0.565], 0.01),
    ...boite('paint_carrosserie', [0.03, 0.006, 0.18], [1.53, 1.009, -0.565]),
    ...[-0.075, 0.075].flatMap((dx) => a(k.lathe([[0.014, 0], [0.012, 0.018], [0, 0.018]], { material: 'black', axis: 'y', segments: 12 }), [1.53 + dx, 1.004, -0.525])),
    ...boite('black', [0.19, 0.12, 0.13], [1.55, 0.926, 0.57], 0.03),
    ...a(k.lathe([[0.03, 0], [0.03, 0.02], [0.022, 0.026], [0, 0.026]], { material: 'black', axis: 'y', segments: 18 }), [1.55, 0.984, 0.57]),
    ...a(k.lathe([[0.1, 0], [0.108, 0.012], [0.108, 0.03], [0.09, 0.055], [0.045, 0.068], [0.026, 0.07], [0.026, 0.15], [0, 0.152]], { material: 'black', axis: 'x', segments: 28 }), [BAIE.cloison, 0.955, -0.5]),
    ...boite('black', [0.09, 0.03, 0.05], [BAIE.cloison + 0.112, 0.995, -0.5], 0.008),
  );
  return { charniere, origine: auPivot([...tole, ...bombe]), vitre: auPivot(vitre), compartiment };
}
