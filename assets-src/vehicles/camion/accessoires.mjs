// @ts-check
// Pièces montables propres au camion : chaque option est un nœud du modèle, que l'app montre ou cache (manifeste, pieces.*.nodes).

import { cintrer } from '../hot-rod/chassis.mjs';
import { grille, peau } from '../hot-rod/surfaces.mjs';
import { projecteur } from '../finitions.mjs';
import { formes } from './cotes.mjs';

/** @typedef {import('./cotes.mjs').Kit} Kit */
/** @typedef {import('./cotes.mjs').Parts} Parts */
/** @typedef {import('./cotes.mjs').P2} P2 */
/** @typedef {import('./cotes.mjs').P3} P3 */

/**
 * Pare-soleil : une tôle bombée au-dessus du pare-brise, bord d'attaque roulé.
 * @param {Kit} k @param {ReturnType<typeof import('./coque.mjs').coque>} cab @param {number} avance @param {number} chute @returns {Parts}
 */
export function pareSoleil(k, cab, avance, chute) {
  const { gabarit } = formes(k);
  const fin = cab.s.s1 + 0.05;
  /** @type {(s: number, t: number) => P3} */
  const f = (s, t) => {
    const b = cab.f(s, 2.158);
    const n = cab.plan(Math.min(s, cab.s.front - 0.001));
    const bord = Math.min(1, (fin - s) / 0.16);
    const l = avance * t * (0.35 + 0.65 * Math.sqrt(Math.max(0, bord)));
    return [b[0] + l * /** @type {number} */ (n[2]), b[1] + 0.012 - chute * t * t, b[2] + l * /** @type {number} */ (n[3]) * 0.4];
  };
  const dessous = (/** @type {number} */ s, /** @type {number} */ t) => { const q = f(s, t); return /** @type {P3} */ ([q[0], q[1] - 0.012, q[2]]); };
  const S = Array.from({ length: 31 }, (_, i) => (fin * i) / 30);
  /** @type {Parts} */
  const cote = [
    ...peau(f, grille([0, 0], [fin, 1], 30, 6), 'paint_toit'),
    ...peau(dessous, grille([0, 0], [fin, 1], 20, 4), 'black', { sens: -1 }),
    ...k.tube(S.map((s) => { const q = f(s, 1); return /** @type {P3} */ ([q[0], q[1] - 0.006, q[2]]); }), { material: 'paint_chromes', radius: 0.0085, segments: 34, radial: 6 }),
    ...[0.3, 0.72].flatMap((s) => { const [p, q] = [f(s, 0.05), f(s, 0.85)]; return k.rod([p[0], p[1] - 0.07, p[2]], [q[0], q[1] - 0.014, q[2]], 0.006, { material: 'chrome', radial: 8 }); }),
  ];
  for (const s of [0.28, 0.56, 0.8]) { const q = f(s, 0.62); cote.push(...gabarit([q[0], q[1] + 0.004, q[2]], [2 * chute, avance, 0], [1, 0, 0])); }
  const c = f(0, 0.62);
  return [...k.symmetric(cote), ...gabarit([c[0], c[1] + 0.004, 0], [2 * chute, avance, 0], [1, 0, 0])];
}

/** Rampe de cinq projecteurs ronds : optiques d'un côté (réglées avec les phares), monture de l'autre. @param {Kit} k */
export function rampe(k) {
  const { a } = formes(k);
  const [x, y] = [0.93, 2.375];
  const Z = [-0.72, -0.24, 0, 0.24, 0.72];
  const r = 0.072;
  const feux = Z.flatMap((z) => k.orient(projecteur(k, r), { position: [x + 0.035, y, z], normal: [1, 0, 0], up: [0, 1, 0] }));
  const monture = [
    ...k.rod([x - 0.05, y - 0.075, -0.8], [x - 0.05, y - 0.075, 0.8], 0.014, { material: 'chrome', radial: 14 }),
    ...Z.flatMap((z) => [
      ...a(k.lathe([[0, -0.075], [0.03, -0.072], [0.058, -0.045], [r + 0.004, 0], [r + 0.008, 0.034], [r + 0.006, 0.042], [r, 0.036]], { material: 'chrome', axis: 'x', segments: 28 }), [x, y, z]),
      ...k.rod([x - 0.05, y - 0.08, z], [x - 0.04, y - 0.05, z], 0.012, { material: 'chrome', radial: 10 }),
    ]),
    ...[-0.62, 0.62].flatMap((z) => k.rod([x - 0.05, 2.23, z], [x - 0.05, y - 0.07, z], 0.012, { material: 'chrome', radial: 10 })),
  ];
  return { lampes: feux.filter((p) => p.material === 'lamp'), monture: [...monture, ...feux.filter((p) => p.material !== 'lamp')] };
}

