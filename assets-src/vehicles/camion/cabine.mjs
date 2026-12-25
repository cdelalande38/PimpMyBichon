// @ts-check
// Cabine à deux portes et couchette surélevée : tôles, vitrages, joints, rivets, poignées, rétroviseurs, feux de gabarit et klaxons.

import { normale, peau, ruban, semer } from '../hot-rod/surfaces.mjs';
import { coque } from './coque.mjs';
import { BANDE, CABINE, COUCHETTE, formes } from './cotes.mjs';

/** @typedef {import('./cotes.mjs').Kit} Kit */
/** @typedef {import('./cotes.mjs').Parts} Parts */
/** @typedef {import('./cotes.mjs').P2} P2 */
/** @typedef {import('./cotes.mjs').P3} P3 */
/** @typedef {import('./coque.mjs').Trou} Trou */

const PORTE = /** @type {const} */ ({ x0: 0.13, x1: 1.0, bas: 0.945, haut: 2.115 });
const FENETRE = /** @type {const} */ ({ x0: 0.2, x1: 0.935, bas: 1.545, haut: 2.06, deflecteur: 0.735 });
const EP = CABINE.epaule;
const HUBLOT = /** @type {const} */ ({ x: -0.45, y: 1.86, r: 0.145 });
const DOUBLURE = -0.034;
const SEUIL = 0.7;

