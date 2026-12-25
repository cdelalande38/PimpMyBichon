// @ts-check
// Front de mer des années trente (carte.json, « bati »: « deco ») : petits hôtels pastel aux angles arrondis, auvents
// de béton au-dessus des fenêtres, avancée en gradins et son mât, véranda à colonnes ou parasols, filets de néon et
// enseignes debout aux mots génériques ; derrière et plus loin, barres blanches à balcons continus. Fenêtres, vitrines
// et lueur des néons sur l'enduit sont dessinées par la matière (src/drive/scene/deco.ts). Aucun lieu n'est nommé ici.

import { aire, hasard } from './geom2d.mjs';
import { cotesVus } from './immeubles.mjs';
import { cadre, centre, cercle, contour, dalle } from './volumes.mjs';

/** Rez-de-chaussée, étage et travée des petits immeubles ; étage et travée des barres, m (mêmes nombres dans deco.ts). */
export const DECO = /** @type {const} */ ({ rez: 3.9, etage: 3.2, travee: 3.6, niveau: 3.1, loge: 4 });
/** Au-delà, une barre à balcons, m. */
const BARRE = 20;
const ACROTERE = 0.8;

/** Enduits pastel. */
const ENDUITS = ['#a9e2cd', '#f6b3bd', '#fbeecb', '#8fd8d8', '#f8dc93', '#f5f0e4', '#f9c4a0', '#c9bfe8'];
/** Avancées et bandeaux, une par enduit. */
const VIFS = ['#fff6e6', '#fff1ea', '#ee8f86', '#fff8ec', '#4fb9b2', '#5cc2b8', '#fdf3df', '#fff4ec'];
/** Néons, de 1 à 7 (mêmes teintes dans deco.ts). */
export const NEONS = ['#000000', '#ff2a86', '#12d8ff', '#1effa6', '#ff7a1f', '#a045ff', '#2f6bff', '#ffc02e'];
const BLANC = '#fbf6ea';
const TOILES = ['#ef5a5a', '#17b0b4', '#f6b23c', '#f27ba6', '#2f8fc4'];

/** Mots des enseignes : la nature du lieu, jamais un nom. */
export const MOTS = ['HOTEL', 'HOTEL', 'BAR', 'CAFE', 'CLUB', 'HOTEL', 'GRILL', 'DISCO', 'PLAGE', 'JAZZ', 'SURF', 'SODA'];
/** Lettres en tubes : traits [x0, y0, x1, y1] dans une case de 1 sur 1. @type {Readonly<Record<string, number[][]>>} */
export const LETTRES = {
  A: [[0, 0, 0.5, 1], [0.5, 1, 1, 0], [0.2, 0.36, 0.8, 0.36]],
  B: [[0, 0, 0, 1], [0, 1, 0.85, 0.82], [0.85, 0.82, 0, 0.52], [0, 0.52, 1, 0.24], [1, 0.24, 0, 0]],
  C: [[1, 0.9, 0.3, 1], [0.3, 1, 0, 0.7], [0, 0.7, 0, 0.3], [0, 0.3, 0.3, 0], [0.3, 0, 1, 0.1]],
  D: [[0, 0, 0, 1], [0, 1, 0.7, 0.9], [0.7, 0.9, 1, 0.5], [1, 0.5, 0.7, 0.1], [0.7, 0.1, 0, 0]],
  E: [[0, 0, 0, 1], [0, 1, 1, 1], [0, 0.5, 0.8, 0.5], [0, 0, 1, 0]],
  F: [[0, 0, 0, 1], [0, 1, 1, 1], [0, 0.5, 0.8, 0.5]],
  G: [[1, 0.9, 0.3, 1], [0.3, 1, 0, 0.6], [0, 0.6, 0.2, 0], [0.2, 0, 1, 0], [1, 0, 1, 0.45], [1, 0.45, 0.55, 0.45]],
  H: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0.5, 1, 0.5]],
  I: [[0.5, 0, 0.5, 1]],
  J: [[0.9, 1, 0.9, 0.25], [0.9, 0.25, 0.5, 0], [0.5, 0, 0, 0.25]],
  L: [[0, 1, 0, 0], [0, 0, 1, 0]],
  O: [[0.3, 1, 0.7, 1], [0.7, 1, 1, 0.5], [1, 0.5, 0.7, 0], [0.7, 0, 0.3, 0], [0.3, 0, 0, 0.5], [0, 0.5, 0.3, 1]],
  P: [[0, 0, 0, 1], [0, 1, 1, 0.86], [1, 0.86, 1, 0.6], [1, 0.6, 0, 0.45]],
  R: [[0, 0, 0, 1], [0, 1, 1, 0.8], [1, 0.8, 0, 0.5], [0.3, 0.5, 1, 0]],
  S: [[1, 0.9, 0.3, 1], [0.3, 1, 0, 0.75], [0, 0.75, 1, 0.28], [1, 0.28, 0.7, 0], [0.7, 0, 0, 0.1]],
  T: [[0, 1, 1, 1], [0.5, 1, 0.5, 0]],
  U: [[0, 1, 0, 0.25], [0, 0.25, 0.5, 0], [0.5, 0, 1, 0.25], [1, 0.25, 1, 1]],
  Z: [[0, 1, 1, 1], [1, 1, 0, 0], [0, 0, 1, 0]],
};

