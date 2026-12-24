// @ts-check
// Route sur un rempart (carte.json, « rempart ») : la chaussée court au sommet d'un mur de pierre, entre deux
// parapets crénelés de brique, le long d'une crête, et passe sous des tours de guet.
//
// - `coucherRelief` : une vraie muraille a des escaliers à 40 %. Le profil est ramené à la pente voulue et la crête
//   entière monte ou descend avec lui (déplacement doux du relief, effacé en `portee` mètres) : le mur garde sa hauteur
//   au-dessus du sol et les versants leur forme.
// - `placerTours`, `preparerRempart` : tours, parapets, merlons, faces du mur, en rôle « pierre » (volumes.mjs), et les
//   lanternes posées dessus. Tout suit les profils de la route : aucun jour entre la chaussée et le parapet.
// - `rempartLointain` : le ruban simplifié, dans le maillage du relief lointain, caché par les crêtes comme lui.

import { hasard } from './geom2d.mjs';
import { pan, pavillon } from './pavillons.mjs';
import { lisserSerie } from './trace.mjs';

/** @typedef {import('./volumes.mjs').Volumes} Volumes */
/** @typedef {{ i: number, s: number, p: number[], n: number[], hw: number, e: number, y: number, ye: number }} Profil */
/** @typedef {{ s: number, genre: 'creneaux' | 'pavillon' | 'ruine' }} Tour abscisse du milieu, m */

export const REMPART = Object.freeze({
  /** Caniveau entre la chaussée et le parapet, m. */
  caniveau: 0.35,
  /** Parapet : épaisseur, hauteur pleine, hauteur au sommet des merlons, m. */
  epais: 0.55,
  plein: 0.85,
  haut: 1.65,
  /** Pas des merlons et longueur d'un merlon, m. */
  pas: 2.6,
  merlon: 1.75,
  /** Tours : demi-longueur le long de la route, débord au-delà du parapet, hauteurs au-dessus de la chaussée, m. */
  tour: { demi: 5.5, debord: 1.8, naissance: 3.95, fleche: 1.9, arche: 6.9, etages: 6.6 },
  /** Un merlon sur `lanterne` porte une lanterne, m après m : 13 m sur chaque parapet, en quinconce. */
  lanterne: 5,
});

const TEINTES = { granit: '#b8ae9e', cordon: '#c9bfab', brique: '#b0a591', herbu: '#8f8f70', chaperon: '#bdb39f', ruine: '#a2967f' };

/**
 * Altitudes adoucies à une pente donnée : la moyenne des deux enveloppes de pente (au plus près du relevé dans les deux
 * sens), sommets et creux arrondis.
 * @param {number[]} h altitudes @param {number[]} s abscisses, m @param {number} pente @param {number} arrondi écart type du lissage, en points
 * @returns {number[]}
 */
export function profilRoulant(h, s, pente, arrondi) {
  const n = h.length;
  const [haut, bas] = [Float64Array.from(h), Float64Array.from(h)];
  const pas = (/** @type {number} */ i) => pente * Math.abs((s[i + 1] ?? 0) - (s[i] ?? 0));
  for (let i = 1; i < n; i += 1) {
    haut[i] = Math.max(haut[i] ?? 0, (haut[i - 1] ?? 0) - pas(i - 1));
    bas[i] = Math.min(bas[i] ?? 0, (bas[i - 1] ?? 0) + pas(i - 1));
  }
  for (let i = n - 2; i >= 0; i -= 1) {
    haut[i] = Math.max(haut[i] ?? 0, (haut[i + 1] ?? 0) - pas(i));
    bas[i] = Math.min(bas[i] ?? 0, (bas[i + 1] ?? 0) + pas(i));
  }
  const y = [...lisserSerie(Array.from(haut, (v, i) => (v + (bas[i] ?? 0)) / 2), arrondi)];
  // Le lissage compte en points : là où un virage adouci les serre, la pente remonte un peu.
  return arrondi > 20 ? profilRoulant(y, s, pente, arrondi / 4) : y;
}

/**
 * Couche le relief de donnees.json (grilles du couloir et du lointain, en place) sur un profil roulant et rend
 * l'altitude de la chaussée en chaque point de l'axe.
 * @param {any} d donnees.json @param {ArrayLike<number>} xs @param {ArrayLike<number>} zs axe, un point par mètre environ
 * @param {(x: number, z: number) => number} sol relief relevé
 * @param {{ hauteur: number, pente: number, arrondi: number, portee: number }} o
 */