/** @param {Kit} k */
export function cabine(k) {
  const { a, boite, rivet, gabarit } = formes(k);
  const cab = coque(k, CABINE, { coin: 0.1, dos: 0.012, resserre: 0.13, incline: 0.3, incline0: 1.52, arriere: false });
  const lit = coque(k, COUCHETTE, { coin: 0.012, dos: 0.06, resserre: 0.13, incline: 0.5, incline0: 2.24, arriere: true });
  const F = cab.s.front;
  /** @type {Trou[]} */
  const parebrise = [{ s: [0.024, F - 0.035], v: [1.575, 2.108], r: 0.045, bord: { s: [0, F], v: [1.54, EP] } }];
  const [p0, p1] = [cab.flanc(PORTE.x1), cab.flanc(PORTE.x0)];
  /** @type {Trou[]} */
  const porte = [{ s: [cab.flanc(FENETRE.x1), cab.flanc(FENETRE.x0)], v: [FENETRE.bas, FENETRE.haut], r: 0.05, bord: { s: [p0, p1], v: [1.54, EP] } }];
  /** @type {Trou[]} */
  const hublot = [{ s: [lit.flanc(HUBLOT.x + HUBLOT.r), lit.flanc(HUBLOT.x - HUBLOT.r)], v: [HUBLOT.y - HUBLOT.r, HUBLOT.y + HUBLOT.r], r: HUBLOT.r - 1e-4, bord: { s: [lit.flanc(HUBLOT.x + 0.24), lit.flanc(HUBLOT.x - 0.24)], v: [HUBLOT.y - 0.24, HUBLOT.y + 0.24] }, jonc: 'chrome', epais: 0.014 }];

  const V = [CABINE.bas, BANDE, 1.45, 1.54];
  const ton = (/** @type {number} */ _, /** @type {number} */ v) => (v < BANDE ? 'paint_bande' : 'paint_cabine');
  const tonHaut = (/** @type {number} */ epaule) => (/** @type {number} */ s, /** @type {number} */ v) => (v > epaule ? 'paint_toit' : ton(s, v));

  /** @type {Parts} */
  const cote = [
    ...cab.peaux([0, cab.s.s3], [...V, EP, cab.haut], [...parebrise, ...porte], tonHaut(CABINE.epaule)),
    ...cab.dalle('paint_toit'),
    // Couchette : la face avant n'existe qu'au-dessus du toit de la cabine.
    // Elle commence sous la tôle du toit, plus bas vers l'épaule qui tombe : pas de linteau à hauteur de tête.
    ...lit.peaux([0, SEUIL], [2.232, 2.24, COUCHETTE.epaule, lit.haut], [], tonHaut(COUCHETTE.epaule)),
    ...lit.peaux([SEUIL, lit.s.s1], [EP, 2.24, COUCHETTE.epaule, lit.haut], [], tonHaut(COUCHETTE.epaule)),
    ...lit.peaux([lit.s.s1, lit.s.fin], [...V, EP, 2.24, COUCHETTE.epaule, lit.haut], hublot, tonHaut(COUCHETTE.epaule)),
    ...lit.dalle('paint_toit'),
    // Doublures : vues de dedans, percées aux mêmes ouvertures ; l'arrondi passe un peu sous la dalle, sans jour.
    // Elles s'arrêtent avant les coins vifs, où la normale tourne d'un coup.
    ...cab.peaux([0, cab.s.s2 - 0.004], [PLANCHER_BAS, 1.45, 1.54, EP, cab.haut + 0.03], [...parebrise, ...porte], () => 'black', { ecart: DOUBLURE, dedans: true }),
    ...cab.dalle('black', { ecart: DOUBLURE, dedans: true }),
    ...lit.peaux([lit.s.s1 + 0.004, lit.s.fin], [PLANCHER_BAS, 1.45, 1.54, EP, COUCHETTE.epaule, lit.haut + 0.03], hublot, () => 'black', { ecart: DOUBLURE, dedans: true }),
    ...lit.peaux([0, lit.s.s1], [2.236, COUCHETTE.epaule, lit.haut + 0.03], [], () => 'black', { ecart: DOUBLURE, dedans: true }),
    ...lit.dalle('black', { ecart: DOUBLURE, dedans: true }),
    ...cab.vitres(parebrise),
    ...cab.vitres(porte),
    ...lit.vitres(hublot),
  ];

  // Fond noir entre la tôle et la doublure du montant : les jours de raccord autour de la porte ne laissent pas passer le ciel.
  cote.push(...cab.peaux([cab.s.front - 0.018, p0 + 0.03], [PLANCHER_BAS, 1.44, 1.56, EP], [], () => 'black', { ecart: DOUBLURE / 2, dedans: true }));

  // Joint souple entre la cabine et la couchette : une bande en retrait, sous le toit et jusqu'en bas.
  const joint = (/** @type {number} */ x, /** @type {number} */ v) => { const q = cab.f(cab.flanc(0.1), v); return /** @type {P3} */ ([x, q[1] - 0.012, q[2] - 0.014]); };
  const Vj = [0.9, 1.45, 1.5, 1.55, EP, ...Array.from({ length: 7 }, (_, i) => EP + ((cab.haut - EP) * (i + 1)) / 7)];
  cote.push(...peau(joint, Vj.map((v) => /** @type {P2[]} */ ([[-0.05, v], [0.02, v]])), 'rubber'),
    // Le même vu de dedans, d'une doublure à l'autre.
    ...peau((x, v) => { const q = cab.f(cab.flanc(0.1), v); return [x, q[1] + (v > EP ? -0.03 : 0), q[2] + DOUBLURE + 0.001]; }, Vj.map((v) => /** @type {P2[]} */ ([[-0.062, v], [0.03, v]])), 'black', { sens: -1 }),
    ...boite('rubber', [0.07, 0.02, cab.f(0, cab.haut)[2] + 0.8], [-0.015, cab.yToit - 0.01, 0.4], 0.002, 0));

  // Portière : joint, poignée, serrure, charnières, déflecteur, jonc de ceinture.
  const coins = semer(k.roundedRect(p1 - p0, PORTE.haut - PORTE.bas, 0.05, 6).map(([u, v]) => /** @type {P2} */ ([u + (p0 + p1) / 2, v + (PORTE.bas + PORTE.haut) / 2])), 0.05, true);
  cote.push(...ruban(cab.f, coins, 'black', { sens: -1, ferme: true, large: 0.007, leve: 0.0015 }));
  const surCab = (/** @type {number} */ x, /** @type {number} */ v, d = 0) => cab.ecarter(cab.f, d, -1)(cab.flanc(x), v);
  const nCab = (/** @type {number} */ x, /** @type {number} */ v) => normale(cab.f, cab.flanc(x), v, -1);
  cote.push(
    ...k.orient([
      ...k.roundedExtrude(k.roundedRect(0.17, 0.05, 0.02, 5), { material: 'chrome', depth: 0.01, bevel: 0.004, bevelSegments: 2 }),
      ...k.tube([[-0.06, 0, 0.004], [-0.055, 0, 0.03], [0, 0, 0.036], [0.055, 0, 0.03], [0.06, 0, 0.004]], { material: 'chrome', radius: 0.0085, segments: 20, radial: 10 }),
    ], { position: surCab(0.245, 1.4), normal: [0, 0, 1], up: [0, 1, 0] }),
    ...k.orient(k.lathe([[0.012, 0], [0.012, 0.004], [0, 0.005]], { material: 'chrome', segments: 16 }), { position: surCab(0.18, 1.335), normal: [0, 0, 1] }),
    ...[1.06, 1.36].flatMap((y) => [...k.rod([1.004, y - 0.045, 0.927], [1.004, y + 0.045, 0.927], 0.011, { material: 'chrome', radial: 14 }), ...boite('chrome', [0.075, 0.035, 0.008], [0.965, y, 0.923], 0.012, 0.003)]),
    ...k.tube([surCab(FENETRE.deflecteur, FENETRE.bas), surCab(FENETRE.deflecteur, FENETRE.haut)], { material: 'chrome', radius: 0.008, segments: 2, radial: 8 }),
    // Poignées de montée, derrière la porte.
    ...k.tube([[0.065, 1.03, 0.915], [0.065, 1.05, 0.965], [0.065, 1.4, 0.97], [0.065, 1.75, 0.94], [0.065, 1.77, 0.885]], { material: 'chrome', radius: 0.011, segments: 20, radial: 8 }),
  );
  // Double filet chromé : limite des deux tons, et bas de caisse.
  for (const [c, x1, x0] of /** @type {const} */ ([[cab, 1.13, 0.01], [lit, -0.035, -0.79]])) {
    const sA = c === cab ? cab.s.front + 0.02 : c.flanc(x1);
    const sB = c === cab ? c.flanc(x0) : c.s.fin;
    const S = semer([[sA, 0], [c === cab ? c.s.s1 : c.s.s2, 0], [c === cab ? c.s.s1 + 0.001 : c.s.s3, 0], [sB, 0]], 0.03).map((q) => q[0]);
    for (const [v, r] of [[BANDE, 0.007], [CABINE.bas + 0.012, 0.012]]) cote.push(...k.tube(S.map((s) => c.ecarter(c.f, 0.001, -1)(s, /** @type {number} */ (v))), { material: 'paint_chromes', radius: /** @type {number} */ (r), segments: Math.ceil(S.length * 0.6), radial: 5 }));
  }
  // Rivets : arêtes de la couchette, haut de la cabine.
  const nLit = (/** @type {number} */ s, /** @type {number} */ v) => normale(lit.f, s, v, -1);
  const riv = (/** @type {typeof cab} */ c, /** @type {number} */ s, /** @type {number} */ v, /** @type {string} */ m) => rivet(c.f(s, v), normale(c.f, s, v, -1), m, 0.0052);
  for (let i = 0; i < 12; i += 1) {
    const v = 1.32 + i * 0.084;
    for (const x of [-0.075, -0.77]) cote.push(...riv(lit, lit.flanc(x), v, 'paint_cabine'));
    cote.push(...riv(lit, lit.s.s3 + 0.05, v, 'paint_cabine'));
  }
  for (let i = 0; i < 11; i += 1) cote.push(...riv(lit, lit.flanc(-0.075 - i * 0.0695), 2.325, 'paint_cabine'));
  for (let i = 0; i < 13; i += 1) cote.push(...riv(cab, cab.flanc(0.98 - i * 0.074), 2.132, 'paint_cabine'));
  // Trappe de couchette, sous le hublot.
  const trappe = semer(k.roundedRect(0.5, 0.24, 0.035, 5).map(([u, v]) => /** @type {P2} */ ([u + lit.flanc(-0.44), v + 1.42])), 0.05, true);
  cote.push(
    ...ruban(lit.f, trappe, 'black', { sens: -1, ferme: true, large: 0.006 }),
    ...k.orient([...k.lathe([[0.026, 0], [0.026, 0.004], [0.02, 0.006], [0, 0.003]], { material: 'chrome', segments: 24 }), ...k.roundedExtrude(k.roundedRect(0.034, 0.009, 0.004, 2), { material: 'chrome', depth: 0.02, bevel: 0.002 })], { position: lit.f(lit.flanc(-0.25), 1.42), normal: nLit(lit.flanc(-0.25), 1.42), up: [0, 1, 0] }),
  );
  // Dos de la couchette : joint vertical, barre de maintien, projecteur de travail.
  cote.push(
    ...k.rod([-0.862, 1.0, 0.3], [-0.862, 2.28, 0.3], 0.006, { material: 'paint_cabine', radial: 8 }),
    ...k.tube([[-0.85, 1.35, 0.62], [-0.91, 1.37, 0.62], [-0.915, 1.7, 0.62], [-0.91, 1.95, 0.62], [-0.84, 1.97, 0.62]], { material: 'chrome', radius: 0.011, segments: 18, radial: 8 }),
  );
  // Feux de gabarit : bas de caisse, et bord du toit de la couchette.
  for (const x of [0.82, 0.3]) cote.push(...gabarit([x, 0.948, 0.922], [0, 0, 1]));
  for (const x of [-0.13, -0.44, -0.75]) cote.push(...gabarit([x, 0.948, 0.922], [0, 0, 1]), ...gabarit(lit.f(lit.flanc(x), 2.37), nLit(lit.flanc(x), 2.37)));

  // Rétroviseurs sur pattes : deux bras en C, un grand miroir, un petit rond dessous.
  const tete = /** @type {P3} */ ([1.02, 1.82, 1.075]);
  cote.push(
    ...k.tube([surCab(0.97, 1.5), [1.0, 1.52, 1.0], [1.03, 1.58, 1.085], [1.035, 1.82, 1.09], [1.03, 2.05, 1.075], [0.99, 2.085, 0.98], cab.f(cab.flanc(0.97), 2.085)], { material: 'chrome', radius: 0.0095, segments: 34, radial: 8 }),
    ...k.orient([
      ...k.roundedExtrude(k.roundedRect(0.165, 0.33, 0.035, 6), { material: 'paint_chromes', depth: 0.045, bevel: 0.016, bevelSegments: 3 }),
      ...a(k.roundedExtrude(k.roundedRect(0.142, 0.305, 0.028, 5), { material: 'alu', depth: 0.004, bevel: 0.001 }), [0, 0, 0.0225]),
    ], { position: tete, normal: [-1, 0, -0.12], up: [0, 1, 0] }),
    ...k.orient([...k.lathe([[0, -0.03], [0.05, -0.02], [0.066, 0.002], [0.062, 0.008], [0.058, 0.004]], { material: 'paint_chromes', segments: 32 }), ...k.lathe([[0.059, 0.003], [0, 0.007]], { material: 'alu', segments: 32 })], { position: [1.02, 1.575, 1.085], normal: [-1, 0, -0.12], up: [0, 1, 0] }),
  );

  /** @type {Parts} */
  const p = k.symmetric(cote);
  // Milieu du pare-brise, essuie-glaces au repos (couchés au bas de la glace, hors du regard), plancher sous la cabine, feux du bord de toit.
  const mil = (/** @type {number} */ v) => cab.f(0, v);
  p.push(...k.tube([mil(1.56), mil(1.8), mil(2.115)], { material: 'chrome', radius: 0.0125, segments: 4, radial: 10 }));
  for (const s of [-1, 1]) {
    const q = (/** @type {number} */ u, /** @type {number} */ v, /** @type {number} */ d) => { const r = cab.ecarter(cab.f, d, -1)(u, v); return /** @type {P3} */ ([r[0], r[1], s * r[2]]); };
    p.push(...k.lathe([[0.014, 0], [0.012, 0.02], [0, 0.022]], { material: 'black', segments: 14 }).flatMap((g) => k.orient([g], { position: q(0.62, 1.555, 0), normal: [1, 0.3, 0] })));
    p.push(...k.rod(q(0.62, 1.555, 0.02), q(0.34, 1.602, 0.022), 0.005, { material: 'black', radial: 8 }), ...k.rod(q(0.1, 1.603, 0.014), q(0.56, 1.594, 0.014), 0.006, { material: 'rubber', radial: 8 }));
  }
  p.push(
    ...boite('black', [1.06, 0.03, 1.76], [0.53, 0.895, 0], 0.004),
    ...boite('black', [0.78, 0.03, 1.76], [-0.44, 0.895, 0], 0.004),
    // Projecteur de travail au dos.
    ...k.orient([...k.lathe([[0, -0.06], [0.05, -0.045], [0.068, 0], [0.07, 0.01], [0.062, 0.012]], { material: 'chrome', segments: 32 })], { position: [-0.93, 2.12, 0], normal: [-1, -0.35, 0] }),
    ...k.orient(k.lathe([[0.06, 0.006], [0, 0.012]], { material: 'alu', segments: 32 }), { position: [-0.93, 2.12, 0], normal: [-1, -0.35, 0] }),
    ...klaxons(k),
  );
  return { cab, lit, pieces: p, surCab, nCab };
}

/** Bas des doublures : sous le plancher de l'habitacle. */
const PLANCHER_BAS = 0.905;

/** Deux longues trompes chromées sur le toit de la cabine. @param {Kit} k @returns {Parts} */
function klaxons(k) {
  /** @type {Parts} */
  const p = [];
  for (const [z, l] of /** @type {const} */ ([[0.56, 0.62], [0.42, 0.5]])) {
    const x = 0.2;
    p.push(...k.place([
      ...k.lathe([[0, 0], [0.03, 0], [0.036, 0.012], [0.036, 0.04], [0.03, 0.05], [0.013, 0.06], [0.0155, l * 0.5], [0.022, l * 0.8], [0.036, l * 0.93], [0.062, l], [0.065, l + 0.002], [0.062, l + 0.004], [0.034, l * 0.935], [0.018, l * 0.8], [0, l * 0.7]], { material: 'chrome', axis: 'x', segments: 22 }),
      ...[0.1, l * 0.72].flatMap((d) => k.rod([d, -0.075, 0], [d, 0, 0], 0.009, { material: 'chrome', radial: 10 })),
    ], { position: [x, 2.345, z] }));
  }
  return k.symmetric(p);
}
