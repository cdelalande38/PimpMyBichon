// @ts-check
// Habitacle ouvert du buggy : baignoire noire, planche peinte comme la cuve, deux compteurs ronds dans
// une casquette derrière le volant, interrupteurs, levier, pédalier, frein à main. Volant, pommeau et
// baquets sont des pièces partagées posées par l'app sur les ancres (tools/vehicles/habitacle.mjs).

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number]} P2 */
/** @typedef {[number, number, number]} P3 */

export const PLANCHER = 0.255;
/** Dessus des tapis : où portent les talons et les sièges (manifeste, interior.clearance.floor). */
export const SOL = PLANCHER + 0.01;
/** Face de la planche (x) et son dessus (y). */
export const PLANCHE = /** @type {const} */ ({ x: 0.43, y: 0.715 });
const VOLANT = /** @type {P3} */ ([0.07, 0.96, -0.24]);
const VOLANT_N = /** @type {P3} */ ([-0.86, 0.51, 0]);
const LEVIER = /** @type {const} */ ({ pied: /** @type {P3} */ ([0.13, 0.285, 0]), bout: /** @type {P3} */ ([0.045, 0.6, 0]) });
const SIEGE = /** @type {const} */ ({ x: -0.4, z: 0.238 });
/** Compteurs : vitesse devant le conducteur, régime à sa droite ; normale vers son œil. Hauteur réglée pour lire la vitesse avec tous les volants (tests/unit/tableau-vue.test.ts). */
export const CADRANS = /** @type {const} */ ({ r: 0.05, n: /** @type {P3} */ ([-0.93, 0.37, 0]), vitesse: /** @type {P3} */ ([0.4, 0.94, -0.32]), regime: /** @type {P3} */ ([0.4, 0.94, -0.2]) });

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

