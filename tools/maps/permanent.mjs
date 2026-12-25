// @ts-check
// Décor permanent d'une carte : ce qui se voit d'une rive à l'autre ou de plus loin que les tronçons. Le
// fleuve d'un seul tenant et les monuments vus de toute la carte (permanent.glb, chargé au départ) ; les
// murs des quais, les ponts et les immeubles de pierre rangés par cases de 400 m, et les autres repères,
// chacun dans son fichier (permanent/), chargé en approchant.
// Tout est déclaré dans carte.json (quais, ponts, bouquinistes, reperes), placé en longitude et latitude.

import { ShapeUtils, Vector2 } from 'three';
import { tracerArches } from './arches.mjs';
import { amarrer, bateau, bitte } from './bateaux.mjs';
import { projectionLocale } from './fournisseurs/osm.mjs';
import { LAMBERT93, repereCarte } from './geo.mjs';
import { Assembleur, ecrireObjets } from './maillage.mjs';
import { tracerQuais } from './quais.mjs';
import { batirMurailles } from './murailles.mjs';
import { construireReperes } from './reperes.mjs';
import { Volumes } from './volumes.mjs';

/** Côté d'une case du bâti permanent, m : une case, un appel de dessin. */
const CASE = 400;
/** Portée d'un repère à partir de laquelle il se charge au départ, m. */
const PARTOUT = 2500;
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
 * Longueurs de l'accès d'un bout de pont, pour chaque écart à l'axe : jusqu'au trottoir du parcours, à 30 m au
 * plus ; sans parcours en face, une amorce de 5 m.
 * @param {number[]} us @param {(t: number, u: number) => number} emprise distance au trottoir du parcours, m, à t mètres du bout
 */
