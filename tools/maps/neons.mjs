// @ts-check
// Ville de néons (carte.json, « bati »: « neon ») : ce qui s'accroche aux immeubles et passe au-dessus de la rue.
// Enseignes debout empilées par étage, bandeaux des boutiques, panneaux de toit, écrans animés, liserés de
// lumière, fils électriques, passerelles et viaducs avec leur métro. Un seul rôle de maillage (« neon »), un appel
// de dessin par tronçon ; le dessin vient de l'atlas des mots (enseignes.mjs) et du nuanceur
// (src/drive/scene/villeNeon.ts), la teinte et le style sont portés par les sommets. Tout est décrit dans carte.json :
// zones, écrans, viaducs, fils. Déterministe.

import { Grille } from './enrichissement.mjs';
import { dansPolygone, hasard } from './geom2d.mjs';
import { distanceParcs } from './pave.mjs';

/** Style d'un sommet : quatre bits hauts de l'alpha ; les quatre bits bas en sont la variante. Mêmes rangs dans src/drive/scene/villeNeon.ts. */
export const STYLES = Object.freeze({ mat: 0, caisson: 1, tube: 2, ecran: 3, metro: 4, lumiere: 5, foule: 6, grillage: 7, bande: 8, pneus: 9, stands: 10, guirlande: 11, lisiere: 12 });
/** Motifs des écrans, dans l'ordre du nuanceur : jamais un mot, une marque ni un personnage. */
export const MOTIFS = Object.freeze(['vagues', 'poissons', 'ecailles', 'pluie']);

/** Teintes des enseignes (sRGB). */
const VIVES = [[255, 38, 40], [255, 52, 150], [255, 128, 24], [255, 200, 26], [34, 214, 110], [26, 190, 255], [44, 84, 255], [255, 240, 220]];
const BLANC = [255, 250, 240];
/** Case vide de l'atlas : un caisson sans mot. */
const VIDE = [15.5, 7.5, 15.5, 7.5];
/** Un viaduc ou un fil passe au moins à cette hauteur au-dessus de la chaussée, m (tools/maps/couverture.mjs). */
export const GABARIT = 4.6;

/**
 * @typedef {{ an: number[][], h: number, y: number, c: number, vus?: Uint8Array }} BatiNeon contour trigonométrique, hauteur, sol, tronçon
 * @typedef {{ de: number, a: number, densite: number, ecrans?: number, serre?: number }} Zone abscisses, part des façades habillées, part des écrans, part des vides bâtis
 * @typedef {{ s: number, cote: string, largeur: number, hauteur: number, y: number, motif: string }} Ecran
 * @typedef {{ s: number, angle: number, portee: number, largeur: number, dessous: number, metro?: boolean, teinte?: number[] }} Viaduc
 * @typedef {{ de: number, a: number, cote: string }} Fils
 * @typedef {{ jeu: string, partout?: number, serre?: number, zones?: Zone[], ecrans?: Ecran[], viaducs?: Viaduc[], fils?: Fils[] }} Neons
 */

