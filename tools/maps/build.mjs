// @ts-check
// Fabrication des cartes de sortie, hors ligne et déterministe : pour chaque dossier
// assets-src/maps/<id>/ qui a carte.json et donnees.json (écrit par « npm run maps:fetch -- <id> »),
// écrit public/assets/maps/<id>/route.json (type MapRoute de src/data/mapTypes.ts),
// chunks/NNN.glb (un maillage par rôle, fusion_<rôle>) et lointain.glb. Aucun identifiant de carte
// dans le code ; aucun accès au réseau. Quand donnees.json porte un enrichissement d'OpenStreetMap
// (clé « osm », tools/maps/enrichissement.mjs), il sert : vitesse limite par section, lampadaires à
// leur place, arbres isolés, alignements, parcs et palmiers, feux, passages piétons, glissières et
// murs, étages et toits en pente, commerces au bord du parcours (enseignes de la sortie de nuit).
//
//   node tools/maps/build.mjs [id…]      npm run maps:build [-- id…]

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ShapeUtils, Vector2 } from 'three';
import { apercu } from './apercu.mjs';
import { ACCOTEMENT, bordsDe, TROTTOIR } from './bords.mjs';
import { plafonner, semer } from './arbres.mjs';
import { eclairerAbords, raccorderNormales } from './eclairage.mjs';
import { eclairerPelouses } from './pelouses.mjs';
import { avancerRives, refleterFacades } from './rives.mjs';
import { preparerPonts } from './ponts.mjs';
import { repartirEau } from './eau.mjs';
import { enMaison, maison, rectangleDe } from './bungalows.mjs';
import { clocher, COUVERTURES, epurerVoies, maisonDePays, marquerRives, PANS, poserAbords } from './montagne.mjs';
import { auLarge, avancerMer, decoupure, falaise, greve, LARGE, quadriller, traitDeCote } from './houle.mjs';
import { chausseeCouverte, gardeChaussee, indexTriangles, PLAFOND_TUNNEL, resumerCouverture, resumerSolSurChaussee, solSurChaussee } from './couverture.mjs';
import { aire, boite, dansPolygone, hasard, indexPolyligne, simplifier } from './geom2d.mjs';
import { Assembleur, ecrireGlb } from './maillage.mjs';
import { DOSSIER_MATIERES as SOL_DIR, ecrireMatieres } from './matieres.mjs';
import { Grille, jalonner, MAP_SHOP_KINDS, vitessesLeLong } from './enrichissement.mjs';
import { GENRES, genreBatiment, piedCode } from './genres.mjs';
import { DOSSIER_ENSEIGNES, lireJeu, rangerMots } from './enseignes.mjs';
import { batirDeco } from './deco.mjs';
import { meubler } from './frontdemer.mjs';
import { devanture, epingles, rangerDevantures, semerBande } from './habillage.mjs';
import { batirImmeubles, cotesVus } from './immeubles.mjs';
import { peindreCarrefour, peindreGrille, peindreLosange, peindreStop } from './marquage.mjs';
import { eclairerParois, poserTramway } from './tramway.mjs';
import { comblerRue, etagesParDefaut, horsDesMurs, PAR_GROUPE, poserFoule, poserNeons, sousTablier, tablier } from './neons.mjs';
import { altitudeProfil, niveler } from './nivellement.mjs';
import { placer, poserPonts, preparerPermanent, surPont } from './permanent.mjs';
import { distanceParcs, FONDU, paver } from './pave.mjs';
import { abordsDePiste, viragesDePiste } from './vibreurs.mjs';
import { grandLarge, marquerPort, poserPort, viragesDuSol } from './port.mjs';
import { poserCircuit } from './tribunes.mjs';
import { couperTerrain, preparerQuais } from './quais.mjs';
import { auVide, balustrade, DECALAGES_GRADINS, gradin, murer, nivelerPaliers, RANGS_MURS } from './soutenements.mjs';
import { batirRempart, coucherRelief, hameau, pavillonDeCrete, piedDuMur, placerTours, REMPART, rempartLointain } from './crete.mjs';
import { eglise, ruine, salle } from './eglises.mjs';
import { comblerIlots } from './ilots.mjs';
import { partCouverte } from './reperes.mjs';
import { detourner, lisserGrille, modeler } from './retouches.mjs';
import { INSTANCES, maillagesPermanent } from './check.mjs';
import { comblerTrous } from './comblement.mjs';
import { continuiteChaussee, LARGEUR_MIN, LARGEUR_MIN_DEUX_VOIES, resumerContinuite } from './continuite.mjs';
import { adoucirVirages, decouper, dentsDeScie, densifier, largeurAdoucie, lisserSerie, ouvrirEpingle, pentes, rayonCercle, rayons, reechantillonnerCorde, sections as faireSections } from './trace.mjs';
import { Volumes } from './volumes.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = join(ROOT, 'assets-src', 'maps');
const OUT = join(ROOT, 'public', 'assets', 'maps');

/** Décalages du terrain au-delà du bord d'accotement, en mètres (le dernier est ramené à la demi-largeur du couloir). */
const DECALAGES = [0, 1.5, 3.5, 6, 9, 13, 18, 24, 32, 42, 54, 68, 85, 105, 127];
/** Au-dessus de l'océan, des rangs serrés jusqu'au bout du couloir : la falaise tombe en 11 m, où qu'elle soit. */
const DECALAGES_FALAISE = [0, 1.5, 3.5, 6, 9, 13, 18, 24, 30, 37, 44, 51, 58, 66, 74, 83, 92, 102];
/** Pente des talus (déblai et remblai) : 2 de haut pour 3 de long. */
const TALUS = 2 / 3;
/** Villages de bois dont la matière des murs suit le nom (route.json, modeles.bati). */
const BATIS = new Set(['bois', 'balneaire', 'deco', 'montagne']);
/** Adoucir la lèvre du talus aux deux premiers rangs, puis retrouver
 * exactement la pente et les seuils de pose des glissières à six mètres.
 * Interpolation linéaire entre rangs identique pour les arbres et le sol.
 * @param {number} d @param {number} hauteur @param {number} naturel */
function talusDoux(d, hauteur, naturel) {
  const limite = d < 1.5 ? d * 0.3 : d < 3.5 ? 0.45 + (d - 1.5) * 0.75 : d < 6 ? 1.95 + (d - 3.5) * 0.82 : d * TALUS;
  return hauteur + Math.max(-limite, Math.min(limite, naturel - hauteur));
}
/** Retrait des bâtiments rognés au-delà du bord du trottoir, en mètres. */
const RETRAIT_BATI = 0.5;
/**
 * Rayon minimal du rail en plan, m (cercle par les points à ±4 m) : un véhicule de 1,90 m de large y
 * tourne sans sortir d'une chaussée de deux fois sa largeur (carte.json, fabrication.rayonMin, pour
 * une autre valeur).
 */
const RAYON_MIN = 8;
/**
 * Garde du terrain : aucun triangle d'herbe au-dessus de l'emprise protégée (chaussée et trottoirs,
 * trottoirs relevés de 5 cm), m. À 10 cm (jusqu'au 18 novembre 2026), le terrain plat d'un port
 * affleurait sur la chaussée par plaques (« flaques d'herbe »).
 */
const TOL_TERRAIN = 0;
/** Côté au-dessous duquel une pièce de terrain découpée qui passe encore au-dessus de l'emprise est écartée, m. */
const DECOUPE_MIN = 1;
/**
 * Dessus du trottoir protégé, relevé au-dessus du vrai (le terrain qui le rejoint à son bord, au
 * centimètre près, n'est pas découpé), m. À 5 cm, l'herbe affleurait de 2 à 3 cm au bord des trottoirs.
 */
const RELEVE_TROTTOIR = 0.008;
/** Abaissement du terrain découpé sous l'emprise protégée, m. */
const ABAISSE = 0.15;
/** Tunnels : hauteur des piédroits, de la voûte, et du dessus (terrain recouvrant), au-dessus de l'axe. */
const TUNNEL = { piedroit: 5.2, voute: 6, dessus: 7.2 };

/** @param {number} v @param {number} [n] */
const arr = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
/** Contour convexe (tous les tournants du même sens). @param {number[][]} an */
const convexe = (an) => {
  let signe = 0;
  for (let i = 0; i < an.length; i += 1) {
    const a = /** @type {number[]} */ (an[i]);
    const b = /** @type {number[]} */ (an[(i + 1) % an.length]);
    const c = /** @type {number[]} */ (an[(i + 2) % an.length]);
    const k = Math.sign(((b[0] ?? 0) - (a[0] ?? 0)) * ((c[1] ?? 0) - (b[1] ?? 0)) - ((b[1] ?? 0) - (a[1] ?? 0)) * ((c[0] ?? 0) - (b[0] ?? 0)));
    if (k && signe && k !== signe) return false;
    if (k) signe = k;
  }
  return true;
};
/** @param {number} a @param {number} b @param {number} t */
const mix = (a, b, t) => a + (b - a) * t;

/**
 * Relief : grille du couloir (suites par ligne), repli sur la grille lointaine proche.
 * @param {any} d donnees.json
 * @param {number} [raser] carte.json, `fabrication.raserBosses` : remblais, talus de voies et dalles plus étroits que deux fois ce
 *   nombre de mailles sont ôtés du relevé (en ville, leurs bosses de 5 m bordent la rue sans rien porter)
 * @param {number} [lisser] carte.json, `fabrication.lisserRelief` (m) : moyenne sur cette distance de part et d'autre
 */
function relief(d, raser = 0, lisser = 0) {
  const pas = d.couloir.pas;
  /** @type {Map<number, Array<{ i0: number, v: Float64Array }>>} */
  const lignes = new Map();
  let k = 0;
  for (const [j, i0, n] of d.couloir.suites) {
    const v = new Float64Array(n);
    for (let t = 0; t < n; t += 1) v[t] = (d.couloir.dm[k++] ?? 0) / 10;
    const l = lignes.get(j);
    if (l) l.push({ i0, v });
    else lignes.set(j, [{ i0, v }]);
  }
  // Ouverture : le plus bas des voisins, puis le plus haut de ces plus bas, ligne par ligne puis colonne par colonne.
  for (const choix of raser ? [Math.min, Math.max] : [])
    for (const [di, dj] of [[1, 0], [0, 1]]) {
      const avant = new Map([...lignes].map(([j, l]) => [j, l.map((s) => ({ i0: s.i0, v: s.v.slice() }))]));
      const lire = (/** @type {number} */ i, /** @type {number} */ j) => {
        const s = avant.get(j)?.find((q) => i >= q.i0 && i < q.i0 + q.v.length);
        return s?.v[i - s.i0];
      };
      for (const [j, l] of lignes)
        for (const s of l)
          s.v.forEach((v, t) => {
            for (let k = -raser; k <= raser; k += 1) v = choix(v, lire(s.i0 + t + k * (di ?? 0), j + k * (dj ?? 0)) ?? v);
            s.v[t] = v;
          });
    }
  if (lisser) {
    const cases = [...lignes].flatMap(([j, l]) => l.flatMap((s) => Array.from(s.v, (v, t) => ({ s, t, i: s.i0 + t, j, v }))));
    lisserGrille(cases, Math.round(lisser / pas)).forEach((v, n) => {
      const c = /** @type {typeof cases[0]} */ (cases[n]);
      c.s.v[c.t] = v;
    });
  }
  /** @param {number} i @param {number} j */
  const noeud = (i, j) => {
    for (const s of lignes.get(j) ?? []) if (i >= s.i0 && i < s.i0 + s.v.length) return s.v[i - s.i0] ?? null;
    return null;
  };
  const g = d.lointain.proche;
  if (lisser) g.dm = lisserGrille(g.dm.map((/** @type {number} */ v, /** @type {number} */ k) => ({ i: k % g.nx, j: Math.floor(k / g.nx), v })), Math.round(lisser / g.pas));
  /** @param {number} x @param {number} z */
  const grossier = (x, z) => {
    const fi = Math.min(g.nx - 1.001, Math.max(0, x / g.pas - g.i0));
    const fj = Math.min(g.nz - 1.001, Math.max(0, z / g.pas - g.j0));
    const i = Math.floor(fi);
    const j = Math.floor(fj);
    const v = (/** @type {number} */ a, /** @type {number} */ b) => (g.dm[b * g.nx + a] ?? 0) / 10;
    return mix(mix(v(i, j), v(i + 1, j), fi - i), mix(v(i, j + 1), v(i + 1, j + 1), fi - i), fj - j);
  };
  /** Altitude du terrain nu (repère de la carte). @param {number} x @param {number} z */
  const nu = (/** @type {number} */ x, /** @type {number} */ z) => {
    const fi = x / pas;
    const fj = z / pas;
    const i = Math.floor(fi);
    const j = Math.floor(fj);
    const a = noeud(i, j);
    const b = noeud(i + 1, j);
    const c = noeud(i, j + 1);
    const e = noeud(i + 1, j + 1);
    if (a === null || b === null || c === null || e === null) return grossier(x, z);
    return mix(mix(a, b, fi - i), mix(c, e, fi - i), fj - j);
  };
  return Object.assign(nu, { grossier });
}

/**
 * Construit une carte : route, tronçons et relief lointain, en mémoire.
 * @param {string} id
 * @param {{ srcDir?: string, sansGarde?: boolean }} [o] sansGarde : terrain et routes voisines sans la garde de la chaussée (essais)
 */
