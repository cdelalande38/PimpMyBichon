// @ts-check
// Le hot rod : un coupé à deux places des années trente, dessiné pour le jeu (aucun modèle réel, aucune
// voiture de film) : toit rabaissé, caisse étroite en tonneau, pas d'ailes, châssis en vue, calandre en
// écusson à lamelles, petites roues fines devant et gros pneus derrière, quatre sorties par côté.
// Substitut déclaré (placeholder_hot_rod, TODO_ASSETS.md), modelé par le code : caisse.mjs (cuve, pavillon,
// vitres, joints), chassis.mjs (trains, calandre, phares, échappement), habitacle.mjs, surfaces.mjs (outils).
// Le moteur n'est pas dans ce modèle : l'app pose celui du joueur (manifeste, engine.pose.apparent).

import { caisse, CLOISON, PORTE } from './caisse.mjs';
import { calandre, chassis, echappement, phares, ROUES } from './chassis.mjs';
import habitacle, { ancres } from './habitacle.mjs';

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number, number]} P3 */

/** @param {Kit} k */
export default function hotRod(k) {
  const m = new k.Model('hot-rod');
  const c = caisse(k);
  m.add('carrosserie', [...c.cuve(), ...c.haut(), ...quincaillerie(k, c)]);
  m.add('chassis', [...chassis(k), ...calandre(k)]);
  m.add('optiques', [...phares(k), ...feux(k, c)]);
  m.add('echappement', echappement(k));
  m.add('habitacle', habitacle(k, c));
  for (const a of ancres(k)) m.anchor(a.node, a);
  for (const [nom, { x, r, z }] of Object.entries(ROUES)) {
    m.anchor(`roue_${nom}_droite`, { position: [x, r, z] });
    m.anchor(`roue_${nom}_gauche`, { position: [x, r, -z], rotation: [0, Math.PI, 0] });
  }
  return m;
}

