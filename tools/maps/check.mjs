// @ts-check
// Contrôle des cartes de sortie (npm run maps:check) : pour chaque dossier public/assets/maps/<id>/,
// le manifeste (MapManifest), la route produite (MapRoute, src/data/mapTypes.ts) et ses tronçons
// (un maillage fusion_<rôle> par rôle, matériau du même nom, triangles annoncés), les budgets du § 8
// (150 000 triangles pour cinq tronçons consécutifs, 25 000 par tronçon, 12 Mo par carte,
// donnees.json de 3 Mo au plus), la présence des crédits (manifeste et CREDITS.md), et l'absence de
// tout nom de commerce, de marque ou d'exploitant dans les fichiers de la carte (nomsInterdits).
//
//   node tools/maps/check.mjs [id…]

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { countGeometry, imageSize, parseGlb } from '../lib/glb.mjs';
import { verifierBords } from './bords.mjs';
import { verifierDroites } from './droites.mjs';
import { DOSSIER_MATIERES, MATIERES } from './matieres.mjs';
import { continuiteChaussee, erreursContinuite, resumerContinuite } from './continuite.mjs';
import { chausseeCouverte, resumerCouverture, resumerSolSurChaussee, solSurChaussee } from './couverture.mjs';
import { rayons } from './trace.mjs';
import { empreinteNom, MAP_SHOP_KINDS, normaliserNom } from './enrichissement.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const ROLES = ['chaussee', 'marquage', 'accotement', 'terrain', 'eau', 'mur', 'toit', 'fenetre', 'ouvrage', 'glissiere', 'voie', 'pierre', 'treillis', 'neon'];
export const INSTANCES = /** @type {const} */ (['arbre', 'lampadaire', 'balise', 'feu', 'palmier', 'massif', 'etal', 'cactus', 'rocher', 'miroir', 'distributeur', 'lanterne', 'lampion', 'poteau', 'foule', 'hetre', 'pin', 'cypres', 'terrasse', 'fontaine', 'portique', 'kangourou', 'losange', 'jetee', 'parasol', 'planches', 'fougere', 'bloc', 'bouleau', 'roseau', 'roche', 'ponton', 'barque', 'botte', 'cloture', 'poteaubois', 'borne', 'virage', 'lavoir']);
export const BUDGETS = Object.freeze({
  trianglesVisibles: 150_000,
  tronconsVisibles: 5,
  trianglesParTroncon: 25_000,
  octetsCarte: 12_000_000,
  octetsDonnees: 3_000_000,
});

/** Rayon minimal du rail en plan, m (8 m à la fabrication, tolérance du rééchantillonnage). */
export const RAYON_RAIL_MIN = 7.5;

/** @param {unknown} v */
const nombre = (v) => typeof v === 'number' && Number.isFinite(v);
/** @param {unknown} v */
const triplet = (v) => Array.isArray(v) && v.length === 3 && v.every(nombre);

/**
 * Conformité d'un manifeste au type MapManifest.
 * @param {any} m @param {string} id
 */
export function validerManifeste(m, id) {
  /** @type {string[]} */
  const e = [];
  if (!m || typeof m !== 'object') return ['map.json : objet attendu'];
  if (m.id !== id) e.push(`map.json : id « ${m.id} » au lieu de « ${id} »`);
  if (typeof m.name !== 'string' || !m.name) e.push('map.json : name manquant');
  if (m.hint !== undefined && typeof m.hint !== 'string') e.push('map.json : hint doit être un texte');
  if (!['route', 'ville', 'circuit'].includes(m.kind)) e.push(`map.json : kind « ${m.kind} » inconnu`);
  if (!nombre(m.order)) e.push('map.json : order doit être un nombre');
  // Lieu de la carte, pour le menu de la sortie (vague U) : facultatif, { id, label, circuit? }.
  if (m.zone !== undefined) {
    const z = m.zone;
    if (!z || typeof z !== 'object' || Array.isArray(z)) e.push('map.json : zone doit être un objet { id, label }');
    else {
      if (typeof z.id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(z.id)) e.push(`map.json : zone.id « ${z.id} » invalide`);
      if (typeof z.label !== 'string' || !z.label.trim()) e.push('map.json : zone.label manquant');
      if (z.circuit !== undefined && (typeof z.circuit !== 'string' || !z.circuit.trim())) e.push('map.json : zone.circuit doit être un texte');
    }
  }
  // Lignes droites du mode Rodéo : facultatives (tools/maps/droites.mjs les relit sur la route).
  if (m.droites !== undefined && (!Array.isArray(m.droites) || m.droites.length === 0 || !m.droites.every((/** @type {any} */ d) => /^[a-z0-9][a-z0-9_-]{0,63}$/.test(d?.id) && typeof d.label === 'string' && d.label.trim() && nombre(d.at) && d.at >= 0 && nombre(d.longueur) && d.longueur > 0)))
    e.push('map.json : droites, liste de { id, label, at, longueur }');
  if (typeof m.route !== 'string' || !m.route) e.push('map.json : route manquant');
  if (!Array.isArray(m.credits) || m.credits.length === 0) e.push('map.json : credits vide (source et licence des données obligatoires)');
  else
    for (const c of m.credits)
      if (typeof c?.source !== 'string' || !c.source || typeof c?.licence !== 'string' || !c.licence || !/^\d{4}-\d{2}$/.test(c?.date ?? ''))
        e.push(`map.json : crédit incomplet (${JSON.stringify(c)})`);
  return e;
}

