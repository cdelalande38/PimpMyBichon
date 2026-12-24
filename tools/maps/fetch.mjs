// @ts-check
// Téléchargement des données d'une carte : lit assets-src/maps/<id>/carte.json, interroge le
// fournisseur qu'elle déclare (fournisseurs/<nom>.mjs), garde chaque réponse brute dans
// assets-src/maps/<id>/brut/ (jamais versionné, jamais redemandé) et écrit
// assets-src/maps/<id>/donnees.json : axe du parcours, tronçons d'origine, routes voisines, lacs,
// bâtiments, arbres candidats, relief du couloir et relief lointain, dans le repère de la carte
// (contrat : src/data/mapTypes.ts), avec les sources, leurs licences et la date.
//
//   node tools/maps/fetch.mjs <id>        npm run maps:fetch -- <id>
//
// Réseau : une requête à la fois, 300 ms entre deux (4 s vers Overpass), nom de client générique,
// aucun identifiant.
//
// Relief : la source que nomme carte.json (« relief », fournisseurs/relief.mjs ; l'IGN à défaut). Un
// relief qui manque arrête le téléchargement, sauf en mer (comblerRelief).
//
// OpenStreetMap : une carte dont le fournisseur est « osm » en tire tout (routes, bâtiments, eau, trait
// de côte, végétation), sauf le relief. Une carte de l'IGN qui le
// demande (carte.json : « osm »: true) est enrichie par OpenStreetMap (enrichirOsm) : la géométrie
// des routes, le bâti et le relief restent ceux de l'IGN. Enrichir seul une carte déjà téléchargée,
// sans redemander l'IGN :
//
//   node tools/maps/fetch.mjs <id> --osm   npm run maps:fetch -- <id> --osm

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAMBERT93, repereCarte } from './geo.mjs';
import { aire, boite, couperLigne, couperLigneEnMorceaux, dansPolygone, distanceEnMer, fermerSurBoite, hasard, indexPolyligne, raccorder, simplifier } from './geom2d.mjs';
import { creer as creerOsm, enAgglomeration, projectionLocale } from './fournisseurs/osm.mjs';
import { choisirRelief } from './fournisseurs/relief.mjs';
import { compter, empreinteNom, enrichir, normaliserNom } from './enrichissement.mjs';
import { chainerEtapes } from './trace.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SRC = join(ROOT, 'assets-src', 'maps');
const CLIENT = 'outil-cartes/1.0';
const PAUSE = 300;
/** Pause plus longue vers les services partagés (Overpass : quelques requêtes par minute au plus). */
const PAUSES = /** @type {Record<string, number>} */ ({ 'overpass-api.de': 4000, 'maps.mail.ru': 4000 });

/** Fournisseurs connus : le nom vient de carte.json. */
const FOURNISSEURS = {
  ign: () => import('./fournisseurs/ign.mjs'),
  osm: () => import('./fournisseurs/osm.mjs'),
};

/**
 * Interface commune des fournisseurs (celle de fournisseurs/ign.mjs ; OpenStreetMap y ajoute de quoi
 * demander l'altitude des routes et les routes du couloir).
 * @typedef {typeof import('./fournisseurs/ign.mjs').default & { altitudeRoutes?: boolean, routesCouloir?: typeof import('./fournisseurs/ign.mjs').default.routes }} Fournisseur
 */

/** @param {string} id */
export function lireCarte(id) {
  const file = join(SRC, id, 'carte.json');
  if (!existsSync(file)) throw new Error(`${relative(ROOT, file)} introuvable`);
  const carte = JSON.parse(readFileSync(file, 'utf8'));
  if (carte.id !== id) throw new Error(`${relative(ROOT, file)} : id « ${carte.id} » au lieu de « ${id} »`);
  return carte;
}

/**
 * Empreintes des noms de commerces vus dans les réponses (brut/noms-commerces.json, jamais versionné) :
 * le contrôle des cartes (check.mjs, nomsInterdits) vérifie qu'aucun n'arrive dans leurs fichiers.
 * @param {string} brut @param {string[]} noms
 */
export function noterNoms(brut, noms) {
  if (!noms.length) return;
  const f = join(brut, 'noms-commerces.json');
  const set = new Set(existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : []);
  for (const n of noms) {
    const k = normaliserNom(n);
    if (k.length >= 4) set.add(empreinteNom(k));
  }
  writeFileSync(f, `${JSON.stringify([...set].sort())}\n`);
}

/**
 * @typedef {object} OptionsLire
 * @property {(json: any) => { json: any, noms: string[] }} [filtre] réduit ou refuse (exception) la réponse avant qu'elle soit écrite
 * @property {string} [secours] même demande à un second service, après deux échecs du premier
 * @property {string} [corps] formulaire à envoyer (requête POST)
 * @property {'json' | 'texte' | 'binaire'} [format] json à défaut
 * @property {boolean} [absentPermis] une réponse 404 veut dire « rien ici » : gardée vide
 */

/**
 * Lecteur avec cache disque : une réponse par adresse, jamais redemandée. Un filtre peut réduire la
 * réponse avant qu'elle soit écrite (OpenStreetMap : ni nom de commerce, ni contact, ni adresse).
 * @param {string} brut
 */