export function coucherRelief(d, xs, zs, sol, o) {
  const n = xs.length;
  const s = [0];
  for (let i = 1; i < n; i += 1) s.push((s[i - 1] ?? 0) + Math.hypot((xs[i] ?? 0) - (xs[i - 1] ?? 0), (zs[i] ?? 0) - (zs[i - 1] ?? 0)));
  const h = [...lisserSerie(Array.from(xs, (x, i) => sol(x, zs[i] ?? 0)), 15)];
  const crete = profilRoulant(h, s, o.pente, o.arrondi);
  /** Déplacements : x, z, m. @type {number[][]} */
  const noeuds = [];
  for (let i = 0; i < n; i += 12) noeuds.push([xs[i] ?? 0, zs[i] ?? 0, (crete[i] ?? 0) - (h[i] ?? 0)]);
  /** @param {number} x @param {number} z */
  const deplacement = (x, z) => {
    let [somme, poids, pres] = [0, 0, Infinity];
    for (const [a = 0, b = 0, v = 0] of noeuds) {
      const q = (a - x) ** 2 + (b - z) ** 2;
      const w = 1 / (q + 225) ** 2;
      somme += w * v;
      poids += w;
      if (q < pres) pres = q;
    }
    const t = Math.min(1, Math.sqrt(pres) / o.portee);
    return (somme / poids) * (1 - t * t * (3 - 2 * t));
  };
  let k = 0;
  const { couloir, lointain } = d;
  for (const [j, i0, nb] of couloir.suites) for (let t = 0; t < nb; t += 1, k += 1) couloir.dm[k] += Math.round(10 * deplacement((i0 + t) * couloir.pas, j * couloir.pas));
  for (const g of [lointain.proche, lointain.loin])
    for (let j = 0; j < g.nz; j += 1) for (let i = 0; i < g.nx; i += 1) g.dm[j * g.nx + i] += Math.round(10 * deplacement((g.i0 + i) * g.pas, (g.j0 + j) * g.pas));
  return { ys: crete.map((v) => v + o.hauteur), deplacement: Math.max(...noeuds.map((v) => Math.abs(v[2] ?? 0))) };
}

/**
 * Terrain au pied du mur, à `dk` mètres du parapet : au moins `hauteur` sous la chaussée, le versant restant sous le
 * regard, et 25 m au plus. @param {number} dk @param {number} y chaussée @param {number} naturel @param {number} hauteur
 */
export const piedDuMur = (dk, y, naturel, hauteur) => Math.max(y - 25 - dk, Math.min(y - hauteur + 0.22 * dk, naturel));

/**
 * Tours de guet : une tous les `pas` mètres environ, chacune au point le plus droit de sa fenêtre.
 * @param {ArrayLike<number>} R rayon en plan par point du rail @param {number} step
 * @param {{ pas: number, marge: number, ruines?: number[], pavillons?: number }} o marge : aux deux bouts ; ruines : rangs ; pavillons : une tour sur tant
 * @returns {Tour[]}
 */
export function placerTours(R, step, o) {
  const fin = (R.length - 1) * step;
  const demi = Math.round(24 / step);
  /** @type {Tour[]} */
  const out = [];
  for (let s = o.marge; s < fin - o.marge; s += o.pas) {
    let meilleur = { c: Infinity, i: 0 };
    for (let i = Math.round((s - o.pas * 0.28) / step); i * step <= s + o.pas * 0.28; i += 2) {
      if (i < demi || i > R.length - 1 - demi) continue;
      let c = 0;
      for (let k = -demi; k <= demi; k += 1) c = Math.max(c, 1 / (R[i + k] ?? Infinity));
      // À droiture égale, au plus près du pas régulier.
      c += Math.abs(i * step - s) * 1e-6;
      if (c < meilleur.c) meilleur = { c, i };
    }
    const rang = out.length;
    out.push({ s: meilleur.i * step, genre: o.ruines?.includes(rang) ? 'ruine' : o.pavillons && rang % o.pavillons === 1 ? 'pavillon' : 'creneaux' });
  }
  return out;
}

/**
 * Tour de guet à cheval sur la route : arche, deux étages de fenêtres, terrasse crénelée ou pavillon. `porte` : passage
 * fermé par deux vantaux, au bout du parcours.
 * @param {Volumes} m @param {(a: number, b: number, y: number) => number[]} P repère de la tour (a le long de la marche, b à droite)
 * @param {{ y: number, pente: number, passage: number, demi: number, bas: number, genre: Tour['genre'], porte?: boolean }} o
 */