/**
 * Conformité d'une route au type MapRoute (sans les fichiers).
 * @param {any} r @param {string} id
 */
export function validerRoute(r, id) {
  /** @type {string[]} */
  const e = [];
  if (!r || typeof r !== 'object') return ['route : objet attendu'];
  if (r.format !== 'pmb-carte') e.push('route : format « pmb-carte » attendu');
  if (r.version !== 1) e.push('route : version 1 attendue');
  if (r.id !== id) e.push(`route : id « ${r.id} » au lieu de « ${id} »`);
  if (typeof r.loop !== 'boolean') e.push('route : loop booléen attendu');
  if (!nombre(r.step) || r.step <= 0) e.push('route : step positif attendu');
  if (!Array.isArray(r.rail) || r.rail.length % 3 !== 0 || r.rail.length < 6 || !r.rail.every(nombre)) e.push('route : rail, trois nombres par point');
  else if (Math.abs(r.length - (r.rail.length / 3 - 1) * r.step) > 1e-6) e.push(`route : length ${r.length} ≠ (points − 1) × step`);
  else {
    // Pas constant : chaque point à step mètres (3D) du précédent, à 1 % près (arrondi au centimètre).
    let pire = 0;
    for (let i = 3; i < r.rail.length; i += 3) {
      const d = Math.hypot(r.rail[i] - r.rail[i - 3], r.rail[i + 1] - r.rail[i - 2], r.rail[i + 2] - r.rail[i - 1]);
      pire = Math.max(pire, Math.abs(d - r.step));
    }
    if (pire > r.step * 0.01 + 0.02) e.push(`route : pas irrégulier (écart de ${pire.toFixed(3)} m)`);
  }
  if (!Array.isArray(r.sections) || r.sections.length === 0) e.push('route : sections vides');
  else {
    let s = 0;
    for (const x of r.sections) {
      if (Math.abs(x.from - s) > 1e-6) e.push(`route : section non jointive en ${x.from}`);
      if (!(x.to > x.from)) e.push(`route : section vide en ${x.from}`);
      if (!['sol', 'pont', 'tunnel'].includes(x.ground)) e.push(`route : ground « ${x.ground} »`);
      if (typeof x.urban !== 'boolean') e.push('route : urban booléen attendu');
      if (!Number.isInteger(x.lanes) || x.lanes < 1) e.push('route : lanes entier positif attendu');
      if (!nombre(x.width) || x.width <= 0) e.push('route : width positif attendu');
      if (x.speed !== undefined && (!Number.isInteger(x.speed) || x.speed < 5 || x.speed > 150)) e.push(`route : speed « ${x.speed} » (km/h, de 5 à 150)`);
      s = x.to;
    }
    if (Math.abs(s - r.length) > 1e-6) e.push(`route : sections jusqu'à ${s} au lieu de ${r.length}`);
  }
  if (!Array.isArray(r.chunks) || r.chunks.length === 0) e.push('route : aucun tronçon');
  else {
    let prev = 0;
    for (const c of r.chunks) {
      if (typeof c.file !== 'string') e.push('route : tronçon sans fichier');
      if (!(c.to > c.from) || c.from < prev - 1e-6) e.push(`route : tronçon ${c.file} hors d'ordre`);
      prev = c.from;
      if (!triplet(c.origin)) e.push(`route : ${c.file} origin`);
      if (!Array.isArray(c.box) || c.box.length !== 6 || !c.box.every(nombre) || c.box[0] > c.box[3] || c.box[1] > c.box[4] || c.box[2] > c.box[5]) e.push(`route : ${c.file} box`);
      if (!Number.isInteger(c.triangles)) e.push(`route : ${c.file} triangles`);
      for (const [k, v] of Object.entries(c.instances ?? {})) {
        if (!(/** @type {readonly string[]} */ (INSTANCES)).includes(k)) e.push(`route : ${c.file} instance « ${k} » inconnue`);
        if (!Array.isArray(v) || v.length % 5 !== 0 || !v.every(nombre)) e.push(`route : ${c.file} instances ${k}, cinq nombres chacune`);
      }
      if (c.shops !== undefined) {
        const v = c.shops;
        if (!Array.isArray(v) || v.length % 5 !== 0 || !v.every(nombre)) e.push(`route : ${c.file} shops, cinq nombres chacun`);
        else for (let k = 4; k < v.length; k += 5) if (!Number.isInteger(v[k]) || v[k] < 0 || v[k] >= MAP_SHOP_KINDS.length) e.push(`route : ${c.file} genre de commerce ${v[k]} inconnu`);
      }
    }
    const fin = r.chunks[r.chunks.length - 1];
    if (r.chunks[0].from !== 0 || Math.abs(fin.to - r.length) > 1e-6) e.push('route : les tronçons ne couvrent pas le parcours');
  }
  if (!Array.isArray(r.starts) || r.starts.length === 0) e.push('route : aucun départ');
  else for (const s of r.starts) {
    if (typeof s.id !== 'string' || typeof s.label !== 'string' || !nombre(s.at) || s.at < 0 || s.at > r.length) e.push(`route : départ ${JSON.stringify(s)}`);
    if (s.arrivee !== undefined && (!nombre(s.arrivee) || s.arrivee < 0 || s.arrivee > r.length || (!r.loop && s.arrivee <= s.at))) e.push(`route : arrivée du départ ${JSON.stringify(s)}`);
  }
  if (r.far !== null && (typeof r.far?.file !== 'string' || !Number.isInteger(r.far?.triangles))) e.push('route : far');
  return e;
}

