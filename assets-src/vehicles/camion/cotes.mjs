// @ts-check
// Cotes du camion, en mètres, dans le repère du modèle (+X avant, +Y haut, +Z droite, sol à 0), et petites formes communes.
// Tout tient sous les solives du garage (2,76 m) : échappements à 2,58 m.

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number]} P2 */
/** @typedef {[number, number, number]} P3 */

export const ROUES = /** @type {const} */ ({ r: 0.4194, avant: { x: 2.05, z: 0.95 }, essieux: [-1.5, -2.47], z: 1.01 });
/** Limite du second ton, de la calandre à l'arrière de la couchette. */
export const BANDE = 1.27;
export const CABINE = /** @type {const} */ ({ x0: -0.01, x1: 1.12, z: 0.92, bas: 0.9, epaule: 2.14, r: 0.11, pointe: 0.09 });
export const COUCHETTE = /** @type {const} */ ({ x0: -0.86, x1: -0.03, z: 0.92, bas: 0.9, epaule: 2.35, r: 0.12, pointe: 0.02 });
/** Charnière du nez, en bas de la calandre. */
export const CHARNIERE = /** @type {P3} */ ([2.7, 0.78, 0]);
export const PLANCHER = 0.93;
/** Cheminées : axe, rayon du tube, bouche. */
export const CHEMINEE = /** @type {const} */ ({ x: -0.95, z: 1.0, r: 0.055, haut: 2.56 });

/** @param {Kit} k */
export function formes(k) {
  const a = (/** @type {Parts} */ p, /** @type {P3} */ position) => k.place(p, { position });
  /** Boîte arrondie, taille [x, y, z]. @param {string} material @param {P3} taille @param {P3} position @param {number} [r] @param {number} [bevel] */
  const boite = (material, [l, h, p], position, r = 0.01, bevel = 0.004) => a(k.roundedExtrude(k.roundedRect(l, h, Math.max(r, 0.001), r < 0.02 ? 2 : 5), { material, depth: p, bevel, bevelSegments: bevel > 0.008 ? 3 : 1 }), position);
  /** Rivet : une calotte tournée vers `normal`. @param {P3} position @param {P3} normal @param {string} [material] @param {number} [r] */
  const rivet = (position, normal, material = 'chrome', r = 0.006) => k.orient(k.lathe([[r, 0], [0, r * 0.6]], { material, segments: 6 }), { position, normal });
  /** Feu de gabarit : cabochon orangé dans sa coupelle. @param {P3} position @param {P3} normal @param {P3} [up] */
  const gabarit = (position, normal, up = [0, 1, 0]) =>
    k.orient([...k.roundedExtrude(k.roundedRect(0.062, 0.03, 0.014, 2), { material: 'chrome', depth: 0.008, bevel: 0.003, bevelSegments: 1 }), ...a(k.lamp(k.roundedRect(0.046, 0.018, 0.0085, 2), { material: 'signal', depth: 0.011, rings: 2, glass: false }), [0, 0, 0.003])], { position, normal, up });
  return { a, boite, rivet, gabarit };
}

/**
 * Le même outillage, plus économe : le camion a trois fois plus de petites pièces qu'une voiture et six roues, chacune se dessine
 * donc avec `f` fois moins de côtés. Les grandes surfaces (tôles, ailes, réservoirs) fixent leur maillage elles-mêmes.
 * @param {Kit} k @param {number} f @returns {Kit}
 */
export function econome(k, f) {
  const n = (/** @type {number | undefined} */ v, /** @type {number} */ defaut, /** @type {number} */ min) => Math.max(min, Math.round((v ?? defaut) * f));
  return {
    ...k,
    lathe: (profile, o) => k.lathe(profile, { ...o, segments: (o.segments ?? 48) > 45 ? o.segments : n(o.segments, 48, 6) }),
    tube: (points, o) => k.tube(points, { ...o, segments: n(o.segments, points.length * 8, Math.min(points.length, 12)), radial: n(o.radial, 12, 5) }),
    rod: (from, to, r, o) => k.rod(from, to, r, { ...o, radial: n(o.radial, 10, 5) }),
    roundedRect: (w, h, r, c) => k.roundedRect(w, h, r, r < 0.0125 ? 1 : n(c, 6, 2)),
    lamp: (contour, o) => k.lamp(contour, { ...o, rings: n(o.rings, 6, 2) }),
    ellipsoid: (c, r, o) => k.ellipsoid(c, r, { ...o, segments: n(o.segments, 24, 8) }),
  };
}
