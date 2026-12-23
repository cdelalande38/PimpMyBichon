// @ts-check
// Décor permanent d'une carte, chargé une fois pour toute la sortie (permanent.glb) : ce qui se voit
// d'une rive à l'autre ou de plus loin que les tronçons. Le fleuve d'un seul tenant, les murs des quais,
// les ponts, les immeubles de pierre rangés par cases de 400 m, et un objet par repère (monument).
// Tout est déclaré dans carte.json (quais, ponts, bouquinistes, reperes), placé en longitude et latitude.

import { ShapeUtils, Vector2 } from 'three';
import { tracerArches } from './arches.mjs';
import { projectionLocale } from './fournisseurs/osm.mjs';
import { LAMBERT93, repereCarte } from './geo.mjs';
import { Assembleur, ecrireObjets } from './maillage.mjs';
import { tracerQuais } from './quais.mjs';
import { construireReperes } from './reperes.mjs';
import { Volumes } from './volumes.mjs';

/** Côté d'une case du bâti permanent, m : une case, un appel de dessin. */
const CASE = 400;
/** Quais tracés jusqu'à cette distance du parcours, m. */
const PORTEE_QUAIS = 420;

/**
 * @typedef {object} Pose Pont posé : repère t (le long), u (à droite), bouts sur les quais hauts.
 * @property {any} o déclaration
 * @property {{ x: number, z: number }} a
 * @property {{ x: number, z: number }} b
 * @property {number} L
 * @property {number} dx
 * @property {number} dz
 */

/** Longitude, latitude → plan de la carte. @param {any} carte @param {any} d donnees.json */
export function placer(carte, d) {
  const e = carte.emprise;
  const proj = d.fournisseur === 'osm' ? projectionLocale([e.lonMin, e.latMin, e.lonMax, e.latMax]) : LAMBERT93;
  const rep = repereCarte(proj, [d.repere.origineProjetee[0], d.repere.origineProjetee[1], d.repere.altitude]);
  const projete = (/** @type {number} */ est, /** @type {number} */ nord) => {
    const [x, , z] = rep.versCarte(est, nord);
    return [x, z];
  };
  return { projete, versCarte: (/** @type {number} */ lon, /** @type {number} */ lat) => projete(...proj.forward(lon, lat)) };
}

/**
 * Ponts déclarés, allongés de chaque côté jusqu'au mur haut du quai.
 * @param {any[]} ponts @param {(lon: number, lat: number) => number[]} versCarte @param {ReturnType<typeof import('./quais.mjs').preparerQuais>} quais
 * @returns {Pose[]}
 */
export function poserPonts(ponts, versCarte, quais) {
  return ponts.map((o) => {
    const [ax = 0, az = 0] = versCarte(o.a[0], o.a[1]);
    const [bx = 0, bz = 0] = versCarte(o.b[0], o.b[1]);
    const l = Math.hypot(bx - ax, bz - az);
    const [dx, dz] = [(bx - ax) / l, (bz - az) / l];
    const [mx, mz] = [(ax + bx) / 2, (az + bz) / 2];
    // Du milieu, dans l'eau, vers chaque rive.
    const rive = (/** @type {number} */ sens) => {
      let t = 0;
      while (t < l && (quais.en(mx + dx * sens * t, mz + dz * sens * t)?.f ?? 1) < 0) t += 0.5;
      return sens * (t + 1.5);
    };
    const [t0, t1] = [rive(-1), rive(1)];
    if (t1 - t0 < 8) throw new Error(`pont « ${o.id} » : son milieu n'est pas au-dessus de l'eau`);
    return { o, a: { x: mx + dx * t0, z: mz + dz * t0 }, b: { x: mx + dx * t1, z: mz + dz * t1 }, L: t1 - t0, dx, dz };
  });
}

