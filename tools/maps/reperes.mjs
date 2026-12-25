// @ts-check
// Repères d'une carte : monuments et silhouettes reconnaissables, visibles au-delà du couloir et sur
// l'autre rive. carte.json en donne la liste (« reperes », placés en longitude et latitude) ; leurs
// volumes viennent d'OpenStreetMap (building:part, height, min_height, roof:shape), condensés dans
// reperes.json, et de compléments déclarés à la main là où la donnée est muette. Tout est général : une
// tour ajourée, une colonnade ou un dôme se décrivent par des nombres (tools/README.md).
//
//   node tools/maps/reperes.mjs <carte> [dossier des réponses brutes, brut/reperes par défaut]
//     condense les réponses Overpass <repère>.json en assets-src/maps/<carte>/reperes.json ;
//     --requetes affiche, sans rien télécharger, la requête Overpass de chaque réponse manquante.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAMBERT93 } from './geo.mjs';
import { boule } from './coupoles.mjs';
import { aire, boite, dansPolygone } from './geom2d.mjs';
import { pencher, rangDeColonnes } from './galeries.mjs';
import { couronner } from './murailles.mjs';
import { percer } from './voutes.mjs';
import { tourRempart, tracerRemparts } from './remparts.mjs';
import { centre, cercle, contour, dalle, disque, extruder, panneau, TOITS_OSM, volume, Volumes } from './volumes.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** @typedef {import('./volumes.mjs').Face} Face */
/**
 * @typedef {object} VolumeOsm Volume condensé : contour en décimètres depuis l'origine projetée du repère.
 * @property {number} w identifiant OpenStreetMap
 * @property {number[]} a
 * @property {number} h sommet, toit compris (m au-dessus du sol)
 * @property {number} [b] base
 * @property {string} [t] forme du toit
 * @property {number} [r] hauteur du toit
 * @property {number} [d] sens de la pente (degrés)
 * @property {1} [x] faîtage en travers
 * @property {string} [c] teinte des murs
 * @property {string} [k] teinte du toit
 */

/** @param {unknown} v */
const nombre = (v) => {
  const n = Number.parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const SENS = /** @type {Record<string, number>} */ ({ N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5, S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5 });
/** @param {unknown} v */
const teinteOsm = (v) => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v).toLowerCase() : /^#[0-9a-f]{3}$/i.test(String(v)) ? `#${[...String(v).slice(1)].map((c) => c + c).join('')}`.toLowerCase() : undefined);

/**
 * Réponse Overpass (« out tags geom; ») → volumes condensés. Un contour de bâtiment qui a des parties
 * n'est pas gardé (règle des volumes simples d'OpenStreetMap) ; le sous-sol non plus.
 * @param {any} brut @param {{ forward: (lon: number, lat: number) => [number, number] }} proj
 * @param {{ lon: number, lat: number, rayon?: number, etage?: number }} o etage : hauteur d'un étage sans hauteur connue
 */