export function buildMap(id, o = {}) {
  const dir = join(o.srcDir ?? SRC, id);
  const carte = JSON.parse(readFileSync(join(dir, 'carte.json'), 'utf8'));
  const d = JSON.parse(readFileSync(join(dir, 'donnees.json'), 'utf8'));
  if (d.format !== 'pmb-carte-donnees' || d.id !== id) throw new Error(`${id} : donnees.json inattendu`);
  const fab = carte.fabrication;
  const dl = carte.couloir.demiLargeur;
  /** Un profil en travers tous les K points du rail. */
  const K = fab.pasProfil ?? 2;
  // Boucle : le dernier point de l'axe répète le premier ; lissage périodique, pas ajusté pour que
  // le rail se referme exactement (le dernier point du rail est le premier).
  const boucle = Boolean(d.axe.boucle);
  // Route taillée dans la roche (carte.json, fabrication.talus) : des déblais et des remblais plus raides que 2 pour 3.
  const pente = fab.talus ?? TALUS;
  /** @type {typeof talusDoux} */
  const talus = fab.talus ? (dk, hauteur, naturel) => hauteur + Math.max(-1, Math.min(1, (naturel - hauteur) / Math.max(1e-6, dk < 1.5 ? dk * 0.3 : 0.45 + (dk - 1.5) * pente))) * (dk < 1.5 ? dk * 0.3 : 0.45 + (dk - 1.5) * pente) : talusDoux;
  /** Ponts et viaducs donnés par leurs abscisses (carte.json, fabrication.viaducs), à la place de ceux des données. @param {number} s */
  const enViaduc = (s) => (fab.viaducs ?? []).some((/** @type {number[]} */ [a = 0, b = 0]) => s >= a && s <= b);

  // Retouches déclarées (tools/maps/retouches.mjs) : tracé, relief lissé, talus et creux.
  const versCarte = fab.detours || carte.modelages ? placer(carte, d).versCarte : () => [0, 0];
  if (fab.detours) d.axe = detourner(d.axe, fab.detours, versCarte);
  // Relief lissé : lu une fois, avant le tracé ; sinon après les cartes qui le retouchent (rempart, nivellement).
  const lisse0 = fab.lisserRelief ? relief(d, fab.raserBosses, fab.lisserRelief) : null;

  // --- 1. Rail : densifié au mètre, lissé (plan et altitude), rééchantillonné à pas constant.
  const brut = [];
  for (let i = 0; i < d.axe.points.length; i += 3) brut.push([d.axe.points[i], d.axe.points[i + 2], d.axe.points[i + 1]]);
  const dense0 = densifier(brut, d.axe.rang, 1);
  // Bouts rognés (carte.json, fabrication.rogner : { debut, fin } en mètres, hors boucle) : un départ
  // posé au-delà d'un carrefour fait faire au chaînage un demi-tour que nul rail ne peut suivre.
  const rg = boucle ? {} : (fab.rogner ?? {});
  const a0 = Math.max(0, Math.round(rg.debut ?? 0));
  const a1 = dense0.points.length - Math.max(0, Math.round(rg.fin ?? 0));
  const dense = { points: dense0.points.slice(a0, a1), etiquettes: dense0.etiquettes.slice(a0, a1) };
  // Lissage, puis virages adoucis jusqu'au rayon minimal (épingles et angles droits des villes).
  let x0 = lisserSerie(dense.points.map((p) => p[0] ?? 0), fab.lissagePlan, boucle);
  let z0 = lisserSerie(dense.points.map((p) => p[1] ?? 0), fab.lissagePlan, boucle);
  // Épingles à ouvrir (carte.json, fabrication.epingles : [abscisse de la pointe, rayon]), en mètres de l'axe brut.
  for (const [s = 0, r = 0] of fab.epingles ?? []) ({ xs: x0, zs: z0 } = ouvrirEpingle(x0, z0, Math.round(s), r));
  const rayon = fab.rayonMin ?? RAYON_MIN;
  // Une épingle impossible à ouvrir sans traverser un autre tronçon garde le meilleur
  // rayon déjà obtenu, au lieu de revenir à l'angle brut du relevé. Déplacement total borné.
  let doux = adoucirVirages(x0, z0, Math.min(rayon, RAYON_MIN), { boucle });
  for (const palier of new Set([12, 16, rayon])) {
    if (palier > rayon || palier <= RAYON_MIN || doux.apres >= palier) continue;
    const suivant = adoucirVirages(doux.xs, doux.zs, palier, { boucle, max: 18, origine: { xs: x0, zs: z0 } });
    doux = { ...suivant, avant: doux.avant, passes: doux.passes + suivant.passes };
  }
  const xs = doux.xs;
  const zs = doux.zs;
  // Relief lissé : la route suit le terrain, et passe droit d'une rive à l'autre sur ses ponts.
  if (lisse0) {
    const pont = dense.etiquettes.map((k) => d.axe.troncons[k]?.sol === 'pont');
    dense.points.forEach((p) => (p[2] = lisse0(p[0] ?? 0, p[1] ?? 0)));
    for (let i = 1; i < pont.length; i += 1) {
      if (!pont[i]) continue;
      let j = i;
      while (j < pont.length - 1 && pont[j]) j += 1;
      const [ya = 0, yb = 0] = [dense.points[i - 1]?.[2], dense.points[j]?.[2]];
      for (let k = i; k < j; k += 1) /** @type {number[]} */ (dense.points[k])[2] = mix(ya, yb, (k - i + 1) / (j - i + 1));
      i = j;
    }
  }
  // Route au sommet d'un rempart (carte.json, « rempart ») : la crête est couchée à la pente voulue avant tout le reste.
  const rempart = carte.rempart ?? null;
  // Les bâtiments et les murs relevés sur l'axe sont ses tours et ses parapets : ils sont rebâtis (crete.mjs).
  if (rempart) [d.batiments, d.osm.barrieres, d.osm.commerces] = [[], [], []];
  // Port de commerce (carte.json, « port ») : ni arbres ni pelouses, tout est en béton.
  if (carte.port) [d.arbres, d.osm.arbres, d.osm.parcs] = [[], [], []];
  const crete = rempart && coucherRelief(d, xs, zs, relief(d), rempart);
  const ys = crete ? crete.ys : lisserSerie(dense.points.map((p) => p[2] ?? 0), fab.lissageAltitude, boucle);
  // Relief et profil réglés à la main (carte.json, « nivellement »), là où le relevé lit le haut des toits.
  const niv = carte.nivellement;
  if (niv) {
    const abs = [0];
    for (let i = 1; i < xs.length; i += 1) abs.push((abs[i - 1] ?? 0) + Math.hypot((xs[i] ?? 0) - (xs[i - 1] ?? 0), (zs[i] ?? 0) - (zs[i - 1] ?? 0)));
    const tour = boucle ? abs[abs.length - 1] : undefined;
    lisserSerie(abs.map((s) => altitudeProfil(niv.profil, s, tour)), fab.lissageAltitude, boucle).forEach((y, i) => (ys[i] = y));
    const { versCarte } = placer(carte, d);
    const sol = niv.sol.map((/** @type {number[]} */ [lon = 0, lat = 0, y = 0]) => [...versCarte(lon, lat), y]);
    for (let i = 0; i < xs.length; i += 40) if (!enViaduc(abs[i] ?? 0)) sol.push([xs[i], zs[i], ys[i]]);
    niveler(d, sol);
  }
  const releve = lisse0 ?? relief(d, fab.raserBosses);
  const modele = modeler(carte.modelages ?? [], versCarte);
  const terrainNu = carte.modelages ? Object.assign((/** @type {number} */ x, /** @type {number} */ z) => releve(x, z) + modele(x, z), { grossier: releve.grossier }) : releve;
  const lisse = xs.map((x, i) => [x, ys[i] ?? 0, zs[i] ?? 0]);
  // Corde constante : chaque point du rail à `step` mètres du précédent, épingles comprises ; en
  // boucle, pas ajusté pour retomber sur le départ.
  const rs = reechantillonnerCorde(lisse, fab.pasRail, { boucle });
  const step = rs.pas;
  const rail = rs.points.map((p) => [arr(p[0] ?? 0), arr(p[1] ?? 0), arr(p[2] ?? 0)]);
  if (boucle) rail[rail.length - 1] = [...(/** @type {number[]} */ (rail[0]))];
  const N = rail.length;
  const length = (N - 1) * step;
  const rangDe = (/** @type {number} */ i) => dense.etiquettes[Math.min(dense.etiquettes.length - 1, Math.round(rs.source[i] ?? 0))] ?? 0;

  // --- 2. Sections (sol, pont, tunnel ; agglomération ; voies ; largeur ; vitesse limite).
  /** Enrichissement d'OpenStreetMap, s'il y en a un. @type {any} */
  const osm = d.osm ?? null;
  // Pelouses que la donnée ne dit pas être un parc (carte.json, « pelouses ») : contours [longitude, latitude].
  if (osm && carte.pelouses) osm.parcs.push(...carte.pelouses.map((/** @type {number[][]} */ l) => l.flatMap(([lon = 0, lat = 0]) => placer(carte, d).versCarte(lon, lat))));
  // Vitesse limite (km/h) : celle du tronçon (OpenStreetMap seul), sinon celle de la route d'OSM qui
  // longe le rail ; 0 si inconnue.
  const vOsm = osm ? vitessesLeLong(rail, osm.routes) : [];
  const gabarit = fab.largeurMin;
  const valeurs = rail.map((_, i) => {
    const t = d.axe.troncons[rangDe(i)] ?? {};
    const lanes = t.voies && t.voies > 0 ? t.voies : 2;
    // Le gabarit de jeu est un plancher, les boulevards gardent leur largeur réelle.
    const mini = lanes >= 2 ? Math.max(LARGEUR_MIN_DEUX_VOIES, gabarit?.plusieursVoies ?? 0) : Math.max(LARGEUR_MIN, gabarit?.uneVoie ?? 0);
    const width = Math.max(t.largeur && t.largeur > 0 ? t.largeur : lanes * 3, mini);
    // Une carte peut poser un plancher : à 30 km/h, onze kilomètres de quais prennent vingt-deux minutes au chauffeur.
    const speed = Math.max(t.vitesse > 0 ? t.vitesse : (vOsm[i] ?? 0), fab.vitesseMin ?? 0);
    return { ground: /** @type {'sol' | 'pont' | 'tunnel'} */ (rempart ? 'pont' : fab.viaducs ? (enViaduc(i * step) ? 'pont' : 'sol') : (t.sol ?? 'sol')), urban: !carte.piste && (Boolean(t.urbain) || carte.bati === 'neon' || fab.urbain === 'partout'), lanes, width, speed };
  });
  const troncons = faireSections(valeurs, step, 30);
  // Déborder de 24 m avant et après chaque courbe serrée. Élargir APRÈS le filtrage des
  // tronçons pour ne déplacer ni les limites des tunnels et ponts, ni les changements de voie.
  const ample = new Uint8Array(N);
  if (gabarit?.virage) {
    const marge = Math.ceil(24 / step);
    rayons(rail, Math.ceil(6 / step)).forEach((r, i) => {
      if (r >= 65) return;
      for (let j = i - marge; j <= i + marge; j++) {
        const k = boucle ? (j + N - 1) % (N - 1) : j;
        if (k >= 0 && k < N) ample[k] = 1;
      }
    });
    if (boucle) ample[N - 1] = ample[0] ?? 0;
  }
  let index = 0;
  const elargies = rail.map((_, i) => {
    while (index < troncons.length - 1 && i * step >= (troncons[index]?.to ?? Infinity)) index++;
    const s = /** @type {typeof troncons[number]} */ (troncons[index]);
    const aire = (carte.aires ?? []).find((/** @type {any} */ a) => i * step >= a.debut && i * step <= a.fin);
    if (aire) return { ...s, width: Math.max(s.width, aire.largeur) };
    return ample[i] ? { ...s, width: Math.max(s.width, gabarit.virage) } : s;
  });
  const sections = faireSections(elargies, step, 0).map((s) => ({ from: arr(s.from), to: arr(s.to), ground: s.ground, urban: s.urban, lanes: s.lanes, width: s.width, ...(s.speed ? { speed: s.speed } : {}) }));
  // La dernière section finit pile au bout du parcours (pas non entier en boucle).
  const derniere = sections[sections.length - 1];
  if (derniere) derniere.to = boucle ? length : arr(length);
  const sectionDe = (/** @type {number} */ i) => {
    const s = i * step;
    return sections.find((x) => s >= x.from && s <= x.to) ?? /** @type {typeof sections[0]} */ (sections[sections.length - 1]);
  };
  const sec = rail.map((_, i) => sectionDe(i));
  // Largeur adoucie sur une vingtaine de mètres aux changements de section, jamais sous celle de la
  // section (la transition se fait dans la section étroite) : le pilote, qui lit la largeur de la
  // section, a toujours au moins cette chaussée-là.
  const largeur = largeurAdoucie(sec.map((s) => s.width), 8 / step);

  // --- 3. Repères locaux : tangente plane et normale à droite (X est, Z sud : droite = (−tz, tx)).
  const per = N - 1;
  const T = rail.map((_, i) => {
    const a = /** @type {number[]} */ (rail[boucle ? (((i - 2) % per) + per) % per : Math.max(0, i - 2)]);
    const b = /** @type {number[]} */ (rail[boucle ? (i + 2) % per : Math.min(N - 1, i + 2)]);
    const tx = (b[0] ?? 0) - (a[0] ?? 0);
    const tz = (b[2] ?? 0) - (a[2] ?? 0);
    const L = Math.hypot(tx, tz) || 1;
    return [tx / L, tz / L];
  });
  const lacs = d.lacs.map((/** @type {any} */ l) => {
    const anneaux = l.anneaux.map((/** @type {number[]} */ f) => {
      const a = [];
      for (let i = 0; i < f.length; i += 2) a.push([f[i] ?? 0, f[i + 1] ?? 0]);
      return a;
    });
    // OpenStreetMap ne dit pas « fleuve », et un relevé des toits en fausse le niveau : `quais.surface` (m²) et `quais.niveau`.
    const cours = l.nature === 'Ecoulement naturel' || Math.abs(aire(anneaux[0] ?? [])) >= (carte.quais?.surface ?? Infinity);
    // Embouchures (carte.json, mer.embouchures, m) : l'eau douce basse est à la mer ; un relevé à 30 m la met au niveau de la route.
    if (l.nature !== 'Mer' && l.y < (d.lacs.find((/** @type {any} */ m) => m.nature === 'Mer')?.y ?? 0) + (carte.mer?.embouchures ?? -Infinity)) l = { ...l, y: d.lacs.find((/** @type {any} */ m) => m.nature === 'Mer').y };
    return { nom: l.nom, nature: cours ? 'Ecoulement naturel' : l.nature, y: cours ? (carte.quais?.niveau ?? l.y) : l.y, anneaux, b: boite(anneaux) };
  });
  /** @param {number} x @param {number} z */
  const lacEn = (x, z) => lacs.find((/** @type {any} */ l) => x >= l.b[0] && x <= l.b[2] && z >= l.b[1] && z <= l.b[3] && dansPolygone(x, z, l.anneaux)) ?? null;
  // Quais d'un fleuve (carte.json, « quais ») : le terrain s'arrête net au mur haut (tools/maps/quais.mjs).
  // OpenStreetMap ne dit pas toujours qu'un plan d'eau est un cours d'eau : `quais.surface` (m²) garde les plus grands.
  const fleuve = carte.quais ? lacs.filter((/** @type {any} */ l) => l.nature === 'Ecoulement naturel' || (carte.quais.surface && Math.abs(aire(l.anneaux[0])) > carte.quais.surface)) : [];
  const idxAxe = indexPolyligne(rail, { ix: 0, iz: 2, cellule: 40 });
  if (carte.quais?.rive)
    for (const l of fleuve) {
      const libre = (/** @type {number} */ x, /** @type {number} */ z) => {
        const q = idxAxe.proche(x, z, 40);
        return q.i < 0 ? Infinity : q.d - (largeur[q.i] ?? 6) / 2 - 2.2;
      };
      l.anneaux[0] = avancerRives(l.anneaux[0], libre, carte.quais.rive, (carte.quais.pointes ?? []).map((/** @type {number[]} */ [lon = 0, lat = 0, r = 0]) => [...placer(carte, d).versCarte(lon, lat), r]));
      l.b = boite(l.anneaux);
    }
  const quais = fleuve.length
    ? preparerQuais(fleuve, terrainNu, {
        berge: carte.quais.berge,
        parapet: carte.quais.parapet,
        mur: carte.quais.mur,
        recul: carte.quais.recul,
        libre: (x, z) => {
          const q = idxAxe.proche(x, z, 40);
          return q.i < 0 ? Infinity : q.d - (largeur[q.i] ?? 6) / 2 - 2.2;
        },
      })
    : null;
  // Océan à houle (carte.json, « mer »: { houle, falaise }) : la distance signée au trait de côte, positive à terre (tools/maps/houle.mjs).
  const merDonnee = carte.mer?.houle ? lacs.find((/** @type {any} */ l) => l.nature === 'Mer') : null;
  const ocean = merDonnee && (() => {
    const idx = indexPolyligne(traitDeCote(merDonnee.anneaux[0]), { ix: 0, iz: 1, cellule: 40 });
    /** @param {number} x @param {number} z */
    const brute = (x, z) => idx.proche(x, z, 600).d * (dansPolygone(x, z, merDonnee.anneaux) ? -1 : 1) + decoupure(x, z);
    const avance = carte.mer.rive ? avancerMer({ ...carte.promenade, ...carte.mer.rive, origine: rail[Math.round(carte.promenade.repere / step)] ?? [] }) : null;
    /** @param {number} x @param {number} z */
    const cote = (x, z) => (avance ? Math.min(brute(x, z), avance(x, z) + decoupure(x, z)) : brute(x, z));
    return { y: carte.mer.niveau ?? merDonnee.y, contour: merDonnee.anneaux[0], idx, cote, avance };
  })();
  /** Bord de mer sans relief : une grève en pente très douce, des arbres jusqu'au sable sec. */
  const plat = carte.relief === 'plat';
  /** Rien ne pousse sous cette altitude au bord de l'océan. */
  const secs = ocean ? ocean.y + (plat ? 0.85 : 3) : -Infinity;
  /** Terrain nu, abaissé sous les plans d'eau. @param {number} x @param {number} z */
  const H = (x, z) => {
    if (quais) return quais.hauteurHaute(x, z);
    const h = terrainNu(x, z);
    if (ocean) {
      const d = ocean.cote(x, z);
      if (plat) return greve(h, d, ocean.y);
      if (d < 44) {
        const p = plage(x, z);
        const large = mix(carte.mer.falaise, 42, p);
        if (d < large) return falaise(h, d, ocean.y, large, 20 * p);
      }
    }
    const l = lacEn(x, z);
    if (l) return Math.min(h, l.y - 1.5);
    return ocean && carte.mer.deblai ? h + deblai(x, z, h) : h;
  };
  /** Part de plage (carte.json, mer.plages : [début, fin] en mètres du parcours), fondue sur 80 m. @param {number} x @param {number} z */
  const plage = (x, z) => {
    if (!carte.mer.plages) return 0;
    const q = idxRail.proche(x, z, 400);
    if (q.i < 0) return 0;
    const s = q.i * step;
    return Math.max(0, ...carte.mer.plages.map((/** @type {number[]} */ [a = 0, b = 0]) => Math.min(1, (s - a) / 80, (b - s) / 80)));
  };
  /**
   * Paroi au-dessus de la route (carte.json, mer.deblai, m) : là où le versant monte, le relevé à 30 m a gommé l'entaille
   * de la route ; il est relevé au bord du bas-côté et rejoint le vrai relief en 45 m.
   * @param {number} x @param {number} z @param {number} h
   */
  const deblai = (x, z, h) => {
    const pr = idxRail.proche(x, z, 60);
    const pf = pr.i < 0 ? undefined : profils[Math.min(NS - 1, Math.round(pr.i / K))];
    if (!pf || pf.ground !== 'sol' || pf.i * step > (carte.mer.deblaiJusque ?? Infinity)) return 0;
    const dk = pr.d - pf.e;
    if (dk <= 0.5 || dk >= 45) return 0;
    const q = /** @type {number[]} */ (rail[pr.i]);
    const [ux, uz] = [(x - (q[0] ?? 0)) / pr.d, (z - (q[2] ?? 0)) / pr.d];
    const amont = terrainNu((q[0] ?? 0) + ux * 38, (q[2] ?? 0) + uz * 38) - pf.y;
    const doux = (/** @type {number} */ t) => Math.max(0, Math.min(1, t)) ** 2 * (3 - 2 * Math.max(0, Math.min(1, t)));
    const s = pr.i * step;
    const creux = 0.62 + 0.24 * Math.sin(s / 23) + 0.16 * Math.sin(s / 9.1 + 1.7);
    return carte.mer.deblai * creux * doux((amont - 3) / 9) * doux((dk - 0.5) / 4) * (1 - doux((dk - 9) / 36)) * (h > pf.y - 1 ? 1 : 0);
  };

  // --- 4. Profils en travers aux stations (tous les K points), calculés une fois pour toute la carte.
  /** @type {number[]} */
  const stations = [];
  for (let i = 0; i < N; i += K) stations.push(i);
  if (stations[stations.length - 1] !== N - 1) stations.push(N - 1);
  const NS = stations.length;
  // Décalages retenus : ceux qui restent dans le couloir pour le plus large des profils, puis le bord du couloir.
  // Piste fermée (carte.json, « piste ») : dégagements et vibreurs, par station (tools/maps/vibreurs.mjs).
  const piste = carte.piste ? abordsDePiste(carte.piste, { rail, step, stations, demi: largeur.map((w) => w / 2), boucle, longueur: length }) : null;
  const eMax = Math.max(...largeur.map((w) => w / 2)) + Math.max(2.2, ...(piste?.sw ?? []), ...(fab.belvederes ?? []).map((/** @type {{ largeur: number }} */ b) => 2.2 + b.largeur)) + 0.5;
  const DEC = (fab.gradins ? DECALAGES_GRADINS : ocean ? DECALAGES_FALAISE : DECALAGES).filter((v) => v < dl - eMax - 5);
  const nT = DEC.length + 1;
  /** Chemins qui débouchent sur la route, si la carte creuse des fossés (carte.json, « fabrication.fosses », m). @type {Grille<number> | null} */
  const gChemins = fab.fosses ? new Grille(8) : null;
  if (gChemins)
    for (const v of d.voisines) {
      const pts = [];
      for (let i = 0; i < v.points.length; i += 3) pts.push([v.points[i], v.points[i + 2], 0]);
      for (const [x = 0, z = 0] of densifier(pts, pts.map(() => 0), 3).points) gChemins.ajouter(x, z, 0);
    }
  /** Rang du terrain vers 6 m du trottoir : le vide que protège une glissière ou un mur en aile. */
  const R6 = fab.gradins ? DEC.indexOf(4.8) : 3;
  // Normales moyennées sur une fenêtre qui grandit avec le décalage (évite les plis à l'intérieur des courbes).
  const cumX = [0];
  const cumZ = [0];
  for (const i of stations) {
    const t = /** @type {number[]} */ (T[i]);
    cumX.push((cumX[cumX.length - 1] ?? 0) - (t[1] ?? 0));
    cumZ.push((cumZ[cumZ.length - 1] ?? 0) + (t[0] ?? 0));
  }
  /** @param {number} s @param {number} w */
  const normale = (s, w) => {
    const a = Math.max(0, s - w);
    const b = Math.min(NS - 1, s + w);
    const nx = (cumX[b + 1] ?? 0) - (cumX[a] ?? 0);
    const nz = (cumZ[b + 1] ?? 0) - (cumZ[a] ?? 0);
    const L = Math.hypot(nx, nz) || 1;
    return [nx / L, nz / L];
  };
  // Le ruban va en ligne droite d'une station à la suivante (corde de K pas) : dans un virage de rayon
  // R, son milieu passerait à l'intérieur du rail de la flèche L²/8R. Chaque station est donc décalée
  // vers l'extérieur de la moitié de la flèche et élargie de la flèche : le milieu de la chaussée reste à
  // moins d'une demi-flèche du rail, et la chaussée déclarée (largeur de la section) est dessinée de
  // part et d'autre du rail sur toute la corde.
  const corde = K * step;
  /** Flèche (m) et sens de l'intérieur du virage (+1 : à droite) au point i du rail. @param {number} i */
  const fleche = (i) => {
    const ia = boucle ? (((i - K) % per) + per) % per : Math.max(0, i - K);
    const ib = boucle ? (i + K) % per : Math.min(N - 1, i + K);
    if (ia === i || ib === i) return { f: 0, cote: 0 };
    const a = /** @type {number[]} */ (rail[ia]);
    const b = /** @type {number[]} */ (rail[ib]);
    const p = /** @type {number[]} */ (rail[i]);
    const R = rayonCercle(a[0] ?? 0, a[2] ?? 0, p[0] ?? 0, p[2] ?? 0, b[0] ?? 0, b[2] ?? 0);
    const t = /** @type {number[]} */ (T[i]);
    const wx = ((a[0] ?? 0) + (b[0] ?? 0)) / 2 - (p[0] ?? 0);
    const wz = ((a[2] ?? 0) + (b[2] ?? 0)) / 2 - (p[2] ?? 0);
    return { f: Math.min(1, (corde * corde) / (8 * R)), cote: Math.sign(-(t[1] ?? 0) * wx + (t[0] ?? 0) * wz) };
  };
  /** Village sans trottoir (carte.json, modeles.trottoirs : false) : le bas-côté de gravier continue entre les maisons. */
  const trottoirs = carte.modeles?.trottoirs !== false;
  /** Belvédères (carte.json, fabrication.belvederes) : le bas-côté de gravier s'élargit, en 18 m, de part et d'autre. @param {number} s */
  const belvedere = (s) => Math.max(0, ...(fab.belvederes ?? []).map((/** @type {{ debut: number, fin: number, largeur: number }} */ b) => b.largeur * Math.max(0, Math.min(1, (s - b.debut) / 18, (b.fin - s) / 18))));
  const profils = stations.map((i, s) => {
    const q = /** @type {number[]} */ (rail[i]);
    const fl = fleche(i);
    const n0 = normale(s, 0);
    // Décalage vers l'extérieur du virage (−cote le long de la normale à droite).
    const dec = (-fl.cote * fl.f) / 2;
    const p = [(q[0] ?? 0) + (n0[0] ?? 0) * dec, q[1] ?? 0, (q[2] ?? 0) + (n0[1] ?? 0) * dec];
    // Élargie de la flèche entière : dans un S, le décalage change de côté d'une station à l'autre.
    // Marge de raccord de 6 cm entre deux profils, y compris au sommet des S.
    const hw = (largeur[i] ?? 6) / 2 + fl.f + Math.min(0.06, fl.f);
    const se = sec[i] ?? /** @type {typeof sections[0]} */ (sections[0]);
    // La transition trottoir / bas-côté se dessine entre deux profils. La
    // garder du côté rural pour que le talus ne pénètre pas dans le trottoir.
    const sw = piste ? (piste.sw[s] ?? ACCOTEMENT) : rempart ? REMPART.caniveau : trottoirs && (se.urban || sec[i - K]?.urban || sec[i + K]?.urban) ? TROTTOIR : ACCOTEMENT + belvedere(i * step);
    const bordure = piste ? (piste.bordure[s] ?? 0) : se.urban && trottoirs ? 0.14 : 0;
    const y = p[1] ?? 0;
    const e = hw + sw;
    const ye = y + bordure - (se.urban && trottoirs ? 0 : 0.05 * (1 - bordure / 0.14));
    return { i, s, p, hw, sw, e, y, ye, bordure, ground: se.ground, urban: se.urban, n: n0, dec };
  });
  // Emprise protégée : chaussée et trottoirs de toutes les passes du parcours, hors tunnel, en
  // triangles (chaussée bombée ; dessus du trottoir relevé de RELEVE_TROTTOIR). Aucun
  // triangle de terrain ni de route voisine ne passe au-dessus (garde.couvre) : là où le parcours se
  // frôle, s'enroule en lacets ou se croise, le terrain d'une passe s'arrête au bord de la chaussée
  // de l'autre au lieu de la recouvrir.
  /** @type {number[]} */
  const protege = [];
  /**
   * Emprise protégée sous la voûte des tunnels : aucun terrain entre elle et le plafond
   * (PLAFOND_TUNNEL) ; le terrain qui recouvre la voûte reste. Sans elle, l'herbe d'un talus voisin
   * replié par un virage traversait la chaussée à l'entrée du tunnel (vu le 18 novembre 2026).
   * @type {number[]}
   */
  const protegeTunnel = [];
  /** Coupe en travers protégée au point i : [u, hauteur] de gauche à droite. @param {number} i */
  const coupeProtegee = (i) => {
    const se = sec[i] ?? /** @type {typeof sections[0]} */ (sections[0]);
    const y = rail[i]?.[1] ?? 0;
    const pf = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(i / K))]);
    const hw = Math.max((largeur[i] ?? 6) / 2, se.width / 2 - 0.3) + Math.abs(pf.dec);
    const e = piste ? pf.e - 0.12 : hw + (se.urban && trottoirs ? 2.2 : 1.0);
    const yt = y + (se.urban && trottoirs ? 0.14 : -0.05) + RELEVE_TROTTOIR;
    return [
      [-e, yt],
      [-hw, yt],
      [-hw, y],
      [0, y + 0.06],
      [hw, y],
      [hw, yt],
      [e, yt],
    ];
  };
  for (let i = 0; i < N - 1; i += 1) {
    const sousVoute = (sec[i]?.ground ?? 'sol') === 'tunnel' || (sec[i + 1]?.ground ?? 'sol') === 'tunnel';
    const dest = sousVoute ? protegeTunnel : protege;
    const [A, B] = [i, i + 1].map((k) => {
      const p = /** @type {number[]} */ (rail[k]);
      const t = /** @type {number[]} */ (T[k]);
      return coupeProtegee(k).map(([u = 0, h = 0]) => [(p[0] ?? 0) - (t[1] ?? 0) * u, h, (p[2] ?? 0) + (t[0] ?? 0) * u]);
    });
    for (let k = 0; k < 6; k += 1) {
      const a0 = /** @type {number[]} */ (A?.[k]);
      const a1 = /** @type {number[]} */ (A?.[k + 1]);
      const b0 = /** @type {number[]} */ (B?.[k]);
      const b1 = /** @type {number[]} */ (B?.[k + 1]);
      // Les deux bandes verticales (bordure) n'ont pas d'aire : la garde les ignore.
      dest.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
    }
  }
  const garde0 = gardeChaussee(o.sansGarde ? [] : protege);
  const gardeTunnel = gardeChaussee(o.sansGarde ? [] : protegeTunnel);
  const garde = {
    /**
     * Le triangle passe-t-il au-dessus de l'emprise protégée (de plus de `tol` m), ou sous la voûte
     * d'un tunnel ? @param {number[]} a @param {number[]} b @param {number[]} c @param {number} tol
     */
    couvre: (a, b, c, tol) => garde0.couvre(a, b, c, tol) || gardeTunnel.couvre(a, b, c, tol, PLAFOND_TUNNEL),
    /** Hauteur de l'emprise protégée à ciel ouvert en (x, z), −Infinity hors d'elle. @param {number} x @param {number} z */
    hauteur: (x, z) => garde0.hauteur(x, z),
  };
  /** Pièces de terrain écartées après découpe (au-dessus de l'emprise), et leur aire, m². */
  let piecesEcartees = 0;
  let aireEcartee = 0;
  let aireEcarteeTunnel = 0;
  /** Aire écartée à ciel ouvert par abscisse (à 50 m près), m² : diagnostic. @type {Map<number, number>} */
  const zonesEcartees = new Map();
  /**
   * Pose un triangle de terrain (sommets déjà dans l'assembleur, sens conservé). S'il passe au-dessus
   * de l'emprise protégée, même de quelques centimètres (les « flaques d'herbe » sur la chaussée), il
   * est coupé en deux au milieu de son plus grand côté, récursivement ; un milieu qui tombe sur
   * l'emprise à ciel ouvert est abaissé à ABAISSE sous elle (le terrain passe sous la chaussée et le
   * trottoir). Les pièces qui ne dépassent plus sont posées ; celles qui dépassent encore sont
   * écartées quand leur plus grand côté descend sous DECOUPE_MIN (sous la voûte d'un tunnel, ou à
   * moins de DECOUPE_MIN du bord de l'emprise). Renvoie vrai si le triangle a été découpé.
   * @param {Assembleur} te @param {number} i0 @param {number} i1 @param {number} i2
   */
  const poserTerrain = (te, i0, i1, i2) => {
    const S = (/** @type {number} */ k) => [te.pos[k * 3] ?? 0, te.pos[k * 3 + 1] ?? 0, te.pos[k * 3 + 2] ?? 0];
    if (!garde.couvre(S(i0), S(i1), S(i2), TOL_TERRAIN)) {
      te.tri(i0, i1, i2);
      return false;
    }
    /** @type {Map<string, number>} */
    const milieux = new Map();
    const milieu = (/** @type {number} */ a, /** @type {number} */ b) => {
      const cle = a < b ? `${a}|${b}` : `${b}|${a}`;
      let m = milieux.get(cle);
      if (m === undefined) {
        const A = S(a);
        const B = S(b);
        const x = ((A[0] ?? 0) + (B[0] ?? 0)) / 2;
        const z = ((A[2] ?? 0) + (B[2] ?? 0)) / 2;
        // Hors de l'emprise, hauteur −Infinity : le milieu reste sur le côté.
        const h = garde.hauteur(x, z);
        const y = ((A[1] ?? 0) + (B[1] ?? 0)) / 2;
        m = te.sommet(x, h === -Infinity ? y : Math.min(y, h - ABAISSE), z);
        milieux.set(cle, m);
      }
      return m;
    };
    const couper = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c, prof = 0) => {
      const A = S(a);
      const B = S(b);
      const C = S(c);
      if (!garde.couvre(A, B, C, TOL_TERRAIN)) {
        te.tri(a, b, c);
        return;
      }
      const lab = Math.hypot((A[0] ?? 0) - (B[0] ?? 0), (A[2] ?? 0) - (B[2] ?? 0));
      const lbc = Math.hypot((B[0] ?? 0) - (C[0] ?? 0), (B[2] ?? 0) - (C[2] ?? 0));
      const lca = Math.hypot((C[0] ?? 0) - (A[0] ?? 0), (C[2] ?? 0) - (A[2] ?? 0));
      if (Math.max(lab, lbc, lca) <= DECOUPE_MIN || prof >= 24) {
        const aire = Math.abs(((B[0] ?? 0) - (A[0] ?? 0)) * ((C[2] ?? 0) - (A[2] ?? 0)) - ((C[0] ?? 0) - (A[0] ?? 0)) * ((B[2] ?? 0) - (A[2] ?? 0))) / 2;
        piecesEcartees += 1;
        aireEcartee += aire;
        if (gardeTunnel.couvre(A, B, C, TOL_TERRAIN, PLAFOND_TUNNEL)) aireEcarteeTunnel += aire;
        else {
          const pp = idxRail.proche(((A[0] ?? 0) + (B[0] ?? 0) + (C[0] ?? 0)) / 3, ((A[2] ?? 0) + (B[2] ?? 0) + (C[2] ?? 0)) / 3, dl);
          const k = Math.round((pp.i * step) / 50) * 50;
          zonesEcartees.set(k, (zonesEcartees.get(k) ?? 0) + aire);
        }
        return;
      }
      // Coupe du plus grand côté en son milieu (sens conservé) : une lanière fine n'est coupée que
      // dans sa longueur.
      if (lab >= lbc && lab >= lca) {
        const m = milieu(a, b);
        couper(a, m, c, prof + 1);
        couper(m, b, c, prof + 1);
      } else if (lbc >= lca) {
        const m = milieu(b, c);
        couper(b, m, a, prof + 1);
        couper(m, c, a, prof + 1);
      } else {
        const m = milieu(c, a);
        couper(c, m, b, prof + 1);
        couper(m, a, b, prof + 1);
      }
    };
    couper(i0, i1, i2);
    return true;
  };
  /** Abscisses (à 50 m près) des triangles de terrain découpés par la garde (poserTerrain) : diagnostic. @type {Set<number>} */
  const zonesRefusees = new Set();
  let terrainRefuse = 0;

  // Terrain : positions (pliages repoussés le long de la tangente) puis altitudes avec talus. Un
  // profil qui rencontre une rue parallèle s’arrête sur la médiatrice entre les deux
  // rues, avec un recouvrement étroit. S’arrêter à la rangée précédente ouvrait
  // des brèches de plusieurs mètres, surtout dans les épingles et autour des îlots.
  const idxRail = indexPolyligne(rail, { ix: 0, iz: 2, cellule: 40 });
  /** Écart en mètres le long du parcours entre deux points du rail (en boucle : par le plus court). @param {number} i @param {number} j */
  const ecartLe = (i, j) => {
    const d = Math.abs(i - j);
    return (boucle ? Math.min(d, per - d) : d) * step;
  };
  /**
   * Écart le long du parcours au-delà duquel une portion plus proche arrête le terrain. `virages: "nets"` : la bande
   * s'arrête aussi au cœur de sa propre épingle, au lieu de le traverser et de dresser des lames de l'autre côté.
   * @param {number} r
   */
  const autreBrin = (r) => (fab.virages === 'nets' ? 20 : 2 * r + 10);
  // Travées ouvertes d'un viaduc (« fabrication.viaducs ») : là où le parcours repasse sous lui-même. Le terrain y reste
  // au niveau d'en bas, d'un bord à l'autre sous le tablier, et n'arrête pas celui de la route du dessous.
  const ouvert = new Uint8Array(NS);
  /** Plus proche point du rail au sol à moins de r mètres, à plus de 60 m le long du parcours si `de` est donné. @param {number} x @param {number} z @param {number} r @param {number} [de] */
  const routeAuSol = (x, z, r, de) => {
    let v = { i: -1, d: r };
    idxRail.autour(x, z, r, (i, d) => {
      if (d < v.d && profils[Math.min(NS - 1, Math.round(i / K))]?.ground === 'sol' && (de === undefined || ecartLe(i, de) > 60)) v = { i, d };
    });
    return v;
  };
  if (fab.viaducs) profils.forEach((pr, s) => {
    if (pr.ground === 'pont' && routeAuSol(pr.p[0] ?? 0, pr.p[2] ?? 0, 22, pr.i).i >= 0) ouvert[s] = 1;
  });
  /** Sol sous une travée ouverte. @param {number} x @param {number} z */
  const solDessous = (x, z) => {
    const v = routeAuSol(x, z, 60);
    const pv = profils[Math.min(NS - 1, Math.round(v.i / K))];
    return (v.i >= 0 && pv ? talus(Math.max(0, v.d - pv.e), pv.ye, H(x, z)) : H(x, z)) - 0.12;
  };
  /** Le point du rail le plus proche, travées ouvertes non comprises. @param {number} x @param {number} z @param {number} r */
  const voisinDe = (x, z, r) => {
    const v = idxRail.proche(x, z, r);
    if (v.i < 0 || !ouvert[Math.min(NS - 1, Math.round(v.i / K))]) return v;
    let m = { i: -1, d: Infinity };
    idxRail.autour(x, z, r, (i, d) => {
      if (d < m.d && !ouvert[Math.min(NS - 1, Math.round(i / K))]) m = { i, d };
    });
    return m;
  };
  /** Un point au droit d'un tunnel du parcours, une dizaine de mètres de marge. @param {number} x @param {number} z */
  const surTunnel = (x, z) => {
    let oui = false;
    idxRail.autour(x, z, 30, (i) => {
      if (profils[Math.min(NS - 1, Math.round(i / K))]?.ground === 'tunnel') oui = true;
    });
    return oui;
  };
  let replies = 0;
  const terX = new Float64Array(NS * 2 * nT);
  const terZ = new Float64Array(NS * 2 * nT);
  const terY = new Float64Array(NS * 2 * nT);
  /** Dernière rangée posée avant une autre portion de route, 0 : aucune (couloir entier). */
  const butee = new Uint8Array(NS * 2);
  const at = (/** @type {number} */ s, /** @type {number} */ c, /** @type {number} */ k) => (s * 2 + c) * nT + k;
  let talusMax = 0;
  let ecartAxe = 0;
  for (const [c, cote] of /** @type {Array<[number, number]>} */ ([
    [0, -1],
    [1, 1],
  ])) {
    const coupe = new Uint8Array(NS);
    for (let k = 0; k < nT; k += 1) {
      for (let s = 0; s < NS; s += 1) {
        const pr = /** @type {typeof profils[0]} */ (profils[s]);
        let dk = k < DEC.length ? (DEC[k] ?? 0) : dl - pr.e;
        const w = Math.min(30, Math.round(dk / 6));
        const n = normale(s, w);
        let x = (pr.p[0] ?? 0) + (n[0] ?? 0) * cote * (pr.e + dk);
        let z = (pr.p[2] ?? 0) + (n[1] ?? 0) * cote * (pr.e + dk);
        if (s > 0) {
          const q = at(s - 1, c, k);
          const t = /** @type {number[]} */ (T[pr.i]);
          const av = (x - (terX[q] ?? 0)) * (t[0] ?? 0) + (z - (terZ[q] ?? 0)) * (t[1] ?? 0);
          if (av < 0.5) {
            x += (t[0] ?? 0) * (0.5 - av);
            z += (t[1] ?? 0) * (0.5 - av);
          }
        }
        if (k > 0) {
          const off = pr.e + dk;
          const q0 = at(s, c, k - 1);
          const x0 = terX[q0] ?? 0;
          const z0 = terZ[q0] ?? 0;
          if (coupe[s]) {
            const q = at(s, c, k);
            terX[q] = x0;
            terZ[q] = z0;
            terY[q] = terY[q0] ?? 0;
            replies += 1;
            continue;
          }
          const pp = voisinDe(x, z, off);
          if (!ouvert[s] && pp.i >= 0 && pp.d < off - 0.5 && ecartLe(pp.i, pr.i) > autreBrin(off)) {
            // Les rangées sont espacées de 1,5 à 22 m. Chercher le point
            // d’équilibre sans extrapoler ni modifier le bord du trottoir.
            const debut = DEC[k - 1] ?? 0;
            let a = 0;
            let b = 1;
            for (let j = 0; j < 7; j += 1) {
              const t = (a + b) * 0.5;
              const r = pr.e + mix(debut, dk, t);
              const voisin = voisinDe(mix(x0, x, t), mix(z0, z, t), r);
              if (voisin.d < r - 1.6 && ecartLe(voisin.i, pr.i) > autreBrin(r)) b = t;
              else a = t;
            }
            x = mix(x0, x, a);
            z = mix(z0, z, a);
            dk = mix(debut, dk, a);
            coupe[s] = 1;
            butee[s * 2 + c] = k;
          }
        }
        const q = at(s, c, k);
        terX[q] = x;
        terZ[q] = z;
        let hn = H(x, z);
        // Le couloir rejoint le relief lointain, à la maille plus large et abaissé près de la route : une crête finit en
        // versant dès le tiers du couloir, et le bord plonge dessous, au lieu d'une lame dressée sur le ciel.
        if (fab.virages === 'nets') {
          const t = Math.min(1, Math.max(0, (pr.e + dk) / dl - 0.35) / 0.4);
          hn = mix(hn, Math.min(hn, terrainNu.grossier(x, z)), t * t * (3 - 2 * t));
        }
        let y;
        if (ouvert[s]) y = solDessous(x, z);
        else if (pr.ground === 'sol') {
          // Au-dessus d'un tunnel du parcours, le terrain garde sa pente : une marche percerait la voûte.
          y = fab.gradins && !surTunnel(x, z) ? gradin(dk, pr.ye, (m) => H((pr.p[0] ?? 0) + (n[0] ?? 0) * cote * (pr.e + m), (pr.p[2] ?? 0) + (n[1] ?? 0) * cote * (pr.e + m))) : talus(dk, pr.ye, hn);
          if (k === 0) talusMax = Math.max(talusMax, Math.abs(hn - pr.ye));
        } else if (pr.ground === 'tunnel') y = Math.max(hn, pr.y + TUNNEL.dessus - dk * 0.5);
        else y = rempart ? piedDuMur(dk, pr.y, hn, rempart.hauteurMin) : quais ? talus(dk, pr.ye, hn) : Math.min(hn, pr.y - 2.5 + dk * 0.3);
        if (fab.virages === 'nets') y -= 25 * Math.max(0, ((pr.e + dk) / dl - 0.8) / 0.2);
        if (coupe[s] && fab.virages === 'nets') {
          // La plus haute des deux bandes descend jusqu'à l'autre : sinon son bord reste suspendu, le ciel dessous.
          let pres = pr.e + dk + 3;
          let vi = -1;
          idxRail.autour(x, z, pres, (i, d) => {
            if (d < pres && ecartLe(i, pr.i) > autreBrin(pr.e + dk)) [pres, vi] = [d, i];
          });
          const pv = profils[Math.min(NS - 1, Math.round(vi / K))];
          if (vi >= 0 && pv?.ground === 'sol') y = Math.min(y, talus(Math.max(0, pres - pv.e), pv.ye, hn));
        }
        // Fossé d'herbe après l'accotement, hors des bourgs, des remblais et des débouchés de chemins.
        if (gChemins && k === 1 && pr.ground === 'sol' && !pr.urban && hn > pr.ye - 0.6 && !gChemins.proches(x, z, 6).length) y -= fab.fosses;
        // Rabattre le dernier bord sous la nappe voisine pour éviter deux
        // surfaces coplanaires dans la zone de recouvrement.
        terY[q] = y - (coupe[s] ? Math.min(0.12, dk * 0.1) : 0);
      }
    }
  }
  /** La rangée k est à sa place : ni rabattue contre une autre portion de route, ni repoussée ou repliée par un virage. @param {number} s @param {number} cc @param {number} k */
  const enPlace = (s, cc, k) => {
    const pr = /** @type {typeof profils[0]} */ (profils[s]);
    const [x, z] = [terX[at(s, cc, k)] ?? 0, terZ[at(s, cc, k)] ?? 0];
    const place = pr.e + (DEC[k] ?? 0) - 0.4;
    return Math.hypot(x - (pr.p[0] ?? 0), z - (pr.p[2] ?? 0)) < place + 0.8 && idxRail.proche(x, z, dl).d >= place;
  };
  // Gradins : là où un lacet ne laisse pas la place d'un mur, le palier redevient un talus, sur dix mètres de fondu.
  if (fab.gradins) nivelerPaliers({ profils, corde, at, terY, butee });
  if (fab.gradins)
    for (const cc of [0, 1]) {
      let libre = profils.map(() => true);
      RANGS_MURS.forEach((k, r) => {
        libre = libre.map((v, s) => v && (profils[s]?.ground !== 'sol' || (enPlace(s, cc, k) && !surTunnel(terX[at(s, cc, k)] ?? 0, terZ[at(s, cc, k)] ?? 0))));
        const part = libre.map((v) => (v ? Infinity : 0));
        for (let s = 1; s < NS; s += 1) part[s] = Math.min(part[s] ?? 0, (part[s - 1] ?? 0) + corde / 10);
        for (let s = NS - 2; s >= 0; s -= 1) part[s] = Math.min(part[s] ?? 0, (part[s + 1] ?? 0) + corde / 10);
        profils.forEach((pr, s) => {
          const w = Math.min(1, part[s] ?? 1);
          if (w === 1 || pr.ground !== 'sol' || ouvert[s]) return;
          for (let q = k + 1; q <= (RANGS_MURS[r + 1] ?? nT - 1); q += 1) {
            const i = at(s, cc, q);
            const [x, z] = [terX[i] ?? 0, terZ[i] ?? 0];
            terY[i] = mix(talus(Math.max(0, Math.hypot(x - (pr.p[0] ?? 0), z - (pr.p[2] ?? 0)) - pr.e), pr.ye, H(x, z)), terY[i] ?? 0, w);
          }
        });
      });
      // Au-delà de la butée, les rangées sont repliées sur elle : même hauteur, sinon une lame de terrain se dresse.
      for (let s = 0; s < NS; s += 1) {
        const b = butee[s * 2 + cc] ?? 0;
        if (b) for (let k = b + 1; k < nT; k += 1) terY[at(s, cc, k)] = terY[at(s, cc, b)] ?? 0;
      }
    }
  for (const pr of profils) if (pr.ground === 'sol') ecartAxe = Math.max(ecartAxe, Math.abs(terrainNu(pr.p[0] ?? 0, pr.p[2] ?? 0) - pr.y));
  // Écart chaussée-terrain au bord : bord d'accotement contre premier sommet du terrain (sections au sol).
  let ecartBord = 0;
  for (let s = 0; s < NS; s += 1) {
    const pr = /** @type {typeof profils[0]} */ (profils[s]);
    if (pr.ground !== 'sol') continue;
    for (const c of [0, 1]) ecartBord = Math.max(ecartBord, Math.abs((terY[at(s, c, 0)] ?? 0) - pr.ye));
  }

  /** Terrain en gradins lu sur les rangées dessinées de la station s, à d mètres de l'axe. @param {number} x @param {number} z @param {number} s @param {number} d */
  const solProfil = (x, z, s, d) => {
    const pf = /** @type {typeof profils[0]} */ (profils[s]);
    if (d <= pf.e) return pf.ye;
    const cc = (x - (pf.p[0] ?? 0)) * (pf.n[0] ?? 0) + (z - (pf.p[2] ?? 0)) * (pf.n[1] ?? 0) > 0 ? 1 : 0;
    const dk = (/** @type {number} */ k) => DEC[k] ?? dl - pf.e;
    let k = 0;
    while (k < nT - 2 && dk(k + 1) <= d - pf.e) k += 1;
    return mix(terY[at(s, cc, k)] ?? 0, terY[at(s, cc, k + 1)] ?? 0, Math.min(1, (d - pf.e - dk(k)) / (dk(k + 1) - dk(k))));
  };
  /** Altitude du sol aménagé (talus compris) en un point, pour poser les objets. @param {number} x @param {number} z */
  const sol = (x, z) => {
    const q = quais?.en(x, z);
    return quais && q && q.f < 0 ? (q.d < 0 ? quais.niveau - 1.5 : quais.berge) : solHaut(x, z);
  };
  /** Le même, au niveau du quai haut jusqu'au droit de l'eau. @param {number} x @param {number} z */
  const solHaut = (x, z) => {
    const pr = idxRail.proche(x, z, dl);
    if (pr.i < 0) return H(x, z);
    const pf = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(pr.i / K))]);
    // `talusTunnel` : les objets suivent le talus dessiné de part et d'autre de la voûte (désactivé d'office : les cartes d'avant n'en bougent pas).
    if (pf.ground === 'tunnel') return Math.max(H(x, z), pf.y + TUNNEL.dessus - (fab.talusTunnel ? Math.max(0, pr.d - pf.e) * 0.5 : 0));
    if (pr.d <= pf.e) return pf.ye;
    if (ouvert[Math.min(NS - 1, Math.round(pr.i / K))]) return solDessous(x, z);
    const dk = pr.d - pf.e;
    if (rempart) return piedDuMur(dk, pf.y, H(x, z), rempart.hauteurMin);
    if (pf.ground !== 'sol' && !quais) return H(x, z);
    if (fab.gradins) return solProfil(x, z, Math.min(NS - 1, Math.round(pr.i / K)), pr.d);
    return talus(dk, pf.ye, H(x, z));
  };

  // --- 5. Glissières : le long de l'eau ou d'un vide, hors agglomération et hors pont ; partout au sol
  //     si la carte le demande (« glissieres »: « partout » : un circuit en ville, routes fermées).
  const partout = fab.glissieres === 'partout';
  const Rg = fab.glissieres === 'rares' ? rayons(rail, Math.round(10 / step)) : [];
  /** Côté extérieur du virage au point i (1 : à droite). @param {number} i */
  const exterieur = (i) => {
    const a = /** @type {number[]} */ (T[Math.max(0, i - 3)]);
    const b = /** @type {number[]} */ (T[Math.min(N - 1, i + 3)]);
    return (a[0] ?? 0) * (b[1] ?? 0) - (a[1] ?? 0) * (b[0] ?? 0) > 0 ? -1 : 1;
  };
  // Glissières d'OpenStreetMap (barrier=guard_rail) : là où l'une longe le bord de la chaussée.
  /** @type {Grille<number>} */
  const gGlis = new Grille(8);
  if (osm) for (const b of osm.barrieres) if (b.t === 0) for (const q of jalonner(b.p, 2)) gGlis.ajouter(q.x, q.z, 0);
  let glisOsm = 0;
  const glis = [0, 1].map((c) => {
    const f = profils.map((pr, s) => {
      if (partout) return pr.ground === 'sol';
      if (osm && pr.ground === 'sol') {
        const cote = c === 0 ? -1 : 1;
        const n = /** @type {number[]} */ (pr.n);
        if (gGlis.proches((pr.p[0] ?? 0) + (n[0] ?? 0) * cote * (pr.e + 0.3), (pr.p[2] ?? 0) + (n[1] ?? 0) * cote * (pr.e + 0.3), 3).length) {
          glisOsm += 1;
          return true;
        }
      }
      if (pr.urban || pr.ground !== 'sol') return false;
      const cote = c === 0 ? -1 : 1;
      // « rares » : au dehors des virages serrés seulement ; ailleurs, rien entre la route et le vide.
      if (fab.glissieres === 'rares' && ((Rg[pr.i] ?? Infinity) > 90 || cote !== exterieur(pr.i))) return false;
      const n = /** @type {number[]} */ (pr.n);
      const pt = (/** @type {number} */ dd) => [(pr.p[0] ?? 0) + (n[0] ?? 0) * cote * (pr.e + dd), (pr.p[2] ?? 0) + (n[1] ?? 0) * cote * (pr.e + dd)];
      const eau = [4, 10, 18].some((dd) => {
        const [x, z] = pt(dd);
        return lacEn(x ?? 0, z ?? 0) !== null;
      });
      const [x8, z8] = pt(8);
      const vide = terrainNu(x8 ?? 0, z8 ?? 0) < pr.ye - 3;
      return eau || vide || (terY[at(s, c, R6)] ?? 0) < pr.ye - 3;
    });
    // Comblement des trous de moins de 24 m, suppression des bouts de moins de 32 m.
    for (let s = 0; s < NS; s += 1)
      if (!f[s]) {
        let e = s;
        while (e < NS && !f[e]) e += 1;
        if (s > 0 && e < NS && e - s < 6) for (let t = s; t < e; t += 1) f[t] = true;
        s = e;
      }
    for (let s = 0; s < NS; s += 1)
      if (f[s]) {
        let e = s;
        while (e < NS && f[e]) e += 1;
        if (e - s < 8) for (let t = s; t < e; t += 1) f[t] = false;
        s = e;
      }
    return f;
  });

  // --- 6. Découpage en tronçons et attribution des objets au tronçon le plus proche.
  const bornes = decouper(NS, step * K, fab.longueurTroncon);
  const chunkDeStation = new Int32Array(NS);
  bornes.forEach(([a, b], c) => {
    for (let s = a; s <= b; s += 1) chunkDeStation[s] = c;
  });
  /** @param {number} x @param {number} z @param {number} r */
  const chunkEn = (x, z, r) => {
    const pr = idxRail.proche(x, z, r);
    return pr.i < 0 ? -1 : (chunkDeStation[Math.min(NS - 1, Math.round(pr.i / K))] ?? -1);
  };
  /** @type {Array<Map<import('./maillage.mjs').Role, Assembleur>>} */
  const parChunk = bornes.map(() => new Map());
  /** @param {number} c @param {import('./maillage.mjs').Role} role */
  const asm = (c, role) => {
    const m = /** @type {Map<import('./maillage.mjs').Role, Assembleur>} */ (parChunk[c]);
    let a = m.get(role);
    if (!a) {
      a = new Assembleur();
      m.set(role, a);
    }
    return a;
  };
  /** Bâti de pierre du tronçon (rempart). @param {number} c */
  const volumesEn = (c) => {
    const m = /** @type {Map<import('./maillage.mjs').Role, Assembleur>} */ (parChunk[c]);
    if (!m.has('pierre')) m.set('pierre', new Volumes());
    return /** @type {Volumes} */ (m.get('pierre'));
  };
  /** @type {Array<Record<typeof INSTANCES[number], number[]>>} */
  const instances = bornes.map(() => /** @type {any} */ (Object.fromEntries(INSTANCES.map((k) => [k, []]))));
  /** Commerces d'OSM par tronçon : abscisse, x, y, z (repère de la carte), genre. @type {number[][]} */
  const commercesParTroncon = bornes.map(() => []);

  // Décor permanent : fleuve, quais, ponts déclarés, immeubles de pierre et repères (tools/maps/permanent.mjs).
  const place = quais || carte.reperes ? placer(carte, d) : null;
  const ponts = quais && place ? poserPonts(carte.ponts ?? [], place.versCarte, quais) : [];
  const fichierReperes = join(dir, 'reperes.json');
  const permanent =
    place
      ? preparerPermanent({
          carte,
          donnees: d,
          reperes: existsSync(fichierReperes) ? JSON.parse(readFileSync(fichierReperes, 'utf8')) : null,
          quais,
          fleuve,
          ponts,
          place,
          sol: solHaut,
          distance: (x, z) => idxRail.proche(x, z, 500).d,
          emprise: (x, z) => {
            const pr = idxRail.proche(x, z, 45);
            return pr.i < 0 ? Infinity : pr.d - (profils[Math.min(NS - 1, Math.round(pr.i / K))]?.e ?? 0);
          },
          profils,
        })
      : null;

  // Un mur en aile prolonge chaque parapet côté talus, sauf si une
  // glissière protège déjà ce bord ou si le terrain revient à niveau.
  const tracerPont = preparerPonts(profils, step, (s, c) =>
    !glis[c]?.[s] && (terY[at(s, c, R6)] ?? 0) < (profils[s]?.ye ?? 0) - 1.65,
  );
  // Ville en gradins (« fabrication.gradins », tools/maps/soutenements.mjs) : murs et balustrades, au droit des marches du terrain.
  /** @param {number} s @param {number} cc @param {number} k @returns {import('./soutenements.mjs').Pied} */
  const pied = (s, cc, k) => {
    const [q, r] = [at(s, cc, k), at(s, cc, k + 1)];
    const pr = /** @type {typeof profils[0]} */ (profils[s]);
    const [x, z] = [terX[q] ?? 0, terZ[q] ?? 0];
    return { x, z, dedans: terY[q] ?? 0, dehors: terY[r] ?? 0, s: pr.i * step, rue: pr.ye, net: enPlace(s, cc, k) };
  };
  /** Balustrade de la travée s − 1 → s. @param {number} s @param {number} cc @param {number} c @param {import('./soutenements.mjs').Pied} a @param {import('./soutenements.mjs').Pied} b */
  const border = (s, cc, c, a, b) => {
    const n = [s - 1, s].map((q) => (profils[q]?.n ?? [0, 0]).map((v) => v * (cc ? 1 : -1)));
    const m = /** @type {Map<import('./maillage.mjs').Role, Assembleur>} */ (parChunk[c]);
    if (!m.has('treillis')) m.set('treillis', new Volumes());
    balustrade(volumesEn(c), /** @type {Volumes} */ (m.get('treillis')), [a, b], n);
  };
  /** Mur de la travée s − 1 → s au rang k, si le terrain y fait une marche ; faux : le terrain la garde. @param {number} s @param {number} cc @param {number} k @param {number} c */
  const soutenir = (s, cc, k, c) => {
    const rang = RANGS_MURS.indexOf(k);
    if (rang < 0 || profils[s - 1]?.ground !== 'sol' || profils[s]?.ground !== 'sol') return false;
    const [a, b] = [pied(s - 1, cc, k), pied(s, cc, k)];
    if (!a.net || !b.net || Math.hypot(a.x - b.x, a.z - b.z) < 0.05) return false;
    // Une même maçonnerie sur 58 m : l'abscisse repart de zéro (elle s'écrit au 1/64 sur 16 bits).
    const pan = Math.floor(((s - 1) * corde) / 58);
    a.s -= pan * 58;
    b.s -= pan * 58;
    const cote = cc ? 1 : -1;
    if (rang === 0 && auVide(a) && auVide(b) && !glis[cc]?.[s - 1]) border(s, cc, c, a, b);
    return murer(volumesEn(c), a, b, cote, rang, hasard(pan * 7 + rang, cc * 31 + 5));
  };
  /** Entre deux lacets : la bande la plus haute descend jusqu'à l'autre par un mur, au lieu d'un jour sous son bord. @param {number} s @param {number} cc @param {number} c */
  const fermerLacet = (s, cc, c) => {
    const [a, b] = [s - 1, s].map((v) => {
      const pr = /** @type {typeof profils[0]} */ (profils[v]);
      const k = butee[v * 2 + cc] ?? 0;
      if (!k || pr.ground !== 'sol') return null;
      const q = at(v, cc, k);
      const [x, z] = [terX[q] ?? 0, terZ[q] ?? 0];
      let [pres, i, qx, qz] = [pr.e + (DEC[k] ?? dl) + 6, -1, 0, 0];
      idxRail.autour(x, z, pres, (j, d, u, v) => {
        if (d < pres && ecartLe(j, pr.i) > autreBrin(pr.e + (DEC[k] ?? dl))) [pres, i, qx, qz] = [d, j, u, v];
      });
      if (i < 0) return null;
      const bas = Math.min(NS - 1, Math.round(i / K));
      // Deux trottoirs qui se chevauchent en plan : le mur recule au bord de celui d'en bas, celui du haut passe en encorbellement.
      const f = Math.max(1, ((profils[bas]?.e ?? 0) + 0.25) / Math.max(pres, 0.1));
      return { x: qx + (x - qx) * f, z: qz + (z - qz) * f, dedans: terY[q] ?? 0, dehors: Math.min(solProfil(x, z, bas, pres), terY[q] ?? 0), s: pr.i * step, rue: pr.ye, bord: k === 1, nez: [x, z], recule: f > 1 };
    });
    if (!a || !b) return;
    const pan = Math.floor(((s - 1) * corde) / 58);
    a.s -= pan * 58;
    b.s -= pan * 58;
    const cote = cc ? 1 : -1;
    const [na, nb] = [a, b].map((p) => ({ ...p, x: p.nez[0] ?? 0, z: p.nez[1] ?? 0 }));
    if (na && nb && a.bord && b.bord && auVide(a) && auVide(b) && !glis[cc]?.[s - 1]) border(s, cc, c, na, nb);
    if (na && nb && (a.recule || b.recule) && auVide(a) && auVide(b)) {
      const m = volumesEn(c);
      m.peindre('#b9ad97', 'uni');
      const dalle = [a, na, nb, b].map((p) => [p.x, p.dedans - 0.28, p.z]);
      m.carre(cc ? dalle : dalle.reverse());
    }
    murer(volumesEn(c), a, b, cote, 0, hasard(pan * 7, cc * 31 + 5));
  };
  // --- 7. Ruban de route, accotements, terrain, ouvrages, glissières, marquage : par tronçon.
  bornes.forEach(([a, b], c) => {
    const ch = asm(c, 'chaussee');
    const ac = asm(c, 'accotement');
    const te = asm(c, 'terrain');
    const ou = asm(c, 'ouvrage');
    const gl = asm(c, 'glissiere');
    /** @type {number[][]} */
    const prevRoute = [];
    for (let s = a; s <= b; s += 1) {
      const pr = /** @type {typeof profils[0]} */ (profils[s]);
      const n = pr.n;
      /** @param {number} u @param {number} y */
      const P = (u, y) => /** @type {[number, number, number]} */ ([(pr.p[0] ?? 0) + (n[0] ?? 0) * u, y, (pr.p[2] ?? 0) + (n[1] ?? 0) * u]);
      // Chaussée bombée : bord gauche, axe, bord droit.
      const r = [ch.sommet(...P(-pr.hw, pr.y)), ch.sommet(...P(0, pr.y + 0.06)), ch.sommet(...P(pr.hw, pr.y))];
      // Accotements (bordure de trottoir en agglomération) : bas, haut, extérieur.
      const acc = [-1, 1].map((cote) => [ac.sommet(...P(cote * pr.hw, pr.y)), ac.sommet(...P(cote * pr.hw, pr.y + pr.bordure)), ac.sommet(...P(cote * pr.e, pr.ye))]);
      // Piste fermée : l'accotement est plat un mètre après le bord (src/drive/rail.ts, hauteurSol), sa nature dans la teinte.
      const plat = piste ? [-1, 1].map((cote) => ac.sommet(...P(cote * (pr.hw + 1), pr.ye))) : [];
      if (piste) (ac.couleur ??= []).push(...[0, 0, 0, 1, 1, 1, 0, 1].flatMap((cc) => piste.teintes[cc]?.[s] ?? [0, 0, 0, 255]));
      const avant = /** @type {number[][] | undefined} */ (/** @type {unknown} */ (prevRoute[0]?.[2]));
      const ter = [0, 1].map((cc) => {
        // Une seule position au-delà du raccord, sans triangles de surface nulle.
        let dernier = -1;
        return Array.from({ length: nT }, (_, k) => {
          const i = at(s, cc, k);
          // `allegerLoin` : à plus de 24 m de la route un profil sur deux, à plus de 54 m un sur quatre ; les autres reprennent
          // le sommet du profil d'avant (aucune fente), les bouts du tronçon restent entiers.
          if (fab.allegerLoin && avant && s < b && k >= 7 && (s - a) % (k >= 10 ? 4 : 2)) return (dernier = avant[cc]?.[k] ?? dernier);
          if (!k || terX[i] !== terX[i - 1] || terZ[i] !== terZ[i - 1] || terY[i] !== terY[i - 1]) {
            dernier = te.sommet(terX[i] ?? 0, terY[i] ?? 0, terZ[i] ?? 0);
          }
          return dernier;
        });
      });
      const prev = prevRoute.pop();
      /** Triangle de terrain, découpé là où il passe au-dessus de la chaussée ou d'un trottoir. @param {number} i0 @param {number} i1 @param {number} i2 */
      const terre = (i0, i1, i2) => {
        if (i0 === i1 || i1 === i2 || i0 === i2) return;
        if (poserTerrain(te, i0, i1, i2)) {
          terrainRefuse += 1;
          zonesRefusees.add(Math.round((pr.i * step) / 50) * 50);
        }
      };
      if (prev && s > a) {
        const [pr0, pacc, pter, ppl] = /** @type {[number[], number[][], number[][], number[] | undefined]} */ (/** @type {unknown} */ (prev));
        // Sens : la face visible est vue d'en haut (Y vers le haut, avance vers la tangente).
        ch.quad(/** @type {number} */ (pr0[0]), /** @type {number} */ (pr0[1]), /** @type {number} */ (r[1]), /** @type {number} */ (r[0]));
        ch.quad(/** @type {number} */ (pr0[1]), /** @type {number} */ (pr0[2]), /** @type {number} */ (r[2]), /** @type {number} */ (r[1]));
        // Gauche : de l'extérieur vers la chaussée ; droite : de la chaussée vers l'extérieur.
        const L0 = /** @type {number[]} */ (pacc[0]);
        const L1 = /** @type {number[]} */ (acc[0]);
        const R0 = /** @type {number[]} */ (pacc[1]);
        const R1 = /** @type {number[]} */ (acc[1]);
        if (ppl) {
          ac.quad(L0[2] ?? 0, ppl[0] ?? 0, plat[0] ?? 0, L1[2] ?? 0);
          ac.quad(ppl[0] ?? 0, L0[1] ?? 0, L1[1] ?? 0, plat[0] ?? 0);
          ac.quad(R0[1] ?? 0, ppl[1] ?? 0, plat[1] ?? 0, R1[1] ?? 0);
          ac.quad(ppl[1] ?? 0, R0[2] ?? 0, R1[2] ?? 0, plat[1] ?? 0);
        }
        if (!ppl) ac.quad(/** @type {number} */ (L0[2]), /** @type {number} */ (L0[1]), /** @type {number} */ (L1[1]), /** @type {number} */ (L1[2]));
        ac.quad(/** @type {number} */ (L0[1]), /** @type {number} */ (L0[0]), /** @type {number} */ (L1[0]), /** @type {number} */ (L1[1]));
        ac.quad(/** @type {number} */ (R0[0]), /** @type {number} */ (R0[1]), /** @type {number} */ (R1[1]), /** @type {number} */ (R1[0]));
        if (!ppl) ac.quad(/** @type {number} */ (R0[1]), /** @type {number} */ (R0[2]), /** @type {number} */ (R1[2]), /** @type {number} */ (R1[1]));
        if (fab.gradins) for (const cc of [0, 1]) fermerLacet(s, cc, c);
        for (let k = 0; k < nT - 1; k += 1) {
          const mures = fab.gradins ? [0, 1].map((cc) => soutenir(s, cc, k, c)) : [false, false];
          const tl0 = /** @type {number[]} */ (pter[0]);
          const tl1 = /** @type {number[]} */ (ter[0]);
          const tr0 = /** @type {number[]} */ (pter[1]);
          const tr1 = /** @type {number[]} */ (ter[1]);
          for (const [q0, q1, q2, q3] of [
            [tl0[k + 1], tl0[k], tl1[k], tl1[k + 1]],
            [tr0[k], tr0[k + 1], tr1[k + 1], tr1[k]],
          ].filter((_, cc) => !mures[cc]).map((q) => q.map((v) => /** @type {number} */ (v)))) {
            terre(/** @type {number} */ (q0), /** @type {number} */ (q1), /** @type {number} */ (q2));
            terre(/** @type {number} */ (q0), /** @type {number} */ (q2), /** @type {number} */ (q3));
          }
        }
        if (ouvert[s] || ouvert[s - 1]) {
          // Le sol sous le tablier ; au droit de la culée, il remonte jusqu'à lui.
          const rang = (/** @type {number} */ q) => [0, 1, 2, 3, 4].map((k) => {
            const v = /** @type {typeof profils[0]} */ (profils[q]);
            const u = v.e * (k / 2 - 1);
            const [x, z] = [(v.p[0] ?? 0) + (v.n[0] ?? 0) * u, (v.p[2] ?? 0) + (v.n[1] ?? 0) * u];
            return te.sommet(x, ouvert[q] ? solDessous(x, z) : v.y - 0.9, z);
          });
          const [A, B] = [rang(s - 1), rang(s)];
          for (let k = 0; k < 4; k += 1) {
            terre(/** @type {number} */ (A[k]), /** @type {number} */ (A[k + 1]), /** @type {number} */ (B[k + 1]));
            terre(/** @type {number} */ (A[k]), /** @type {number} */ (B[k + 1]), /** @type {number} */ (B[k]));
          }
        }
      }
      prevRoute.push(/** @type {any} */ ([r, acc, ter, ...(piste ? [plat] : [])]));
    }
    // Un pont déclaré apporte son tablier, ses parapets et ses arches.
    if (!rempart) for (let s = a; s < b; s += 1) if (!surPont(ponts, profils[s]?.p[0] ?? 0, profils[s]?.p[2] ?? 0)) tracerPont(ou, s);
    // Tunnels : piédroits, voûte, réglettes de lumière au plafond (rôle « fenetre », éclairé la nuit),
    // dessus recouvert de terrain et fronton aux têtes. Faces doubles : vues du dedans et du dehors.
    const fe = asm(c, 'fenetre');
    for (let s = a; s < b; s += 1) {
      const p0 = /** @type {typeof profils[0]} */ (profils[s]);
      const p1 = /** @type {typeof profils[0]} */ (profils[s + 1]);
      if (p0.ground !== 'tunnel' || p1.ground !== 'tunnel') continue;
      const coupe = (/** @type {typeof profils[0]} */ pr) => {
        const P = (/** @type {number} */ u, /** @type {number} */ y) => /** @type {[number, number, number]} */ ([(pr.p[0] ?? 0) + (pr.n[0] ?? 0) * u, y, (pr.p[2] ?? 0) + (pr.n[1] ?? 0) * u]);
        const e = pr.e + 0.3;
        return [P(-e, pr.ye - 0.2), P(-e, pr.y + TUNNEL.piedroit), P(-e + 1.4, pr.y + TUNNEL.voute), P(e - 1.4, pr.y + TUNNEL.voute), P(e, pr.y + TUNNEL.piedroit), P(e, pr.ye - 0.2)];
      };
      const A = coupe(p0).map((v) => ou.sommet(...v));
      const B = coupe(p1).map((v) => ou.sommet(...v));
      for (let k = 0; k < 5; k += 1) {
        const q = /** @type {[number, number, number, number]} */ ([A[k], B[k], B[k + 1], A[k + 1]]);
        ou.quad(q[0], q[1], q[2], q[3]);
        ou.quad(q[0], q[3], q[2], q[1]);
      }
      // Dessus : terrain plat d'un bord à l'autre, au niveau du recouvrement.
      const dessus = (/** @type {typeof profils[0]} */ pr) =>
        [-1, 1].map((cote) => te.sommet((pr.p[0] ?? 0) + (pr.n[0] ?? 0) * cote * (pr.e + 0.5), pr.y + TUNNEL.dessus, (pr.p[2] ?? 0) + (pr.n[1] ?? 0) * cote * (pr.e + 0.5)));
      const [g0, d0] = dessus(p0);
      const [g1, d1] = dessus(p1);
      te.quad(/** @type {number} */ (g0), /** @type {number} */ (g1), /** @type {number} */ (d1), /** @type {number} */ (d0));
      te.quad(/** @type {number} */ (g0), /** @type {number} */ (d0), /** @type {number} */ (d1), /** @type {number} */ (g1));
      // Réglette : 0,3 m de large sous la voûte, une station sur deux.
      if (s % 2 === 0) {
        const L = [p0, p1].flatMap((pr) =>
          [-0.15, 0.15].map((u) => fe.sommet((pr.p[0] ?? 0) + (pr.n[0] ?? 0) * u, pr.y + TUNNEL.voute - 0.05, (pr.p[2] ?? 0) + (pr.n[1] ?? 0) * u)),
        );
        fe.quad(/** @type {number} */ (L[0]), /** @type {number} */ (L[2]), /** @type {number} */ (L[3]), /** @type {number} */ (L[1]));
        fe.quad(/** @type {number} */ (L[0]), /** @type {number} */ (L[1]), /** @type {number} */ (L[3]), /** @type {number} */ (L[2]));
      }
      // Frontons : aux têtes du tunnel, de la voûte au dessus.
      for (const [pr, voisin] of /** @type {Array<[typeof profils[0], typeof profils[0] | undefined]>} */ ([
        [p0, profils[s - 1]],
        [p1, profils[s + 2]],
      ])) {
        if (voisin && voisin.ground === 'tunnel') continue;
        const P = (/** @type {number} */ u, /** @type {number} */ y) => ou.sommet((pr.p[0] ?? 0) + (pr.n[0] ?? 0) * u, y, (pr.p[2] ?? 0) + (pr.n[1] ?? 0) * u);
        const e = pr.e + 0.5;
        const f = [P(-e, pr.y + TUNNEL.piedroit), P(e, pr.y + TUNNEL.piedroit), P(e, pr.y + TUNNEL.dessus), P(-e, pr.y + TUNNEL.dessus)];
        ou.quad(/** @type {number} */ (f[0]), /** @type {number} */ (f[1]), /** @type {number} */ (f[2]), /** @type {number} */ (f[3]));
        ou.quad(/** @type {number} */ (f[0]), /** @type {number} */ (f[3]), /** @type {number} */ (f[2]), /** @type {number} */ (f[1]));
        // Murs en aile : du piédroit au dernier profil à ciel ouvert, sous le terrain qui monte sur la voûte (sinon, on voit dessous).
        if (voisin && fab.talusTunnel) for (const cote of [-1, 1]) {
          const V = (/** @type {typeof profils[0]} */ q, /** @type {number} */ u, /** @type {number} */ y) => ou.sommet((q.p[0] ?? 0) + (q.n[0] ?? 0) * u * cote, y, (q.p[2] ?? 0) + (q.n[1] ?? 0) * u * cote);
          const [i0, i1, i2, i3] = /** @type {[number, number, number, number]} */ ([V(voisin, voisin.e, voisin.ye - 0.3), V(pr, pr.e + 0.3, pr.ye - 0.3), V(pr, pr.e + 0.3, pr.y + TUNNEL.dessus), V(voisin, voisin.e, voisin.ye + 0.6)]);
          ou.quad(i0, i1, i2, i3);
          ou.quad(i0, i3, i2, i1);
        }
      }
    }
    // Glissières : tôle à double onde de 30 cm, poteau à chaque station.
    for (const cc of [0, 1]) {
      let dernier = -1;
      /** @type {number[]} */
      let profil = [];
      const f = /** @type {boolean[]} */ (glis[cc]);
      const cote = cc === 0 ? -1 : 1;
      for (let s = a; s <= b; s += 1) {
        // Un port a ses glissières de béton (tools/maps/port.mjs) ; seules les étincelles lisent celles-ci.
        if (!f[s] || carte.port) continue;
        const pr = /** @type {typeof profils[0]} */ (profils[s]);
        const n = pr.n;
        const u = cote * (pr.e - 0.3);
        const x = (pr.p[0] ?? 0) + (n[0] ?? 0) * u;
        const z = (pr.p[2] ?? 0) + (n[1] ?? 0) * u;
        // Poteau : deux plans croisés.
        const t = /** @type {number[]} */ (T[pr.i]);
        for (const [dx, dz] of [
          [(t[0] ?? 0) * 0.07, (t[1] ?? 0) * 0.07],
          [(n[0] ?? 0) * 0.07, (n[1] ?? 0) * 0.07],
        ]) {
          const q = [gl.sommet(x - (dx ?? 0), pr.ye - 0.3, z - (dz ?? 0)), gl.sommet(x + (dx ?? 0), pr.ye - 0.3, z + (dz ?? 0)), gl.sommet(x + (dx ?? 0), pr.ye + 0.7, z + (dz ?? 0)), gl.sommet(x - (dx ?? 0), pr.ye + 0.7, z - (dz ?? 0))];
          gl.quad(/** @type {number} */ (q[0]), /** @type {number} */ (q[1]), /** @type {number} */ (q[2]), /** @type {number} */ (q[3]));
          gl.quad(/** @type {number} */ (q[1]), /** @type {number} */ (q[0]), /** @type {number} */ (q[3]), /** @type {number} */ (q[2]));
        }
        if (s < b && f[s + 1]) {
          const p1 = /** @type {typeof profils[0]} */ (profils[s + 1]);
          // Une coupe par station, partagée entre les travées successives.
          // Deux plis accrochent le soleil, le retour supérieur masque le poteau.
          const lisse = (/** @type {typeof profils[0]} */ q) =>
            [[0.45, -0.02], [0.52, -0.11], [0.60, -0.04], [0.68, -0.11], [0.75, -0.02], [0.75, 0.065], [0.45, 0.065]].map(([h, du]) => {
              const uu = cote * (q.e - 0.3 + (du ?? 0));
              return gl.sommet((q.p[0] ?? 0) + (q.n[0] ?? 0) * uu, q.ye + (h ?? 0), (q.p[2] ?? 0) + (q.n[1] ?? 0) * uu);
            });
          const A = dernier === s ? profil : lisse(pr);
          const B = lisse(p1);
          profil = B;
          dernier = s + 1;
          for (let i = 0; i + 1 < A.length; i += 1) {
            const q = [A[i], B[i], B[i + 1], A[i + 1]];
            if (cote > 0) gl.quad(/** @type {number} */ (q[0]), /** @type {number} */ (q[3]), /** @type {number} */ (q[2]), /** @type {number} */ (q[1]));
            else gl.quad(/** @type {number} */ (q[0]), /** @type {number} */ (q[1]), /** @type {number} */ (q[2]), /** @type {number} */ (q[3]));
          }
        }
      }
    }
  });

  // --- 7 bis. Bouts d'un parcours sans boucle : la chaussée s'arrêtait net sur le vide (pas de terrain
  //     proche au-delà du dernier profil, relief lointain abaissé de 4 m) : « la route est coupée ».
  //     Chaque bout est fermé par un demi-disque de trottoir (rayon : bord d'accotement) au niveau de
  //     l'accotement, une bordure entre lui et la chaussée, puis un éventail de terrain jusqu'au bord
  //     du couloir, aux mêmes talus que les profils. Les deux rayons extrêmes reprennent les sommets du
  //     dernier profil de terrain : aucune fente.
  if (!boucle) {
    /** Triangle tourné vers le haut (ordre corrigé d'après sa normale). @param {Assembleur} m @param {number} a @param {number} b @param {number} c @param {boolean} [terrain] */
    const dessus = (m, a, b, c, terrain = false) => {
      const P = (/** @type {number} */ k, /** @type {number} */ j) => m.pos[k * 3 + j] ?? 0;
      const ny = (P(b, 2) - P(a, 2)) * (P(c, 0) - P(a, 0)) - (P(b, 0) - P(a, 0)) * (P(c, 2) - P(a, 2));
      const [i, j, k] = ny >= 0 ? [a, b, c] : [a, c, b];
      // Terrain : découpé là où il passe au-dessus de l'emprise (poserTerrain), comme les profils.
      if (!terrain) m.tri(i, j, k);
      else if (poserTerrain(m, i, j, k)) terrainRefuse += 1;
    };
    for (const [s, sens, c] of /** @type {Array<[number, number, number]>} */ ([
      [0, -1, 0],
      [NS - 1, 1, bornes.length - 1],
    ])) {
      const pr = /** @type {typeof profils[0]} */ (profils[s]);
      if (pr.ground === 'tunnel') continue;
      const t = /** @type {number[]} */ (T[pr.i]);
      const fx = (t[0] ?? 0) * sens;
      const fz = (t[1] ?? 0) * sens;
      const n = pr.n;
      const ac = asm(c, 'accotement');
      const te = asm(c, 'terrain');
      const A = 12;
      /** Direction du rayon a (−90° : côté gauche du profil, +90° : côté droit). @param {number} a */
      const dir = (a) => {
        const th = -Math.PI / 2 + (Math.PI * a) / A;
        // Côté droit du profil : +n ; au départ (sens −1), la droite de la marche est à gauche du rayon.
        const cd = sens > 0 ? 1 : -1;
        return [Math.cos(th) * fx + Math.sin(th) * cd * (n[0] ?? 0), Math.cos(th) * fz + Math.sin(th) * cd * (n[1] ?? 0)];
      };
      // Demi-disque de trottoir et bordure contre la chaussée.
      if (carte.bouts === 'raquette') {
        // La voiture part sur la chaussée : demi-disque de route, puis le trottoir et sa bordure en font le tour.
        const ch = asm(c, 'chaussee');
        const axe = ch.sommet(pr.p[0] ?? 0, pr.y + 0.06, pr.p[2] ?? 0);
        /** @param {Assembleur} m @param {number} r @param {number} y */
        const arc = (m, r, y) => Array.from({ length: A + 1 }, (_, a) => {
          const [dx = 0, dz = 0] = dir(a);
          return m.sommet((pr.p[0] ?? 0) + dx * r, y, (pr.p[2] ?? 0) + dz * r);
        });
        const [rive, bas, haut, bord] = /** @type {[number[], number[], number[], number[]]} */ ([arc(ch, pr.hw, pr.y), arc(ac, pr.hw, pr.y), arc(ac, pr.hw, pr.y + pr.bordure), arc(ac, pr.e, pr.ye)]);
        const v = (/** @type {number[]} */ l, /** @type {number} */ i) => /** @type {number} */ (l[i]);
        for (let a = 0; a < A; a += 1) {
          dessus(ch, axe, v(rive, a), v(rive, a + 1));
          // Face de la bordure, tournée vers la chaussée.
          ac.quad(v(bas, a), v(bas, a + 1), v(haut, a + 1), v(haut, a));
          dessus(ac, v(haut, a), v(bord, a), v(bord, a + 1));
          dessus(ac, v(haut, a), v(bord, a + 1), v(haut, a + 1));
        }
      } else {
        const centre = ac.sommet(pr.p[0] ?? 0, pr.ye, pr.p[2] ?? 0);
        const bord = Array.from({ length: A + 1 }, (_, a) => {
          const [dx = 0, dz = 0] = dir(a);
          return ac.sommet((pr.p[0] ?? 0) + dx * pr.e, pr.ye, (pr.p[2] ?? 0) + dz * pr.e);
        });
        for (let a = 0; a < A; a += 1) dessus(ac, centre, /** @type {number} */ (bord[a]), /** @type {number} */ (bord[a + 1]));
        const bas = [-pr.hw, 0, pr.hw].map((u, k) => ac.sommet((pr.p[0] ?? 0) + (n[0] ?? 0) * u, pr.y + (k === 1 ? 0.06 : 0), (pr.p[2] ?? 0) + (n[1] ?? 0) * u));
        const haut = [-pr.hw, 0, pr.hw].map((u) => ac.sommet((pr.p[0] ?? 0) + (n[0] ?? 0) * u, pr.ye, (pr.p[2] ?? 0) + (n[1] ?? 0) * u));
        for (let k = 0; k < 2; k += 1) {
          const q = /** @type {number[]} */ ([bas[k], bas[k + 1], haut[k + 1], haut[k]]);
          ac.quad(/** @type {number} */ (q[0]), /** @type {number} */ (q[1]), /** @type {number} */ (q[2]), /** @type {number} */ (q[3]));
          ac.quad(/** @type {number} */ (q[0]), /** @type {number} */ (q[3]), /** @type {number} */ (q[2]), /** @type {number} */ (q[1]));
        }
      }
      // Éventail de terrain : anneaux aux décalages des profils, au-delà du bord d'accotement.
      /** @type {number[][]} */
      const anneaux = [];
      for (let a = 0; a <= A; a += 1) {
        const cote = sens > 0 ? (a === 0 ? 0 : a === A ? 1 : -1) : a === 0 ? 1 : a === A ? 0 : -1;
        const [dx = 0, dz = 0] = dir(a);
        anneaux.push(
          Array.from({ length: nT }, (_, k) => {
            if (cote >= 0) return te.sommet(terX[at(s, cote, k)] ?? 0, terY[at(s, cote, k)] ?? 0, terZ[at(s, cote, k)] ?? 0);
            const dk = k < DEC.length ? (DEC[k] ?? 0) : dl - pr.e;
            const x = (pr.p[0] ?? 0) + dx * (pr.e + dk);
            const z = (pr.p[2] ?? 0) + dz * (pr.e + dk);
            const hn = H(x, z);
            const y = rempart ? piedDuMur(dk, pr.y, hn, rempart.hauteurMin) : pr.ground === 'sol' ? talus(dk, pr.ye, hn) : Math.min(hn, pr.y - 2.5 + dk * 0.3);
            return te.sommet(x, y, z);
          }),
        );
      }
      for (let a = 0; a < A; a += 1)
        for (let k = 0; k < nT - 1; k += 1) {
          const r0 = /** @type {number[]} */ (anneaux[a]);
          const r1 = /** @type {number[]} */ (anneaux[a + 1]);
          for (const [i0, i1, i2] of [
            [r0[k], r1[k], r1[k + 1]],
            [r0[k], r1[k + 1], r0[k + 1]],
          ]) {
            dessus(te, /** @type {number} */ (i0), /** @type {number} */ (i1), /** @type {number} */ (i2), true);
          }
        }
    }
  }

  // Marquage : axe en tirets (3 m, 10 m de vide), lignes de rive continues hors agglomération.
  /**
   * Bande de marquage suivant le rail entre deux points, au décalage u (m), largeur l.
   * @param {number} i0 @param {number} i1 @param {(i: number) => number} u @param {number} l
   */
  const bande = (i0, i1, u, l) => {
    if (rempart) return;
    const c = chunkDeStation[Math.min(NS - 1, Math.floor(i0 / K))] ?? 0;
    const m = asm(c, 'marquage');
    /** @type {number[]} */
    let prev = [];
    for (let i = i0; i <= i1; i += 1) {
      const p = /** @type {number[]} */ (rail[i]);
      const t = /** @type {number[]} */ (T[i]);
      const n = [-(t[1] ?? 0), t[0] ?? 0];
      const hw = (largeur[i] ?? 6) / 2;
      const ui = u(i);
      const cur = [ui - l / 2, ui + l / 2].map((uu) => m.sommet((p[0] ?? 0) + (n[0] ?? 0) * uu, (p[1] ?? 0) + 0.06 * (1 - Math.min(1, Math.abs(uu) / hw)) + 0.015, (p[2] ?? 0) + (n[1] ?? 0) * uu));
      if (prev.length) m.quad(/** @type {number} */ (prev[0]), /** @type {number} */ (prev[1]), /** @type {number} */ (cur[1]), /** @type {number} */ (cur[0]));
      prev = cur;
    }
  };
  const tiret = Math.round(3 / step);
  const periode = Math.round(13 / step);
  const axeJaune = carte.modeles?.axe === 'jaune';
  if (!axeJaune && carte.marquage?.axe !== false) for (let i = 0; i + tiret < N; i += periode) if ((sec[i]?.ground ?? 'sol') !== 'tunnel') bande(i, i + tiret, () => 0, 0.13);
  if (axeJaune) {
    // Axe jaune : double ligne pleine dans les virages et à leurs abords, tirets ailleurs, sans chevaucher deux tronçons.
    const Rm = rayons(rail, Math.round(10 / step));
    const portee = Math.round(30 / step);
    const plein = rail.map((_, i) => Rm.slice(Math.max(0, i - portee), i + portee + 1).some((r) => r < 160));
    for (const [a, b] of bornes) {
      const i1 = stations[b] ?? 0;
      for (let i = stations[a] ?? 0; i < i1; ) {
        let e = i;
        while (e < i1 && plein[e] === plein[i] && (plein[i] || e - i < periode)) e += 1;
        if (plein[i]) for (const u of [-0.11, 0.11]) bande(i, e, () => u, 0.1);
        else bande(i, Math.min(e, i + tiret), () => 0, 0.13);
        i = e;
      }
    }
  }
  // Lignes de rive, par morceaux qui ne chevauchent pas deux tronçons.
  for (const [a, b] of bornes) {
    const i0 = stations[a] ?? 0;
    const i1 = stations[b] ?? 0;
    let s = i0;
    while (s < i1) {
      if (sec[s]?.urban && !carte.marquage?.rives) {
        s += 1;
        continue;
      }
      let e = s;
      while (e < i1 && (!sec[e]?.urban || carte.marquage?.rives)) e += 1;
      if (e > s) for (const cote of [-1, 1]) bande(s, e, (i) => cote * ((largeur[i] ?? 6) / 2 - 0.3), 0.15);
      s = e + 1;
    }
  }

  /** Outil de marquage au point `s` : pose un quadrilatère [u à droite, v en avant], collé à la chaussée. @param {number} s @returns {import('./marquage.mjs').Route} */
  const surRoute = (s) => {
    const m = asm(chunkDeStation[Math.min(NS - 1, Math.floor(s / step / K))] ?? 0, 'marquage');
    const point = (/** @type {number} */ u, /** @type {number} */ v) => {
      const k = Math.max(0, Math.min(N - 1.001, (s + v) / step));
      const [i, f] = [Math.floor(k), k % 1];
      const [p = [], q = [], t = []] = [rail[i], rail[i + 1], T[i]];
      const hw = (largeur[i] ?? 6) / 2;
      return m.sommet(mix(p[0] ?? 0, q[0] ?? 0, f) - (t[1] ?? 0) * u, mix(p[1] ?? 0, q[1] ?? 0, f) + 0.06 * (1 - Math.min(1, Math.abs(u) / hw)) + 0.02, mix(p[2] ?? 0, q[2] ?? 0, f) + (t[0] ?? 0) * u);
    };
    return { demi: (largeur[Math.max(0, Math.min(N - 1, Math.round(s / step)))] ?? 6) / 2, quad: (c) => m.quad(...(/** @type {[number, number, number, number]} */ (c.map(([u = 0, v = 0]) => point(u, v))))) };
  };
  // Passages piétons d'OpenStreetMap peints sur le parcours : bandes de 0,5 m tous les mètres en
  // travers de la chaussée, 3 m de long (matière « marquage »).
  let nbPassages = 0;
  /** Rangs du rail où un passage est peint. @type {number[]} */
  const passagesPeints = [];
  if (osm) {
    /** @type {number[]} */
    const faits = [];
    for (let k = 0; k < osm.passages.length; k += 3) {
      const pr = idxRail.proche(osm.passages[k] ?? 0, osm.passages[k + 1] ?? 0, 12);
      if (pr.i < 0) continue;
      const i = Math.min(N - 1, Math.round(pr.i + pr.t));
      const hw = (largeur[i] ?? 6) / 2;
      if (pr.d > hw + 1.5 || (sec[i]?.ground ?? 'sol') === 'tunnel' || faits.some((j) => ecartLe(i, j) < 10)) continue;
      faits.push(i);
      const p = /** @type {number[]} */ (rail[i]);
      const t = /** @type {number[]} */ (T[i]);
      const m = asm(chunkDeStation[Math.min(NS - 1, Math.floor(i / K))] ?? 0, 'marquage');
      for (let u = -hw + 0.55; u + 0.5 <= hw - 0.3; u += 1) {
        const v = [
          [u, -1.5],
          [u + 0.5, -1.5],
          [u + 0.5, 1.5],
          [u, 1.5],
        ].map(([uu = 0, tt = 0]) => m.sommet((p[0] ?? 0) - (t[1] ?? 0) * uu + (t[0] ?? 0) * tt, (p[1] ?? 0) + 0.06 * (1 - Math.min(1, Math.abs(uu) / hw)) + 0.02, (p[2] ?? 0) + (t[0] ?? 0) * uu + (t[1] ?? 0) * tt));
        m.quad(/** @type {number} */ (v[0]), /** @type {number} */ (v[1]), /** @type {number} */ (v[2]), /** @type {number} */ (v[3]));
      }
      nbPassages += 1;
      passagesPeints.push(i);
    }
    // Marquage du pays (carte.json, « marquage ») : losanges 30 m et 50 m avant un passage, dans chaque sens.
    /** @type {Array<{ s: number, sens: number }>} */
    const losanges = [];
    if (carte.marquage?.losanges)
      for (const i of faits)
        for (const [d, sens] of [[30, 1], [50, 1], [30, -1], [50, -1]]) {
          const s = i * step - (d ?? 0) * (sens ?? 1);
          const loin = !(carte.marquage?.carrefours ?? []).some((/** @type {{ s: number, rayon: number }} */ c) => Math.abs(s - c.s) < c.rayon + 10);
          // Deux passages proches : un seul losange à cet endroit.
          if (!loin || s < 4 || s > length - 4 || faits.some((j) => ecartLe(Math.round(s / step), j) * step < 7) || losanges.some((q) => q.sens === sens && Math.abs(q.s - s) < 12)) continue;
          losanges.push({ s, sens: sens ?? 1 });
          peindreLosange(surRoute(s), sens ?? 1);
        }
  }
  for (const s of carte.marquage?.arrets ?? []) peindreStop(surRoute(s));
  if (carte.port && piste) marquerPort(surRoute, piste.virages, length);
  if (carte.marquage?.grille) for (let k = 0; k <= carte.marquage.grille.places; k += 1) peindreGrille(surRoute(carte.marquage.grille.s - 8 * k), k);
  for (const c of carte.marquage?.carrefours ?? []) peindreCarrefour(surRoute(c.s), c.rayon);
  // Murs et murets d'OpenStreetMap à moins de 30 m du parcours, hors de son emprise : 0,3 m d'épaisseur,
  // 1,2 m de haut faute de hauteur connue (matière « mur », genre « muret » porté par la hauteur de
  // chaque sommet : tools/maps/genres.mjs ; pas de fenêtres dessinées sur un muret).
  let longueurMurs = 0;
  if (osm && !piste)
    for (const b of osm.barrieres) {
      if (b.t !== 1 || b.h >= (carte.murailles?.min ?? Infinity)) continue;
      const h = b.h > 0 ? Math.min(4, b.h) : 1.2;
      /** @typedef {{ x: number, z: number, y: number, c: number }} PointMur */
      /** @type {PointMur | null} */
      let prev = null;
      // Pierres du muret (bâti de montagne) : elles suivent son abscisse, sa normale lissée les étirait.
      let abscisse = 1;
      for (const q of jalonner(b.p, 3)) {
        const pr = idxRail.proche(q.x, q.z, 30);
        const pf = pr.i >= 0 ? profils[Math.min(NS - 1, Math.round(pr.i / K))] : null;
        // Murs de quai de la donnée : déjà bâtis, avec leur parapet.
        if (!pf || pr.d < pf.e + 0.4 || pf.ground === 'tunnel' || (quais?.en(q.x, q.z)?.f ?? 9) < (carte.quais?.murets ?? 7)) {
          prev = null;
          continue;
        }
        const c = chunkDeStation[Math.min(NS - 1, Math.round(pr.i / K))] ?? 0;
        const y = sol(q.x, q.z);
        if (prev && prev.c === c) {
          const mu = asm(c, 'mur');
          const L = Math.hypot(q.x - prev.x, q.z - prev.z) || 1;
          // o : normale (uz, −ux) de la marche, côté « extérieur » des anneaux de bâtiments.
          const ox = ((q.z - prev.z) / L) * 0.15;
          const oz = (-(q.x - prev.x) / L) * 0.15;
          const S = (/** @type {{ x: number, z: number }} */ a, /** @type {number} */ k, /** @type {number} */ yy) => (carte.bati === 'montagne' ? mu.sommetUV(a.x + ox * k, piedCode(yy, GENRES.muret), a.z + oz * k, a === prev ? abscisse : abscisse + L, 0) : mu.sommet(a.x + ox * k, piedCode(yy, GENRES.muret), a.z + oz * k));
          const [pb, pt, qt, qb] = [S(prev, 1, prev.y - 0.3), S(prev, 1, prev.y + h), S(q, 1, y + h), S(q, 1, y - 0.3)];
          mu.quad(pb, pt, qt, qb);
          const [pb2, pt2, qt2, qb2] = [S(prev, -1, prev.y - 0.3), S(prev, -1, prev.y + h), S(q, -1, y + h), S(q, -1, y - 0.3)];
          mu.quad(pb2, qb2, qt2, pt2);
          mu.quad(pt, pt2, qt2, qt);
          longueurMurs += L;
          abscisse += L;
        }
        prev = /** @type {any} */ ({ x: q.x, z: q.z, y, c });
      }
    }

  // --- 8. Routes voisines : rubans posés sur le sol aménagé, arrêtés au bord de l’accotement.
  for (const v of d.voisines) {
    const pts = [];
    for (let i = 0; i < v.points.length; i += 3) pts.push([v.points[i], v.points[i + 2]]);
    const dn = densifier(pts.map((p) => [p[0], p[1], 0]), pts.map(() => 0), 4).points;
    const w = Math.max(3, Math.min(9, v.largeur)) / 2;
    /** @type {number[]} */
    let prev = [];
    let prevC = -1;
    for (let i = 0; i < dn.length; i += 1) {
      const p = /** @type {number[]} */ (dn[i]);
      const q = /** @type {number[]} */ (dn[Math.min(dn.length - 1, i + 1)]);
      const o = /** @type {number[]} */ (dn[Math.max(0, i - 1)]);
      const tx = (q[0] ?? 0) - (o[0] ?? 0);
      const tz = (q[1] ?? 0) - (o[1] ?? 0);
      const L = Math.hypot(tx, tz) || 1;
      const x = p[0] ?? 0;
      const z = p[1] ?? 0;
      const pr = idxRail.proche(x, z, dl + 30);
      const pf = pr.i >= 0 ? profils[Math.min(NS - 1, Math.round(pr.i / K))] : null;
      const c = pr.i >= 0 ? (chunkDeStation[Math.min(NS - 1, Math.round(pr.i / K))] ?? -1) : -1;
      // Le ruban s’arrête au bord de l’accotement, et au mur du quai (le pont déclaré prend la suite).
      if (!pf || pr.d < pf.e + 0.5 || c < 0 || (quais?.en(x, z)?.f ?? w + 1) < w + 0.6) {
        prev = [];
        continue;
      }
      const m = asm(c, 'voie');
      const nx = -tz / L;
      const nz = tx / L;
      const cur = [-w, w].map((u) => m.sommet(x + nx * u, sol(x + nx * u, z + nz * u) + 0.12, z + nz * u));
      if (prev.length && prevC === c) {
        // Garde : le ruban d'une route voisine ne passe pas au-dessus de la chaussée qu'il rejoint.
        const q = [prev[0], prev[1], cur[1], cur[0]].map((k) => [m.pos[(k ?? 0) * 3] ?? 0, m.pos[(k ?? 0) * 3 + 1] ?? 0, m.pos[(k ?? 0) * 3 + 2] ?? 0]);
        const [q0, q1, q2, q3] = /** @type {number[][]} */ (q);
        // Gradins : une rue voisine ne grimpe pas au mur d'un palier, elle s'arrête à son pied et reprend dessus.
        const mur = fab.gradins && q.some((u, k) => Math.abs((u[1] ?? 0) - (q[(k + 1) % 4]?.[1] ?? 0)) > 0.35 * Math.hypot((u[0] ?? 0) - (q[(k + 1) % 4]?.[0] ?? 0), (u[2] ?? 0) - (q[(k + 1) % 4]?.[2] ?? 0)));
        if (!mur && !garde.couvre(/** @type {number[]} */ (q0), /** @type {number[]} */ (q1), /** @type {number[]} */ (q2), 0.1) && !garde.couvre(/** @type {number[]} */ (q0), /** @type {number[]} */ (q2), /** @type {number[]} */ (q3), 0.1))
          m.quad(/** @type {number} */ (prev[0]), /** @type {number} */ (prev[1]), /** @type {number} */ (cur[1]), /** @type {number} */ (cur[0]));
      }
      prev = cur;
      prevC = c;
    }
  }

  /** Distance au rivage qu'on voit, positive en mer : au-delà du trait de côte, le talus de la route peut avancer sur l'eau. @param {number} x @param {number} z */
  const rivage = (x, z) => {
    if (!ocean) return 0;
    const d = -ocean.cote(x, z);
    const pr = Math.abs(d) < 60 ? idxRail.proche(x, z, dl) : null;
    const pf = pr && pr.i >= 0 ? profils[Math.min(NS - 1, Math.round(pr.i / K))] : null;
    return pr && pf ? Math.min(d, (ocean.y - pf.ye) / pente + pr.d - pf.e) : d;
  };
  /** @param {Assembleur} m @param {number[][]} cases @param {number} y */
  const verserMer = (m, cases, y) => {
    /** @type {Map<string, number>} */
    const vus = new Map();
    const v = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ d) => {
      const k = `${x}|${z}`;
      let id = vus.get(k);
      if (id === undefined) vus.set(k, (id = m.sommetUV(x, y, z, d, 0)));
      return id;
    };
    for (const t of cases) m.tri(v(t[0] ?? 0, t[1] ?? 0, t[2] ?? 0), v(t[3] ?? 0, t[4] ?? 0, t[5] ?? 0), v(t[6] ?? 0, t[7] ?? 0, t[8] ?? 0));
  };
  // --- 9. Lacs et mer : carreaux de 100 m, chacun dans tous les tronçons dont le rail passe à moins
  //     de `porteeEau` mètres (tools/maps/eau.mjs) : l'eau visible depuis un tronçon y est entière.
  const railsTroncons = bornes.map(([a, b]) => {
    const i0 = stations[a] ?? 0;
    const i1 = stations[b] ?? 0;
    /** @type {number[][]} */
    const pts = [];
    for (let i = i0; i <= i1; i += 5) pts.push([rail[i]?.[0] ?? 0, rail[i]?.[2] ?? 0]);
    pts.push([rail[i1]?.[0] ?? 0, rail[i1]?.[2] ?? 0]);
    return pts;
  });
  // Océan à houle : ses cases sont dans chaque tronçon qui les longe, leur distance au rivage dans l'attribut uv.
  railsTroncons.forEach((pts, c) => {
    if (!ocean) return;
    const idx = indexPolyligne(pts, { cellule: 100 });
    const portee = fab.porteeEau ?? 1200;
    const b = boite([pts]);
    const garder = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ r) => idx.proche(x, z, portee + r).i >= 0;
    verserMer(asm(c, 'eau'), quadriller([b[0] - portee, b[1] - portee, b[2] + portee, b[3] + portee], rivage, { fin: 16, max: 256, garder }), ocean.y);
  });
  repartirEau(lacs.filter((/** @type {any} */ l) => !fleuve.includes(l) && l !== merDonnee), railsTroncons, { portee: fab.porteeEau ?? 1200 }).forEach((liste, c) => {
    if (liste.length === 0) return;
    const m = asm(c, 'eau');
    for (const { y, tris } of liste) {
      /** @type {Map<string, number>} */
      const vus = new Map();
      const v = (/** @type {number} */ x, /** @type {number} */ z) => {
        const k = `${x}|${z}`;
        let id = vus.get(k);
        if (id === undefined) {
          // Sur la côte de l'océan, l'eau douce est plate : 1 dans uv.y (src/drive/scene/houle.ts).
          id = ocean ? m.sommetUV(x, y, z, LARGE, 1) : m.sommet(x, y, z);
          vus.set(k, id);
        }
        return id;
      };
      for (const t of tris) m.tri(v(t[0] ?? 0, t[1] ?? 0), v(t[2] ?? 0, t[3] ?? 0), v(t[4] ?? 0, t[5] ?? 0));
    }
  });

  // --- 10. Bâtiments : emprise extrudée, toit plat, bandes de fenêtres par étage.
  let nbBatiments = 0;
  /** Point du rail à l'abscisse `s`, tangente et bord du trottoir. @param {number} s */
  const pointRail = (s) => {
    const i = Math.max(0, Math.min(N - 1, Math.round(s / step)));
    const p = /** @type {number[]} */ (rail[i]);
    const t = /** @type {number[]} */ (T[i]);
    const st = Math.min(NS - 1, Math.round(i / K));
    const pf = /** @type {typeof profils[0]} */ (profils[st]);
    return { i, s: i * step, c: chunkDeStation[st] ?? 0, x: p[0] ?? 0, y: p[1] ?? 0, z: p[2] ?? 0, tx: t[0] ?? 0, tz: t[1] ?? 0, e: pf.e, ye: pf.ye };
  };
  /** Lumières colorées des enseignes par tronçon : x, y, z, rouge, vert, bleu. @type {number[][]} */
  const lueursParTroncon = bornes.map(() => []);
  // Piste fermée : tribunes, stands, passerelles, pneus, grillages, éclairage (tools/maps/tribunes.mjs), avant les bâtiments et les arbres qu'ils écartent.
  // Circuit en ville (carte.json, « course ») : les mêmes, derrière les glissières du trottoir ; la route n'en change pas.
  const circuit = piste || carte.course
    ? (carte.port ? poserPort : poserCircuit)({
        conf: carte.port ?? carte.piste ?? carte.course,
        rue: !piste,
        hors: (k) => profils[k]?.ground !== 'sol' && !piste,
        virages: piste?.virages ?? viragesDePiste(rail, step, boucle),
        sw: piste?.sw ?? profils.map((p) => p.sw),
        longueur: length,
        boucle,
        pas: length / (NS - 1),
        // En ville, tout s'aligne sur le trottoir dessiné, décalé du rail dans les virages serrés.
        rail: piste ? pointRail : (s) => {
          const q = pointRail(s);
          const pf = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(q.i / K))]);
          return { ...q, x: pf.p[0] ?? 0, z: pf.p[2] ?? 0, tx: pf.n[1] ?? 0, tz: -(pf.n[0] ?? 0) };
        },
        maille: (c) => asm(c, 'neon'),
        sol,
        libre: (x, z, marge) => {
          const pr = idxRail.proche(x, z, 60);
          return pr.i < 0 || pr.d > (profils[Math.min(NS - 1, Math.round(pr.i / K))]?.e ?? 0) + marge;
        },
        lampe: (c, x, y, z, echelle, cap) => instances[c]?.lampadaire.push(x, y, z, echelle, cap),
        foule: (c, x, y, z, cap) => instances[c]?.foule.push(x, y, z, 1, cap),
        lueur: (c, x, y, z, teinte) => lueursParTroncon[c]?.push(x, y, z, ...teinte),
        batiments: d.batiments,
        proche: (/** @type {number} */ x, /** @type {number} */ z) => { const pr = idxRail.proche(x, z, dl); return pr.i < 0 ? null : { s: pr.i * step, d: pr.d }; },
        rive: (/** @type {number} */ x, /** @type {number} */ z) => quais?.en(x, z)?.f ?? Infinity,
        reflet: permanent?.reflet ?? (() => undefined),
        sections,
        step,
      })
    : null;
  if (circuit && 'objets' in circuit) /** @type {any[] | undefined} */ (permanent?.objets)?.push(.../** @type {any} */ (circuit).objets, ...(quais ? [{ nom: 'large', role: 'eau', maille: grandLarge(/** @type {any} */ (fleuve)[0].anneaux[0], quais.niveau), portee: 0 }] : []));
  // Rues à tramway et parois de lumière d'un tunnel (tools/maps/tramway.mjs).
  const colore = { rail: pointRail, maille: (/** @type {number} */ c) => asm(c, 'neon'), lueur: (/** @type {number} */ c, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number[]} */ teinte) => lueursParTroncon[c]?.push(x, y, z, ...teinte) };
  if (carte.tramway) poserTramway({ conf: carte.tramway, ...colore });
  // Abscisses des parois dessinées, du premier au dernier profil de chaque tunnel.
  /** @type {number[][]} */
  const parois = [];
  profils.forEach((pr, s) => {
    if (pr.ground !== 'tunnel') return;
    if (profils[s - 1]?.ground === 'tunnel') /** @type {number[]} */ (parois.at(-1))[1] = pr.i * step;
    else parois.push([pr.i * step, pr.i * step]);
  });
  for (const p of carte.paroisLumineuses ?? []) eclairerParois(p, { ...colore, parois });
  // Lumières posées à la main au sol d'une place : x, z, hauteur au-dessus du sol, teinte.
  for (const [x = 0, z = 0, h = 3, ...teinte] of carte.lumieres ?? []) {
    const pr = idxRail.proche(x, z, dl);
    if (pr.i >= 0) colore.lueur(chunkDeStation[Math.min(NS - 1, Math.round(pr.i / K))] ?? 0, x, sol(x, z) + h, z, teinte);
  }
  // Ses prés ouverts montrent le pied des arbres et des bâtiments : ils se posent sur le terrain dessiné, qui s'écarte de
  // `sol` vers le bord du couloir. Hauteur non finie là où ce bord plonge, ou sans terrain : rien n'y est posé.
  const pays = carte.bati === 'montagne';
  const terrainPiste = (piste || (ocean && !plat) || pays || fab.gradins) && indexTriangles(parChunk.flatMap((m) => { const te = m.get('terrain'); return te ? [{ role: 'terrain', positions: te.pos, index: te.idx }] : []; }), 12);
  /** @param {number} x @param {number} z */
  const solDessine = (x, z) => {
    if (!terrainPiste || (fab.gradins && (quais?.en(x, z)?.f ?? 1) < 0)) return sol(x, z);
    let y = -Infinity;
    if (idxRail.proche(x, z, (fab.gradins ? 1 : ocean ? 0.86 : pays ? 0.97 : 0.8) * dl).i >= 0) terrainPiste.au(x, z, (/** @type {string} */ _, /** @type {number} */ h) => { y = Math.max(y, h); });
    // Gradins : au bord du couloir ou dans un jour entre deux lacets, le sol calculé.
    return fab.gradins && y === -Infinity ? sol(x, z) : y;
  };
  if (pays) {
    const pas = parChunk.map((m) => epurerVoies(m.get('voie'), solDessine));
    console.log(`  routes voisines : ${pas.reduce((s, q) => s + (q?.apres ?? 0), 0)} pas gardés sur ${pas.reduce((s, q) => s + (q?.avant ?? 0), 0)}`);
  }
  /** Point sur l'emprise d'un ouvrage du circuit, à 4 m près. @param {number} x @param {number} z */
  const dansCircuit = (x, z) => circuit !== null && [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]].some(([a = 0, b = 0]) => circuit.emprises.some((e) => dansPolygone(x + a, z + b, [e])));
  /** Ville de néons (carte.json, « bati »: « neon », tools/maps/neons.mjs) : ses immeubles, bâtis ensemble. */
  const neons = carte.bati === 'neon' ? carte.neons : null;
  /** @type {Array<import('./neons.mjs').BatiNeon & { pied: number }>} */
  const batisNeon = [];
  /** Front de mer pastel (carte.json, « bati »: « deco », tools/maps/deco.mjs). @type {import('./deco.mjs').BatiDeco[]} */
  const batisDeco = [];
  const tabliers = (neons?.viaducs ?? []).map((/** @type {import('./neons.mjs').Viaduc} */ v) => tablier(v, pointRail));
  let batimentsRognes = 0;
  let batimentsEcartes = 0;
  let batimentsCaches = 0;
  /** Abscisses (à 10 m près) des bâtiments rognés : diagnostic. @type {Set<number>} */
  const zonesRognees = new Set();
  const eMaxBati = Math.max(...profils.map((p) => p.e)) + RETRAIT_BATI;
  /**
   * Contour d'un bâtiment hors de l'emprise du parcours (toutes les passes, hors tunnel) : null s'il
   * faut l'écarter ; `tunnel` : profil de tunnel sous le bâtiment (il reste entier, posé dessus).
   * @param {number[][]} an anneau trigonométrique
   * @returns {{ an: number[][], tunnel: typeof profils[0] | null } | null}
   */
  const rognerBati = (an) => {
    /** @type {{ v: typeof profils[0] | null }} */
    const sous = { v: null };
    // Ville en gradins : un bâtiment dont le sol est plus bas que le dessus du tunnel n'est pas posé dessus, il le percerait ; il est rogné comme au bord de la route.
    const pied = fab.gradins ? /** @type {number} */ (an.map((p) => solDessine(p[0] ?? 0, p[1] ?? 0)).sort((x, y) => x - y)[Math.floor(an.length / 2)]) : Infinity;
    const surTunnel = (/** @type {typeof profils[0] | undefined} */ pf) => pf?.ground === 'tunnel' && !(pied < pf.y + TUNNEL.dessus - 1);
    /** Emprise la plus enfoncée en (x, z) : [profondeur, qx, qz, e] ou null. @param {number} x @param {number} z */
    const dedans = (x, z) => {
      /** @type {{ v: number[] | null }} */
      const pire = { v: null };
      idxRail.autour(x, z, eMaxBati, (i, d, qx, qz) => {
        const pf = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(i / K))]);
        const lim = pf.e + RETRAIT_BATI;
        if (d >= lim) return;
        if (surTunnel(pf)) {
          if (!fab.gradins || pf.y > (sous.v?.y ?? -Infinity)) sous.v = pf;
          return;
        }
        if (!pire.v || lim - d > (pire.v[0] ?? 0)) pire.v = [lim - d, qx, qz, lim];
      });
      return pire.v;
    };
    // La route traverse-t-elle le bâtiment (un point du rail hors tunnel dans son contour) ?
    const ba = boite([an]);
    const prc = idxRail.proche((ba[0] + ba[2]) / 2, (ba[1] + ba[3]) / 2, Math.hypot(ba[2] - ba[0], ba[3] - ba[1]) / 2 + 2);
    if (prc.i >= 0) {
      for (let i = Math.max(0, prc.i - 60); i < Math.min(N, prc.i + 60); i += 1) {
        const r = /** @type {number[]} */ (rail[i]);
        if (!dansPolygone(r[0] ?? 0, r[2] ?? 0, [an])) continue;
        if ((sec[i]?.ground ?? 'sol') !== 'tunnel' || (fab.gradins && !surTunnel(profils[Math.min(NS - 1, Math.round(i / K))]))) return null;
        sous.v = profils[Math.min(NS - 1, Math.round(i / K))] ?? null;
      }
    }
    if (!an.some((p) => dedans(p[0] ?? 0, p[1] ?? 0))) {
      // Sommets dehors : reste à voir si un côté entame l'emprise.
      let entame = false;
      for (let i = 0; i < an.length && !entame; i += 1) {
        const p = /** @type {number[]} */ (an[i]);
        const q = /** @type {number[]} */ (an[(i + 1) % an.length]);
        const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0));
        for (let k = 1; k < Math.ceil(L); k += 1) if (dedans(mix(p[0] ?? 0, q[0] ?? 0, k / Math.ceil(L)), mix(p[1] ?? 0, q[1] ?? 0, k / Math.ceil(L)))) entame = true;
      }
      if (!entame) return { an, tunnel: sous.v };
    }
    // Contour redécoupé au mètre, chaque point dans l'emprise repoussé radialement jusqu'à son bord.
    /** @type {number[][]} */
    const dense = [];
    for (let i = 0; i < an.length; i += 1) {
      const p = /** @type {number[]} */ (an[i]);
      const q = /** @type {number[]} */ (an[(i + 1) % an.length]);
      const n = Math.max(1, Math.ceil(Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0))));
      for (let k = 0; k < n; k += 1) dense.push([mix(p[0] ?? 0, q[0] ?? 0, k / n), mix(p[1] ?? 0, q[1] ?? 0, k / n)]);
    }
    const cx = an.reduce((s, p) => s + (p[0] ?? 0), 0) / an.length;
    const cz = an.reduce((s, p) => s + (p[1] ?? 0), 0) / an.length;
    for (const p of dense) {
      for (let iter = 0; iter < 4; iter += 1) {
        const w = dedans(p[0] ?? 0, p[1] ?? 0);
        if (!w) break;
        const [, qx = 0, qz = 0, lim = 0] = w;
        let dx = (p[0] ?? 0) - qx;
        let dz = (p[1] ?? 0) - qz;
        let L = Math.hypot(dx, dz);
        if (L < 1e-3) {
          dx = cx - qx;
          dz = cz - qz;
          L = Math.hypot(dx, dz) || 1;
        }
        p[0] = qx + (dx / L) * (lim + 0.01);
        p[1] = qz + (dz / L) * (lim + 0.01);
      }
      if (dedans(p[0] ?? 0, p[1] ?? 0)) return null; // coincé entre deux passes
    }
    let out = simplifier([...dense, /** @type {number[]} */ (dense[0])], 0.15).slice(0, -1);
    // Points confondus (deux côtés repoussés sur le même bord) : retirés.
    out = out.filter((p, i) => {
      const q = /** @type {number[]} */ (out[(i + 1) % out.length]);
      return Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)) > 0.05;
    });
    if (out.length < 3 || aire(out) < 8) return null;
    return { an: out, tunnel: sous.v };
  };
  /** Attributs d'OSM par bâtiment : étages, forme de toit. @type {Map<number, { e: number, toit: number }>} */
  const attrOsm = new Map();
  if (osm) for (let k = 0; k < osm.batiments.length; k += 4) attrOsm.set(osm.batiments[k], { e: osm.batiments[k + 1], toit: osm.batiments[k + 2] });
  let etagesOsm = 0;
  let toitsEnPente = 0;
  /** Immeubles de pierre (carte.json, « bati »: « pierre ») : bâtis ensemble, les mitoyens se voient. @type {import('./immeubles.mjs').Immeuble[]} */
  const immeubles = [];
  /** @type {Grille<number>} */
  const gCommerces = new Grille(15);
  if (osm) for (let k = 0; k < osm.commerces.length; k += 3) gCommerces.ajouter(osm.commerces[k] ?? 0, osm.commerces[k + 1] ?? 0, 0);
  /** Bâtiments par genre de façade (ordinaire, annexe, hangar, muret, édifice). @type {number[]} */
  const genres = [0, 0, 0, 0, 0, 0, 0];
  // Devantures : leur emprise au sol d'abord, pour ôter les bâtiments de la donnée qu'elles remplacent.
  const devantures = rangerDevantures(carte.devantures ?? []).map((v) => {
    const s = Math.min(NS - 1, Math.round(v.s / step / K));
    const pf = /** @type {typeof profils[0]} */ (profils[s]);
    const [nx, nz] = [(pf.n[0] ?? 0) * v.cote, (pf.n[1] ?? 0) * v.cote];
    const [tx, tz] = [-nz, nx];
    const [x, z] = [(pf.p[0] ?? 0) + nx * (pf.e + v.recul), (pf.p[2] ?? 0) + nz * (pf.e + v.recul)];
    /** @param {number} u @param {number} w */
    const P = (u, w) => [x + tx * u + nx * w, z + tz * u + nz * w];
    const coins = [P(-v.largeur / 2, 0), P(v.largeur / 2, 0), P(v.largeur / 2, v.profondeur), P(-v.largeur / 2, v.profondeur)];
    return { ...v, pf, c: chunkDeStation[s] ?? 0, x, z, tx, tz, nx: -nx, nz: -nz, coins };
  });
  // Vue ouverte à la main (carte.json, « degagements ») : ni bâtiment, ni arbre dans ces rectangles.
  const degage = (/** @type {number} */ x, /** @type {number} */ z) => (carte.degagements ?? []).some((/** @type {number[]} */ [x0 = 0, z0 = 0, x1 = 0, z1 = 0]) => x > x0 && x < x1 && z > z0 && z < z1);
  for (const [ib, bt] of /** @type {Array<[number, any]>} */ ([...d.batiments.entries()])) {
    if (degage(bt.a[0], bt.a[1])) continue;
    const ao = attrOsm.get(ib);
    /** @type {number[][]} */
    let an = [];
    for (let i = 0; i < bt.a.length; i += 2) an.push([bt.a[i], bt.a[i + 1]]);
    if (aire(an) < 0) an = an.reverse();
    const cx = an.reduce((s, p) => s + (p[0] ?? 0), 0) / an.length;
    const cz = an.reduce((s, p) => s + (p[1] ?? 0), 0) / an.length;
    const c = chunkEn(cx, cz, dl + 20);
    if (c < 0) continue;
    // Un repère prend la place du bâtiment d'origine.
    if (permanent && partCouverte(an, permanent.emprises) > 0.3) continue;
    if (circuit && partCouverte(an, circuit.emprises) > 0.15) continue;
    // Cabanes de bord de piste (8 m²) : tribunes.mjs pose ses propres postes, hors du dégagement.
    if (circuit && Math.abs(aire(an)) < 12) continue;
    if (devantures.some((v) => Math.hypot(v.x - v.nx * v.profondeur / 2 - cx, v.z - v.nz * v.profondeur / 2 - cz) < v.profondeur / 2 + Math.sqrt(Math.abs(aire(an))) / 2 + 2)) continue;
    // Aucun bâtiment sur la chaussée ou ses accotements (données décalées, passages couverts) : le
    // contour, redécoupé au mètre, est repoussé hors de l'emprise de toutes les passes du parcours
    // (trottoir + RETRAIT_BATI), puis simplifié ; le bâtiment reste, rogné, en retrait du trottoir.
    // Au-dessus d'un tunnel, le bâtiment reste entier, posé sur le recouvrement. Écarté seulement si
    // la route le traverse ou s'il ne reste presque rien.
    const rogne = rognerBati(an);
    if (rogne === null) {
      batimentsEcartes += 1;
      continue;
    }
    if (rogne.an !== an) {
      batimentsRognes += 1;
      const pr = idxRail.proche(cx, cz, dl + 20);
      if (pr.i >= 0) zonesRognees.add(Math.round((pr.i * step) / 10) * 10);
    }
    an = rogne.an;
    if (sousTablier(tabliers, an)) continue;
    // Cuves, abris et transformateurs, sans pignon ni fenêtre : des bornes blanches dans le pré.
    if (carte.bati === 'balneaire' && Math.abs(aire(an)) < 45 && !enMaison(an)) continue;
    const conflit = rogne.tunnel;
    // Sol du bâtiment : médiane des altitudes aux sommets (une pente forte ou un sommet hors du
    // couloir ne le hisse pas) ; les murs descendent jusqu'au point le plus bas, 8 m au plus.
    const hs = an.map((p) => solDessine(p[0] ?? 0, p[1] ?? 0)).sort((x, y) => x - y);
    if (!Number.isFinite(hs[0])) continue;
    const haut0 = hs[Math.floor(hs.length / 2)] ?? 0;
    const bas = Math.max(piste ? -Infinity : haut0 - 8, (hs[0] ?? 0) - 0.4, conflit ? conflit.y + TUNNEL.dessus : -Infinity);
    // Hauteur : celle de la donnée, sinon ses étages, sinon les étages d'OSM (building:levels).
    const etOsm = !bt.h && !bt.e && ao && ao.e > 0 ? ao.e : 0;
    if (etOsm) etagesOsm += 1;
    const h = Math.max(2.5, Math.min(fab.hauteurMax ?? 40, bt.h ?? (bt.e ? bt.e * 3 : etOsm ? etOsm * 3.2 : carte.bati === 'bois' || carte.bati === 'balneaire' ? 3.6 : fab.etagesDefaut ? etagesParDefaut(fab.etagesDefaut, Math.abs(aire(an)), hasard(Math.round(cx * 5), Math.round(cz * 5))) * 3.3 + 1 : 6)));
    const sommet = haut0 + h;
    // Genre du bâtiment (usage et nature de la donnée, sinon sa taille), porté par le pied des murs.
    const genre = carte.bati === 'bois' || carte.bati === 'balneaire' ? (Math.abs(aire(an)) > 45 ? GENRES.bois : GENRES.planche) : neons ? GENRES.ordinaire : genreBatiment(bt, h, Math.abs(aire(an)));
    genres[genre] = (genres[genre] ?? 0) + 1;
    // Vieille ville (carte.json, « facades ») : une église garde sa coupole, une emprise des « ruines » ses pans de brique.
    if (permanent && carte.facades === 'ocre') {
      const b = { y: haut0, bas: Math.min(bas, haut0 - 1), graine: hasard(Math.round(cx * 3), Math.round(cz * 3)) };
      const antique = (carte.ruines ?? []).some((/** @type {number[]} */ [x0 = 0, z0 = 0, x1 = 0, z1 = 0]) => cx > x0 && cx < x1 && cz > z0 && cz < z1);
      if (antique || (bt.u === 'Religieux' && Math.abs(aire(an)) > 200)) {
        const m = permanent.maille(cx, cz);
        m.lumiere = 3;
        if (bt.u === 'Religieux' && Math.abs(aire(an)) > 200) eglise(m, an, b);
        else if (bt.h > 14) salle(m, an, b, Math.min(h, 24));
        else ruine(m, an, b);
        m.lumiere = 0;
        nbBatiments += 1;
        continue;
      }
    }
    if (permanent && carte.bati === 'pierre') {
      immeubles.push({
        an,
        h,
        y: haut0,
        bas: Math.max(Math.min(bas, haut0 - 1), fab.gradins && conflit ? conflit.y + TUNNEL.voute + 0.15 : -Infinity),
        graine: hasard(Math.round(cx * 3), Math.round(cz * 3)),
        devant: idxRail.proche(cx, cz, 80).i >= 0,
        boutique: an.some((p) => gCommerces.proches(p[0] ?? 0, p[1] ?? 0, fab.vitrines ?? 14).length > 0),
        annexe: genre === GENRES.annexe || Math.abs(aire(an)) < 30,
      });
      nbBatiments += 1;
      continue;
    }
    const pied = piedCode(bas, genre);
    if (carte.bati === 'balneaire' && enMaison(an)) {
      const r = rectangleDe(an);
      const route = idxRail.proche(r.x, r.z, dl + 20);
      const q = rail[route.i] ?? [r.x, 0, r.z];
      const devant = -((q[0] ?? 0) - r.x) * r.uz + ((q[2] ?? 0) - r.z) * r.ux >= 0 ? 1 : -1;
      const pf = profils[Math.min(NS - 1, Math.round(Math.max(0, route.i) / K))];
      const plancher = Math.min((hs[hs.length - 1] ?? haut0) + 0.35, haut0 + 2.2);
      const veranda = r.l > 3 && r.l < 16 && [-r.l, 0, r.l].every((u) => {
        const v = (r.p + 3) * devant;
        const [x, z] = [r.x + r.ux * u - r.uz * v, r.z + r.uz * u + r.ux * v];
        return idxRail.proche(x, z, dl).d > (pf?.e ?? 0) + 0.6 && !d.batiments.some((/** @type {any} */ b) => b !== bt && Math.hypot(b.a[0] - x, b.a[1] - z) < 5);
      });
      // La maison déborde de l'emprise de la donnée (rectangle, véranda) : son pied descend au sol de ses propres coins.
      const coins = [-1, 0, 1].flatMap((a) => [-r.p * devant, (r.p + (veranda ? 2.4 : 0)) * devant].map((v) => solDessine(r.x + r.ux * r.l * a - r.uz * v, r.z + r.uz * r.l * a + r.ux * v)));
      if (!coins.every(Number.isFinite)) continue; // à cheval sur le bord du terrain détaillé, qui plonge
      const etages = 4 * r.l * r.p > 150 && hasard(Math.round(cx * 5), Math.round(cz * 5)) < 0.4 ? 2 : 1;
      maison({ mur: asm(c, 'mur'), toit: asm(c, 'toit') }, r, { plancher, bas: Math.min(bas, plancher - 0.7, ...coins.map((y) => y - 0.3)), etages, devant, veranda, lot: hasard(Math.round(cx * 7), Math.round(cz * 7)) });
      toitsEnPente += 1;
      nbBatiments += 1;
      continue;
    }
    if (carte.bati === 'deco') {
      batisDeco.push({ an, h: bt.h ?? (bt.e ? bt.e * 3.2 + 1 : etOsm ? etOsm * 3.2 + 1 : null), y: haut0, bas: Math.min(bas, haut0 - 0.6), c });
      nbBatiments += 1;
      continue;
    }
    if (pays) {
      const mailles = { mur: asm(c, 'mur'), toit: asm(c, 'toit') };
      mailles.mur.compact = mailles.toit.compact = true;
      const r = rectangleDe(an);
      const S = Math.abs(aire(an));
      const lot = hasard(Math.round(cx * 7), Math.round(cz * 7));
      /** Yeux de la poursuite, tous les 10 m de route à moins de 260 m : un pan qu'aucun ne voit n'est pas écrit. @type {number[][]} */
      const yeux = [];
      idxRail.autour(cx, cz, 260, (i) => { if (i % 5 === 0) yeux.push(rail[i] ?? [0, 0, 0]); });
      /** @type {import('./montagne.mjs').Vu} */
      const vu = (x, y, z, nx, ny, nz) => yeux.some((q) => ((q[0] ?? 0) - x) * nx + ((q[1] ?? 0) + 3.5 - y) * ny + ((q[2] ?? 0) - z) * nz > 0.3);
      const route = idxRail.proche(cx, cz, dl + 20);
      const q = rail[Math.max(0, route.i)] ?? [0, 0, 0];
      // Le mur de la porte : le plus long de ceux qui regardent la route.
      const devant = an.map((p, i) => {
        const w = an[(i + 1) % an.length] ?? p;
        const [ex, ez] = [(w[0] ?? 0) - (p[0] ?? 0), (w[1] ?? 0) - (p[1] ?? 0)];
        return (((q[0] ?? 0) - cx) * ez - ((q[2] ?? 0) - cz) * ex) / (route.d || 1);
      });
      const porte = devant.indexOf(Math.max(...devant));
      const eglisePays = genre === GENRES.edifice;
      const commerce = genre === GENRES.ordinaire && route.d < 28 && gCommerces.proches(cx, cz, 9 + Math.sqrt(S) / 2).length > 0;
      const plancher = Math.min((hs[hs.length - 1] ?? haut0) + 0.12, haut0 + 1.3);
      const egout = Math.max(plancher + (genre === GENRES.annexe ? 2.2 : 2.7), Math.min(haut0 + h, haut0 + 11));
      // Une grange est basse, et jamais au ras d'une rue : ses grands murs y seraient aveugles.
      const grange = !eglisePays && genre !== GENRES.hangar && egout - plancher < 6 && !(route.d < 16 && profils[Math.min(NS - 1, Math.round(Math.max(0, route.i) / K))]?.urban) && (genre === GENRES.annexe || (bt.u !== 'Résidentiel' && S < 320 && hasard(Math.round(cx * 3), Math.round(cz * 3)) < 0.4));
      // Maison adossée à la pente : côté bas, le rez-de-chaussée descend au sol au lieu d'un haut socle aveugle.
      const niveau = (/** @type {number[]} */ a, /** @type {number[]} */ b) => {
        const y = (solDessine(a[0] ?? 0, a[1] ?? 0) + solDessine(b[0] ?? 0, b[1] ?? 0)) / 2 + 0.12;
        return plancher - y > 1 ? y : plancher;
      };
      // Une porte ou une vitrine ne s'ouvre pas en l'air : sur un mur dont le pied est trop bas, des fenêtres seulement.
      const [pa = [0, 0], pb = [0, 0]] = [an[porte], an[(porte + 1) % an.length]];
      const seuil = niveau([(pa[0] ?? 0), (pa[1] ?? 0)], [(pb[0] ?? 0), (pb[1] ?? 0)]) - sol(((pa[0] ?? 0) + (pb[0] ?? 0)) / 2, ((pa[1] ?? 0) + (pb[1] ?? 0)) / 2) < 0.9;
      const raide = genre === GENRES.hangar ? 0.28 : genre === GENRES.edifice ? 1.15 : 0.82 + 0.3 * lot;
      maisonDePays(mailles, an, r, {
        plancher, niveau, bas: Math.min(bas, plancher - 0.3), egout, genre, lot, vu,
        pente: Math.min(raide, (eglisePays ? 7 : 5.2) / r.p),
        couverture: genre === GENRES.hangar || (grange && lot > 0.35) || lot > 0.84 ? COUVERTURES.tole : eglisePays || lot < 0.46 ? COUVERTURES.ardoise : COUVERTURES.tuile,
        pan: (i, L) => (L < 1.6 ? PANS.nu : i === porte && seuil ? (grange && L > 3.4 ? PANS.grange : commerce && L > 4 ? PANS.commerce : PANS.maison) : grange && L < 6 ? PANS.nu : PANS.cote),
        pres: route.d < 75,
        cheminee: genre === GENRES.ordinaire && !grange && S > 45 && S < 420,
        redents: genre === GENRES.ordinaire && route.d < 60 && r.p > 2.6 && r.p < 6.5 && hasard(Math.round(cx), Math.round(cz)) < 0.14,
      });
      if (eglisePays && S > 70) clocher(mailles, r, { bas: Math.min(bas, plancher - 0.3), plancher, egout, lot, bout: ((q[0] ?? 0) - cx) * r.ux + ((q[2] ?? 0) - cz) * r.uz > 0 ? 1 : -1 });
      toitsEnPente += 1;
      nbBatiments += 1;
      continue;
    }
    if (neons) {
      batisNeon.push({ an, h, y: haut0, c, pied });
      nbBatiments += 1;
      continue;
    }
    const mu = asm(c, 'mur');
    const fe = asm(c, 'fenetre');
    const vitre = !/annexe|agricole|industriel|silo|serre/i.test(`${bt.u} ${bt.n}`) && h >= 3.5;
    const etages = Math.max(1, Math.floor((h - 0.6) / 3));
    for (let i = 0; i < an.length; i += 1) {
      const p = /** @type {number[]} */ (an[i]);
      const q = /** @type {number[]} */ (an[(i + 1) % an.length]);
      const v = [mu.sommet(p[0] ?? 0, pied, p[1] ?? 0), mu.sommet(q[0] ?? 0, pied, q[1] ?? 0), mu.sommet(q[0] ?? 0, sommet, q[1] ?? 0), mu.sommet(p[0] ?? 0, sommet, p[1] ?? 0)];
      // Anneau dans le sens trigonométrique du plan (X, Z) : extérieur à gauche de p → q vu d'en haut.
      mu.quad(/** @type {number} */ (v[0]), /** @type {number} */ (v[3]), /** @type {number} */ (v[2]), /** @type {number} */ (v[1]));
      const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0));
      if (!vitre || L < 3) continue;
      const ux = ((q[0] ?? 0) - (p[0] ?? 0)) / L;
      const uz = ((q[1] ?? 0) - (p[1] ?? 0)) / L;
      // Normale extérieure : (uz, −ux) pour un anneau trigonométrique dans le plan X, Z.
      const ox = uz * 0.04;
      const oz = -ux * 0.04;
      for (let f = 0; f < etages; f += 1) {
        const y0 = haut0 + f * 3 + 0.9;
        const y1 = y0 + 1.3;
        if (y1 > sommet - 0.3) break;
        const a0 = 0.7;
        const a1 = L - 0.7;
        const w = [
          fe.sommet((p[0] ?? 0) + ux * a0 + ox, y0, (p[1] ?? 0) + uz * a0 + oz),
          fe.sommet((p[0] ?? 0) + ux * a1 + ox, y0, (p[1] ?? 0) + uz * a1 + oz),
          fe.sommet((p[0] ?? 0) + ux * a1 + ox, y1, (p[1] ?? 0) + uz * a1 + oz),
          fe.sommet((p[0] ?? 0) + ux * a0 + ox, y1, (p[1] ?? 0) + uz * a0 + oz),
        ];
        fe.quad(/** @type {number} */ (w[0]), /** @type {number} */ (w[3]), /** @type {number} */ (w[2]), /** @type {number} */ (w[1]));
      }
    }
    const to = asm(c, 'toit');
    const contour = an.map((p) => new Vector2(p[0], p[1]));
    const base = an.map((p) => to.sommet(p[0] ?? 0, sommet, p[1] ?? 0));
    // Toit en pente d'OSM (deux pans, quatre pans, pyramide, mansarde) sur un petit bâtiment convexe :
    // une pyramide basse sur le contour (le faîtage n'est pas reconstruit).
    if (ao && [1, 2, 3, 7, 8].includes(ao.toit) && an.length <= 8 && aire(an) < 600 && convexe(an)) {
      const ax = an.reduce((s2, p) => s2 + (p[0] ?? 0), 0) / an.length;
      const az = an.reduce((s2, p) => s2 + (p[1] ?? 0), 0) / an.length;
      const apex = to.sommet(ax, sommet + Math.min(3.5, 0.3 * Math.sqrt(aire(an))), az);
      for (let i = 0; i < an.length; i += 1) {
        const A = /** @type {number[]} */ (an[i]);
        const B = /** @type {number[]} */ (an[(i + 1) % an.length]);
        const cross = ((B[0] ?? 0) - (A[0] ?? 0)) * (az - (A[1] ?? 0)) - ((B[1] ?? 0) - (A[1] ?? 0)) * (ax - (A[0] ?? 0));
        if (cross < 0) to.tri(/** @type {number} */ (base[i]), /** @type {number} */ (base[(i + 1) % an.length]), apex);
        else to.tri(/** @type {number} */ (base[i]), apex, /** @type {number} */ (base[(i + 1) % an.length]));
      }
      toitsEnPente += 1;
      nbBatiments += 1;
      continue;
    }
    for (const [i0, i1, i2] of ShapeUtils.triangulateShape(contour, [])) {
      const A = /** @type {Vector2} */ (contour[i0 ?? 0]);
      const B = /** @type {Vector2} */ (contour[i1 ?? 0]);
      const Cc = /** @type {Vector2} */ (contour[i2 ?? 0]);
      const cross = (B.x - A.x) * (Cc.y - A.y) - (B.y - A.y) * (Cc.x - A.x);
      if (cross < 0) to.tri(/** @type {number} */ (base[i0 ?? 0]), /** @type {number} */ (base[i1 ?? 0]), /** @type {number} */ (base[i2 ?? 0]));
      else to.tri(/** @type {number} */ (base[i0 ?? 0]), /** @type {number} */ (base[i2 ?? 0]), /** @type {number} */ (base[i1 ?? 0]));
    }
    nbBatiments += 1;
  }

  const deco = batirDeco(batisDeco, {
    proche: (x, z, r) => {
      const pr = idxRail.proche(x, z, r);
      const [a, b] = [rail[pr.i], rail[Math.min(N - 1, pr.i + 1)]];
      return a && b ? { d: pr.d, e: profils[Math.min(NS - 1, Math.round(pr.i / K))]?.e ?? 0, x: mix(a[0] ?? 0, b[0] ?? 0, pr.t), z: mix(a[2] ?? 0, b[2] ?? 0, pr.t) } : null;
    },
    maille: volumesEn,
    lueur: (c, x, y, z, teinte) => lueursParTroncon[c]?.push(x, y, z, ...teinte),
    yeux: rail.filter((_, i) => i % Math.round(12 / step) === 0).map(([x = 0, y = 0, z = 0]) => [x, z, y + 4]),
  });
  batimentsCaches += deco.caches;

  // Immeubles d'une ville de néons : les seuls murs que la route voit, puis tout ce qui s'y accroche.
  /** @type {ReturnType<typeof poserNeons> | null} */
  let bilanNeons = null;
  if (neons) {
    /** @type {Grille<number>} */
    const rues = new Grille(12);
    const bordParc = distanceParcs(osm?.parcs ?? []);
    const proche = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ r) => {
      const pr = idxRail.proche(x, z, r);
      if (pr.i < 0) return null;
      const p = pointRail((pr.i + pr.t) * step);
      return profils[Math.min(NS - 1, Math.round(p.i / K))]?.ground === 'sol' ? { ...p, d: pr.d } : null;
    };
    for (const v of d.voisines)
      for (const q of jalonner(v.points.filter((/** @type {number} */ _, /** @type {number} */ i) => i % 3 !== 1), 3)) {
        // L'autre chaussée de l'avenue et la contre-allée, parallèles : la rue du jeu s'arrête à son trottoir.
        const p = proche(q.x, q.z, 26);
        if (!p || Math.abs(p.tx * q.dx + p.tz * q.dz) < 0.94) rues.ajouter(q.x, q.z, Math.max(3, Math.min(9, v.largeur)) / 2);
      }
    for (const { an, h, c } of comblerRue({ conf: neons, longueur: length, rail: pointRail, proche, batis: batisNeon, rues, parc: (x, z) => bordParc(x, z) < 1, tabliers, places: carte.marquage?.carrefours })) {
      const hs = an.map(([x = 0, z = 0]) => sol(x, z));
      batisNeon.push({ an, h, y: Math.max(...hs), c, pied: piedCode(Math.min(...hs) - 0.4, GENRES.ordinaire) });
      nbBatiments += 1;
    }
    const yeux = rail.filter((_, i) => i % Math.round(24 / step) === 0).map(([x = 0, y = 0, z = 0]) => [x, z, y + 6]);
    cotesVus(batisNeon.map((b) => ({ an: b.an, egout: b.y + b.h })), yeux).forEach((vus, k) => {
      const b = /** @type {typeof batisNeon[0]} */ (batisNeon[k]);
      b.vus = vus;
      if (!vus.some(Boolean)) {
        batimentsCaches += 1;
        return;
      }
      const [mu, to] = [asm(b.c, 'mur'), asm(b.c, 'toit')];
      const haut = b.y + b.h;
      b.an.forEach((p, i) => {
        if (!vus[i]) return;
        const q = /** @type {number[]} */ (b.an[(i + 1) % b.an.length]);
        mu.quad(mu.sommet(p[0] ?? 0, b.pied, p[1] ?? 0), mu.sommet(p[0] ?? 0, haut, p[1] ?? 0), mu.sommet(q[0] ?? 0, haut, q[1] ?? 0), mu.sommet(q[0] ?? 0, b.pied, q[1] ?? 0));
      });
      const base = b.an.map((p) => to.sommet(p[0] ?? 0, haut, p[1] ?? 0));
      for (const t of ShapeUtils.triangulateShape(b.an.map((p) => new Vector2(p[0], p[1])), [])) {
        const [i0 = 0, i1 = 0, i2 = 0] = t;
        const [A = [], B = [], C = []] = [b.an[i0], b.an[i1], b.an[i2]];
        const cross = ((B[0] ?? 0) - (A[0] ?? 0)) * ((C[1] ?? 0) - (A[1] ?? 0)) - ((B[1] ?? 0) - (A[1] ?? 0)) * ((C[0] ?? 0) - (A[0] ?? 0));
        to.tri(base[i0] ?? 0, base[cross < 0 ? i1 : i2] ?? 0, base[cross < 0 ? i2 : i1] ?? 0);
      }
    });
    bilanNeons = poserNeons({
      conf: neons,
      cases: rangerMots(lireJeu(neons.jeu)),
      batis: batisNeon,
      commerces: gCommerces,
      maille: (c) => asm(c, 'neon'),
      sol,
      rail: pointRail,
      proche,
      poser: (nature, c, x, y, z, cap) => instances[c]?.[nature].push(x, y, z, 1, cap),
      lueur: (c, x, y, z, teinte) => lueursParTroncon[c]?.push(x, y, z, ...teinte),
      longueur: length,
    });
    for (const place of carte.marquage?.carrefours ?? []) {
      const o = pointRail(place.s);
      const murs = batisNeon.filter((b) => b.an.some(([x = 0, z = 0]) => Math.hypot(x - o.x, z - o.z) < 120)).map((b) => b.an);
      const libre = (/** @type {number} */ x, /** @type {number} */ z) => {
        const q = proche(x, z, 14);
        return !(q && q.d < q.e + 1) && !rues.proches(x, z, 6).some((r) => r.d < r.v + 0.9) && !murs.some((an) => dansPolygone(x, z, [an]));
      };
      const groupes = poserFoule(place, { rail: pointRail, libre });
      for (const { x, z, cap, c } of groupes) instances[c]?.foule.push(x, sol(x, z), z, 1, cap);
      bilanNeons.foule += groupes.length * PAR_GROUPE;
    }
  }

  // Rues de devantures de bois, bâties là où la donnée ne connaît que des fonds de cour.
  for (const v of devantures) {
    if (!v.pf) continue;
    const { pf, c } = v;
    const coins = v.coins.map(([x = 0, z = 0]) => sol(x, z));
    devanture(asm(c, 'mur'), { ...v, y: pf.ye, bas: Math.min(pf.ye - 0.4, ...coins.map((y) => y - 0.3)) });
    nbBatiments += 1;
  }

  if (permanent) {
    // Au-delà du couloir : les toits de l'horizon, écrits seulement s'ils dépassent ce qui les précède.
    for (const { h, z, a } of d.horizon ?? []) {
      /** @type {number[][]} */
      const an = [];
      for (let i = 0; i < a.length; i += 2) an.push([a[i] ?? 0, a[i + 1] ?? 0]);
      const [cx = 0, cz = 0] = an[0] ?? [];
      if ((quais?.en(cx, cz)?.f ?? 1) < 0 || partCouverte(an, permanent.emprises) > 0.3) continue;
      immeubles.push({ an: aire(an) < 0 ? an.reverse() : an, h: Math.min(fab.hauteurMax ?? 40, h), y: z, bas: z - 3, graine: hasard(cx, cz), devant: false, boutique: false, annexe: false });
    }
    // Fond de ville inventé (carte.json, « ilots ») : derrière ce que la donnée connaît.
    if (carte.ilots) {
      const parc = distanceParcs(osm?.parcs ?? []);
      const reperes = permanent.emprises.map((e) => ({ e, b: boite([e]) }));
      const fond = comblerIlots({
        conf: carte.ilots,
        rail,
        distance: (x, z) => idxRail.proche(x, z, carte.ilots.a + 50).d,
        batis: d.batiments.map((/** @type {{ a: number[] }} */ b) => Array.from({ length: b.a.length / 2 }, (_, i) => [b.a[2 * i] ?? 0, b.a[2 * i + 1] ?? 0])),
        occupe: (x, z) => (quais?.en(x, z)?.f ?? 99) < 9 || parc(x, z) < 2 || surPont(ponts, x, z, 9) || reperes.some(({ e, b }) => x > b[0] - 8 && x < b[2] + 8 && z > b[1] - 8 && z < b[3] + 8 && dansPolygone(x, z, [e])),
        rives: quais?.chaines,
      });
      for (const { an, h } of fond) {
        const y = an.reduce((s, [x = 0, z = 0]) => s + sol(x, z), 0) / an.length;
        immeubles.push({ an: aire(an) < 0 ? [...an].reverse() : an, h, y, bas: y - 4, graine: hasard(Math.round((an[0]?.[0] ?? 0) * 3), Math.round((an[0]?.[1] ?? 0) * 3)), devant: false, boutique: false, annexe: false });
      }
    }
    // Yeux tous les 12 m, 6 m au-dessus de la route : plus haut que toutes les caméras, avec sa marge.
    const yeux = rail.filter((_, i) => i % Math.round(12 / step) === 0).map(([x = 0, y = 0, z = 0]) => [x, z, y + 6]);
    if (carte.quais?.rive) {
      for (const im of immeubles) im.rive = im.an.some(([x = 0, z = 0]) => (quais?.en(x, z)?.f ?? 99) < 45);
      refleterFacades(immeubles.filter((im) => im.rive), (x, z) => (quais?.en(x, z)?.f ?? 1) < 0, permanent.reflet);
    }
    batimentsCaches = batirImmeubles(immeubles, permanent.maille, yeux, carte.facades, fab).caches;
  }

  // --- 11. Instances : arbres (densité plafonnée), lampadaires en agglomération, balises en virage serré.
  const R = rayons(rail, Math.round(10 / step));
  const PLAFOND_ARBRES = fab.arbresMax ?? 900;
  // Semis déplacé et éclairci (bosquets, clairières), puis plafond tiré au sort par tronçon
  // (tools/maps/arbres.mjs) : ni grille visible, ni lisière droite.
  // Pavillons de crête (carte.json, « rempart.pavillons ») : abscisse, écart à l'axe (négatif : à gauche).
  const pavillons = (rempart?.pavillons ?? []).map((/** @type {{ s: number, ecart: number }} */ q) => {
    const pr = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(q.s / corde))]);
    const [x, z] = [(pr.p[0] ?? 0) + (pr.n[0] ?? 0) * q.ecart, (pr.p[2] ?? 0) + (pr.n[1] ?? 0) * q.ecart];
    const h = [[0, 0], [6, 6], [-6, 6], [6, -6], [-6, -6]].map(([a = 0, b = 0]) => sol(x + a, z + b));
    pavillonDeCrete(volumesEn(chunkDeStation[pr.s] ?? 0), x, z, Math.min(...h), Math.max(...h), Math.atan2(pr.n[1] ?? 0, pr.n[0] ?? 0));
    return [x, z];
  });
  /** @type {Array<ReturnType<typeof semer>>} */
  const arbresParTroncon = bornes.map(() => []);
  const horsMurs = horsDesMurs([...batisNeon, ...batisDeco]);
  for (const a of semer(d.arbres, fab.foret)) {
    const pr = idxRail.proche(a.x, a.z, dl);
    if (pr.i < 0) continue;
    const pf = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(pr.i / K))]);
    if (pr.d < pf.e + (rempart ? 7.5 : 5) || lacEn(a.x, a.z) || !horsMurs(a.x, a.z) || dansCircuit(a.x, a.z) || pavillons.some((/** @type {number[]} */ [x = 0, z = 0]) => Math.hypot(a.x - x, a.z - z) < 12)) continue; // houppier hors de l’accotement
    /** @type {ReturnType<typeof semer>} */ (arbresParTroncon[chunkDeStation[Math.min(NS - 1, Math.round(pr.i / K))] ?? 0]).push(a);
  }
  arbresParTroncon.forEach((liste, c) => {
    const lst = /** @type {{ arbre: number[] }} */ (instances[c]).arbre;
    for (const a of plafonner(liste, PLAFOND_ARBRES)) {
      const y = solDessine(a.x, a.z);
      if (!Number.isFinite(y) || y < secs) continue;
      const xi = Math.round(a.x * 10);
      const zi = Math.round(a.z * 10);
      const ech = (a.genre === 1 ? 1.2 : 1) * (0.7 + 0.6 * hasard(zi, xi));
      // Forêt mêlée (« fabrication.hetres », part de feuillus) : par bosquets de 60 m, plus un tirage par arbre.
      const bouleau = fab.bouleaux && hasard(Math.floor(a.x / 38), Math.floor(a.z / 38) + 7) * 0.75 + 0.25 * hasard(xi + 3, zi) < fab.bouleaux;
      const feuillu = fab.hetres && 0.7 * hasard(Math.floor(a.x / 60), Math.floor(a.z / 60)) + 0.3 * hasard(xi, zi) < fab.hetres;
      (bouleau ? /** @type {{ bouleau: number[] }} */ (instances[c]).bouleau : feuillu ? /** @type {{ hetre: number[] }} */ (instances[c]).hetre : lst).push(a.x, y, a.z, ech, hasard(Math.round(a.x * 7), Math.round(a.z * 3)) * Math.PI * 2);
    }
  });
  // Lampadaires d'OpenStreetMap à leur place (à moins de 40 m du rail), repoussés hors de la chaussée
  // et du trottoir s'ils y tombent, la crosse vers la route ; le semis régulier (en agglomération) ne
  // garde que les points du rail à plus de 30 m de tout lampadaire d'OSM.
  /** @type {Grille<number>} */
  const gLampes = new Grille(20);
  let lampesOsm = 0;
  if (osm)
    for (let k = 0; k < osm.lampadaires.length; k += 2) {
      let x = osm.lampadaires[k] ?? 0;
      let z = osm.lampadaires[k + 1] ?? 0;
      if (gLampes.proches(x, z, 5).length) continue;
      const pr = idxRail.proche(x, z, 40);
      if (pr.i < 0) continue;
      const pf = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(pr.i / K))]);
      if (pf.ground === 'tunnel') continue;
      // Pied du lampadaire sur l'axe : projection sur le segment le plus proche du rail.
      const qa = /** @type {number[]} */ (rail[pr.i]);
      const qb = /** @type {number[]} */ (rail[Math.min(N - 1, pr.i + 1)]);
      const qx = (qa[0] ?? 0) + ((qb[0] ?? 0) - (qa[0] ?? 0)) * pr.t;
      const qz = (qa[2] ?? 0) + ((qb[2] ?? 0) - (qa[2] ?? 0)) * pr.t;
      const t = /** @type {number[]} */ (T[pr.i]);
      let dx = x - qx;
      let dz = z - qz;
      let L = Math.hypot(dx, dz);
      if (L < 0.1) [dx, dz, L] = [-(t[1] ?? 0), t[0] ?? 0, 1];
      const dedans = L < pf.e - 0.4;
      if (dedans) {
        x = qx + (dx / L) * (pf.e - 0.4);
        z = qz + (dz / L) * (pf.e - 0.4);
      }
      gLampes.ajouter(x, z, 0);
      const c = chunkDeStation[Math.min(NS - 1, Math.round(pr.i / K))] ?? 0;
      /** @type {{ lampadaire: number[] }} */ (instances[c]).lampadaire.push(x, dedans || L < pf.e ? pf.ye : fab.gradins ? solDessine(x, z) : sol(x, z), z, 1, Math.atan2(-dx, -dz));
      lampesOsm += 1;
    }
  let lampesSemees = 0;
  const pasLampes = fab.pasLampadaires ?? 15;
  for (let i = 0; i < N - (boucle ? 1 : 0); i += Math.round(pasLampes / step)) {
    const pf = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(i / K))]);
    if (!pf.urban || (pf.ground !== 'sol' && !(pf.ground === 'pont' && fab.urbain === 'partout'))) continue;
    if (lampesOsm && gLampes.proches(rail[i]?.[0] ?? 0, rail[i]?.[2] ?? 0, 30).length) continue;
    lampesSemees += 1;
    const cote = Math.round(i / Math.round(pasLampes / step)) % 2 === 0 ? 1 : -1;
    const p = /** @type {number[]} */ (rail[i]);
    const t = /** @type {number[]} */ (T[i]);
    const u = cote * (pf.e - 0.4);
    const x = (p[0] ?? 0) + -(t[1] ?? 0) * u;
    const z = (p[2] ?? 0) + (t[0] ?? 0) * u;
    // Cap : la crosse regarde la chaussée.
    const cap = Math.atan2(-(t[1] ?? 0) * -cote, (t[0] ?? 0) * -cote);
    const c = chunkDeStation[Math.min(NS - 1, Math.round(i / K))] ?? 0;
    /** @type {{ lampadaire: number[] }} */ (instances[c]).lampadaire.push(x, pf.ye, z, 1, cap);
  }
  for (let i = 0; i < N; i += Math.round(8 / step)) {
    const r = R[i] ?? Infinity;
    const pf = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(i / K))]);
    if (r > 120 || pf.urban || pf.ground !== 'sol') continue;
    const a = /** @type {number[]} */ (T[Math.max(0, i - 3)]);
    const b = /** @type {number[]} */ (T[Math.min(N - 1, i + 3)]);
    // Virage à droite (cross > 0 dans X, Z) : extérieur à gauche.
    const cross = (a[0] ?? 0) * (b[1] ?? 0) - (a[1] ?? 0) * (b[0] ?? 0);
    const cote = cross > 0 ? -1 : 1;
    const p = /** @type {number[]} */ (rail[i]);
    const t = /** @type {number[]} */ (T[i]);
    const u = cote * (pf.e + 0.5);
    const x = (p[0] ?? 0) + -(t[1] ?? 0) * u;
    const z = (p[2] ?? 0) + (t[0] ?? 0) * u;
    const c = chunkDeStation[Math.min(NS - 1, Math.round(i / K))] ?? 0;
    /** @type {{ balise: number[] }} */ (instances[c]).balise.push(x, ocean || fab.gradins ? solDessine(x, z) : sol(x, z), z, 1, Math.atan2(-(t[0] ?? 0), -(t[1] ?? 0)));
  }

  // Arbres d'OpenStreetMap (isolés et alignements) à leur place ; parcs et jardins : un arbre tous les
  // 12 m environ (grille tirée au hasard) loin des arbres connus. Palmiers : ceux d'OSM (genre ou
  // espèce), et une part des autres (fabrication.palmiers, de 0 à 1) dans les villes du bord de mer.
  let arbresOsm = 0;
  let palmiers = 0;
  let arbresParcs = 0;
  /** Un palmier de plus, posé par le mobilier. @type {(x: number, z: number, taille: number) => boolean} */
  let planter = () => false;
  if (osm) {
    const part = fab.palmiers ?? 0;
    /** @type {Grille<number>} */
    const gArbres = new Grille(10);
    /** @param {number} x @param {number} z @param {number} genre @param {number} cle @param {number} [taille] */
    const poser = (x, z, genre, cle, taille) => {
      const pr = idxRail.proche(x, z, dl);
      if (pr.i < 0) return false;
      const pf = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(pr.i / K))]);
      if (pr.d < pf.e + 1.5 || lacEn(x, z) || gArbres.proches(x, z, 3).length || !horsMurs(x, z)) return false;
      const y = solDessine(x, z);
      if (!Number.isFinite(y) || y < secs) return false;
      gArbres.ajouter(x, z, 0);
      const palme = genre === 3 || (genre === 0 && hasard(cle, 17) < part);
      if (palme) palmiers += 1;
      const c = chunkDeStation[Math.min(NS - 1, Math.round(pr.i / K))] ?? 0;
      const ech = taille ?? (palme ? 0.85 : 0.75) + 0.5 * hasard(Math.round(z * 10), Math.round(x * 10));
      /** @type {Record<string, number[]>} */ (instances[c])[palme ? 'palmier' : 'arbre']?.push(x, y, z, ech, hasard(Math.round(x * 7), Math.round(z * 3)) * Math.PI * 2);
      return true;
    };
    planter = (x, z, taille) => poser(x, z, 3, 0, taille);
    for (let k = 0; k < osm.arbres.length; k += 3) if (poser(osm.arbres[k] ?? 0, osm.arbres[k + 1] ?? 0, osm.arbres[k + 2] ?? 0, k)) arbresOsm += 1;
    for (const f of osm.parcs) {
      /** @type {number[][]} */
      const ring = [];
      for (let k = 0; k < f.length; k += 2) ring.push([f[k] ?? 0, f[k + 1] ?? 0]);
      const bx = boite([ring]);
      const G = 12;
      for (let gz = Math.floor(bx[1] / G); gz <= Math.ceil(bx[3] / G); gz += 1)
        for (let gx = Math.floor(bx[0] / G); gx <= Math.ceil(bx[2] / G); gx += 1) {
          const x = (gx + hasard(gx + 313, gz)) * G;
          const z = (gz + hasard(gz + 571, gx)) * G;
          if (!dansPolygone(x, z, [ring]) || gArbres.proches(x, z, 8).length) continue;
          if (poser(x, z, 0, gx * 7919 + gz)) arbresParcs += 1;
        }
    }
  }
  // Trouées dans les arbres du quai (carte.json, « quais.trouees ») : tous les `pas` mètres, `largeur` mètres sans arbre
  // entre la route et l'eau, pour que le fleuve se voie en roulant.
  const tr = carte.quais?.trouees;
  if (quais && tr)
    for (const inst of instances) {
      /** @type {number[]} */
      const gardes = [];
      for (let k = 0; k < inst.arbre.length; k += 5) {
        const [x = 0, , z = 0] = inst.arbre.slice(k, k + 3);
        const pr = idxRail.proche(x, z, 45);
        if (pr.i >= 0 && (pr.i * step) % tr.pas < tr.largeur && (quais.en(x, z)?.f ?? Infinity) < 28) continue;
        gardes.push(...inst.arbre.slice(k, k + 5));
      }
      inst.arbre = gardes;
    }
  if (carte.degagements)
    for (const inst of instances) inst.arbre = inst.arbre.filter((_, k) => !degage(inst.arbre[k - (k % 5)] ?? 0, inst.arbre[k - (k % 5) + 2] ?? 0));
  // Au bord du couloir, le terrain plonge sous le relief lointain (« virages: nets ») : un arbre planté là flotterait.
  if (fab.arbresPortee)
    for (const inst of instances)
      for (const genre of /** @type {const} */ (['arbre', 'palmier'])) {
        const l = inst[genre];
        inst[genre] = l.filter((_, k) => idxRail.proche(l[k - (k % 5)] ?? 0, l[k - (k % 5) + 2] ?? 0, fab.arbresPortee).i >= 0);
      }
  // Feux tricolores d'OSM : un par carrefour et par passage, à droite, 8 m avant, tourné vers ceux qui arrivent.
  let nbFeux = 0;
  if (osm) {
    /** @type {number[]} */
    const faits = [];
    for (let k = 0; k < osm.feux.length; k += 2) {
      const pr = idxRail.proche(osm.feux[k] ?? 0, osm.feux[k + 1] ?? 0, 25);
      if (pr.i < 0 || faits.some((j) => ecartLe(pr.i, j) < 30)) continue;
      faits.push(pr.i);
      let i = pr.i - Math.round(8 / step);
      if (boucle) i = ((i % per) + per) % per;
      else if (i < 0) continue;
      const pf = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(i / K))]);
      if (pf.ground === 'tunnel') continue;
      const p = /** @type {number[]} */ (rail[i]);
      const t = /** @type {number[]} */ (T[i]);
      const u = pf.e - 0.5;
      const c = chunkDeStation[Math.min(NS - 1, Math.round(i / K))] ?? 0;
      /** @type {{ feu: number[] }} */ (instances[c]).feu.push((p[0] ?? 0) - (t[1] ?? 0) * u, pf.ye, (p[2] ?? 0) + (t[0] ?? 0) * u, 1, Math.atan2(-(t[0] ?? 0), -(t[1] ?? 0)));
      nbFeux += 1;
    }
  }
  // Front de mer : palmiers en rangs, feux sur câbles, bancs, bornes, voitures des rues de côté (tools/maps/frontdemer.mjs).
  if (carte.bati === 'deco' && osm) {
    const murs = distanceParcs(batisDeco.map((b) => b.an.flat()));
    /** @type {Array<{ x: number, z: number, dx: number, dz: number, w: number }>} */
    const cotes = [];
    /** @type {Grille<number>} */
    const rues = new Grille(12);
    for (const v of d.voisines)
      jalonner(v.points.filter((/** @type {number} */ _, /** @type {number} */ i) => i % 3 !== 1), 3).forEach((q, k) => {
        const w = Math.max(3, Math.min(9, v.largeur)) / 2;
        rues.ajouter(q.x, q.z, w);
        if (k % 2 === 0) cotes.push({ ...q, w });
      });
    const origines = bornes.map(([a]) => (rail[stations[a] ?? 0] ?? []).map((v) => arr(v)));
    const mobilier = meubler({
      longueur: length,
      rail: pointRail,
      maille: volumesEn,
      murs,
      libre: (x, z, marge) => murs(x, z) > marge && !rues.proches(x, z, marge + 5).some((r) => r.d < r.v + marge),
      planter,
      proche: (x, z, r) => {
        const pr = idxRail.proche(x, z, r);
        const st = Math.min(NS - 1, Math.round(pr.i / K));
        return pr.i < 0 ? null : { d: pr.d, e: profils[st]?.e ?? 0, c: chunkDeStation[st] ?? 0 };
      },
      sol: solDessine,
      terrasses: (s) => s > (carte.promenade?.debut ?? Infinity) && s < carte.promenade.fin,
      // La lentille allumée est tirée par la position dans le tronçon (feuLenses, src/drive/scene/decor.ts).
      feux: instances.flatMap((inst, c) =>
        Array.from({ length: inst.feu.length / 5 }, (_, k) => {
          const [x = 0, , z = 0] = inst.feu.slice(k * 5);
          const h = Math.sin(arr(x - (origines[c]?.[0] ?? 0)) * 0.373 + arr(z - (origines[c]?.[2] ?? 0)) * 0.117) * 43758.5453;
          const pr = idxRail.proche(x, z, 30);
          return { s: pr.i * step, rouge: h - Math.floor(h) < 0.6 };
        }),
      ),
      passages: passagesPeints.map((i) => i * step),
      cotes,
    });
    console.log(`  front de mer : ${JSON.stringify({ hotels: deco.hotels, barres: deco.barres, ...mobilier })}`);
  }
  // Commerces d'OSM au bord du parcours (45 m au plus) : un par côté et par 12 m de route, pour les
  // enseignes de la sortie de nuit (src/drive/scene/enseignes.ts), avec leur genre seulement.
  let nbCommerces = 0;
  if (osm) {
    const pris = new Set();
    for (let k = 0; k < osm.commerces.length; k += 3) {
      const x = osm.commerces[k] ?? 0;
      const z = osm.commerces[k + 1] ?? 0;
      const pr = idxRail.proche(x, z, 45);
      if (pr.i < 0) continue;
      const pf = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(pr.i / K))]);
      if (pf.ground === 'tunnel') continue;
      const p = /** @type {number[]} */ (rail[pr.i]);
      const t = /** @type {number[]} */ (T[pr.i]);
      const cote = (x - (p[0] ?? 0)) * -(t[1] ?? 0) + (z - (p[2] ?? 0)) * (t[0] ?? 0) >= 0 ? 1 : -1;
      const cle = `${Math.round((pr.i * step) / 12)}|${cote}`;
      if (pris.has(cle)) continue;
      pris.add(cle);
      commercesParTroncon[chunkDeStation[Math.min(NS - 1, Math.round(pr.i / K))] ?? 0]?.push(arr(pr.i * step), x, sol(x, z), z, osm.commerces[k + 2] ?? 0);
      nbCommerces += 1;
    }
  }
  // Lanternes des quais, là où aucun lampadaire n'éclaire déjà la rive.
  if (permanent) {
    /** @type {Grille<number>} */
    const g = new Grille(24);
    for (const { lampadaire: l } of instances) for (let k = 0; k < l.length; k += 5) g.ajouter(l[k] ?? 0, l[k + 2] ?? 0, 0);
    for (const l of permanent.lanternes) if (!g.proches(l[0] ?? 0, l[2] ?? 0, 24).length) instances[chunkEn(l[0] ?? 0, l[2] ?? 0, 500)]?.lampadaire.push(...l);
  }
  // Lanternes du quai dont l'eau garde la traînée, une tous les 16 m.
  if (quais && permanent) {
    /** @type {Grille<number>} */
    const g = new Grille(16);
    for (const { lampadaire: l } of instances)
      for (let k = 0; k < l.length; k += 5) {
        const [x = 0, y = 0, z = 0] = l.slice(k, k + 3);
        if ((quais.en(x, z)?.f ?? Infinity) > 20 || g.proches(x, z, 16).length) continue;
        g.ajouter(x, z, 0);
        permanent.reflet(x, z, y + 4.9, '#ffb866');
      }
  }
  /** Profil de la route dont l'emprise, rentrée de `marge`, couvre ce point, ou null. @param {number} x @param {number} z @param {number} [marge] */
  const emprise = (x, z, marge = 0) => {
    const pr = idxRail.proche(x, z, 20);
    const pf = pr.i < 0 ? undefined : profils[Math.min(NS - 1, Math.round(pr.i / K))];
    return pf && pr.d <= pf.e - marge ? pf : null;
  };
  if (fab.combler) {
    const n = comblerTrous(bornes.map((_, c) => asm(c, 'terrain')), rail.filter((_, i) => i % 4 === 0).map(([x = 0, , z = 0]) => [x, z]), 45,
      (x, z) => (emprise(x, z) || lacEn(x, z) || (quais?.en(x, z)?.f ?? 1) < 0 ? null : asm(Math.max(0, chunkEn(x, z, 60)), 'terrain')),
      (x, z) => Math.min(solHaut(x, z), (emprise(x, z)?.y ?? Infinity) - 0.3));
    console.log(`  trous du terrain comblés : ${n} cases de 4 m²`);
  }
  // Terrain ôté de l'eau et de la berge basse, coupé net au pied du parapet.
  if (quais)
    for (const m of parChunk) {
      const te = m.get('terrain');
      // Sous la route (bande de culée d'une travée ouverte), la coupe reste sous le tablier au lieu de monter au trottoir.
      if (te) couperTerrain(te, (x, z) => quais.en(x, z)?.f ?? Infinity, (x, z) => Math.min(solHaut(x, z), (emprise(x, z, 0.2)?.y ?? Infinity) - 0.9));
    }
  // Gradins : les marches de terrain (2 cm en plan) et la coupe du quai, qui remonte un bord, repassent la garde de la chaussée.
  if (fab.gradins)
    for (const m of parChunk) {
      const te = m.get('terrain');
      if (!te) continue;
      const idx = te.idx;
      te.idx = [];
      for (let k = 0; k < idx.length; k += 3) {
        const t = /** @type {[number, number, number]} */ ([idx[k], idx[k + 1], idx[k + 2]]);
        const [A, B, C] = t.map((i) => [0, 1, 2].map((q) => te.pos[i * 3 + q] ?? 0));
        const [[ax = 0, ay = 0, az = 0] = [], [bx = 0, by = 0, bz = 0] = [], [cx = 0, cy = 0, cz = 0] = []] = [A, B, C];
        const lame = Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) < 0.12;
        /** @param {number[]} q */
        const dessous = ([x = 0, y = 0, z = 0]) => {
          const h = gardeTunnel.hauteur(x, z);
          const ciel = garde.hauteur(x, z);
          return (h > -Infinity && y > h && y < h + PLAFOND_TUNNEL) || (ciel > -Infinity && y > ciel);
        };
        if (lame && [A, B, C, [(ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3]].some((q) => dessous(q ?? []))) continue;
        poserTerrain(te, ...t);
      }
    }
  // Ville pavée : l'herbe ne reste que dans les parcs et les jardins des données ; en gradins, aussi sur toutes les pentes (pavé sous 9 %, herbe et roche au-delà).
  const jardins = carte.sol === 'pave' ? distanceParcs(osm?.parcs ?? []) : null;
  const declivite = (/** @type {number} */ x, /** @type {number} */ z) => Math.hypot(terrainNu.grossier(x + 12, z) - terrainNu.grossier(x - 12, z), terrainNu.grossier(x, z + 12) - terrainNu.grossier(x, z - 12)) / 24;
  const parcs = jardins && fab.gradins ? (/** @type {number} */ x, /** @type {number} */ z) => {
    // Le bord des quais est pavé, même au pied d'une pente.
    const plat = Math.max((0.09 - declivite(x, z)) * 160, 18 - (quais?.en(x, z)?.f ?? 99));
    return Math.max(-FONDU, Math.min(FONDU, jardins(x, z), plat));
  } : jardins;
  if (parcs)
    for (const m of parChunk) {
      const te = m.get('terrain');
      if (te) paver(te, parcs);
    }
  // La grève (climat de montagne) ne se dessine qu'au bord d'un lac, pas sur tout pré de même altitude.
  if (carte.abords?.rives) for (const m of parChunk) marquerRives(m.get('terrain'), lacs);
  // Rempart : murs, créneaux, tours et lanternes, une fois le terrain connu au pied.
  const tours = rempart ? placerTours(R, step, rempart.tours) : [];
  const muraille = rempart && batirRempart({
    profils,
    corde,
    tours,
    herbe: rempart.herbe ?? [],
    pied: (s, cote) => Math.min(...[0, 1, 2].map((k) => terY[at(s, cote < 0 ? 0 : 1, k)] ?? 0)),
    maille: (s) => volumesEn(chunkDeStation[s + 1] ?? 0),
    poser: (nature, s, ...v) => instances[chunkDeStation[s] ?? 0]?.[nature].push(...v),
  });
  // Massifs au-delà des accotements. Échantillonner le maillage final
  // pour enraciner les plantes sur les talus réels et dégager les accès.
  const surfaces = indexTriangles(parChunk.flatMap((m) =>
    Array.from(m, ([role, a]) => ({ role, positions: a.pos, index: a.idx }))
      .filter(({ role }) => ['toit', 'voie', 'terrain', 'accotement', 'chaussee'].includes(role))), 12);
  for (let s = 1; s < NS - 1 && carte.massifs !== false; s += 1) {
    const pr = profils[s];
    const c = instances[chunkDeStation[s] ?? -1];
    if (!c || !pr || pr.ground !== 'sol') continue;
    for (const cote of [-1, 1]) {
      // Bosquets discontinus le long des promenades, plus épars en montagne.
      const bosquet = hasard(Math.floor(s / 4), cote * 13) <= (osm ? 0.72 : 0.33);
      // Dans les trouées urbaines, une strate plus basse en retrait du
      // trottoir. Garder les promenades aménagées et les accès dégagés.
      const parc = carte.promenade;
      const distance = pr.i * step;
      const reserve = parc && distance >= parc.debut - 4 && distance <= parc.fin + 4;
      if (!bosquet && (!carte.terrasses || !pr.urban || reserve)) continue;
      if (hasard(s, 81 * cote) > (bosquet ? (osm ? 0.83 : 0.36) : 0.74)) continue;
      const decalage = cote * (pr.e + (bosquet ? 2.3 : 4.6) + 2.1 * hasard(s, 17 * cote));
      const x = (pr.p[0] ?? 0) + (pr.n[0] ?? 0) * decalage;
      const z = (pr.p[2] ?? 0) + (pr.n[1] ?? 0) * decalage;
      if (lacEn(x, z)) continue;
      const cap = Math.atan2(pr.n[0] ?? 0, pr.n[1] ?? 0) + (hasard(s, 73 * cote) - 0.5) * 0.8;
      const taille = (bosquet ? 1 : 0.71) * (0.64 + 0.68 * hasard(s, 43 * cote));
      let y = -Infinity;
      let libre = true;
      for (const [dx, dz] of [[0, 0], [1.6, 0], [-1.6, 0], [0, 1], [0, -1]]) {
        const u = (dx ?? 0) * taille;
        const v = (dz ?? 0) * taille;
        const px = x + Math.cos(cap) * u + Math.sin(cap) * v;
        const pz = z - Math.sin(cap) * u + Math.cos(cap) * v;
        let h = -Infinity;
        surfaces.au(px, pz, (role, hauteur) => {
          if (role === 'terrain') h = Math.max(h, hauteur);
          else libre = false;
        });
        if (u === 0 && v === 0) y = h;
        if (!Number.isFinite(h) || Math.abs(h - y) > taille * 0.4) libre = false;
        if (!libre) break;
      }
      if (libre) c.massif.push(x, y, z, taille, cap);
    }
  }

  // Semis du climat : plantes et roches de carte.json, posées sur le sol fabriqué, loin de toute chaussée et de tout mur.
  for (const [rang, semis] of (carte.semis ?? []).entries())
    for (const g of semerBande(semis, rang, length)) {
      const pr = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(g.s / step / K))]);
      if (pr.ground !== 'sol' || (pr.urban && g.ecart < 17)) continue;
      const u = g.cote * (pr.e + g.ecart);
      const x = (pr.p[0] ?? 0) + (pr.n[0] ?? 0) * u;
      const z = (pr.p[2] ?? 0) + (pr.n[1] ?? 0) * u;
      const q = idxRail.proche(x, z, dl);
      const pf = q.i >= 0 ? profils[Math.min(NS - 1, Math.round(q.i / K))] : null;
      if (!pf || q.d < pf.e + semis.de - 0.2 || lacEn(x, z) || dansCircuit(x, z)) continue;
      let y = -Infinity;
      let libre = true;
      for (const [dx = 0, dz = 0] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]])
        surfaces.au(x + dx, z + dz, (role, hauteur) => {
          if (role !== 'terrain') libre = false;
          else if (!dx && !dz) y = Math.max(y, hauteur);
          // `plat` : ni paroi ni falaise.
          if (semis.plat && Number.isFinite(y) && Math.abs(hauteur - y) > 0.95) libre = false;
        });
      if (!libre || !Number.isFinite(y) || y < (semis.espece === 'bloc' && ocean ? ocean.y + 0.5 : secs)) continue; // la plage : des rochers, pas de buissons
      instances[chunkDeStation[Math.min(NS - 1, Math.round(q.i / K))] ?? 0]?.[/** @type {'arbre'} */ (semis.espece)].push(x, y, z, g.taille, g.cap);
    }
  // Mobilier : au bord de la route, `ecart` mètres après l'accotement, tourné vers elle ; un miroir rond au dehors de chaque épingle.
  /** Pied dans un bâtiment, un repère ou la route d'une autre passe. @param {number} x @param {number} z @param {number} r */
  const pris = (x, z, r) => {
    const q = idxRail.proche(x, z, 40);
    if (q.i >= 0 && q.d < (profils[Math.min(NS - 1, Math.round(q.i / K))]?.e ?? 0) + r) return true;
    return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([dx = 0, dz = 0]) => {
      if (permanent?.emprises.some((e) => dansPolygone(x + dx, z + dz, [e]))) return true;
      for (const b of murs().proches(x, z, 45)) if (dansPolygone(x + dx, z + dz, [b.v])) return true;
      return false;
    });
  };
  /** Contours connus, rangés par leur centre. @type {Grille<number[][]> | null} */
  let gMurs = null;
  const murs = () => {
    if (gMurs) return gMurs;
    gMurs = new Grille(45);
    for (const b of d.batiments) {
      const an = Array.from({ length: b.a.length / 2 }, (_, i) => [b.a[2 * i] ?? 0, b.a[2 * i + 1] ?? 0]);
      const n = an.length;
      gMurs.ajouter(an.reduce((s, q) => s + (q[0] ?? 0), 0) / n, an.reduce((s, q) => s + (q[1] ?? 0), 0) / n, an);
    }
    return gMurs;
  };
  /** @param {typeof INSTANCES[number]} nature @param {number} i @param {number} cote @param {number} ecart @param {number} [libre] rayon à laisser vide : l'objet qui n'a pas sa place n'est pas posé @param {{ pose?: 'axe' | 'eau', tourne?: number, recul?: number }} [o] `axe` : au-dessus de la chaussée ; `eau` : au niveau de la mer ; `tourne` : degrés */
  const auBord = (nature, i, cote, ecart, libre = 0, o = {}) => {
    const pf = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(i / K))]);
    let u = o.pose === 'axe' ? 0 : cote * (pf.e + ecart);
    // `recul` : à tant de mètres du trait de côte, compté le long de la perpendiculaire à la route.
    if (o.recul !== undefined && ocean) while (Math.abs(u) < 300 && ocean.cote((pf.p[0] ?? 0) + (pf.n[0] ?? 0) * u, (pf.p[2] ?? 0) + (pf.n[1] ?? 0) * u) > o.recul) u += cote * 0.5;
    const [x, z] = [(pf.p[0] ?? 0) + (pf.n[0] ?? 0) * u, (pf.p[2] ?? 0) + (pf.n[1] ?? 0) * u];
    if (libre && (pf.ground !== 'sol' || pris(x, z, libre))) return;
    instances[chunkDeStation[pf.s] ?? 0]?.[nature].push(x, o.pose === 'axe' ? pf.y : o.pose === 'eau' && ocean ? ocean.y : sol(x, z), z, 1, Math.atan2(-(pf.n[0] ?? 0) * cote, -(pf.n[1] ?? 0) * cote) + ((o.tourne ?? 0) * Math.PI) / 180);
  };
  // Essences (carte.json, « essences ») : entre deux abscisses, une part des arbres de la donnée devient pin ou cyprès.
  for (const inst of carte.essences ? instances : []) {
    /** @type {number[]} */
    const gardes = [];
    for (let k = 0; k < inst.arbre.length; k += 5) {
      const l = inst.arbre.slice(k, k + 5);
      const [x = 0, , z = 0] = l;
      const s = idxRail.proche(x, z, dl).i * step;
      const e = carte.essences.find((/** @type {{ de: number, a: number, part?: number }} */ v) => s >= v.de && s <= v.a && hasard(Math.round(x * 5), Math.round(z * 5)) < (v.part ?? 1));
      /** @type {number[]} */ (e ? inst[/** @type {'pin'} */ (e.espece)] : gardes).push(...l);
    }
    inst.arbre = gardes;
  }
  if (carte.abords) {
    const chunkDe = (/** @type {number} */ s) => chunkDeStation[Math.min(NS - 1, Math.round(Math.max(0, s) / step / K))] ?? 0;
    /** Feuillages, avec leur pied. @type {Grille<number>} */
    const feuillages = new Grille(8);
    for (const c of instances) for (const l of [c.arbre, c.hetre, c.bouleau]) for (let k = 0; k < l.length; k += 5) feuillages.ajouter(l[k] ?? 0, l[k + 2] ?? 0, l[k + 1] ?? 0);
    const bilan = poserAbords(carte.abords, {
      // L'œil de la poursuite, 2,2 m au-dessus de la route ; ni versant, ni toit, ni glissière, ni arbre sur le rayon.
      voit: (s, x, y, z) => [18, 28, 40, 55].filter((d) => {
        const [X = 0, Y = 0, Z = 0] = rail[Math.max(0, Math.round((s - d) / step))] ?? [];
        const L = Math.hypot(x - X, z - Z);
        for (let k = 4; k < L - 1.5; k += 1) {
          const [px, py, pz] = [mix(X, x, k / L), mix(Y + 2.2, y, k / L), mix(Z, z, k / L)];
          let cache = feuillages.proches(px, pz, 1.8).some((a) => py > a.v + 0.8);
          surfaces.au(px, pz, (_, h) => { cache ||= h > py; });
          const q = idxRail.proche(px, pz, 12);
          const pf = q.i >= 0 ? profils[Math.min(NS - 1, Math.round(q.i / K))] : null;
          if (cache || (pf && Math.abs(q.d - pf.e - 0.4) < 0.8 && py < pf.ye + 0.9)) return false;
        }
        return true;
      }).length,
      longueur: length,
      profil: (s) => {
        const i = Math.max(0, Math.min(N - 1, Math.round(s / step)));
        const [t0, t1] = [T[Math.max(0, i - 3)] ?? [1, 0], T[Math.min(N - 1, i + 3)] ?? [1, 0]];
        return { ...(profils[Math.min(NS - 1, Math.round(i / K))] ?? /** @type {any} */ ({})), rayon: R[i] ?? Infinity, sens: Math.sign((t0[0] ?? 0) * (t1[1] ?? 0) - (t0[1] ?? 0) * (t1[0] ?? 0)) };
      },
      hauteur: (x, z) => {
        let y = NaN;
        let pris2 = false;
        surfaces.au(x, z, (role, h) => { if (role === 'terrain') y = Number.isNaN(y) ? h : Math.max(y, h); else pris2 = true; });
        return pris2 ? NaN : y;
      },
      libre: (x, z, r) => !pris(x, z, r),
      lacs,
      distance: (x, z, portee) => { const q = idxRail.proche(x, z, portee); return q.i < 0 ? { d: Infinity, s: 0 } : { d: q.d, s: q.i * step }; },
      poser: (nature, s, x, y, z, ech, cap) => instances[chunkDe(s)]?.[/** @type {'arbre'} */ (nature)].push(x, y, z, ech, cap),
      mur: (s) => asm(chunkDe(s), 'mur'),
      memeTroncon: (s, t) => chunkDe(s) === chunkDe(t),
      hasard,
    });
    console.log(`  abords : ${Object.entries(bilan).map(([k, v]) => `${v} ${k}`).join(' · ')}`);
  }
  if (carte.mobilier?.miroirs) for (const e of epingles(T, step)) auBord('miroir', e.i, e.cote, 0.55);
  for (const o of carte.mobilier?.objets ?? [])
    for (let k = 0; k < (o.nombre ?? 1); k += 1) auBord(o.nature, Math.round((o.s + k * (o.pas ?? 0)) / step), o.cote === 'gauche' ? -1 : 1, o.ecart, o.libre, o);
  // Enseignes choisies par la carte, en plus des commerces de la donnée.
  for (const e of carte.enseignes?.poses ?? []) {
    const pf = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.round(e.s / step / K))]);
    const u = (e.cote === 'gauche' ? -1 : 1) * (pf.e + 2);
    commercesParTroncon[chunkDeStation[pf.s] ?? 0]?.push(e.s, (pf.p[0] ?? 0) + (pf.n[0] ?? 0) * u, pf.ye, (pf.p[2] ?? 0) + (pf.n[1] ?? 0) * u, MAP_SHOP_KINDS.indexOf(e.genre));
  }

  for (const e of permanent?.etals ?? []) instances[chunkEn(e[0] ?? 0, e[2] ?? 0, 80)]?.etal.push(...e);

  // Ponts et tunnels de la carte recoupés par OSM (bridge, tunnel) : une route d'OSM du même genre à
  // moins de 8 m du milieu de l'ouvrage.
  let ouvragesConfirmes = 0;
  if (osm) {
    /** @type {Grille<number>} */
    const g = new Grille(10);
    for (const ro of osm.routes) if (ro.s) for (const q of jalonner(ro.p, 3)) g.ajouter(q.x, q.z, ro.s);
    for (const se of sections) {
      if (se.ground === 'sol') continue;
      const p = rail[Math.min(N - 1, Math.round((se.from + se.to) / 2 / step))] ?? [0, 0, 0];
      if (g.proches(p[0] ?? 0, p[2] ?? 0, 8).some((q) => q.v === (se.ground === 'pont' ? 1 : 2))) ouvragesConfirmes += 1;
    }
  }

  // --- 12. Éclairage et écriture des tronçons.
  raccorderNormales(parChunk, boucle);
  if (carte.terrasses) eclairerAbords(parChunk, bornes.map(([a]) => arr(rail[stations[a] ?? 0]?.[1] ?? 0)), deco.pans);
  if (carte.pelouses) eclairerPelouses(parChunk, carte.pelouses.map((/** @type {number[][]} */ l) => l.map(([lon = 0, lat = 0]) => placer(carte, d).versCarte(lon, lat))), permanent?.emprises ?? []);
  /** @type {Map<string, Uint8Array>} */
  const fichiers = new Map();
  const chunks = bornes.map(([a, b], c) => {
    const i0 = stations[a] ?? 0;
    const i1 = stations[b] ?? 0;
    const o = /** @type {number[]} */ (rail[i0]);
    /** @type {[number, number, number]} */
    const origin = [arr(o[0] ?? 0), arr(o[1] ?? 0), arr(o[2] ?? 0)];
    const nom = `chunks/${String(c).padStart(3, '0')}.glb`;
    const g = ecrireGlb(`troncon_${String(c).padStart(3, '0')}`, /** @type {any} */ (parChunk[c]), origin);
    fichiers.set(nom, g.bytes);
    const inst = /** @type {typeof instances[0]} */ (instances[c]);
    /** @type {Partial<typeof inst>} */
    const rel = {};
    for (const kind of INSTANCES) {
      const l = inst[kind];
      if (l.length === 0) continue;
      const out = [];
      for (let t = 0; t < l.length; t += 5) {
        const x = l[t] ?? 0;
        const y = l[t + 1] ?? 0;
        const z = l[t + 2] ?? 0;
        g.min[0] = Math.min(g.min[0] ?? 0, x);
        g.min[1] = Math.min(g.min[1] ?? 0, y);
        g.min[2] = Math.min(g.min[2] ?? 0, z);
        g.max[0] = Math.max(g.max[0] ?? 0, x);
        g.max[1] = Math.max(g.max[1] ?? 0, y + 12);
        g.max[2] = Math.max(g.max[2] ?? 0, z);
        out.push(arr(x - origin[0]), arr(y - origin[1]), arr(z - origin[2]), arr(l[t + 3] ?? 1, 3), arr(l[t + 4] ?? 0, 3));
      }
      rel[kind] = out;
    }
    return {
      file: nom,
      from: arr(i0 * step),
      to: c === bornes.length - 1 ? (boucle ? length : arr(length)) : arr(i1 * step),
      origin,
      box: /** @type {[number, number, number, number, number, number]} */ ([...g.min, ...g.max].map((v) => arr(v))),
      triangles: g.triangles,
      instances: rel,
      ...(neons || circuit || carte.tramway || carte.paroisLumineuses || carte.lumieres || carte.bati === 'deco' ? { lueurs: (lueursParTroncon[c] ?? []).map((v, k) => arr(k % 6 < 3 ? v - (origin[k % 6] ?? 0) : v, k % 6 < 3 ? 1 : 2)) } : {}),
      // Commerces (carte enrichie par OSM ; liste vide comprise) : abscisse, x, y, z relatifs, genre.
      ...(osm && !neons && carte.bati !== 'deco'
        ? {
            shops: (commercesParTroncon[c] ?? []).map((v, k) => (k % 5 === 0 || k % 5 === 4 ? v : arr(v - (origin[(k % 5) - 1] ?? 0)))),
          }
        : {}),
    };
  });

  // --- 13. Relief lointain : grille proche et grille large soudées sur une frontière commune.
  const far = new Assembleur();
  const idxLarge = indexPolyligne(rail, { ix: 0, iz: 2, cellule: 200 });
  // En mer (le relief y est au niveau de la mer, faute de donnée), pas de relief lointain : au-delà
  // de la mer fabriquée, le large se fond dans la brume au lieu d'un plateau sombre au ras de l'eau.
  const mer = lacs.find((/** @type {any} */ l) => l.nature === 'Mer') ?? (carte.port ? fleuve[0] : null) ?? null;
  const gp = d.lointain.proche;
  const gl2 = d.lointain.loin;
  // La grille fine se termine sur des lignes de la grille large. Chaque
  // cellule voisine reprend tous les sommets du bord fin, même sur une crête.
  const pas = gl2.pas;
  const ratio = pas / gp.pas;
  if (!Number.isInteger(ratio)) throw new Error('Pas de relief incompatibles');
  const xMin = Math.ceil(gp.i0 / ratio) * pas;
  const xMax = Math.floor((gp.i0 + gp.nx - 1) / ratio) * pas;
  const zMin = Math.ceil(gp.j0 / ratio) * pas;
  const zMax = Math.floor((gp.j0 + gp.nz - 1) / ratio) * pas;
  /** @param {number} x @param {number} z */
  const dedans = (x, z) => x >= xMin && x <= xMax && z >= zMin && z <= zMax;
  /** @type {Map<string,number>} */
  const bord = new Map();
  /** Case du relief proche à ne pas tracer : elle passe sur le fleuve ou sa berge, ou le couloir la couvre. @param {number} x @param {number} z */
  const sousQuais = (x, z) => {
    if (!quais) return false;
    let couvertes = 0;
    for (let i = 0; i <= 4; i += 1)
      for (let j = 0; j <= 4; j += 1) {
        const [px, pz] = [x + (gp.pas * i) / 4, z + (gp.pas * j) / 4];
        if ((quais.en(px, pz)?.f ?? 1) < 0) return true;
        if (idxRail.proche(px, pz, dl - 10).i >= 0) couvertes += 1;
      }
    return couvertes === 25;
  };
  /** @param {any} g @param {number} abaisse */
  const grilleFar = (g, abaisse) => {
    const fine = g === gp;
    // Plancher : la plus basse altitude de la chaussée (tunnels, emprise et 3 m compris) dans chaque
    // case ; les quatre coins d'une case que la route traverse passent 2 m dessous, si bien que le
    // relief lointain ne recouvre jamais la route (la rampe au départ de la carte des lacs).
    /** @type {Map<number, number>} */
    const plancher = new Map();
    for (let i = 0; i < N; i += 1) {
      const p = /** @type {number[]} */ (rail[i]);
      const e = (largeur[i] ?? 6) / 2 + Math.max(2.2, ...(piste ? [carte.piste.virage] : [])) + 3;
      const ia = Math.floor(((p[0] ?? 0) - e) / g.pas) - g.i0;
      const ib = Math.floor(((p[0] ?? 0) + e) / g.pas) - g.i0;
      const ja = Math.floor(((p[2] ?? 0) - e) / g.pas) - g.j0;
      const jb = Math.floor(((p[2] ?? 0) + e) / g.pas) - g.j0;
      for (let ci = ia; ci <= ib; ci += 1)
        for (let cj = ja; cj <= jb; cj += 1) {
          const k = (cj + 1) * (g.nx + 3) + ci + 1;
          plancher.set(k, Math.min(plancher.get(k) ?? Infinity, p[1] ?? 0));
        }
    }
    // Piste : prés et sous-bois se voient de loin dans le couloir. Chaque case descend d'autant que sa corde, tendue entre
    // quatre points à 150 m, passe au-dessus du vrai creux ; sinon des plaques du relief lointain percent l'herbe.
    /** @type {Map<number, number>} */
    const creux = new Map();
    if (piste && fine)
      for (let j = 0; j < g.nz - 1; j += 1)
        for (let i = 0; i < g.nx - 1; i += 1) {
          const [x, z] = [(g.i0 + i) * g.pas, (g.j0 + j) * g.pas];
          if (idxLarge.proche(x + g.pas / 2, z + g.pas / 2, dl + g.pas).i < 0) continue;
          const [a, b, c, e] = [0, 1, g.nx, g.nx + 1].map((k) => (g.dm[j * g.nx + i + k] ?? 0) / 10);
          let trop = 0;
          for (let u = 0; u <= 1; u += 0.125) for (let v = 0; v <= 1; v += 0.125) if (idxLarge.proche(x + u * g.pas, z + v * g.pas, dl).i >= 0) trop = Math.max(trop, mix(mix(a ?? 0, b ?? 0, u), mix(c ?? 0, e ?? 0, u), v) - terrainNu(x + u * g.pas, z + v * g.pas));
          if (trop > 0) creux.set((j + 1) * (g.nx + 3) + i + 1, trop + 3);
        }
    const ids = new Int32Array(g.nx * g.nz);
    const auLarge = new Uint8Array(g.nx * g.nz);
    for (let j = 0; j < g.nz; j += 1)
      for (let i = 0; i < g.nx; i += 1) {
        const x = (g.i0 + i) * g.pas;
        const z = (g.j0 + j) * g.pas;
        let y = (g.dm[j * g.nx + i] ?? 0) / 10 - abaisse;
        if (mer && y + abaisse <= mer.y + 0.3) auLarge[j * g.nx + i] = 1;
        const l = lacEn(x, z);
        if (l) y = Math.min(y, l.y - 4);
        const pr = fine ? idxLarge.proche(x, z, dl + 60) : { d: Infinity };
        if (pr.d < (quais ? dl : dl + 60)) y -= 4;
        else if (quais) y -= 0.3;
        const nu = y;
        for (const [ci, cj] of [
          [i - 1, j - 1],
          [i, j - 1],
          [i - 1, j],
          [i, j],
        ]) {
          const k = ((cj ?? 0) + 1) * (g.nx + 3) + (ci ?? 0) + 1;
          y = Math.min(y, (plancher.get(k) ?? Infinity) - 2, nu - (creux.get(k) ?? 0));
        }
        if (fine && !dedans(x, z)) continue;
        if (!fine && x > xMin && x < xMax && z > zMin && z < zMax) continue;
        const cle = x + '|' + z;
        const id = bord.get(cle) ?? far.sommet(x, y, z);
        ids[j * g.nx + i] = id;
        if (fine && (x === xMin || x === xMax || z === zMin || z === zMax)) bord.set(cle, id);
      }
    for (let j = 0; j < g.nz - 1; j += 1)
      for (let i = 0; i < g.nx - 1; i += 1) {
        const x = (g.i0 + i) * g.pas;
        const z = (g.j0 + j) * g.pas;
        if (dedans(x + g.pas / 2, z + g.pas / 2) !== fine) continue;
        const k = j * g.nx + i;
        const q = [k, k + g.nx, k + g.nx + 1, k + 1];
        if (q.every((v) => auLarge[v])) continue;
        if (fine && sousQuais(x, z)) continue;
        const coins = q.map((v) => ids[v] ?? 0);
        // Vu d’en haut : X est, Z sud. Une seule arête peut toucher la
        // grille fine. La trianguler en éventail depuis le coin opposé.
        const cote = fine ? -1 : [[0, 0.5], [0.5, 1], [1, 0.5], [0.5, 0]].findIndex(([u, v]) => dedans(x + (u ?? 0) * pas, z + (v ?? 0) * pas));
        if (cote < 0) {
          far.quad(coins[0] ?? 0, coins[1] ?? 0, coins[2] ?? 0, coins[3] ?? 0);
          continue;
        }
        const a = coins[cote] ?? 0;
        const b = coins[(cote + 1) % 4] ?? 0;
        const c = coins[(cote + 2) % 4] ?? 0;
        let precedent = a;
        for (let t = 1; t <= ratio; t += 1) {
          const xx = mix(far.pos[a * 3] ?? 0, far.pos[b * 3] ?? 0, t / ratio);
          const zz = mix(far.pos[a * 3 + 2] ?? 0, far.pos[b * 3 + 2] ?? 0, t / ratio);
          const suivant = bord.get(Math.round(xx) + '|' + Math.round(zz));
          if (suivant === undefined) throw new Error('Raccord de relief incomplet');
          far.tri(precedent, suivant, c);
          precedent = suivant;
        }
        far.tri(a, c, coins[(cote + 3) % 4] ?? 0);
      }
  };
  grilleFar(gp, 0);
  grilleFar(gl2, 10);
  if (parcs) {
    paver(far, parcs);
    // Derniers toits, au-delà des bâtiments de la carte : des pans de ville tournés vers la route, un par pâté de 85 m.
    if (!carte.port) for (let gx = xMin - 900; gx < xMax + 900; gx += 85)
      for (let gz = zMin - 900; gz < zMax + 900; gz += 85) {
        const [x, z] = [gx + 40 * hasard(gx, gz), gz + 40 * hasard(gz, gx)];
        const pr = idxRail.proche(x, z, 1500);
        if (pr.i < 0 || pr.d < 700 || parcs(x, z) < 2 || (quais?.en(x, z)?.f ?? 99) < 10) continue;
        const [px = 0, , pz = 0] = rail[Math.min(N - 1, Math.round(pr.i))] ?? [];
        const [nx, nz] = [(px - x) / pr.d, (pz - z) / pr.d];
        const y = terrainNu(x, z);
        const l = 28 + 14 * hasard(gx + 1, gz);
        const h = y + 15 + 11 * hasard(gx, gz + 1);
        const s = [[-l, y - 14], [l, y - 14], [l, h], [-l, h]].map(([u = 0, v = 0]) => far.sommetUV(x + nz * u, v, z - nx * u, 1, 0));
        far.quad(s[0] ?? 0, s[1] ?? 0, s[2] ?? 0, s[3] ?? 0);
      }
  }
  for (const h of carte.hameaux ?? []) hameau(far, h, terrainNu.grossier);
  /** @type {Map<import('./maillage.mjs').Role, Assembleur>} */
  const lointain = new Map([['terrain', far]]);
  // La mer jusqu'à l'horizon : tout ce que les tronçons proches ne portent pas, en grandes cases.
  if (ocean) {
    const m = new Assembleur();
    const large = auLarge(ocean.contour, carte.mer.large);
    const b = boite([ocean.contour, large.flatMap(([x0, z0, x1, z1]) => [[x0, z0], [x1, z1]])]);
    /** @param {number} x @param {number} z */
    const cote = (x, z) => {
      const d = Math.min(1e4, ocean.idx.proche(x, z, 800).d);
      const enMer = dansPolygone(x, z, merDonnee.anneaux) || large.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1) ? d : -d;
      return ocean.avance ? Math.max(enMer, -ocean.avance(x, z)) : enMer;
    };
    verserMer(m, quadriller(b, cote, { fin: 64, max: 1024 }), ocean.y);
    lointain.set('eau', m);
  }
  if (rempart) {
    const versants = indexTriangles([{ role: 'terrain', positions: far.pos, index: far.idx }], 150);
    lointain.set('pierre', rempartLointain(new Assembleur(), profils, corde, tours, (x, z) => {
      let y = Infinity;
      versants.au(x, z, (_, h) => { y = Math.min(y, h); });
      return y;
    }));
  }
  // Virages « nets » : loin de la route, le terrain d'un couloir replié s'écarte de `sol`. La végétation s'y pose sur ce qui
  // est dessiné, relief lointain compris ; près de la route, rien ne bouge. Au bord d'un océan, elle est déjà posée sur le
  // terrain détaillé, et le relief lointain ignore la falaise et la plage taillées : il la mettrait en l'air.
  if (fab.virages === 'nets' && !ocean) {
    const pres = indexTriangles(parChunk.flatMap((m) => { const te = m.get('terrain'); return te ? [{ role: 'terrain', positions: te.pos, index: te.idx }] : []; }), 12);
    const loin = indexTriangles([{ role: 'terrain', positions: far.pos, index: far.idx }], 150);
    for (const { origin, instances: inst } of chunks)
      for (const l of [inst.arbre, inst.hetre, inst.massif, inst.rocher, inst.cactus])
        for (let k = 0; l && k < l.length; k += 5) {
          const [x, z] = [(l[k] ?? 0) + origin[0], (l[k + 2] ?? 0) + origin[2]];
          if (idxRail.proche(x, z, 25).i >= 0) continue;
          let y = -Infinity;
          for (const g of [pres, loin]) g.au(x, z, (_, h) => { y = Math.max(y, h); });
          if (Number.isFinite(y)) l[k + 1] = arr(y - origin[1]);
        }
  }
  const farGlb = ecrireGlb('lointain', lointain, [0, 0, 0]);
  fichiers.set('lointain.glb', farGlb.bytes);

  const fixe = permanent?.ecrire();
  for (const { file, bytes } of fixe ?? []) fichiers.set(file, bytes);

  // --- 14. Départs proposés.
  const starts = carte.departs.map((/** @type {any} */ dp) => {
    let s = 0;
    if (dp.avantFin) s = length - dp.avantFin;
    else if (dp.pres) {
      const l = lacs.find((/** @type {any} */ x) => x.nom === dp.pres);
      if (!l) throw new Error(`départ « ${dp.id} » : plan d'eau « ${dp.pres} » absent des données`);
      // Point du parcours le plus proche de la rive, puis 150 m avant pour arriver le long de l'eau.
      const rive = [...l.anneaux[0], l.anneaux[0][0]];
      const idxRive = indexPolyligne(rive, { cellule: 100 });
      let best = Infinity;
      rail.forEach((p, i) => {
        const q = idxRive.proche(p[0] ?? 0, p[2] ?? 0, 500);
        if (q.d < best) [best, s] = [q.d, i * step];
      });
      s = Math.max(0, s - 150);
    } else if (dp.etape !== undefined) {
      // Étape de l'itinéraire (carte.json, itineraire.etapes) : point du parcours le plus proche.
      const e = d.axe.etapes?.[dp.etape];
      if (!e) throw new Error(`départ « ${dp.id} » : étape ${dp.etape} absente des données`);
      const pr = idxRail.proche(e[0] ?? 0, e[1] ?? 0, 500);
      if (pr.i < 0) throw new Error(`départ « ${dp.id} » : étape ${dp.etape} loin du parcours`);
      s = (pr.i + pr.t) * step;
    } else if (dp.rue) {
      // Première entrée du parcours dans la rue nommée.
      const i = rail.findIndex((_, k) => d.axe.troncons[rangDe(k)]?.nom === dp.rue);
      if (i < 0) throw new Error(`départ « ${dp.id} » : rue « ${dp.rue} » absente du parcours`);
      s = i * step;
    }
    s = Math.max(0, Math.min(length - step, s + (dp.decalage ?? 0)));
    const at = arr(Math.round(s / step) * step);
    const drift = dp.drift ? { drift: true } : {};
    if (dp.arrivee === undefined) return { id: dp.id, label: dp.label, at, ...drift };
    // Arrivée propre : des mètres depuis le départ ; sur une boucle, elle peut passer la ligne qui boucle.
    const fin = at + dp.arrivee;
    if (!(dp.arrivee > 0) || dp.arrivee > (boucle ? length : length - at)) throw new Error(`départ « ${dp.id} » : arrivée à ${dp.arrivee} m, hors du parcours`);
    return { id: dp.id, label: dp.label, at, arrivee: arr(boucle && fin > length ? fin - length : fin), ...drift };
  });

  if (neons) fichiers.set('enseignes.webp', readFileSync(join(DOSSIER_ENSEIGNES, `${neons.jeu}.webp`)));
  const route = {
    format: /** @type {const} */ ('pmb-carte'),
    version: /** @type {const} */ (1),
    id,
    loop: boucle,
    length: boucle ? length : arr(length),
    step,
    rail: rail.flat(),
    ...(carte.terrasses ? { terrasses: true } : {}),
    ...(carte.pelouses ? { pelouses: true } : {}),
    ...(parcs ? { pave: true } : {}),
    ...(carte.paves ? { paves: carte.paves } : {}),
    ...(carte.dallage ? { dallage: carte.dallage } : {}),
    ...(carte.tramway ? { rails: carte.tramway.rails } : {}),
    ...(carte.promenade ? { promenade: { ...carte.promenade, origine: rail[Math.round(carte.promenade.repere / step)] } } : {}),
    sections,
    // Une valeur par travée, selon les mêmes extrémités que la tôle dessinée.
    // La normale des profils pointe à droite. Bit 0 à gauche, bit 1 à droite.
    glissieres: {
      pas: step * K,
      cotes: stations.slice(1).map((_, i) => (glis[0]?.[i] && glis[0][i + 1] ? 1 : 0) | (glis[1]?.[i] && glis[1][i + 1] ? 2 : 0)),
    },
    // Piste fermée : place entre la chaussée et la glissière ou le mur de pneus, par station et par côté (tools/maps/bords.mjs).
    ...(piste && circuit ? { piste: { place: circuit.place.map((l) => l.map((v) => arr(v, 2))), ...(carte.port ? { virages: viragesDuSol(piste.virages, boucle ? length : 0) } : {}) } } : {}),
    chunks,
    starts,
    far: { file: 'lointain.glb', triangles: farGlb.triangles },
    ...(fixe?.[0]
      ? {
          permanent: {
            file: fixe[0].file,
            triangles: fixe[0].triangles,
            portees: fixe[0].portees,
            parts: fixe.slice(1).map(({ file, triangles, boite, portees }) => ({ file, triangles, boite, portees })),
          },
        }
      : {}),
    ...(quais ? { fleuve: arr(quais.niveau, 2), reflets: permanent?.reflets ?? [] } : {}),
    ...(ocean ? { mer: { niveau: arr(ocean.y, 2) } } : {}),
    ...(carte.modeles || BATIS.has(carte.bati) || neons ? { modeles: { ...carte.modeles, ...(BATIS.has(carte.bati) || neons ? { bati: carte.bati } : {}) } } : {}),
    ...(neons ? { neons: { atlas: 'enseignes.webp' } } : {}),
    ...(carte.climat ? { climat: carte.climat } : {}),
    ...(carte.enseignes ? { enseignes: carte.enseignes.mots } : {}),
  };

  // Contrôle : aucun point de la chaussée (hors tunnel) sous le décor ni sous le relief lointain.
  const maillagesEnMemoire = parChunk.flatMap((m) => [...m].map(([role, a]) => ({ role, positions: a.pos, index: a.idx })));
  const auLoin = [...lointain].map(([role, a]) => ({ role, positions: a.pos, index: a.idx }));
  const couverture = chausseeCouverte(route, maillagesEnMemoire, auLoin);
  // Contrôle : aucune herbe (terrain, eau, relief lointain) au-dessus de la surface roulée, bas-côtés,
  // tunnels et ponts compris (« npm run maps:check » refuse la carte sinon).
  const solSurRoute = solSurChaussee(route, maillagesEnMemoire, auLoin);
  // Place où mordre le trottoir ou l'accotement, jusqu'au premier obstacle posé ci-dessus (tools/maps/bords.mjs).
  const { bords } = bordsDe(route, [...maillagesEnMemoire, ...(fixe ?? []).flatMap((x) => maillagesPermanent(x.bytes))], step * K, (s) => {
    const u = s / (step * K);
    const a = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.floor(u))]);
    const b = /** @type {typeof profils[0]} */ (profils[Math.min(NS - 1, Math.floor(u) + 1)]);
    // La dernière travée peut être plus courte que les autres.
    const t = b.i > a.i ? Math.min(1, ((u - Math.floor(u)) * K) / (b.i - a.i)) : 0;
    return { rive: mix(a.hw, b.hw, t), bordure: mix(a.bordure, b.bordure, t) };
  });
  // Contrôle : chaussée continue sous les roues, largeur dessinée, rail au milieu (tools/maps/continuite.mjs).
  const continuite = continuiteChaussee(route, maillagesEnMemoire);
  const largeurs = resumerContinuite(continuite);
  const P = pentes(rail, Math.round(10 / step));
  const mesures = {
    longueur: length,
    points: N,
    troncons: chunks.length,
    trianglesMax: Math.max(...chunks.map((c) => c.triangles)),
    trianglesMoyens: Math.round(chunks.reduce((s, c) => s + c.triangles, 0) / chunks.length),
    trianglesLointain: farGlb.triangles,
    penteMax: Math.max(...P.map(Math.abs)),
    rayonMin: Math.min(...R),
    dentsDeScie: dentsDeScie(rail),
    ecartBord,
    talusMax,
    ecartAxe,
    ...(muraille ? { rempart: { ...muraille, deplacement: arr(crete?.deplacement ?? 0, 1), hauteur: [Math.min, Math.max].map((f) => arr(f(...profils.map((pr) => pr.y - Math.min(terY[at(pr.s, 0, 0)] ?? 0, terY[at(pr.s, 1, 0)] ?? 0))), 1)) } } : {}),
    terrainSurRoute: couverture.couverts.filter((c) => c.role === 'terrain').length,
    terrainReplie: replies,
    piecesEcartees,
    aireEcartee,
    aireEcarteeTunnel,
    zonesEcartees: [...zonesEcartees].filter(([, a]) => a >= 1).sort((x, y) => y[1] - x[1]).map(([k, a]) => `${k} m : ${a.toFixed(0)} m²`),
    terrainRefuse,
    solSurRoute: { points: solSurRoute.points, fautes: solSurRoute.fautes.length, ...resumerSolSurChaussee(solSurRoute.fautes) },
    sommetsTerrain: terX.length,
    zonesRefusees: [...zonesRefusees].sort((x, y) => x - y),
    chausseeCouverte: couverture.couverts.length,
    couverture: resumerCouverture(couverture.couverts),
    couverts: couverture.couverts,
    fautesChaussee: continuite.fautes,
    largeurs,
    virages: { passes: doux.passes, rayonAvant: doux.avant, rayonApres: doux.apres, ou: doux.ou + a0, deplacement: doux.deplacement },
    batiments: nbBatiments,
    batimentsRognes,
    batimentsEcartes,
    batimentsCaches,
    neons: bilanNeons,
    circuit: circuit?.bilan,
    genres,
    zonesRognees: [...zonesRognees].sort((x, y) => x - y),
    arbres: instances.reduce((s, x) => s + x.arbre.length / 5, 0),
    lampadaires: instances.reduce((s, x) => s + x.lampadaire.length / 5, 0),
    balises: instances.reduce((s, x) => s + x.balise.length / 5, 0),
    glissieres: glis.reduce((s, f) => s + f.filter(Boolean).length, 0) * step * K,
    ponts: sections.filter((s) => s.ground === 'pont').length,
    tunnels: sections.filter((s) => s.ground === 'tunnel').length,
    permanent: permanent ? { ...permanent.mesures, fichiers: fixe?.length, triangles: fixe?.reduce((s, x) => s + x.triangles, 0), poids: fixe?.reduce((s, x) => s + x.bytes.byteLength, 0) } : null,
    feux: instances.reduce((s, x) => s + x.feu.length / 5, 0),
    palmiers: instances.reduce((s, x) => s + x.palmier.length / 5, 0),
    /** Ce qu'OpenStreetMap a apporté à la carte (null sans enrichissement). */
    osm: osm
      ? {
          lampadairesOsm: lampesOsm,
          lampadairesSemes: lampesSemees,
          arbresOsm,
          arbresParcs,
          palmiers,
          feux: nbFeux,
          passages: nbPassages,
          commerces: nbCommerces,
          murs: Math.round(longueurMurs),
          glissieres: Math.round(glisOsm * step * K),
          sectionsAvecVitesse: sections.filter((s) => /** @type {any} */ (s).speed).length,
          longueurAvecVitesse: Math.round(sections.reduce((s, x) => s + (/** @type {any} */ (x).speed ? x.to - x.from : 0), 0)),
          batimentsEtages: etagesOsm,
          toitsEnPente,
          pistes: osm.pistes.length,
          ouvrages: sections.filter((s) => s.ground !== 'sol').length,
          ouvragesConfirmes,
        }
      : null,
  };
  return { route: { ...route, bords }, fichiers, mesures };
}

