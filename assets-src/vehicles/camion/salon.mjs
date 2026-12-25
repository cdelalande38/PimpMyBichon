// @ts-check
// La cabine de concours vue du siège : console de pavillon (poste CB, bascules, haut-parleurs, pare-soleil repliés), casquette
// boudinée et rangée de cadrans, tapis à losanges, rideaux du passage, étagère de la couchette et liserés ambrés.
// Tout se loge au-dessus et au-dessous de la ligne de regard des bords du pare-brise : l'ouverture ne rétrécit pas.

import { BufferAttribute, BufferGeometry } from 'three';
import { grille, normale, peau } from '../hot-rod/surfaces.mjs';
import { formes, PLANCHER } from './cotes.mjs';

/** @typedef {import('./cotes.mjs').Kit} Kit */
/** @typedef {import('./cotes.mjs').Parts} Parts */
/** @typedef {import('./cotes.mjs').P2} P2 */
/** @typedef {import('./cotes.mjs').P3} P3 */
/** @typedef {import('../hot-rod/surfaces.mjs').Surface} Surface */

const S = 'paint_sellerie';
/** Façade de la console : du bas (au ras du regard vers le haut de la glace) au plafond. */
const CONSOLE = /** @type {const} */ ({ bas: [0.815, 2.09], haut: [0.79, 2.192], z: 0.772 });
/** Rangée de cadrans : du bas de la casquette à son boudin. */
const RANG = /** @type {const} */ ({ bas: [0.87, 1.545], haut: [0.9, 1.628] });

/**
 * Capiton à losanges sur une surface : quatre triangles par losange, bombé par ses normales ; les pointes qui dépassent sont rabattues au bord.
 * @param {Surface} f @param {P2} u @param {P2} v @param {number} nu @param {number} nv @param {number} h bombé (m)
 * @param {{ sens?: number, material?: string }} [o] @returns {Parts}
 */