export function condenser(brut, proj, o) {
  const [e0, n0] = proj.forward(o.lon, o.lat);
  const etage = o.etage ?? 3.4;
  /** @type {Array<VolumeOsm & { partie: boolean, an: number[][] }>} */
  const out = [];
  for (const el of brut.elements ?? []) {
    const g = el.tags ?? {};
    const partie = Boolean(g['building:part']) && g['building:part'] !== 'no';
    if ((!partie && (!g.building || g.building === 'no')) || g.location === 'underground' || nombre(g.layer) !== null && Number(g.layer) < 0) continue;
    // Une relation n'a de contour que si la requête a demandé ses membres (« out body geom; »).
    const lignes = el.type === 'way' ? [el.geometry] : (el.members ?? []).filter((/** @type {any} */ m) => m.role !== 'inner' && m.geometry).map((/** @type {any} */ m) => m.geometry);
    for (const l of lignes) {
      if (!l || l.length < 4) continue;
      const pts = l.map((/** @type {any} */ p) => {
        const [e, n] = proj.forward(p.lon, p.lat);
        return [e - e0, n - n0];
      });
      const tol = pts.length > 24 ? 0.5 : 0.12;
      let an = contour(pts, tol);
      const s = Math.abs(aire(an));
      const [cx = 0, cy = 0] = centre(an);
      if (s < 0.5 || Math.hypot(cx, cy) > (o.rayon ?? Infinity)) continue;
      // Colonnes et tourelles relevées point par point : six côtés suffisent.
      if (pts.length > 14 && s < 12) an = cercle(cx, cy, Math.sqrt(s / Math.PI), 6);
      const niveaux = nombre(g['building:levels']);
      const combles = nombre(g['roof:levels']) ?? 0;
      const h = nombre(g.height) ?? (niveaux !== null ? (niveaux + combles) * etage : null);
      if (h === null) continue;
      const b = nombre(g.min_height) ?? (nombre(g['building:min_level']) ?? 0) * etage;
      const forme = TOITS_OSM[g['roof:shape']] ?? 'plat';
      const r = nombre(g['roof:height']) ?? (combles ? combles * etage : forme === 'plat' ? 0 : Math.min(h - b, forme === 'dome' ? Math.sqrt(s / Math.PI) : 0.45 * Math.sqrt(s)));
      const d = SENS[String(g['roof:direction'] ?? '')] ?? nombre(g['roof:direction']);
      /** @type {VolumeOsm} */
      const v = { w: el.id, a: an.flatMap((p) => [Math.round((p[0] ?? 0) * 10), Math.round((p[1] ?? 0) * 10)]), h };
      if (b > 0) v.b = b;
      if (forme !== 'plat') Object.assign(v, { t: forme, r: Math.round(r * 10) / 10 });
      if (d !== null && forme === 'appentis') v.d = d;
      if (g['roof:orientation'] === 'across') v.x = 1;
      const c = teinteOsm(g['building:facade:colour'] ?? g['building:colour']);
      const k = teinteOsm(g['roof:colour']);
      if (c) v.c = c;
      if (k) v.k = k;
      out.push({ ...v, partie, an });
    }
  }
  const parties = out.filter((v) => v.partie);
  return out
    .filter((v) => v.partie || !parties.some((p) => dansPolygone(...(/** @type {[number, number]} */ (centre(p.an))), [v.an])))
    .map((v) => /** @type {VolumeOsm} */ (/** @type {unknown} */ (Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'partie' && k !== 'an')))));
}

/**
 * Tour de fer ajourée : quatre piles qui se rejoignent, plateaux, arcs, flèche. Profil en
 * [hauteur, demi-largeur, largeur d'une pile] ; entre deux points, la largeur décroît par une loi
 * exponentielle (la courbe d'une tour qui résiste au vent).
 * @param {Volumes} m @param {Volumes} f fer ajouré
 * @param {(u: number, v: number) => number[]} P plan local → carte @param {number} y0
 * @param {any} o
 */