export function lecteur(brut) {
  mkdirSync(brut, { recursive: true });
  let dernier = 0;
  const stats = { reseau: 0, cache: 0 };
  /** Services qui ont échoué deux fois de suite : laissés de côté jusqu'à la fin. @type {Set<string>} */
  const enPanne = new Set();
  return {
    stats,
    /** @param {string} url @param {OptionsLire} [o] */
    async lire(url, o = {}) {
      const ext = { json: 'json', texte: 'txt', binaire: 'bin' }[o.format ?? 'json'];
      const file = join(brut, `${createHash('sha1').update(o.corps ? `${url}\n${o.corps}` : url).digest('hex').slice(0, 20)}.${ext}`);
      const lireOctets = (/** @type {Buffer} */ b) => (o.format === 'binaire' ? b : o.format === 'texte' ? b.toString('utf8') : JSON.parse(b.toString('utf8')));
      if (existsSync(file)) {
        stats.cache += 1;
        return lireOctets(readFileSync(file));
      }
      let adresse = o.secours && enPanne.has(new URL(url).host) ? o.secours : url;
      for (let essai = 1; ; essai += 1) {
        const hote = new URL(adresse).host;
        const attente = dernier + (PAUSES[hote] ?? PAUSE) - Date.now();
        if (attente > 0) await new Promise((r) => setTimeout(r, attente));
        let encombre = false;
        try {
          const res = await fetch(adresse, { headers: { 'User-Agent': CLIENT, Accept: 'application/json, */*' }, ...(o.corps ? { method: 'POST', body: new URLSearchParams(o.corps) } : {}) });
          let octets = Buffer.from(await res.arrayBuffer());
          dernier = Date.now();
          encombre = [429, 502, 503, 504].includes(res.status);
          if (encombre) throw new Error(`HTTP ${res.status} : service encombré`);
          if (res.status === 404 && o.absentPermis) octets = Buffer.alloc(0);
          else if (!res.ok) throw new Error(`HTTP ${res.status} : ${octets.toString('utf8', 0, 200)}`);
          let lu;
          try {
            lu = lireOctets(octets);
          } catch {
            // Une page d'erreur rendue avec un code 200.
            throw new Error(`réponse qui n'est pas du JSON : ${octets.toString('utf8', 0, 80).replace(/\s+/g, ' ')}`);
          }
          if (o.filtre) {
            const f = o.filtre(lu);
            lu = f.json;
            noterNoms(brut, f.noms);
            writeFileSync(file, JSON.stringify(lu));
          } else writeFileSync(file, octets);
          stats.reseau += 1;
          if (stats.reseau % 25 === 0) process.stdout.write(`  … ${stats.reseau} requêtes\n`);
          return lu;
        } catch (error) {
          dernier = Date.now();
          const cause = `${hote} : ${error instanceof Error ? error.message : error}`;
          if (essai >= 2 && o.secours && adresse !== o.secours) {
            process.stdout.write(`  ${cause} ; je passe à ${new URL(o.secours).host}\n`);
            enPanne.add(hote);
            adresse = o.secours;
            essai = 0;
            continue;
          }
          if (essai >= (encombre ? 5 : 3)) throw new Error(cause, { cause: error });
          // Service encombré : attente doublée à chaque essai (30 s, 1 min, 2 min, 4 min).
          const pause = encombre ? 15 * 2 ** essai : 2 * essai;
          process.stdout.write(`  ${cause}, nouvel essai dans ${pause} s\n`);
          await new Promise((r) => setTimeout(r, pause * 1000));
        }
      }
    },
  };
}

/** Part d'un relief qui peut manquer à terre avant que le téléchargement s'arrête. */
const TROU_MAX = 0.05;

/** Rivage, en mètres : la source de relief et le trait de côte ne le placent pas au même endroit. */
const RIVAGE = 15;

/**
 * Relief sans donnée (NaN) : 0 en mer seulement. À terre, les trous sont remplis d'après leurs voisins et
 * annoncés, ou arrêtent le téléchargement au-delà de TROU_MAX. Modifie `z`.
 * @param {string} nom ce qu'on remplit, pour les messages
 * @param {number[]} z altitudes @param {Array<[number, number]>} noeuds colonne et ligne de chaque altitude
 * @param {((i: number, j: number) => boolean) | null} [enMer] un nœud est-il en mer (ou sur le rivage), quand la carte en a une
 * @returns {number} nœuds remplis à terre
 */
export function comblerRelief(nom, z, noeuds, enMer = null) {
  const rang = new Map(noeuds.map(([i, j], k) => [`${i},${j}`, k]));
  const voisins = (/** @type {number} */ k) => {
    const [i, j] = /** @type {[number, number]} */ (noeuds[k]);
    return [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => rang.get(`${i + a},${j + b}`))).filter((q) => q !== undefined && q !== k);
  };
  /** @type {number[]} */
  const trous = [];
  z.forEach((v, k) => {
    if (!Number.isNaN(v)) return;
    if (enMer?.(...(/** @type {[number, number]} */ (noeuds[k])))) z[k] = 0;
    else trous.push(k);
  });
  if (!trous.length) return 0;
  const part = `${trous.length} points sur ${z.length} sans altitude à terre (${((100 * trous.length) / z.length).toFixed(1)} %)`;
  if (trous.length > z.length * TROU_MAX)
    throw new Error(`${nom} : ${part}. La source de relief ne couvre pas ce lieu : choisis-en une autre dans carte.json (« relief » : japon, etats-unis, monde, ign, ou plat en dernier recours), réduis « marge », ou déclare « mer » si c'est de l'eau`);
  // De proche en proche depuis le bord, puis adouci : la surface la plus tendue entre les voisins connus.
  const reste = new Set(trous);
  const moyenne = (/** @type {number} */ k) => {
    const v = voisins(k).map((q) => z[q ?? 0] ?? NaN).filter((x) => !Number.isNaN(x));
    return v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN;
  };
  while (reste.size) {
    const couche = [...reste].map((k) => /** @type {[number, number]} */ ([k, moyenne(k)])).filter(([, v]) => !Number.isNaN(v));
    if (!couche.length) throw new Error(`${nom} : ${part}, sans aucun voisin connu`);
    for (const [k, v] of couche) {
      z[k] = v;
      reste.delete(k);
    }
  }
  for (let passe = 0; passe < 100; passe += 1) for (const k of trous) z[k] = moyenne(k);
  console.log(`  attention, ${nom} : ${part}, remplis d'après leurs voisins`);
  return trous.length;
}

/** @param {number} v @param {number} [n] */
const arr = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;

/**
 * @param {string} id
 */
