// @ts-check
// Volumes bâtis d'une ville de pierre : murs dessinés par travées et par étages, toits d'OpenStreetMap
// (roof:shape), combles à la mansarde, dômes, colonnes et panneaux de fer. Chaque sommet porte une
// teinte, un style (cinq bits) et une mise en lumière (trois bits) ; le dessin (baies, arcades, joints, lucarnes…) est fait par le nuanceur
// (src/drive/scene/pierre.ts), la géométrie ne garde que ce qui se lit en silhouette.

import { ShapeUtils, Vector2 } from 'three';
import { bulbe } from './coupoles.mjs';
import { aire, dansPolygone, simplifier } from './geom2d.mjs';
import { Assembleur } from './maillage.mjs';

/** Styles des faces, mêmes numéros que dans src/drive/scene/pierre.ts. */
export const STYLES = /** @type {const} */ ({
  uni: 0,
  pierre: 1,
  fenetres: 2,
  arcades: 3,
  colonnade: 4,
  lancettes: 5,
  rosace: 6,
  horloge: 7,
  verriere: 8,
  zinc: 9,
  or: 10,
  lueur: 11,
  pave: 12,
  asphalte: 13,
  immeuble: 14,
  comble: 15,
  treillis: 16,
  dentelle: 17,
  rempart: 18,
  guet: 19,
  tuile: 20,
  arche: 21,
  brique: 22,
  bulbe: 23,
  tuiles: 24,
  galerie: 25,
  marbre: 26,
  arcature: 27,
  vitrage: 28,
  gothique: 29,
  // Cinq bits, donc 31 au plus : 30 et 31 se partagent. Sur une carte « bati »: « deco », ce sont les hôtels et les barres
  // (PMB_DECO, testé en premier dans pierre.ts) ; ailleurs, les murs de soutènement et les balustres (riviera.ts). Jamais les deux sur la même carte.
  deco: 30,
  barre: 31,
  soutenement: 30,
  balustre: 31,
});
/** @typedef {keyof typeof STYLES} Style */
/** @typedef {[number, number, number]} Rvb */
/** @typedef {{ style?: Style, teinte?: string | Rvb, travee?: number, etage?: number }} Face */

/** Styles dont u compte des travées et v des étages ; les autres sont en mètres. */
const PAR_TRAVEES = new Set(['fenetres', 'arcades', 'arche', 'colonnade', 'lancettes', 'verriere', 'immeuble', 'comble', 'guet', 'galerie', 'arcature', 'vitrage']);

/** @param {string | Rvb} c '#rrggbb' ou octets @returns {Rvb} */
export function rvb(c) {
  if (typeof c !== 'string') return c;
  const m = /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) throw new Error(`teinte « ${c} » invalide (#rrggbb)`);
  const v = parseInt(/** @type {string} */ (m[1]), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export class Volumes extends Assembleur {
  constructor() {
    super();
    /** @type {number[]} */
    this.uv = [];
    /** @type {number[]} */
    this.couleur = [];
    /** @type {[number, number, number, number]} */
    this.peinture = [255, 255, 255, 0];
    /** Projecteurs au pied des murs, de 0 (aucun) à 7. */
    this.lumiere = 0;
  }
  /** Teinte et style des sommets suivants. @param {string | Rvb} teinte @param {Style} style */
  peindre(teinte, style) {
    this.peinture = [...rvb(teinte), STYLES[style] + 32 * this.lumiere];
    return this;
  }
  /** @param {number} x @param {number} y @param {number} z @param {number} [u] @param {number} [v] */
  s(x, y, z, u = 0, v = 0) {
    this.pos.push(x, y, z);
    this.uv?.push(u, v);
    this.couleur?.push(...this.peinture);
    return this.pos.length / 3 - 1;
  }
  /** Quadrilatère à sommets propres : a b c d vus dans le sens trigonométrique, chacun [x, y, z, u, v]. @param {number[][]} q */
  carre(q) {
    const [a, b, c, d] = q.map(([x = 0, y = 0, z = 0, u = 0, v = 0]) => this.s(x, y, z, u, v));
    this.quad(/** @type {number} */ (a), /** @type {number} */ (b), /** @type {number} */ (c), /** @type {number} */ (d));
  }
}

/** Contour trigonométrique (extérieur en (uz, −ux) de chaque côté), sans points confondus. @param {number[][]} an @param {number} [tol] */
export function contour(an, tol = 0) {
  let a = an.filter((p, i) => {
    const q = /** @type {number[]} */ (an[(i + 1) % an.length]);
    return Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)) > 0.03;
  });
  if (tol > 0 && a.length > 4) {
    // Départ sur le sommet le plus éloigné du premier : la simplification garde les deux bouts.
    const p0 = /** @type {number[]} */ (a[0]);
    let k = 0;
    a.forEach((p, i) => {
      const q = /** @type {number[]} */ (a[k]);
      if (Math.hypot((p[0] ?? 0) - (p0[0] ?? 0), (p[1] ?? 0) - (p0[1] ?? 0)) > Math.hypot((q[0] ?? 0) - (p0[0] ?? 0), (q[1] ?? 0) - (p0[1] ?? 0))) k = i;
    });
    const t = [...a.slice(k), ...a.slice(0, k)];
    const s = simplifier([...t, /** @type {number[]} */ (t[0])], tol).slice(0, -1);
    if (s.length >= 3) a = s;
  }
  return aire(a) < 0 ? a.reverse() : a;
}