/** @typedef {import('./volumes.mjs').Volumes} Volumes */
/** @typedef {[number, number]} Point */
/**
 * @typedef {object} BatiDeco
 * @property {number[][]} an contour trigonométrique
 * @property {number | null} h hauteur de la donnée, m ; null : inconnue
 * @property {number} y sol
 * @property {number} bas pied des murs
 * @property {number} c tronçon
 */
/**
 * @typedef {object} Rue
 * @property {(x: number, z: number, r: number) => { d: number, e: number, x: number, z: number } | null} proche distance à l'axe, bord du trottoir, point de l'axe
 * @property {(c: number) => Volumes} maille
 * @property {(c: number, x: number, y: number, z: number, teinte: number[]) => void} lueur
 * @property {number[][]} yeux points de vue de la route [x, z, altitude]
 */

/** Étages d'un immeuble dont la donnée ne dit pas la hauteur. @param {number} s emprise, m² @param {number} g de 0 à 1 */
const etagesTires = (s, g) => (s < 130 ? 1 : s > 1500 ? 2 + Math.round(g) : 2 + Math.floor(g * 2.6));

/**
 * Angles sortants arrondis de part et d'autre de la façade `f` : rend le contour et, par côté, s'il est de façade.
 * @param {number[][]} an @param {number} f rang du côté de façade
 * @returns {{ an: number[][], facade: boolean[] }}
 */
export function arrondir(an, f) {
  const n = an.length;
  /** @type {number[][]} */
  const out = [];
  /** @type {boolean[]} */
  const facade = [];
  for (let i = 0; i < n; i += 1) {
    const [a, b, c] = /** @type {[number[], number[], number[]]} */ ([an[(i + n - 1) % n], an[i], an[(i + 1) % n]]);
    const [ux, uz, vx, vz] = [(a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0), (c[0] ?? 0) - (b[0] ?? 0), (c[1] ?? 0) - (b[1] ?? 0)];
    const [L, M] = [Math.hypot(ux, uz), Math.hypot(vx, vz)];
    const cos = (ux * vx + uz * vz) / (L * M);
    const sortant = -ux * vz + uz * vx > 0;
    const r = Math.min(2.4, 0.32 * Math.min(L, M));
    if ((i !== f && i !== (f + 1) % n) || Math.abs(cos) > 0.45 || !sortant || r < 0.8) {
      out.push(b);
      facade.push(i === f);
      continue;
    }
    // Quart de rond : une courbe de Bézier entre les deux points de tangence, en quatre cordes.
    const [p, q] = [[(b[0] ?? 0) + (ux / L) * r, (b[1] ?? 0) + (uz / L) * r], [(b[0] ?? 0) + (vx / M) * r, (b[1] ?? 0) + (vz / M) * r]];
    for (let k = 0; k <= 4; k += 1) {
      const t = k / 4;
      const w = 0.42 * t * (1 - t) * 4;
      const [x, z] = [(p[0] ?? 0) * (1 - t) + (q[0] ?? 0) * t, (p[1] ?? 0) * (1 - t) + (q[1] ?? 0) * t];
      const m = [((p[0] ?? 0) + (q[0] ?? 0)) / 2, ((p[1] ?? 0) + (q[1] ?? 0)) / 2];
      out.push([x + ((b[0] ?? 0) - (m[0] ?? 0)) * w, z + ((b[1] ?? 0) - (m[1] ?? 0)) * w]);
      facade.push(k < 4 || i === f);
    }
  }
  return { an: out, facade };
}

