// @ts-check
// Le nez : capot étroit, ailes rondes, calandre à lamelles et phares carrés, d'un bloc sur une charnière avant. Le capot est un
// nœud à part (il se vitre et se dépose) ; ailes, calandre et phares (`nez_basculant`) le suivent quand il s'ouvre.

import { cintrer } from '../hot-rod/chassis.mjs';
import { ecarter, entre, grille, ouverture, peau, plein } from '../hot-rod/surfaces.mjs';
import { projecteur } from '../finitions.mjs';
import { BANDE, CHARNIERE, formes } from './cotes.mjs';

/** @typedef {import('./cotes.mjs').Kit} Kit */
/** @typedef {import('./cotes.mjs').Parts} Parts */
/** @typedef {import('./cotes.mjs').P2} P2 */
/** @typedef {import('./cotes.mjs').P3} P3 */

const CAPOT = /** @type {const} */ ({ x0: 1.165, x1: 2.665, bas: 0.9, r: 0.1 });
const CALANDRE = /** @type {const} */ ({ x: 2.7, z: 0.445, bas: 0.67 });

/** @param {Kit} k */
export function nez(k) {
  const { a, boite, rivet, gabarit } = formes(k);
  const haut = k.smoothCurve([[CAPOT.x0, 1.5], [1.6, 1.482], [2.1, 1.45], [CAPOT.x1, 1.4]]);
  const large = k.smoothCurve([[CAPOT.x0, 0.66], [1.6, 0.585], [2.1, 0.495], [CAPOT.x1, 0.425]]);
  const { r } = CAPOT;
  /** Flanc : v de 0 (bas) à 1 (limite des tons) à 2 (arrondi) à 3 (dessus). @type {(x: number, v: number) => P3} */
  const flanc = (x, v) => {
    const [H, L] = [haut(x), large(x)];
    if (v <= 1) return [x, CAPOT.bas + (BANDE - CAPOT.bas) * v, L];
    if (v <= 2) return [x, BANDE + (H - r - BANDE) * (v - 1), L];
    const t = ((v - 2) * Math.PI) / 2;
    return [x, H - r + r * Math.sin(t), L - r + r * Math.cos(t)];
  };
  /** Dessus : q de −1 à 1 d'une épaule à l'autre. @type {(x: number, q: number) => P3} */
  const dessus = (x, q) => [x, haut(x) + 0.022 * (1 - q * q) ** 2, q * (large(x) - r)];
  const dessusY = (/** @type {number} */ x) => haut(x) + 0.022;
  const [x0, x1] = [CAPOT.x0, CAPOT.x1];

  /** @param {boolean} vitre @returns {Parts} */
  const peauCapot = (vitre) => {
    // La tôle peinte se voit des deux côtés quand le capot s'ouvre (l'app) ; seul le second ton demande sa doublure.
    /** @type {Parts} */
    const cote = [
      ...peau(flanc, grille([x0, 0], [x1, 1], 20, 1), 'paint_bande'),
      ...peau(flanc, grille([x0, 1], [x1, 2], 20, 1), 'paint_capot'),
      ...peau(flanc, grille([x0, 2], [x1, 3], 20, 9), 'paint_capot'),
      ...peau(ecarter(flanc, -0.012), grille([x0, 0], [x1, 1], 6, 1), 'black', { sens: -1 }),
      // Filet chromé, dans le prolongement de celui de la cabine.
      ...k.tube(Array.from({ length: 16 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / 15; const q = flanc(x, 1); return /** @type {P3} */ ([q[0], q[1], q[2] + 0.001]); }), { material: 'paint_chromes', radius: 0.007, segments: 30, radial: 6 }),
    ];
    // Ouïe : cadre chromé, fond noir, sept lames.
    const ouie = (/** @type {number} */ x) => ({ position: /** @type {P3} */ ([x, 1.105, large(x) + 0.003]), normal: /** @type {P3} */ ([large(x - 0.1) - large(x + 0.1), 0, 0.2]), up: /** @type {P3} */ ([0, 1, 0]) });
    cote.push(...k.orient([
      ...k.roundedExtrude(k.roundedRect(0.62, 0.2, 0.05, 8), { material: 'chrome', depth: 0.02, bevel: 0.006, bevelSegments: 2, holes: [k.roundedRect(0.585, 0.165, 0.035, 8).reverse()] }),
      ...a(k.roundedExtrude(k.roundedRect(0.6, 0.18, 0.04, 6), { material: 'black', depth: 0.006 }), [0, 0, -0.002]),
      ...[-3, -2, -1, 0, 1, 2, 3].flatMap((i) => k.place(k.roundedExtrude(k.roundedRect(0.02, 0.166, 0.004, 2), { material: 'chrome', depth: 0.01, bevel: 0.003, bevelSegments: 1 }), { position: [i * 0.074, 0, 0.004], rotation: [0, 0.5, 0] })),
    ], ouie(1.78)));
    for (const x of [1.21, 1.3]) for (let i = 0; i < 6; i += 1) cote.push(...rivet([x, 0.955 + i * 0.052, large(x)], [0, 0, 1], 'chrome'));
    for (let i = 0; i < 18; i += 1) { const x = 1.21 + i * 0.083; cote.push(...rivet(flanc(x, 1.75), [0, 0, 1], 'paint_capot', 0.0048)); }
    // Attache de capot, au pied.
    cote.push(...boite('chrome', [0.035, 0.11, 0.02], [1.255, 1.02, large(1.255) + 0.006], 0.01, 0.005));
    /** @type {Parts} */
    const p = k.symmetric(cote);
    if (vitre) {
      const o = ouverture({ u: [1.34, 2.42], v: [-0.86, 0.86], r: 0.09 }, { u: [x0, x1], v: [-1, 1] }, 0.05, 12);
      // Le coin rond de la formule est ovale en vrai (q n'est pas en mètres) : le rayon est pris petit.
      p.push(
        ...peau(dessus, entre(o.dehors, o.dedans, 3), 'paint_capot', { sens: -1, ferme: true }),
        ...peau(dessus, plein(o.dedans, 5), 'glass', { sens: -1, ferme: true }),
        ...k.tube(o.dedans.map(([u, v]) => ecarter(dessus, 0.002, -1)(u, v)), { material: 'chrome', radius: 0.0075, closed: true, segments: 90, radial: 5 }),
      );
    } else {
      p.push(
        ...peau(dessus, grille([x0, -1], [x1, 1], 20, 14), 'paint_capot', { sens: -1 }),
        // Arête centrale.
        ...k.tube(Array.from({ length: 16 }, (_, i) => { const x = x0 + 0.02 + ((x1 - x0 - 0.05) * i) / 15; return /** @type {P3} */ ([x, dessusY(x) + 0.002, 0]); }), { material: 'chrome', radius: 0.0085, segments: 32, radial: 8 }),
      );
    }
    return p;
  };

  // --- Ailes -----------------------------------------------------------------------------------------
  // Ligne de crête, de l'avant vers l'arrière, et sa chute vers l'extérieur.
  const crete = /** @type {P2[]} */ ([[2.655, 0.47], [2.668, 0.6], [2.645, 0.76], [2.56, 0.89], [2.39, 0.98], [2.16, 1.015], [1.92, 0.998], [1.69, 0.93], [1.54, 0.815], [1.458, 0.665], [1.43, 0.5]]);
  const cum = crete.reduce((/** @type {number[]} */ t, p, i) => [...t, i ? k.at(t, i - 1) + Math.hypot(p[0] - k.at(crete, i - 1)[0], p[1] - k.at(crete, i - 1)[1]) : 0], []);
  const lg = k.at(cum, cum.length - 1);
  const [cx, cy] = [0, 1].map((d) => catmull(cum, crete.map((p) => k.at(p, d))));
  const RA = 0.095;
  const [zi, zo] = [0.44, 1.128];
  /** Aile : t le long de la crête (m), q en travers : 0 bord intérieur, 1 épaule, 2 bas de l'arrondi, 3 lèvre. @type {(t: number, q: number) => P3} */
  const aile = (t, q) => {
    const X = /** @type {(t: number) => number} */ (cx);
    const Y = /** @type {(t: number) => number} */ (cy);
    const [dx, dy] = [X(t + 1e-3) - X(t - 1e-3), Y(t + 1e-3) - Y(t - 1e-3)];
    const l = Math.hypot(dx, dy) || 1;
    // Normale de la crête vers le dehors de l'arche.
    const [nx, ny] = [-dy / l, dx / l].map((v) => -v);
    let z;
    let chute;
    if (q <= 1) [z, chute] = [zi + (zo - RA - zi) * q, 0.012 * (1 - Math.min(1, q)) ** 2];
    else if (q <= 2) { const b = ((q - 1) * Math.PI) / 2; [z, chute] = [zo - RA + RA * Math.sin(b), RA * (1 - Math.cos(b))]; }
    // La lèvre suit le passage de roue, rond, quand la crête s'en éloigne.
    else [z, chute] = [zo, RA + Math.max(0.025, Math.hypot(X(t) - 2.04, Y(t) - 0.42) - 0.5 - RA) * (q - 2)];
    return [X(t) - /** @type {number} */ (nx) * chute, Y(t) - /** @type {number} */ (ny) * chute, z];
  };
  const T = 48;
  /** @type {Parts} */
  const ailes = [
    ...peau(aile, grille([0, 0], [lg, 1], T, 5), 'paint_bande', { sens: 1 }),
    ...peau(aile, grille([0, 1], [lg, 2], T, 10), 'paint_bande', { sens: 1 }),
    ...peau(aile, grille([0, 2], [lg, 3], T, 1), 'paint_bande', { sens: 1 }),
    ...peau(ecarter(aile, -0.008), grille([0, 0], [lg, 2.9], 20, 6), 'black', { sens: -1 }),
    // Jonc roulé de la lèvre.
    ...k.tube(Array.from({ length: 44 }, (_, i) => { const q = aile((lg * i) / 43, 3); return /** @type {P3} */ ([q[0], q[1], q[2] - 0.004]); }), { material: 'paint_chromes', radius: 0.0085, segments: 60, radial: 6 }),
    // Joue intérieure, entre l'aile et le moteur.
    ...a(k.roundedExtrude([...crete.map(([x, y]) => /** @type {P2} */ ([x - 0.005, y - 0.012])), [1.45, 0.62], [2.62, 0.62]], { material: 'black', depth: 0.008 }), [0, 0, zi + 0.03]),
  ];
  // Rivets de la crête, clignotant rond sur l'aile, feu de gabarit.
  for (let i = 0; i < 13; i += 1) { const t = 0.42 + i * 0.085; const q = aile(t, 0.17); ailes.push(...rivet([q[0], q[1] - 0.001, 0.575], [0, 1, 0], 'paint_bande', 0.005)); }
  ailes.push(...gabarit([1.62, 0.8, zo - 0.004], [0, 0, 1]));

  // --- Phares carrés doubles, dans un boîtier chromé posé sur l'aile --------------------------------------
  const PH = /** @type {const} */ ({ x: 2.585, y: 1.045, z: 0.79, l: 0.4, h: 0.185 });
  ailes.push(
    ...boite('paint_chromes', [0.18, PH.h, PH.l], [PH.x - 0.09, PH.y, PH.z], 0.06, 0.024),
    ...boite('paint_chromes', [0.12, 0.09, 0.26], [PH.x - 0.12, PH.y - 0.12, PH.z], 0.02, 0.01),
    ...k.orient(k.roundedExtrude(k.roundedRect(PH.l - 0.004, PH.h - 0.004, 0.035, 6), { material: 'chrome', depth: 0.026, bevel: 0.01, bevelSegments: 3, holes: [-1, 1].map((s) => k.roundedRect(0.158, 0.148, 0.022, 5).reverse().map(([u, v]) => /** @type {P2} */ ([u + s * 0.091, v]))) }), { position: [PH.x + 0.002, PH.y, PH.z], normal: [1, 0, 0], up: [0, 1, 0] }),
    ...[-1, 1].flatMap((s) => k.orient(optiqueCarree(k), { position: [PH.x - 0.008, PH.y, PH.z + s * 0.091], normal: [1, 0, 0], up: [0, 1, 0] })),
    // Clignotant, au bout de l'aile.
    ...k.orient([...k.roundedExtrude(k.roundedRect(0.15, 0.055, 0.02, 5), { material: 'chrome', depth: 0.014, bevel: 0.005, bevelSegments: 2 }), ...a(k.lamp(k.roundedRect(0.128, 0.034, 0.013, 4), { material: 'signal', depth: 0.012, rings: 3, glass: false }), [0, 0, 0.005])], { position: [2.668, 0.665, 0.82], normal: [1, 0.05, 0], up: [0, 1, 0] }),
  );

  // --- Calandre : cadre chromé bombé en haut, lamelles verticales ---------------------------------------------
  /** Contour [z, y] rentré de `d` : pied droit, épaules rondes, dessus à peine bombé. @param {number} d */
  const contour = (d) => {
    const [z, b] = [CALANDRE.z - d, CALANDRE.bas + d];
    const [r0, r1] = [Math.max(0.012, 0.03 - d), Math.max(0.03, 0.1 - d)];
    const h = 1.435 - d;
    return k.mirrorSection([[0, b], ...k.arc(z - r0, b + r0, r0, -90, 0, 4), ...k.arc(z - r1, h - r1, r1, 0, 84, 9), [z * 0.55, h + 0.013], [z * 0.28, h + 0.0185], [0, h + 0.02]]);
  };
  /** @type {Parts} */
  const face = [
    ...a(k.roundedExtrude(contour(0), { material: 'paint_chromes', depth: 0.095, bevel: 0.022, bevelSegments: 5, axis: 'x', holes: [contour(0.05)] }), [CALANDRE.x, 0, 0]),
    ...a(k.roundedExtrude(contour(0.03), { material: 'black', depth: 0.01, axis: 'x' }), [CALANDRE.x - 0.034, 0, 0]),
  ];
  const yHaut = (/** @type {number} */ z) => 1.41 - 0.03 * (z / 0.365) ** 6;
  for (let i = -9; i <= 9; i += 1) {
    const z = i * 0.0405;
    const [b, h] = [CALANDRE.bas + 0.05, yHaut(z)];
    // Lamelle : une goutte étroite, arrondie devant.
    face.push(...a(k.roundedExtrude([[-0.02, -0.0055], [0.012, -0.0105], [0.021, -0.008], [0.025, 0], [0.021, 0.008], [0.012, 0.0105], [-0.02, 0.0055]], { material: 'paint_chromes', depth: h - b, axis: 'y', crease: 60 }), [CALANDRE.x + 0.004, (b + h) / 2, z]));
  }
  // Écusson lisse, sans marque, et sa goutte sur le dessus.
  face.push(
    ...boite('paint_chromes', [0.03, 0.03, 0.78], [CALANDRE.x + 0.022, 1.04, 0], 0.012, 0.006),
    ...k.orient(k.lathe([[0.052, 0], [0.052, 0.008], [0.044, 0.014], [0.04, 0.012], [0.03, 0.018], [0, 0.024]], { material: 'chrome', segments: 40 }), { position: [CALANDRE.x + 0.034, 1.04, 0], normal: [1, 0, 0] }),
    ...k.place(k.lathe([[0, -0.15], [0.006, -0.12], [0.014, -0.06], [0.021, 0], [0.02, 0.03], [0.012, 0.052], [0, 0.06]], { material: 'chrome', axis: 'x', segments: 24 }), { position: [CALANDRE.x - 0.02, 1.485, 0], rotation: [0, 0, 0.06] }),
    ...a(k.lathe([[0.014, 0], [0.01, 0.01], [0.009, 0.03], [0, 0.03]], { material: 'chrome', axis: 'y', segments: 18 }), [CALANDRE.x - 0.03, 1.452, 0]),
  );

  // --- Compartiment moteur : tablier, radiateur, tirants, batterie ----------------------------------------------
  /** @type {Parts} */
  const baie = [
    ...boite('black', [0.05, 0.62, 0.72], [2.58, 1.0, 0], 0.004),
    ...Array.from({ length: 19 }, (_, i) => boite('alu', [0.008, 0.54, 0.008], [2.553, 1.0, -0.324 + i * 0.036], 0.002, 0)).flat(),
    ...[0.68, 1.32].flatMap((y) => boite('alu', [0.075, 0.06, 0.76], [2.57, y, 0], 0.02, 0.01)),
    ...a(k.lathe([[0.028, 0], [0.028, 0.016], [0.02, 0.024], [0, 0.024]], { material: 'chrome', axis: 'y', segments: 20 }), [2.57, 1.348, 0.22]),
    ...k.tube(cintrer([[2.55, 1.28, -0.24], [2.4, 1.29, -0.24], [2.3, 1.2, -0.16]], 0.08), { material: 'rubber', radius: 0.026, segments: 26, radial: 14 }),
    // Tablier : platine d'alu, boîte à fusibles, bocal.
    ...boite('alu', [0.008, 0.42, 0.9], [1.222, 1.17, 0], 0.003, 0),
    ...boite('black', [0.08, 0.14, 0.2], [1.262, 1.24, -0.36], 0.02, 0.008),
    ...a(k.lathe([[0.05, 0], [0.055, 0.01], [0.055, 0.12], [0.04, 0.14], [0.024, 0.142], [0.024, 0.16], [0, 0.162]], { material: 'alu', axis: 'y', segments: 28 }), [1.3, 1.12, 0.38]),
    ...boite('black', [1.36, 0.008, 0.7], [1.9, 0.44, 0], 0.003, 0),
    ...k.symmetric([
      ...k.rod([1.24, 1.3, 0.46], [2.55, 1.29, 0.36], 0.011, { material: 'chrome', radial: 12 }),
      ...a(k.roundedExtrude([[1.2, 0.45], [2.6, 0.45], [2.6, 0.92], [1.2, 0.92]], { material: 'black', depth: 0.008 }), [0, 0, 0.41]),
    ]),
  ];

  /** @type {P3} */
  const versPivot = [-CHARNIERE[0], -CHARNIERE[1], 0];
  const auPivot = (/** @type {Parts} */ p) => k.place(p, { position: versPivot });
  return { capot: auPivot(peauCapot(false)), vitre: auPivot(peauCapot(true)), nez: auPivot([...k.symmetric(ailes), ...face]), baie, dessusY, large };
}