export function tourDeGuet(m, P, o) {
  const T = REMPART.tour;
  const a = T.demi;
  const { passage: w, demi: b } = o;
  const [p0 = 0, , r0 = 0] = P(0, 0, 0);
  const dir = (/** @type {number} */ u, /** @type {number} */ v) => {
    const [x = 0, , z = 0] = P(u, v, 0);
    return [x - p0, 0, z - r0];
  };
  /** Mur vertical de (a0, b0) à (a1, b1). @param {number[]} q a0, b0, a1, b1 @param {number} y0 @param {number} y1 @param {number[]} vers @param {[number, number]} [baies] travées, étages */
  const mur = ([a0 = 0, b0 = 0, a1 = 0, b1 = 0], y0, y1, vers, baies) => {
    const [L, H] = baies ?? [Math.hypot(a1 - a0, b1 - b0), y1 - y0];
    pan(m, [[...P(a0, b0, y0), 0, 0], [...P(a1, b1, y0), L, 0], [...P(a1, b1, y1), L, H], [...P(a0, b0, y1), 0, H]], vers);
  };
  const dessus = (/** @type {number[]} */ [a0 = 0, b0 = 0, a1 = 0, b1 = 0], /** @type {number} */ y) =>
    pan(m.peindre(TEINTES.chaperon, 'rempart'), [[...P(a0, b0, y), a0, b0], [...P(a1, b0, y), a1, b0], [...P(a1, b1, y), a1, b1], [...P(a0, b1, y), a0, b1]], [0, 1, 0]);
  /** Point haut de la chaussée dans le passage : l'arche se compte de là. */
  const y0 = o.y + Math.abs(o.pente) * a;
  const chaussee = (/** @type {number} */ t) => o.y + o.pente * t;
  m.lumiere = 3;
  if (o.genre === 'ruine') {
    // Deux moignons de part et d'autre, l'arche effondrée.
    for (const c of [-1, 1]) {
      const h = Array.from({ length: 5 }, (_, k) => 1.9 + 5.4 * hasard(Math.round(o.y * 10) + k * 7, c * 31 + k));
      m.peindre(TEINTES.granit, 'pierre');
      mur([-a, c * b, a, c * b], o.bas, o.y - 0.5, dir(0, c));
      for (const t of [-1, 1]) mur([t * a, c * w, t * a, c * b], o.bas, o.y - 0.5, dir(t, 0));
      h.forEach((v, k) => {
        const [t0, t1] = [-a + (2 * a * k) / 5, -a + (2 * a * (k + 1)) / 5];
        m.peindre(TEINTES.ruine, 'rempart');
        mur([t0, c * b, t1, c * b], o.y - 0.5, y0 + v, dir(0, c));
        mur([t0, c * w, t1, c * w], o.y - 1, y0 + v * 0.8, dir(0, -c));
        pan(m, [[...P(t0, c * w, y0 + v * 0.8), 0, 0], [...P(t1, c * w, y0 + v * 0.8), t1 - t0, 0], [...P(t1, c * b, y0 + v), t1 - t0, b - w], [...P(t0, c * b, y0 + v), 0, b - w]], [0, 1, 0]);
        for (const [t, voisin] of [[t0, h[k - 1]], [t1, h[k + 1]]]) if ((voisin ?? 0) < v) mur([t ?? 0, c * w, t ?? 0, c * b], voisin === undefined ? o.y - 1 : y0 + (voisin ?? 0) * 0.8, y0 + v, dir(t === t0 ? -1 : 1, 0));
      });
    }
    m.lumiere = 0;
    return;
  }
  const haut = y0 + T.arche;
  const pas = 10;
  const arc = Array.from({ length: pas + 1 }, (_, i) => [-w * Math.cos((Math.PI * i) / pas), y0 + T.naissance + T.fleche * Math.sin((Math.PI * i) / pas)]);
  for (const c of [-1, 1]) {
    m.peindre(TEINTES.granit, 'pierre');
    mur([-a, c * b, a, c * b], o.bas, o.y, dir(0, c));
    for (const t of [-1, 1]) mur([t * a, c * w, t * a, c * b], o.bas, o.y, dir(t, 0));
    m.peindre(TEINTES.brique, 'guet');
    mur([-a, c * b, a, c * b], o.y, haut, dir(0, c), [4, 2]);
    m.peindre(TEINTES.brique, 'rempart');
    for (const t of [-1, 1]) mur([t * a, c * w, t * a, c * b], o.y, haut, dir(t, 0));
    pan(m, [[...P(-a, c * w, chaussee(-a) - 0.5), 0, 0], [...P(a, c * w, chaussee(a) - 0.5), 2 * a, 0], [...P(a, c * w, y0 + T.naissance), 2 * a, 3], [...P(-a, c * w, y0 + T.naissance), 0, 3]], dir(0, -c));
  }
  for (let i = 0; i < pas; i += 1) {
    const [[u0 = 0, h0 = 0] = [], [u1 = 0, h1 = 0] = []] = [arc[i], arc[i + 1]];
    m.peindre(TEINTES.brique, 'rempart');
    for (const t of [-1, 1]) pan(m, [[...P(t * a, u0, h0), u0, h0 - y0], [...P(t * a, u1, h1), u1, h1 - y0], [...P(t * a, u1, haut), u1, T.arche], [...P(t * a, u0, haut), u0, T.arche]], dir(t, 0));
    pan(m, [[...P(-a, u0, h0), 0, i * 1.4], [...P(a, u0, h0), 2 * a, i * 1.4], [...P(a, u1, h1), 2 * a, (i + 1) * 1.4], [...P(-a, u1, h1), 0, (i + 1) * 1.4]], [dir(0, -(u0 + u1))[0] ?? 0, -w, dir(0, -(u0 + u1))[2] ?? 0]);
    // Voussoirs de pierre claire, en saillie.
    m.peindre(TEINTES.cordon, 'pierre');
    const k = 1 + 0.6 / w;
    const kh = 1 + 0.6 / T.fleche;
    const large = (/** @type {number} */ u, /** @type {number} */ h) => [u * k, y0 + T.naissance + (h - y0 - T.naissance) * kh];
    const [g0 = [], g1 = []] = [large(u0, h0), large(u1, h1)];
    for (const t of [-1, 1]) {
      const f = t * (a + 0.09);
      pan(m, [[...P(f, u0, h0), i, 0], [...P(f, u1, h1), i + 1, 0], [...P(f, g1[0] ?? 0, g1[1] ?? 0), i + 1, 0.5], [...P(f, g0[0] ?? 0, g0[1] ?? 0), i, 0.5]], dir(t, 0));
    }
  }
  if (o.porte)
    for (const t of [-1, 1]) {
      m.peindre('#7a1f17', 'uni');
      pan(m, [[...P(0, -w, o.y - 1), 0, 0], [...P(0, w, o.y - 1), 1, 0], [...P(0, w, y0 + T.naissance + T.fleche), 1, 1], [...P(0, -w, y0 + T.naissance + T.fleche), 0, 1]], dir(t, 0));
    }
  /** Bandeau de pierre tout autour. @param {number} y1 @param {number} y2 @param {number} ra @param {number} rb */
  const bandeau = (y1, y2, ra, rb) => {
    m.peindre(TEINTES.cordon, 'pierre');
    for (const [q, d] of /** @type {Array<[number[], number[]]>} */ ([[[ra, -rb, ra, rb], dir(1, 0)], [[-ra, -rb, -ra, rb], dir(-1, 0)], [[-ra, rb, ra, rb], dir(0, 1)], [[-ra, -rb, ra, -rb], dir(0, -1)]])) mur(q, y1, y2, d);
    dessus([-ra, -rb, ra, rb], y2);
  };
  bandeau(haut, haut + 0.4, a + 0.22, b + 0.22);
  const [ra, rb] = [a - 0.35, b - 0.35];
  const [e0, e1] = [haut + 0.4, haut + 0.4 + T.etages];
  m.peindre(TEINTES.brique, 'guet');
  mur([ra, -rb, ra, rb], e0, e1, dir(1, 0), [5, 2]);
  mur([-ra, -rb, -ra, rb], e0, e1, dir(-1, 0), [5, 2]);
  mur([-ra, rb, ra, rb], e0, e1, dir(0, 1), [4, 2]);
  mur([-ra, -rb, ra, -rb], e0, e1, dir(0, -1), [4, 2]);
  bandeau(e1, e1 + 0.35, ra + 0.25, rb + 0.25);
  if (o.genre === 'pavillon') pavillon(m, P, { y: e1 + 0.35, a: ra - 0.9, b: rb - 1, h: 2.9 });
  // Créneaux de la terrasse, plus bas autour d'un pavillon.
  const h = o.genre === 'pavillon' ? 0.7 : 1.5;
  m.peindre(TEINTES.brique, 'rempart');
  const ep = 0.4;
  for (const [L, R, d] of /** @type {Array<[number, number, number[]]>} */ ([[rb, ra, [1, 0]], [rb, ra, [-1, 0]], [ra, rb, [0, 1]], [ra, rb, [0, -1]]])) {
    const [du = 0, dv = 0] = d;
    const q = (/** @type {number} */ t, /** @type {number} */ r) => [du * r - dv * t, dv * r + du * t];
    const n = Math.round((2 * (L + 0.25)) / 2.1);
    const l = (2 * (L + 0.25)) / n;
    for (let k = 0; k < n; k += 1) {
      const [t0, t1] = [-L - 0.25 + k * l, -L - 0.25 + k * l + l * (k === n - 1 ? 1 : 0.66)];
      const [ex, inn] = [R + 0.25, R + 0.25 - ep];
      const [y1, y2] = [e1 + 0.35, e1 + 0.35 + h];
      mur([...q(t0, ex), ...q(t1, ex)], y1, y2, dir(du, dv));
      mur([...q(t0, inn), ...q(t1, inn)], y1, y2, dir(-du, -dv));
      mur([...q(t0, inn), ...q(t0, ex)], y1, y2, dir(...(/** @type {[number, number]} */ (q(-1, 0)))));
      mur([...q(t1, inn), ...q(t1, ex)], y1, y2, dir(...(/** @type {[number, number]} */ (q(1, 0)))));
      const c = [q(t0, inn), q(t1, inn), q(t1, ex), q(t0, ex)];
      pan(m, c.map(([u = 0, v = 0], i) => [...P(u, v, y2), i === 1 || i === 2 ? l : 0, i > 1 ? ep : 0]), [0, 1, 0]);
    }
  }
  m.lumiere = 0;
}