/**
 * Maillages d'un GLB de tronçon : noms fusion_<rôle>, matériau du même nom, triangles.
 * @param {Uint8Array} bytes
 */
export function lireTroncon(bytes) {
  const p = parseGlb(bytes);
  if (!p.ok) return { erreurs: [p.message], triangles: 0 };
  const json = p.container.json;
  /** @type {string[]} */
  const erreurs = [];
  for (const m of json.meshes ?? []) {
    const role = String(m.name ?? '').replace(/^fusion_/, '');
    if (!String(m.name).startsWith('fusion_') || !ROLES.includes(role)) erreurs.push(`maillage « ${m.name} » : fusion_<rôle> attendu`);
    for (const prim of m.primitives ?? []) {
      const mat = json.materials?.[prim.material]?.name;
      if (mat !== role) erreurs.push(`maillage « ${m.name} » : matériau « ${mat} » au lieu de « ${role} »`);
    }
  }
  const noms = (json.meshes ?? []).map((/** @type {any} */ m) => m.name);
  if (new Set(noms).size !== noms.length) erreurs.push('un rôle porté par plusieurs maillages');
  return { erreurs, triangles: countGeometry(json).triangles };
}

/**
 * Maillages d'un GLB de tronçon dans le repère de la carte (positions + origine), pour la couverture.
 * @param {Uint8Array} bytes @param {number[]} origine
 * @returns {Array<{ role: string, positions: Float64Array, index: Uint32Array | Uint16Array | null }>}
 */
export function maillagesTroncon(bytes, origine, aLEchelle = true) {
  const p = parseGlb(bytes);
  if (!p.ok) return [];
  const { json, bin } = p.container;
  const lire = (/** @type {number} */ a) => {
    const acc = json.accessors[a];
    const bv = json.bufferViews[acc.bufferView];
    const debut = bin.byteOffset + (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const n = acc.count * (acc.type === 'VEC3' ? 3 : 1);
    // Positions quantifiées du bâti de pierre : trois entiers de 16 bits par sommet, au pas de `byteStride`.
    if (acc.componentType === 5122) {
      const v = new DataView(bin.buffer);
      return Float32Array.from({ length: n }, (_, i) => v.getInt16(debut + Math.floor(i / 3) * (bv.byteStride ?? 6) + (i % 3) * 2, true));
    }
    const octets = bin.buffer.slice(debut, debut + n * (acc.componentType === 5123 ? 2 : 4));
    if (acc.componentType === 5126) return new Float32Array(octets);
    return acc.componentType === 5123 ? new Uint16Array(octets) : new Uint32Array(octets);
  };
  return (json.meshes ?? []).flatMap((/** @type {any} */ m, /** @type {number} */ rang) =>
    (m.primitives ?? []).map((/** @type {any} */ prim) => {
      // Repère de la carte en double précision : en simple précision, à 15 km de l'origine, l'arrondi
      // (1 mm) ouvrirait de fausses fentes entre deux tronçons qui partagent leurs sommets de bord.
      const positions = Float64Array.from(/** @type {Float32Array} */ (lire(prim.attributes.POSITION)));
      // Un maillage quantifié (maillage.mjs) ne retrouve les mètres que par l'échelle de son nœud.
      const echelle = (aLEchelle && json.nodes?.find((/** @type {any} */ n) => n.mesh === rang)?.scale) || [1, 1, 1];
      for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k += 1) positions[i + k] = (positions[i + k] ?? 0) * echelle[k] + (origine[k] ?? 0);
      return { role: String(m.name).replace(/^fusion_/, ''), positions, index: prim.indices === undefined ? null : /** @type {Uint32Array | Uint16Array} */ (lire(prim.indices)) };
    }),
  );
}

/**
 * Maillages du décor permanent (nœuds posés et mis à l'échelle, tools/maps/maillage.mjs) dans le repère de la carte.
 * @param {Uint8Array} bytes @returns {ReturnType<typeof maillagesTroncon>}
 */