/** Courbe lisse par des points (t, v) : Catmull-Rom non uniforme, dérivable partout. @param {number[]} t @param {number[]} v */
function catmull(t, v) {
  const n = t.length;
  const g = (/** @type {number[]} */ q, /** @type {number} */ i) => /** @type {number} */ (q[i]);
  const pente = (/** @type {number} */ i) => (i === 0 ? (g(v, 1) - g(v, 0)) / (g(t, 1) - g(t, 0)) : i === n - 1 ? (g(v, i) - g(v, i - 1)) / (g(t, i) - g(t, i - 1)) : (g(v, i + 1) - g(v, i - 1)) / (g(t, i + 1) - g(t, i - 1)));
  return (/** @type {number} */ x) => {
    let i = 0;
    while (i < n - 2 && x > g(t, i + 1)) i += 1;
    const h = g(t, i + 1) - g(t, i);
    const s = (x - g(t, i)) / h;
    if (s < 0) return g(v, 0) + pente(0) * (x - g(t, 0));
    if (s > 1) return g(v, n - 1) + pente(n - 1) * (x - g(t, n - 1));
    return (2 * s ** 3 - 3 * s ** 2 + 1) * g(v, i) + (s ** 3 - 2 * s ** 2 + s) * h * pente(i) + (3 * s ** 2 - 2 * s ** 3) * g(v, i + 1) + (s ** 3 - s ** 2) * h * pente(i + 1);
  };
}

/** Phare carré : cuvelage chromé, deux ampoules lumineuses, glace bombée. @param {Kit} k @returns {Parts} */
function optiqueCarree(k) {
  return [
    ...k.place(k.roundedExtrude(k.roundedRect(0.16, 0.15, 0.024, 5), { material: 'black', depth: 0.006 }), { position: [0, 0, -0.012] }),
    ...k.lamp(k.roundedRect(0.15, 0.14, 0.02, 5), { material: 'lamp', depth: 0.004, bulge: 0.02, rings: 5 }).filter((p) => p.material === 'glass'),
    ...k.place(projecteur(k, 0.068, false), { position: [0, 0, -0.01] }),
    ...[-1, 1].flatMap((s) => k.place(k.roundedExtrude(k.roundedRect(0.13, 0.006, 0.0025, 2), { material: 'chrome', depth: 0.006 }), { position: [0, s * 0.064, -0.005] })),
  ];
}
