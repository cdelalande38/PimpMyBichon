// @ts-check
// Sous et derrière la cabine : longerons, trains, sellette, garde-boue, réservoirs, marchepieds, pare-chocs, feux et cheminées.

import { CircleGeometry } from 'three';
import { cintrer } from '../hot-rod/chassis.mjs';
import { ecarter, grille, peau } from '../hot-rod/surfaces.mjs';
import { projecteur } from '../finitions.mjs';
import { CHEMINEE, formes, ROUES } from './cotes.mjs';

/** @typedef {import('./cotes.mjs').Kit} Kit */
/** @typedef {import('./cotes.mjs').Parts} Parts */
/** @typedef {import('./cotes.mjs').P2} P2 */
/** @typedef {import('./cotes.mjs').P3} P3 */

const C = 'paint_chassis';
const R = 'paint_chromes';
/** Garde-boue arrière : rayon, bords intérieur et extérieur. */
const GARDE = /** @type {const} */ ({ r: 0.512, z0: 0.575, z1: 1.135 });

/** @param {Kit} k @returns {Parts} */
export function chassis(k) {
  const { a, boite, rivet, gabarit } = formes(k);
  /** @type {Parts} */
  const cote = [];
  // Longerons en U, boulonnés ; plus bas devant, sous le moteur.
  const long = /** @type {P2[]} */ ([[-2.9, 0.6], [-2.9, 0.78], [0.95, 0.78], [1.25, 0.66], [2.66, 0.62], [2.66, 0.44], [1.2, 0.46], [0.9, 0.56], [-2.7, 0.56]]);
  cote.push(...a(k.roundedExtrude(long, { material: C, depth: 0.075, bevel: 0.01, bevelSegments: 2 }), [0, 0, 0.36]));
  for (let i = 0; i < 12; i += 1) for (const y of [0.615, 0.725]) cote.push(...rivet([-2.8 + i * 0.15, y, 0.3975], [0, 0, 1], 'chrome', 0.009));
  // Essieu avant : poutre, lames, amortisseur, moyeu.
  cote.push(
    ...k.tube([[2.05, 0.34, 0], [2.05, 0.34, 0.4], [2.05, 0.39, 0.6], [2.05, 0.42, 0.8]], { material: C, radius: 0.045, segments: 20, radial: 14 }),
    ...[0, 1, 2].flatMap((i) => k.tube([[1.62 + i * 0.09, 0.5 - i * 0.012, 0.36], [2.05, 0.41 - i * 0.014, 0.36], [2.48 - i * 0.09, 0.5 - i * 0.012, 0.36]], { material: C, radius: 0.012, segments: 18, radial: 8 })),
    ...k.rod([2.18, 0.4, 0.5], [2.28, 0.78, 0.45], 0.026, { material: 'chrome', radial: 16 }),
  );
  for (const x of ROUES.essieux) {
    cote.push(
      ...k.rod([x, ROUES.r, 0], [x, ROUES.r, 0.74], 0.06, { material: C, radial: 20 }),
      ...a(k.lathe([[0.17, -0.1], [0.18, -0.09], [0.18, 0.05], [0.165, 0.06], [0, 0.06]], { material: 'black', segments: 36 }), [x, ROUES.r, 0.72]),
      // Coussin d'air, jambe de force, amortisseur.
      ...a(k.lathe([[0.06, 0], [0.085, 0.02], [0.092, 0.05], [0.08, 0.075], [0.092, 0.1], [0.085, 0.13], [0.06, 0.15], [0, 0.15]], { material: 'rubber', axis: 'y', segments: 28 }), [x - 0.14, 0.44, 0.5]),
      ...boite(C, [0.56, 0.05, 0.08], [x + 0.06, 0.42, 0.5], 0.02, 0.008),
      ...k.rod([x + 0.12, 0.4, 0.44], [x + 0.2, 0.74, 0.42], 0.024, { material: 'chrome', radial: 14 }),
    );
    // Garde-boue rond : bord extérieur roulé, dessous noir.
    const arc = 166;
    /** @type {(t: number, q: number) => P3} */
    const f = (t, q) => {
      const b = (t * Math.PI) / 180;
      const roule = 0.03;
      const [z, d] = q <= 1 ? [GARDE.z0 + (GARDE.z1 - roule - GARDE.z0) * q, 0] : [GARDE.z1 - roule + roule * Math.sin(((q - 1) * Math.PI) / 2), roule * (1 - Math.cos(((q - 1) * Math.PI) / 2))];
      const r = GARDE.r - d;
      return [x + r * Math.cos(b), ROUES.r + r * Math.sin(b), z];
    };
    cote.push(
      ...peau(f, grille([180 - arc, 0], [arc, 1], 36, 3), R),
      ...peau(f, grille([180 - arc, 1], [arc, 2], 36, 5), R),
      ...peau(ecarter(f, -0.007), grille([180 - arc, 0], [arc, 1.9], 14, 4), 'black', { sens: -1 }),
      ...[180 - arc, arc].flatMap((t) => { const [p, q] = [f(t, 0), f(t, 1)]; return k.rod(p, [q[0], q[1], q[2] + 0.02], 0.007, { material: R, radial: 8 }); }),
      ...[60, 120].flatMap((t) => { const q = f(t, 0); return k.rod([q[0], q[1] - 0.03, 0.4], [q[0], q[1] - 0.012, 1.08], 0.012, { material: C, radial: 10 }); }),
      ...[45, 90, 135].flatMap((t) => { const q = f(t, 0.12); return rivet(q, [Math.cos((t * Math.PI) / 180), Math.sin((t * Math.PI) / 180), 0], 'chrome', 0.008); }),
    );
  }
  // Réservoir : virole, fonds bombés, sangles, bouchon, marches antidérapantes.
  const RES = /** @type {const} */ ({ x0: -0.845, x1: 0.4, y: 0.6, z: 0.8, r: 0.268 });
  const l = RES.x1 - RES.x0;
  cote.push(
    ...a(k.lathe([[0, -0.0], [RES.r * 0.5, 0.008], [RES.r * 0.8, 0.028], [RES.r * 0.95, 0.055], [RES.r, 0.09], [RES.r, l * 0.33], [RES.r, l * 0.66], [RES.r, l - 0.09], [RES.r * 0.95, l - 0.055], [RES.r * 0.8, l - 0.028], [RES.r * 0.5, l - 0.008], [0, l]], { material: R, axis: 'x', segments: 56 }), [RES.x0, RES.y, RES.z]),
    ...[0.22, 1.02].flatMap((d) => [
      ...a(k.lathe([[RES.r + 0.001, -0.032], [RES.r + 0.005, -0.03], [RES.r + 0.005, 0.03], [RES.r + 0.001, 0.032]], { material: 'black', axis: 'x', segments: 44 }), [RES.x0 + d, RES.y, RES.z]),
      ...a(k.lathe([[RES.r + 0.004, -0.02], [RES.r + 0.01, -0.017], [RES.r + 0.01, 0.017], [RES.r + 0.004, 0.02]], { material: 'chrome', axis: 'x', segments: 44 }), [RES.x0 + d, RES.y, RES.z]),
    ]),
    ...k.orient(k.lathe([[0.056, -0.01], [0.056, 0.012], [0.05, 0.018], [0.05, 0.03], [0.044, 0.036], [0, 0.038]], { material: 'chrome', segments: 32 }), { position: [-0.62, RES.y + 0.19, RES.z + 0.19], normal: [0, 0.7, 0.7] }),
  );
  for (const [x, w] of [[0.12, 0.42]]) for (const [y, z] of [[0.69, 1.06], [0.44, 1.05]]) cote.push(...marche(k, /** @type {number} */ (x), /** @type {number} */ (y), /** @type {number} */ (z), /** @type {number} */ (w)));
  // Coffre à batteries sous la porte, deux marches, poignée.
  cote.push(
    ...boite(C, [0.82, 0.42, 0.34], [0.99, 0.61, 0.85], 0.03, 0.014),
    ...boite(R, [0.76, 0.36, 0.012], [0.99, 0.61, 1.021], 0.025, 0.005),
    ...boite('chrome', [0.1, 0.022, 0.02], [0.99, 0.745, 1.032], 0.008, 0.004),
    ...[0.68, 1.3].flatMap((x) => [0.47, 0.75].flatMap((y) => rivet([x, y, 1.027], [0, 0, 1], 'chrome', 0.008))),
    ...marche(k, 0.99, 0.825, 1.0, 0.7),
    ...marche(k, 0.99, 0.55, 1.07, 0.7),
    ...marche(k, 0.99, 0.375, 1.05, 0.7),
    ...gabarit([0.68, 0.69, 1.03], [0, 0, 1]),
  );
  // Bavette entre le nez et la cabine, sous le capot.
  cote.push(...boite('black', [0.32, 0.44, 0.02], [1.33, 0.68, 0.66], 0.004, 0));
  // Feux de gabarit le long du châssis, feux arrière ronds sur leur barre.
  for (const x of [-1.985]) cote.push(...boite(C, [0.12, 0.07, 0.2], [x, 0.62, 1.0], 0.02, 0.006), ...gabarit([x, 0.62, 1.102], [0, 0, 1]));
  cote.push(...boite(R, [0.05, 0.17, 0.62], [-2.95, 0.61, 0.74], 0.02, 0.012));
  for (const [z, m] of /** @type {const} */ ([[0.55, 'signal'], [0.72, 'tail'], [0.89, 'tail']]))
    cote.push(...k.orient([...k.lathe([[0.062, -0.004], [0.064, 0.006], [0.058, 0.014], [0.053, 0.008]], { material: 'chrome', segments: 36 }), ...k.lamp(k.circle(0, 0, 0.054, 30), { material: m, bulge: 0.016, depth: 0.012, rings: 4 })], { position: [-2.975, 0.61, z], normal: [-1, 0, 0], up: [0, 1, 0] }));

  /** @type {Parts} */
  const p = k.symmetric(cote);
  // Traverses, ponts, arbre de transmission, sellette.
  for (const x of [-2.86, -1.98, -1.08, -0.1, 0.8]) p.push(...boite(C, [0.09, 0.16, 0.7], [x, 0.67, 0], 0.02, 0.006));
  for (const x of ROUES.essieux) p.push(...k.ellipsoid([x, ROUES.r, 0], [0.17, 0.175, 0.15], { material: C, segments: 28 }), ...a(k.lathe([[0.13, 0], [0.13, 0.02], [0.05, 0.05], [0.045, 0.1], [0, 0.1]], { material: 'black', axis: 'x', segments: 28 }), [x + 0.12, ROUES.r + 0.01, 0]));
  p.push(...k.rod([1.2, 0.56, 0], [-1.28, 0.46, 0], 0.045, { material: 'alu', radial: 20 }), ...k.rod([-1.65, 0.44, 0], [-2.25, 0.44, 0], 0.04, { material: 'alu', radial: 20 }));
  p.push(...boite('black', [0.9, 0.34, 0.4], [0.7, 0.6, 0], 0.06, 0.02)); // boîte de vitesses
  const S = -1.985;
  /** Plateau en fer à cheval : rond devant, deux langues derrière. @type {P2[]} */
  const plateau = [...k.arc(0, 0, 0.45, -90, 90, 28).map(([u, v]) => /** @type {P2} */ ([S + 0.02 + u * 0.95, v])), [S - 0.36, 0.4], [S - 0.46, 0.3], [S - 0.46, 0.13], [S - 0.16, 0.05], ...k.arc(S - 0.06, 0, 0.05, 90, -90, 10), [S - 0.16, -0.05], [S - 0.46, -0.13], [S - 0.46, -0.3], [S - 0.36, -0.4]];
  p.push(
    ...a(k.roundedExtrude(plateau, { material: 'black', depth: 0.045, bevel: 0.012, bevelSegments: 2, axis: 'y' }), [0, 0.94, 0]),
    ...a(k.roundedExtrude(k.circle(S + 0.1, 0, 0.21, 40), { material: 'rubber', depth: 0.004, axis: 'y' }), [0, 0.9625, 0]),
    ...k.symmetric([...boite(C, [0.3, 0.13, 0.06], [S, 0.855, 0.3], 0.03, 0.01), ...k.rod([S, 0.86, 0.26], [S, 0.86, 0.36], 0.035, { material: 'chrome', radial: 20 })]),
    ...boite(C, [0.7, 0.03, 0.72], [S, 0.79, 0], 0.006),
    ...k.rod([S + 0.2, 0.9, 0.4], [S + 0.24, 0.9, 0.52], 0.012, { material: 'chrome', radial: 10 }),
  );
  // Tablier strié derrière la couchette, flexibles en spirale vers la remorque absente.
  p.push(...boite('black', [0.26, 0.018, 1.1], [-1.06, 0.8, 0], 0.004, 0.002));
  for (let i = 0; i < 6; i += 1) p.push(...k.rod([-1.17 + i * 0.044, 0.811, -0.52], [-1.17 + i * 0.044, 0.811, 0.52], 0.004, { material: 'alu', radial: 6 }));
  for (const s of [-1, 1]) {
    /** @type {P3[]} */
    const spire = [[-0.87, 1.62, s * 0.18]];
    for (let i = 0; i <= 108; i += 1) { const t = i / 12; spire.push([-0.945 - 0.05 * Math.cos(t * 2 * Math.PI), 1.56 - t * 0.06, s * 0.18 + 0.05 * Math.sin(t * 2 * Math.PI)]); }
    spire.push([-1.0, 0.98, s * 0.17], [-1.04, 0.84, s * 0.15]);
    p.push(...k.tube(spire, { material: s > 0 ? 'rubber' : 'black', radius: 0.0095, segments: 140, radial: 5 }));
  }
  p.push(...boite('chrome', [0.03, 0.09, 0.5], [-0.875, 1.63, 0], 0.012, 0.006));
  p.push(...parechocs(k));
  return p;
}