/** Pose des quadrilatères teintés dans un assembleur. */
export class Pinceau {
  /** @param {import('./maillage.mjs').Assembleur} m */
  constructor(m) {
    this.m = m;
    m.couleur ??= [];
    m.uv ??= [];
  }
  /**
   * Quatre coins, dans le sens trigonométrique vu de la face visible.
   * @param {number[][]} coins x, y, z @param {number[]} uv u0, v0 (coin bas gauche), u1, v1 (coin haut droit)
   * @param {number[]} teinte @param {number} style @param {number} variante
   */
  quad(coins, [u0 = 0, v0 = 0, u1 = 0, v1 = 0], [r = 0, g = 0, b = 0], style, variante = 0) {
    const U = [u0, u1, u1, u0];
    const V = [v0, v0, v1, v1];
    const ids = coins.map(([x = 0, y = 0, z = 0], k) => {
      this.m.couleur?.push(r, g, b, style * 16 + variante);
      return this.m.sommetUV(x, y, z, U[k] ?? 0, V[k] ?? 0);
    });
    this.m.quad(ids[0] ?? 0, ids[1] ?? 0, ids[2] ?? 0, ids[3] ?? 0);
  }
  /**
   * Panneau debout, centré en (x, z), tourné vers la normale (nx, nz).
   * @param {number} x @param {number} z @param {number} nx @param {number} nz @param {number} l @param {number} y0 @param {number} y1
   * @param {number[]} uv @param {number[]} teinte @param {number} style @param {number} [variante]
   */
  panneau(x, z, nx, nz, l, y0, y1, uv, teinte, style, variante) {
    const [rx, rz] = [(nz * l) / 2, (-nx * l) / 2];
    this.quad([[x - rx, y0, z - rz], [x + rx, y0, z + rz], [x + rx, y1, z + rz], [x - rx, y1, z - rz]], uv, teinte, style, variante);
  }
  /** Boîte sans fond ni dessus, axes (ux, uz) et sa perpendiculaire. @param {number} x @param {number} z @param {number} ux @param {number} uz @param {number} l @param {number} p @param {number} y0 @param {number} y1 @param {number[]} teinte */
  poteau(x, z, ux, uz, l, p, y0, y1, teinte) {
    for (const [nx, nz, d, w] of [[ux, uz, l / 2, p], [-ux, -uz, l / 2, p], [-uz, ux, p / 2, l], [uz, -ux, p / 2, l]])
      this.panneau(x + (nx ?? 0) * (d ?? 0), z + (nz ?? 0) * (d ?? 0), nx ?? 0, nz ?? 0, w ?? 0, y0, y1, VIDE, teinte, STYLES.mat);
  }
}

/** Rectangle d'atlas d'un mot : coin bas gauche, coin haut droit. @param {import('./enseignes.mjs').Case} c */
const uvMot = (c) => [c.x, c.y + c.h, c.x + c.l, c.y];

/** @typedef {{ s: number, rayon: number, foule?: number }} Place grand carrefour piéton : abscisse, distance de l'entrée au centre (m), personnes qui attendent */

/** Densité des enseignes, part d'écrans et part des vides bâtis à l'abscisse `s`. @param {Neons} conf @param {number} s */
export function densiteEn(conf, s) {
  const z = (conf.zones ?? []).find((q) => s >= q.de && s < q.a);
  return { densite: z?.densite ?? conf.partout ?? 0, ecrans: z?.ecrans ?? 0, serre: z?.serre ?? conf.serre ?? 0 };
}

/**
 * Immeubles étroits au bord du trottoir, là où la donnée laisse un vide entre la rue et ses façades : la chaussée du jeu est plus
 * étroite que les grandes avenues. Jamais sur une rue voisine, un parc, un immeuble ni le tablier d'un viaduc.
 * @param {{ conf: Neons, longueur: number, rail: (s: number) => PointRail, proche: (x: number, z: number, r: number) => (PointRail & { d: number }) | null,
 *   batis: BatiNeon[], rues: Grille<number>, parc: (x: number, z: number) => boolean, tabliers: Parameters<typeof sousTablier>[0], places?: Place[] }} o rues : demi-largeur par point
 * @returns {Array<{ an: number[][], h: number, c: number }>}
 */
