// @ts-check
// Habitacle : plancher haut, deux gros cadrans au volant, grand levier, contre-portes et couchette capitonnées ; le reste de la
// planche, la console de pavillon, les tapis et les rideaux sont dans salon.mjs. Volant, pommeau et sièges sont posés par l'app sur les ancres ; la lumière des cadrans vient du manifeste.

import { formes, PLANCHER } from './cotes.mjs';
import { cadre, losanges } from './salon.mjs';

/** @typedef {import('./cotes.mjs').Kit} Kit */
/** @typedef {import('./cotes.mjs').Parts} Parts */
/** @typedef {import('./cotes.mjs').P2} P2 */
/** @typedef {import('./cotes.mjs').P3} P3 */

const SOL = PLANCHER + 0.015;
const SIEGE = /** @type {const} */ ({ x: 0.13, z: 0.45 });
const VOLANT = /** @type {P3} */ ([0.57, 1.635, -0.45]);
/** Presque à plat, comme dans un camion. */
const VOLANT_N = /** @type {P3} */ ([-0.5, 0.866, 0]);
const LEVIER = /** @type {const} */ ({ pied: /** @type {P3} */ ([0.62, 1.03, -0.06]), bout: /** @type {P3} */ ([0.46, 1.5, -0.1]) });
/** Cadrans, de part et d'autre du moyeu du volant qui les cacherait : même pose dans le manifeste (cabin.panels). */
export const CADRANS = /** @type {const} */ ({ r: 0.058, n: /** @type {P3} */ ([-0.94, 0.34, 0]), x: 0.862, y: 1.5, z: [-0.61, -0.29] });
const COMPTEUR = /** @type {P3} */ ([0.86, 1.705, -0.24]);

/** @param {Kit} k @returns {{ node: string, position: P3, rotation?: P3 }[]} */
export function ancres(k) {
  const penche = Math.atan2(LEVIER.pied[0] - LEVIER.bout[0], LEVIER.bout[1] - LEVIER.pied[1]);
  return [
    { node: 'volant', ...k.anchorPose(VOLANT, VOLANT_N) },
    { node: 'pommeau', position: LEVIER.bout, rotation: [0, -0.2, penche] },
    { node: 'siege_avant_gauche', position: [SIEGE.x, SOL, -SIEGE.z] },
    { node: 'siege_avant_droit', position: [SIEGE.x, SOL, SIEGE.z] },
  ];
}

