// @ts-check
// Les ailes rondes du buggy : une peau tendue le long d'un arc autour de la roue, épaule extérieure
// arrondie et bord roulé, voûte noire dessous. Rayons, largeurs et ouvertures d'arc du modèle d'origine
// (coques body_03 à body_06, des demi-cylindres).

import { BufferAttribute, BufferGeometry } from 'three';

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number]} P2 */
/** @typedef {[number, number, number]} P3 */
/**
 * Côté droit. x, y : centre de l'arc ; r : rayon au faîte ; zi, zo : bords intérieur et extérieur ;
 * mur : de combien le bord intérieur descend vers la roue ; a0, a1 : bouts de l'arc, en degrés.
 * @typedef {{ x: number, y: number, r: number, zi: number, zo: number, mur: number, a0: number, a1: number }} Aile
 */

const EPAISSEUR = 0.007;
const LEVRE = 0.05;
const rad = (/** @type {number} */ d) => (d * Math.PI) / 180;

/** Profil [z, r] de la peau, du bord intérieur au bord extérieur. @param {Kit} k @param {Aile} a @returns {P2[]} */
function profil(k, a) {
  const e = 0.055;
  const zi = a.zi + (a.mur ? 0.035 : 0);
  /** @type {P2[]} */
  const pts = a.mur ? [...k.segment([a.zi, a.r - a.mur], [a.zi, a.r - 0.035], 4), ...k.arc(zi, a.r - 0.035, 0.035, 180, 90, 6).slice(0, -1)] : [];
  // Dessus à peine bombé en travers.
  for (let i = 0; i <= 10; i += 1) {
    const t = i / 10;
    pts.push([zi + (a.zo - e - zi) * t, a.r + 0.008 * 4 * t * (1 - t)]);
  }
  pts.push(...k.arc(a.zo - e, a.r - e, e, 90, 0, 8).slice(1), [a.zo, a.r - LEVRE - 0.012]);
  return pts;
}

/** Point de l'arc. @param {Aile} a @param {number} deg @param {P2} p @returns {P3} */
const point = (a, deg, [z, r]) => [a.x + r * Math.cos(rad(deg)), a.y + r * Math.sin(rad(deg)), z];

/**
 * Nappe lisse tendue sur des rangées de points (autant dans chacune).
 * @param {Kit} k @param {P3[][]} rangs @param {string} material @param {boolean} [retourner] @returns {Parts}
 */
export function nappe(k, rangs, material, retourner = false) {
  const n = k.at(rangs, 0).length;
  const tris = [];
  for (let i = 0; i < rangs.length - 1; i += 1)
    for (let j = 0; j < n - 1; j += 1) {
      const [p, q, s, t] = [i * n + j, i * n + j + 1, (i + 1) * n + j, (i + 1) * n + j + 1];
      if (retourner) tris.push(p, t, q, p, s, t);
      else tris.push(p, q, t, p, t, s);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(Float32Array.from(rangs.flat(2)), 3));
  g.setIndex(tris);
  return [{ material, geometry: k.smooth(g, 50) }];
}

/**
 * Une aile côté droit : peau, voûte noire, bord roulé. Entre l'habitacle et la tôle de la cuve, son bord
 * intérieur s'arrête dans l'épaisseur du flanc (`c` : la cuve).
 * @param {Kit} k @param {Aile} a @param {{ cotes: (x: number) => { bord: number } }} c @returns {Parts}
 */
export function aile(k, a, c) {
  const enCabine = (/** @type {P3} */ [x, y]) => x > -0.87 && x < 0.83 && y < c.cotes(x).bord - 0.03;
  const pts = profil(k, a);
  // Voûte : le même profil, rentré d'une épaisseur vers la roue.
  const dessous = pts.map(([z, r], i) => {
    const [z0, r0] = k.at(pts, Math.max(0, i - 1));
    const [z1, r1] = k.at(pts, Math.min(pts.length - 1, i + 1));
    const l = Math.hypot(z1 - z0, r1 - r0);
    return /** @type {P2} */ ([z + ((r1 - r0) / l) * EPAISSEUR, r - ((z1 - z0) / l) * EPAISSEUR]);
  });
  const milieu = pts.map(([z, r], i) => /** @type {P2} */ ([(z + k.at(dessous, i)[0]) / 2, (r + k.at(dessous, i)[1]) / 2]));
  const bout = k.at(milieu, milieu.length - 1);
  const arc = Array.from({ length: 41 }, (_, i) => point(a, a.a0 + ((a.a1 - a.a0) * i) / 40, bout));
  const serrer = (/** @type {P3} */ p) => /** @type {P3} */ (enCabine(p) ? [p[0], p[1], Math.max(p[2], 0.53)] : p);
  const balayer = (/** @type {P2[]} */ ligne) => Array.from({ length: 43 }, (_, i) => ligne.map((p) => serrer(point(a, a.a0 + ((a.a1 - a.a0) * i) / 42, p))));
  const travers = (/** @type {number} */ deg) => milieu.filter((_, i) => i % 2 === 0 || i === milieu.length - 1).map((p) => point(a, deg, p)).filter((p) => !enCabine(p) || p[2] > 0.53);
  const bord = { material: 'paint_ailes', radius: 0.0085, radial: 6 };
  return [
    ...nappe(k, balayer(pts), 'paint_ailes', true),
    ...nappe(k, balayer(dessous.filter((_, i) => i % 2 === 0 || i === dessous.length - 1)), 'black'),
    ...k.tube(arc, { ...bord, segments: 60 }),
    ...k.tube(travers(a.a0), { ...bord, segments: 32 }),
    ...k.tube(travers(a.a1), { ...bord, segments: 32 }),
  ];
}

/**
 * Joint noir où l'aile entre dans la cuve.
 * @param {Kit} k @param {Aile} a @param {{ flanc: (x: number, y: number) => number }} c @returns {Parts}
 */
export function jonc(k, a, c) {
  /** @type {P3[]} */
  const ligne = [];
  for (let i = 0; i <= 80; i += 1) {
    const deg = a.a0 + ((a.a1 - a.a0) * i) / 80;
    const [x, y] = point(a, deg, [0, a.r + 0.002]);
    const z = c.flanc(x, y);
    if (z > a.zi + (a.mur ? 0.03 : 0.004)) ligne.push([x, y, z]);
  }
  /** @type {P3[][]} */
  const suites = [[]];
  for (const p of ligne) {
    const suite = k.at(suites, suites.length - 1);
    const avant = suite[suite.length - 1];
    if (avant && Math.hypot(p[0] - avant[0], p[1] - avant[1]) > 0.05) suites.push([p]);
    else suite.push(p);
  }
  return suites.filter((s) => s.length > 3).flatMap((s) => k.tube(s, { material: 'black', radius: 0.0065, segments: s.length, radial: 6 }));
}