export function comblerRue({ conf, longueur, rail, proche, batis, rues, parc, tabliers, places = [] }) {
  /** @type {Grille<number[][]>} */
  const g = new Grille(40);
  const ranger = (/** @type {number[][]} */ an) => g.ajouter(an.reduce((s, p) => s + (p[0] ?? 0), 0) / an.length, an.reduce((s, p) => s + (p[1] ?? 0), 0) / an.length, an);
  for (const b of batis) ranger(b.an);
  const out = [];
  for (const cote of [-1, 1])
    for (let s = 3; s < longueur - 10; ) {
      // Autour d'un carrefour à foule : de plus grands immeubles, en retrait derrière elle.
      const place = places.find((q) => q.foule && Math.abs(q.s - s) < q.rayon + 80);
      const w = (place ? 11.5 : 5.4) + 4 * hasard(Math.round(s * 3), 41 * cote);
      const p = rail(s + w / 2);
      const debut = s;
      s += w + 0.05;
      if (hasard(Math.round(debut), 77 * cote) > densiteEn(conf, p.s).serre) continue;
      const [nx, nz] = [-p.tz * cote, p.tx * cote];
      for (const profondeur of [10, 6.5, 4]) {
        const P = (/** @type {number} */ u, /** @type {number} */ v) => [p.x + p.tx * u + nx * v, p.z + p.tz * u + nz * v];
        const v0 = p.e + (place && Math.abs(place.s - debut) < place.rayon + 14 ? 7 : 1.5);
        const v1 = v0 + profondeur;
        const an = cote > 0 ? [P(-w / 2, v0), P(w / 2, v0), P(w / 2, v1), P(-w / 2, v1)] : [P(w / 2, v0), P(-w / 2, v0), P(-w / 2, v1), P(w / 2, v1)];
        const essais = [-1, -0.5, 0, 0.5, 1].flatMap((a) => [0, 0.5, 1].map((b) => P((a * w) / 2, v0 + (v1 - v0) * b)));
        const pris = essais.some(([x = 0, z = 0]) => {
          const q = proche(x, z, 14);
          return (q && q.d < q.e + 0.9) || parc(x, z) || rues.proches(x, z, 6).some((r) => r.d < r.v + 0.8) || g.proches(x, z, 60).some(({ v }) => dansPolygone(x, z, [v]));
        });
        if (pris || sousTablier(tabliers, an)) continue;
        out.push({ an, h: (place ? 22 : 9) + Math.floor(hasard(Math.round(debut * 7), 13 * cote) ** 1.5 * 8.99) * 3.3, c: p.c });
        ranger(an);
        break;
      }
    }
  return out;
}

/**
 * Étages d'un bâtiment dont la donnée ne dit pas la hauteur : tirés entre `de` et `a`, d'après son emprise.
 * @param {Array<{ surface: number, de: number, a: number }>} regles par emprise croissante @param {number} surface @param {number} tirage 0 à 1
 */
export function etagesParDefaut(regles, surface, tirage) {
  const r = regles.find((q) => surface < q.surface) ?? regles[regles.length - 1];
  return r ? r.de + Math.floor(tirage * (r.a - r.de + 0.999)) : 2;
}

/** Le tablier d'un viaduc passe-t-il au-dessus du contour ? @param {Array<{ x: number, z: number, ux: number, uz: number, portee: number, largeur: number }>} tabliers @param {number[][]} an */
export function sousTablier(tabliers, an) {
  return tabliers.some((t) => {
    const dedans = (/** @type {number} */ x, /** @type {number} */ z) => {
      const [dx, dz] = [x - t.x, z - t.z];
      return Math.abs(dx * t.ux + dz * t.uz) < t.portee && Math.abs(-dx * t.uz + dz * t.ux) < t.largeur / 2 + 0.6;
    };
    return an.some((p, i) => {
      const q = /** @type {number[]} */ (an[(i + 1) % an.length]);
      const [ax = 0, az = 0] = p;
      const [bx = 0, bz = 0] = q;
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
      for (let k = 0; k < n; k += 1) if (dedans(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)) return true;
      return false;
    });
  });
}

/**
 * @typedef {{ i: number, s: number, c: number, x: number, y: number, z: number, tx: number, tz: number, e: number, ye: number }} PointRail
 * @typedef {{
 *   conf: Neons, cases: import('./enseignes.mjs').Case[], batis: BatiNeon[], commerces: Grille<number>,
 *   maille: (c: number) => import('./maillage.mjs').Assembleur, sol: (x: number, z: number) => number,
 *   rail: (s: number) => PointRail, proche: (x: number, z: number, r: number) => (PointRail & { d: number }) | null,
 *   poser: (nature: 'lampion' | 'distributeur' | 'poteau', c: number, x: number, y: number, z: number, cap: number) => void,
 *   lueur: (c: number, x: number, y: number, z: number, teinte: number[]) => void, longueur: number
 * }} Chantier
 */

/**
 * Un arbre tient-il ici ? Son tronc reste à 2,5 m au moins de tout immeuble, de la donnée ou ajouté par `comblerRue`.
 * @param {Array<{ an: number[][] }>} batis @returns {(x: number, z: number) => boolean}
 */
export function horsDesMurs(batis) {
  const d = distanceParcs(batis.map((b) => b.an.flat()));
  return (x, z) => d(x, z) >= 2.5;
}

