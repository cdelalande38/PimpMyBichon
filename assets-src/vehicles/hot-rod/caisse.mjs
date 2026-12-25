// @ts-check
// La caisse du hot rod : une cuve en forme de tonneau (loft le long de la voiture) et un pavillon rabaissé,
// décrit par son contour vu de dessus à chaque hauteur (surface percée des vitres, surfaces.mjs). Les
// mêmes formules placent tout ce qui touche la tôle : joints, charnières, poignées, joncs, feux.

import { ecarter, entre, grille, normale, ouverture, peau, plein, ruban, semer } from './surfaces.mjs';

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number]} P2 */
/** @typedef {[number, number, number]} P3 */

/** Cloison (derrière le moteur) et bout du coffre. */
export const CLOISON = 0.46;
export const DOS = -1.93;
/** Pavillon : pied et haut du pare-brise, pied et haut de la lunette, haut des vitres, toit. */
const PAV = /** @type {const} */ ({ av0: 0.2, av1: 0.13, ar0: -0.96, ar1: -0.85, rav: 0.085, rar: 0.22, rentre: 0.08, vitres: 1.285, toit: 1.41 });
/** Hauteur nominale de la bande des vitres : l'unité du second paramètre du pavillon. */
const BANDE = 0.275;
/** Couvercle du coffre, vu de dessus. */
const COFFRE = /** @type {const} */ ({ x0: -1.8, x1: -1.03, z: 0.335, r: 0.075 });
export const PORTE = /** @type {const} */ ({ x0: -0.63, x1: 0.16, bas: 0.262 });
/** Moulure de passage de roue, en relief sur le flanc (rayon de son axe, rayon du boudin). */
export const ARCHE = /** @type {const} */ ({ x: -1.375, y: 0.38, r: 0.432, tube: 0.014 });
const VIDE = 'paint_vide';
const CAISSE = 'paint_carrosserie';