/** Normales sortantes aux sommets d'une ligne brisée, à l'échelle de l'onglet. @param {number[][]} l */
function onglets(l) {
  const cote = l.slice(1).map((q, i) => {
    const p = /** @type {number[]} */ (l[i]);
    const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)) || 1;
    return [((q[1] ?? 0) - (p[1] ?? 0)) / L, -((q[0] ?? 0) - (p[0] ?? 0)) / L];
  });
  return l.map((_, i) => {
    const a = cote[Math.max(0, i - 1)] ?? [0, 0];
    const b = cote[Math.min(cote.length - 1, i)] ?? [0, 0];
    const k = 1 + (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0);
    return k < 0.3 ? b : [((a[0] ?? 0) + (b[0] ?? 0)) / k, ((a[1] ?? 0) + (b[1] ?? 0)) / k];
  });
}

/**
 * Bandeau en saillie le long d'une façade : tranche, dessus et dessous ; `tube` : filet de néon au nez.
 * @param {Volumes} m @param {number[][]} l @param {number} y0 @param {number} y1 @param {number} e saillie @param {string} teinte @param {string} [tube] @param {boolean} [dessus]
 */
export function bandeau(m, l, y0, y1, e, teinte, tube, dessus = false) {
  const n = onglets(l);
  const P = (/** @type {number} */ i, /** @type {number} */ d, /** @type {number} */ y) => [(l[i]?.[0] ?? 0) + (n[i]?.[0] ?? 0) * d, y, (l[i]?.[1] ?? 0) + (n[i]?.[1] ?? 0) * d];
  // Les deux bouts sont fermés : on les voit de biais en arrivant.
  const f = l.length - 1;
  m.peindre(teinte, 'uni');
  m.carre([P(0, 0, y0), P(0, 0, y1), P(0, e, y1), P(0, e, y0)]);
  m.carre([P(f, e, y0), P(f, e, y1), P(f, 0, y1), P(f, 0, y0)]);
  for (let i = 0; i + 1 < l.length; i += 1) {
    m.peindre(teinte, 'uni');
    m.carre([P(i, e, y0), P(i, e, y1), P(i + 1, e, y1), P(i + 1, e, y0)]);
    m.carre([P(i, 0, y0), P(i, e, y0), P(i + 1, e, y0), P(i + 1, 0, y0)]);
    if (dessus) m.carre([P(i, e, y1), P(i, 0, y1), P(i + 1, 0, y1), P(i + 1, e, y1)]);
    if (!tube) continue;
    m.peindre(tube, 'lueur');
    m.carre([P(i, e + 0.05, y0 + 0.02), P(i, e + 0.05, y0 + 0.1), P(i + 1, e + 0.05, y0 + 0.1), P(i + 1, e + 0.05, y0 + 0.02)]);
  }
}

/** Repère d'une façade : u le long de la rue, v vers la rue. @param {number} x @param {number} z @param {number} tx @param {number} tz */
export const repere = (x, z, tx, tz) => (/** @type {number} */ u, /** @type {number} */ v, /** @type {number} */ y) => [x + tx * u + tz * v, y, z + tz * u - tx * v];

/**
 * Boîte dans un repère de façade, sans dessous ni dos (`dos` : avec).
 * @param {Volumes} m @param {ReturnType<typeof repere>} P @param {number} u0 @param {number} u1 @param {number} v0 @param {number} v1 @param {number} y0 @param {number} y1 @param {boolean} [dos] @param {boolean} [sous]
 */