/**
 * Lanterne rouge pendue à une guirlande : panse à six pans qui luit, coiffes d'or.
 * @param {Volumes} m @param {(a: number, b: number, h: number) => number[]} P centre de la lanterne à l'origine
 */
function lanterneRouge(m, P) {
  const o = P(0, 0, 0);
  for (const [h0, r0, h1, r1, teinte, style] of /** @type {const} */ ([[-0.32, 0.15, -0.12, 0.3, '#7c1409', 'lueur'], [-0.12, 0.3, 0.12, 0.3, '#94200c', 'lueur'], [0.12, 0.3, 0.32, 0.15, '#7c1409', 'lueur'], [0.32, 0.17, 0.4, 0.17, '#d8a03a', 'uni'], [-0.4, 0.17, -0.32, 0.17, '#d8a03a', 'uni']])) {
    m.peindre(teinte, style);
    for (let i = 0; i < 6; i += 1) {
      const [a, b] = [(i * Math.PI) / 3, ((i + 1) * Math.PI) / 3];
      const S = (/** @type {number} */ t, /** @type {number} */ r, /** @type {number} */ h) => [...P(r * Math.cos(t), r * Math.sin(t), h), 0, 0];
      const g = P(Math.cos((a + b) / 2), Math.sin((a + b) / 2), 0).map((v, k) => v - (o[k] ?? 0));
      pan(m, [S(a, r0, h0), S(b, r0, h0), S(b, r1, h1), S(a, r1, h1)], g);
    }
  }
}

