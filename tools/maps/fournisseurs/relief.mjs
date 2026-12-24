// @ts-check
// Sources du relief d'une carte, choisies dans carte.json (« relief ») sans lien avec le fournisseur des
// routes : « ign » (à défaut), « japon », « etats-unis », « monde » ou « plat ». Chacune rend l'altitude
// du terrain en des points donnés en longitude et latitude, interpolée entre ses propres points, et NaN
// là où elle n'a pas de donnée : c'est fetch.mjs qui décide alors (mer, petit trou ou arrêt).
//
// « monde » mesure le haut des arbres et des toits, au mètre entier : voir `lisserSurface`. À n'employer que
// là où aucune source de sol nu n'existe.

import { gunzipSync } from 'node:zlib';
import ign from './ign.mjs';

/**
 * @typedef {import('./ign.mjs').Ctx} Ctx
 * @typedef {{ source: string, licence: string, date: string }} Credit
 * @typedef {object} Relief
 * @property {string} nom
 * @property {boolean} [tuiles] réponses relues sur le disque à chaque fois : rien à mémoriser point par point
 * @property {(ctx: Ctx, lonlat: Array<[number, number]>, pas: number) => Promise<number[]>} altitudes `pas` : distance entre deux points voisins demandés, en mètres
 * @property {(date: string) => Credit[]} credits
 */

const RAD = Math.PI / 180;

/**
 * Lecture de nœuds dans des tuiles carrées, chargées une par une avant tout calcul. Les nœuds se comptent
 * d'ouest en est et du nord au sud sur toute la Terre ; une tuile en couvre `n` par côté.
 * @param {Array<[number, number]>} pts positions, en nœuds @param {number} rx @param {number} ry marge lue autour de chaque point, en nœuds
 * @param {number} n @param {number} largeur nœuds par ligne d'un fichier (n, ou n + 1 quand les bords se répètent)
 * @param {(tx: number, ty: number) => Promise<ArrayLike<number> | null>} charger null : tuile absente
 * @returns {Promise<(i: number, j: number) => number>}
 */
async function lecteurDeNoeuds(pts, rx, ry, n, largeur, charger) {
  /** @type {Map<string, ArrayLike<number> | null>} */
  const tuiles = new Map();
  for (const [x, y] of pts)
    for (let ty = Math.floor((Math.floor(y) - ry) / n); ty <= Math.floor((Math.floor(y) + 1 + ry) / n); ty += 1)
      for (let tx = Math.floor((Math.floor(x) - rx) / n); tx <= Math.floor((Math.floor(x) + 1 + rx) / n); tx += 1)
        if (!tuiles.has(`${tx},${ty}`)) tuiles.set(`${tx},${ty}`, await charger(tx, ty));
  return (i, j) => {
    const tx = Math.floor(i / n);
    const ty = Math.floor(j / n);
    return tuiles.get(`${tx},${ty}`)?.[(j - ty * n) * largeur + i - tx * n] ?? NaN;
  };
}

/** Interpolation bilinéaire entre quatre nœuds (NaN si l'un d'eux manque). @param {(i: number, j: number) => number} noeud @param {number} x @param {number} y */
function bilineaire(noeud, x, y) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  return (noeud(i, j) * (1 - u) + noeud(i + 1, j) * u) * (1 - v) + (noeud(i, j + 1) * (1 - u) + noeud(i + 1, j + 1) * u) * v;
}

/** Tuile d'altitude du Japon : 256 lignes de 256 valeurs, « e » sans donnée. @param {string} texte */
export function lireTuileJapon(texte) {
  const v = Float32Array.from(texte.trim().split(/[\n,]/), Number);
  if (v.length !== 256 * 256) throw new Error(`relief du Japon : tuile de ${v.length} valeurs au lieu de 65 536`);
  return v;
}

/**
 * Japon : du sol nu relevé tous les 5 m (dem5a, puis dem5b et dem5c où il manque) au modèle national à 10 m.
 * @type {Relief}
 */
