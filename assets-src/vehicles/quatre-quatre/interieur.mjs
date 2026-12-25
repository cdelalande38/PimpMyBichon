// @ts-check
// Habitacle du 4x4 : plancher bas, garnitures, planche droite à deux cadrans, console à deux leviers, et la banquette du
// modèle d'origine redescendue à hauteur d'assise. Volant, pommeau et sièges avant sont ceux du catalogue partagé, posés
// par l'app sur les ancres ; la lumière des cadrans vient du manifeste (cabin.panels).

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number]} P2 */
/** @typedef {[number, number, number]} P3 */

export const PLANCHER = 0.47;
const COTE = 0.79; // garnitures de flanc
const CEINTURE = 1.075;
const VOLANT = /** @type {P3} */ ([0.075, 1.17, -0.38]);
const VERS_CONDUCTEUR = /** @type {P3} */ ([-0.82, 0.57, 0]);
/** Cadrans : centre, écart de part et d'autre, rayon (le manifeste pose leur lumière au même endroit). */
const CADRANS = /** @type {const} */ ({ x: 0.205, y: 1.215, z: -0.38, ecart: 0.066, r: 0.05, n: [-0.94, 0.34, 0] });
const LEVIER = /** @type {const} */ ({ pied: [0.0, 0.66, 0], bout: [-0.05, 0.86, 0] });
const SIEGE = /** @type {const} */ ({ x: -0.37, z: 0.38 });

/** @param {Kit} k @returns {{ node: string, position: P3, rotation?: P3 }[]} */
export function ancres(k) {
  const pente = Math.atan2(LEVIER.pied[0] - LEVIER.bout[0], LEVIER.bout[1] - LEVIER.pied[1]);
  return [
    { node: 'volant', ...k.anchorPose(VOLANT, VERS_CONDUCTEUR) },
    { node: 'pommeau', position: [...LEVIER.bout], rotation: [0, -0.2, pente] },
    { node: 'siege_avant_gauche', position: [SIEGE.x, PLANCHER, -SIEGE.z] },
    { node: 'siege_avant_droit', position: [SIEGE.x, PLANCHER, SIEGE.z] },
  ];
}

/**
 * @param {Kit} k
 * @param {{
 *   reprise: (nom: string, role: string) => Parts, percee: (parts: Parts, role: string) => Parts, cabine: Parts,
 *   arche: { x: number, y: number, r: number },
 * }} c
 * @returns {Parts}
 */