export function tourAjouree(m, f, P, y0, o) {
  /** @type {number[][]} */
  const profil = o.profil;
  const H = o.sommet ?? /** @type {number[]} */ (profil[profil.length - 1])[0] ?? 0;
  const lire = (/** @type {number} */ h) => {
    let i = 0;
    while (i < profil.length - 2 && h > (profil[i + 1]?.[0] ?? 0)) i += 1;
    const [h0 = 0, w0 = 1, b0 = 1] = /** @type {number[]} */ (profil[i]);
    const [h1 = 1, w1 = 1, b1 = 1] = /** @type {number[]} */ (profil[i + 1]);
    const t = Math.max(0, Math.min(1, (h - h0) / (h1 - h0)));
    return { w: w0 * (w1 / w0) ** t, b: b0 * (b1 / b0) ** t };
  };
  const teinte = (/** @type {number} */ h) => /** @type {[number, number, number]} */ ([Math.round((255 * h) / H), 0, 0]);
  const point = (/** @type {number} */ u, /** @type {number} */ v, /** @type {number} */ h) => {
    const [x = 0, z = 0] = P(u, v);
    return [x, y0 + h, z];
  };
  /** @type {number[]} */
  const niveaux = o.niveaux;
  for (let i = 0; i + 1 < niveaux.length; i += 1) {
    const [h0, h1] = /** @type {[number, number]} */ ([niveaux[i], niveaux[i + 1]]);
    const [A, B] = [lire(h0), lire(h1)];
    const coins = (/** @type {{ w: number, b: number }} */ { w, b }, /** @type {number} */ sx, /** @type {number} */ sz) => {
      const i0 = Math.max(0, w - b);
      return [[sx * w, sz * w], [sx * i0, sz * w], [sx * i0, sz * i0], [sx * w, sz * i0]];
    };
    const seul = A.b >= A.w * 0.985;
    for (const [sx, sz] of seul ? [[1, 1]] : [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const c0 = seul ? [[A.w, A.w], [-A.w, A.w], [-A.w, -A.w], [A.w, -A.w]] : coins(A, sx ?? 1, sz ?? 1);
      const c1 = seul ? [[B.w, B.w], [-B.w, B.w], [-B.w, -B.w], [B.w, -B.w]] : coins(B, sx ?? 1, sz ?? 1);
      for (let k = 0; k < 4; k += 1) {
        const q = [[c0[k], h0], [c0[(k + 1) % 4], h0], [c1[(k + 1) % 4], h1], [c1[k], h1]];
        const pts = q.map(([c, h]) => point(/** @type {number[]} */ (c)[0] ?? 0, /** @type {number[]} */ (c)[1] ?? 0, /** @type {number} */ (h)));
        const L = Math.hypot((c0[(k + 1) % 4]?.[0] ?? 0) - (c0[k]?.[0] ?? 0), (c0[(k + 1) % 4]?.[1] ?? 0) - (c0[k]?.[1] ?? 0));
        if (L < 0.3) continue;
        panneau(f, pts, 1, Math.max(1, Math.round((h1 - h0) / Math.max(6, L))), teinte((h0 + h1) / 2), 'dentelle');
      }
    }
  }
  const cotes = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  /** Point d'une face : a le long, w l'écart au centre. @param {number[]} c @param {number} a @param {number} w @param {number} h */
  const face = ([cx = 0, cz = 0], a, w, h) => point(cx * w - cz * a, cz * w + cx * a, h);
  // Arcs entre les piles, dans le plan des faces, et poutre ajourée sous le premier plateau.
  if (o.arc) {
    const { rayon: r, centre: c, largeur: l } = o.arc;
    for (const k of cotes)
      for (let i = 0; i < 16; i += 1) {
        const q = [[i, 0], [i + 1, 0], [i + 1, l], [i, l]].map(([j = 0, e = 0]) => {
          const a = (Math.PI * j) / 16;
          const h = Math.max(0, c + (r + e) * Math.sin(a));
          return face(k, (r + e) * Math.cos(a), lire(h).w - 0.4, h);
        });
        panneau(f, q, 1, 1, teinte(c + r * Math.sin((Math.PI * (i + 0.5)) / 16)), 'dentelle');
      }
  }
  for (const { de, a } of o.poutres ?? [])
    for (const k of cotes) {
      const [A, B] = [lire(de), lire(a)];
      panneau(f, [face(k, -A.w, A.w, de), face(k, A.w, A.w, de), face(k, B.w, B.w, a), face(k, -B.w, B.w, a)], Math.round((2 * A.w) / (a - de)), 1, teinte(de), 'dentelle');
    }
  const carre = (/** @type {number} */ r) => contour([[-r, -r], [r, -r], [r, r], [-r, r]].map(([u = 0, v = 0]) => P(u, v)));
  for (const p of o.plateaux ?? []) {
    extruder(m, carre(p.demi), y0 + p.h, y0 + p.h + p.e, { teinte: '#ffc27a', style: p.style ?? 'verriere', travee: p.travee ?? 3 });
    dalle(m, carre(p.demi), y0 + p.h + p.e, { teinte: '#5d5046', style: 'uni' });
    dalle(m, carre(p.demi), y0 + p.h, { teinte: '#8a6a45', style: 'lueur' }, true);
  }
  for (const s of o.socles ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : []) {
    const { w, b } = lire(0);
    const c = w - b / 2;
    const r = b / 2 + o.socles.marge;
    const an = contour([[-r, -r], [r, -r], [r, r], [-r, r]].map(([u = 0, v = 0]) => P((s[0] ?? 0) * c + u, (s[1] ?? 0) * c + v)));
    volume(m, { an, y0: y0 - 1.5, y1: y0 + o.socles.h, mur: { teinte: '#cdbf9f', style: 'pierre' }, couvert: { teinte: '#b9ad97', style: 'pave' } });
  }
  if (o.fleche) volume(m, { an: cercle(...(/** @type {[number, number]} */ (P(0, 0))), o.fleche.r, 6), y0: y0 + o.fleche.de, y1: y0 + o.fleche.a, toit: 'pyramide', ht: (o.fleche.a - o.fleche.de) * 0.7, mur: { teinte: '#c9793f', style: 'lueur' }, couvert: { teinte: '#c9793f', style: 'lueur' } });
}

/**
 * Construit les repères d'une carte : un objet par repère, et l'emprise des bâtiments qu'ils remplacent.
 * @param {any[]} liste carte.json, « reperes »
 * @param {any} donnees reperes.json (null : aucun volume d'OpenStreetMap)
 * @param {{ versCarte: (lon: number, lat: number) => number[], projete: (e: number, n: number) => number[], sol: (x: number, z: number) => number, batiments: number[][][], zero?: number }} ctx zero : altitude de l'origine de la carte
 */
export function construireReperes(liste, donnees, ctx) {
  /** @type {Array<{ nom: string, role: 'pierre' | 'treillis', maille: Volumes, portee: number }>} */
  const objets = [];
  /** Contours au sol des volumes posés à terre. @type {number[][][]} */
  const emprises = [];
  for (const o of liste) {
    const m = new Volumes();
    const f = new Volumes();
    m.lumiere = o.lumiere ?? 5;
    const [cx = 0, cz = 0] = ctx.versCarte(o.lon, o.lat);
    // `altitude` : niveau absolu, m au-dessus de la mer, là où le relief de la carte est trop grossier.
    const y0 = o.altitude === undefined ? ctx.sol(cx, cz) + (o.releve ?? 0) : o.altitude - (ctx.zero ?? 0);
    const w = ((o.axe ?? 0) * Math.PI) / 180;
    const [c, s] = [Math.cos(w), Math.sin(w)];
    const P = (/** @type {number} */ u, /** @type {number} */ v) => [cx + u * c - v * s, cz + u * s + v * c];
    /** @type {Face} */
    const murs = { style: 'pierre', teinte: '#d9cdb4', ...o.mur };
    /** @type {Face} */
    const couvert = { style: 'zinc', teinte: '#7b8791', ...o.couvert };
    /** @param {number[][]} an @param {any} v */
    const poser = (an, v) => {
      const de = v.de ?? 0;
      volume(m, { an, y0: y0 + (de > 0 ? de : -2.5), y1: y0 + v.a, toit: v.toit, ht: v.ht, bulbe: v.bulbe, travers: v.travers, direction: v.direction, mur: { ...murs, ...v.mur }, couvert: { ...couvert, ...v.couvert } });
      if (v.boule) {
        const [x = 0, z = 0] = centre(an);
        boule(m, x, z, y0 + v.a - 0.2, v.boule);
      }
      if (de <= 2) emprises.push(an);
    };
    // Volumes d'OpenStreetMap, avec les règles du repère (par identifiant).
    const osm = donnees?.reperes?.[o.id];
    if (osm && o.osm !== false) {
      const sans = new Set(o.sans ?? []);
      for (const v of /** @type {VolumeOsm[]} */ (osm.volumes)) {
        const regle = o.regles?.[String(v.w)] ?? {};
        if (sans.has(v.w) || (o.garder && !o.garder.includes(v.w))) continue;
        const an = [];
        for (let i = 0; i < v.a.length; i += 2) an.push(ctx.projete(osm.o[0] + (v.a[i] ?? 0) / 10, osm.o[1] + (v.a[i + 1] ?? 0) / 10));
        // Souches, colonnettes, contreforts : sous cette surface au sol (m²), un volume ne se voit pas de la route.
        if (Math.abs(aire(an)) < (o.mini ?? 0)) continue;
        poser(contour(an), {
          de: v.b ?? 0,
          a: v.h,
          toit: v.t,
          ht: v.r,
          travers: v.x === 1,
          direction: v.d,
          ...regle,
          mur: { ...(v.c ? { teinte: v.c } : {}), ...regle.mur },
          couvert: { ...(v.k ? { teinte: v.k } : {}), ...regle.couvert },
        });
      }
    }
    const rempart = { P, sol: ctx.sol, axe: w, emprises };
    if (o.remparts) tracerRemparts(m, o.remparts, rempart);
    for (const v of o.volumes ?? []) {
      if (v.tour) tourRempart(m, v.tour, rempart);
      else if (v.galerie || v.anneau) rangDeColonnes(m, P, y0, v, { style: 'marbre', teinte: murs.teinte, ...v.mur });
      else if (v.merlons) {
        // Couronne de merlons droits au sommet d'un rectangle [u0, v0, u1, v1].
        const [u0, v0, u1, v1] = v.merlons;
        couronner(m, contour([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([a, b]) => P(a, b))), y0 + v.a, { ...murs, ...v.mur });
      }
      else if (v.boite) {
        const [u0, v0, u1, v1] = v.boite;
        poser(contour([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([a, b]) => P(a, b))), v);
      } else if (v.rond) {
        const [a, b, r] = v.rond;
        const [x = 0, z = 0] = P(a, b);
        poser(cercle(x, z, r, v.cotes ?? 16, w), v);
      } else if (v.contour) {
        const an = [];
        for (let i = 0; i < v.contour.length; i += 2) an.push(P(v.contour[i], v.contour[i + 1]));
        poser(contour(an), v);
      } else if (v.arc) {
        // Aile courbe : centre u, v ; rayons ; angles en degrés (0 : +u, 90 : +v).
        // aplati : l'arc devient une ellipse, l'axe v réduit d'autant.
        const [a, b, r0, r1, a0, a1] = v.arc;
        const n = v.pans ?? 8;
        const bord = (/** @type {number} */ r, /** @type {number} */ k) => {
          const g = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180;
          return P(a + r * Math.cos(g), b + r * Math.sin(g) * (v.aplati ?? 1));
        };
        for (let k = 0; k < n; k += 1) poser(contour([bord(r0, k), bord(r1, k), bord(r1, k + 1), bord(r0, k + 1)]), v);
      } else if (v.arche) {
        const an = percer(m, P, y0, v, { ...murs, ...v.mur }, v.dedans);
        if ((v.de ?? 0) <= 2) emprises.push(contour(an));
      } else if (v.colonnes) {
        const [u0, v0, u1, v1, n] = v.colonnes;
        for (let k = 0; k < n; k += 1) {
          const t = n > 1 ? k / (n - 1) : 0.5;
          const [x = 0, z = 0] = P(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t);
          extruder(m, cercle(x, z, v.r ?? 0.8, 6), y0 + (v.de ?? 0), y0 + v.a, { ...murs, style: 'pierre', ...v.mur });
        }
      } else if (v.cadran) {
        // Rosace ou horloge : centre u, v et hauteur, rayon, cap de la face (degrés dans le repère local).
        const [a, b, h, r, cap] = v.cadran;
        const [x = 0, z = 0] = P(a, b);
        const g = w + (cap * Math.PI) / 180;
        disque(m, [x, y0 + h, z], [Math.cos(g), Math.sin(g)], r, { style: 'horloge', teinte: '#ffe2ad', ...v.mur });
      } else if (v.bati) {
        // Emprise d'un bâtiment des données de base, désigné par un point qu'il contient.
        const [x = 0, z = 0] = ctx.versCarte(v.bati[0], v.bati[1]);
        const an = ctx.batiments.find((q) => dansPolygone(x, z, [q]));
        if (!an) throw new Error(`repère « ${o.id} » : aucun bâtiment sous ${v.bati.join(', ')}`);
        // `retrait` : chaque sommet rentré vers le centre, m, là où la route élargie mord l'emprise.
        const [mx = 0, mz = 0] = centre(an);
        poser(contour(an.map(([px = 0, pz = 0]) => [px + ((mx - px) / Math.hypot(mx - px, mz - pz)) * (v.retrait ?? 0), pz + ((mz - pz) / Math.hypot(mx - px, mz - pz)) * (v.retrait ?? 0)]), v.tolerance ?? 0.6), v);
      }
    }
    if (o.tour) {
      tourAjouree(m, f, P, y0, o.tour);
      // Le carré des quatre pieds : la base de données y dessine un seul bâtiment plein.
      const w0 = o.tour.profil[0][1];
      emprises.push([P(-w0, -w0), P(w0, -w0), P(w0, w0), P(-w0, w0)]);
    }
    if (o.penche) pencher(m, [cx, y0, cz], o.penche[0], o.penche[1]);
    const portee = o.portee ?? 2000;
    if (m.triangles) objets.push({ nom: `repere_${o.id}`, role: 'pierre', maille: m, portee });
    if (f.triangles) objets.push({ nom: `repere_${o.id}_fer`, role: 'treillis', maille: f, portee });
  }
  return { objets, emprises };
}

/** Part d'un bâtiment déjà couverte par des repères (grille de points intérieurs). @param {number[][]} an @param {number[][][]} emprises */
export function partCouverte(an, emprises) {
  const b = boite([an]);
  const proches = emprises.filter((e) => {
    const c = boite([e]);
    return c[0] < b[2] && c[2] > b[0] && c[1] < b[3] && c[3] > b[1];
  });
  if (!proches.length) return 0;
  let n = 0;
  let dedans = 0;
  for (let i = 0; i < 9; i += 1)
    for (let j = 0; j < 9; j += 1) {
      const x = b[0] + ((b[2] - b[0]) * (i + 0.5)) / 9;
      const z = b[1] + ((b[3] - b[1]) * (j + 0.5)) / 9;
      if (!dansPolygone(x, z, [an])) continue;
      n += 1;
      if (proches.some((e) => dansPolygone(x, z, [e]))) dedans += 1;
    }
  return n ? dedans / n : 0;
}

/** Requête Overpass d'un repère : bâtiments, parties et tours, avec leurs contours (membres des relations compris). @param {{ lon: number, lat: number, rayon?: number }} o */
export const requete = (o) => {
  const a = `(around:${Math.round((o.rayon ?? 100) * 1.2)},${o.lat},${o.lon})`;
  return `[out:json][timeout:60];(wr["building"]${a};wr["building:part"]${a};wr["man_made"="tower"]${a};);out body geom;`;
};

function main() {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const id = args[0];
  if (!id) throw new Error('usage : node tools/maps/reperes.mjs <carte> [dossier des réponses brutes] [--requetes]');
  const src = join(ROOT, 'assets-src', 'maps', id);
  const carte = JSON.parse(readFileSync(join(src, 'carte.json'), 'utf8'));
  const brut = args[1] ?? join(src, 'brut', 'reperes');
  // shortcut: projection Lambert-93 seulement, la lire du fournisseur dès qu'une carte d'un autre pays a des repères.
  const proj = LAMBERT93;
  const sortie = join(src, 'reperes.json');
  /** @type {any} */
  const doc = existsSync(sortie) ? JSON.parse(readFileSync(sortie, 'utf8')) : {};
  /** @type {Record<string, any>} */
  const reperes = {};
  for (const o of carte.reperes ?? []) {
    if (o.osm === false) continue;
    const f = join(brut, `${o.id}.json`);
    if (!existsSync(f)) {
      if (doc.reperes?.[o.id]) reperes[o.id] = doc.reperes[o.id];
      console.log(`${o.id} : ${reperes[o.id] ? 'repris de reperes.json' : 'réponse manquante'} · ${requete(o)}`);
      continue;
    }
    if (process.argv.includes('--requetes')) continue;
    const volumes = condenser(JSON.parse(readFileSync(f, 'utf8')), proj, o);
    reperes[o.id] = { o: proj.forward(o.lon, o.lat).map((v) => Math.round(v * 100) / 100), volumes };
    console.log(`${o.id} : ${volumes.length} volumes`);
  }
  if (process.argv.includes('--requetes')) return;
  const lignes = Object.entries(reperes).map(([k, r]) => `${JSON.stringify(k)}:{"o":${JSON.stringify(r.o)},"volumes":[\n${r.volumes.map((/** @type {any} */ v) => JSON.stringify(v)).join(',\n')}]}`);
  const texte = `{"format":"pmb-reperes","version":1,"id":${JSON.stringify(id)},"source":"© les contributeurs d'OpenStreetMap, ODbL 1.0",\n"reperes":{\n${lignes.join(',\n')}}}\n`;
  JSON.parse(texte);
  writeFileSync(sortie, texte);
  console.log(`→ assets-src/maps/${id}/reperes.json (${(texte.length / 1000).toFixed(0)} Ko)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
