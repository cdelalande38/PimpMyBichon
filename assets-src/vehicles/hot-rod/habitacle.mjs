// @ts-check
// Habitacle du hot rod : baignoire noire, contre-portes et cloison capitonnées en boudins, planche peinte
// comme la caisse, deux gros cadrans dans une casquette derrière le volant, levier droit, pédalier.
// Volant, pommeau et sièges sont des pièces partagées posées par l'app sur les ancres ; un accoudoir
// étroit entre les deux sièges en fait une banquette.

import { peau, grille } from './surfaces.mjs';

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number]} P2 */
/** @typedef {[number, number, number]} P3 */

export const PLANCHER = 0.153;
/** Dessus des tapis (manifeste, interior.clearance.floor). */
export const SOL = PLANCHER + 0.008;
/** Face de la planche et son dessus (manifeste, interior.clearance.dash). */
export const PLANCHE = /** @type {const} */ ({ x: 0.1, y: 0.95, bas: 0.8 });
export const VOLANT = /** @type {P3} */ ([-0.055, 0.866, -0.215]);
const VOLANT_N = /** @type {P3} */ ([-0.77, 0.638, 0]);
const LEVIER = /** @type {const} */ ({ pied: /** @type {P3} */ ([0.08, 0.24, 0]), bout: /** @type {P3} */ ([-0.02, 0.58, 0]) });
export const SIEGE = /** @type {const} */ ({ x: -0.5, z: 0.215, echelle: 0.66 });
export const CADRANS = /** @type {const} */ ({ r: 0.05, n: /** @type {P3} */ ([-0.93, 0.37, 0]), vitesse: /** @type {P3} */ ([0.085, 0.915, -0.295]), regime: /** @type {P3} */ ([0.085, 0.915, -0.175]) });

/** @param {Kit} k @returns {{ node: string, position: P3, rotation?: P3 }[]} */
export function ancres(k) {
  const penche = Math.atan2(LEVIER.pied[0] - LEVIER.bout[0], LEVIER.bout[1] - LEVIER.pied[1]);
  return [
    { node: 'volant', ...k.anchorPose(VOLANT, VOLANT_N) },
    { node: 'pommeau', position: LEVIER.bout, rotation: [0, -0.3, penche] },
    { node: 'siege_avant_gauche', position: [SIEGE.x, SOL, -SIEGE.z] },
    { node: 'siege_avant_droit', position: [SIEGE.x, SOL, SIEGE.z] },
  ];
}