export async function fetchMap(id) {
  const carte = lireCarte(id);
  const charge = FOURNISSEURS[/** @type {keyof typeof FOURNISSEURS} */ (carte.fournisseur)];
  if (!charge) throw new Error(`fournisseur « ${carte.fournisseur} » inconnu (connus : ${Object.keys(FOURNISSEURS).join(', ')})`);
  const e = carte.emprise;
  /** @type {[number, number, number, number]} */
  const emprise = [e.lonMin, e.latMin, e.lonMax, e.latMax];
  const mod = /** @type {any} */ (await charge());
  // OpenStreetMap seul : fournisseur lié à une projection locale, centrée sur l'emprise.
  /** @type {Fournisseur} */
  const fournisseur = carte.fournisseur === 'osm' ? mod.creer(projectionLocale(emprise)) : mod.default;
  const proj = fournisseur.projection;
  const ctx = lecteur(join(SRC, id, 'brut'));
  const relief = choisirRelief(carte);
  // Altitudes déjà connues, point par point (brut/altitudes-<source>.json) : un parcours retouché ne
  // redemande que les points nouveaux, même si les lots de requêtes ne tombent plus pareil.
  const fichierPoints = join(SRC, id, 'brut', `altitudes-${relief.nom}.json`);
  /** @type {Record<string, number | null>} */
  const connus = existsSync(fichierPoints) ? JSON.parse(readFileSync(fichierPoints, 'utf8')) : {};
  /** Altitudes, NaN sans donnée. @param {Array<[number, number]>} pts @param {number} pasPts mètres entre deux points voisins */
  const altitudes = async (pts, pasPts) => {
    if (relief.tuiles) return relief.altitudes(ctx, pts, pasPts);
    const cle = (/** @type {[number, number]} */ p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`;
    const vus = new Set();
    const manquants = pts.filter((p) => {
      const k = cle(p);
      if (k in connus || vus.has(k)) return false;
      vus.add(k);
      return true;
    });
    if (manquants.length) {
      const z = await relief.altitudes(ctx, manquants, pasPts);
      manquants.forEach((p, i) => (connus[cle(p)] = z[i] ?? NaN));
      writeFileSync(fichierPoints, JSON.stringify(connus));
    }
    return pts.map((p) => connus[cle(p)] ?? NaN);
  };

  // L'itinéraire : une route numérotée de son départ à son arrivée (forme historique de carte.json :
  // route, depart, arrivee), ou des étapes reliées par le plus court chemin, sur des routes
  // numérotées données ou sur toutes les rues carrossables de l'emprise, éventuellement en boucle.
  const it = carte.itineraire ?? { routes: [carte.route], etapes: [carte.depart, carte.arrivee] };

  // 1. Contrôle de la projection locale contre le service.
  const verif = await fournisseur.verifierProjection(ctx, emprise, it.routes?.[0]);
  console.log(`projection : écart ${verif.ecart.toFixed(3)} m sur ${verif.points} points`);
  if (verif.ecart > 0.5) throw new Error(`projection : écart de ${verif.ecart.toFixed(2)} m, conversion fausse`);

  const dl = carte.couloir.demiLargeur;
  const pas = carte.couloir.pasRelief;

  // 2. Le réseau, puis le parcours chaîné d'étape en étape.
  /** @type {any[]} */
  let aretes = [];
  if (it.routes?.length) for (const n of it.routes) aretes.push(...(await fournisseur.routeNumerotee(ctx, emprise, n)));
  else aretes = await /** @type {any} « aussi » : OpenStreetMap seulement */ (fournisseur).routes(ctx, emprise, it.aussi);
  // Un passage qui n'est pas une rue (une place piétonne, le chemin de ronde d'une muraille) : sa ligne, donnée en longitude et latitude.
  for (const [k, l] of (it.liaisons ?? []).entries())
    aretes.push({ id: `liaison-${k}`, points: l.points.map((/** @type {[number, number]} */ q) => [...proj.forward(q[0], q[1]), -1000]), numero: '', nom: l.nom, importance: 6, nature: 'pedestrian', largeur: null, voies: null, sol: 'sol', couche: 0, urbain: true, sens: 'double', vitesse: null });
  /** @type {Array<{ p: number[], par?: string[] }>} */
  const etapes = it.etapes.map((/** @type {any} */ e, /** @type {number} */ k) => ({ p: pointEtape(e, aretes, proj, k), par: e.par }));
  const ch = chainerEtapes(aretes, etapes, { boucle: Boolean(it.boucle), sensIgnore: Boolean(it.sensIgnore), penalite: it.penalite });
  if (ch.demiTours.length) console.log(`  attention : demi-tours à ${ch.demiTours.join(', ')} m (étape mal placée ?)`);
  // Routes sans altitude (OpenStreetMap) : celle du terrain, demandée à la source de relief.
  if (fournisseur.altitudeRoutes === false) {
    // Une longue ligne droite n'a que ses deux bouts : un point tous les 20 m au plus, pour suivre ses bosses.
    if (relief.nom !== 'plat') Object.assign(ch, serrer(ch.points, ch.rang, 20));
    const z = await altitudes(ch.points.map((p) => proj.inverse(p[0] ?? 0, p[1] ?? 0)), pas);
    poserAltitudes(ch, z);
  }
  // Altitude inconnue (−1 000 dans la BD TOPO, quais et bretelles) : interpolée le long du parcours
  // entre les sommets connus les plus proches.
  const inconnus = altitudesManquantes(ch.points);
  if (inconnus) console.log(`  ${inconnus} sommets sans altitude, interpolés`);
  const p0 = /** @type {number[]} */ (ch.points[0]);
  const rep = repereCarte(proj, [p0[0] ?? 0, p0[1] ?? 0, p0[2] ?? 0]);
  const axe = ch.points.map((p) => rep.versCarte(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0));
  console.log(`${it.routes?.join(' + ') || 'rues de l’emprise'} : ${aretes.length} tronçons dans l'emprise, parcours de ${(ch.longueur / 1000).toFixed(2)} km en ${ch.troncons.length} tronçons${it.boucle ? ', en boucle' : ''}`);
  console.log(`  ${resumeRues(ch.troncons)}`);
  const index = indexPolyligne(axe, { ix: 0, iz: 2, cellule: 100 });

  // 3. Emprises de requête le long du couloir (une tous les 1,5 km), en longitude et latitude.
  const tuiles = tuilesCouloir(axe, dl, rep, proj);
  console.log(`couloir : ${tuiles.length} emprises de requête`);

  /** @template T @param {T[]} liste @param {(t: T) => string} cleDe */
  const uniques = (liste, cleDe) => {
    const vus = new Set();
    return liste.filter((t) => {
      const k = cleDe(t);
      if (vus.has(k)) return false;
      vus.add(k);
      return true;
    });
  };
  /** @param {number[]} p projeté → [X, Z] */
  const plan = (p) => {
    const c = rep.versCarte(p[0] ?? 0, p[1] ?? 0, 0);
    return [arr(c[0], 1), arr(c[2], 1)];
  };

  const routesBrutes = [];
  const batBruts = [];
  const zonesBrutes = [];
  const haiesBrutes = [];
  for (const t of tuiles) {
    routesBrutes.push(...(await (fournisseur.routesCouloir ?? fournisseur.routes)(ctx, t)));
    batBruts.push(...(await fournisseur.batiments(ctx, t)));
    const v = await fournisseur.vegetation(ctx, t);
    zonesBrutes.push(...v.zones);
    haiesBrutes.push(...v.haies);
  }
  const eauxBrutes = await fournisseur.eaux(ctx, emprise);

  // 4. Routes voisines : hors parcours, parties à moins de dl + 20 m de l'axe.
  const surParcours = new Set(ch.troncons.map((t) => t.id));
  /** @type {Array<{ largeur: number, importance: number, points: number[] }>} */
  const voisines = [];
  for (const r of uniques(routesBrutes, (r) => `${r.id}|${r.points.length}|${r.points[0]}`)) {
    if (surParcours.has(r.id) || r.sol === 'tunnel') continue;
    /** @type {number[][]} */
    let run = [];
    const flush = () => {
      if (run.length >= 2) voisines.push({ largeur: r.largeur ?? (r.importance <= 3 ? 6 : r.importance === 4 ? 5 : 4), importance: r.importance, points: run.flat() });
      run = [];
    };
    for (const p of r.points) {
      const c = rep.versCarte(p[0] ?? 0, p[1] ?? 0, (p[2] ?? -1000) < -900 ? (p0[2] ?? 0) : (p[2] ?? 0));
      if (index.proche(c[0], c[2], dl + 20).d <= dl + 20) run.push([arr(c[0], 1), arr(c[1], 2), arr(c[2], 1)]);
      else flush();
    }
    flush();
  }

  // OpenStreetMap ne dit pas où commence la ville : le bâti le dit.
  const batUniques = uniques(batBruts, (b) => `${b.id}|${b.anneau.length}`);
  if (carte.fournisseur === 'osm') for (const t of ch.troncons) t.urbain &&= enAgglomeration(t.points, batUniques);

  // 5. Bâtiments du couloir.
  const batiments = [];
  for (const b of batUniques) {
    let anneau = b.anneau.map(plan);
    if (!anneau.some((p) => index.proche(p[0] ?? 0, p[1] ?? 0, dl + 10).d <= dl + 10)) continue;
    const f = /** @type {number[]} */ (anneau[0]);
    const l = /** @type {number[]} */ (anneau[anneau.length - 1]);
    if (f[0] === l[0] && f[1] === l[1]) anneau = anneau.slice(0, -1);
    anneau = simplifier([...anneau, /** @type {number[]} */ (anneau[0])], 0.3).slice(0, -1);
    if (anneau.length < 3) continue;
    batiments.push({
      h: b.hauteur !== null ? arr(b.hauteur, 1) : null,
      e: b.etages,
      z: b.zSol !== null ? arr(b.zSol - (p0[2] ?? 0), 2) : null,
      n: b.nature,
      u: b.usage,
      a: anneau.flat(),
    });
  }

  // Ville au-delà du couloir : les toits de l'horizon (carte.json, « couloir.horizon », m).
  const horizon = carte.couloir.horizon ? batimentsHorizon(batUniques, plan, (x, z) => index.proche(x, z, carte.couloir.horizon).d, [dl + 10, carte.couloir.horizon], p0[2] ?? 0) : null;

  // 6. Lacs et plans d'eau à moins de 3 km du parcours (et non des bassins de quelques mètres) ;
  //    leur altitude vient du relief (le terrain nu est plat sur l'eau), plus bas.
  const lacs = [];
  for (const l of uniques(eauxBrutes, (l) => `${l.id}|${l.anneaux[0]?.length}`)) {
    const anneaux = l.anneaux.map((a) => simplifier(a.map(plan), 1)).filter((a) => a.length >= 4);
    if (anneaux.length === 0) continue;
    const bx = boite(anneaux);
    if ((bx[2] - bx[0]) * (bx[3] - bx[1]) < 400) continue;
    if (!anneaux[0]?.some((p) => index.proche(p[0] ?? 0, p[1] ?? 0, 3000).d <= 3000)) continue;
    lacs.push({ nom: l.nom, nature: l.nature, y: l.altitude === null ? NaN : arr(l.altitude - (p0[2] ?? 0), 2), anneaux, b: bx });
  }

  // 7. Arbres candidats : grille de 7 m tirée au hasard (déterministe) dans la végétation du couloir,
  //    et un arbre tous les 4 à 9 m le long des haies (build.mjs les déplace et les éclaircit).
  //    Code : 0 feuillus, 1 conifères, 2 mixte et autres.
  const zones = uniques(zonesBrutes, (z) => `${z.id}|${z.anneaux[0]?.length}`)
    .filter((z) => !/vigne/i.test(z.nature))
    .map((z) => {
      const anneaux = z.anneaux.map((a) => a.map(plan));
      return { anneaux, b: boite(anneaux), t: /conif/i.test(z.nature) ? 1 : /feuill|peupl|verger/i.test(z.nature) ? 0 : 2 };
    });
  const arbres = [];
  const bx = boite([axe.map((p) => [p[0] ?? 0, p[2] ?? 0])]);
  const G = 7;
  for (let gz = Math.floor((bx[1] - dl) / G); gz <= Math.ceil((bx[3] + dl) / G); gz += 1)
    for (let gx = Math.floor((bx[0] - dl) / G); gx <= Math.ceil((bx[2] + dl) / G); gx += 1) {
      const x = (gx + hasard(gx, gz)) * G;
      const z = (gz + hasard(gz + 7919, gx)) * G;
      if (index.proche(x, z, dl).d > dl) continue;
      const zone = zones.find((zn) => x >= zn.b[0] && x <= zn.b[2] && z >= zn.b[1] && z <= zn.b[3] && dansPolygone(x, z, zn.anneaux));
      if (zone) arbres.push(arr(x, 1), arr(z, 1), zone.t);
    }
  for (const h of uniques(haiesBrutes, (h) => `${h.id}|${h.points.length}`)) {
    const pts = h.points.map(plan);
    let reste = 0;
    for (let i = 1; i < pts.length; i += 1) {
      const a = /** @type {number[]} */ (pts[i - 1]);
      const b = /** @type {number[]} */ (pts[i]);
      const L = Math.hypot((b[0] ?? 0) - (a[0] ?? 0), (b[1] ?? 0) - (a[1] ?? 0));
      // Espacement tiré entre 4 et 9 m : une haie n'est pas une rangée d'alignement.
      let t = reste;
      while (t < L) {
        const x = (a[0] ?? 0) + (((b[0] ?? 0) - (a[0] ?? 0)) * t) / L;
        const z = (a[1] ?? 0) + (((b[1] ?? 0) - (a[1] ?? 0)) * t) / L;
        if (index.proche(x, z, dl).d <= dl) arbres.push(arr(x, 1), arr(z, 1), 0);
        t += 4 + 5 * hasard(Math.round(x * 10), Math.round(z * 10));
      }
      reste = t - L;
    }
  }

  // 8. La mer, si la carte en a une : trait de côte raccordé, coupé à l'emprise et refermé par le
  //     large (des deux anneaux possibles, celui où le parcours ne passe pas). Altitude 0.
  /** En mer ou sur le rivage ; null hors de l'emprise, où ce trait de côte s'arrête. @type {((x: number, z: number) => boolean | null) | null} */
  let merEmprise = null;
  if (carte.mer) {
    const lignesCote = (await fournisseur.cote(ctx, emprise)).map((/** @type {{ points: number[][] }} */ l) => l.points.map(plan));
    const coins = [
      [emprise[0], emprise[1]],
      [emprise[2], emprise[1]],
      [emprise[2], emprise[3]],
      [emprise[0], emprise[3]],
    ].map(([lon, lat]) => plan(proj.forward(lon ?? 0, lat ?? 0)));
    const xs = coins.map((c) => c[0] ?? 0);
    const zs = coins.map((c) => c[1] ?? 0);
    // Rectangle inscrit dans l'emprise (le repère de la carte est tourné de la convergence des méridiens).
    /** @type {[number, number, number, number]} */
    const r = [Math.max(xs[0] ?? 0, xs[3] ?? 0), Math.max(zs[2] ?? 0, zs[3] ?? 0), Math.min(xs[1] ?? 0, xs[2] ?? 0), Math.min(zs[0] ?? 0, zs[1] ?? 0)];
    // Le plus long trait de côte, ou celui qui passe le plus près d'un point en mer donné par la carte
    // (« mer »: { « pres »: { lon, lat } }) : une île barrière a une côte de chaque bord.
    const raccordees = raccorder(lignesCote, 1);
    const pres = carte.mer?.pres ? plan(proj.forward(carte.mer.pres.lon, carte.mer.pres.lat)) : null;
    const loin = (/** @type {number[][]} */ l) => (pres ? Math.min(...l.map((p) => Math.hypot((p[0] ?? 0) - (pres[0] ?? 0), (p[1] ?? 0) - (pres[1] ?? 0)))) : 0);
    const cote = pres
      ? ([...raccordees.flatMap((l) => couperLigneEnMorceaux(l, r)).filter((l) => l.length >= 2)].sort((a, b) => loin(a) - loin(b))[0] ?? [])
      : couperLigne(raccordees[0] ?? [], r);
    if (cote.length < 2) throw new Error('mer : aucun trait de côte dans l’emprise');
    const dedans = (/** @type {number[][]} */ an) => axe.filter((p, i) => i % 10 === 0 && dansPolygone(p[0] ?? 0, p[2] ?? 0, [an])).length;
    const [a1, a2] = fermerSurBoite(cote, r);
    const mer = simplifier([...(dedans(a1) <= dedans(a2) ? a1 : a2)], 1);
    const rivage = indexPolyligne(cote, { ix: 0, iz: 1, cellule: 100 });
    merEmprise = (x, z) => (x < r[0] || x > r[2] || z < r[1] || z > r[3] ? null : dansPolygone(x, z, [mer]) || rivage.proche(x, z, RIVAGE).d <= RIVAGE);
    lacs.push({ nom: 'La mer', nature: 'Mer', y: arr(0 - (p0[2] ?? 0), 2), anneaux: [mer], b: boite([mer]) });
    console.log(`mer : trait de côte de ${cote.length} sommets, ${(Math.abs(aire(mer)) / 1e6).toFixed(2)} km² dans l’emprise`);
  }

  // 9. Relief du couloir : grille de `pas` mètres dans le repère de la carte, limitée aux nœuds à
  //    moins de dl + 2 pas de l'axe, rangée par lignes en suites continues.
  const gx0 = Math.floor((bx[0] - dl - 2 * pas) / pas);
  const gx1 = Math.ceil((bx[2] + dl + 2 * pas) / pas);
  const gz0 = Math.floor((bx[1] - dl - 2 * pas) / pas);
  const gz1 = Math.ceil((bx[3] + dl + 2 * pas) / pas);
  /** @type {Array<[number, number, number]>} ligne, colonne de début, longueur */
  const suites = [];
  /** @type {Array<[number, number]>} */
  const ptsCouloir = [];
  for (let j = gz0; j <= gz1; j += 1) {
    /** @type {number | null} */
    let debut = null;
    for (let i = gx0; i <= gx1 + 1; i += 1) {
      const dedans = i <= gx1 && index.proche(i * pas, j * pas, dl + 2 * pas).d <= dl + 2 * pas;
      if (dedans) {
        if (debut === null) debut = i;
        ptsCouloir.push(proj.inverse(...rep.versProjete(i * pas, j * pas)));
      } else if (debut !== null) {
        suites.push([j, debut, i - debut]);
        debut = null;
      }
    }
  }
  console.log(`relief du couloir : ${ptsCouloir.length} points`);
  const zCouloir = await altitudes(ptsCouloir, pas);
  // Hors de l'emprise, un point sans donnée est en mer ou dans un pays que la source ne couvre pas : seul le
  // trait de côte d'OpenStreetMap, connu partout, le dit. Demandé une fois, et seulement s'il en faut un.
  /** @type {number[][][] | null} */
  let cotesLarge = null;
  const cotesDuLointain = async () => {
    const m = Math.max(carte.lointain.proche.marge + carte.lointain.proche.pas, carte.lointain.loin.marge + carte.lointain.loin.pas);
    const c = [bx[0] - m, bx[2] + m].flatMap((x) => [bx[1] - m, bx[3] + m].map((z) => proj.inverse(...rep.versProjete(x, z))));
    const lignes = await creerOsm(proj).cote(ctx, [Math.min(...c.map((p) => p[0])), Math.min(...c.map((p) => p[1])), Math.max(...c.map((p) => p[0])), Math.max(...c.map((p) => p[1]))]);
    return lignes.map((/** @type {{ points: number[][] }} */ l) => l.points.map(plan));
  };
  /** @param {string} nom @param {number[]} z @param {Array<[number, number]>} noeuds @param {number} p */
  const combler = async (nom, z, noeuds, p) => {
    const auLarge = merEmprise && z.some((v, k) => Number.isNaN(v) && merEmprise?.((noeuds[k]?.[0] ?? 0) * p, (noeuds[k]?.[1] ?? 0) * p) === null);
    if (auLarge) cotesLarge ??= await cotesDuLointain();
    comblerRelief(nom, z, noeuds, merEmprise && ((i, j) => merEmprise?.(i * p, j * p) ?? distanceEnMer(i * p, j * p, cotesLarge ?? []) > -RIVAGE));
  };
  await combler('relief du couloir', zCouloir, suites.flatMap(([j, i0, n]) => Array.from({ length: n }, (_, t) => /** @type {[number, number]} */ ([i0 + t, j]))), pas);

  // 10. Relief lointain : deux grilles régulières (proche, fine ; loin, large) autour du parcours.
  /** @param {{ pas: number, marge: number }} g */
  const grille = async (g) => {
    const i0 = Math.floor((bx[0] - g.marge) / g.pas);
    const i1 = Math.ceil((bx[2] + g.marge) / g.pas);
    const j0 = Math.floor((bx[1] - g.marge) / g.pas);
    const j1 = Math.ceil((bx[3] + g.marge) / g.pas);
    /** @type {Array<[number, number]>} */
    const noeuds = [];
    for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) noeuds.push(/** @type {[number, number]} */ ([i, j]));
    const z = await altitudes(noeuds.map(([i, j]) => proj.inverse(...rep.versProjete(i * g.pas, j * g.pas))), g.pas);
    await combler(`relief lointain (pas de ${g.pas} m)`, z, noeuds, g.pas);
    return { pas: g.pas, i0, j0, nx: i1 - i0 + 1, nz: j1 - j0 + 1, dm: z.map((v) => Math.round((v - (p0[2] ?? 0)) * 10)) };
  };
  const lointainProche = await grille(carte.lointain.proche);
  const lointainLoin = await grille(carte.lointain.loin);

  // Altitude des plans d'eau : médiane des nœuds des grilles de relief tombant dans l'eau ; à défaut,
  // quelques points demandés au centre de l'emprise du plan d'eau.
  for (const l of lacs) {
    if (!Number.isNaN(l.y)) continue;
    /** @type {number[]} */
    const vals = [];
    let k = 0;
    for (const [j, i0, n] of suites)
      for (let t = 0; t < n; t += 1, k += 1) {
        const x = (i0 + t) * pas;
        const z = j * pas;
        if (x >= l.b[0] && x <= l.b[2] && z >= l.b[1] && z <= l.b[3] && dansPolygone(x, z, l.anneaux)) vals.push((zCouloir[k] ?? 0) - (p0[2] ?? 0));
      }
    const g = lointainProche;
    for (let j = 0; j < g.nz; j += 1)
      for (let i = 0; i < g.nx; i += 1) {
        const x = (g.i0 + i) * g.pas;
        const z = (g.j0 + j) * g.pas;
        if (x >= l.b[0] && x <= l.b[2] && z >= l.b[1] && z <= l.b[3] && dansPolygone(x, z, l.anneaux)) vals.push((g.dm[j * g.nx + i] ?? 0) / 10);
      }
    if (vals.length < 3) {
      /** @type {Array<[number, number]>} */
      const pts = [];
      for (let a = 1; a <= 5; a += 1)
        for (let b = 1; b <= 5; b += 1) {
          const x = l.b[0] + ((l.b[2] - l.b[0]) * a) / 6;
          const z = l.b[1] + ((l.b[3] - l.b[1]) * b) / 6;
          if (dansPolygone(x, z, l.anneaux)) pts.push(proj.inverse(...rep.versProjete(x, z)));
        }
      for (const v of await altitudes(pts, pas)) if (!Number.isNaN(v)) vals.push(v - (p0[2] ?? 0));
    }
    vals.sort((a, b) => a - b);
    l.y = arr(vals[Math.floor(vals.length / 2)] ?? 0, 2);
  }
  const lacsSortie = lacs.map((l) => ({ nom: l.nom, nature: l.nature, y: l.y, anneaux: l.anneaux.map((a) => a.flat()) }));

  const date = new Date().toISOString().slice(0, 7);
  const donnees = {
    format: 'pmb-carte-donnees',
    version: 1,
    id,
    fournisseur: fournisseur.nom,
    date,
    sources: [...fournisseur.credits(date), ...relief.credits(date)],
    repere: {
      note: 'mètres ; X vers l’est, Y vers le haut, Z vers le sud ; origine au départ du parcours, à son altitude',
      origineProjetee: [arr(p0[0] ?? 0, 2), arr(p0[1] ?? 0, 2)],
      altitude: arr(p0[2] ?? 0, 2),
      echelle: arr(rep.k, 8),
      verificationProjection: arr(verif.ecart, 3),
    },
    axe: {
      points: axe.flatMap((p) => [arr(p[0], 2), arr(p[1], 2), arr(p[2], 2)]),
      rang: ch.rang,
      // Piste fermée : ses virages portent des noms de course, parfois celui d'une personne ; la fabrication s'en passe.
      troncons: ch.troncons.map((t) => ({ largeur: t.largeur, voies: t.voies, sol: t.sol, urbain: t.urbain, nature: t.nature, importance: t.importance, nom: (t.nature !== 'raceway' && t.nom) || undefined, vitesse: /** @type {any} */ (t).vitesse ?? undefined })),
      etapes: etapes.map((e) => {
        const c = rep.versCarte(e.p[0] ?? 0, e.p[1] ?? 0, 0);
        return [arr(c[0], 1), arr(c[2], 1)];
      }),
      boucle: Boolean(it.boucle),
    },
    voisines,
    lacs: lacsSortie,
    batiments,
    ...(horizon ? { horizon } : {}),
    arbres,
    couloir: { pas, suites, dm: zCouloir.map((v) => Math.round((v - (p0[2] ?? 0)) * 10)) },
    lointain: { proche: lointainProche, loin: lointainLoin },
  };
  // OpenStreetMap : toujours pour une carte d'OpenStreetMap seul, sur demande pour une carte de l'IGN.
  if (carte.fournisseur === 'osm' || carte.osm) {
    const osm = carte.fournisseur === 'osm' ? /** @type {ReturnType<typeof creerOsm>} */ (/** @type {unknown} */ (fournisseur)) : creerOsm(proj);
    /** @type {any} */ (donnees).osm = await enrichir(osm, ctx, tuiles, rep, axe, dl, donnees.batiments);
    console.log(`OpenStreetMap : ${JSON.stringify(compter(/** @type {any} */ (donnees).osm))}`);
    if (carte.fournisseur !== 'osm') donnees.sources.push(...osm.creditsEnrichissement(date));
  } else if (cotesLarge) donnees.sources.push({ source: '© les contributeurs d’OpenStreetMap (trait de côte)', licence: 'ODbL 1.0', date });
  const out = join(SRC, id, 'donnees.json');
  const texte = `${JSON.stringify(donnees)}\n`;
  writeFileSync(out, texte);
  console.log(
    `${id} : ${batiments.length} bâtiments, ${lacs.length} plans d'eau (${lacs.map((l) => `${l.nom || '?'} ${(l.y + (p0[2] ?? 0)).toFixed(1)} m`).join(', ')}), ${voisines.length} routes voisines, ` +
      `${arbres.length / 3} arbres candidats · ${(texte.length / 1e6).toFixed(2)} Mo · réseau ${ctx.stats.reseau} requêtes, cache ${ctx.stats.cache}`,
  );
  console.log(`  → ${relative(ROOT, out)}`);
}

/**
 * Bâtiments entre deux distances du parcours, réduits à ce qui se voit de loin : hauteur, pied, contour à 2,5 m près.
 * @param {Array<{ anneau: number[][], hauteur: number | null, zSol: number | null }>} batiments
 * @param {(p: number[]) => number[]} plan @param {(x: number, z: number) => number} distance
 * @param {[number, number]} bornes m @param {number} alt altitude de l'origine
 */
export function batimentsHorizon(batiments, plan, distance, [pres, loin], alt) {
  /** @type {Array<{ h: number, z: number, a: number[] }>} */
  const out = [];
  for (const b of batiments) {
    if (b.zSol === null || (b.hauteur ?? 0) < 6) continue;
    const an = simplifier(b.anneau.map(plan), 2.5).slice(0, -1).map((p) => p.map((v) => Math.round(v)));
    const d = Math.min(...an.map((p) => distance(p[0] ?? 0, p[1] ?? 0)));
    if (an.length < 3 || Math.abs(aire(an)) < 60 || d <= pres || d > loin) continue;
    out.push({ h: arr(b.hauteur ?? 6, 1), z: arr(b.zSol - alt, 1), a: an.flat() });
  }
  // Ordre propre aux données, pas à celui des réponses.
  return out.sort((p, q) => (p.a[0] ?? 0) - (q.a[0] ?? 0) || (p.a[1] ?? 0) - (q.a[1] ?? 0));
}

/**
 * Emprises de requête le long du couloir : une tous les 1,5 km de parcours, élargie de la demi-largeur
 * du couloir et de 40 m, en longitude et latitude.
 * @param {number[][]} axe [x, y, z] dans le repère de la carte @param {number} dl
 * @param {{ versProjete: (X: number, Z: number) => [number, number] }} rep
 * @param {{ inverse: (x: number, y: number) => [number, number] }} proj
 */
export function tuilesCouloir(axe, dl, rep, proj) {
  /** @type {Array<[number, number, number, number]>} */
  const tuiles = [];
  for (let i0 = 0; i0 < axe.length - 1; ) {
    let L = 0;
    let i1 = i0;
    while (i1 < axe.length - 1 && L < 1500) {
      const a = /** @type {number[]} */ (axe[i1]);
      const b = /** @type {number[]} */ (axe[i1 + 1]);
      L += Math.hypot((b[0] ?? 0) - (a[0] ?? 0), (b[2] ?? 0) - (a[2] ?? 0));
      i1 += 1;
    }
    const seg = axe.slice(i0, i1 + 1);
    const m = dl + 40;
    const xs = seg.map((p) => p[0] ?? 0);
    const zs = seg.map((p) => p[2] ?? 0);
    const coins = [
      [Math.min(...xs) - m, Math.min(...zs) - m],
      [Math.max(...xs) + m, Math.max(...zs) + m],
      [Math.min(...xs) - m, Math.max(...zs) + m],
      [Math.max(...xs) + m, Math.min(...zs) - m],
    ].map(([X, Z]) => proj.inverse(...rep.versProjete(X ?? 0, Z ?? 0)));
    tuiles.push([Math.min(...coins.map((c) => c[0])), Math.min(...coins.map((c) => c[1])), Math.max(...coins.map((c) => c[0])), Math.max(...coins.map((c) => c[1]))]);
    i0 = i1;
  }
  return tuiles;
}

/**
 * Enrichit par OpenStreetMap une carte déjà téléchargée (donnees.json), sans redemander l'IGN : les
 * emprises de requête sont refaites depuis l'axe et le repère enregistrés.
 * @param {string} id
 */
export async function enrichirOsm(id) {
  const carte = lireCarte(id);
  const file = join(SRC, id, 'donnees.json');
  const d = JSON.parse(readFileSync(file, 'utf8'));
  const e = carte.emprise;
  const proj = d.fournisseur === 'osm' ? projectionLocale([e.lonMin, e.latMin, e.lonMax, e.latMax]) : LAMBERT93;
  const rep = repereCarte(proj, [d.repere.origineProjetee[0], d.repere.origineProjetee[1], d.repere.altitude]);
  if (Math.abs(rep.k - d.repere.echelle) > 1e-6) throw new Error(`${id} : repère incohérent (échelle ${rep.k} au lieu de ${d.repere.echelle})`);
  /** @type {number[][]} */
  const axe = [];
  for (let i = 0; i < d.axe.points.length; i += 3) axe.push([d.axe.points[i], d.axe.points[i + 1], d.axe.points[i + 2]]);
  const dl = carte.couloir.demiLargeur;
  const tuiles = tuilesCouloir(axe, dl, rep, proj);
  const ctx = lecteur(join(SRC, id, 'brut'));
  const osm = creerOsm(proj);
  const date = new Date().toISOString().slice(0, 7);
  d.osm = await enrichir(osm, ctx, tuiles, rep, axe, dl, d.batiments);
  d.sources = d.sources.filter((/** @type {{ source: string }} */ s) => !/OpenStreetMap/.test(s.source));
  d.sources.push(...(d.fournisseur === 'osm' ? osm.credits(date) : osm.creditsEnrichissement(date)));
  const texte = `${JSON.stringify(d)}\n`;
  writeFileSync(file, texte);
  console.log(`${id} : OpenStreetMap ${JSON.stringify(compter(d.osm))} · ${(texte.length / 1e6).toFixed(2)} Mo · réseau ${ctx.stats.reseau} requêtes, cache ${ctx.stats.cache}`);
}

/**
 * Position d'une étape, en coordonnées projetées : longitude et latitude, ou carrefour de deux rues
 * nommées (extrémité commune de deux tronçons, la plus proche de `pres` s'il est donné).
 * @param {any} e @param {any[]} aretes @param {{ forward: (lon: number, lat: number) => [number, number] }} proj @param {number} k
 * @returns {number[]}
 */
export function pointEtape(e, aretes, proj, k) {
  if (typeof e.lon === 'number' && typeof e.lat === 'number') return proj.forward(e.lon, e.lat);
  const [A, B] = e.carrefour ?? [];
  if (!A || !B) throw new Error(`étape ${k} : lon et lat, ou carrefour de deux rues, attendus`);
  const bouts = (/** @type {string} */ n) => aretes.filter((a) => a.nom === n).flatMap((a) => [a.points[0], a.points[a.points.length - 1]]);
  const ba = bouts(A);
  const bb = bouts(B);
  if (!ba.length || !bb.length) throw new Error(`étape ${k} : rue « ${!ba.length ? A : B} » absente des données`);
  const ref = e.pres ? proj.forward(e.pres.lon, e.pres.lat) : null;
  /** @type {number[] | null} */
  let best = null;
  let bd = Infinity;
  for (const p of ba)
    for (const q of bb) {
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1) continue;
      const d = ref ? Math.hypot(p[0] - ref[0], p[1] - ref[1]) : 0;
      if (d < bd) [bd, best] = [d, p];
    }
  if (!best) throw new Error(`étape ${k} : « ${A} » et « ${B} » ne se croisent pas`);
  return best;
}