/** Cercle trigonométrique. @param {number} x @param {number} z @param {number} r @param {number} [n] @param {number} [a0] */
export const cercle = (x, z, r, n = 12, a0 = 0) => contour(Array.from({ length: n }, (_, i) => [x + r * Math.cos(a0 + (2 * Math.PI * i) / n), z + r * Math.sin(a0 + (2 * Math.PI * i) / n)]));

/** Centre d'aire d'un contour. @param {number[][]} an */
export function centre(an) {
  let s = 0;
  let x = 0;
  let z = 0;
  for (let i = 0; i < an.length; i += 1) {
    const p = /** @type {number[]} */ (an[i]);
    const q = /** @type {number[]} */ (an[(i + 1) % an.length]);
    const k = (p[0] ?? 0) * (q[1] ?? 0) - (q[0] ?? 0) * (p[1] ?? 0);
    s += k;
    x += ((p[0] ?? 0) + (q[0] ?? 0)) * k;
    z += ((p[1] ?? 0) + (q[1] ?? 0)) * k;
  }
  return Math.abs(s) < 1e-6 ? /** @type {number[]} */ (an[0]) : [x / (3 * s), z / (3 * s)];
}

/**
 * Pan de mur de p à q, le sommet pouvant monter de y1 à y2, découpé en travées et en étages.
 * @param {Volumes} m @param {number[]} p @param {number[]} q @param {number} y0 @param {number} y1 @param {number} y2 @param {Face} f
 */
export function mur(m, p, q, y0, y1, y2, f) {
  const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0));
  const H = Math.max(y1, y2) - y0;
  if (L < 0.02 || H < 0.02) return;
  let style = f.style ?? 'pierre';
  const travee = f.travee ?? 4;
  // Retour trop court pour une travée : pierre nue.
  if (PAR_TRAVEES.has(style) && L < travee * 0.55) style = 'pierre';
  m.peindre(f.teinte ?? '#d9cdb4', style);
  const parTravees = PAR_TRAVEES.has(style);
  const n = parTravees ? Math.max(1, Math.round(L / travee)) : L;
  const e = parTravees ? Math.max(1, Math.round(H / (f.etage ?? H))) / H : 1;
  m.carre([
    [p[0] ?? 0, y0, p[1] ?? 0, 0, 0],
    [p[0] ?? 0, y1, p[1] ?? 0, 0, (y1 - y0) * e],
    [q[0] ?? 0, y2, q[1] ?? 0, n, (y2 - y0) * e],
    [q[0] ?? 0, y0, q[1] ?? 0, n, 0],
  ]);
}

/** Murs droits d'un contour. @param {Volumes} m @param {number[][]} an @param {number} y0 @param {number} y1 @param {Face} f */
export function extruder(m, an, y0, y1, f) {
  an.forEach((p, i) => mur(m, p, /** @type {number[]} */ (an[(i + 1) % an.length]), y0, y1, y1, f));
}