export function maillagesPermanent(bytes) {
  const p = parseGlb(bytes);
  if (!p.ok) return [];
  const { json } = p.container;
  const lus = maillagesTroncon(bytes, [0, 0, 0], false);
  let k = 0;
  const debuts = (json.meshes ?? []).map((/** @type {any} */ m) => (k += (m.primitives ?? []).length) - (m.primitives ?? []).length);
  return (json.nodes ?? []).flatMap((/** @type {any} */ nd) =>
    nd.mesh === undefined
      ? []
      : (json.meshes[nd.mesh].primitives ?? []).map((/** @type {any} */ prim, /** @type {number} */ i) => {
          const m = /** @type {ReturnType<typeof maillagesTroncon>[0]} */ (lus[debuts[nd.mesh] + i]);
          return { role: String(json.materials?.[prim.material]?.name ?? ''), positions: m.positions.map((v, j) => v * (nd.scale?.[j % 3] ?? 1) + (nd.translation?.[j % 3] ?? 0)), index: m.index };
        }),
  );
}

/** Poids d'un dossier, récursif. @param {string} dir */
function poids(dir) {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) n += e.isDirectory() ? poids(join(dir, e.name)) : statSync(join(dir, e.name)).size;
  return n;
}

/**
 * Chemins de donnees.json où un texte est permis : tout le reste (et toute la clé « osm ») ne porte
 * que des nombres. Les seuls textes libres sont les noms des rues et des plans d'eau (toponymes).
 */
const TEXTES_PERMIS = [/^(format|id|fournisseur|date)$/, /^sources\.\d+\.(source|licence|date)$/, /^repere\.note$/, /^axe\.troncons\.\d+\.(sol|nature|nom)$/, /^lacs\.\d+\.(nom|nature)$/, /^batiments\.\d+\.(n|u)$/];
/**
 * Aucun nom de commerce, de marque ou d'exploitant dans les fichiers versionnés ou produits d'une carte :
 * 1. structure : donnees.json ne porte de texte qu'aux chemins permis (TEXTES_PERMIS), la clé « osm »
 *    aucun ; route.json n'a de texte qu'aux formats, fichiers, sols, identifiants et noms de départ ;
 * 2. contenu : les empreintes des noms, marques et exploitants des commerces, hôtels, bureaux et
 *    artisans vus dans les réponses d'OpenStreetMap (brut/noms-commerces.json, notées par
 *    maps:fetch, qui n'écrit jamais les noms eux-mêmes) sont comparées à celles de toutes les suites
 *    de un à huit mots de carte.json, donnees.json, map.json et route.json ; une suite qui est aussi
 *    un toponyme (nom de rue, de plan d'eau, fiche écrite à la main) est permise.
 * @param {string} id @param {string} root
 * @returns {{ erreurs: string[], noms: number }}
 */
export function nomsInterdits(id, root) {
  /** @type {string[]} */
  const erreurs = [];
  const src = join(root, 'assets-src', 'maps', id);
  const pub = join(root, 'public', 'assets', 'maps', id);
  /** Textes des fichiers de la carte (valeurs des JSON : les nombres ne nomment personne). @type {string[]} */
  const textes = [];
  /** @param {unknown} v @param {string} chemin @param {(c: string) => boolean} permis @param {string} fichier */
  const parcourir = (v, chemin, permis, fichier) => {
    if (typeof v === 'string') {
      textes.push(v);
      if (!permis(chemin)) erreurs.push(`${fichier} : texte inattendu en ${chemin}`);
    } else if (Array.isArray(v)) v.forEach((x, i) => parcourir(x, chemin ? `${chemin}.${i}` : String(i), permis, fichier));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) parcourir(x, chemin ? `${chemin}.${k}` : k, permis, fichier);
  };
  /** Toponymes : noms de rues et de plans d'eau, fiche écrite à la main (un commerce peut porter le nom de sa rue). @type {string[]} */
  const toponymes = [];
  const fd = join(src, 'donnees.json');
  if (existsSync(fd)) {
    const d = JSON.parse(readFileSync(fd, 'utf8'));
    parcourir(d, '', (c) => TEXTES_PERMIS.some((r) => r.test(c)), 'donnees.json');
    // Le nom d'une base de données créditée peut être aussi celui d'un commerce.
    for (const x of d.sources ?? []) toponymes.push(String(x.source));
    for (const x of [...(d.axe?.troncons ?? []), ...(d.lacs ?? [])]) if (typeof x?.nom === 'string') toponymes.push(x.nom);
  }
  const fr = join(pub, 'route.json');
  if (existsSync(fr)) {
    parcourir(JSON.parse(readFileSync(fr, 'utf8')), '', (c) => /^(format|id)$|^chunks\.\d+\.file$|^far\.file$|^permanent\.(parts\.\d+\.)?file$|^modeles\.|^climat$|^enseignes\.|^neons\.atlas$|^sections\.\d+\.ground$|^starts\.\d+\.(id|label)$/.test(c), 'route.json');
  }
  for (const f of [join(src, 'carte.json'), join(pub, 'map.json')]) if (existsSync(f)) parcourir(JSON.parse(readFileSync(f, 'utf8')), '', () => true, f);
  if (existsSync(join(src, 'carte.json'))) toponymes.push(readFileSync(join(src, 'carte.json'), 'utf8'));
  // Empreintes des noms de commerces notées au téléchargement (absentes sans réponses d'OpenStreetMap).
  const fe = join(src, 'brut', 'noms-commerces.json');
  /** @type {Set<string>} */
  const noms = new Set(existsSync(fe) ? JSON.parse(readFileSync(fe, 'utf8')) : []);
  if (noms.size) {
    /** Empreintes de toutes les suites de 1 à 8 mots d'un texte. @param {string} t */
    const suites = (t) => {
      /** @type {Map<string, string>} */
      const m = new Map();
      const mots = normaliserNom(t).split(' ').filter(Boolean);
      for (let i = 0; i < mots.length; i += 1)
        for (let n = 1; n <= 8 && i + n <= mots.length; n += 1) {
          const k = mots.slice(i, i + n).join(' ');
          if (k.length >= 4) m.set(empreinteNom(k), k);
        }
      return m;
    };
    const topo = suites(toponymes.join('\n'));
    for (const [e, k] of suites(textes.join('\n'))) if (noms.has(e) && !topo.has(e)) erreurs.push(`nom de commerce, de marque ou d'exploitant présent dans les fichiers de la carte : « ${k} »`);
  }
  return { erreurs, noms: noms.size };
}