/** Charnières, poignées, rétroviseurs, attaches du coffre, habillage de la cloison, filet de flanc. @param {Kit} k @param {ReturnType<typeof caisse>} c @returns {Parts} */
function quincaillerie(k, c) {
  /** @type {Parts} */
  const cote = [];
  const J = 'paint_joncs';
  const sur = (/** @type {number} */ x, /** @type {number} */ y, d = 0) => /** @type {P3} */ ([x, y, c.flanc(x, y) + d]);
  // Trois charnières en goutte sur le montant arrière : la portière s'ouvre par l'avant.
  for (const y of [0.4, 0.62, 0.84]) {
    const x = PORTE.x0;
    cote.push(...k.rod(sur(x, y - 0.028, 0.006), sur(x, y + 0.028, 0.006), 0.0095, { material: J, radial: 18 }));
    for (const s of [-1, 1]) cote.push(...k.ellipsoid(sur(x, y + s * 0.03, 0.006), [0.0095, 0.007, 0.0095], { material: J, segments: 9 }));
    for (const s of [-1, 1]) cote.push(...k.orient(k.roundedExtrude([[0, -0.018], [0.028, -0.009], [0.036, 0], [0.028, 0.009], [0, 0.018]], { material: J, depth: 0.007, bevel: 0.003, bevelSegments: 2 }), { position: sur(x + s * 0.004, y, 0.002), normal: c.normale.flanc(x, y), up: [0, s, 0] }));
  }
  // Poignée de portière et son écusson, serrure.
  {
    const [x, y] = [0.075, 0.8];
    cote.push(...k.orient([...k.lathe([[0.017, -0.002], [0.017, 0.005], [0.011, 0.009], [0.008, 0.03], [0, 0.031]], { material: J, segments: 20 }), ...k.tube([[0, 0, 0.028], [-0.03, -0.002, 0.034], [-0.075, -0.008, 0.03], [-0.1, -0.012, 0.025]], { material: J, radius: 0.0072, segments: 14, radial: 10 })], { position: sur(x, y), normal: c.normale.flanc(x, y), up: [0, 1, 0] }));
    cote.push(...k.orient(k.lathe([[0.009, 0], [0.009, 0.003], [0.006, 0.005], [0, 0.005]], { material: J, segments: 18 }), { position: sur(x, y - 0.05), normal: c.normale.flanc(x, y - 0.05), up: [0, 1, 0] }));
  }
  // Filet de flanc : de la cloison à la moulure de roue, sous la ceinture.
  const filet = k.smoothCurve([[-0.99, 0.836], [-0.6, 0.87], [-0.2, 0.876], [0.2, 0.862], [CLOISON - 0.02, 0.828]]);
  cote.push(...k.tube(Array.from({ length: 24 }, (_, i) => { const x = CLOISON - 0.02 - i * 0.0628; return sur(x, filet(x), 0.0005); }), { material: J, radius: 0.0052, segments: 40, radial: 5 }));
  // Rétroviseur rond sur l'épaule.
  const tete = /** @type {P3} */ ([0.115, 1.055, 0.69]);
  const pied = /** @type {P3} */ ([0.13, c.dessus(0.13, 0.55) - 0.002, 0.55]);
  cote.push(...k.tube([pied, [0.128, 1.0, 0.6], [0.12, 1.045, 0.675]], { material: J, radius: 0.0065, segments: 14, radial: 8 }), ...k.orient(k.lathe([[0.016, -0.002], [0.016, 0.004], [0.007, 0.008]], { material: J, segments: 20 }), { position: pied, normal: c.normale.dessus(0.13, 0.55), up: [1, 0, 0] }));
  cote.push(...k.orient([...k.lathe([[0, -0.034], [0.028, -0.03], [0.045, -0.016], [0.052, 0.002], [0.049, 0.007], [0.046, 0.004]], { material: J, segments: 36 }), ...k.lathe([[0.047, 0.003], [0, 0.003]], { material: 'alu', segments: 36 })], { position: tete, normal: [-1, 0.06, -0.2], up: [0, 1, 0] }));
  // Coffre : deux charnières et une poignée.
  for (const z of [0.2]) {
    const x = -1.045;
    cote.push(...k.orient([...k.rod([-0.03, 0, 0.006], [0.03, 0, 0.006], 0.008, { material: J, radial: 16 }), ...k.roundedExtrude([[-0.016, 0], [0.016, 0], [0.007, 0.055], [-0.007, 0.055]], { material: J, depth: 0.006, bevel: 0.0025, bevelSegments: 2 })], { position: [x, c.dessus(x, z) + 0.001, z], normal: c.normale.dessus(x, z), up: [-1, 0, 0] }));
  }
  /** @type {Parts} */
  const p = k.symmetric(cote);
  p.push(...k.orient([...k.lathe([[0.018, -0.002], [0.018, 0.005], [0.01, 0.01], [0.008, 0.026], [0, 0.027]], { material: J, segments: 28 }), ...k.tube([[-0.05, 0, 0.024], [0, 0, 0.028], [0.05, 0, 0.024]], { material: J, radius: 0.007, segments: 12, radial: 10 })], { position: [-1.7, c.dessus(-1.7, 0), 0], normal: c.normale.dessus(-1.7, 0), up: [1, 0, 0] }));
  // Cloison : tôle d'alu boulonnée, maître-cylindre et son bocal.
  const x = CLOISON + 0.001;
  p.push(...k.place(k.roundedExtrude(k.roundedRect(0.62, 0.42, 0.06, 6), { material: 'alu', depth: 0.006, bevel: 0.002, bevelSegments: 1, axis: 'x' }), { position: [x + 0.002, 0.63, 0] }));
  for (const [z, y] of [[-0.28, 0.46], [0.28, 0.46], [-0.28, 0.8], [0.28, 0.8], [0, 0.8], [0, 0.46]]) p.push(...k.orient(k.lathe([[0.008, 0], [0.008, 0.004], [0, 0.005]], { material: 'chrome', segments: 6 }), { position: [x + 0.005, /** @type {number} */ (y), /** @type {number} */ (z)], normal: [1, 0, 0] }));
  p.push(...k.rod([x, 0.72, -0.24], [x + 0.1, 0.72, -0.24], 0.024, { material: 'chrome', radial: 24 }), ...k.place(k.lathe([[0.026, 0], [0.026, 0.045], [0.029, 0.047], [0.029, 0.06], [0, 0.062]], { material: 'alu', axis: 'y', segments: 28 }), { position: [x + 0.05, 0.735, -0.24] }));
  return p;
}

/** Feux arrière : deux ronds par côté, le grand et son petit, dans leur coupelle chromée. @param {Kit} k @param {ReturnType<typeof caisse>} c @returns {Parts} */
function feux(k, c) {
  /** @type {Parts} */
  const p = [];
  for (const [y, z, r] of /** @type {const} */ ([[0.635, 0.345, 0.04], [0.56, 0.345, 0.025]])) {
    const x = c.dos(y, z);
    p.push(...k.orient([...k.lathe([[r * 0.5, -0.05], [r + 0.004, -0.03], [r + 0.009, 0.004], [r + 0.004, 0.012], [r, 0.007]], { material: 'chrome', segments: 32 }), ...k.lamp(k.circle(0, 0, r, 28), { material: 'tail', bulge: r * 0.35, depth: 0.009, rings: 3 })], { position: [x - 0.012, y, z], normal: [-1, 0.02, 0.12], up: [0, 1, 0] }));
  }
  return k.symmetric(p);
}