/** Marche : plateau d'alu strié sur deux pattes. @param {Kit} k @param {number} x @param {number} y @param {number} z @param {number} w @returns {Parts} */
function marche(k, x, y, z, w) {
  const { boite } = formes(k);
  return [
    ...boite('alu', [w, 0.022, 0.13], [x, y, z], 0.006, 0.003),
    ...Array.from({ length: 5 }, (_, i) => k.rod([x - w / 2 + 0.02, y + 0.012, z - 0.05 + i * 0.025], [x + w / 2 - 0.02, y + 0.012, z - 0.05 + i * 0.025], 0.0035, { material: 'alu', radial: 6 })).flat(),
    ...[-1, 1].flatMap((s) => boite('black', [0.03, 0.05, 0.1], [x + s * (w / 2 - 0.05), y - 0.03, z - 0.04], 0.006, 0.002)),
  ];
}

/** Pare-chocs plongeant : une seule tôle cintrée, bords roulés, antibrouillards dans leurs puits. @param {Kit} k @returns {Parts} */
function parechocs(k) {
  const { a } = formes(k);
  const [bas, haut] = [0.235, 0.63];
  /** @param {number} s de −1 à 1 en travers @param {number} v de 0 à 1 de bas en haut @returns {P3} */
  const f = (s, v) => {
    const t = Math.abs(s);
    // Droit au milieu, puis un quart de rond vers l'aile.
    const [e, r] = [0.9, 0.24];
    const L = e + (r * Math.PI) / 2;
    const u = t * L;
    const [x, z] = u <= e ? [2.9 - 0.03 * (u / e) ** 2, u] : [2.87 - r * (1 - Math.cos((u - e) / r)), e + r * Math.sin((u - e) / r)];
    const bord = 0.035 * (1 - Math.sin(Math.PI * Math.min(1, Math.max(0, v < 0.12 ? v / 0.24 : v > 0.88 ? (1 - v) / 0.24 : 0.5))));
    // Tôle bombée de haut en bas : à plat, un chrome ne renverrait que le sol noir.
    return [x - bord - 0.055 * (2 * v - 1) ** 2, bas + (haut - bas) * v + (v < 0.5 ? 0.09 * t ** 3 * (1 - 2 * v) : 0), Math.sign(s) * z];
  };
  const V = [0, 0.02, 0.045, 0.075, 0.12, 0.3, 0.5, 0.7, 0.88, 0.925, 0.955, 0.98, 1];
  const rangs = (/** @type {number} */ n) => V.map((v) => Array.from({ length: n + 1 }, (_, i) => /** @type {P2} */ ([-1 + (2 * i) / n, v])));
  return [
    ...peau(f, rangs(48), R, { sens: -1 }),
    ...peau(ecarter(f, -0.012, -1), rangs(36), 'black'),
    ...k.symmetric([
      ...k.orient([...k.lathe([[0.062, -0.01], [0.082, 0], [0.084, 0.008], [0.076, 0.015], [0.068, 0.006]], { material: 'chrome', segments: 40 }), ...a(projecteur(k, 0.068), [0, 0, 0.002])], { position: [2.886, 0.43, 0.6], normal: [1, 0, 0.04], up: [0, 1, 0] }),
      // Anneau de remorquage.
      ...k.orient(k.tube(k.circle(0, 0, 0.04, 16).map(([u, v]) => /** @type {P3} */ ([u, v, 0])), { material: 'black', radius: 0.011, closed: true, segments: 32, radial: 10 }), { position: [2.905, 0.43, 0.26], normal: [0, 0, 1] }),
      ...k.rod([2.62, 0.5, 0.36], [2.86, 0.45, 0.4], 0.03, { material: 'black', radial: 10 }),
    ]),
  ];
}