/** Recul de la caméra de poursuite derrière la ligne de départ, le plus long véhicule compris, m (src/drive/cameras.ts). */
const RECUL_CAMERA = 11;
/** Rôles posés au sol : la garde de la caméra les évite déjà. */
const AU_SOL = new Set(['chaussee', 'marquage', 'accotement', 'terrain', 'eau', 'voie']);

/**
 * Départs où un mur, une porte ou un ouvrage passe entre le véhicule et la caméra de poursuite : sur un parcours ouvert,
 * elle recule au-delà du bout de la route (la porte rouge de la muraille remplissait l'écran, 25 décembre 2026).
 * @param {any} r route @param {ReturnType<typeof maillagesTroncon>} maillages @returns {string[]}
 */
export function departsBouches(r, maillages) {
  const n = r.rail.length / 3;
  const point = (/** @type {number} */ i) => [0, 1, 2].map((k) => Number(r.rail[3 * i + k]));
  /** Point du rail à l'abscisse s, prolongé tout droit avant le début d'un parcours ouvert ; côté (m) et hauteur (m). @param {number} s @param {number} cote @param {number} h */
  const place = (s, cote, h) => {
    const u = s / r.step;
    const i = r.loop ? ((Math.floor(u) % n) + n) % n : Math.max(0, Math.min(n - 2, Math.floor(u)));
    const t = r.loop ? u - Math.floor(u) : u - i;
    const [a, b] = [point(i), point((i + 1) % n)];
    const d = a.map((v, k) => (b[k] ?? 0) - v);
    const l = Math.hypot(d[0] ?? 0, d[2] ?? 0) || 1;
    return [(a[0] ?? 0) + (d[0] ?? 0) * t - ((d[2] ?? 0) / l) * cote, (a[1] ?? 0) + (d[1] ?? 0) * t + h, (a[2] ?? 0) + (d[2] ?? 0) * t + ((d[0] ?? 0) / l) * cote];
  };
  return r.starts.flatMap((/** @type {any} */ depart) => {
    const roles = new Set();
    for (const cote of [-1, 0, 1]) {
      const [ox = 0, oy = 0, oz = 0] = place(depart.at - 2, cote, 1.3);
      const [dx = 0, dy = 0, dz = 0] = place(depart.at - RECUL_CAMERA, cote, 2.4).map((v, k) => v - ([ox, oy, oz][k] ?? 0));
      for (const m of maillages) if (!AU_SOL.has(m.role) && !roles.has(m.role) && segmentCoupe(m, ox, oy, oz, dx, dy, dz)) roles.add(m.role);
    }
    return roles.size ? [`départ « ${depart.id} » : ${[...roles].join(', ')} entre le véhicule et la caméra, à moins de ${RECUL_CAMERA} m derrière la ligne (carte.json : \`decalage\`)`] : [];
  });
}