export function losanges(f, [u0, u1], [v0, v1], nu, nv, h, { sens = 1, material = S } = {}) {
  /** @type {number[]} */
  const pos = [];
  /** @type {number[]} */
  const nor = [];
  for (let i = 0; i <= nu; i += 1) for (let j = 0; j <= nv; j += 1) {
    if ((i + j) % 2 === 0) continue;
    const uv = (/** @type {number} */ a, /** @type {number} */ b) => /** @type {P2} */ ([u0 + ((u1 - u0) * Math.min(nu, Math.max(0, a))) / nu, v0 + ((v1 - v0) * Math.min(nv, Math.max(0, b))) / nv]);
    const n = normale(f, ...uv(i, j), sens);
    const c = f(...uv(i, j));
    // Au bord, le coussin s'aplatit : pas de feston.
    const e = i % nu && j % nv ? h : h * 0.1;
    const haut = /** @type {P3} */ (c.map((x, k) => x + e * /** @type {number} */ (n[k])));
    const coins = [uv(i + 1, j), uv(i, j + 1), uv(i - 1, j), uv(i, j - 1)].map((q) => f(...q));
    // Normale d'une pointe : penchée vers le dehors du coussin.
    const nc = coins.map((p) => { const d = p.map((x, k) => x - /** @type {number} */ (c[k])); const l = Math.hypot(...d) || 1; const q = n.map((x, k) => x + (0.95 * /** @type {number} */ (d[k])) / l); const m = Math.hypot(...q); return q.map((x) => x / m); });
    for (let k = 0; k < 4; k += 1) {
      const [a, b] = [/** @type {P3} */ (coins[k]), /** @type {P3} */ (coins[(k + 1) % 4])];
      const [d, g] = [a.map((x, t) => x - /** @type {number} */ (haut[t])), b.map((x, t) => x - /** @type {number} */ (haut[t]))];
      const [e0, e1, e2, g0, g1, g2] = /** @type {[number, number, number, number, number, number]} */ ([...d, ...g]);
      const t = [e1 * g2 - e2 * g1, e2 * g0 - e0 * g2, e0 * g1 - e1 * g0];
      if (Math.hypot(...t) < 1e-9) continue;
      const devant = t.reduce((s, x, q) => s + x * /** @type {number} */ (n[q]), 0) > 0;
      const [na, nb] = [/** @type {number[]} */ (nc[k]), /** @type {number[]} */ (nc[(k + 1) % 4])];
      pos.push(...haut, ...(devant ? [...a, ...b] : [...b, ...a]));
      nor.push(...n, ...(devant ? [...na, ...nb] : [...nb, ...na]));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(pos.filter((_, i) => i % 3 === 0).map((_, i) => i));
  return [{ material, geometry: g }];
}

/** Petite plaque de deux triangles, face à +Z local. @param {number} l @param {number} h @param {P3} p @param {string} material @returns {Parts} */
const plaque = (l, h, [x, y, z], material) => peau((u, v) => [u, v, z], grille([x - l / 2, y - h / 2], [x + l / 2, y + h / 2], 1, 1), material);

/** Chiffre à sept segments, haut de 2 a. @param {number} n @param {number} x @param {number} a @param {number} z @returns {Parts} */
function chiffre(n, x, a, z) {
  const allumes = /** @type {string} */ (['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'][n]);
  const e = a * 0.24;
  const barre = /** @type {Record<string, [number, number, number, number]>} */ ({ a: [a, e, 0, a], g: [a, e, 0, 0], d: [a, e, 0, -a], b: [e, a, a / 2, a / 2], c: [e, a, a / 2, -a / 2], f: [e, a, -a / 2, a / 2], e: [e, a, -a / 2, -a / 2] });
  return [...allumes].flatMap((s) => { const [l, h, dx, dy] = /** @type {[number, number, number, number]} */ (barre[s]); return plaque(l * 0.86, h * 0.86, [x + dx, dy, z], 'signal'); });
}

/** Cadre chromé fin autour d'une platine : jamais de grand aplat chromé face au conducteur, chaque lampadaire y ferait un éclair. @param {Kit} k @param {number} l @param {number} h @param {number} z @returns {Parts} */
export const cadre = (k, l, h, z) => [-1, 1].flatMap((s) => [
  ...k.rod([-l / 2, (s * h) / 2, z], [l / 2, (s * h) / 2, z], 0.003, { material: 'chrome', radial: 6 }),
  ...k.rod([(s * l) / 2, -h / 2, z], [(s * l) / 2, h / 2, z], 0.003, { material: 'chrome', radial: 6 }),
]);

/** @param {Kit} k @returns {Parts} */
export function salon(k) {
  return [...pavillon(k), ...casquette(k), ...sol(k), ...passage(k)];
}

/** Console de pavillon. @param {Kit} k @returns {Parts} */
function pavillon(k) {
  const { a } = formes(k);
  const { bas, haut, z: Z } = CONSOLE;
  const n = /** @type {P3} */ ([-(haut[1] - bas[1]), haut[0] - bas[0], 0]);
  /** Sur la façade : `v` de 0 (bas) à 1 (plafond), `z` en travers. @param {Parts} q @param {number} v @param {number} z */
  const sur = (q, v, z) => k.orient(q, { position: [bas[0] + (haut[0] - bas[0]) * v, bas[1] + (haut[1] - bas[1]) * v, z], normal: n, up: [0, 1, 0] });
  /** @type {Surface} */
  const face = (z, v) => [bas[0] + (haut[0] - bas[0]) * v, bas[1] + (haut[1] - bas[1]) * v, z];
  /** @type {Parts} */
  const p = [
    ...k.roundedExtrude([[0.822, 2.088], [0.797, 2.192], [0.81, 2.214], [0.86, 2.214], [0.9, 2.19], [0.9, 2.111]], { material: 'black', depth: 2 * Z, bevel: 0.004, bevelSegments: 1 }),
    ...peau(face, grille([-Z, 0.06], [Z, 0.97], 1, 1), S, { sens: -1 }),
    ...k.rod([0.812, 2.089, -Z], [0.812, 2.089, Z], 0.0055, { material: 'chrome', radial: 10 }),
  ];
  for (const s of [-1, 1]) {
    // Pare-soleil replié contre la façade, tenu par sa tringle.
    p.push(
      ...sur([
        ...k.roundedExtrude(k.roundedRect(0.348, 0.082, 0.008, 5), { material: S, depth: 0.018, bevel: 0.003, bevelSegments: 1 }),
        ...cadre(k, 0.342, 0.076, 0.0115),
        ...losanges((x, y) => [x, y, 0.0122], [-0.168, 0.168], [-0.035, 0.035], 16, 4, 0.006),
        ...Array.from({ length: 45 }, (_, q) => [1 + (q % 15), 1 + Math.floor(q / 15)]).filter(([i = 0, j = 0]) => (i + j) % 2 === 0).flatMap(([i = 0, j = 0]) => a(k.lathe([[0.0024, 0], [0, 0.0024]], { material: 'chrome', segments: 6 }), [-0.168 + i * 0.021, -0.035 + j * 0.0175, 0.0118])),
      ], 0.45, s * 0.47),
      ...sur(k.rod([-0.186, 0, 0], [0.186, 0, 0], 0.0045, { material: 'chrome', radial: 8 }), 0.9, s * 0.47),
      ...[-0.17, 0.17].flatMap((d) => sur(a(k.roundedExtrude(k.roundedRect(0.016, 0.03, 0.004, 2), { material: 'chrome', depth: 0.022, bevel: 0.002 }), [d, 0, 0]), 0.86, s * 0.47)),
      // Haut-parleur rond : saladier noir, cerclage et grille en anneaux.
      ...sur([
        ...k.lathe([[0.045, 0], [0.045, 0.012], [0.037, 0.014], [0.035, 0.008]], { material: 'chrome', segments: 30 }),
        ...k.lathe([[0.036, 0.007], [0, 0.002]], { material: 'black', segments: 26 }),
        ...[0.026, 0.016].flatMap((r) => k.lathe([[r + 0.002, 0.009], [r, 0.012], [r - 0.002, 0.009]], { material: 'chrome', segments: 24 })),
        ...k.lathe([[0.007, 0.006], [0.005, 0.013], [0, 0.015]], { material: 'chrome', segments: 14 }),
      ], 0.47, s * 0.712),
      // Bascules : platine noire cerclée, cabochons rouges et ambrés au-dessus des leviers.
      ...sur([...k.roundedExtrude(k.roundedRect(0.168, 0.078, 0.004, 2), { material: 'black', depth: 0.018, bevel: 0.002 }), ...cadre(k, 0.166, 0.076, 0.0095)], 0.47, s * 0.2),
    );
    for (let i = 0; i < 5; i += 1) {
      const x = -0.062 + i * 0.031;
      p.push(...sur([
        ...a(k.lathe([[0.0078, 0], [0.0068, 0.005], [0, 0.0075]], { material: i % 2 ? 'tail' : 'signal', segments: 13 }), [x, 0.018, 0.0095]),
        ...a(k.lathe([[0.0082, 0], [0.0075, 0.004], [0.003, 0.005]], { material: 'chrome', segments: 10 }), [x, -0.014, 0.0095]),
        ...k.rod([x, -0.014, 0.012], [x, -0.026, 0.034], 0.0026, { material: 'chrome', radial: 8, top: 0.0042 }),
      ], 0.47, s * 0.2));
    }
  }
  // Poste CB : boîtier noir cerclé de chrome, deux boutons, canal allumé, fentes ; aucun texte.
  p.push(...sur([
    ...k.roundedExtrude(k.roundedRect(0.19, 0.07, 0.01, 2), { material: 'black', depth: 0.061, bevel: 0.002, bevelSegments: 1 }),
    ...cadre(k, 0.186, 0.066, 0.031),
    ...[-0.068, 0.068].flatMap((x) => a([...k.lathe([[0.0135, 0], [0.012, 0.014], [0.0105, 0.016], [0, 0.016]], { material: 'chrome', segments: 20 }), ...plaque(0.0025, 0.009, [0, 0.005, 0.0166], 'black')], [x, -0.004, 0.031])),
    ...k.place(cadre(k, 0.048, 0.032, 0.031), { position: [-0.022, 0.006, 0] }),
    ...chiffre(1, -0.038, 0.0095, 0.0326).concat(chiffre(9, -0.014, 0.0095, 0.0326)).map((q) => ({ ...q, geometry: q.geometry.clone().translate(0, 0.006, 0) })),
    ...[0, 1, 2, 3].flatMap((i) => plaque(0.03, 0.0035, [0.028, 0.018 - i * 0.008, 0.0318], 'chrome')),
    ...[0, 1, 2, 3, 4].flatMap((i) => plaque(0.006, 0.004, [-0.042 + i * 0.01, -0.019, 0.0318], i < 3 ? 'signal' : 'tail')),
  ], 0.47, 0));
  // Micro à son crochet, côté passager, et cordon torsadé en guirlande sur la façade.
  p.push(...sur([...k.roundedExtrude(k.roundedRect(0.036, 0.056, 0.012, 3), { material: 'black', depth: 0.024, bevel: 0.005, bevelSegments: 2 }), ...[0, 1, 2].flatMap((i) => plaque(0.02, 0.003, [0, 0.012 - i * 0.007, 0.0122], 'chrome')), ...a(k.roundedExtrude(k.roundedRect(0.02, 0.01, 0.003, 1), { material: 'chrome', depth: 0.03, bevel: 0.001 }), [0, 0.028, -0.004])], 0.5, 0.322));
  const spires = 17;
  const tours = Array.from({ length: spires * 6 + 1 }, (_, i) => { const t = i / (spires * 6); const w = (i * Math.PI) / 3; return /** @type {P3} */ ([-0.112 + 0.214 * t, -0.002 - 0.03 * Math.sin(Math.PI * t) + 0.0055 * Math.cos(w), 0.032 + 0.0055 * Math.sin(w)]); });
  p.push(...sur(peauTube(tours, 0.0019, 3, 'black'), 0.24, 0.212));
  // Liseré au ras du plafond : le long de la console, puis des deux flancs jusqu'au passage.
  p.push(...k.rod([0.783, 2.2, -0.775], [0.783, 2.2, 0.775], 0.0026, { material: 'signal', radial: 8 }), ...k.symmetric(k.rod([0.783, 2.2, 0.775], [0.02, 2.2, 0.775], 0.0026, { material: 'signal', radial: 8 })));
  return p;
}

/** Tube fin aux points exacts (k.tube économise trop de pas pour des spires). @param {P3[]} pts @param {number} r @param {number} n @param {string} material @returns {Parts} */
function peauTube(pts, r, n, material) {
  const f = (/** @type {number} */ u, /** @type {number} */ v) => {
    const i = Math.min(pts.length - 2, Math.max(0, Math.floor(v)));
    const [p, q] = [/** @type {P3} */ (pts[i]), /** @type {P3} */ (pts[i + 1])];
    const t = v - i;
    const c = p.map((x, k) => x + (/** @type {number} */ (q[k]) - x) * t);
    return /** @type {P3} */ ([/** @type {number} */ (c[0]), /** @type {number} */ (c[1]) + r * Math.cos(u), /** @type {number} */ (c[2]) + r * Math.sin(u)]);
  };
  return peau(f, pts.map((_, j) => Array.from({ length: n }, (_, i) => /** @type {P2} */ ([(2 * Math.PI * i) / n, j]))), material, { ferme: true, sens: -1 });
}

/** Casquette boudinée, rangée de cadrans cerclés, façade peinte comme la cabine, liseré dessous. @param {Kit} k @returns {Parts} */
function casquette(k) {
  const { a, boite } = formes(k);
  const { bas, haut } = RANG;
  const n = /** @type {P3} */ ([-(haut[1] - bas[1]), haut[0] - bas[0], 0]);
  /** @type {Parts} */
  const p = [
    ...k.roundedExtrude([[0.93, 1.3], [1.075, 1.28], [1.075, 1.56], [0.94, 1.608], [0.904, 1.612], [0.873, 1.545], [0.886, 1.42], [0.88, 1.312]], { material: 'black', depth: 1.7, bevel: 0.004, bevelSegments: 1 }),
    // Tablette en V jusqu'à la glace, derrière le boudin.
    ...a(k.roundedExtrude([[1.0, -0.84], [1.07, -0.84], [1.16, 0], [1.07, 0.84], [1.0, 0.84]], { material: 'black', depth: 0.02, bevel: 0.002, axis: 'y' }), [0, 1.568, 0]),
    ...k.roundedExtrude([[0.867, 1.538], [0.884, 1.54], [0.898, 1.42], [0.892, 1.32], [0.874, 1.318], [0.872, 1.42]], { material: 'paint_cabine', depth: 1.68, bevel: 0.003, bevelSegments: 1 }),
    ...k.rod([0.866, 1.543, -0.845], [0.866, 1.543, 0.845], 0.0065, { material: 'chrome', radial: 10 }),
    ...k.rod([0.874, 1.313, -0.845], [0.874, 1.313, 0.845], 0.0065, { material: 'chrome', radial: 10 }),
    ...k.rod([0.879, 1.301, -0.82], [0.879, 1.301, 0.82], 0.004, { material: 'signal', radial: 8 }),
    // Boîte à gants et sa barre de maintien.
    ...boite(S, [0.02, 0.12, 0.5], [0.87, 1.4, 0.53], 0.03, 0.008),
    ...k.tube([[0.866, 1.49, 0.3], [0.825, 1.495, 0.33], [0.82, 1.495, 0.53], [0.825, 1.495, 0.73], [0.866, 1.49, 0.76]], { material: 'chrome', radius: 0.011, segments: 26, radial: 10 }),
  ];
  // Boudins : chacun part de la glace, passe la crête et roule sur la rangée de cadrans.
  const ligne = /** @type {P2[]} */ ([[1.075, 1.574], [0.94, 1.63], [0.91, 1.639], [0.895, 1.636], [0.889, 1.626], [0.895, 1.616]]);
  const pas = 1.68 / 32;
  /** @type {Surface} */
  const crete = (z, v) => {
    const i = Math.min(ligne.length - 2, Math.max(0, Math.floor(v)));
    const [q, r] = [/** @type {P2} */ (ligne[i]), /** @type {P2} */ (ligne[i + 1])];
    const t = v - i;
    const [x, y] = [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t];
    const h = 0.0085 * Math.sqrt(Math.abs(Math.sin((Math.PI * (z + 0.84)) / pas)));
    const [dx, dy] = [r[0] - q[0], r[1] - q[1]];
    const l = Math.hypot(dx, dy);
    return [x + (dy * h) / l, y - (dx * h) / l, z];
  };
  // Colonnes serrées près des coutures : le boudin reste rond avec quatre facettes.
  const colonnes = Array.from({ length: 32 }, (_, i) => [0, 0.14, 0.5, 0.86].map((t) => -0.84 + pas * (i + t))).flat().concat(0.84);
  p.push(...boudin(crete, colonnes, ligne.length));
  // Cadrans : cerclage chromé, fond noir, arc et aiguille ambrés.
  const cadran = (/** @type {number} */ angle) => [
    ...k.lathe([[0.034, -0.002], [0.034, 0.008], [0.028, 0.011], [0.0265, 0.004]], { material: 'chrome', segments: 24 }),
    ...k.lathe([[0.027, 0.0045], [0, 0.0045]], { material: 'black', segments: 18 }),
    ...k.lathe([[0.0235, 0.0052], [0.0212, 0.0052]], { material: 'signal', segments: 14, phiStart: -0.75 * Math.PI, phiLength: 1.5 * Math.PI }),
    ...k.place(plaque(0.0022, 0.021, [0, 0.0085, 0.0058], 'signal'), { rotation: [0, 0, angle] }),
    ...k.lathe([[0.0045, 0.005], [0, 0.0075]], { material: 'chrome', segments: 8 }),
  ];
  const milieu = /** @type {P2} */ ([(bas[0] + haut[0]) / 2 - 0.002, (bas[1] + haut[1]) / 2 - 0.004]);
  Array.from({ length: 20 }, (_, i) => -0.76 + i * 0.08).forEach((z, i) => p.push(...k.orient(cadran([0.9, 0.3, -0.5, 1.4, -0.9][i % 5] ?? 0), { position: [milieu[0], milieu[1], z], normal: n, up: [0, 1, 0] })));
  return p;
}

/** Nappe de boudins aux colonnes données. @param {Surface} f @param {number[]} us @param {number} n @returns {Parts} */
const boudin = (f, us, n) => peau(f, Array.from({ length: n }, (_, j) => us.map((u) => /** @type {P2} */ ([u, j]))), S, { sens: -1 });

/** Tapis à losanges bordé de chrome, d'une porte à l'autre, et seuils. @param {Kit} k @returns {Parts} */
function sol(k) {
  const { boite } = formes(k);
  const y = PLANCHER + 0.004;
  const [x0, x1, z1] = [-0.115, 1.02, 0.79];
  return [
    ...losanges((x, z) => [x, y, z], [x0, x1], [-z1, z1], 16, 22, 0.013, { sens: -1 }),
    ...k.symmetric([
      ...k.rod([x0, y, z1], [x1, y, z1], 0.006, { material: 'chrome', radial: 8 }),
      ...boite('chrome', [0.8, 0.02, 0.055], [0.58, PLANCHER + 0.01, 0.832], 0.003, 0.003),
      ...[-0.014, 0, 0.014].flatMap((d) => k.rod([0.2, PLANCHER + 0.022, 0.832 + d], [0.96, PLANCHER + 0.022, 0.832 + d], 0.0035, { material: 'black', radial: 6 })),
    ]),
    ...k.rod([x1, y, -z1], [x1, y, z1], 0.006, { material: 'chrome', radial: 8 }),
  ];
}

/** Passage vers la couchette : cantonnière et rideaux plissés retenus par une embrasse ; au fond, étagère et liserés. @param {Kit} k @returns {Parts} */
function passage(k) {
  const { a, boite } = formes(k);
  const X = -0.048;
  const mur = (/** @type {number} */ y) => 0.872 - 0.13 * Math.max(0, Math.min(y, 2.14) - 1.5);
  const EMBRASSE = 1.56;
  // Rideau étroit, cantonnière en retrait dans la couchette : la tête du conducteur passe devant, sur tous les sièges.
  const large = (/** @type {number} */ y) => (y > EMBRASSE ? 0.075 + 0.08 * ((y - EMBRASSE) / 0.6) ** 1.5 : 0.075 + 0.075 * Math.min(1, (EMBRASSE - y) / 0.45) ** 0.7);
  const plis = 6;
  /** @type {Surface} */
  const rideau = (u, y) => [X + 0.017 * Math.cos(2 * Math.PI * plis * u), y, mur(y) - large(y) * (1 - u)];
  /** @type {Surface} */
  const frange = (z, y) => [X - 0.1 + 0.009 * Math.cos((2 * Math.PI * z) / 0.0738), y + (y < 2.14 ? 0.03 * Math.cos((2 * Math.PI * z) / 0.38) : 0), z];
  const ys = [0.96, 1.15, 1.35, 1.48, EMBRASSE, 1.64, 1.76, 1.9, 2.04, 2.19];
  /** @type {Parts} */
  const p = [
    ...k.symmetric([
      ...peau(rideau, ys.map((y) => Array.from({ length: plis * 3 + 1 }, (_, i) => /** @type {P2} */ ([i / (plis * 3), y]))), S, { sens: -1 }),
      ...k.tube([[X + 0.03, EMBRASSE, 0.775], [X + 0.036, EMBRASSE - 0.006, 0.82], [X + 0.02, EMBRASSE + 0.02, 0.862]], { material: 'chrome', radius: 0.009, segments: 12, radial: 8 }),
    ]),
    ...peau(frange, grille([-0.775, 2.115], [0.775, 2.205], 84, 1), S, { sens: -1 }),
    ...k.rod([X - 0.098, 2.2, -0.775], [X - 0.098, 2.2, 0.775], 0.008, { material: 'chrome', radial: 10 }),
    // Angles du passage, de l'étoffe des rideaux, au contour de la doublure : sans eux, le regard tourné vers la couchette voit la tôle du toit par l'arrondi.
    ...k.symmetric(a(k.roundedExtrude([[0.6, 2.225], [0.605, 2.17], [0.64, 2.135], [0.7, 2.122], [0.808, 2.12], [0.805, 2.134], [0.797, 2.16], [0.784, 2.181], [0.765, 2.199], [0.744, 2.212], [0.718, 2.22], [0.69, 2.223]], { material: S, depth: 0.003, bevel: 0.0004, bevelSegments: 1, axis: 'x' }), [X + 0.027, 0, 0])),
    // Étagère au fond, sa galerie, ses plaids roulés et son liseré.
    ...boite('black', [0.17, 0.018, 1.5], [-0.71, 2.135, 0], 0.004, 0.003),
    ...k.rod([-0.63, 2.175, -0.74], [-0.63, 2.175, 0.74], 0.005, { material: 'chrome', radial: 8 }),
    ...[-0.74, -0.37, 0, 0.37, 0.74].flatMap((z) => k.rod([-0.63, 2.14, z], [-0.63, 2.175, z], 0.004, { material: 'chrome', radial: 6 })),
    ...[-0.5, 0.5].flatMap((z) => a(k.lathe([[0, -0.2], [0.035, -0.2], [0.045, -0.19], [0.045, 0.19], [0.035, 0.2], [0, 0.2]], { material: S, segments: 16 }), [-0.71, 2.19, z])),
    ...k.rod([-0.632, 2.122, -0.74], [-0.632, 2.122, 0.74], 0.004, { material: 'signal', radial: 8 }),
    // Matelas capitonné, et deux coussins contre le dossier.
    ...losanges((x, z) => [x, 1.366, z], [-0.77, -0.17], [-0.8, 0.8], 6, 16, 0.014, { sens: -1 }),
    // Liseré au pied du matelas.
    ...k.rod([-0.115, 1.215, -0.84], [-0.115, 1.215, 0.84], 0.004, { material: 'signal', radial: 8 }),
  ];
  return p;
}