/** @param {Kit} k */
export function caisse(k) {
  const largeur = k.smoothCurve([[-1.93, 0.44], [-1.82, 0.494], [-1.7, 0.51], [-1.4, 0.512], [-1.1, 0.512], [-0.96, 0.518], [-0.8, 0.553], [-0.6, 0.592], [-0.4, 0.615], [-0.2, 0.618], [0, 0.6], [0.2, 0.556], [0.35, 0.51], [0.46, 0.47]]);
  const ceinture = k.smoothCurve([[-1.93, 0.69], [-1.82, 0.745], [-1.68, 0.8], [-1.5, 0.855], [-1.3, 0.897], [-1.1, 0.928], [-0.9, 0.95], [-0.6, 0.96], [0, 0.96], [0.2, 0.952], [0.35, 0.934], [0.46, 0.91]]);
  const bombes = k.smoothCurve([[-1.93, 0.05], [-1.5, 0.07], [-1.1, 0.055], [-0.9, 0.035], [-0.6, 0.03], [0, 0.031], [0.2, 0.037], [0.46, 0.055]]);
  const dessous = k.smoothCurve([[-1.93, 0.5], [-1.7, 0.5], [-1.45, 0.53], [-1.2, 0.5], [-1.04, 0.37], [-0.92, 0.185], [-0.8, 0.14], [0.46, 0.14]]);
  const epaules = k.smoothCurve([[-1.93, 0.1], [-1.72, 0.085], [-1.5, 0.062], [-1.25, 0.058], [-0.92, 0.05], [0.2, 0.05], [0.46, 0.085]]);

  /** @param {number} x */
  const cotes = (x) => {
    const w = largeur(x) - k.endInset(x, DOS, 0.14) - k.endInset(x, CLOISON, 0.018);
    const bord = ceinture(x) - k.endInset(x, DOS, 0.085) - k.endInset(x, CLOISON, 0.018);
    const bas = dessous(x) + k.endInset(x, DOS, 0.035) + k.endInset(x, CLOISON, 0.018);
    const rh = Math.min(epaules(x), (bord - bas) * 0.45);
    const rb = Math.min(0.05, (bord - bas) * 0.25);
    const ym = Math.min(0.7, bas + 0.55 * (bord - rh - bas));
    const creux = 0.075 * Math.min(1, (ym - bas) / 0.5) ** 3;
    // Le haut du flanc rentre de 2 cm ; presque droit au passage de roue, où la moulure doit rester à plat.
    const rentre = Math.min(0.02, Math.max(0.004, 0.004 + (x + 1) * 0.08));
    const ze = w - rentre - rh;
    const bombe = bombes(x);
    const pente = Math.atan((2 * bombe) / ze);
    return { w, bord, bas, rh, rb, ym, creux, rentre, ze, bombe, pente, zE: ze + rh * Math.sin(pente), yE: bord - rh + rh * Math.cos(pente) };
  };
  /** Demi-largeur du flanc au point (x, y). @param {number} x @param {number} y */
  const flanc = (x, y) => {
    const c = cotes(x);
    return y < c.ym ? c.w - c.creux * ((c.ym - y) / (c.ym - c.bas)) ** 2 : c.w - c.rentre * ((y - c.ym) / Math.max(1e-6, c.bord - c.rh - c.ym)) ** 2;
  };
  /** Hauteur du dessus au point (x, z). @param {number} x @param {number} z */
  const dessus = (x, z) => {
    const c = cotes(x);
    const a = Math.abs(z);
    if (a <= c.zE) return c.yE + c.bombe * (1 - (a / c.zE) ** 2);
    return c.bord - c.rh + Math.sqrt(Math.max(0, c.rh ** 2 - (a - c.ze) ** 2));
  };
  /** Demi-largeur du trou du coffre dans la section. @param {{ zE: number }} c */
  const bordCoffre = (c) => Math.min(COFFRE.z, c.zE - 0.03);
  /** Demi-largeur de l'ouverture sous le pavillon : son pied, coins arrondis compris, moins une marge (0 : tôle pleine). @param {number} x */
  const sousPavillon = (x) => {
    const [av, ar] = [PAV.av0 - 0.014, PAV.ar0 + 0.014];
    if (x > av || x < ar) return 0;
    const [r, d] = x > av - PAV.rav ? [PAV.rav, x - av + PAV.rav] : x < ar + PAV.rar ? [PAV.rar, ar + PAV.rar - x] : [0, 0];
    return cotes(x).zE - 0.014 - (r - Math.sqrt(Math.max(0, r * r - d * d)));
  };
  /** Moitié droite de la section, du dessous au dessus. @param {number} x @returns {P2[]} */
  const moitie = (x) => {
    const c = cotes(x);
    const y0 = c.bas + c.rb * (1 - Math.sin(0.25));
    const z0 = flanc(x, y0);
    const cz = z0 - c.rb * Math.cos(0.25);
    /** @type {P2[]} */
    const pts = [...k.segment([0, c.bas], [cz, c.bas], 2), ...k.arc(cz, c.bas + c.rb, c.rb, -90, (-0.25 * 180) / Math.PI, 4)];
    const y1 = c.bord - c.rh;
    for (let i = 1; i <= 9; i += 1) {
      const y = y0 + ((y1 - y0) * i) / 9;
      pts.push([flanc(x, y), y]);
    }
    pts.push(...k.arc(c.ze, y1, c.rh, 0, 90 - (c.pente * 180) / Math.PI, 6).slice(1));
    // Le premier point suit le bord de l'ouverture : les coins du pavillon sont arrondis.
    const zo = sousPavillon(x) || c.zE - 0.014;
    const zl = Math.min(bordCoffre(c), zo * 0.9);
    for (const z of [zo, (zo + zl) / 2, zl, zl * 0.8, zl * 0.6, zl * 0.4, zl * 0.2, 0]) pts.push([z, dessus(x, z)]);
    return pts;
  };

  // --- Pavillon : point au tour s (0 : milieu du pare-brise, TOUR : milieu de la lunette), hauteur v ------------------
  const demi = (/** @type {number} */ x, /** @type {number} */ t) => cotes(x).zE - 0.002 - PAV.rentre * t;
  const bouts = (/** @type {number} */ t) => ({ av: PAV.av0 + (PAV.av1 - PAV.av0) * t, ar: PAV.ar0 + (PAV.ar1 - PAV.ar0) * t });
  const mi = bouts(0.5);
  const L = [demi(mi.av, 0.5) - PAV.rav, PAV.rav * 1.571, mi.av - PAV.rav - (mi.ar + PAV.rar), PAV.rar * 1.571, demi(mi.ar, 0.5) - PAV.rar];
  /** @type {number[]} */
  const S = [0];
  for (const l of L) S.push(k.at(S, S.length - 1) + l);
  const TOUR = k.at(S, 5);
  /** Contour vu de dessus. @param {number} s @param {number} t part de la hauteur des vitres @returns {P2} [x, z] */
  const contour = (s, t) => {
    if (s < 0) {
      const [x, z] = contour(-s, t);
      return [x, -z];
    }
    if (s > TOUR) {
      const [x, z] = contour(2 * TOUR - s, t);
      return [x, -z];
    }
    const { av, ar } = bouts(t);
    let i = 0;
    while (i < 4 && s > k.at(S, i + 1)) i += 1;
    const f = (s - k.at(S, i)) / k.at(L, i);
    if (i === 0) return [av, f * (demi(av, t) - PAV.rav)];
    if (i === 1) {
      const a = (f * Math.PI) / 2;
      const x = av - PAV.rav * (1 - Math.cos(a));
      return [x, demi(x, t) - PAV.rav * (1 - Math.sin(a))];
    }
    if (i === 2) {
      const x = av - PAV.rav + (ar + PAV.rar - (av - PAV.rav)) * f;
      return [x, demi(x, t)];
    }
    if (i === 3) {
      const a = (f * Math.PI) / 2;
      const x = ar + PAV.rar * (1 - Math.sin(a));
      return [x, demi(x, t) - PAV.rar * (1 - Math.cos(a))];
    }
    return [ar, (1 - f) * (demi(ar, t) - PAV.rar)];
  };
  const hautVitres = (/** @type {number} */ x) => PAV.vitres - 0.045 * (Math.max(0, -0.3 - x) / 0.6) ** 2;
  /** @type {import('./surfaces.mjs').Surface} */
  const pavillon = (s, v) => {
    const t = v / BANDE;
    const [x0, z0] = contour(s, 0);
    const [x, z] = contour(s, t);
    const [x1] = contour(s, 1);
    const y0 = dessus(x0, z0) - 0.004;
    return [x, y0 + (hautVitres(x1) - y0) * t, z];
  };
  const MILIEU = -0.33;
  /** Toit : le tour des vitres rentré vers le milieu, en dôme plat. @type {import('./surfaces.mjs').Surface} */
  const toit = (s, q) => {
    const a = (Math.min(1, Math.max(0, q)) * Math.PI) / 2;
    const n = 2.5;
    const h = Math.sin(a) ** (2 / n);
    const r = Math.max(0, Math.cos(a)) ** (2 / n) - 0.05 * h * (1 - h);
    const [x, y, z] = pavillon(s, BANDE);
    return [MILIEU + (x - MILIEU) * r, PAV.vitres + (y - PAV.vitres) * r + (PAV.toit - PAV.vitres) * h, z * r];
  };

  // --- Panneaux et vitres du pavillon -----------------------------------------------------------------------
  const montant = k.at(S, 1) + k.at(L, 1) / 2;
  const cote0 = k.at(S, 2);
  /** Tour s d'une abscisse du côté, à mi-hauteur. @param {number} x */
  const tourDe = (x) => cote0 + mi.av - PAV.rav - x;
  const arriere = k.at(S, 3) + k.at(L, 3) * 0.45;
  const portes = { u: /** @type {P2} */ ([cote0 + 0.012, tourDe(-0.585)]), v: /** @type {P2} */ ([0.02, 0.258]), r: 0.032 };
  const VITRES = [
    { trou: { u: /** @type {P2} */ ([0.009, k.at(S, 1) + 0.004]), v: /** @type {P2} */ ([0.017, 0.264]), r: 0.026 }, bord: { u: /** @type {P2} */ ([0, montant]), v: /** @type {P2} */ ([0, BANDE]) }, miroir: true, jonc: 0.0065 },
    { trou: portes, bord: { u: /** @type {P2} */ ([montant, tourDe(-0.645)]), v: /** @type {P2} */ ([0, BANDE]) }, miroir: true, jonc: 0.005 },
    { trou: { u: /** @type {P2} */ ([TOUR - 0.235, TOUR + 0.235]), v: /** @type {P2} */ ([0.062, 0.215]), r: 0.05 }, bord: { u: /** @type {P2} */ ([arriere, 2 * TOUR - arriere]), v: /** @type {P2} */ ([0, BANDE]) }, miroir: false, jonc: 0.005 },
  ];
  const DEDANS = -0.028;

  /** @returns {Parts} */
  const haut = () => {
    /** @type {Parts} */
    const p = [];
    const interieur = ecarter(pavillon, DEDANS, -1);
    const verre = ecarter(pavillon, -0.009, -1);
    for (const { trou, bord, miroir, jonc } of VITRES) {
      const { dedans, dehors } = ouverture(trou, bord, 0.03, 8);
      const rangs = entre(dehors, dedans, 5);
      /** @type {Parts} */
      const q = [
        ...peau(pavillon, rangs, CAISSE, { sens: -1, ferme: true }),
        ...peau(interieur, entre(dehors, dedans, 2), 'black', { ferme: true }),
        ...peau(verre, plein(dedans, 3), 'glass', { sens: -1, ferme: true }),
      ];
      // Tableau : du bord de tôle à la garniture.
      const n = dedans.length;
      const bords = dedans.flatMap(([u, v]) => [pavillon(u, v), interieur(u, v)]);
      const g = k.tube(dedans.map(([u, v]) => ecarter(pavillon, 0.001, -1)(u, v)), { material: 'chrome', radius: jonc, closed: true, segments: Math.round(n * 1.2), radial: 5 });
      q.push(...g, ...bande(k, bords, n));
      p.push(...(miroir ? k.symmetric(q) : q));
    }
    // Panneau plein derrière la portière.
    const custode = grille([tourDe(-0.645), 0], [arriere, BANDE], 14, 8);
    p.push(...k.symmetric([...peau(pavillon, custode, CAISSE, { sens: -1 }), ...peau(interieur, grille([tourDe(-0.645), 0], [arriere, BANDE], 7, 3), 'black')]));
    // Toit et ciel.
    const nq = 15;
    const rangs = Array.from({ length: nq + 1 }, (_, j) => Array.from({ length: 108 }, (_, i) => /** @type {P2} */ ([-TOUR + (2 * TOUR * i) / 108, Math.min(0.9999, j / nq)])));
    p.push(...peau(toit, rangs, 'paint_toit', { sens: -1, ferme: true }));
    p.push(...peau((s, q) => { const [x, y, z] = toit(s, q); return [MILIEU + (x - MILIEU) * 0.945, y - 0.014, z * 0.945]; }, rangs.map((r) => r.filter((_, i) => i % 3 === 0)), 'black', { ferme: true }));
    // Gouttière (bord du toit) et moulure de ceinture au pied du pavillon.
    const tour = (/** @type {number} */ v, /** @type {number} */ d) => Array.from({ length: 170 }, (_, i) => ecarter(pavillon, d, -1)(-TOUR + (2 * TOUR * i) / 170, v));
    p.push(...k.tube(tour(BANDE, 0.001), { material: 'paint_joncs', radius: 0.0055, closed: true, segments: 150, radial: 5 }));
    p.push(...k.tube(tour(0.001, 0.002), { material: CAISSE, radius: 0.009, closed: true, segments: 150, radial: 6 }));
    // Montant central du pare-brise.
    p.push(...k.rod(ecarter(pavillon, 0.002, -1)(0, 0.012), ecarter(pavillon, 0.002, -1)(0, BANDE - 0.012), 0.009, { material: 'chrome', radial: 14 }));
    // Joint de portière autour de la vitre.
    const [a, b] = [portes.u[0] - 0.018, portes.u[1] + 0.02];
    const joint = semer([[a, 0.006], [a, 0.256], [a + 0.012, 0.268], [b - 0.012, 0.268], [b, 0.256], [b, 0.006]], 0.02);
    p.push(...k.symmetric(ruban(pavillon, joint, 'black', { sens: -1, large: 0.004 })));
    return p;
  };

  // --- Cuve, coffre, joints --------------------------------------------------------------------------------------
  /** @type {import('./surfaces.mjs').Surface} */
  const surFlanc = (x, y) => [x, y, flanc(x, y)];
  /** @type {import('./surfaces.mjs').Surface} */
  const surDessus = (x, z) => [x, dessus(x, z), z];
  /** @returns {Parts} */
  const cuve = () => {
    /** @type {Parts} */
    const p = [];
    const serre = [PAV.av0 - 0.014, PAV.av0 - 0.03, PAV.ar0 + 0.014, PAV.ar0 + 0.03, PAV.ar0 + 0.06, COFFRE.x0, COFFRE.x1];
    p.push(
      ...k
        .loft({
          sectionAt: (x) => k.mirrorSection(moitie(x)),
          xs: k.sampleX(DOS, CLOISON, { step: 0.048, endZone: 0.15, endCount: 10, breaks: serre }),
          crease: 60,
          material: (f) => {
            if (f.cap) return CAISSE;
            const c = cotes(f.x);
            if (f.ny < -0.75) return 'black';
            if (f.y > c.bord - c.rh && f.ny > 0.3) {
              const a = Math.abs(f.z);
              if (f.x > COFFRE.x0 && f.x < COFFRE.x1 && a < bordCoffre(c)) return VIDE;
              if (a < sousPavillon(f.x)) return VIDE;
            }
            return CAISSE;
          },
        })
        .filter((q) => q.material !== VIDE),
    );
    // Coffre : le pourtour, le couvercle, son joint.
    const { dedans, dehors } = ouverture({ u: [COFFRE.x0 + 0.03, COFFRE.x1 - 0.015], v: [-COFFRE.z + 0.02, COFFRE.z - 0.02], r: COFFRE.r }, { u: [COFFRE.x0, COFFRE.x1], v: [-COFFRE.z, COFFRE.z] }, 0.03, 8);
    p.push(...peau(surDessus, entre(dehors, dedans, 2), CAISSE, { sens: -1, ferme: true }), ...peau(surDessus, plein(dedans, 8), 'paint_coffre', { sens: -1, ferme: true }));
    p.push(...ruban(surDessus, dedans, 'black', { sens: -1, ferme: true, large: 0.006 }));
    // Portières : le joint descend de la ceinture, tourne en bas, remonte ; puis il passe l'épaule.
    const { x0, x1, bas } = PORTE;
    const r = 0.05;
    const hautFlanc = (/** @type {number} */ x) => cotes(x).bord - cotes(x).rh;
    /** @type {P2[]} */
    const bord = [[x1, hautFlanc(x1)], ...k.arc(x1 - r, bas + r, r, 0, -90, 8), ...k.arc(x0 + r, bas + r, r, -90, -180, 8), [x0, hautFlanc(x0)]];
    const joints = ruban(surFlanc, semer(bord, 0.02), 'black');
    for (const x of [x0, x1]) joints.push(...ruban(surDessus, semer([[x, cotes(x).ze + cotes(x).rh * 0.97], [x, cotes(x).zE]], 0.006), 'black', { sens: -1 }));
    p.push(...k.symmetric(joints));
    // Moulure de passage de roue et filet de flanc.
    /** @type {P3[]} */
    const arche = [];
    for (let i = 0; i <= 40; i += 1) {
      const a = ((16 + (148 * i) / 40) * Math.PI) / 180;
      const [x, y] = [ARCHE.x + ARCHE.r * Math.cos(a), ARCHE.y + ARCHE.r * Math.sin(a)];
      arche.push([x, y, flanc(x, y) + 0.006]);
    }
    p.push(...k.symmetric(k.tube(arche, { material: CAISSE, radius: ARCHE.tube, segments: 54, radial: 7 })));
    return p;
  };

  /** Abscisse de la tôle de l'arrière au point (y, z). @param {number} y @param {number} z */
  const dos = (y, z) => {
    let [a, b] = [DOS, -1.4];
    for (let i = 0; i < 40; i += 1) {
      const m = (a + b) / 2;
      const dedans = y < dessus(m, z) && Math.abs(z) < flanc(m, Math.min(y, cotes(m).bord - cotes(m).rh)) && y > cotes(m).bas;
      if (dedans) b = m;
      else a = m;
    }
    return b;
  };
  const n = {
    flanc: (/** @type {number} */ x, /** @type {number} */ y) => normale(surFlanc, x, y),
    dessus: (/** @type {number} */ x, /** @type {number} */ z) => normale(surDessus, x, z, -1),
  };
  return { cuve, haut, cotes, flanc, dessus, dos, normale: n, pavillon: ecarter(pavillon, 0.002, -1), contour, TOUR, BANDE, tourDe, demi };
}