/** @param {Kit} k @returns {Parts} */
export default function habitacle(k) {
  const { a, boite } = formes(k);
  const S = 'paint_sellerie';
  /** @type {Parts} */
  const p = [
    ...boite('black', [1.9, 0.02, 1.74], [0.14, PLANCHER - 0.01, 0], 0.003, 0),
    ...boite('black', [0.02, 0.6, 1.74], [1.07, 1.26, 0], 0.003, 0),
  ];
  // Combiné : un boîtier bas sous la casquette, deux grands cadrans.
  const milieu = /** @type {P3} */ ([CADRANS.x, CADRANS.y, (CADRANS.z[0] + CADRANS.z[1]) / 2]);
  const vers = (/** @type {Parts} */ q, /** @type {P3} */ position) => k.orient(q, { position, normal: CADRANS.n, up: [0, 1, 0] });
  p.push(...vers(a(k.roundedExtrude(k.roundedRect(0.49, 0.15, 0.06, 8), { material: 'black', depth: 0.08, bevel: 0.014, bevelSegments: 3 }), [0, 0, -0.045]), milieu));
  const lunette = (/** @type {number} */ r, fond = true) => [
    ...k.lathe([[r + 0.008, -0.012], [r + 0.008, 0.003], [r + 0.002, 0.008], [r, 0.003]], { material: 'chrome', segments: r > 0.04 ? 36 : 16 }),
    ...(fond ? k.lathe([[r, -0.003], [0, -0.003]], { material: 'black', segments: r > 0.04 ? 36 : 16 }) : []),
  ];
  for (const z of CADRANS.z) p.push(...vers(lunette(CADRANS.r), [CADRANS.x, CADRANS.y, z]));
  // Compteur à chiffres sur la casquette, hors du volant : les gros moyeux du catalogue cachent les cadrans, et en paysage la route les coupe.
  p.push(
    ...vers([
      ...a(k.roundedExtrude(k.roundedRect(0.106, 0.062, 0.014, 5), { material: 'black', depth: 0.034, bevel: 0.006, bevelSegments: 2 }), [0, 0, -0.03]),
      ...a(k.roundedExtrude(k.roundedRect(0.092, 0.05, 0.008, 4), { material: 'chrome', depth: 0.004, bevel: 0.002, bevelSegments: 1 }), [0, 0, 0.004]),
    ], COMPTEUR),
    ...k.rod([COMPTEUR[0] + 0.02, 1.62, COMPTEUR[2]], [COMPTEUR[0] + 0.02, COMPTEUR[1] - 0.02, COMPTEUR[2]], 0.011, { material: 'chrome', radial: 12 }),
  );
  // Platine du milieu : deux rangées de bascules et leurs voyants (les petits cadrans sont sur la casquette, salon.mjs).
  const platine = (/** @type {Parts} */ q, /** @type {number} */ y, /** @type {number} */ z) => k.orient(q, { position: [0.868, y, z], normal: [-1, 0.05, 0], up: [0, 1, 0] });
  p.push(...platine([...k.roundedExtrude(k.roundedRect(0.36, 0.15, 0.004, 4), { material: 'black', depth: 0.012, bevel: 0.002 }), ...cadre(k, 0.358, 0.148, 0.007)], 1.42, 0.03));
  for (let i = 0; i < 10; i += 1)
    p.push(...platine([
      ...k.lathe([[0.008, 0], [0.008, 0.01], [0, 0.011]], { material: 'chrome', segments: 12 }),
      ...k.rod([0, 0, 0.008], [0, 0.014, 0.034], 0.0035, { material: 'chrome', radial: 8 }),
      ...a(k.lathe([[0.006, 0], [0.005, 0.004], [0, 0.006]], { material: i % 3 ? 'signal' : 'tail', segments: 10 }), [0, 0.026, 0.006]),
    ], i < 5 ? 1.445 : 1.375, -0.11 + (i % 5) * 0.07));
  // Colonne (coudée aussitôt vers la planche : les genoux passent dessous), levier, pédalier.
  const bas = /** @type {P3} */ ([VOLANT[0] - VOLANT_N[0] * 0.08, VOLANT[1] - VOLANT_N[1] * 0.08, VOLANT[2]]);
  p.push(
    ...k.rod([VOLANT[0] - VOLANT_N[0] * 0.01, VOLANT[1] - VOLANT_N[1] * 0.01, VOLANT[2]], bas, 0.028, { material: 'black', radial: 18 }),
    ...k.rod(bas, [0.89, 1.465, VOLANT[2]], 0.02, { material: 'black', radial: 14 }),
    ...k.rod([VOLANT[0] + 0.05, VOLANT[1] - 0.09, VOLANT[2]], [VOLANT[0] + 0.05, VOLANT[1] - 0.06, VOLANT[2] - 0.13], 0.006, { material: 'chrome', radial: 8 }),
    ...a(k.lathe([[0.075, 0], [0.07, 0.02], [0.05, 0.035], [0.055, 0.05], [0.036, 0.065], [0.03, 0.09], [0.01, 0.1]], { material: 'rubber', axis: 'y', segments: 26 }), [LEVIER.pied[0], PLANCHER, LEVIER.pied[2]]),
    ...k.rod(LEVIER.pied, LEVIER.bout, 0.01, { material: 'chrome', radial: 14 }),
  );
  for (const [z, w] of /** @type {const} */ ([[-0.62, 0.07], [-0.5, 0.07], [-0.37, 0.055]]))
    p.push(
      ...k.rod([1.06, 1.24, z], [1.01, 1.09, z], 0.009, { material: 'black', radial: 8 }),
      ...k.orient(k.roundedExtrude(k.roundedRect(w, w === 0.055 ? 0.17 : 0.07, 0.012, 3), { material: 'alu', depth: 0.014, bevel: 0.003, bevelSegments: 1 }), { position: [1.0, 1.09, z], normal: [-0.9, 0.43, 0], up: [0.43, 0.9, 0] }),
    );
  // Contre-portes : losanges capitonnés sous la vitre, accoudoir, tirette.
  const porte = [...boite('black', [0.84, 0.5, 0.012], [0.56, 1.25, 0.878], 0.03, 0.004), ...boite('black', [0.46, 0.05, 0.07], [0.42, 1.34, 0.845], 0.02, 0.014), ...boite('chrome', [0.1, 0.02, 0.016], [0.74, 1.43, 0.866], 0.007, 0.004)];
  for (let i = 0; i < 7; i += 1) porte.push(...k.tube([[0.2 + i * 0.12, 1.06, 0.872], [0.2 + i * 0.12, 1.18, 0.862], [0.2 + i * 0.12, 1.29, 0.872]], { material: S, radius: 0.058, segments: 4, radial: 10 }).map((q) => aplatir(q, 0.872, 0.35)));
  p.push(...k.symmetric(porte));

  // Couchette : matelas, oreiller, dossier et côtés en coussins boutonnés.
  p.push(
    ...boite('black', [0.7, 0.24, 1.74], [-0.47, 1.1, 0], 0.02, 0.008),
    ...boite(S, [0.7, 0.15, 1.7], [-0.47, 1.29, 0], 0.06, 0.04),
    ...[-0.21, 0.21].flatMap((z) => k.orient(boite('leather', [0.36, 0.26, 0.09], [0, 0, 0], 0.06, 0.03), { position: [-0.7, 1.5, z], normal: [0.95, 0.3, 0], up: [-0.3, 0.95, 0] })),
  );
  /** Capiton à losanges, un bouton chromé à chaque croisement. @param {number} l @param {number} h @param {number} n @param {number} m */
  const capiton = (l, h, n, m) => {
    const q = losanges((x, y) => [x, y, 0], [-l / 2, l / 2], [-h / 2, h / 2], n, m, 0.026);
    for (let i = 1; i < n; i += 1) for (let j = 1; j < m; j += 1) if ((i + j) % 2 === 0) q.push(...a(k.lathe([[0.008, 0], [0.006, 0.005], [0, 0.006]], { material: 'chrome', segments: 8 }), [-l / 2 + (i * l) / n, -h / 2 + (j * h) / m, -0.001]));
    return q;
  };
  p.push(...k.orient(capiton(1.62, 0.7, 14, 6), { position: [-0.776, 1.76, 0], normal: [1, -0.13, 0], up: [0.13, 1, 0] }));
  p.push(...k.symmetric(k.orient(capiton(0.62, 0.24, 5, 2), { position: [-0.44, 1.5, 0.862], normal: [0, 0, -1], up: [0, 1, 0] })));
  return p;
}

/** Écrase une pièce vers le plan z = z0. @param {import('../../../tools/vehicles/kit.mjs').Part} q @param {number} z0 @param {number} f */
function aplatir(q, z0, f) {
  const g = q.geometry.clone();
  g.translate(0, 0, -z0).scale(1, 1, f).translate(0, 0, z0);
  return { ...q, geometry: g };
}
