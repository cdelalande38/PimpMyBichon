// @ts-check
// La cuve du buggy : cotes relevées section par section sur le modèle d'origine (origine.glb, coque
// body_01), retendues en un loft lisse. Une section est un trapèze aux angles arrondis, au dessus
// bombé ; les deux bouts s'arrondissent. Les mêmes courbes placent ce qui touche la cuve (jonc du
// cockpit, ailes, arceau).

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number]} P2 */

export const BAS = 0.3;
export const NEZ = 1.514;
export const DOS = -1.222;
/** Ouverture du cockpit, vue de dessus : rectangle arrondi. */
export const COCKPIT = /** @type {const} */ ({ x0: -0.838, x1: 0.498, z: 0.517, r: 0.12 });
/** Capot : abscisses et part de la largeur du dessus ; joint de 6 mm. */
const CAPOT = /** @type {const} */ ({ x0: 0.7, x1: 1.4, part: 0.8, joint: 0.006 });
const RETRAIT = 0.048; // le flanc rentre d'autant jusqu'à l'épaule
const EPAULE = 0.055; // rayon de l'épaule
const BOMBE = 0.038;
/** Matière des faces ôtées (ouverture du cockpit) ; jamais écrite dans le GLB. */
const VIDE = 'paint_vide';

/** @param {Kit} k */
export function cuve(k) {
  const largeur = k.smoothCurve([[-1.25, 0.494], [-1.05, 0.533], [-0.9, 0.562], [-0.8, 0.58], [-0.65, 0.597], [-0.5, 0.6], [0.75, 0.6], [0.9, 0.592], [1, 0.575], [1.1, 0.549], [1.2, 0.521], [1.3, 0.495], [1.4, 0.474], [NEZ, 0.45]]);
  const dessus = k.smoothCurve([[-1.25, 0.728], [-0.9, 0.726], [-0.8, 0.723], [-0.6, 0.717], [-0.3, 0.707], [0, 0.699], [0.2, 0.7], [0.4, 0.717], [0.55, 0.735], [0.7, 0.752], [0.82, 0.758], [0.9, 0.756], [1, 0.744], [1.1, 0.72], [1.2, 0.692], [1.3, 0.665], [1.4, 0.644], [NEZ, 0.622]]);

  /** @param {number} x */
  const cotes = (x) => {
    const w = largeur(x) - k.endInset(x, NEZ, 0.11) - k.endInset(x, DOS, 0.09);
    const bas = BAS + k.endInset(x, NEZ, 0.15) + k.endInset(x, DOS, 0.11);
    const haut = dessus(x) - k.endInset(x, NEZ, 0.115) - k.endInset(x, DOS, 0.1);
    const bombe = BOMBE;
    const bord = haut - bombe;
    const rh = Math.min(EPAULE, (bord - bas) * 0.3);
    const rb = Math.min(0.06, (bord - bas) * 0.3);
    return { w, bas, haut, bord, bombe, rh, rb, ze: w - RETRAIT - rh };
  };
  /** Moitié droite de la section, du milieu du dessous au milieu du dessus. @param {number} x @returns {P2[]} */
  const moitie = (x) => {
    const c = cotes(x);
    const pts = [...k.segment([0, c.bas], [0.94 * (c.w - c.rb), c.bas], 3), ...k.segment([0.94 * (c.w - c.rb), c.bas], [c.w - c.rb, c.bas], 1).slice(1), ...k.arc(c.w - c.rb, c.bas + c.rb, c.rb, -90, 0, 6)];
    pts.push(...k.segment([c.w, c.bas + c.rb], [c.w - RETRAIT, c.bord - c.rh], 7).slice(1));
    pts.push(...k.arc(c.ze, c.bord - c.rh, c.rh, 0, 90, 10));
    for (const s of [0.975, 0.95, 0.925, 0.9, 0.87, 0.84, CAPOT.part + 0.013, CAPOT.part, 0.77, 0.73, 0.68, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0]) pts.push([s * c.ze, c.bord + c.bombe * (1 - s * s)]);
    return pts;
  };
  /** Hauteur du dessus de la cuve au point (x, z). @param {number} x @param {number} z */
  const surface = (x, z) => {
    const c = cotes(x);
    const a = Math.abs(z);
    if (a <= c.ze) return c.bord + c.bombe * (1 - (a / c.ze) ** 2);
    return c.bord - c.rh + Math.sqrt(Math.max(0, c.rh ** 2 - (a - c.ze) ** 2));
  };
  /** Demi-largeur du flanc au point (x, y) ; 0 au-dessus de la cuve. @param {number} x @param {number} y */
  const flanc = (x, y) => {
    if (x > NEZ || x < DOS) return 0;
    const pts = moitie(x);
    for (let i = pts.length - 1; i > 0; i -= 1) {
      const [z0, y0] = k.at(pts, i - 1);
      const [z1, y1] = k.at(pts, i);
      if (y0 <= y && y1 >= y && y1 > y0) return z0 + ((z1 - z0) * (y - y0)) / (y1 - y0);
    }
    return 0;
  };
  /** Distance signée au bord du cockpit, vu de dessus (négative dedans). @param {number} x @param {number} z */
  const bordCockpit = (x, z) => {
    const { x0, x1, z: zc, r } = COCKPIT;
    const dx = Math.abs(x - (x0 + x1) / 2) - ((x1 - x0) / 2 - r);
    const dz = Math.abs(z) - (zc - r);
    return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - r;
  };

  /** @returns {Parts} */
  const coque = () => {
    const { x0, x1, part, joint } = CAPOT;
    const serre = Array.from({ length: 9 }, (_, i) => [COCKPIT.x0 + i * 0.015, COCKPIT.x1 - i * 0.015]).flat();
    return k
      .loft({
        sectionAt: (x) => k.mirrorSection(moitie(x)),
        xs: k.sampleX(DOS, NEZ, { step: 0.035, endZone: 0.15, endCount: 14, breaks: [x0 - joint, x0, x1, x1 + joint, ...serre] }),
        crease: 60,
        material: (f) => {
          if (f.cap) return f.x < 0 ? 'black' : 'paint_carrosserie';
          const c = cotes(f.x);
          // Dessous percé là où le caisson du plancher descend (model.mjs).
          if (f.ny < -0.7) return f.x > -0.83 && f.x < 0.8 && Math.abs(f.z) < 0.92 * (c.w - c.rb) ? VIDE : 'black';
          if (f.ny < 0.2) return 'paint_carrosserie';
          if (f.y > c.bord - c.rh && bordCockpit(f.x, f.z) < 0) return VIDE;
          const s = Math.abs(f.z) / c.ze;
          if (f.x < x0 - joint || f.x > x1 + joint || s > part + 0.013) return 'paint_carrosserie';
          return s < part && f.x > x0 && f.x < x1 ? 'paint_capot' : 'black';
        },
      })
      .filter((p) => p.material !== VIDE);
  };
  return { coque, cotes, surface, flanc };
}