/**
 * Mur, parapets, merlons, tours et lanternes, posés une fois les profils de la route et le terrain connus.
 * @param {{
 *   profils: Profil[], corde: number, tours: Tour[],
 *   herbe: number[][],
 *   pied: (s: number, cote: number) => number,
 *   maille: (s: number) => Volumes,
 *   poser: (nature: 'lampadaire' | 'massif', s: number, x: number, y: number, z: number, echelle: number, cap: number) => void,
 * }} c corde : mètres entre deux profils ; herbe : tronçons envahis, [début, fin] en m ; pied : altitude la plus basse du terrain contre le mur ; s : rang du profil
 */
export function batirRempart(c) {
  const { profils, corde, tours } = c;
  const R = REMPART;
  const fin = profils.length - 1;
  /** Profil interpolé au rang réel u. @param {number} u */
  const lire = (u) => {
    const s = Math.max(0, Math.min(fin - 1, Math.floor(u)));
    const t = u - s;
    const [A, B] = /** @type {[Profil, Profil]} */ ([profils[s], profils[s + 1]]);
    const mel = (/** @type {number} */ p, /** @type {number} */ q) => p + (q - p) * t;
    return { x: mel(A.p[0] ?? 0, B.p[0] ?? 0), z: mel(A.p[2] ?? 0, B.p[2] ?? 0), nx: mel(A.n[0] ?? 0, B.n[0] ?? 0), nz: mel(A.n[1] ?? 0, B.n[1] ?? 0), e: mel(A.e, B.e), y: mel(A.y, B.y) };
  };
  /** @param {number} u @param {number} cote @param {number} d au-delà du parapet intérieur @param {number} h sur la chaussée */
  const point = (u, cote, d, h) => {
    const q = lire(u);
    const l = cote * (q.e + d);
    return [q.x + q.nx * l, q.y + h, q.z + q.nz * l];
  };
  /** Emprise des tours, en rangs de profil. */
  const trous = tours.map((t) => [(t.s - R.tour.demi + 0.1) / corde, (t.s + R.tour.demi - 0.1) / corde]);
  const libre = (/** @type {number} */ u0, /** @type {number} */ u1) => !trous.some(([a = 0, b = 0]) => u1 > a && u0 < b);
  const herbu = (/** @type {number} */ u) => c.herbe.some(([a = 0, b = 0]) => u * corde > a && u * corde < b);
  let lanternes = 0;
  for (const cote of [-1, 1]) {
    for (let s = 0; s < fin; s += 1) {
      const m = c.maille(s);
      const [A, B] = /** @type {[Profil, Profil]} */ ([profils[s], profils[s + 1]]);
      const v = [A.n[0] ?? 0, 0, A.n[1] ?? 0].map((k) => k * cote);
      // Coordonnées écrites sur 16 bits : l'abscisse repart de zéro tous les 400 m, au joint près.
      const x0 = (s % 100) * corde;
      const x1 = x0 + corde;
      const [b0, b1] = [c.pied(s, cote), c.pied(s + 1, cote)];
      /** Bande le long du mur entre deux lignes [écart, hauteur]. @param {number[]} g @param {number[]} h @param {number[]} vers @param {number} v0 @param {number} v1 */
      const bande = ([d0 = 0, h0 = 0], [d1 = 0, h1 = 0], vers, v0, v1) =>
        pan(m, [[...point(s, cote, d0, h0), x0, v0], [...point(s + 1, cote, d0, h0), x1, v0], [...point(s + 1, cote, d1, h1), x1, v1], [...point(s, cote, d1, h1), x0, v1]], vers);
      m.lumiere = 3;
      m.peindre(TEINTES.granit, 'pierre');
      // Face de pierre inclinée de 4°, du sol au cordon : son pied s'écarte avec la hauteur.
      const f = (/** @type {number} */ k, /** @type {number} */ bas, /** @type {number} */ y) => point(k, cote, R.epais + 0.07 * (y - 1.4 - bas), bas - y);
      pan(m, [[...f(s, b0, A.y), x0, 0], [...f(s + 1, b1, B.y), x1, 0], [...point(s + 1, cote, R.epais, -1.4), x1, B.y - 1.4 - b1], [...point(s, cote, R.epais, -1.4), x0, A.y - 1.4 - b0]], v);
      m.lumiere = 2;
      m.peindre(TEINTES.cordon, 'pierre');
      bande([R.epais + 0.1, -1.4], [R.epais + 0.1, -1.1], v, 0, 0.3);
      bande([R.epais + 0.1, -1.1], [R.epais, -1.1], [0, 1, 0], 0, 0.1);
      m.peindre(herbu(s) ? TEINTES.herbu : TEINTES.brique, 'rempart');
      bande([R.epais, -1.1], [R.epais, R.plein], v, 0, R.plein + 1.1);
      // D'un seul tenant, sous les tours aussi : leur bord tombe rarement sur un profil.
      m.lumiere = 1;
      bande([0, -0.1], [0, R.plein], v.map((k) => -k), 0, R.plein + 0.1);
      m.peindre(TEINTES.chaperon, 'rempart');
      bande([0, R.plein], [R.epais, R.plein], [0, 1, 0], 0, R.epais);
      m.lumiere = 0;
    }
    const n = Math.floor((fin * corde) / R.pas);
    for (let k = 0; k < n; k += 1) {
      const [u0, u1] = [(k * R.pas + 0.4) / corde, (k * R.pas + 0.4 + R.merlon) / corde];
      if (!libre(u0, u1)) continue;
      const vieux = herbu(u0);
      const g = hasard(k * 13 + 5, cote * 7 + 11);
      if (vieux && g < 0.3) continue;
      const H = vieux ? R.plein + (R.haut - R.plein) * (0.35 + 0.65 * g) : R.haut;
      const m = c.maille(Math.floor(u0));
      const q = lire(u0);
      const v = [q.nx * cote, 0, q.nz * cote];
      const t = [q.nz, 0, -q.nx];
      m.lumiere = 1;
      m.peindre(vieux ? TEINTES.herbu : TEINTES.brique, 'rempart');
      // Pied enfoncé de 5 cm dans le parapet : pas de jour entre deux maillages qui ne partagent pas leurs sommets.
      const S = (/** @type {number} */ u, /** @type {number} */ d, /** @type {number} */ h, /** @type {number} */ a, /** @type {number} */ b) => [...point(u, cote, d, h === R.plein ? h - 0.05 : h), a, b];
      pan(m, [S(u0, 0, R.plein, 0, 1), S(u1, 0, R.plein, R.merlon, 1), S(u1, 0, H, R.merlon, 1.8), S(u0, 0, H, 0, 1.8)], v.map((x) => -x));
      pan(m, [S(u0, R.epais, R.plein, 0, 1), S(u1, R.epais, R.plein, R.merlon, 1), S(u1, R.epais, H, R.merlon, 1.8), S(u0, R.epais, H, 0, 1.8)], v);
      for (const [u, sens] of [[u0, 1], [u1, -1]]) pan(m, [S(u ?? 0, 0, R.plein, 0, 1), S(u ?? 0, R.epais, R.plein, R.epais, 1), S(u ?? 0, R.epais, H, R.epais, 1.8), S(u ?? 0, 0, H, 0, 1.8)], t.map((x) => -x * (sens ?? 1)));
      m.peindre(TEINTES.chaperon, 'rempart');
      pan(m, [S(u0, 0, H, 0, 0), S(u1, 0, H, R.merlon, 0), S(u1, R.epais, H, R.merlon, R.epais), S(u0, R.epais, H, 0, R.epais)], [0, 1, 0]);
      m.lumiere = 0;
      const milieu = (u0 + u1) / 2;
      const cap = Math.atan2(-q.nx * cote, -q.nz * cote);
      if (k % R.lanterne === (cote > 0 ? 2 : 0) && !(vieux && k % (2 * R.lanterne) >= R.lanterne)) {
        const [x = 0, y = 0, z = 0] = point(milieu, cote, R.epais / 2, H);
        c.poser('lampadaire', Math.floor(u0), x, y - 0.02, z, 1, cap);
        lanternes += 1;
      } else if (vieux && g > 0.55) {
        const [x = 0, y = 0, z = 0] = point(milieu, cote, R.epais + 0.35, H - 0.5);
        c.poser('massif', Math.floor(u0), x, y, z, 0.32 + 0.3 * g, cap);
      }
    }
  }
  /** Tour au rang u, décalée de `long` mètres le long de la marche. @param {number} u @param {number} long @param {Tour['genre']} genre @param {boolean} porte */
  const tour = (u, long, genre, porte) => {
    const s = Math.max(0, Math.min(fin - 1, Math.floor(u)));
    const q = lire(u);
    const l = Math.hypot(q.nx, q.nz) || 1;
    const [nx, nz] = [q.nx / l, q.nz / l];
    const P = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ y) => [q.x + nz * (a + long) + nx * b, y, q.z - nx * (a + long) + nz * b];
    // Le passage reste au large du bord même quand la route s'infléchit sous la tour, et 10 cm derrière la face du
    // parapet qui le traverse : deux faces confondues scintilleraient.
    const passage = 0.1 + Math.max(...Array.from({ length: 7 }, (_, k) => {
      const p = lire(Math.max(0, Math.min(fin, u + (porte ? 0 : ((k - 3) / 3) * (R.tour.demi / corde)))));
      return p.e + Math.abs((p.x - q.x) * nx + (p.z - q.z) * nz);
    }));
    const demi = passage + R.epais + R.tour.debord;
    const rangs = Array.from({ length: 5 }, (_, k) => Math.max(0, Math.min(fin, Math.round(u) + k - 2)));
    const pente = porte ? 0 : (lire(Math.min(fin, u + 1)).y - lire(Math.max(0, u - 1)).y) / (2 * corde);
    tourDeGuet(c.maille(s), P, { y: q.y, pente, passage, demi, bas: Math.min(...rangs.flatMap((k) => [c.pied(k, -1), c.pied(k, 1)])) - 1.5, genre, porte });
    if (genre === 'ruine') return;
    // Guirlande de lanternes rouges au-dessus de l'arche, sur ses deux faces.
    for (const t of porte ? [long < 0 ? 1 : -1] : [-1, 1])
      for (let k = 0; k < 9; k += 1) {
        const v = (k - 4) / 4;
        lanterneRouge(c.maille(s), (a, b, h) => P(t * (R.tour.demi + 0.45) + a, v * 3.9 + b, q.y + Math.abs(pente) * R.tour.demi + 6.1 + 0.5 * v * v + h));
      }
  };
  for (const t of tours) tour(t.s / corde, 0, t.genre, false);
  tour(0, -R.tour.demi - 0.2, 'pavillon', true);
  tour(fin, R.tour.demi + 0.2, 'pavillon', true);
  return { lanternes, tours: tours.length };
}