/** Repère d'un pont : [t, u] d'un point. @param {Pose} p @param {number} x @param {number} z */
const dansPont = (p, x, z) => [(x - p.a.x) * p.dx + (z - p.a.z) * p.dz, -(x - p.a.x) * p.dz + (z - p.a.z) * p.dx];
/** Un pont passe-t-il ici ? @param {Pose[]} ponts @param {number} x @param {number} z @param {number} [marge] */
export const surPont = (ponts, x, z, marge = 0) =>
  ponts.some((p) => {
    const [t = 0, u = 0] = dansPont(p, x, z);
    return t > -10 && t < p.L + 10 && Math.abs(u) < p.o.largeur / 2 + marge;
  });

/**
 * Bande qu'occupe la route du parcours sur un pont qu'elle prend : [u0, u1, niveau du trottoir] à chaque t.
 * @param {Pose} p @param {Array<{ p: number[], e: number, ye: number }>} profils
 */
export function bandeRoute(p, profils) {
  const D = p.o.largeur / 2;
  /** @type {Array<{ t: number, u: number, e: number, y: number }>} */
  const l = [];
  for (const q of profils) {
    const [t = 0, u = 0] = dansPont(p, q.p[0] ?? 0, q.p[2] ?? 0);
    if (t > -8 && t < p.L + 8 && Math.abs(u) < D + 6) l.push({ t, u, e: q.e, y: q.ye });
  }
  if (!l.some((q) => Math.abs(q.t - p.L / 2) < 6 && Math.abs(q.u) < D)) return undefined;
  return (/** @type {number} */ t) => {
    const v = l.filter((q) => Math.abs(q.t - t) <= 7);
    if (!v.length) return null;
    const pres = v.reduce((a, q) => (Math.abs(q.t - t) < Math.abs(a.t - t) ? q : a));
    return /** @type {[number, number, number]} */ ([Math.min(...v.map((q) => q.u - q.e)), Math.max(...v.map((q) => q.u + q.e)), pres.y - 0.01]);
  };
}

/**
 * @param {{
 *   carte: any, donnees: any, reperes: any,
 *   quais: ReturnType<typeof import('./quais.mjs').preparerQuais> | null,
 *   fleuve: Array<{ anneaux: number[][][] }>,
 *   ponts: Pose[],
 *   place: ReturnType<typeof placer>,
 *   sol: (x: number, z: number) => number,
 *   distance: (x: number, z: number) => number,
 *   profils: Array<{ p: number[], e: number, ye: number }>,
 * }} c distance : au parcours ; profils : stations de la route (axe, demi-emprise e, niveau du trottoir ye)
 */