/** Surface polygonale vue d'en haut (ou d'en dessous), l'altitude donnée en chaque sommet. @param {Volumes} m @param {number[][]} an @param {(p: number[]) => [number, number, number]} s altitude, u, v @param {boolean} [dessous] */
function nappe(m, an, s, dessous = false) {
  if (an.length < 3 || Math.abs(aire(an)) < 0.02) return;
  const c = an.map((p) => new Vector2(p[0], p[1]));
  const id = an.map((p) => {
    const [y, u, v] = s(p);
    return m.s(p[0] ?? 0, y, p[1] ?? 0, u, v);
  });
  for (const [i0 = 0, i1 = 0, i2 = 0] of ShapeUtils.triangulateShape(c, [])) {
    const A = /** @type {Vector2} */ (c[i0]);
    const B = /** @type {Vector2} */ (c[i1]);
    const C = /** @type {Vector2} */ (c[i2]);
    const k = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
    const [a, b, d] = /** @type {[number, number, number]} */ ([id[i0], id[i1], id[i2]]);
    if (k < 0 !== dessous) m.tri(a, b, d);
    else m.tri(a, d, b);
  }
}

/** Dessus (ou dessous) plat. @param {Volumes} m @param {number[][]} an @param {number} y @param {Face} f @param {boolean} [dessous] */
export function dalle(m, an, y, f, dessous = false) {
  m.peindre(f.teinte ?? '#8f949a', f.style ?? 'zinc');
  const [x0 = 0, z0 = 0] = an[0] ?? [];
  nappe(m, an, (p) => [y, (p[0] ?? 0) - x0, (p[1] ?? 0) - z0], dessous);
}

/** Partie d'un contour du bon côté d'un demi-plan a·x + b·z + c ≥ 0. @param {number[][]} an @param {number[]} plan */
function garder(an, [a = 0, b = 0, c = 0]) {
  /** @type {number[][]} */
  const out = [];
  const d = (/** @type {number[]} */ p) => a * (p[0] ?? 0) + b * (p[1] ?? 0) + c;
  for (let i = 0; i < an.length; i += 1) {
    const p = /** @type {number[]} */ (an[i]);
    const q = /** @type {number[]} */ (an[(i + 1) % an.length]);
    const dp = d(p);
    const dq = d(q);
    if (dp >= 0) out.push(p);
    if (dp >= 0 !== dq >= 0) {
      const t = dp / (dp - dq);
      out.push([(p[0] ?? 0) + ((q[0] ?? 0) - (p[0] ?? 0)) * t, (p[1] ?? 0) + ((q[1] ?? 0) - (p[1] ?? 0)) * t]);
    }
  }
  return out;
}

/** Rectangle englobant le plus serré, u le long du faîtage. @param {number[][]} an @param {boolean} [travers] */
export function cadre(an, travers = false) {
  let best = { s: Infinity, c: 1, n: 0, u0: 0, u1: 0, v0: 0, v1: 0 };
  for (let i = 0; i < an.length; i += 1) {
    const p = /** @type {number[]} */ (an[i]);
    const q = /** @type {number[]} */ (an[(i + 1) % an.length]);
    const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0));
    if (L < 0.5) continue;
    const c = ((q[0] ?? 0) - (p[0] ?? 0)) / L;
    const n = ((q[1] ?? 0) - (p[1] ?? 0)) / L;
    const b = [Infinity, -Infinity, Infinity, -Infinity];
    for (const r of an) {
      const u = (r[0] ?? 0) * c + (r[1] ?? 0) * n;
      const v = -(r[0] ?? 0) * n + (r[1] ?? 0) * c;
      b[0] = Math.min(b[0] ?? 0, u);
      b[1] = Math.max(b[1] ?? 0, u);
      b[2] = Math.min(b[2] ?? 0, v);
      b[3] = Math.max(b[3] ?? 0, v);
    }
    const [u0 = 0, u1 = 0, v0 = 0, v1 = 0] = b;
    if ((u1 - u0) * (v1 - v0) < best.s - 0.01) best = { s: (u1 - u0) * (v1 - v0), c, n, u0, u1, v0, v1 };
  }
  let { c, n, u0, u1, v0, v1 } = best;
  // u' = v, v' = −u : quart de tour quand le grand côté est en travers.
  if ((u1 - u0 < v1 - v0) !== travers) [c, n, u0, u1, v0, v1] = [-n, c, v0, v1, -u1, -u0];
  const um = (u0 + u1) / 2;
  const vm = (v0 + v1) / 2;
  return { c, n, um, vm, U: Math.max(0.1, (u1 - u0) / 2), V: Math.max(0.1, (v1 - v0) / 2) };
}