/**
 * Pavillon à deux toits sur sa terrasse de pierre, au sommet d'une butte.
 * @param {Volumes} m @param {number} x @param {number} z @param {number} bas sol le plus bas sous lui @param {number} haut sol le plus haut @param {number} cap
 */
export function pavillonDeCrete(m, x, z, bas, haut, cap) {
  const [c, s] = [Math.cos(cap), Math.sin(cap)];
  const P = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ y) => [x + c * a - s * b, y, z + s * a + c * b];
  const y = haut + 1.1;
  m.lumiere = 2;
  m.peindre(TEINTES.granit, 'pierre');
  const r = 6;
  for (const [u, v] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const q = (/** @type {number} */ t) => [(u ?? 0) * r - (v ?? 0) * t * r, (v ?? 0) * r + (u ?? 0) * t * r];
    const [[a0 = 0, b0 = 0] = [], [a1 = 0, b1 = 0] = []] = [q(-1), q(1)];
    const vers = P(u ?? 0, v ?? 0, 0).map((w, k) => w - (P(0, 0, 0)[k] ?? 0));
    pan(m, [[...P(a0, b0, bas - 1), 0, 0], [...P(a1, b1, bas - 1), 2 * r, 0], [...P(a1, b1, y), 2 * r, y - bas + 1], [...P(a0, b0, y), 0, y - bas + 1]], vers);
  }
  m.peindre(TEINTES.chaperon, 'rempart');
  pan(m, [[...P(-r, -r, y), 0, 0], [...P(r, -r, y), 12, 0], [...P(r, r, y), 12, 12], [...P(-r, r, y), 0, 12]], [0, 1, 0]);
  m.lumiere = 4;
  pavillon(m, P, { y, a: 3.9, b: 3.9, h: 3.3 });
  pavillon(m, P, { y: y + 5, a: 2.3, b: 2.3, h: 2.1 });
  m.lumiere = 0;
}