/** Cheminées : coude sous la cabine, silencieux à tôle percée, bouche évasée ; `trous` à part, l'app teinte le métal. @param {Kit} k */
export function cheminees(k) {
  const { a } = formes(k);
  const { x, z, r, haut } = CHEMINEE;
  /** @type {Parts} */
  const p = [
    ...k.tube(cintrer([[-0.7, 0.72, 0.42], [x, 0.72, 0.5], [x, 0.72, z], [x, 1.0, z]], 0.11), { material: 'chrome', radius: r, segments: 30, radial: 18 }),
    // Manchon percé.
    ...a(k.lathe([[r, 0], [0.082, 0.03], [0.088, 0.045], [0.088, 0.3], [0.088, 0.6], [0.088, 0.955], [0.082, 0.97], [r, 1.0]], { material: 'chrome', axis: 'y', segments: 30 }), [x, 1.0, z]),
    ...a(k.lathe([[r, 0], [r, 0.3], [r, haut - 2.0 - 0.07], [r + 0.012, haut - 2.0 - 0.01], [r + 0.013, haut - 2.0], [r + 0.009, haut - 2.0 + 0.003], [r - 0.003, haut - 2.0 - 0.06], [r - 0.004, haut - 2.0 - 0.3], [0, haut - 2.0 - 0.3]], { material: 'chrome', axis: 'y', segments: 30 }), [x, 2.0, z]),
    ...[1.02, 1.98].flatMap((y) => a(k.lathe([[0.089, -0.012], [0.094, -0.009], [0.094, 0.009], [0.089, 0.012]], { material: 'chrome', axis: 'y', segments: 30 }), [x, y, z])),
    ...[1.2, 1.85].flatMap((y) => k.rod([x + 0.03, y, z - 0.05], [-0.84, y, 0.88], 0.013, { material: 'chrome', radial: 10 })),
  ];
  // Perçages : pastilles sombres, sauf face à la couchette.
  /** @type {Parts} */
  const trous = [];
  for (let j = 0; j < 15; j += 1)
    for (let i = 0; i < 12; i += 1) {
      const t = ((i + (j % 2) / 2) * 2 * Math.PI) / 12;
      const n = /** @type {P3} */ ([Math.cos(t), 0, Math.sin(t)]);
      if (n[2] < -0.5) continue;
      trous.push(...k.orient([{ material: 'black', geometry: new CircleGeometry(0.0105, 6) }], { position: [x + 0.0884 * n[0], 1.1 + j * 0.057, z + 0.0884 * n[2]], normal: n }));
    }
  return { metal: k.symmetric(p), trous: k.symmetric(trous) };
}