/**
 * Toit à pans : hauteur affine par région (demi-plans dans le repère du faîtage), murs prolongés
 * jusqu'à la pente (pignons).
 * @param {Volumes} m @param {number[][]} an @param {number} y0 @param {number} y @param {ReturnType<typeof cadre>} k
 * @param {number[][][]} regions chaque demi-plan [a, b, c] : a·u + b·v + c ≥ 0
 * @param {(u: number, v: number) => number} h hauteur au-dessus de y
 * @param {Face} murs @param {Face} toit
 */
function pans(m, an, y0, y, k, regions, h, murs, toit) {
  const versCarte = (/** @type {number[]} */ [a = 0, b = 0, c = 0]) => [a * k.c - b * k.n, a * k.n + b * k.c, c - a * k.um - b * k.vm];
  const uv = (/** @type {number[]} */ p) => [(p[0] ?? 0) * k.c + (p[1] ?? 0) * k.n - k.um, -(p[0] ?? 0) * k.n + (p[1] ?? 0) * k.c - k.vm];
  const alt = (/** @type {number[]} */ p) => {
    const [u = 0, v = 0] = uv(p);
    return y + Math.max(0, h(u, v));
  };
  const plans = regions.map((r) => r.map(versCarte));
  an.forEach((p, i) => {
    const q = /** @type {number[]} */ (an[(i + 1) % an.length]);
    const ts = [0, 1];
    for (const [a = 0, b = 0, c = 0] of plans.flat()) {
      const dp = a * (p[0] ?? 0) + b * (p[1] ?? 0) + c;
      const dq = a * (q[0] ?? 0) + b * (q[1] ?? 0) + c;
      if (dp * dq < 0) ts.push(dp / (dp - dq));
    }
    ts.sort((a, b) => a - b);
    for (let j = 0; j + 1 < ts.length; j += 1) {
      const [t0 = 0, t1 = 0] = [ts[j], ts[j + 1]];
      if (t1 - t0 < 1e-3) continue;
      const A = [(p[0] ?? 0) + ((q[0] ?? 0) - (p[0] ?? 0)) * t0, (p[1] ?? 0) + ((q[1] ?? 0) - (p[1] ?? 0)) * t0];
      const B = [(p[0] ?? 0) + ((q[0] ?? 0) - (p[0] ?? 0)) * t1, (p[1] ?? 0) + ((q[1] ?? 0) - (p[1] ?? 0)) * t1];
      mur(m, A, B, y0, alt(A), alt(B), murs);
    }
  });
  m.peindre(toit.teinte ?? '#8f949a', toit.style ?? 'zinc');
  for (const r of plans) {
    const piece = r.reduce(garder, an);
    nappe(m, piece, (p) => {
      const [u = 0, v = 0] = uv(p);
      return [alt(p), u, v];
    });
  }
}

/**
 * Contour rentré de d mètres (un écart par côté, ou le même partout) ; null s'il se replie.
 * @param {number[][]} an trigonométrique @param {number | number[]} d
 * @param {boolean} [borne] un coin rentré qui sort du contour (mitoyen presque aligné, épingle de la donnée) reste à sa place : sinon le comble finit en pointe au-dessus de la rue
 */