/** Repères du mur et des hameaux dans les coordonnées u du relief lointain (0 à 1 : part de ville pavée). */
export const UV_REMPART = 2;
export const UV_HAMEAU = 3;

/**
 * Hameau au fond d'un vallon, dans le relief lointain : des maisons basses à deux pans, serrées autour d'un point.
 * @param {import('./maillage.mjs').Assembleur} far @param {{ x: number, z: number, maisons: number, rayon: number }} h
 * @param {(x: number, z: number) => number} sol
 */
export function hameau(far, h, sol) {
  for (let k = 0; k < h.maisons; k += 1) {
    // Spirale de tournesol : ni grille ni maisons confondues.
    const r = h.rayon * Math.sqrt((k + 0.5) / h.maisons);
    const [x, z] = [h.x + r * Math.cos(k * 2.4), h.z + 0.7 * r * Math.sin(k * 2.4)];
    const y = sol(x, z);
    const [a, b, H] = [5.5 + 4 * hasard(k, 7), 3.6 + 1.2 * hasard(k, 9), 4.2 + 2 * hasard(k, 11)];
    const cap = 0.3 + (hasard(k, 13) < 0.3 ? Math.PI / 2 : 0) + 0.3 * hasard(k, 15);
    const S = (/** @type {number} */ u, /** @type {number} */ v, /** @type {number} */ w, /** @type {number} */ t) => far.sommetUV(x + Math.cos(cap) * u - Math.sin(cap) * v, y + w, z + Math.sin(cap) * u + Math.cos(cap) * v, UV_HAMEAU, t);
    // Murs vus du dehors, pignons compris, puis les deux pans.
    for (const c of [1, -1]) {
      far.quad(S(c * a, c * b, -6, 0), S(-c * a, c * b, -6, 0), S(-c * a, c * b, H, 0), S(c * a, c * b, H, 0));
      far.quad(S(c * a, -c * b, -6, 0), S(c * a, c * b, -6, 0), S(c * a, c * b, H, 0), S(c * a, -c * b, H, 0));
      far.tri(S(c * a, -c * b, H, 0), S(c * a, c * b, H, 0), S(c * a, 0, H + 2.4, 0));
      far.quad(S(c * (a + 0.6), c * (b + 0.7), H - 0.4, 1), S(-c * (a + 0.6), c * (b + 0.7), H - 0.4, 1), S(-c * (a + 0.6), 0, H + 2.5, 1), S(c * (a + 0.6), 0, H + 2.5, 1));
    }
  }
}