/** Position et direction du tablier d'un viaduc. @param {Viaduc} v @param {(s: number) => PointRail} rail */
export function tablier(v, rail) {
  const p = rail(v.s);
  const a = (v.angle * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return { x: p.x, z: p.z, ux: p.tx * c - p.tz * s, uz: p.tx * s + p.tz * c, portee: v.portee, largeur: v.largeur, y: p.y + v.dessous, c: p.c };
}

/** @param {Chantier} ch @param {Viaduc} v */
function batirViaduc(ch, v) {
  const t = tablier(v, ch.rail);
  const p = new Pinceau(ch.maille(t.c));
  const beton = v.teinte ?? [122, 124, 126];
  const [nx, nz] = [-t.uz, t.ux];
  const [L, w] = [v.portee, v.largeur / 2];
  const P = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ y) => [t.x + t.ux * a + nx * b, t.y + y, t.z + t.uz * a + nz * b];
  const pas = L / 4;
  for (let k = -4; k < 4; k += 1) {
    const [a, b] = [k * pas, (k + 1) * pas];
    // Dessous (vu d'en bas), deux réglettes, dessus, puis la poutre et le garde-corps de chaque rive.
    p.quad([P(a, -w, 0), P(b, -w, 0), P(b, w, 0), P(a, w, 0)], VIDE, beton, STYLES.mat, 1);
    for (const u of [-0.5, 0.5]) p.quad([P(a + 1, w * u - 0.09, -0.04), P(b - 1, w * u - 0.09, -0.04), P(b - 1, w * u + 0.09, -0.04), P(a + 1, w * u + 0.09, -0.04)], VIDE, [255, 226, 180], STYLES.lumiere, 2);
    p.quad([P(a, w, 1.1), P(b, w, 1.1), P(b, -w, 1.1), P(a, -w, 1.1)], VIDE, [70, 70, 72], STYLES.mat);
    for (const c of [-1, 1]) {
      const [q, r] = c > 0 ? [b, a] : [a, b];
      p.quad([P(r, c * w, 0), P(q, c * w, 0), P(q, c * w, 1.2), P(r, c * w, 1.2)], VIDE, beton, STYLES.mat, 1);
      p.quad([P(r, c * w, 1.2), P(q, c * w, 1.2), P(q, c * w, 2.3), P(r, c * w, 2.3)], VIDE, v.metro ? [96, 112, 104] : [150, 168, 176], STYLES.mat);
      p.quad([P(r, c * (w + 0.03), 1.12), P(q, c * (w + 0.03), 1.12), P(q, c * (w + 0.03), 1.22), P(r, c * (w + 0.03), 1.22)], VIDE, v.metro ? [255, 60, 60] : [60, 200, 255], STYLES.lumiere, 1);
    }
  }
  // Piles par paires, jamais sur la chaussée ni sur un trottoir, d'où que la route passe.
  for (let a = -L + 2; a <= L - 2; a += 4)
    for (const u of [-0.55, 0.55]) {
      const [x = 0, , z = 0] = P(a, w * u, 0);
      const q = ch.proche(x, z, 40);
      if (q && q.d < q.e + 1.2) continue;
      // Une travée sur trois, et toujours la première après la route.
      if (Math.round((a + L) / 4) % 3 && !(q && q.d < q.e + 5.2)) continue;
      const pied = ch.sol(x, z) - 0.4;
      if (pied < t.y) p.poteau(x, z, t.ux, t.uz, 1, 1, pied, t.y, [104, 106, 108]);
    }
  if (!v.metro) return;
  // Le métro ne bouge pas : ses flancs couvrent la voie, le nuanceur y fait passer la rame et efface le reste.
  for (const c of [-1, 1]) {
    const f = c * 1.45;
    const [q, r] = c > 0 ? [-L, L] : [L, -L];
    p.quad([P(q, f, 1.3), P(r, f, 1.3), P(r, f, 4.9), P(q, f, 4.9)], [q, 0, r, 3.6], [220, 224, 226], STYLES.metro);
  }
  p.quad([P(-L, 1.45, 4.9), P(L, 1.45, 4.9), P(L, -1.45, 4.9), P(-L, -1.45, 4.9)], [-L, 3.5, L, 3.5], [200, 204, 206], STYLES.metro);
}