/** Bande noire entre deux contours fermés (points alternés dehors, dedans), visible de l'intérieur du trou. @param {Kit} k @param {P3[]} pts @param {number} n @returns {Parts} */
function bande(k, pts, n) {
  const f = (/** @type {number} */ i, /** @type {number} */ j) => k.at(pts, 2 * (((i % n) + n) % n) + j);
  // Surface réglée entre les deux contours : paramètre entier le long du bord, interpolé pour les normales.
  /** @type {import('./surfaces.mjs').Surface} */
  const s = (u, v) => {
    const i = Math.floor(u);
    const [a, b, c, d] = [f(i, 0), f(i + 1, 0), f(i, 1), f(i + 1, 1)];
    const t = u - i;
    return /** @type {P3} */ ([0, 1, 2].map((x) => (k.at(a, x) * (1 - t) + k.at(b, x) * t) * (1 - v) + (k.at(c, x) * (1 - t) + k.at(d, x) * t) * v));
  };
  const rang = (/** @type {number} */ v) => Array.from({ length: n }, (_, i) => /** @type {P2} */ ([i, v]));
  const envers = peau(s, [rang(0), rang(1)], 'black', { ferme: true });
  return envers.map((q) => ({ material: q.material, geometry: k.doubleSided(q.geometry) }));
}