export function caisse(m, P, u0, u1, v0, v1, y0, y1, dos = false, sous = false) {
  m.carre([P(u0, v1, y0), P(u0, v1, y1), P(u1, v1, y1), P(u1, v1, y0)]);
  m.carre([P(u1, v1, y0), P(u1, v1, y1), P(u1, v0, y1), P(u1, v0, y0)]);
  m.carre([P(u0, v0, y0), P(u0, v0, y1), P(u0, v1, y1), P(u0, v1, y0)]);
  m.carre([P(u0, v1, y1), P(u0, v0, y1), P(u1, v0, y1), P(u1, v1, y1)]);
  if (dos) m.carre([P(u1, v0, y0), P(u1, v0, y1), P(u0, v0, y1), P(u0, v0, y0)]);
  if (sous) m.carre([P(u0, v0, y0), P(u0, v1, y0), P(u1, v1, y0), P(u1, v0, y0)]);
}

/** Lettres d'un mot sur un plan, tournées vers le lecteur : `a` va vers sa droite, `y` vers le haut. @param {Volumes} m @param {string} mot @param {(a: number, y: number) => number[]} P @param {number} taille @param {boolean} debout */
export function ecrire(m, mot, P, taille, debout) {
  const pas = taille * (debout ? 1.24 : 1.02);
  const trait = taille * 0.075;
  [...mot].forEach((l, i) => {
    const [a0, y0] = debout ? [-taille * 0.33, (mot.length - 1 - i) * pas] : [i * pas, 0];
    for (const [x0 = 0, v0 = 0, x1 = 0, v1 = 0] of LETTRES[l] ?? []) {
      const [ax, ay, bx, by] = [a0 + x0 * taille * 0.66, y0 + v0 * taille, a0 + x1 * taille * 0.66, y0 + v1 * taille];
      const L = Math.hypot(bx - ax, by - ay) || 1;
      const [dx, dy] = [((bx - ax) / L) * trait, ((by - ay) / L) * trait];
      m.carre([P(ax - dx + dy, ay - dy - dx), P(bx + dx + dy, by + dy - dx), P(bx + dx - dy, by + dy + dx), P(ax - dx - dy, ay - dy + dx)]);
    }
  });
}

/** Parasol ouvert, sa table et son pied. @param {Volumes} m @param {number} x @param {number} z @param {number} y @param {string} toile */
function parasol(m, x, z, y, toile) {
  const r = cercle(x, z, 1.35, 8);
  r.forEach((p, i) => {
    const q = /** @type {number[]} */ (r[(i + 1) % 8]);
    m.peindre(i % 2 ? BLANC : toile, 'uni');
    const coins = [[p[0] ?? 0, y + 2.25, p[1] ?? 0], [x, y + 2.8, z], [q[0] ?? 0, y + 2.25, q[1] ?? 0]];
    for (const l of [coins, [...coins].reverse()]) {
      const [a = 0, b = 0, c = 0] = l.map(([i0 = 0, i1 = 0, i2 = 0]) => m.s(i0, i1, i2));
      m.tri(a, b, c);
    }
  });
  const P = repere(x, z, 1, 0);
  m.peindre(BLANC, 'uni');
  caisse(m, P, -0.04, 0.04, -0.04, 0.04, y, y + 2.7, true);
  caisse(m, P, -0.42, 0.42, -0.42, 0.42, y + 0.7, y + 0.76, true, true);
}

/**
 * Hôtel de premier rang : auvents, corniche, avancée en gradins, véranda ou parasols, enseigne.
 * @param {Volumes} m @param {{ y: number, haut: number, n: number, g: number, neon: number }} b @param {number[][]} ligne façade et ses angles @param {number[]} p @param {number[]} q bouts du pan droit
 * @param {number} place du mur au bord du trottoir, m @param {boolean} pret la façade regarde franchement la rue
 * @param {(k: number) => number} h tirages
 */