/** Un triangle du maillage coupe-t-il le segment o → o + d ? (Möller et Trumbore) @param {ReturnType<typeof maillagesTroncon>[number]} m @param {number} ox @param {number} oy @param {number} oz @param {number} dx @param {number} dy @param {number} dz */
function segmentCoupe({ positions: p, index }, ox, oy, oz, dx, dy, dz) {
  const n = index ? index.length : p.length / 3;
  for (let i = 0; i + 2 < n; i += 3) {
    const [a, b, c] = index ? [3 * (index[i] ?? 0), 3 * (index[i + 1] ?? 0), 3 * (index[i + 2] ?? 0)] : [3 * i, 3 * i + 3, 3 * i + 6];
    const [ax = 0, ay = 0, az = 0] = [p[a], p[a + 1], p[a + 2]];
    const [ux, uy, uz] = [(p[b] ?? 0) - ax, (p[b + 1] ?? 0) - ay, (p[b + 2] ?? 0) - az];
    const [vx, vy, vz] = [(p[c] ?? 0) - ax, (p[c + 1] ?? 0) - ay, (p[c + 2] ?? 0) - az];
    const [hx, hy, hz] = [dy * vz - dz * vy, dz * vx - dx * vz, dx * vy - dy * vx];
    const det = ux * hx + uy * hy + uz * hz;
    if (Math.abs(det) < 1e-9) continue;
    const [sx, sy, sz] = [ox - ax, oy - ay, oz - az];
    const u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < 0 || u > 1) continue;
    const [qx, qy, qz] = [sy * uz - sz * uy, sz * ux - sx * uz, sx * uy - sy * ux];
    const v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (vx * qx + vy * qy + vz * qz) / det;
    if (t >= 0 && t <= 1) return true;
  }
  return false;
}

/**
 * Contrôle complet d'une carte.
 * @param {string} id @param {{ root?: string }} [o]
 */