export function preparerPermanent(c) {
  /** @type {Map<string, Volumes>} */
  const cases = new Map();
  /** @param {string} nom @param {number} x @param {number} z */
  const caseDe = (nom, x, z) => {
    const k = `${nom}_${Math.floor(x / CASE)}_${Math.floor(z / CASE)}`;
    let m = cases.get(k);
    if (!m) cases.set(k, (m = new Volumes()));
    return m;
  };
  /** @param {number} x @param {number} z */
  const maille = (x, z) => caseDe('case', x, z);
  const eau = new Assembleur();
  let quaisTraces = 0;
  /** Instances x, y, z, échelle, cap (+Z vers la rue). @type {number[][]} */
  const etals = [];
  if (c.quais) {
    const { quais } = c;
    // Le fleuve, d'un seul niveau et d'un seul tenant.
    for (const l of c.fleuve) {
      const [bord = [], ...iles] = l.anneaux.map((an) => an.map((p) => new Vector2(p[0], p[1])));
      const pts = [bord, ...iles].flat();
      const id = pts.map((p) => eau.sommet(p.x, quais.niveau, p.y));
      for (const [i = 0, j = 0, k = 0] of ShapeUtils.triangulateShape(bord, iles)) {
        const [A, B, C] = /** @type {[Vector2, Vector2, Vector2]} */ ([pts[i], pts[j], pts[k]]);
        const s = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
        const t = /** @type {[number, number, number]} */ ([id[i], id[j], id[k]]);
        if (s < 0) eau.tri(t[0], t[1], t[2]);
        else eau.tri(t[0], t[2], t[1]);
      }
    }
    for (const p of c.ponts) {
      const [mx, mz] = [(p.a.x + p.b.x) / 2, (p.a.z + p.b.z) / 2];
      const m = maille(mx, mz);
      m.lumiere = 3;
      tracerArches(m, caseDe('fer', mx, mz), p.o, {
        a: p.a,
        b: p.b,
        ya: c.sol(p.a.x - p.dx, p.a.z - p.dz) + 0.02,
        yb: c.sol(p.b.x + p.dx, p.b.z + p.dz) + 0.02,
        eau: quais.niveau,
        vide: bandeRoute(p, c.profils),
      });
      m.lumiere = 0;
    }
    // La route déborde du pont en virant à son bout : pas de parapet non plus dans son emprise.
    const surRoute = (/** @type {number} */ x, /** @type {number} */ z) => surPont(c.ponts, x, z, 25) && c.profils.some((r) => Math.hypot((r.p[0] ?? 0) - x, (r.p[2] ?? 0) - z) < r.e + 0.5);
    const q = tracerQuais(quais, { maille, sol: c.sol, utile: (x, z) => c.distance(x, z) < PORTEE_QUAIS, ouvert: (x, z) => surPont(c.ponts, x, z, 0.1) || surRoute(x, z) });
    quaisTraces = q.longueur;
    // Étals des bouquinistes : 8,6 m de parapet chacun, un tous les 11 m, posés en instances par le tronçon.
    const zones = (c.carte.bouquinistes ?? []).map((/** @type {number[]} */ [lon0 = 0, lat0 = 0, lon1 = 0, lat1 = 0]) => {
      const [x0 = 0, z0 = 0] = c.place.versCarte(lon0, lat0);
      const [x1 = 0, z1 = 0] = c.place.versCarte(lon1, lat1);
      return [Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)];
    });
    q.parapets.forEach((ligne, k) => {
      if (quais.chaines[k]?.ile) return;
      let i = 0;
      const fin = ligne[ligne.length - 1]?.a ?? 0;
      for (let a = 9; a < fin - 9; a += 11) {
        while (i < ligne.length - 2 && (ligne[i + 1]?.a ?? 0) < a) i += 1;
        const [s, t] = [ligne[i], ligne[i + 1]];
        if (!s || !t || !s.plein || !t.plein) continue;
        const f = (a - s.a) / (t.a - s.a || 1);
        const [x, z, y] = [s.x + (t.x - s.x) * f + s.nx * 0.2, s.z + (t.z - s.z) * f + s.nz * 0.2, s.y + (t.y - s.y) * f];
        if (!zones.some((/** @type {number[]} */ v) => x > (v[0] ?? 0) && x < (v[2] ?? 0) && z > (v[1] ?? 0) && z < (v[3] ?? 0)) || surPont(c.ponts, x, z, 6) || c.distance(x, z) > 60) continue;
        etals.push([x, y, z, 1, Math.atan2(s.nx, s.nz)]);
      }
    });
  }
  const { objets, emprises } = construireReperes(c.carte.reperes ?? [], c.reperes, {
    versCarte: c.place.versCarte,
    projete: c.place.projete,
    sol: c.sol,
    batiments: c.donnees.batiments.map((/** @type {{ a: number[] }} */ b) => {
      const an = [];
      for (let i = 0; i < b.a.length; i += 2) an.push([b.a[i] ?? 0, b.a[i + 1] ?? 0]);
      return an;
    }),
  });
  return {
    maille,
    emprises,
    etals,
    mesures: { quais: Math.round(quaisTraces), ponts: c.ponts.length, etals: etals.length, reperes: objets.length },
    /** Écrit le fichier, une fois les immeubles posés par `maille`. */
    ecrire() {
      /** @type {Parameters<typeof ecrireObjets>[1]} */
      const tout = [...cases].filter(([, m]) => m.triangles).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, m]) => ({ nom: k, role: k.startsWith('fer') ? 'treillis' : 'pierre', maille: m }));
      if (eau.triangles) tout.push({ nom: 'fleuve', role: 'eau', maille: eau });
      tout.push(...objets);
      const { bytes, triangles } = ecrireObjets('permanent', tout);
      return { bytes, triangles, portees: Object.fromEntries(objets.map((o) => [o.nom, o.portee])) };
    },
  };
}