function garnir(m, b, ligne, p, q, place, pret, h) {
  const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0));
  const [tx, tz] = [((q[0] ?? 0) - (p[0] ?? 0)) / L, ((q[1] ?? 0) - (p[1] ?? 0)) / L];
  const [neon, second] = [NEONS[b.neon] ?? '', NEONS[1 + ((b.neon + 1 + Math.floor(h(3) * 3)) % 7)] ?? ''];
  const vif = VIFS[Math.floor(b.g * 7.99)] ?? BLANC;
  const P = repere(((p[0] ?? 0) + (q[0] ?? 0)) / 2, ((p[1] ?? 0) + (q[1] ?? 0)) / 2, tx, tz);
  for (let k = 1; k < b.n; k += 1) {
    const y = b.y + DECO.rez + (k - 1) * DECO.etage + 2.42;
    bandeau(m, ligne, y, y + 0.16, 0.62, BLANC, neon, k === 1 || b.y + 6 > y);
  }
  bandeau(m, ligne, b.haut - 0.3, b.haut + 0.02, 0.22, vif, second);
  if (!pret || L < 6) return;
  // L'avancée verticale : trois gradins, chacun plus étroit, plus haut et plus en avant.
  const W = Math.max(1.15, Math.min(2.1, L * 0.11));
  const u = h(5) < 0.3 ? (h(6) < 0.5 ? -1 : 1) * (L / 2 - W - 0.8) : 0;
  const pied = b.y + DECO.rez - 0.55;
  const H = b.haut;
  for (const [w, v, y1] of /** @type {number[][]} */ ([[W, 0.75, H + 0.7], [W * 0.64, 1.02, H + 1.9 + h(7)], [W * 0.26, 1.24, H + 3.1 + 1.6 * h(7)]])) {
    m.peindre(w === W ? (ENDUITS[Math.floor(b.g * 7.99)] ?? BLANC) : vif, 'uni');
    caisse(m, P, u - (w ?? 0), u + (w ?? 0), -0.4, v ?? 0, pied, y1 ?? 0, true, w === W);
    m.peindre(w === W ? neon : second, 'lueur');
    for (const s of [-1, 1]) {
      const a = u + s * ((w ?? 0) - 0.1);
      m.carre([P(a - 0.04, (v ?? 0) + 0.04, pied + 0.3), P(a - 0.04, (v ?? 0) + 0.04, (y1 ?? 0) - 0.1), P(a + 0.04, (v ?? 0) + 0.04, (y1 ?? 0) - 0.1), P(a + 0.04, (v ?? 0) + 0.04, pied + 0.3)]);
    }
  }
  // Mât ou enseigne debout, en drapeau : elle se lit en arrivant des deux côtés.
  const cime = H + 3.1 + 1.6 * h(7);
  const mot = MOTS[Math.floor(h(11) * MOTS.length)] ?? 'BAR';
  if (h(9) < 0.62) {
    const t = 0.86;
    const haut = mot.length * t * 1.24;
    const y0 = Math.max(b.y + DECO.rez + 0.4, Math.min(H + 1.2 - haut * 0.5, H - haut + 1.6));
    const v0 = 1.24;
    m.peindre('#23202e', 'uni');
    caisse(m, P, u - 0.09, u + 0.09, v0, v0 + 1.05, y0 - 0.2, y0 + haut + 0.1, false, true);
    m.peindre(second, 'lueur');
    for (const s of [-1, 1]) {
      ecrire(m, mot, (a, y) => P(u + s * 0.13, v0 + 0.52 + s * a, y0 + y), t, true);
      // Cadre du drapeau.
      for (const v of [v0 + 0.06, v0 + 0.99]) {
        const f = [P(u + s * 0.12, v - 0.03, y0 - 0.12), P(u + s * 0.12, v - 0.03, y0 + haut), P(u + s * 0.12, v + 0.03, y0 + haut), P(u + s * 0.12, v + 0.03, y0 - 0.12)];
        m.carre(s > 0 ? f.reverse() : f);
      }
    }
  } else {
    m.peindre(BLANC, 'uni');
    caisse(m, P, u - 0.06, u + 0.06, 0.9, 1.02, cime - 0.2, cime + 3, true);
    m.peindre(neon, 'lueur');
    caisse(m, P, u - 0.03, u + 0.03, 1.03, 1.09, cime, cime + 2.8);
  }
  // Mot couché sur l'auvent de l'entrée, tourné vers la mer.
  if (h(13) < 0.5) {
    const t = 0.62;
    const l = mot.length * t * 1.02;
    // Une réglette porte les lettres.
    m.peindre('#23202e', 'uni');
    caisse(m, P, u - l / 2, u + l / 2, 1.18, 1.3, b.y + DECO.rez + 0.02, b.y + DECO.rez + 0.1, true, true);
    m.peindre(neon, 'lueur');
    ecrire(m, mot, (a, y) => P(u + l / 2 - a, 1.32, b.y + DECO.rez + 0.12 + y), t, false);
  }
  const bord = L / 2 - 0.2;
  const profondeur = Math.min(2.5, place - 0.35);
  if (profondeur > 1.3 && h(15) < 0.58) {
    // Véranda : dalle mince, colonnes fines, filet de néon à la rive.
    const y = b.y + 3.02;
    m.peindre(BLANC, 'uni');
    caisse(m, P, -bord, bord, 0, profondeur, y, y + 0.2, false, true);
    m.peindre(neon, 'lueur');
    m.carre([P(-bord, profondeur + 0.04, y + 0.03), P(-bord, profondeur + 0.04, y + 0.11), P(bord, profondeur + 0.04, y + 0.11), P(bord, profondeur + 0.04, y + 0.03)]);
    m.peindre(BLANC, 'uni');
    const nb = Math.max(2, Math.round((2 * bord) / 3.4));
    for (let k = 0; k <= nb; k += 1) {
      const c = -bord + 0.15 + ((2 * bord - 0.3) * k) / nb;
      caisse(m, P, c - 0.08, c + 0.08, profondeur - 0.3, profondeur - 0.14, b.y - 0.2, y, true);
    }
  } else if (place > 3.2) {
    // Auvent court au-dessus des vitrines, puis les parasols de la terrasse.
    const y = b.y + 3.02;
    m.peindre(vif, 'uni');
    caisse(m, P, -bord, bord, 0, 0.9, y, y + 0.22, false, true);
    const toile = TOILES[Math.floor(h(17) * TOILES.length)] ?? BLANC;
    const nb = Math.max(1, Math.floor((2 * bord) / 3.3));
    for (let k = 0; k < nb; k += 1) {
      const [x = 0, , z = 0] = P(-bord + ((k + 0.5) * 2 * bord) / nb, Math.min(place - 1.75, 2.1), 0);
      parasol(m, x, z, b.y, toile);
    }
  }
}