export function verifierCarte(id, o = {}) {
  const root = o.root ?? ROOT;
  const dir = join(root, 'public', 'assets', 'maps', id);
  /** @type {string[]} */
  const erreurs = [];
  /** @type {string[]} */
  const notes = [];
  const manifeste = JSON.parse(readFileSync(join(dir, 'map.json'), 'utf8'));
  erreurs.push(...validerManifeste(manifeste, id));
  const routeFile = join(dir, String(manifeste.route ?? 'route.json'));
  if (!existsSync(routeFile)) {
    erreurs.push(`${manifeste.route} absent : npm run maps:build`);
    return { erreurs, notes };
  }
  const r = JSON.parse(readFileSync(routeFile, 'utf8'));
  erreurs.push(...validerRoute(r, id), ...verifierDroites(manifeste, r));
  const tri = [];
  /** @type {ReturnType<typeof maillagesTroncon>} */
  const maillages = [];
  for (const c of r.chunks ?? []) {
    const f = join(dir, c.file);
    if (!existsSync(f)) {
      erreurs.push(`${c.file} absent`);
      tri.push(0);
      continue;
    }
    const octets = new Uint8Array(readFileSync(f));
    const t = lireTroncon(octets);
    maillages.push(...maillagesTroncon(octets, c.origin ?? [0, 0, 0]));
    erreurs.push(...t.erreurs.map((x) => `${c.file} : ${x}`));
    if (t.triangles !== c.triangles) erreurs.push(`${c.file} : ${t.triangles} triangles, ${c.triangles} annoncés`);
    if (t.triangles > BUDGETS.trianglesParTroncon) erreurs.push(`${c.file} : ${t.triangles} triangles, budget ${BUDGETS.trianglesParTroncon}`);
    tri.push(t.triangles);
  }
  let pire = 0;
  for (let i = 0; i < tri.length; i += 1) pire = Math.max(pire, tri.slice(i, i + BUDGETS.tronconsVisibles).reduce((s, v) => s + v, 0));
  if (pire > BUDGETS.trianglesVisibles) erreurs.push(`${BUDGETS.tronconsVisibles} tronçons consécutifs : ${pire} triangles, budget ${BUDGETS.trianglesVisibles}`);
  /** @type {ReturnType<typeof maillagesTroncon>} */
  let lointain = [];
  if (r.far) {
    const f = join(dir, r.far.file);
    if (!existsSync(f)) erreurs.push(`${r.far.file} absent`);
    else {
      const octets = new Uint8Array(readFileSync(f));
      const p = parseGlb(octets);
      if (!p.ok) erreurs.push(`${r.far.file} : ${p.message}`);
      else if (countGeometry(p.container.json).triangles !== r.far.triangles) erreurs.push(`${r.far.file} : triangles annoncés faux`);
      else lointain = maillagesTroncon(octets, [0, 0, 0]);
    }
  }
  /** @type {ReturnType<typeof maillagesTroncon>} */
  const fixes = [];
  // Décor permanent (quais, ponts, immeubles de pierre, repères) : ce qui se charge au départ, puis ses parts.
  let trianglesFixes = 0;
  let octetsFixes = 0;
  for (const part of r.permanent ? [r.permanent, ...(r.permanent.parts ?? [])] : []) {
    const f = join(dir, part.file);
    if (!existsSync(f)) {
      erreurs.push(`${part.file} absent`);
      continue;
    }
    const octets = new Uint8Array(readFileSync(f));
    const p = parseGlb(octets);
    if (!p.ok) {
      erreurs.push(`${part.file} : ${p.message}`);
      continue;
    }
    const { json } = p.container;
    const n = countGeometry(json).triangles;
    if (n !== part.triangles) erreurs.push(`${part.file} : ${n} triangles, ${part.triangles} annoncés`);
    const noms = new Set((json.nodes ?? []).map((/** @type {any} */ x) => x.name));
    for (const m of json.materials ?? []) if (!ROLES.includes(m.name)) erreurs.push(`${part.file} : rôle « ${m.name} » inconnu`);
    for (const nom of Object.keys(part.portees ?? {})) if (!noms.has(nom)) erreurs.push(`${part.file} : repère « ${nom} » annoncé, absent du fichier`);
    fixes.push(...maillagesPermanent(octets));
    trianglesFixes += n;
    octetsFixes += octets.byteLength;
  }
  if (r.permanent) notes.push(`${id} : décor permanent ${trianglesFixes} triangles, ${1 + (r.permanent.parts?.length ?? 0)} fichiers, ${(octetsFixes / 1e6).toFixed(2)} Mo`);
  // Chaussée couverte (hors tunnel déclaré) : terrain, bâtiment, ouvrage, autre portion de la route
  // ou relief lointain au-dessus de la chaussée. Aucun point toléré.
  if (Array.isArray(r.rail) && Array.isArray(r.sections)) {
    const cv = chausseeCouverte(r, maillages, lointain);
    if (cv.couverts.length) {
      const z = resumerCouverture(cv.couverts);
      erreurs.push(
        `chaussée couverte en ${cv.couverts.length} points sur ${cv.points} (${Object.entries(z.parRole).map(([k, v]) => `${k} ${v}`).join(', ')} ; jusqu'à ${z.dyMax.toFixed(2)} m ; vers ${z.zones.slice(0, 12).join(', ')} m)`,
      );
    }
  }
  // Herbe sur la route : aucun point de la chaussée ni de ses bas-côtés (tunnels et ponts compris) sous
  // le terrain, l'eau ou le relief lointain, à plus d'un centimètre (tools/maps/couverture.mjs).
  if (Array.isArray(r.rail) && Array.isArray(r.sections) && maillages.length) {
    const ss = solSurChaussee(r, maillages, lointain);
    if (ss.fautes.length) {
      const z = resumerSolSurChaussee(ss.fautes);
      erreurs.push(
        `herbe au-dessus de la surface roulée en ${ss.fautes.length} points sur ${ss.points} (chaussée ${z.chaussee}, bas-côtés ${z.bord} ; ${Object.entries(z.parSol).map(([k, v]) => `${k} ${v}`).join(', ')} ; jusqu'à ${z.dyMax.toFixed(2)} m ; vers ${z.zones.slice(0, 12).join(', ')} m)`,
      );
    } else notes.push(`${r.id ?? id} : herbe au-dessus de la surface roulée : 0 point sur ${ss.points} (chaussée et bas-côtés, tunnels et ponts compris)`);
  }
  // Chaussée continue sous les roues, assez large, rail au milieu (tools/maps/continuite.mjs) ; rail
  // sans virage plus serré que le véhicule (8 m, cercle par les points à ±4 m, 0,5 m de tolérance).
  /** @type {string} */
  let largeurs = '';
  if (Array.isArray(r.rail) && Array.isArray(r.sections) && maillages.length) {
    const ct = continuiteChaussee(r, maillages);
    erreurs.push(...erreursContinuite(ct));
    const z = resumerContinuite(ct);
    largeurs = `largeurs dessinées ${Object.entries(z.histogramme).map(([k, v]) => `${k} : ${v} m`).join(', ')} ; rail-milieu ${z.ecartMax} m au plus`;
    const pts = [];
    for (let i = 0; i + 2 < r.rail.length; i += 3) pts.push([r.rail[i], r.rail[i + 1], r.rail[i + 2]]);
    const k = Math.max(1, Math.round(4 / r.step));
    const R = rayons(pts, k);
    let rmin = Infinity;
    let at = 0;
    R.forEach((v, i) => {
      if (v < rmin) [rmin, at] = [v, i * r.step];
    });
    if (rmin < RAYON_RAIL_MIN) erreurs.push(`rail : virage de ${rmin.toFixed(1)} m de rayon à ${Math.round(at)} m (${RAYON_RAIL_MIN} m au moins)`);
  }
  if (Array.isArray(r.rail) && Array.isArray(r.starts) && maillages.length) erreurs.push(...departsBouches(r, [...maillages, ...fixes]));
  // Place où mordre le trottoir : jamais dans un mur, une glissière, un parapet ni un poteau (tools/maps/bords.mjs).
  if (Array.isArray(r.rail) && Array.isArray(r.sections) && Array.isArray(r.chunks) && maillages.length) {
    const b = verifierBords(r, [...maillages, ...fixes]);
    erreurs.push(...b.erreurs);
    if (b.resume) notes.push(`${id} : ${b.resume}`);
  }
  const total = poids(dir);
  if (total > BUDGETS.octetsCarte) erreurs.push(`dossier de ${(total / 1e6).toFixed(2)} Mo, budget ${BUDGETS.octetsCarte / 1e6} Mo`);
  const donnees = join(root, 'assets-src', 'maps', id, 'donnees.json');
  if (existsSync(donnees) && statSync(donnees).size > BUDGETS.octetsDonnees) erreurs.push(`donnees.json de ${(statSync(donnees).size / 1e6).toFixed(2)} Mo, budget 3 Mo`);
  // Crédits : CREDITS.md doit couvrir les fichiers de la carte et citer la source de chaque crédit.
  const credits = existsSync(join(root, 'CREDITS.md')) ? readFileSync(join(root, 'CREDITS.md'), 'utf8') : '';
  if (!credits.includes('public/assets/maps/')) erreurs.push('CREDITS.md ne couvre pas public/assets/maps/');
  for (const c of manifeste.credits ?? []) {
    const cle = String(c.source ?? '').split(/[,(]/)[0]?.trim() ?? '';
    if (cle && !credits.includes(cle)) erreurs.push(`CREDITS.md ne cite pas « ${cle} »`);
  }
  const ni = nomsInterdits(id, root);
  erreurs.push(...ni.erreurs);
  if (ni.noms) notes.push(`${id} : ${ni.noms} empreintes de noms de commerces, marques ou exploitants d'OSM cherchées, aucune dans les fichiers de la carte`);
  notes.push(
    `${id} : ${(r.length / 1000).toFixed(2)} km, ${tri.length} tronçons, ${Math.max(...tri)} triangles au plus par tronçon, ${pire} pour ${BUDGETS.tronconsVisibles} consécutifs, ` +
      `lointain ${r.far?.triangles ?? 0}, ${(total / 1e6).toFixed(2)} Mo`,
  );
  if (largeurs) notes.push(`${id} : ${largeurs}`);
  return { erreurs, notes };
}

/** Poids des textures des matières (toutes cartes confondues), en octets. */
export const BUDGET_MATIERES = 1.5e6;

/**
 * Textures des matières du sol et du bâti (public/assets/maps/_matieres/, tools/maps/matieres.mjs) :
 * manifeste lisible, une texture par matière, carrée, puissance de deux, 1 024 px au plus (§ 8),
 * poids total sous le budget.
 * @param {string} [root]
 */
export function verifierMatieres(root = ROOT) {
  /** @type {string[]} */
  const erreurs = [];
  const dir = join(root, 'public', 'assets', 'maps', DOSSIER_MATIERES);
  const file = join(dir, 'matieres.json');
  if (!existsSync(file)) return { erreurs: ['matieres.json absent : npm run maps:build'], note: '' };
  /** @type {any} */
  const m = JSON.parse(readFileSync(file, 'utf8'));
  if (m.format !== 'pmb-matieres' || m.version !== 1 || !Array.isArray(m.matieres)) return { erreurs: ['matieres.json mal formé'], note: '' };
  let poids = statSync(file).size;
  let memoire = 0;
  for (const def of MATIERES) {
    const e = m.matieres.find((/** @type {any} */ x) => x.id === def.id);
    if (!e) {
      erreurs.push(`matière ${def.id} absente du manifeste`);
      continue;
    }
    const f = join(dir, e.fichier);
    if (!existsSync(f)) {
      erreurs.push(`${e.fichier} absent`);
      continue;
    }
    const bytes = readFileSync(f);
    poids += bytes.byteLength;
    const size = imageSize(new Uint8Array(bytes));
    if (!size || size.width !== size.height || (size.width & (size.width - 1)) !== 0 || size.width > 1024) erreurs.push(`${e.fichier} : ${size ? `${size.width} × ${size.height}` : 'illisible'} (carrée, puissance de deux, 1 024 px au plus)`);
    else memoire += (size.width * size.height * 4 * 4) / 3;
    if (!(e.tuile > 0)) erreurs.push(`${e.fichier} : tuile ${e.tuile}`);
  }
  if (poids > BUDGET_MATIERES) erreurs.push(`matières : ${(poids / 1e6).toFixed(2)} Mo, budget ${BUDGET_MATIERES / 1e6} Mo`);
  return { erreurs, note: `matières : ${m.matieres.length} textures, ${(poids / 1e6).toFixed(2)} Mo, ${(memoire / 1e6).toFixed(1)} Mo de mémoire graphique (mipmaps comprises)` };
}

function main() {
  const base = join(ROOT, 'public', 'assets', 'maps');
  const args = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const ids = args.length ? args : existsSync(base) ? readdirSync(base).filter((d) => existsSync(join(base, d, 'map.json'))).sort() : [];
  if (ids.length === 0) {
    console.log('maps:check : aucune carte');
    return;
  }
  let n = 0;
  for (const id of ids) {
    const { erreurs, notes } = verifierCarte(id);
    for (const x of notes) console.log(`  ${x}`);
    for (const x of erreurs) console.error(`  ✗ ${id} : ${x}`);
    n += erreurs.length;
  }
  const mat = verifierMatieres();
  if (mat.note) console.log(`  ${mat.note}`);
  for (const x of mat.erreurs) console.error(`  ✗ ${x}`);
  n += mat.erreurs.length;
  console.log(n ? `maps:check : ${n} erreur(s)` : `maps:check : ${ids.length} carte(s) conforme(s)`);
  if (n) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
