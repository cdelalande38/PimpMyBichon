// @ts-check
// Le buggy : deux places à ciel ouvert, cuve basse, ailes rondes, arceau noir, moteur à l'air derrière.
// Substitut déclaré (placeholder_buggy, TODO_ASSETS.md), modelé par le code. Les cotes viennent d'origine.glb,
// un modèle libre de droits (CC0, CREDITS.md) dont aucune coque n'est reprise : elles sont trop légères (une
// cuve à facettes, des demi-cylindres pour ailes, des boîtes pour moteur). La cuve (cuve.mjs), les ailes
// (ailes.mjs), l'arceau et les tubes sont refaits aux mêmes cotes, lisses et avec leurs joints ;
// `tests/unit/vehicule-buggy.test.ts` mesure l'écart à l'origine.
// Le moteur n'est pas dans ce modèle : l'app pose celui du joueur (manifeste, engine.pose.apparent).
//
// Cotes : longueur 3,4 ; largeur 2,02 ; hauteur 1,51 ; empattement 2,04 ; roues de 0,60 et 0,72.

import { projecteur } from '../finitions.mjs';
import { aile, jonc, nappe } from './ailes.mjs';
import { COCKPIT, cuve } from './cuve.mjs';
import habitacle, { ancres, PLANCHER } from './habitacle.mjs';

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number, number]} P3 */

const ROUES = /** @type {const} */ ([
  ['avant', 1.02, 0.3, 0.76],
  ['arriere', -1.02, 0.36, 0.8],
]);
/** Dessus des deux platines soudées en haut de l'arceau, où se posent les pieds d'un aileron (manifeste, pieces.aileron). */
export const PLATINES = /** @type {const} */ ({ x: -0.885, y: 1.518, z: 0.25 });
const AILE_AV = { x: 1.02, y: 0.3, r: 0.398, zi: 0.36, zo: 0.91, mur: 0, a0: 7.5, a1: 172.5 };
const AILE_AR = { x: -1.02, y: 0.36, r: 0.458, zi: 0.452, zo: 1.01, mur: 0.15, a0: 7.5, a1: 172.5 };

/** Ligne brisée aux coudes arrondis (rayon r) : les tubes cintrés de l'arceau et des pare-chocs. @param {P3[]} pts @param {number} r @returns {P3[]} */
function cintrer(pts, r) {
  /** @type {P3[]} */
  const out = [/** @type {P3} */ (pts[0])];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const [a, b, c] = /** @type {[P3, P3, P3]} */ (pts.slice(i - 1, i + 2));
    const vers = (/** @type {P3} */ q) => {
      const l = Math.hypot(q[0] - b[0], q[1] - b[1], q[2] - b[2]);
      const t = Math.min(r, l / 2) / l;
      return /** @type {P3} */ ([b[0] + (q[0] - b[0]) * t, b[1] + (q[1] - b[1]) * t, b[2] + (q[2] - b[2]) * t]);
    };
    const [p, q] = [vers(a), vers(c)];
    for (let s = 0; s <= 6; s += 1) {
      const t = s / 6;
      out.push(/** @type {P3} */ ([0, 1, 2].map((d) => (1 - t) ** 2 * /** @type {number} */ (p[d]) + 2 * t * (1 - t) * /** @type {number} */ (b[d]) + t * t * /** @type {number} */ (q[d]))));
    }
  }
  out.push(/** @type {P3} */ (pts[pts.length - 1]));
  return out;
}