export default function interieur(k, c) {
  /** @param {number} l @param {number} h @param {number} r @param {number} p @param {string} material @param {number} [bevel] @param {'x' | 'y' | 'z'} [axis] */
  const bloc = (l, h, r, p, material, bevel = 0.01, axis = 'z') => k.roundedExtrude(k.roundedRect(l, h, r, r < 0.02 ? 2 : 4), { material, depth: p, bevel, bevelSegments: bevel < 0.008 ? 1 : 2, axis });
  const a = (/** @type {Parts} */ p, /** @type {P3} */ position) => k.place(p, { position });
  const versConducteur = (/** @type {Parts} */ p, /** @type {P3} */ position) => k.orient(p, { position, normal: [...CADRANS.n], up: [0, 1, 0] });

  // Doublure : pavillon et montants d'origine ; dessous, plancher, tablier, flancs découpés aux passages de roue, fond.
  const demi = Math.asin((PLANCHER - c.arche.y) / c.arche.r) * (180 / Math.PI);
  /** @type {P2[]} */
  const flanc = [[0.66, PLANCHER], [0.66, CEINTURE], [-1.85, CEINTURE], [-1.85, PLANCHER], ...k.arc(c.arche.x, c.arche.y, c.arche.r, 180 - demi, demi, 24)];
  /** @type {Parts} */
  const p = [
    ...c.percee(c.cabine, 'black'),
    ...k.symmetric(a(k.roundedExtrude(flanc, { material: 'black', depth: 0.01 }), [0, 0, COTE + 0.005])),
    ...a(bloc(1.42, 2 * COTE, 0.002, 0.01, 'black', 0, 'y'), [-0.04, PLANCHER - 0.005, 0]),
    ...a(bloc(1.12, 0.99, 0.002, 0.01, 'black', 0, 'y'), [-1.3, PLANCHER - 0.005, 0]),
    ...a(bloc(0.24, 2 * COTE, 0.002, 0.01, 'black', 0, 'y'), [-1.735, PLANCHER - 0.005, 0]),
    ...a(bloc(2 * COTE, CEINTURE - PLANCHER, 0.002, 0.01, 'black', 0, 'x'), [0.655, (CEINTURE + PLANCHER) / 2, 0]),
    ...a(bloc(2 * COTE, CEINTURE - PLANCHER, 0.002, 0.01, 'black', 0, 'x'), [-1.85, (CEINTURE + PLANCHER) / 2, 0]),
    ...a(bloc(0.34, 2 * COTE, 0.002, 0.01, 'black', 0, 'y'), [0.5, CEINTURE, 0]),
  ];

  // Planche : un bandeau plein largeur, une tablette, une poignée de maintien côté passager.
  p.push(
    ...k.roundedExtrude([[0.166, 0.935], [0.205, 0.91], [0.6, 0.88], [0.6, 1.05], [0.37, 1.06], [0.345, 1.14], [0.2, 1.13], [0.155, 1.1]], { material: 'black', depth: 1.53, bevel: 0.014, bevelSegments: 3 }),
    ...a(bloc(0.5, 0.13, 0.02, 0.012, 'paint_sellerie', 0.005, 'x'), [0.158, 1.0, 0.42]),
    ...k.tube([[0.16, 1.075, 0.26], [0.12, 1.085, 0.28], [0.115, 1.085, 0.42], [0.12, 1.085, 0.56], [0.16, 1.075, 0.58]], { material: 'black', radius: 0.012, segments: 32, radial: 10 }),
    ...[-0.68, -0.09, 0.09, 0.71].flatMap((z) => k.orient(k.lathe([[0.034, 0], [0.034, 0.012], [0.026, 0.012], [0.022, 0.004], [0, 0.004]], { material: 'black', segments: 24 }), { position: [0.156, 1.05, z], normal: [-1, 0, 0] })),
    ...[-0.045, 0, 0.045].flatMap((z) => k.orient(bloc(0.02, 0.012, 0.003, 0.012, 'tail', 0.002), { position: [0.158, 0.985, z], normal: [-1, 0, 0] })),
  );
  // Combiné : boîtier, visière, deux lunettes de cadran.
  p.push(
    ...versConducteur(bloc(0.29, 0.135, 0.05, 0.06, 'black', 0.012), [CADRANS.x + 0.035, CADRANS.y - 0.004, CADRANS.z]),
    ...k.place(bloc(0.11, 0.016, 0.007, 0.3, 'black', 0.006), { position: [CADRANS.x + 0.022, CADRANS.y + 0.066, CADRANS.z], rotation: [0, 0, -0.25] }),
    ...[-1, 1].flatMap((s) => versConducteur(k.lathe([[CADRANS.r + 0.008, 0], [CADRANS.r + 0.006, 0.006], [CADRANS.r + 0.001, 0.006], [CADRANS.r, 0]], { material: 'chrome', segments: 40 }), [CADRANS.x + 0.004, CADRANS.y, CADRANS.z + s * CADRANS.ecart])),
    ...k.rod([VOLANT[0] + 0.03, VOLANT[1] - 0.02, VOLANT[2]], [0.24, 1.03, VOLANT[2]], 0.032, { material: 'black', radial: 14 }),
  );

  // Console : boîte et transfert, deux leviers, frein à main.
  p.push(
    ...a(bloc(0.95, 0.2, 0.05, 0.2, 'black', 0.03), [0.1, 0.555, 0]),
    ...a(k.lathe([[0.05, 0], [0.046, 0.014], [0.032, 0.03], [0.022, 0.05], [0.01, 0.06]], { material: 'black', axis: 'y', segments: 22 }), [...LEVIER.pied]),
    ...k.rod([...LEVIER.pied], [...LEVIER.bout], 0.007, { material: 'chrome', radial: 10 }),
    ...k.rod([-0.13, 0.64, 0.045], [-0.16, 0.77, 0.05], 0.007, { material: 'chrome', radial: 10 }),
    ...k.ellipsoid([-0.162, 0.78, 0.05], [0.019, 0.022, 0.019], { material: 'black', segments: 18 }),
    ...k.rod([-0.3, 0.655, -0.05], [-0.14, 0.72, -0.05], 0.013, { material: 'black', radial: 10 }),
  );

  // Portes : panneau de sellerie, accoudoir, tirette ; tapis arrière.
  p.push(
    ...k.symmetric([
      ...a(bloc(0.6, 0.36, 0.04, 0.014, 'paint_sellerie', 0.006), [-0.09, 0.86, COTE - 0.006]),
      ...a(bloc(0.4, 0.05, 0.02, 0.06, 'black', 0.015), [-0.15, 0.86, COTE - 0.035]),
      ...a(bloc(0.11, 0.022, 0.008, 0.016, 'chrome', 0.005), [0.1, 0.98, COTE - 0.018]),
    ]),
    ...a(bloc(0.42, 0.94, 0.02, 0.012, 'black', 0.004, 'y'), [-0.85, PLANCHER + 0.006, 0]),
  );

  // Banquette d'origine, redescendue ; son coffre entre les passages de roue.
  for (const nom of ['body_16', 'body_17', 'body_36', 'body_37']) p.push(...a(c.reprise(nom, 'paint_sellerie'), [0, -0.295, 0]));
  p.push(...a(bloc(0.4, 0.34, 0.02, 0.96, 'black', 0.012), [-1.22, 0.64, 0]));
  return p;
}