/**
 * Ruban simplifié du mur et de ses tours, un peu en dedans du mur détaillé, dessiné avec le relief lointain. Ce relief,
 * plus grossier, passe loin sous la chaussée : un socle de roche, à la matière du versant, descend du mur jusqu'à lui.
 * @param {import('./maillage.mjs').Assembleur} far @param {Profil[]} profils @param {number} corde @param {Tour[]} tours
 * @param {(x: number, z: number) => number} sol hauteur du maillage lointain
 */
export function rempartLointain(far, profils, corde, tours, sol) {
  /** @param {number[][]} q quatre [x, y, z, v] @param {number[]} vers @param {number} [u] matière : UV_REMPART, 0 pour le versant */
  const poser = (q, vers, u = UV_REMPART) => {
    const [a = [], b = [], , d = []] = q;
    const [ux, uz, vx, vz, uy, vy] = [(b[0] ?? 0) - (a[0] ?? 0), (b[2] ?? 0) - (a[2] ?? 0), (d[0] ?? 0) - (a[0] ?? 0), (d[2] ?? 0) - (a[2] ?? 0), (b[1] ?? 0) - (a[1] ?? 0), (d[1] ?? 0) - (a[1] ?? 0)];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = q.map(([x = 0, y = 0, z = 0, v = 0]) => far.sommetUV(x, y, z, u, v));
    const [i = 0, j = 0, k = 0, o = 0] = n.reduce((r, w, t) => r + w * (vers[t] ?? 0), 0) >= 0 ? l : l.reverse();
    far.quad(i, j, k, o);
  };
  /** Face du mur, de `pied` (deux [x, y, z]) à `tete`, et son socle. @param {number[][]} pied @param {number[][]} tete @param {number[]} vers */
  const face = ([a = [], b = []], [c = [], d = []], vers) => {
    poser([[...a, 0], [...b, 0], [...d, 1], [...c, 1]], vers);
    // Deux mètres sous le plus bas du relief entre les deux bouts : entre deux sommets, il peut se creuser.
    const bas = Math.min(...[0, 0.25, 0.5, 0.75, 1].map((t) => sol((a[0] ?? 0) + ((b[0] ?? 0) - (a[0] ?? 0)) * t, (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * t))) - 2;
    const fond = (/** @type {number[]} */ [x = 0, y = 0, z = 0]) => [x, Math.min(y, bas), z];
    if (bas < Math.max(a[1] ?? 0, b[1] ?? 0)) poser([[...fond(a), 0], [...fond(b), 0], [...b, 0], [...a, 0]], vers, 0);
  };
  const saut = 3;
  const D = REMPART.epais - 0.2;
  for (let s = 0; s < profils.length - 1; s += saut) {
    const [A, B] = /** @type {[Profil, Profil]} */ ([profils[s], profils[Math.min(profils.length - 1, s + saut)]]);
    const P = (/** @type {Profil} */ q, /** @type {number} */ l, /** @type {number} */ h) => [(q.p[0] ?? 0) + (q.n[0] ?? 0) * l, q.y + h, (q.p[2] ?? 0) + (q.n[1] ?? 0) * l];
    for (const c of [-1, 1]) face([P(A, c * (A.e + D), -13), P(B, c * (B.e + D), -13)], [P(A, c * (A.e + D), 1.2), P(B, c * (B.e + D), 1.2)], [(A.n[0] ?? 0) * c, 0, (A.n[1] ?? 0) * c]);
    poser([[...P(A, -A.e - D, -0.5), 1], [...P(A, A.e + D, -0.5), 1], [...P(B, B.e + D, -0.5), 1], [...P(B, -B.e - D, -0.5), 1]], [0, 1, 0]);
  }
  const T = REMPART.tour;
  for (const t of tours) {
    const q = profils[Math.min(profils.length - 1, Math.round(t.s / corde))];
    if (!q) continue;
    const [nx = 0, nz = 0] = q.n;
    const b = q.e + REMPART.epais + T.debord - 0.3;
    const a = T.demi - 0.3;
    const P = (/** @type {number} */ u, /** @type {number} */ v, /** @type {number} */ h) => [(q.p[0] ?? 0) + nz * u + nx * v, q.y + h, (q.p[2] ?? 0) - nx * u + nz * v];
    const sommet = t.genre === 'ruine' ? 1.5 : T.arche + T.etages + 1;
    const w = q.e + 0.2;
    for (const c of [-1, 1]) {
      face([P(-a, c * b, -13), P(a, c * b, -13)], [P(-a, c * b, sommet), P(a, c * b, sommet)], [nx * c, 0, nz * c]);
      // Fronts : deux piédroits et le bloc au-dessus de l'arche, qui reste ouverte.
      for (const k of [-1, 1]) face([P(c * a, k * w, -13), P(c * a, k * b, -13)], [P(c * a, k * w, sommet), P(c * a, k * b, sommet)], [nz * c, 0, -nx * c]);
      if (t.genre !== 'ruine') poser([[...P(c * a, -w, T.arche), 0.6], [...P(c * a, w, T.arche), 0.6], [...P(c * a, w, sommet), 1], [...P(c * a, -w, sommet), 1]], [nz * c, 0, -nx * c]);
    }
    if (t.genre !== 'ruine') poser([[...P(-a, -b, sommet), 1], [...P(a, -b, sommet), 1], [...P(a, b, sommet), 1], [...P(-a, b, sommet), 1]], [0, 1, 0]);
  }
  return far;
}