/** Fils électriques d'un côté de la rue, leurs poteaux, et quelques traversées. @param {Chantier} ch @param {Fils} f @param {(x: number, z: number) => boolean} bati */
function tendreFils(ch, f, bati) {
  const cote = f.cote === 'gauche' ? -1 : 1;
  /** @type {{ x: number, y: number, z: number, c: number } | null} */
  let prec = null;
  let rang = 0;
  for (let s = f.de; s <= f.a; s += 27) {
    const p = ch.rail(s);
    const [nx, nz] = [-p.tz * cote, p.tx * cote];
    const [x, z] = [p.x + nx * (p.e + 0.2), p.z + nz * (p.e + 0.2)];
    if (bati(x, z)) {
      prec = null;
      continue;
    }
    const y = ch.sol(x, z);
    ch.poser('poteau', p.c, x, y, z, Math.atan2(-nx, -nz));
    const pin = new Pinceau(ch.maille(p.c));
    /** @param {number[]} a @param {number[]} b @param {number} fleche @param {number} ep */
    const fil = ([ax = 0, ay = 0, az = 0], [bx = 0, by = 0, bz = 0], fleche, ep) => {
      const L = Math.hypot(bx - ax, bz - az) || 1;
      const [px, pz] = [(-(bz - az) / L) * ep, ((bx - ax) / L) * ep];
      const Q = (/** @type {number} */ t) => [ax + (bx - ax) * t, ay + (by - ay) * t - fleche * 4 * t * (1 - t), az + (bz - az) * t];
      for (let k = 0; k < 4; k += 1) {
        const [q = [], r = []] = [Q(k / 4), Q((k + 1) / 4)];
        // Ruban vu d'en dessous : la rue le regarde toujours d'en bas.
        pin.quad([[(q[0] ?? 0) - px, q[1] ?? 0, (q[2] ?? 0) - pz], [(r[0] ?? 0) - px, r[1] ?? 0, (r[2] ?? 0) - pz], [(r[0] ?? 0) + px, r[1] ?? 0, (r[2] ?? 0) + pz], [(q[0] ?? 0) + px, q[1] ?? 0, (q[2] ?? 0) + pz]], VIDE, [9, 9, 11], STYLES.mat);
      }
    };
    if (prec) {
      for (const [h, d, ep] of [[9.5, -0.7, 0.022], [9.5, 0.7, 0.022], [8.6, 0.5, 0.022], [7.3, 0.12, 0.05], [6.9, 0.12, 0.035]])
        fil([prec.x - nx * (d ?? 0), prec.y + (h ?? 0), prec.z - nz * (d ?? 0)], [x - nx * (d ?? 0), y + (h ?? 0), z - nz * (d ?? 0)], 0.45, ep ?? 0.02);
    }
    // Une traversée de rue tous les deux poteaux.
    if (rang % 2) fil([x, y + 8.4, z], [p.x - nx * (p.e + 2), p.ye + 7.6, p.z - nz * (p.e + 2)], 0.35, 0.03);
    prec = { x, y, z, c: p.c };
    rang += 1;
  }
}

/** Personnes par groupe posé (src/drive/scene/mobilier.ts, `fouleGeometry`). */
export const PAR_GROUPE = 5;

/**
 * La foule d'un grand carrefour : des groupes au bord du passage, derrière le trottoir où l'on roule, les plus près d'abord.
 * @param {Place} place
 * @param {{ rail: (s: number) => PointRail, libre: (x: number, z: number) => boolean }} o libre : ni chaussée, ni mur, ni rue voisine
 * @returns {Array<{ x: number, z: number, cap: number, c: number }>}
 */
export function poserFoule(place, { rail, libre }) {
  /** @type {Array<{ x: number, z: number, cap: number, c: number, rang: number }>} */
  const l = [];
  const bout = place.rayon + 12;
  for (const cote of [-1, 1])
    for (let v = -bout; v <= bout; v += 1.8)
      for (let k = 0; k < 4; k += 1) {
        const n = Math.round((v + 50) * 10) + k * 1000;
        const p = rail(place.s + v);
        const u = p.e + 1.3 + k * 1.45 + 0.7 * hasard(n, 5 * cote);
        const t = 1.1 * (hasard(n, 9 * cote) - 0.5);
        const [x, z] = [p.x - p.tz * cote * u + p.tx * t, p.z + p.tx * cote * u + p.tz * t];
        if (!libre(x, z)) continue;
        // Face à la route, un peu tournés au hasard ; serrés devant les deux passages, clairsemés ailleurs.
        l.push({ x, z, c: p.c, cap: Math.atan2(p.tz * cote, -p.tx * cote) + 1.8 * (hasard(n, 13 * cote) - 0.5), rang: Math.abs(Math.abs(v) - place.rayon) + k * 1.5 + 16 * hasard(n, 17 * cote) });
      }
  return l.sort((a, b) => a.rang - b.rang).slice(0, Math.ceil((place.foule ?? 0) / PAR_GROUPE));
}