export function retrait(an, d, borne = false) {
  const n = an.length;
  const ecart = (/** @type {number} */ i) => (typeof d === 'number' ? d : (d[(i + n) % n] ?? 0));
  const dir = an.map((p, i) => {
    const q = /** @type {number[]} */ (an[(i + 1) % n]);
    const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)) || 1;
    return [((q[0] ?? 0) - (p[0] ?? 0)) / L, ((q[1] ?? 0) - (p[1] ?? 0)) / L];
  });
  const out = an.map((p, i) => {
    const a = /** @type {number[]} */ (dir[(i + n - 1) % n]);
    const b = /** @type {number[]} */ (dir[i]);
    const da = ecart(i - 1);
    const db = ecart(i);
    // Intérieur : (−uz, ux). Les deux droites décalées se coupent en p + (b·da − a·db) / k.
    const k = (a[0] ?? 0) * (b[1] ?? 0) - (a[1] ?? 0) * (b[0] ?? 0);
    if (Math.abs(k) < 0.08) {
      const e = Math.max(da, db);
      return [(p[0] ?? 0) - (b[1] ?? 0) * e, (p[1] ?? 0) + (b[0] ?? 0) * e];
    }
    return [(p[0] ?? 0) + (-(a[0] ?? 0) * db + (b[0] ?? 0) * da) / k, (p[1] ?? 0) + (-(a[1] ?? 0) * db + (b[1] ?? 0) * da) / k];
  });
  if (borne) {
    const [cx = 0, cz = 0] = centre(an);
    out.forEach(([x = 0, z = 0], i) => {
      // Un rien vers le milieu : un coin posé sur le mur mitoyen est dedans.
      if (!dansPolygone(x + (cx - x) * 0.03, z + (cz - z) * 0.03, [an])) out[i] = /** @type {number[]} */ (an[i]);
    });
  }
  for (let i = 0; i < n; i += 1) {
    const p = /** @type {number[]} */ (out[i]);
    const q = /** @type {number[]} */ (out[(i + 1) % n]);
    const u = /** @type {number[]} */ (dir[i]);
    if (((q[0] ?? 0) - (p[0] ?? 0)) * (u[0] ?? 0) + ((q[1] ?? 0) - (p[1] ?? 0)) * (u[1] ?? 0) < -0.01) return null;
    if (ecart(i) > 0 && !dansPolygone(p[0] ?? 0, p[1] ?? 0, [an]) && Math.min(ecart(i - 1), ecart(i)) > 0) return null;
  }
  return aire(out) > aire(an) * 0.12 ? out : null;
}

/**
 * Comble à la mansarde : brisis raide à lucarnes, puis terrasson presque plat.
 * @param {Volumes} m @param {number[][]} an @param {number} y @param {number} ht hauteur du brisis
 * @param {{ ecarts?: number[], sans?: boolean[], brisis?: Face, dessus?: Face | null, mitoyen?: Face, borne?: boolean }} [o] ecarts : retrait par côté (0 : mur mitoyen) ; sans : côté collé à un voisin de même hauteur, pas de pignon ; dessus null : terrasson non écrit ; borne : voir `retrait`
 * @returns {number[][]} contour du terrasson
 */
export function mansarde(m, an, y, ht, o = {}) {
  const plein = o.ecarts ?? an.map(() => ht * 0.42);
  let haut = null;
  for (const k of [1, 0.7, 0.45, 0.25]) {
    haut = retrait(an, plein.map((e) => e * k), o.borne);
    if (haut) break;
  }
  if (!haut) {
    if (o.dessus !== null) dalle(m, an, y, o.dessus ?? {});
    return an;
  }
  const f = o.brisis ?? {};
  an.forEach((p, i) => {
    const j = (i + 1) % an.length;
    const q = /** @type {number[]} */ (an[j]);
    const P = /** @type {number[]} */ (haut[i]);
    const Q = /** @type {number[]} */ (haut[j]);
    const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0));
    if (L < 0.05 || o.sans?.[i]) return;
    const libre = (plein[i] ?? 0) > 0;
    const g = libre ? f : (o.mitoyen ?? { style: /** @type {Style} */ ('uni'), teinte: '#b9ad97' });
    const style = libre && L < (f.travee ?? 3) * 0.8 ? 'zinc' : (g.style ?? 'comble');
    m.peindre(g.teinte ?? '#6f7a86', style);
    const n = style === 'comble' ? Math.max(1, Math.round(L / (f.travee ?? 3))) : L;
    const v = style === 'comble' ? 1 : ht;
    m.carre([
      [p[0] ?? 0, y, p[1] ?? 0, 0, 0],
      [P[0] ?? 0, y + ht, P[1] ?? 0, 0, v],
      [Q[0] ?? 0, y + ht, Q[1] ?? 0, n, v],
      [q[0] ?? 0, y, q[1] ?? 0, n, 0],
    ]);
  });
  if (o.dessus !== null) dalle(m, haut, y + ht, o.dessus ?? {});
  return haut;
}