/**
 * Ajoute des points le long d'une polyligne pour que deux voisins soient à `max` mètres au plus ; les points
 * d'origine restent, chacun ajouté porte le rang du segment.
 * @param {number[][]} points @param {number[]} rang @param {number} max
 */
export function serrer(points, rang, max) {
  /** @type {{ points: number[][], rang: number[] }} */
  const out = { points: [], rang: [] };
  points.forEach((p, i) => {
    out.points.push(p);
    out.rang.push(rang[i] ?? 0);
    const q = points[i + 1];
    if (!q) return;
    const n = Math.ceil(Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)) / max);
    for (let k = 1; k < n; k += 1) {
      out.points.push(p.map((v, a) => v + (((q[a] ?? 0) - v) * k) / n));
      out.rang.push(rang[i] ?? 0);
    }
  });
  return out;
}

/**
 * Pose les altitudes du terrain sur le parcours. Dans un tunnel ou sur un pont, le terrain n'est pas la route :
 * altitude inconnue, donc interpolée d'un bout à l'autre (altitudesManquantes). Ailleurs, un relief absent sur
 * plus de TROU_MAX des points arrête le téléchargement.
 * @param {{ points: number[][], rang: number[], troncons: Array<{ sol?: string }> }} ch @param {number[]} z
 */