export function longueursAcces(us, emprise) {
  const l = us.map((u) => {
    let t = 0;
    while (t < 30 && emprise(t, u) > 0) t += 0.5;
    return t < 30 ? t : NaN;
  });
  const connus = l.filter((t) => t === t);
  const reste = Math.max(5, ...connus);
  return l.map((t) => (t === t ? t : reste));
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
 * Bords exacts des trottoirs, tracés d'un profil au suivant : la route qui vire au bout du pont n'y laisse pas de vide.
 * @param {Pose} p @param {Array<{ p: number[], n: number[], e: number, ye: number }>} profils
 */
export function bandeRoute(p, profils) {
  const D = p.o.largeur / 2;
  /** Bords gauche et droit : [t, u, t, u, niveau]. */
  const l = profils.map(({ p: [x = 0, , z = 0], n: [nx = 0, nz = 0], e, ye }) => [...dansPont(p, x - nx * e, z - nz * e), ...dansPont(p, x + nx * e, z + nz * e), ye]);
  /** @param {number} t @returns {[number, number, number] | null} */
  const bande = (t) => {
    /** @type {[number, number, number] | null} */
    let v = null;
    for (let i = 1; i < l.length; i += 1) {
      const [a = 0, b = 0, c = 0, d = 0, ya = 0] = l[i - 1] ?? [];
      const [e = 0, f = 0, g = 0, h = 0, yb = 0] = l[i] ?? [];
      // Tronçon hors du pont, ou raccord entre deux passes.
      if (Math.min(b, d, f, h) > D || Math.max(b, d, f, h) < -D || Math.hypot(e - a, f - b) > 12) continue;
      for (const [t0 = 0, u0 = 0, t1 = 0, u1 = 0, k0 = 0, k1 = 0] of [[a, b, e, f, 0, 1], [c, d, g, h, 0, 1], [a, b, c, d, 0, 0], [e, f, g, h, 1, 1]]) {
        if (t0 === t1 || (t - t0) * (t - t1) > 0) continue;
        const k = (t - t0) / (t1 - t0);
        const u = u0 + (u1 - u0) * k;
        const y = ya + (yb - ya) * (k0 + (k1 - k0) * k) - 0.01;
        v = v ? [Math.min(v[0], u), Math.max(v[1], u), Math.min(v[2], y)] : [u, u, y];
      }
    }
    return v;
  };
  const milieu = bande(p.L / 2);
  return milieu && milieu[0] < D && milieu[1] > -D ? bande : undefined;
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
 *   emprise: (x: number, z: number) => number,
 *   profils: Array<{ p: number[], n: number[], e: number, ye: number }>,
 * }} c distance : au parcours ; emprise : au bord extérieur de son trottoir ; profils : stations de la route (axe, normale à droite, demi-emprise e, niveau du trottoir ye)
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
  /** Lanternes des rives, mêmes nombres que les étals. @type {number[][]} */
  const lanternes = [];
  /** Lumières au bord du fleuve (route.json, « reflets ») : x, z, hauteur sur l'eau, teinte. @type {number[]} */
  const reflets = [];
  const reflet = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ y, /** @type {string} */ teinte) => {
    if (c.quais) reflets.push(Math.round(x * 10) / 10, Math.round(z * 10) / 10, Math.round((y - c.quais.niveau) * 10) / 10, parseInt(teinte.slice(1), 16));
  };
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
        reflet,
        sol: c.sol,
        acces: (us, bout) => longueursAcces(us, (t, u) => {
          const l = bout ? p.L + t : -t;
          return c.emprise(p.a.x + p.dx * l - p.dz * u, p.a.z + p.dz * l + p.dx * u);
        }),
      });
      m.lumiere = 0;
    }
    // La route déborde du pont en virant à son bout : pas de parapet non plus dans son emprise.
    const surRoute = (/** @type {number} */ x, /** @type {number} */ z) => surPont(c.ponts, x, z, 25) && c.profils.some((r) => Math.hypot((r.p[0] ?? 0) - x, (r.p[2] ?? 0) - z) < r.e + 0.5);
    const q = tracerQuais(quais, { maille, sol: c.sol, utile: (x, z) => c.distance(x, z) < PORTEE_QUAIS, ouvert: (x, z) => surPont(c.ponts, x, z, 0.1) || surRoute(x, z) });
    quaisTraces = q.longueur;
    // Une lanterne tous les 32 m derrière le parapet, tournée vers l'eau ; build.mjs ôte celles qui doublent un lampadaire.
    for (const ligne of q.parapets) {
      let suivante = 16;
      for (const s of ligne) {
        const [x, z] = [s.x + s.nx, s.z + s.nz];
        if (s.a < suivante || !s.plein || c.emprise(x, z) < 1.5 || c.distance(x, z) > PORTEE_QUAIS || surPont(c.ponts, x, z, 6)) continue;
        suivante = s.a + 32;
        lanternes.push([x, c.sol(x, z), z, 1, Math.atan2(-s.nx, -s.nz)]);
      }
    }
    for (const b of amarrer(c.carte.bateaux ?? [], c.place.versCarte, (x, z) => (quais.en(x, z)?.d ?? 0) < -0.8)) bateau(maille(b.x, b.z), b, quais.niveau, (x, z, y, teinte) => reflet(x, z, y, teinte));
    // Bollards tous les 12 m (carte.json, « quais.bittes »).
    if (c.carte.quais.bittes)
      for (const ligne of q.parapets) {
        let suivante = 6;
        for (const s of ligne) {
          const [x, z] = [s.x + s.nx * 0.9, s.z + s.nz * 0.9];
          if (s.a < suivante || !s.plein || c.emprise(x, z) < 0.6 || c.distance(x, z) > 150) continue;
          suivante = s.a + 12;
          bitte(maille(x, z), x, c.sol(x, z), z);
        }
      }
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
    zero: c.donnees.repere.altitude,
    batiments: c.donnees.batiments.map((/** @type {{ a: number[] }} */ b) => {
      const an = [];
      for (let i = 0; i < b.a.length; i += 2) an.push([b.a[i] ?? 0, b.a[i + 1] ?? 0]);
      return an;
    }),
  });
  if (c.carte.murailles) {
    const murs = batirMurailles(c.donnees.osm.barrieres, c.carte.murailles, c);
    objets.push(...murs.objets);
    emprises.push(...murs.emprises);
  }
  // Façades illuminées des repères du bord de l'eau : une traînée par tranche de 16 m, aux deux tiers de sa hauteur.
  if (c.quais) {
    /** Sommet le plus haut de chaque case. @type {Map<string, number[]>} */
    const tranches = new Map();
    for (const { maille: { pos } } of objets)
      for (let k = 0; k < pos.length; k += 3) {
        const [x = 0, y = 0, z = 0] = pos.slice(k, k + 3);
        const cle = `${Math.floor(x / 16)}|${Math.floor(z / 16)}`;
        if (y > (tranches.get(cle)?.[1] ?? -Infinity)) tranches.set(cle, [x, y, z]);
      }
    for (const [x = 0, y = 0, z = 0] of tranches.values()) {
      const f = c.quais.en(x, z)?.f ?? Infinity;
      if (f > 0 && f < 90 && y - c.quais.niveau > 14) reflet(x, z, c.quais.niveau + Math.min(60, (y - c.quais.niveau) * 0.66), '#ff9a4a');
    }
  }
  return {
    maille,
    objets,
    emprises,
    etals,
    lanternes,
    reflets,
    reflet,
    mesures: { quais: Math.round(quaisTraces), ponts: c.ponts.length, etals: etals.length, lanternes: lanternes.length, reperes: objets.length },
    /** Écrit les fichiers, une fois les immeubles posés par `maille`. Le premier se charge au départ. */
    ecrire() {
      /** @typedef {Parameters<typeof ecrireObjets>[1][0] & { portee?: number }} Objet */
      /** @type {Map<string, Objet[]>} */
      const parts = new Map([['permanent.glb', []]]);
      const ranger = (/** @type {string} */ f, /** @type {Objet} */ o) => {
        const l = parts.get(f);
        if (l) l.push(o);
        else parts.set(f, [o]);
      };
      for (const [k, m] of [...cases].sort(([a], [b]) => (a < b ? -1 : 1))) if (m.triangles) ranger(`permanent/${k.replace(/^[a-z]+/, 'case')}.glb`, { nom: k, role: k.startsWith('fer') ? 'treillis' : 'pierre', maille: m });
      if (eau.triangles) ranger('permanent.glb', { nom: 'fleuve', role: 'eau', maille: eau });
      for (const o of objets) ranger(o.portee >= PARTOUT ? 'permanent.glb' : `permanent/${o.nom.replace(/_fer$/, '')}.glb`, o);
      return [...parts].map(([file, l]) => {
        /** @type {[number, number, number, number]} */
        const boite = [Infinity, Infinity, -Infinity, -Infinity];
        for (const { maille: a } of l)
          for (let i = 0; i < a.pos.length; i += 3) {
            const [x = 0, z = 0] = [a.pos[i], a.pos[i + 2]];
            [boite[0], boite[1], boite[2], boite[3]] = [Math.min(boite[0], x), Math.min(boite[1], z), Math.max(boite[2], x), Math.max(boite[3], z)];
          }
        return { file, ...ecrireObjets('permanent', l), boite: /** @type {[number, number, number, number]} */ (boite.map(Math.round)), portees: Object.fromEntries(l.flatMap((o) => (o.portee ? [[o.nom, o.portee]] : []))) };
      });
    },
  };
}