/** Coupole ou flèche sur un contour, vers son centre. @param {Volumes} m @param {number[][]} an @param {number} y @param {number} ht @param {Face} f @param {number[][]} coupe [part du rayon, part de la hauteur] du bas vers le haut */
function calotte(m, an, y, ht, f, coupe) {
  const [cx = 0, cz = 0] = centre(an);
  m.peindre(f.teinte ?? '#6f7a86', f.style ?? 'zinc');
  const n = an.length;
  /** @type {number[]} */
  let bas = [];
  for (const [r = 0, h = 0] of coupe) {
    /** @type {number[]} */
    const rang = [];
    if (r <= 0) rang.push(m.s(cx, y + ht * h, cz, 0, h));
    else for (let i = 0; i <= n; i += 1) {
      const p = /** @type {number[]} */ (an[i % n]);
      rang.push(m.s(cx + ((p[0] ?? 0) - cx) * r, y + ht * h, cz + ((p[1] ?? 0) - cz) * r, i, h));
    }
    for (let i = 0; i < n && bas.length; i += 1) {
      if (rang.length === 1) m.tri(/** @type {number} */ (bas[i]), /** @type {number} */ (rang[0]), /** @type {number} */ (bas[i + 1]));
      else m.quad(/** @type {number} */ (bas[i]), /** @type {number} */ (rang[i]), /** @type {number} */ (rang[i + 1]), /** @type {number} */ (bas[i + 1]));
    }
    bas = rang;
  }
}
const COUPOLE = Array.from({ length: 7 }, (_, k) => [k === 6 ? 0 : Math.cos((k * Math.PI) / 12), Math.sin((k * Math.PI) / 12)]);

/** Formes de toit d'OpenStreetMap (roof:shape) → les nôtres. @type {Record<string, string>} */
export const TOITS_OSM = {
  flat: 'plat',
  pyramidal: 'pyramide',
  cone: 'pyramide',
  dome: 'dome',
  onion: 'dome',
  gabled: 'pignon',
  saltbox: 'pignon',
  hipped: 'croupe',
  'half-hipped': 'croupe',
  side_hipped: 'croupe',
  skillion: 'appentis',
  round: 'berceau',
  gambrel: 'brise',
  mansard: 'mansarde',
  quadruple_saltbox: 'mansarde',
};

/**
 * Volume complet : murs de y0 à l'égout, puis toit de hauteur ht.
 * @param {Volumes} m
 * @param {{ an: number[][], y0: number, y1: number, bulbe?: import('./coupoles.mjs').Habit, toit?: string, ht?: number, travers?: boolean, direction?: number, mur?: Face, couvert?: Face }} v
 *   y1 : sommet, toit compris ; direction : sens de la pente d'un appentis, en degrés depuis le nord
 */