/** Habille la ville. @param {Chantier} ch */
export function poserNeons(ch) {
  const { conf } = ch;
  const debout = ch.cases.filter((c) => c.debout);
  const couches = ch.cases.filter((c) => !c.debout && c.genre !== 'etage');
  const seuls = debout.filter((c) => c.h === 1);
  const etages = ch.cases.filter((c) => c.genre === 'etage');
  /** @template T @param {T[]} l @param {number} h @returns {T} */
  const tirer = (l, h) => /** @type {T} */ (l[Math.min(l.length - 1, Math.floor(h * l.length))]);
  const bilan = { facades: 0, enseignes: 0, ecrans: 0, lampions: 0, distributeurs: 0, poteaux: 0, viaducs: 0, foule: 0 };

  /** @type {Grille<BatiNeon>} */
  const gBatis = new Grille(40);
  for (const b of ch.batis) {
    const [x, z] = [b.an.reduce((s, p) => s + (p[0] ?? 0), 0) / b.an.length, b.an.reduce((s, p) => s + (p[1] ?? 0), 0) / b.an.length];
    gBatis.ajouter(x, z, b);
  }
  const bati = (/** @type {number} */ x, /** @type {number} */ z) => gBatis.proches(x, z, 70).some(({ v }) => dansPolygone(x, z, [v.an]));

  // Façades du premier rang : tournées vers la route, sans rien entre les deux.
  /** @type {Array<{ b: BatiNeon, p: PointRail & { d: number }, x: number, z: number, nx: number, nz: number, L: number, h: number }>} */
  const facades = [];
  for (const b of ch.batis)
    for (let i = 0; i < b.an.length; i += 1) {
      if (b.vus && !b.vus[i]) continue;
      const [ax = 0, az = 0] = b.an[i] ?? [];
      const [bx = 0, bz = 0] = b.an[(i + 1) % b.an.length] ?? [];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 3.4) continue;
      const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
      const [nx, nz] = [(bz - az) / L, -(bx - ax) / L];
      const p = ch.proche(x, z, 34);
      if (!p || p.d > p.e + 18 || ((p.x - x) * nx + (p.z - z) * nz) / Math.max(p.d, 0.1) < 0.42) continue;
      let libre = true;
      for (let d = 1; d < p.d - p.e && libre; d += 2) if (bati(x + ((p.x - x) / p.d) * d, z + ((p.z - z) / p.d) * d)) libre = false;
      if (libre) facades.push({ b, p, x, z, nx, nz, L, h: b.h });
    }

  // Écrans voulus par la carte : sur la meilleure façade du côté demandé.
  const prises = new Set();
  /** @param {typeof facades[0]} f @param {number} l @param {number} hh @param {number} y @param {number} motif @param {number} graine */
  const ecran = (f, l, hh, y, motif, graine) => {
    const pin = new Pinceau(ch.maille(f.b.c));
    const y0 = f.b.y + Math.min(y, Math.max(4.6, f.h - hh - 0.3));
    const [x, z] = [f.x + f.nx * 0.55, f.z + f.nz * 0.55];
    pin.panneau(x - f.nx * 0.06, z - f.nz * 0.06, f.nx, f.nz, l + 0.7, y0 - 0.35, y0 + hh + 0.35, VIDE, [14, 15, 18], STYLES.mat);
    pin.panneau(x, z, f.nx, f.nz, l, y0, y0 + hh, [0, 0, l / hh, 1], [Math.round(graine * 255), 0, 0], STYLES.ecran, motif);
    ch.lueur(f.b.c, x + f.nx * 3, y0 + hh * 0.35, z + f.nz * 3, [[0.5, 1.4, 2.4], [0.5, 1.8, 2.2], [2.4, 0.8, 1.2], [1.2, 0.8, 2.6]][motif] ?? [1, 1, 1]);
    prises.add(f);
    bilan.ecrans += 1;
  };
  for (const e of conf.ecrans ?? []) {
    const cote = e.cote === 'gauche' ? -1 : 1;
    const f = facades
      .filter((q) => !prises.has(q) && q.h >= e.hauteur + 5 && q.L >= Math.min(8, e.largeur * 0.7) && ((q.x - q.p.x) * -q.p.tz + (q.z - q.p.z) * q.p.tx) * cote > 0)
      .sort((a, b) => Math.abs(a.p.s - e.s) - a.L - (Math.abs(b.p.s - e.s) - b.L))[0];
    if (!f || Math.abs(f.p.s - e.s) > 90) throw new Error(`écran à ${e.s} m : aucune façade assez grande de ce côté`);
    const l = Math.min(e.largeur, f.L * 0.94);
    ecran(f, l, Math.min(e.hauteur, l * 1.4), e.y, Math.max(0, MOTIFS.indexOf(e.motif)), hasard(Math.round(e.s), 3));
  }

  for (const f of facades) {
    const { b, p, x, z, nx, nz, L, h } = f;
    const H = (/** @type {number} */ k) => hasard(Math.round(x * 4) + k * 131, Math.round(z * 4) - k * 57);
    const zone = densiteEn(conf, p.s);
    const commerce = ch.commerces.proches(x, z, 13).length > 0;
    if (H(0) > (commerce ? Math.max(zone.densite, 0.7) : zone.densite)) continue;
    bilan.facades += 1;
    const pin = new Pinceau(ch.maille(b.c));
    const [rx, rz] = [nz, -nx];
    const teinte = tirer(VIVES, H(1));
    const vif = zone.densite >= 0.6;
    const base = Math.max(b.y, p.ye - 0.6);

    // Bandeau de la boutique : une bande éclairée, ses mots en relief.
    if (h > 4.4) {
      const [y0, y1] = [base + 3.15, base + 4.05];
      const clair = H(2) < 0.35;
      pin.panneau(x + nx * 0.32, z + nz * 0.32, nx, nz, L * 0.97, y0, y1, VIDE, teinte, STYLES.caisson, clair ? 1 : 0);
      pin.quad([[x - rx * L * 0.48, y0, z - rz * L * 0.48], [x + rx * L * 0.48, y0, z + rz * L * 0.48], [x + rx * L * 0.48 + nx * 0.32, y0, z + rz * L * 0.48 + nz * 0.32], [x - rx * L * 0.48 + nx * 0.32, y0, z - rz * L * 0.48 + nz * 0.32]], VIDE, BLANC, STYLES.lumiere, 1);
      const pas = 5.2;
      const n = Math.max(1, Math.floor(L / pas));
      for (let k = 0; k < n; k += 1) {
        const mot = tirer(couches, H(10 + k));
        const l = Math.min(mot.l * 0.86, L * 0.9);
        const t = (k + 0.5 - n / 2) * (L / n);
        pin.panneau(x + rx * t + nx * 0.36, z + rz * t + nz * 0.36, nx, nz, l, y0 + 0.02, y1 - 0.02, uvMot(mot), teinte, STYLES.caisson, clair ? 1 : 0);
      }
      // À 2,6 m du mur : plus près, elle blanchit la façade autour du bandeau.
      ch.lueur(b.c, x + nx * 2.6, y0 - 0.2, z + nz * 2.6, teinte.map((v) => Math.round((v / 255) ** 2 * 230) / 100));
    }
    // Enseignes debout, perpendiculaires au mur : on les lit en roulant. Une pile tous les 7 m de façade.
    const piles = h > 46 ? 0 : Math.min(4, Math.max(1, Math.floor(L / 7)));
    for (let k = 0; k < piles; k += 1) {
      if (!vif && H(30 + k) > 0.6) continue;
      const w = 1 + 0.35 * H(20 + k);
      const t = (k + 0.5 - piles / 2) * (L / piles) + (H(24 + k) - 0.5) * 1.4;
      const [cx, cz] = [x + rx * t + nx * (0.3 + w / 2), z + rz * t + nz * (0.3 + w / 2)];
      const plafond = base + Math.min(h - 0.4, (vif ? 12 : 7) + 14 * H(40 + k));
      let y = base + 4.4;
      for (let q = 0; q < 8 && y < plafond; q += 1) {
        const mot = tirer(H(50 + k * 9 + q) < 0.16 ? etages : H(50 + k * 9 + q) < 0.3 ? seuls : debout, H(60 + k * 9 + q));
        const haut = mot.h * w;
        if (y + haut > plafond) break;
        const c = tirer(VIVES, H(70 + k * 9 + q));
        const tirage = H(80 + k * 9 + q);
        const [style, variante] = tirage < 0.4 ? [STYLES.caisson, 0] : tirage < 0.68 ? [STYLES.caisson, 1] : [STYLES.tube, 0];
        for (const d of [-1, 1]) pin.panneau(cx + rx * d * 0.1, cz + rz * d * 0.1, rx * d, rz * d, w, y, y + haut, uvMot(mot), c, style, variante);
        pin.panneau(cx + nx * (w / 2), cz + nz * (w / 2), nx, nz, 0.2, y, y + haut, VIDE, c, STYLES.lumiere, style === STYLES.tube ? 1 : 0);
        y += haut + 0.16;
        bilan.enseignes += 1;
      }
    }
    // Liseré de lumière sur une arête, du premier étage au toit.
    if (vif && h > 9 && h < 60 && H(90) < 0.4) {
      const t = (L / 2 - 0.12) * (H(91) < 0.5 ? -1 : 1);
      pin.panneau(x + rx * t + nx * 0.07, z + rz * t + nz * 0.07, nx, nz, 0.14, base + 4.2, b.y + h, VIDE, tirer(VIVES, H(92)), STYLES.lumiere, 1);
    }
    // Panneau de toit, sur son châssis sombre.
    if (!prises.has(f) && h > 9 && h < 46 && L > 6 && H(95) < (vif ? 0.42 : 0.12)) {
      const mot = tirer(couches, H(96));
      const cel = Math.min(3, (L * 0.92) / mot.l);
      const y0 = b.y + h + 0.7;
      pin.panneau(x - nx * 0.5, z - nz * 0.5, nx, nz, mot.l * cel + 0.5, y0 - 0.9, y0 + cel + 0.3, VIDE, [16, 17, 21], STYLES.mat);
      pin.panneau(x - nx * 0.42, z - nz * 0.42, nx, nz, mot.l * cel, y0, y0 + cel, uvMot(mot), tirer(VIVES, H(97)), H(98) < 0.5 ? STYLES.tube : STYLES.caisson, 0);
    }
    if (!prises.has(f) && zone.ecrans && h > 15 && h < 90 && L > 6.5 && H(99) < zone.ecrans) {
      const l = Math.min(12, L * 0.82);
      ecran(f, l, l * (H(100) < 0.4 ? 1.3 : 0.62), 6.5 + 4 * H(101), Math.floor(H(102) * 3.999), H(103));
    }
    // Au pied du mur : des lampions devant les petites tables, un distributeur de loin en loin.
    const place = p.d - p.e;
    if (h < 32 && H(110) < (vif ? 0.55 : 0.4)) {
      const t = (H(111) - 0.5) * (L - 2.6);
      ch.poser('lampion', b.c, x + rx * t + nx * 0.42, base, z + rz * t + nz * 0.42, Math.atan2(nx, nz));
      ch.lueur(b.c, x + rx * t + nx, base + 2.2, z + rz * t + nz, [2.2, 0.42, 0.12]);
      bilan.lampions += 1;
    }
    if (place > 1.45 && L > 5 && H(115) < 0.3) {
      const t = (H(116) < 0.5 ? -1 : 1) * (L / 2 - 1);
      const [dx, dz] = [x + rx * t + nx * 0.45, z + rz * t + nz * 0.45];
      ch.poser('distributeur', b.c, dx, ch.sol(dx, dz), dz, Math.atan2(nx, nz));
      bilan.distributeurs += 1;
    }
  }

  for (const f of conf.fils ?? []) tendreFils({ ...ch, poser: (...a) => { bilan.poteaux += 1; ch.poser(...a); } }, f, bati);
  for (const v of conf.viaducs ?? []) {
    batirViaduc(ch, v);
    bilan.viaducs += 1;
  }
  return bilan;
}