/** @param {Kit} k @param {{ surface: (x: number, z: number) => number, cotes: (x: number) => { bord: number } }} c @returns {Parts} */
export default function habitacle(k, c) {
  /** @type {Parts} */
  const p = [];
  const boite = (/** @type {number} */ l, /** @type {number} */ h, /** @type {number} */ r, /** @type {number} */ e, /** @type {string} */ material, /** @type {number} */ bevel = 0.01) => k.roundedExtrude(k.roundedRect(l, h, r, 4), { material, depth: e, bevel, bevelSegments: 2 });

  // Baignoire : du dossier aux pieds, ouverte sous le jonc du cockpit.
  const demi = (/** @type {number} */ x) => k.roundedHalf({ bottom: PLANCHER, top: c.cotes(x).bord - 0.012, halfWidthBottom: 0.5, halfWidthTop: 0.508, rBottom: 0.05, rTop: 0.02, crown: 0.02, n: 5 });
  p.push(
    ...k
      .loft({ sectionAt: (x) => k.mirrorSection(demi(x)), xs: k.sampleX(-0.832, 0.8, { step: 0.08, endZone: 0.05, endCount: 3, breaks: [0.5] }), material: (f) => (!f.cap && f.x < 0.5 && f.y > c.cotes(f.x).bord - 0.035 ? 'paint_vide' : 'black'), inward: true, crease: 50 })
      .filter((q) => q.material !== 'paint_vide'),
  );
  // Tapis de caoutchouc striés, un par place, et tunnel.
  for (const s of [-1, 1]) {
    p.push(...k.place(k.roundedExtrude(k.roundedRect(0.5, 0.36, 0.03, 4), { material: 'rubber', depth: 0.008, bevel: 0.003, axis: 'y' }), { position: [0.4, PLANCHER + 0.004, s * 0.25] }));
    for (let i = 0; i < 9; i += 1) p.push(...k.rod([0.21 + i * 0.048, PLANCHER + 0.0048, s * 0.25 - 0.15], [0.21 + i * 0.048, PLANCHER + 0.0048, s * 0.25 + 0.15], 0.004, { material: 'rubber', radial: 6 }));
  }
  p.push(...k.place(boite(1.3, 0.07, 0.03, 0.09, 'black', 0.02), { position: [0.1, PLANCHER + 0.02, 0] }));

  // Planche : bandeau peint d'un flanc à l'autre, sous le bord avant du cockpit ; bourrelet de sellerie.
  p.push(...k.place(boite(0.05, 0.088, 0.02, 0.985, 'paint_carrosserie', 0.012), { position: [PLANCHE.x + 0.025, 0.668, 0] }));
  p.push(...k.place(boite(0.1, 0.035, 0.016, 0.985, 'paint_sellerie', 0.012), { position: [PLANCHE.x + 0.042, PLANCHE.y - 0.008, 0] }));
  const surPlanche = (/** @type {Parts} */ q, /** @type {number} */ y, /** @type {number} */ z) => k.orient(q, { position: [PLANCHE.x, y, z], normal: [-1, 0, 0], up: [0, 1, 0] });
  // Boîte à gants, jonc chromé, serrure.
  p.push(...surPlanche(boite(0.3, 0.058, 0.018, 0.01, 'paint_carrosserie', 0.004), 0.652, 0.28));
  p.push(...surPlanche(k.tube(k.roundedRect(0.312, 0.07, 0.022, 4).map(([a, b]) => /** @type {P3} */ ([a, b, 0])), { material: 'chrome', radius: 0.003, closed: true, segments: 60, radial: 6 }), 0.652, 0.28));
  p.push(...surPlanche(k.lathe([[0.009, 0], [0.009, 0.01], [0.006, 0.013], [0, 0.013]], { material: 'chrome', segments: 14 }), 0.668, 0.28));
  // Interrupteurs à bascule sur une platine d'alu, voyants, bouton de démarrage.
  p.push(...surPlanche(boite(0.2, 0.068, 0.01, 0.006, 'alu', 0.002), 0.652, 0));
  for (let i = 0; i < 4; i += 1) {
    const z = -0.045 + i * 0.04;
    p.push(...surPlanche(k.lathe([[0.008, 0], [0.008, 0.008], [0, 0.009]], { material: 'chrome', segments: 12 }), 0.64, z));
    p.push(...k.rod([PLANCHE.x - 0.006, 0.64, z], [PLANCHE.x - 0.03, 0.632, z], 0.003, { material: 'chrome', radial: 6 }));
    p.push(...surPlanche(k.lathe([[0.005, 0], [0.005, 0.006], [0, 0.008]], { material: i === 0 ? 'tail' : 'signal', segments: 10 }), 0.67, z));
  }
  p.push(...surPlanche(k.lathe([[0.014, 0], [0.014, 0.012], [0.01, 0.016], [0, 0.016]], { material: 'tail', segments: 20 }), 0.652, -0.078));

  // Casquette des deux compteurs, posée sur la planche.
  /** @type {P2[]} */
  const contour = [];
  for (const [z, de, a] of /** @type {const} */ ([[0.06, -90, 90], [-0.06, 90, 270]])) contour.push(...k.arc(z, 0, CADRANS.r + 0.014, de, a, 12));
  const milieu = /** @type {P3} */ ([CADRANS.vitesse[0], CADRANS.vitesse[1], (CADRANS.vitesse[2] + CADRANS.regime[2]) / 2]);
  p.push(...k.orient(k.place(k.roundedExtrude(contour, { material: 'black', depth: 0.07, bevel: 0.012, bevelSegments: 3 }), { position: [0, 0, -0.045] }), { position: milieu, normal: CADRANS.n, up: [0, 1, 0] }));
  for (const z of [-0.045, 0.045]) p.push(...k.rod([0.47, PLANCHE.y - 0.02, milieu[2] + z], [milieu[0] + 0.035, milieu[1] - 0.03, milieu[2] + z], 0.012, { material: 'black', radial: 12 }));
  for (const at of [CADRANS.vitesse, CADRANS.regime]) {
    const { r } = CADRANS;
    /** @type {Parts} */
    const cadran = [
      ...k.lathe([[r + 0.007, -0.012], [r + 0.007, 0.002], [r + 0.002, 0.006], [r, 0.003]], { material: 'chrome', segments: 40 }),
      ...k.lathe([[r, -0.004], [0, -0.004]], { material: 'black', segments: 40 }),
    ];
    for (let i = 0; i <= 10; i += 1) {
      const a = ((225 - 27 * i) * Math.PI) / 180;
      const r0 = r * (i % 2 ? 0.8 : 0.7);
      cadran.push(...k.rod([r0 * Math.cos(a), r0 * Math.sin(a), -0.003], [r * 0.92 * Math.cos(a), r * 0.92 * Math.sin(a), -0.003], 0.0018, { material: 'alu', radial: 4 }));
    }
    p.push(...k.orient(cadran, { position: at, normal: CADRANS.n, up: [0, 1, 0] }));
  }

  // Colonne de direction, du volant à la planche.
  p.push(...k.rod([VOLANT[0] + 0.02, VOLANT[1] - 0.012, VOLANT[2]], [PLANCHE.x + 0.02, VOLANT[1] - 0.012 - (PLANCHE.x - VOLANT[0]) * 0.593, VOLANT[2]], 0.021, { material: 'black', radial: 14 }));
  // Levier droit et fin, soufflet, et frein à main entre les sièges.
  p.push(...k.place(k.lathe([[0.05, 0], [0.048, 0.012], [0.036, 0.02], [0.04, 0.03], [0.028, 0.04], [0.03, 0.05], [0.018, 0.062], [0.008, 0.07]], { material: 'rubber', axis: 'y', segments: 20 }), { position: LEVIER.pied }));
  p.push(...k.rod(LEVIER.pied, LEVIER.bout, 0.0065, { material: 'chrome', radial: 10 }));
  p.push(...k.tube([[-0.1, PLANCHER + 0.04, 0], [-0.16, PLANCHER + 0.08, 0], [-0.3, PLANCHER + 0.17, 0]], { material: 'chrome', radius: 0.008, segments: 16, radial: 8 }));
  p.push(...k.rod([-0.24, PLANCHER + 0.131, 0], [-0.33, PLANCHER + 0.189, 0], 0.014, { material: 'black', radial: 12 }));

  // Pédalier : embrayage, frein, accélérateur.
  for (const [z, w] of /** @type {const} */ ([[-0.345, 0.06], [-0.255, 0.06], [-0.155, 0.045]])) {
    p.push(...k.rod([0.74, PLANCHER, z], [0.67, PLANCHER + 0.15, z], 0.008, { material: 'black', radial: 8 }));
    p.push(...k.orient(k.roundedExtrude(k.roundedRect(w, w === 0.045 ? 0.12 : 0.055, 0.01, 3), { material: 'alu', depth: 0.012, bevel: 0.003, bevelSegments: 1 }), { position: [0.66, PLANCHER + 0.155, z], normal: [-0.9, 0.43, 0], up: [0.43, 0.9, 0] }));
  }
  return p;
}