export function poserAltitudes(ch, z) {
  const ouvrage = (/** @type {number} */ i) => (ch.troncons[ch.rang[i] ?? 0]?.sol ?? 'sol') !== 'sol';
  let perdus = 0;
  ch.points.forEach((p, i) => {
    const dessus = i > 0 && ouvrage(i) && ouvrage(i - 1);
    const v = z[i] ?? NaN;
    if (Number.isNaN(v) && !dessus) perdus += 1;
    p[2] = dessus || Number.isNaN(v) ? -1000 : v;
  });
  if (perdus > ch.points.length * TROU_MAX)
    throw new Error(`relief : ${perdus} points de la route sur ${ch.points.length} sans altitude. La source de relief ne couvre pas ce lieu : choisis-en une autre dans carte.json (« relief » : japon, etats-unis, monde, ign, ou plat en dernier recours)`);
}

/**
 * Remplace les altitudes inconnues (moins de −900 m) d'une polyligne [x, y, z] par l'interpolation
 * linéaire, à la distance plane, entre les sommets connus voisins (ou le plus proche au bout).
 * Modifie la polyligne ; rend le nombre de sommets corrigés.
 * @param {number[][]} pts
 */
export function altitudesManquantes(pts) {
  const ok = (/** @type {number[]} */ p) => (p[2] ?? -1000) > -900;
  const cum = [0];
  for (let i = 1; i < pts.length; i += 1) cum.push((cum[i - 1] ?? 0) + Math.hypot((pts[i]?.[0] ?? 0) - (pts[i - 1]?.[0] ?? 0), (pts[i]?.[1] ?? 0) - (pts[i - 1]?.[1] ?? 0)));
  let n = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const p = /** @type {number[]} */ (pts[i]);
    if (ok(p)) continue;
    let a = i - 1;
    while (a >= 0 && !ok(/** @type {number[]} */ (pts[a]))) a -= 1;
    let b = i + 1;
    while (b < pts.length && !ok(/** @type {number[]} */ (pts[b]))) b += 1;
    const za = a >= 0 ? (pts[a]?.[2] ?? 0) : null;
    const zb = b < pts.length ? (pts[b]?.[2] ?? 0) : null;
    const z = za !== null && zb !== null ? za + (zb - za) * (((cum[i] ?? 0) - (cum[a] ?? 0)) / Math.max(1e-6, (cum[b] ?? 0) - (cum[a] ?? 0))) : (za ?? zb ?? 0);
    pts[i] = [p[0] ?? 0, p[1] ?? 0, z];
    n += 1;
  }
  return n;
}