/** @param {Kit} k @param {ReturnType<typeof import('./caisse.mjs').caisse>} c @returns {Parts} */
export default function habitacle(k, c) {
  /** @type {Parts} */
  const p = [];
  const boite = (/** @type {number} */ l, /** @type {number} */ h, /** @type {number} */ r, /** @type {number} */ e, /** @type {string} */ material, bevel = 0.01) => k.roundedExtrude(k.roundedRect(l, h, r, 4), { material, depth: e, bevel, bevelSegments: 2 });
  const VIDE = 'paint_vide';

  // Baignoire : parallèle à la tôle, ouverte sous le pavillon.
  const [ar, av] = [-0.945, 0.44];
  /** @param {number} x @returns {P2[]} */
  const demi = (x) => {
    const q = c.cotes(x);
    const sol = Math.max(PLANCHER, q.bas + 0.014);
    const mur = (/** @type {number} */ y) => c.flanc(x, y) - 0.03;
    const y1 = q.bord - q.rh;
    /** @type {P2[]} */
    const pts = [...k.segment([0, sol], [mur(sol) - 0.03, sol], 4), ...k.arc(mur(sol) - 0.03, sol + 0.03, 0.03, -90, 0, 4)];
    for (let i = 1; i <= 6; i += 1) pts.push([mur(sol + 0.03 + ((y1 - sol - 0.03) * i) / 6), sol + 0.03 + ((y1 - sol - 0.03) * i) / 6]);
    const z = c.demi(x, 0) - 0.029;
    pts.push([z, c.dessus(x, z) - 0.012]);
    for (const f of [0.75, 0.5, 0.25, 0]) pts.push([z * f, c.dessus(x, z * f) - 0.012]);
    return pts;
  };
  p.push(
    ...k
      .loft({
        sectionAt: (x) => k.mirrorSection(demi(x)),
        xs: k.sampleX(ar, av, { step: 0.09, endZone: 0.05, endCount: 3, breaks: [-0.6, 0.12] }),
        material: (f) => (!f.cap && f.x < 0.17 && f.y > c.cotes(f.x).bord - c.cotes(f.x).rh * 0.5 && Math.abs(f.z) < c.demi(f.x, 0) - 0.031 ? VIDE : 'black'),
        inward: true,
        crease: 50,
      })
      .filter((q) => q.material !== VIDE),
  );

  // Contre-portes et cloison du fond : boudins verticaux de sellerie sous un jonc chromé.
  /** @type {Parts} */
  const porte = [];
  for (let i = 0; i < 14; i += 1) {
    const x = -0.57 + i * 0.05;
    const f = (/** @type {number} */ y) => /** @type {P3} */ ([x, y, c.flanc(x, y) - 0.032]);
    porte.push(...k.tube([f(0.36), f(0.5), f(0.65), f(0.8)], { material: 'paint_sellerie', radius: 0.0262, segments: 3, radial: 8 }));
  }
  for (const y of [0.345, 0.82]) porte.push(...k.tube(Array.from({ length: 9 }, (_, i) => /** @type {P3} */ ([-0.605 + i * 0.09, y, c.flanc(-0.605 + i * 0.09, y) - 0.036])), { material: 'chrome', radius: 0.007, segments: 10, radial: 6 }));
  // Poignée et lève-vitre.
  porte.push(...k.rod([-0.05, 0.7, c.flanc(-0.05, 0.7) - 0.05], [-0.05, 0.7, c.flanc(-0.05, 0.7) - 0.085], 0.01, { material: 'chrome', radial: 12 }), ...k.rod([-0.05, 0.7, c.flanc(-0.05, 0.7) - 0.08], [-0.14, 0.69, c.flanc(-0.14, 0.7) - 0.085], 0.0075, { material: 'chrome', radial: 10 }));
  p.push(...k.symmetric(porte));
  for (let i = 0; i < 17; i += 1) {
    const z = -0.4 + i * 0.05;
    p.push(...k.tube([[-0.905, 0.4, z], [-0.915, 0.65, z], [-0.925, 0.9, z]], { material: 'paint_sellerie', radius: 0.0265, segments: 2, radial: 8 }));
  }
  p.push(...k.rod([-0.915, 0.925, -0.42], [-0.915, 0.925, 0.42], 0.009, { material: 'chrome', radial: 10 }));
  // Accoudoir entre les deux sièges.
  p.push(...k.place(boite(0.4, 0.1, 0.03, 0.05, 'paint_sellerie', 0.02), { position: [-0.49, 0.36, 0] }));

  // Tablettes noires : sous le pare-brise (jusqu'au pied de la vitre) et sous la lunette.
  const tablette = (/** @type {number} */ x0, /** @type {number} */ x1) => peau((x, t) => { const z = t * (c.cotes(x).zE - 0.012); return [x, c.dessus(x, z) - 0.014, z]; }, grille([x0, -1], [x1, 1], 6, 20), 'black', { sens: -1 });
  p.push(...tablette(0.13, 0.32), ...tablette(-0.99, -0.88));

  // Planche : un bandeau roulé d'un flanc à l'autre.
  const haut = (/** @type {number} */ z) => c.dessus(0.13, z) - 0.012;
  /** Profil du bandeau : dessous, face bombée, retour sous le pare-brise. @type {[number, number][]} [x, part de la hauteur] */
  const profil = [[0.2, 0], [0.15, -0.03], [0.118, 0.02], [0.104, 0.16], [PLANCHE.x, 0.45], [0.102, 0.75], [0.112, 0.93], [0.135, 1.0], [0.16, 0.995]];
  const [px, py] = [0, 1].map((d) => k.smoothCurve(profil.map((q, i) => /** @type {P2} */ ([i, k.at(q, d)]))));
  const large = c.flanc(0.13, 0.86) - 0.026;
  p.push(...peau((z, t) => [/** @type {(x: number) => number} */ (px)(t), PLANCHE.bas + (haut(z) - PLANCHE.bas) * /** @type {(x: number) => number} */ (py)(t), z], grille([-large, 0], [large, 8], 20, 24), 'paint_carrosserie'));
  const surPlanche = (/** @type {Parts} */ q, /** @type {number} */ y, /** @type {number} */ z) => k.orient(q, { position: [PLANCHE.x + 0.002, y, z], normal: [-1, 0, 0], up: [0, 1, 0] });
  // Côté passager : boîte à gants cerclée, serrure ; au milieu, platine d'alu à bascules et démarreur.
  p.push(...surPlanche(k.tube(k.roundedRect(0.27, 0.078, 0.024, 5).map(([a, b]) => /** @type {P3} */ ([a, b, 0])), { material: 'chrome', radius: 0.003, closed: true, segments: 40, radial: 5 }), 0.876, 0.3));
  p.push(...surPlanche(k.lathe([[0.01, 0], [0.01, 0.01], [0.007, 0.013], [0, 0.013]], { material: 'chrome', segments: 16 }), 0.897, 0.3));
  p.push(...surPlanche(boite(0.17, 0.075, 0.012, 0.008, 'alu', 0.003), 0.872, 0.03));
  for (let i = 0; i < 4; i += 1) {
    const z = -0.03 + i * 0.036;
    p.push(...surPlanche(k.lathe([[0.008, 0], [0.008, 0.01], [0, 0.011]], { material: 'chrome', segments: 12 }), 0.858, z));
    p.push(...k.rod([PLANCHE.x - 0.008, 0.858, z], [PLANCHE.x - 0.032, 0.85, z], 0.003, { material: 'chrome', radial: 6 }));
    p.push(...surPlanche(k.lathe([[0.005, 0], [0.005, 0.008], [0, 0.01]], { material: 'rubber', segments: 10 }), 0.89, z));
  }
  p.push(...surPlanche(k.lathe([[0.014, 0], [0.014, 0.014], [0.01, 0.018], [0, 0.018]], { material: 'rubber', segments: 20 }), 0.872, -0.075));

  // Casquette des deux cadrans, posée sur la planche.
  /** @type {P2[]} */
  const contour = [];
  for (const [z, de, a] of /** @type {const} */ ([[0.06, -90, 90], [-0.06, 90, 270]])) contour.push(...k.arc(z, 0, CADRANS.r + 0.013, de, a, 14));
  const milieu = /** @type {P3} */ ([CADRANS.vitesse[0], CADRANS.vitesse[1], (CADRANS.vitesse[2] + CADRANS.regime[2]) / 2]);
  p.push(...k.orient(k.place(k.roundedExtrude(contour, { material: 'black', depth: 0.06, bevel: 0.012, bevelSegments: 3 }), { position: [0, 0, -0.04] }), { position: milieu, normal: CADRANS.n, up: [0, 1, 0] }));
  for (const at of [CADRANS.vitesse, CADRANS.regime]) {
    const { r } = CADRANS;
    /** @type {Parts} */
    const cadran = [
      ...k.lathe([[r + 0.008, -0.012], [r + 0.008, 0.003], [r + 0.002, 0.008], [r, 0.003]], { material: 'chrome', segments: 44 }),
      ...k.lathe([[r, -0.004], [0, -0.004]], { material: 'black', segments: 44 }),
    ];
    for (let i = 0; i <= 10; i += 1) {
      const a = ((225 - 27 * i) * Math.PI) / 180;
      const r0 = r * (i % 2 ? 0.8 : 0.7);
      cadran.push(...k.rod([r0 * Math.cos(a), r0 * Math.sin(a), -0.003], [r * 0.92 * Math.cos(a), r * 0.92 * Math.sin(a), -0.003], 0.0018, { material: 'alu', radial: 4 }));
    }
    p.push(...k.orient(cadran, { position: at, normal: CADRANS.n, up: [0, 1, 0] }));
  }

  // Colonne de direction : dans l'axe du volant jusque sous la planche, un cardan, puis la cloison.
  const cardan = /** @type {P3} */ ([VOLANT[0] - VOLANT_N[0] * 0.19, VOLANT[1] - VOLANT_N[1] * 0.19, VOLANT[2]]);
  p.push(...k.rod([VOLANT[0] - VOLANT_N[0] * 0.02, VOLANT[1] - VOLANT_N[1] * 0.02, VOLANT[2]], cardan, 0.019, { material: 'chrome', radial: 16 }));
  p.push(...k.ellipsoid(cardan, [0.024, 0.024, 0.024], { material: 'alu', segments: 16 }), ...k.rod(cardan, [0.43, 0.66, VOLANT[2]], 0.012, { material: 'chrome', radial: 12 }));

  // Tapis striés, tunnel, levier et son soufflet, frein à main.
  for (const s of [-1, 1]) {
    p.push(...k.place(k.roundedExtrude(k.roundedRect(0.46, 0.34, 0.03, 4), { material: 'rubber', depth: 0.008, bevel: 0.003, axis: 'y' }), { position: [0.08, PLANCHER + 0.004, s * 0.235] }));
    for (let i = 0; i < 8; i += 1) p.push(...k.rod([-0.09 + i * 0.048, PLANCHER + 0.0048, s * 0.235 - 0.14], [-0.09 + i * 0.048, PLANCHER + 0.0048, s * 0.235 + 0.14], 0.004, { material: 'rubber', radial: 6 }));
  }
  p.push(...k.place(boite(1.2, 0.08, 0.03, 0.1, 'black', 0.02), { position: [-0.18, PLANCHER + 0.02, 0] }));
  p.push(...k.place(k.lathe([[0.05, 0], [0.048, 0.012], [0.036, 0.02], [0.04, 0.03], [0.028, 0.04], [0.03, 0.05], [0.018, 0.062], [0.008, 0.07]], { material: 'rubber', axis: 'y', segments: 20 }), { position: LEVIER.pied }));
  p.push(...k.rod(LEVIER.pied, LEVIER.bout, 0.0075, { material: 'chrome', radial: 12 }));

  // Pédalier : embrayage, frein, accélérateur.
  for (const [z, w] of /** @type {const} */ ([[-0.32, 0.06], [-0.23, 0.06], [-0.13, 0.045]])) {
    p.push(...k.rod([0.435, PLANCHER + 0.05, z], [0.395, PLANCHER + 0.15, z], 0.008, { material: 'black', radial: 8 }));
    p.push(...k.orient(k.roundedExtrude(k.roundedRect(w, w === 0.045 ? 0.12 : 0.055, 0.01, 3), { material: 'alu', depth: 0.012, bevel: 0.003, bevelSegments: 1 }), { position: [0.385, PLANCHER + 0.155, z], normal: [-0.9, 0.43, 0], up: [0.43, 0.9, 0] }));
  }
  return p;
}