export function volume(m, v) {
  const an = v.an;
  const murs = v.mur ?? {};
  const couvert = v.couvert ?? {};
  const toit = v.toit ?? 'plat';
  const ht = toit === 'plat' ? 0 : Math.max(0.05, Math.min(v.ht ?? 3, v.y1 - v.y0));
  const y = v.y1 - ht;
  if (toit === 'plat') {
    extruder(m, an, v.y0, y, murs);
    dalle(m, an, y, couvert);
  } else if (toit === 'pyramide' || toit === 'dome') {
    extruder(m, an, v.y0, y, murs);
    calotte(m, an, y, ht, couvert, toit === 'dome' ? COUPOLE : [[1, 0], [0, 1]]);
  } else if (toit === 'bulbe') {
    // Bulbe un peu plus large que son tambour, posé dessus.
    extruder(m, an, v.y0, y + 0.1, murs);
    dalle(m, an, y, couvert);
    const [x = 0, z = 0] = centre(an);
    bulbe(m, x, z, y, Math.max(...an.map((p) => Math.hypot((p[0] ?? 0) - x, (p[1] ?? 0) - z))) * (v.bulbe?.ampleur ?? 1.3), ht, v.bulbe);
  } else if (toit === 'mansarde') {
    extruder(m, an, v.y0, y, murs);
    mansarde(m, an, y, ht, { brisis: { style: 'comble', ...couvert }, dessus: { ...couvert, style: 'zinc' } });
  } else {
    const k = cadre(an, v.travers);
    if (toit === 'appentis') {
      // La pente descend vers `direction` : hauteur nulle au bord de ce côté.
      const a = ((v.direction ?? 0) * Math.PI) / 180;
      const [dx, dz] = [Math.sin(a), -Math.cos(a)];
      const t = an.map((p) => (p[0] ?? 0) * dx + (p[1] ?? 0) * dz);
      const t1 = Math.max(...t);
      const t0 = Math.min(...t);
      const h = (/** @type {number} */ x, /** @type {number} */ z) => (ht * (t1 - (x * dx + z * dz))) / Math.max(0.1, t1 - t0);
      pans(m, an, v.y0, y, { ...k, c: 1, n: 0, um: 0, vm: 0 }, [[]], h, murs, couvert);
    } else if (toit === 'croupe') {
      const e = Math.max(0, k.U - k.V);
      const h = (/** @type {number} */ u, /** @type {number} */ w) => ht * Math.min((k.V - Math.abs(w)) / k.V, (k.U - Math.abs(u)) / k.V);
      const regions = [
        [[0, 1, 0], [-1, 1, e], [1, 1, e]],
        [[0, -1, 0], [-1, -1, e], [1, -1, e]],
        [[1, -1, -e], [1, 1, -e]],
        [[-1, -1, -e], [-1, 1, -e]],
      ];
      pans(m, an, v.y0, y, k, regions, h, murs, couvert);
    } else {
      // Profil constant le long du faîtage : pignon, berceau, comble brisé.
      const profil = toit === 'berceau' ? [[-1, 0], [-0.92, 0.4], [-0.7, 0.72], [-0.36, 0.93], [0, 1], [0.36, 0.93], [0.7, 0.72], [0.92, 0.4], [1, 0]] : toit === 'brise' ? [[-1, 0], [-0.7, 0.66], [0, 1], [0.7, 0.66], [1, 0]] : [[-1, 0], [0, 1], [1, 0]];
      const h = (/** @type {number} */ _u, /** @type {number} */ w) => {
        const t = Math.max(-1, Math.min(1, w / k.V));
        for (let i = 0; i + 1 < profil.length; i += 1) {
          const [a = 0, ha = 0] = /** @type {number[]} */ (profil[i]);
          const [b = 0, hb = 0] = /** @type {number[]} */ (profil[i + 1]);
          if (t <= b) return ht * (ha + ((hb - ha) * (t - a)) / (b - a));
        }
        return 0;
      };
      const regions = profil.slice(1).map(([b = 0], i) => [
        [0, 1, -(profil[i]?.[0] ?? 0) * k.V],
        [0, -1, b * k.V],
      ]);
      pans(m, an, v.y0, y, k, regions, h, murs, couvert);
    }
  }
}

/** Disque vertical (rosace, cadran), u et v de −1 à 1. @param {Volumes} m @param {number[]} c centre [x, y, z] @param {number[]} n normale [nx, nz] @param {number} r @param {Face} f @param {number} [cotes] */
export function disque(m, c, n, r, f, cotes = 20) {
  m.peindre(f.teinte ?? '#ffe2ad', f.style ?? 'horloge');
  const L = Math.hypot(n[0] ?? 0, n[1] ?? 0) || 1;
  // Vu de face, la droite est (nz, −nx) dans le repère X est, Z sud.
  const dx = (n[1] ?? 0) / L;
  const dz = -(n[0] ?? 0) / L;
  const o = m.s(c[0] ?? 0, c[1] ?? 0, c[2] ?? 0, 0, 0);
  const bord = Array.from({ length: cotes }, (_, i) => {
    const a = (2 * Math.PI * i) / cotes;
    return m.s((c[0] ?? 0) + dx * r * Math.cos(a), (c[1] ?? 0) + r * Math.sin(a), (c[2] ?? 0) + dz * r * Math.cos(a), Math.cos(a), Math.sin(a));
  });
  bord.forEach((a, i) => m.tri(o, a, /** @type {number} */ (bord[(i + 1) % cotes])));
}

/** Panneau de fer à claire-voie, à deux faces par la matière : u et v en mailles. @param {Volumes} m @param {number[][]} q quatre points [x, y, z] @param {number} nu @param {number} nv @param {string | Rvb} teinte @param {Style} [style] */
export function panneau(m, q, nu, nv, teinte, style = 'treillis') {
  m.peindre(teinte, style);
  const uv = [[0, 0], [nu, 0], [nu, nv], [0, nv]];
  m.carre(q.map((p, i) => [...p, ...(uv[i] ?? [])]));
}