const japon = {
  nom: 'japon',
  tuiles: true,
  async altitudes(ctx, lonlat, pas) {
    const out = lonlat.map(() => NaN);
    if (!lonlat.length) return out;
    // Zoom : deux pixels au moins entre deux points demandés, pour que le lointain ne charge pas des centaines de tuiles.
    const pixel = 156543 * Math.cos((lonlat[0]?.[1] ?? 0) * RAD);
    const zoom = Math.max(1, Math.min(15, Math.ceil(Math.log2((pixel * 2) / pas))));
    /** @type {Array<[string, number]>} */
    const jeux = zoom === 15 ? [['dem5a', 15], ['dem5b', 15], ['dem5c', 15], ['dem', 14]] : [['dem', zoom]];
    for (const [jeu, z] of jeux) {
      const reste = out.flatMap((v, k) => (Number.isNaN(v) ? [k] : []));
      const n = 256 * 2 ** z;
      const pts = reste.map((k) => {
        const [lon, lat] = /** @type {[number, number]} */ (lonlat[k]);
        return /** @type {[number, number]} */ ([((lon + 180) / 360) * n - 0.5, ((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2) * n - 0.5]);
      });
      const noeud = await lecteurDeNoeuds(pts, 0, 0, 256, 256, async (tx, ty) => {
        const texte = await ctx.lire(`https://cyberjapandata.gsi.go.jp/xyz/${jeu}/${z}/${tx}/${ty}.txt`, { format: 'texte', absentPermis: true });
        return texte ? lireTuileJapon(texte) : null;
      });
      pts.forEach(([x, y], k) => (out[reste[k] ?? 0] = bilineaire(noeud, x, y)));
    }
    return out;
  },
  credits: (date) => [{ source: '国土地理院 (GSI), tuiles d’altitude, données traitées (https://maps.gsi.go.jp/development/ichiran.html)', licence: 'Libre avec mention de la source', date }],
};

const LOT_3DEP = 200;

/** États-Unis : sol nu, demandé point par point et interpolé par le service. @type {Relief} */
const etatsUnis = {
  nom: 'etats-unis',
  async altitudes(ctx, lonlat) {
    const out = lonlat.map(() => NaN);
    for (let i = 0; i < lonlat.length; i += LOT_3DEP) {
      const points = lonlat.slice(i, i + LOT_3DEP).map((p) => p.map((v) => Number(v.toFixed(6))));
      const corps = new URLSearchParams({
        geometry: JSON.stringify({ points, spatialReference: { wkid: 4326 } }),
        geometryType: 'esriGeometryMultipoint',
        returnFirstValueOnly: 'true',
        interpolation: 'RSP_BilinearInterpolation',
        f: 'json',
      }).toString();
      const r = await ctx.lire('https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/getSamples', {
        corps,
        // Le service rend ses erreurs avec un code 200 : ne jamais les garder comme des données.
        filtre: (json) => {
          if (!Array.isArray(json.samples)) throw new Error(`relief des États-Unis : ${json.error?.message ?? 'réponse sans altitude'}`);
          return { json: { samples: json.samples.map((/** @type {any} */ s) => ({ locationId: s.locationId, value: s.value })) }, noms: [] };
        },
      });
      // Un point sans donnée manque dans la réponse, ou y vaut « NoData ».
      for (const s of r.samples) if (s.value !== '' && s.value !== null) out[i + s.locationId] = Number(s.value);
    }
    return out;
  },
  credits: (date) => [{ source: 'Map services and data available from U.S. Geological Survey, National Geospatial Program.', licence: 'Domaine public', date }],
};

/** Nœuds par degré d'une tuile mondiale (3 601 par côté, bords communs). */
const N_HGT = 3600;
/** Rayon du lissage du relief mondial, en mètres. */
const RAYON_LISSAGE = 75;

/** Tuile mondiale d'un degré : entiers de 16 bits gros-boutistes, du nord au sud (−32 768 : rien). @param {Buffer} gz */
export function lireTuileMonde(gz) {
  const b = gunzipSync(gz);
  if (b.length !== (N_HGT + 1) ** 2 * 2) throw new Error(`relief mondial : tuile de ${b.length} octets inattendue`);
  b.swap16();
  return new Int16Array(b.buffer, b.byteOffset, b.length / 2);
}

/**
 * Surface mondiale lissée : moyenne en cloche des nœuds à moins de RAYON_LISSAGE. Sans elle, chaque pâté
 * de maisons et chaque lisière fait une bosse sur la route : à Rome, la pente du 95e centile le long de
 * quatre avenues passe de 21 à 13 %. On y perd ce qui est plus étroit que 100 m environ (talus, fossés,
 * replats d'épingles, crêtes, ravins : jusqu'à 28 m d'écart dans un ravin de montagne) ; et sous une forêt ou un
 * centre-ville continus, le sol reste plusieurs mètres trop haut.
 * @param {(i: number, j: number) => number} noeud @param {number} x @param {number} y position, en nœuds
 * @param {number} dx @param {number} dy mètres entre deux nœuds
 */
export function lisserSurface(noeud, x, y, dx, dy) {
  const rx = Math.ceil(RAYON_LISSAGE / dx);
  const ry = Math.ceil(RAYON_LISSAGE / dy);
  let s = 0;
  let poids = 0;
  for (let j = Math.floor(y) - ry; j <= Math.floor(y) + 1 + ry; j += 1)
    for (let i = Math.floor(x) - rx; i <= Math.floor(x) + 1 + rx; i += 1) {
      const z = noeud(i, j);
      const d = Math.hypot((i - x) * dx, (j - y) * dy) / RAYON_LISSAGE;
      if (d >= 1 || Number.isNaN(z)) continue;
      const w = (1 - d * d) ** 2;
      s += w * z;
      poids += w;
    }
  return poids ? s / poids : NaN;
}

const EU_DEM = { source: 'Produced using Copernicus data and information funded by the European Union - EU-DEM layers', licence: 'Copernicus, libre avec mention' };
const USGS = { source: 'SRTM and GMTED2010 courtesy of the U.S. Geological Survey', licence: 'Domaine public' };
/**
 * Mentions exigées par le relief mondial, pays par pays (carte.json : « pays »). Source : la page d'attribution
 * des tuiles (https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Un pays absent est refusé.
 * @type {Record<string, Array<{ source: string, licence: string }>>}
 */
const MENTIONS = {
  ...Object.fromEntries(
    ['allemagne', 'belgique', 'croatie', 'danemark', 'espagne', 'finlande', 'france', 'grece', 'irlande', 'italie', 'monaco', 'pays-bas', 'pologne', 'portugal', 'roumanie', 'slovenie', 'suede', 'suisse', 'tchequie'].map((p) => [p, [EU_DEM]]),
  ),
  autriche: [{ source: '© offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich', licence: 'CC BY 3.0 AT' }, EU_DEM],
  norvege: [{ source: '© Kartverket', licence: 'CC BY 4.0' }, EU_DEM],
  'royaume-uni': [{ source: '© Environment Agency copyright and/or database right 2015. All rights reserved', licence: 'Open Government Licence 3.0' }, EU_DEM],
  australie: [{ source: '© Commonwealth of Australia (Geoscience Australia) 2017', licence: 'CC BY 4.0' }, USGS],
  canada: [{ source: 'Contains information licensed under the Open Government Licence – Canada', licence: 'Open Government Licence – Canada' }, USGS],
  'nouvelle-zelande': [{ source: 'Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government. All rights reserved', licence: 'CC BY 3.0 NZ' }, USGS],
  chine: [USGS],
  russie: [USGS],
};

/** @param {any} carte @returns {Relief} */
function monde(carte) {
  const mentions = MENTIONS[carte.pays];
  if (!mentions) throw new Error(`relief « monde » : mention du pays « ${carte.pays ?? '(absent)'} » non renseignée ; ajoute « pays » à carte.json, ou sa mention dans MENTIONS (tools/maps/fournisseurs/relief.mjs). Connus : ${Object.keys(MENTIONS).join(', ')}`);
  // Le fond de la mer est dans les tuiles : ramené au niveau de la mer quand la carte en a une.
  // shortcut: une terre sous le niveau de la mer d'une carte à mer (polder) sort à 0, à reprendre pour une carte des Pays-Bas.
  const plancher = carte.mer ? 0 : -1000;
  return {
    nom: 'monde',
    tuiles: true,
    async altitudes(ctx, lonlat) {
      const pts = lonlat.map(([lon, lat]) => /** @type {[number, number]} */ ([(lon + 180) * N_HGT, (90 - lat) * N_HGT]));
      const dy = 111320 / N_HGT;
      const dxMin = dy * Math.min(...lonlat.map((p) => Math.cos(p[1] * RAD)));
      const brut = await lecteurDeNoeuds(pts, Math.ceil(RAYON_LISSAGE / dxMin), Math.ceil(RAYON_LISSAGE / dy), N_HGT, N_HGT + 1, async (tx, ty) => {
        const [lon, lat] = [tx - 180, 89 - ty];
        const ns = `${lat < 0 ? 'S' : 'N'}${String(Math.abs(lat)).padStart(2, '0')}`;
        const eo = `${lon < 0 ? 'W' : 'E'}${String(Math.abs(lon)).padStart(3, '0')}`;
        return lireTuileMonde(await ctx.lire(`https://s3.amazonaws.com/elevation-tiles-prod/skadi/${ns}/${ns}${eo}.hgt.gz`, { format: 'binaire' }));
      });
      const noeud = (/** @type {number} */ i, /** @type {number} */ j) => {
        const z = brut(i, j);
        return z === -32768 ? NaN : Math.max(plancher, z);
      };
      return pts.map(([x, y], k) => lisserSurface(noeud, x, y, dy * Math.cos((lonlat[k]?.[1] ?? 0) * RAD), dy));
    },
    credits: (date) => [...mentions, ...(carte.mer ? [{ source: 'ETOPO1, U.S. National Oceanic and Atmospheric Administration', licence: 'Domaine public' }] : [])].map((m) => ({ ...m, date })),
  };
}

/** @type {Relief} */
const reliefIgn = {
  nom: 'ign',
  // Le service rend −99 999 sans donnée, et des mélanges avec cette valeur au bord du trou (−815 m au ras d'un
  // quai de Monaco). Aucune terre qu'il couvre ne descend sous −10 m.
  altitudes: async (ctx, lonlat) => (await ign.altitudes(ctx, lonlat)).map((z) => (z < -10 ? NaN : z)),
  credits: (date) => [{ source: 'IGN, RGE ALTI (relief)', licence: 'Licence Ouverte 2.0', date }],
};

/** Relief d'une carte d'après carte.json (« relief », « ign » à défaut). @param {any} carte @returns {Relief} */
export function choisirRelief(carte) {
  const nom = carte.relief ?? 'ign';
  if (nom === 'ign') return reliefIgn;
  if (nom === 'plat') return { nom, tuiles: true, altitudes: async (_ctx, lonlat) => lonlat.map(() => 0), credits: () => [] };
  if (nom === 'japon') return japon;
  if (nom === 'etats-unis') return etatsUnis;
  if (nom === 'monde') return monde(carte);
  throw new Error(`relief « ${nom} » inconnu (connus : ign, japon, etats-unis, monde, plat)`);
}