/** Arceau : un tube cintré qui coiffe la cabine, quatre barres de lumière étroites. @param {Kit} k */
export function arceau(k) {
  const { a, boite } = formes(k);
  const x = 0.86;
  /** @type {Parts} */
  const monture = [
    ...k.tube(cintrer([[x - 0.03, 2.14, -0.85], [x - 0.02, 2.37, -0.74], [x, 2.42, 0], [x - 0.02, 2.37, 0.74], [x - 0.03, 2.14, 0.85]], 0.16), { material: 'chrome', radius: 0.021, segments: 44, radial: 14 }),
    ...k.symmetric(k.rod([x, 2.405, 0.4], [x - 0.42, 2.24, 0.5], 0.013, { material: 'chrome', radial: 12 })),
  ];
  /** @type {Parts} */
  const lampes = [];
  for (const z of [-0.52, -0.175, 0.175, 0.52]) {
    const y = 2.345 - Math.abs(z) * 0.02;
    monture.push(...boite('black', [0.05, 0.062, 0.3], [x + 0.035, y, z], 0.014, 0.008));
    for (let i = 0; i < 4; i += 1) {
      const q = k.orient(k.lamp(k.roundedRect(0.058, 0.04, 0.008, 3), { material: 'lamp', depth: 0.004, bulge: 0.004, rings: 2 }), { position: [x + 0.061, y, z - 0.105 + i * 0.07], normal: [1, 0, 0], up: [0, 1, 0] });
      lampes.push(...q.filter((p) => p.material === 'lamp'));
      monture.push(...q.filter((p) => p.material !== 'lamp'));
    }
  }
  return { lampes, monture: a(monture, [0, 0, 0]) };
}

/** Pare-buffle en gros tubes, sous la charnière du nez : il reste en place quand le nez bascule. @param {Kit} k @returns {Parts} */
export function pareBuffle(k) {
  const x = 2.945;
  return [
    ...k.tube(cintrer([[2.86, 0.33, -0.66], [x, 0.36, -0.66], [x, 0.82, -0.6], [x, 0.84, 0], [x, 0.82, 0.6], [x, 0.36, 0.66], [2.86, 0.33, 0.66]], 0.13), { material: 'chrome', radius: 0.027, segments: 70, radial: 16 }),
    ...k.tube([[x, 0.6, -0.63], [x + 0.004, 0.6, 0], [x, 0.6, 0.63]], { material: 'chrome', radius: 0.021, segments: 16, radial: 16 }),
    ...k.symmetric([...k.rod([x, 0.35, 0.24], [x, 0.84, 0.24], 0.018, { material: 'chrome', radial: 14 }), ...k.rod([2.88, 0.6, 0.24], [x, 0.6, 0.24], 0.018, { material: 'chrome', radial: 12 })]),
  ];
}

/** Lame pleine boulonnée, percée de trois fentes. @param {Kit} k @returns {Parts} */
export function parePierres(k) {
  const { a, rivet } = formes(k);
  const fente = (/** @type {number} */ y) => k.roundedRect(0.92, 0.05, 0.024, 8).reverse().map(([z, v]) => /** @type {P2} */ ([z, v + y]));
  return [
    ...a(k.roundedExtrude([[-0.78, 0.3], [-0.62, 0.2], [0.62, 0.2], [0.78, 0.3], [0.78, 0.7], [0.66, 0.86], [-0.66, 0.86], [-0.78, 0.7]], { material: 'paint_chassis', depth: 0.022, bevel: 0.007, bevelSegments: 2, axis: 'x', holes: [fente(0.36), fente(0.5), fente(0.64)] }), [2.935, 0, 0]),
    ...k.symmetric([...[0.32, 0.76].flatMap((y) => rivet([2.946, y, 0.6], [1, 0, 0], 'chrome', 0.016)), ...k.rod([2.8, 0.5, 0.55], [2.93, 0.5, 0.55], 0.03, { material: 'black', radial: 12 })]),
  ];
}