/** Rues traversées, dans l'ordre, avec leur longueur : contrôle du parcours. @param {Array<{ nom?: string, numero?: string, points: number[][], sol?: string }>} troncons */
function resumeRues(troncons) {
  /** @type {Array<[string, number]>} */
  const out = [];
  for (const t of troncons) {
    let L = 0;
    for (let i = 1; i < t.points.length; i += 1) L += Math.hypot((t.points[i]?.[0] ?? 0) - (t.points[i - 1]?.[0] ?? 0), (t.points[i]?.[1] ?? 0) - (t.points[i - 1]?.[1] ?? 0));
    const nom = `${t.nom || t.numero || '?'}${t.sol && t.sol !== 'sol' ? ` (${t.sol})` : ''}`;
    const last = out[out.length - 1];
    if (last && last[0] === nom) last[1] += L;
    else out.push([nom, L]);
  }
  return out.map(([n, L]) => `${n} ${Math.round(L)} m`).join(' → ');
}

async function main() {
  const id = process.argv.slice(2).find((a) => !a.startsWith('-'));
  if (!id || !/^[a-z0-9-]+$/.test(id)) {
    console.error('usage : npm run maps:fetch -- <id>   (dossier assets-src/maps/<id>/ avec carte.json)');
    process.exitCode = 2;
    return;
  }
  if (process.argv.includes('--osm')) await enrichirOsm(id);
  else await fetchMap(id);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