/** Cartes à fabriquer : dossiers de assets-src/maps/ qui ont carte.json. */
export function listeCartes(srcDir = SRC) {
  return existsSync(srcDir) ? readdirSync(srcDir).filter((d) => existsSync(join(srcDir, d, 'carte.json'))).sort() : [];
}

async function main() {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const ids = args.length > 0 ? args : listeCartes();
  if (ids.length === 0) {
    console.log('maps:build : aucune carte dans assets-src/maps/');
    return;
  }
  let failed = 0;
  for (const id of ids) {
    const started = Date.now();
    if (!existsSync(join(SRC, id, 'donnees.json'))) {
      console.log(`${id} : donnees.json absent, carte ignorée (npm run maps:fetch -- ${id})`);
      continue;
    }
    try {
      const { route, fichiers, mesures: m } = buildMap(id);
      const out = join(OUT, id);
      for (const dossier of ['chunks', 'permanent']) rmSync(join(out, dossier), { recursive: true, force: true });
      let poids = 0;
      for (const [nom, bytes] of fichiers) {
        mkdirSync(dirname(join(out, nom)), { recursive: true });
        writeFileSync(join(out, nom), bytes);
        poids += bytes.byteLength;
      }
      const texte = `${JSON.stringify(route)}\n`;
      writeFileSync(join(out, 'route.json'), texte);
      poids += texte.length;
      // Miniature du tracé pour le choix de la carte (menu « Sortie de nuit »), lue par l'app à la construction.
      writeFileSync(join(out, 'apercu.json'), `${JSON.stringify(apercu(route))}\n`);
      console.log(
        `${id} : ${(m.longueur / 1000).toFixed(2)} km · ${m.troncons} tronçons (triangles : ${m.trianglesMax.toLocaleString('fr-FR')} au plus, ${m.trianglesMoyens.toLocaleString('fr-FR')} en moyenne ; lointain ${m.trianglesLointain.toLocaleString('fr-FR')}) · ` +
          `${(poids / 1e6).toFixed(2)} Mo · ${((Date.now() - started) / 1000).toFixed(1)} s`,
      );
      console.log(
        `  pente ${(m.penteMax * 100).toFixed(1)} % au plus · rayon ${m.rayonMin.toFixed(0)} m au moins · dents de scie ${(m.dentsDeScie * 100).toFixed(1)} cm · ` +
          `bord chaussée-terrain ${m.ecartBord.toFixed(2)} m · talus ${m.talusMax.toFixed(1)} m au plus · axe-terrain nu ${m.ecartAxe.toFixed(1)} m · triangles de terrain découpés au bord de l'emprise : ${m.terrainRefuse}${m.zonesRefusees.length ? ` (vers ${m.zonesRefusees.slice(0, 12).join(', ')} m)` : ''} · replié contre une autre portion : ${m.terrainReplie} sommets · pièces écartées après découpe : ${m.piecesEcartees} (${m.aireEcartee.toFixed(0)} m², dont ${m.aireEcarteeTunnel.toFixed(0)} m² sous une voûte${m.zonesEcartees.length ? ` ; à ciel ouvert : ${m.zonesEcartees.slice(0, 6).join(', ')}` : ''})`,
      );
      const ss = m.solSurRoute;
      console.log(
        `  herbe au-dessus de la surface roulée (tunnels compris) : ${ss.fautes} points sur ${ss.points}` +
          (ss.fautes ? ` (chaussée ${ss.chaussee}, bas-côtés ${ss.bord} ; ${Object.entries(ss.parSol).map(([k, v]) => `${k} ${v}`).join(', ')} ; jusqu'à ${ss.dyMax.toFixed(2)} m ; vers ${ss.zones.slice(0, 16).join(', ')} m)` : ''),
      );
      console.log(
        `  chaussée couverte (hors tunnel) : ${m.chausseeCouverte} points` +
          (m.chausseeCouverte ? ` (${Object.entries(m.couverture.parRole).map(([k, v]) => `${k} ${v}`).join(', ')} ; jusqu'à ${m.couverture.dyMax.toFixed(2)} m ; vers ${m.couverture.zones.slice(0, 16).join(', ')} m)` : ''),
      );
      const lz = m.largeurs;
      console.log(
        `  chaussée sous les roues : ${m.fautesChaussee.length} fautes${m.fautesChaussee.length ? ` (${Object.entries(lz.zones).map(([k, v]) => `${k} vers ${v.slice(0, 8).join(', ')} m`).join(' ; ')})` : ''} · ` +
          `largeur dessinée ${lz.largeurMin.toFixed(1)} m au moins (à ${lz.largeurMinAt} m), ${lz.sous5} m sous 5 m, ${lz.sous6DeuxVoies} m sous 6 m à deux voies · ` +
          `rail-milieu ${lz.ecartMax.toFixed(2)} m au plus · section plus large que le dessin : ${lz.surDeclaree} m · virages adoucis en ${m.virages.passes} passes (rayon ${m.virages.rayonAvant.toFixed(1)} → ${m.virages.rayonApres.toFixed(1)} m, le plus serré vers ${m.virages.ou} m du début de l’axe ; rail déplacé de ${m.virages.deplacement.toFixed(1)} m au plus)`,
      );
      console.log(`  ${m.batiments} bâtiments (${m.batimentsRognes} rognés hors de l'emprise, ${m.batimentsEcartes} écartés ; façades : ${m.genres[1]} annexes, ${m.genres[2]} hangars, ${m.genres[4]} édifices) · ${m.arbres} arbres · ${m.palmiers} palmiers · ${m.lampadaires} lampadaires · ${m.feux} feux · ${m.balises} balises · ${Math.round(m.glissieres)} m de glissières · ${m.ponts} ponts · ${m.tunnels} tunnels`);
      if (m.permanent) console.log(`  décor permanent : ${m.batimentsCaches} immeubles jamais vus de la route non écrits · ${Object.entries(m.permanent).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
      if (m.circuit) console.log(`  circuit : ${m.circuit}`);
      if (m.rempart) console.log(`  rempart : ${Object.entries(m.rempart).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
      if (m.neons) console.log(`  néons : ${m.batimentsCaches} immeubles jamais vus de la route non écrits · ${Object.entries(m.neons).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
      if (m.osm) console.log(`  OpenStreetMap : ${Object.entries(m.osm).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
      console.log(`  → ${relative(ROOT, out)}/`);
    } catch (error) {
      failed += 1;
      console.error(`${id} : ${error instanceof Error ? (error.stack ?? error.message) : error}`);
    }
  }
  // Textures des matières du sol et du bâti, communes à toutes les cartes (tools/maps/matieres.mjs).
  const started = Date.now();
  const mat = await ecrireMatieres(join(OUT, SOL_DIR));
  console.log(`matières : ${mat.fichiers} textures · ${(mat.poids / 1e6).toFixed(2)} Mo · ${(mat.memoire / 1e6).toFixed(1)} Mo de mémoire graphique · ${((Date.now() - started) / 1000).toFixed(1)} s`);
  console.log(`  → ${relative(ROOT, join(OUT, SOL_DIR))}/`);
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