/** Mur d'un côté : u en travées, v en mètres depuis le sol. @param {Volumes} m @param {number[]} p @param {number[]} q @param {{ bas: number, y: number }} b @param {number} haut @param {number} travee @param {number} [u0] @returns {number} */
function pan(m, p, q, b, haut, travee, u0 = 0) {
  const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0));
  const u1 = u0 + (L < 1.3 ? L / travee : Math.max(1, Math.round(L / travee)));
  m.carre([
    [p[0] ?? 0, b.bas, p[1] ?? 0, u0, b.bas - b.y],
    [p[0] ?? 0, haut, p[1] ?? 0, u0, haut - b.y],
    [q[0] ?? 0, haut, q[1] ?? 0, u1, haut - b.y],
    [q[0] ?? 0, b.bas, q[1] ?? 0, u1, b.bas - b.y],
  ]);
  return u1;
}

/**
 * @param {BatiDeco[]} liste @param {Rue} rue
 * @returns {{ caches: number, hotels: number, barres: number, pans: Array<{ p: number[], q: number[], bas: number, haut: number, rgb: number[] }> }} `pans` : façades qui éclairent leur trottoir
 */
export function batirDeco(liste, rue) {
  let [caches, hotels, barres] = [0, 0, 0];
  /** @type {Array<{ p: number[], q: number[], bas: number, haut: number, rgb: number[] }>} */
  const pans = [];
  /** @type {Array<{ an: number[][], y: number, bas: number, c: number, haut: number, n: number, g: number, barre: boolean, facade: boolean[], h: (k: number) => number, egout: number }>} */
  const batis = [];
  for (const b of liste) {
    const [cx = 0, cz = 0] = centre(b.an);
    const h = (/** @type {number} */ k) => hasard(Math.round(cx * 3) + k * 131, Math.round(cz * 3) + k * 17);
    const s = Math.abs(aire(b.an));
    const barre = b.h !== null && b.h >= BARRE;
    const net = contour(b.an, barre ? 1.4 : 0.7);
    if (net.length < 3 || s < 8) continue;
    // Socle de deux étages et barre en retrait, là où l'emprise tient tout un pâté de maisons.
    const n = barre ? Math.round((b.h ?? 0) / DECO.niveau) : b.h !== null ? Math.max(1, Math.min(6, 1 + Math.round((b.h - DECO.rez) / DECO.etage))) : etagesTires(s, h(1));
    const haut = b.y + (barre ? n * DECO.niveau : s < 40 ? 3 : DECO.rez + (n - 1) * DECO.etage + ACROTERE);
    const base = { y: b.y, bas: b.bas, c: b.c, g: h(2), h };
    batis.push({ ...base, an: net, haut, n, barre, facade: [], egout: haut });
    if (b.h === null && s > 1700) {
      const k = cadre(net);
      if (k.V > 11 && 4 * k.U * k.V < s * 1.35) {
        const [U, V] = [Math.min(k.U * 0.78, 34), 8.5];
        const an = contour([[-U, -V], [U, -V], [U, V], [-U, V]].map(([u = 0, v = 0]) => [(u + k.um) * k.c - (v + k.vm) * k.n, (u + k.um) * k.n + (v + k.vm) * k.c]));
        const etages = 9 + Math.floor(h(4) * 9);
        batis.push({ ...base, bas: haut - 0.5, an, haut: b.y + etages * DECO.niveau, n: etages, barre: true, facade: [], egout: b.y + etages * DECO.niveau });
      }
    }
  }
  // Le pan qui regarde la route : le plus long parmi les plus proches ; ses angles s'arrondissent.
  /** @type {Array<{ p: number[], q: number[], place: number, pret: boolean } | null>} */
  const devants = batis.map((b) => {
    if (b.barre || b.haut - b.y < 6 || b.bas > b.y) return null;
    let mieux = /** @type {{ i: number, note: number, place: number, pret: boolean } | null} */ (null);
    b.an.forEach((p, i) => {
      const q = /** @type {number[]} */ (b.an[(i + 1) % b.an.length]);
      const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0));
      const [x, z] = [((p[0] ?? 0) + (q[0] ?? 0)) / 2, ((p[1] ?? 0) + (q[1] ?? 0)) / 2];
      const pr = L > 5 ? rue.proche(x, z, 34) : null;
      if (!pr) return;
      const face = (((q[1] ?? 0) - (p[1] ?? 0)) * (pr.x - x) - ((q[0] ?? 0) - (p[0] ?? 0)) * (pr.z - z)) / (L * (pr.d || 1));
      if (face < 0.7) return;
      // Du bout le plus proche au trottoir.
      const place = Math.min(...[p, q].map(([a = 0, c = 0]) => { const r = rue.proche(a, c, 60); return r ? r.d - r.e : 0; }));
      const note = Math.min(L, 24) - 1.5 * pr.d;
      if (!mieux || note > mieux.note) mieux = { i, note, place, pret: face > 0.9 };
    });
    if (!mieux) return null;
    const { i, place, pret } = mieux;
    const bouts = { p: /** @type {number[]} */ (b.an[i]), q: /** @type {number[]} */ (b.an[(i + 1) % b.an.length]) };
    const r = arrondir(b.an, i);
    [b.an, b.facade] = [r.an, r.facade];
    // Bouts du pan droit, une fois les angles arrondis.
    const droit = r.an.map((p, k) => ({ p, q: /** @type {number[]} */ (r.an[(k + 1) % r.an.length]) })).filter((_, k) => r.facade[k]).sort((u, v) => Math.hypot((v.q[0] ?? 0) - (v.p[0] ?? 0), (v.q[1] ?? 0) - (v.p[1] ?? 0)) - Math.hypot((u.q[0] ?? 0) - (u.p[0] ?? 0), (u.q[1] ?? 0) - (u.p[1] ?? 0)))[0];
    return { ...(droit ?? bouts), place, pret };
  });
  const vus = cotesVus(batis, rue.yeux);
  batis.forEach((b, i) => {
    const vu = /** @type {Uint8Array} */ (vus[i]);
    // Tout ou rien : un pan retenu caché, que l'échantillonnage a manqué, ouvrirait une fente (deux triangles seulement).
    if (!vu.includes(1)) {
      caches += 1;
      return;
    }
    const m = rue.maille(b.c);
    const n = b.an.length;
    const suivant = (/** @type {number} */ k) => /** @type {number[]} */ (b.an[(k + 1) % n]);
    const devant = devants[i];
    const [cx = 0, cz = 0] = centre(b.an);
    const teinte = /** @type {string} */ (ENDUITS[Math.floor(b.g * 7.99)]);
    const neon = 1 + Math.floor(b.h(8) * 6.99);
    if (b.barre) {
      barres += 1;
      m.lumiere = b.h(8) < 0.6 ? neon : 0;
      m.peindre(b.h(10) < 0.6 ? '#f4f1ea' : teinte, 'barre');
      b.an.forEach((p, k) => pan(m, p, suivant(k), b, b.haut, DECO.loge));
      m.lumiere = 0;
      dalle(m, b.an, b.haut, { style: 'uni', teinte: '#d8d4ca' });
      // Balcons continus en relief sur ce qui borde la route.
      b.an.forEach((p, k) => {
        const q = suivant(k);
        const [x, z] = [((p[0] ?? 0) + (q[0] ?? 0)) / 2, ((p[1] ?? 0) + (q[1] ?? 0)) / 2];
        const pr = rue.proche(x, z, 48);
        if (!vu[k] || !pr || Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)) < 7 || pr.d - pr.e < 2.5) return;
        for (let e = Math.max(1, Math.ceil((b.bas - b.y) / DECO.niveau)); e < b.n; e += 1) bandeau(m, [p, q], b.y + e * DECO.niveau - 0.12, b.y + e * DECO.niveau + 0.95, 1.3, '#f6f3ec');
      });
      return;
    }
    const petit = b.haut - b.y < 3.5;
    m.lumiere = devant || b.h(8) < 0.5 ? neon : 0;
    m.peindre(teinte, petit ? 'uni' : 'deco');
    // Les travées comptent d'un bout à l'autre de la façade : une fenêtre fait le tour de l'angle.
    let u = 0;
    b.an.forEach((p, k) => {
      const suite = b.facade[k] && b.facade[(k + n - 1) % n];
      if (!suite) u = 0;
      u = pan(m, p, suivant(k), b, b.haut, DECO.travee, u);
      if (!petit) pans.push({ p, q: suivant(k), bas: b.bas, haut: b.haut, rgb: devant ? melange(NEONS[neon] ?? '#ffffff') : [0.3, 0.16, 0.07] });
    });
    m.lumiere = 0;
    dalle(m, b.an, b.haut, { style: 'uni', teinte: '#cfc7b8' });
    // Kiosque ou remise : une casquette de couleur, sans fenêtre.
    if (petit) bandeau(m, [...b.an, /** @type {number[]} */ (b.an[0])], b.haut - 0.35, b.haut + 0.05, 0.3, VIFS[Math.floor(b.g * 7.99)] ?? BLANC, undefined, true);
    if (!devant) return;
    hotels += 1;
    // La façade et ses angles, d'un seul trait.
    const debut = b.facade.findIndex((f, k) => f && !b.facade[(k + n - 1) % n]);
    /** @type {number[][]} */
    const ligne = [];
    for (let k = 0; k < n && b.facade[(debut + k) % n]; k += 1) ligne.push(/** @type {number[]} */ (b.an[(debut + k) % n]));
    ligne.push(suivant((debut + ligne.length - 1) % n));
    garnir(m, { ...b, neon }, ligne, devant.p, devant.q, devant.place, devant.pret, b.h);
    const pr = rue.proche(cx, cz, 80);
    const [mx, mz] = [((devant.p[0] ?? 0) + (devant.q[0] ?? 0)) / 2, ((devant.p[1] ?? 0) + (devant.q[1] ?? 0)) / 2];
    if (pr) {
      const k = 2.2 / Math.max(1, Math.hypot(pr.x - mx, pr.z - mz));
      rue.lueur(b.c, mx + (pr.x - mx) * k, b.y + 3.4, mz + (pr.z - mz) * k, lineaire(NEONS[neon] ?? '#ffffff'));
    }
  });
  return { caches, hotels, barres, pans };
}

/** Ce qu'une façade verse sur son trottoir : le néon et l'ambre des vitrines. @param {string} c */
const melange = (c) => lineaire(c).map((v, k) => 0.32 * v + 0.26 * ([1, 0.5, 0.2][k] ?? 0));

/** Teinte d'une lumière, en linéaire. @param {string} c */
export const lineaire = (c) => [1, 3, 5].map((k) => Math.round((parseInt(c.slice(k, k + 2), 16) / 255) ** 2.2 * 1000) / 1000);