/** @param {Kit} k */
export default function buggy(k) {
  const m = new k.Model('buggy');
  m.material('paint_carrosserie', { color: '#ff7a24' });
  const c = cuve(k);
  /** Tube cintré. @param {P3[]} pts @param {number} radius @param {string} material @param {number} [coude] */
  const tube = (pts, radius, material, coude = 0.09) => {
    const ligne = cintrer(pts, coude);
    return k.tube(ligne, { material, radius, segments: Math.max(8, ligne.length * 5), radial: 14 });
  };
  const miroir = (/** @type {P3[]} */ pts) => pts.map(([x, y, z]) => /** @type {P3} */ ([x, y, -z]));

  // --- Cuve, dessous, jonc du cockpit ------------------------------------------------------------
  m.add('carrosserie', c.coque());
  // Caisson du plancher : il descend sous la cuve entre les roues, pour asseoir le pilote bas ; ouvert dessus.
  const caisson = k.mirrorSection(k.roundedHalf({ bottom: PLANCHER - 0.014, top: 0.33, halfWidthBottom: 0.515, halfWidthTop: 0.522, rBottom: 0.05, rTop: 0.01, crown: 0.002, n: 5 }));
  m.add('carrosserie', k.loft({ sectionAt: () => caisson, xs: [-0.85, -0.4, 0.4, 0.815], material: (f) => (f.ny > 0.5 ? 'paint_vide' : 'black'), crease: 40 }).filter((q) => q.material !== 'paint_vide'));
  {
    const { x0, x1, z, r } = COCKPIT;
    /** @type {P3[]} */
    const bord = [];
    for (const [cx, cz, de] of /** @type {const} */ ([[x1 - r, z - r, 0], [x0 + r, z - r, 90], [x0 + r, r - z, 180], [x1 - r, r - z, 270]]))
      for (let i = 0; i <= 8; i += 1) {
        const a = ((de + i * 11.25) * Math.PI) / 180;
        const [x, zz] = [cx + r * Math.cos(a), cz + r * Math.sin(a)];
        bord.push([x, c.surface(x, zz) + 0.004, zz]);
      }
    // Points réguliers sur les côtés, pour que le jonc suive le creux des flancs.
    /** @type {P3[]} */
    const suivi = [];
    bord.forEach((p, i) => {
      const q = k.at(bord, (i + 1) % bord.length);
      const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / 0.08));
      for (let s = 0; s < n; s += 1) {
        const [x, zz] = [p[0] + ((q[0] - p[0]) * s) / n, p[2] + ((q[2] - p[2]) * s) / n];
        suivi.push([x, c.surface(x, zz) + 0.004, zz]);
      }
    });
    m.add('carrosserie', k.tube(suivi, { material: 'paint_sellerie', radius: 0.027, closed: true, segments: 220, radial: 14 }));
  }
  // Bouchon de réservoir chromé sur le capot, attaches de capot en caoutchouc.
  const n = (/** @type {number} */ x, /** @type {number} */ z) => /** @type {P3} */ ([(c.surface(x - 0.01, z) - c.surface(x + 0.01, z)) / 0.02, 1, (c.surface(x, z - 0.01) - c.surface(x, z + 0.01)) / 0.02]);
  m.add('carrosserie', k.orient(k.lathe([[0.052, -0.006], [0.052, 0.006], [0.044, 0.01], [0.042, 0.026], [0.036, 0.031], [0, 0.034]], { material: 'chrome', segments: 36 }), { position: [0.98, c.surface(0.98, 0.2), 0.2], normal: n(0.98, 0.2), up: [1, 0, 0] }));

  // --- Ailes et leurs joncs ------------------------------------------------------------------------
  m.add('carrosserie', k.symmetric([...aile(k, AILE_AV, c), ...aile(k, AILE_AR, c), ...jonc(k, AILE_AV, c), ...jonc(k, AILE_AR, c)]));

  // --- Arceau, haubans, barres latérales, cadre de pare-brise ----------------------------------------
  const R = 0.026;
  const pied = (/** @type {number} */ x, /** @type {number} */ z) => c.surface(x, z) - 0.01;
  m.add('carrosserie', tube([[-0.84, pied(-0.84, 0.48), -0.48], [-0.84, 1.1, -0.495], [-0.84, 1.484, -0.46], [-0.84, 1.484, 0.46], [-0.84, 1.1, 0.495], [-0.84, pied(-0.84, 0.48), 0.48]], R, 'paint_arceau', 0.11));
  m.add('carrosserie', k.rod([-0.84, 0.985, -0.492], [-0.84, 1.3, 0.478], 0.019, { material: 'paint_arceau', radial: 14 }));
  /** Platine boulonnée au pied d'un tube. @param {number} x @param {number} z */
  const platine = (x, z) => {
    const p = k.roundedExtrude(k.roundedRect(0.085, 0.085, 0.014, 4), { material: 'paint_arceau', depth: 0.007, bevel: 0.002, bevelSegments: 1 });
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.push(...k.place(k.lathe([[0.006, 0], [0.006, 0.005], [0, 0.006]], { material: 'chrome', segments: 6 }), { position: [/** @type {number} */ (a) * 0.031, /** @type {number} */ (b) * 0.031, 0.0035] }));
    return k.orient(p, { position: [x, c.surface(x, z) + 0.004, z], normal: n(x, z), up: [1, 0, 0] });
  };
  for (const s of [-1, 1]) m.add('carrosserie', k.place(k.roundedExtrude(k.roundedRect(0.25, 0.07, 0.014, 4), { material: 'paint_arceau', depth: 0.01, bevel: 0.002, bevelSegments: 1, axis: 'y' }), { position: [PLATINES.x + 0.033, PLATINES.y - 0.005, s * PLATINES.z] }));
  m.add('carrosserie', platine(-0.84, 0.465));
  m.add('carrosserie', platine(-0.84, -0.465));
  // Haubans : du haut de l'arceau au berceau du moteur, de part et d'autre des cylindres.
  /** @type {P3[]} */
  const hauban = [[-0.84, 1.455, 0.4], [-1.3, 0.66, 0.415], [-1.42, 0.4, 0.415]];
  /** @type {P3[]} */
  const barre = [[-0.84, 1.16, 0.492], [-0.62, 1.122, 0.54], [0.3, 0.985, 0.54], [0.585, 0.7, 0.49]];
  for (const l of [hauban, barre]) for (const p of [l, miroir(l)]) m.add('carrosserie', tube(p, 0.021, 'paint_arceau', 0.07));

  // Pare-brise : cadre cintré couché vers l'arrière, joint, vitre bombée, deux pattes chromées.
  /** Point du plan du pare-brise : t de 0 (pied) à 1 (haut). @param {number} t @param {number} z @returns {P3} */
  const pb = (t, z) => [0.635 - 0.155 * t - 0.03 * (z / 0.48) ** 2, 0.708 + 0.264 * t - 0.028 * (1 - t) * (z / 0.48) ** 2, z];
  /** @type {P3[]} */
  const cadre = [];
  for (let i = 0; i <= 12; i += 1) cadre.push(pb(0, -0.45 + i * 0.075));
  for (const a of [25, 50, 75]) cadre.push(pb(0.18 - 0.18 * Math.cos((a * Math.PI) / 180), 0.45 + 0.03 * Math.sin((a * Math.PI) / 180)));
  for (let i = 0; i <= 5; i += 1) cadre.push(pb(0.2 + i * 0.11, 0.482));
  for (const a of [20, 45, 70]) cadre.push(pb(0.77 + 0.23 * Math.sin((a * Math.PI) / 180), 0.422 + 0.06 * Math.cos((a * Math.PI) / 180)));
  for (let i = 0; i <= 10; i += 1) cadre.push(pb(1, 0.4 - i * 0.08));
  const droite = cadre.slice(13, 25);
  cadre.push(...miroir(droite).reverse());
  m.add('carrosserie', k.tube(cadre, { material: 'paint_arceau', radius: 0.017, closed: true, segments: 200, radial: 12 }));
  {
    // Vitre : bandes entre le pied et le haut, bombée comme le cadre.
    const large = (/** @type {number} */ t) => (t > 0.77 ? 0.422 + 0.06 * Math.sqrt(Math.max(0, 1 - ((t - 0.77) / 0.23) ** 2)) : t < 0.18 ? 0.45 + 0.03 * Math.sqrt(Math.max(0, 1 - ((0.18 - t) / 0.18) ** 2)) : 0.482);
    const ts = Array.from({ length: 9 }, (_, i) => i / 8);
    m.add('carrosserie', nappe(k, ts.map((t) => Array.from({ length: 13 }, (_, i) => pb(t, (-1 + i / 6) * (large(t) - 0.004)))), 'glass'));
  }
  for (const s of [-1, 1]) m.add('carrosserie', k.rod([0.632, c.surface(0.63, 0.4) - 0.01, s * 0.4], [0.614, 0.722, s * 0.4], 0.011, { material: 'chrome', radial: 12 }));
  // Rétroviseurs ronds sur les montants.
  for (const s of [-1, 1]) {
    const patte = /** @type {P3} */ ([0.535, 0.865, s * 0.485]);
    const tete = /** @type {P3} */ ([0.5, 0.955, s * 0.605]);
    m.add('carrosserie', k.tube([patte, [0.53, 0.89, s * 0.55], tete], { material: 'chrome', radius: 0.006, segments: 16, radial: 8 }));
    m.add('carrosserie', k.orient(k.lathe([[0, -0.03], [0.03, -0.026], [0.05, -0.012], [0.056, 0.002], [0.053, 0.006], [0.05, 0.004]], { material: 'chrome', segments: 32 }), { position: tete, normal: [-1, 0.05, -s * 0.18], up: [0, 1, 0] }));
    m.add('carrosserie', k.orient(k.lathe([[0.051, 0.003], [0, 0.003]], { material: 'alu', segments: 32 }), { position: tete, normal: [-1, 0.05, -s * 0.18], up: [0, 1, 0] }));
  }

  // --- Pare-chocs et barres de flanc -----------------------------------------------------------------
  const T = 'paint_tubes';
  m.add('carrosserie', tube([[1.3, 0.36, -0.4], [1.545, 0.36, -0.36], [1.545, 0.36, 0.36], [1.3, 0.36, 0.4]], 0.03, T, 0.08));
  m.add('carrosserie', tube([[1.545, 0.36, -0.17], [1.575, 0.6, -0.15], [1.575, 0.6, 0.15], [1.545, 0.36, 0.17]], 0.018, T, 0.06));
  m.add('carrosserie', tube([[-1.06, 0.38, -0.42], [-1.84, 0.38, -0.42], [-1.84, 0.38, 0.42], [-1.06, 0.38, 0.42]], 0.028, T, 0.1));
  for (const s of [-1, 1]) {
    m.add('carrosserie', tube([[-0.5, 0.33, s * 0.55], [-0.46, 0.31, s * 0.69], [0.5, 0.31, s * 0.69], [0.55, 0.33, s * 0.55]], 0.024, T, 0.07));
    m.add('carrosserie', k.rod([0.02, 0.31, s * 0.69], [0.02, 0.33, s * 0.55], 0.018, { material: T, radial: 12 }));
  }

  // --- Optiques ---------------------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    // Phares ronds dans leur bol chromé, sur le nez.
    const at = /** @type {P3} */ ([1.5, 0.556, s * 0.3]);
    const vers = /** @type {P3} */ ([1, 0.04, s * 0.06]);
    m.add('optiques', k.orient([...k.lathe([[0.03, -0.12], [0.06, -0.07], [0.079, -0.02], [0.081, 0.004], [0.076, 0.011], [0.07, 0.008]], { material: 'chrome', segments: 40 }), ...projecteur(k, 0.071)], { position: at, normal: vers, up: [0, 1, 0] }));
    // Clignotants sur le faîte des ailes avant.
    const a = (62 * Math.PI) / 180;
    const nav = /** @type {P3} */ ([Math.cos(a), Math.sin(a), 0]);
    const rav = AILE_AV.r + 0.006;
    m.add('optiques', k.orient([...k.lathe([[0.032, -0.012], [0.032, 0.012], [0.028, 0.016], [0.026, 0.012]], { material: 'chrome', segments: 28 }), ...k.lamp(k.circle(0, 0, 0.027, 24), { material: 'signal', bulge: 0.012, depth: 0.01 })], { position: [AILE_AV.x + rav * nav[0], AILE_AV.y + rav * nav[1], s * 0.72], normal: [0.9, 0.44, 0], up: [0, 1, 0] }));
    // Feux rouges ronds au dos des ailes arrière : un grand, un petit au-dessus (l'ambre se perdrait sur l'orange).
    for (const [deg, r] of /** @type {const} */ ([[152, 0.047], [136, 0.032]])) {
      const b = (deg * Math.PI) / 180;
      const rar = AILE_AR.r + 0.008;
      m.add('optiques', k.orient([...k.lathe([[r + 0.008, -0.03], [r + 0.008, 0.012], [r + 0.003, 0.017], [r, 0.012]], { material: 'chrome', segments: 32 }), ...k.lamp(k.circle(0, 0, r, 28), { material: 'tail', bulge: 0.016, depth: 0.012 })], { position: [AILE_AR.x + rar * Math.cos(b) - 0.012, AILE_AR.y + rar * Math.sin(b), s * 0.76], normal: [-1, 0.28, 0], up: [0, 1, 0] }));
    }
  }

  // --- Échappement : deux collecteurs sous les cylindres, deux sorties relevées ----------------------
  /** @type {P3[]} */
  const sortie = [[-1.3, 0.33, 0.27], [-1.5, 0.3, 0.27], [-1.72, 0.3, 0.2], [-1.8, 0.4, 0.2], [-1.9, 0.64, 0.24]];
  for (const l of [sortie, miroir(sortie)]) {
    m.add('echappement', tube(l, 0.024, 'chrome', 0.08));
    const [a, b] = /** @type {[P3, P3]} */ (l.slice(-2));
    const d = /** @type {P3} */ ([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    m.add('echappement', k.orient([...k.lathe([[0.025, -0.02], [0.03, 0], [0.033, 0.05], [0.03, 0.052], [0.026, 0.04]], { material: 'chrome', segments: 28 }), ...k.lathe([[0.029, 0.03], [0, 0.03]], { material: 'black', segments: 28 })], { position: b, normal: d, up: [0, 0, 1] }));
  }

  // --- Trains roulants -----------------------------------------------------------------------------------
  // Avant : poutre à deux tubes et bras tirés. Arrière : boîte-pont, trompettes et bras.
  for (const y of [0.24, 0.35]) m.add('carrosserie', k.rod([1.1, y, -0.6], [1.1, y, 0.6], 0.028, { material: 'black', radial: 14 }));
  m.add('carrosserie', k.rod([-1.02, 0.36, -0.7], [-1.02, 0.36, 0.7], 0.04, { material: 'black', radial: 16 }));
  m.add('carrosserie', k.place(k.roundedExtrude(k.roundedRect(0.4, 0.2, 0.06, 5), { material: 'alu', depth: 0.26, bevel: 0.04, bevelSegments: 3 }), { position: [-1.1, 0.35, 0] }));
  for (const s of [-1, 1]) {
    for (const y of [0.24, 0.35]) m.add('carrosserie', k.rod([1.1, y, s * 0.59], [1.02, y + 0.005, s * 0.625], 0.018, { material: 'black', radial: 10 }));
    m.add('carrosserie', k.rod([-0.62, 0.32, s * 0.5], [-1.02, 0.36, s * 0.6], 0.022, { material: 'black', radial: 10 }));
    // Combinés ressort-amortisseur, visibles entre l'aile et la roue.
    amortisseur(k, m, [1.08, 0.3, s * 0.61], [1.0, 0.63, s * 0.555]);
    amortisseur(k, m, [-1.12, 0.36, s * 0.6], [-1.16, 0.7, s * 0.52]);
  }

  // --- Habitacle et ancres --------------------------------------------------------------------------------
  m.add('habitacle', habitacle(k, c));
  for (const a of ancres(k)) m.anchor(a.node, a);
  for (const [nom, x, r, z] of ROUES) {
    // Tambour de frein, sur le train : l'ancre reste nue (la boîte de pose compte la roue d'une ancre vide).
    const tambour = k.lathe([[0.03, -0.09], [0.11, -0.085], [0.125, -0.07], [0.125, -0.02], [0.115, -0.012], [0.03, -0.01]], { material: 'black', segments: 36 });
    m.add('carrosserie', k.symmetric(k.place(tambour, { position: [x, r, z] })));
    m.anchor(`roue_${nom}_droite`, { position: [x, r, z] });
    m.anchor(`roue_${nom}_gauche`, { position: [x, r, -z], rotation: [0, Math.PI, 0] });
  }
  return m;
}

/** Combiné : corps, tige, ressort hélicoïdal. @param {Kit} k @param {InstanceType<Kit['Model']>} m @param {P3} bas @param {P3} haut */
function amortisseur(k, m, bas, haut) {
  const d = /** @type {P3} */ ([haut[0] - bas[0], haut[1] - bas[1], haut[2] - bas[2]]);
  const l = Math.hypot(...d);
  /** @type {P3[]} */
  const spire = [];
  const tours = 7;
  for (let i = 0; i <= tours * 10; i += 1) {
    const a = (i / 10) * 2 * Math.PI;
    spire.push([0.031 * Math.cos(a), 0.031 * Math.sin(a), l * (0.22 + (0.7 * i) / (tours * 10))]);
  }
  const p = [
    ...k.lathe([[0, 0], [0.02, 0], [0.02, l * 0.55], [0.009, l * 0.56], [0.009, l], [0, l]], { material: 'black', segments: 14 }),
    ...[0.2, 0.93].flatMap((t) => k.place(k.lathe([[0, -0.006], [0.04, -0.006], [0.04, 0.006], [0, 0.006]], { material: 'black', segments: 18 }), { position: [0, 0, l * t] })),
    ...k.tube(spire, { material: 'paint_tubes', radius: 0.005, segments: tours * 14, radial: 6 }),
  ];
  m.add('carrosserie', k.orient(p, { position: bas, normal: d, up: [1, 0, 0] }));
}
