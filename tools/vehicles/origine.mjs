// @ts-check
// Modèle 3D téléchargé (GLB sans compression, licence ouverte) → matière première d'un véhicule.
//
//   node tools/vehicles/origine.mjs <source.glb> <id>
//
// Découpe le modèle en coques (les triangles qui se touchent), classe chaque triangle par la couleur de sa texture, le
// tourne vers les axes du projet (avant +X, haut +Y, droite +Z, origine au sol au centre de l'empattement ; source : avant
// +Z, comme le veut glTF) et écrit assets-src/vehicles/<id>/origine.glb : géométrie seule, un nœud par coque (`body_01`,
// la plus grosse d'abord), un matériau par teinte (`t_f0c090`), aucune texture. Les roues ne sont pas gardées (le jeu pose
// les siennes) : leurs cotes sont affichées. model.mjs relit ce fichier par lireOrigine() et donne un rôle à chaque morceau
// par coque().

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { parseGlb } from '../lib/glb.mjs';
import { writeGlb } from './glb-writer.mjs';
import { at } from './kit.mjs';

/** @typedef {import('./kit.mjs').Parts} Parts */
/** @typedef {import('../lib/glb.mjs').GlbContainer} GlbContainer */
/** @typedef {[number, number, number, number]} Couleur rouge, vert, bleu, métal (0 à 255) */
/** @typedef {{ noeud: string, p: number[], n: number[], couleur: Couleur }} Triangle */
/** @typedef {{ nom: string, triangles: number, min: number[], max: number[], teintes: Record<string, number> }} Coque */

const ROUE = /wheel_(fl|fr|rl|rr)$/;
/** Deux couleurs plus proches que cela (sur 255) sont la même teinte : l'ombre cuite dans la texture varie d'autant. */
const VOISINES = 50;
const TABLEAUX = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const COMPOSANTES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** @param {Uint8Array} octets @returns {GlbContainer} */
function ouvrir(octets) {
  // Un Buffer de Node ne se copie pas par slice() : on repart d'un Uint8Array ordinaire.
  const lu = parseGlb(new Uint8Array(octets));
  if (!lu.ok) throw new Error(`GLB illisible : ${lu.message}`);
  if (lu.container.json.extensionsRequired?.length) throw new Error(`extension non lue : ${lu.container.json.extensionsRequired.join(', ')}`);
  return lu.container;
}

/** Valeurs d'un accesseur. @param {GlbContainer} glb @param {number} i */
function lire({ json, bin }, i) {
  const a = json.accessors[i];
  const vue = json.bufferViews[a.bufferView];
  const T = TABLEAUX[/** @type {keyof typeof TABLEAUX} */ (a.componentType)];
  const k = COMPOSANTES[/** @type {keyof typeof COMPOSANTES} */ (a.type)];
  if (!T || !k || (vue.byteStride && vue.byteStride !== k * T.BYTES_PER_ELEMENT)) throw new Error(`accesseur ${i} : disposition non lue`);
  const debut = (vue.byteOffset ?? 0) + (a.byteOffset ?? 0);
  return new T(bin.slice(debut, debut + a.count * k * T.BYTES_PER_ELEMENT).buffer);
}

/** @param {number} v composante linéaire → 0 à 255 (sRGB) */
const srgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));

/** Couleur d'une primitive au point (u, v) de sa texture. @param {GlbContainer} glb @param {any} matiere */
async function pinceau(glb, matiere) {
  const pbr = matiere?.pbrMetallicRoughness ?? {};
  const [r, g, b] = pbr.baseColorFactor ?? [1, 1, 1];
  /** @param {{ index: number } | undefined} ref */
  const image = async (ref) => {
    if (!ref) return null;
    const { default: sharp } = await import('sharp');
    const vue = glb.json.bufferViews[glb.json.images[glb.json.textures[ref.index].source].bufferView];
    const { data, info } = await sharp(glb.bin.slice(vue.byteOffset ?? 0, (vue.byteOffset ?? 0) + vue.byteLength)).raw().toBuffer({ resolveWithObject: true });
    return (/** @type {number} */ u, /** @type {number} */ v) => {
      const x = Math.min(info.width - 1, Math.floor((u - Math.floor(u)) * info.width));
      const y = Math.min(info.height - 1, Math.floor((v - Math.floor(v)) * info.height));
      return data.subarray((y * info.width + x) * info.channels);
    };
  };
  const [base, metal] = [await image(pbr.baseColorTexture), await image(pbr.metallicRoughnessTexture)];
  return (/** @type {number} */ u, /** @type {number} */ v) => {
    const c = base ? base(u, v) : [srgb(r), srgb(g), srgb(b)];
    return /** @type {Couleur} */ ([at(c, 0), at(c, 1), at(c, 2), metal ? at(metal(u, v), 2) : Math.round(255 * (pbr.metallicFactor ?? 1))]);
  };
}

/** @param {number[]} a @param {number[]} b */
const ecart = (a, b) => Math.hypot(at(a, 0) - at(b, 0), at(a, 1) - at(b, 1), at(a, 2) - at(b, 2), (at(a, 3) - at(b, 3)) / 2);

/** Teintes du modèle : les couleurs les plus fréquentes, chacune représentant ses voisines. @param {Couleur[]} couleurs */
function teintesDe(couleurs) {
  /** @type {Map<string, number>} */
  const n = new Map();
  for (const c of couleurs) {
    const cle = c.map((x) => Math.min(255, Math.round(x / 16) * 16)).join();
    n.set(cle, (n.get(cle) ?? 0) + 1);
  }
  /** @type {number[][]} */
  const teintes = [];
  for (const [cle] of [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))) {
    const c = cle.split(',').map(Number);
    if (!teintes.some((t) => ecart(c, t) < VOISINES)) teintes.push(c);
  }
  return teintes;
}

/** Rang de coque de chaque triangle : deux triangles qui partagent un point (au dixième de millimètre) sont de la même. @param {Triangle[]} liste */
function coquesDe(liste) {
  /** @type {Map<string, number>} */
  const points = new Map();
  /** @type {number[]} */
  const parent = [];
  const racine = (/** @type {number} */ i) => {
    let r = i;
    while (at(parent, r) !== r) r = parent[r] = at(parent, at(parent, r));
    return r;
  };
  const sommets = liste.map(({ p }) =>
    [0, 3, 6].map((k) => {
      const cle = [0, 1, 2].map((q) => Math.round(at(p, k + q) * 1e4)).join();
      let i = points.get(cle);
      if (i === undefined) points.set(cle, (i = parent.push(parent.length) - 1));
      return i;
    }),
  );
  for (const s of sommets) for (const k of [1, 2]) parent[racine(at(s, k))] = racine(at(s, 0));
  return sommets.map((s) => racine(at(s, 0)));
}

/**
 * Convertit un modèle téléchargé.
 * @param {Uint8Array} octets @param {string} id
 * @returns {Promise<{ bytes: Uint8Array, coques: Coque[], roues: { nom: string, centre: number[], diametre: number, largeur: number }[], empattement: number }>}
 */
export async function convertir(octets, id) {
  const glb = ouvrir(octets);
  const { json } = glb;
  const scene = json.scenes[json.scene ?? 0];
  const prefixe = scene.nodes.length === 1 ? `${json.nodes[scene.nodes[0]].name}_` : '';
  /** @type {{ nom: string, mesh: number, monde: Matrix4 }[]} */
  const poses = [];
  const descendre = (/** @type {number} */ i, /** @type {Matrix4} */ dessus) => {
    const n = json.nodes[i];
    const local = n.matrix
      ? new Matrix4().fromArray(n.matrix)
      : new Matrix4().compose(new Vector3(...(n.translation ?? [0, 0, 0])), new Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new Vector3(...(n.scale ?? [1, 1, 1])));
    const monde = dessus.clone().multiply(local);
    const nom = String(n.name ?? `noeud_${i}`).replace(prefixe, '').toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    if (n.mesh !== undefined) poses.push({ nom, mesh: n.mesh, monde });
    for (const c of n.children ?? []) descendre(c, monde);
  };
  for (const i of scene.nodes) descendre(i, new Matrix4().makeRotationY(Math.PI / 2));

  const v = new Vector3();
  const roues = poses.filter((x) => ROUE.test(x.nom)).map((x) => {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const prim of json.meshes[x.mesh].primitives) {
      const p = lire(glb, prim.attributes.POSITION);
      for (let i = 0; i < p.length; i += 3) v.fromArray(p, i).applyMatrix4(x.monde).toArray().forEach((c, k) => ((min[k] = Math.min(at(min, k), c)), (max[k] = Math.max(at(max, k), c))));
    }
    return { nom: x.nom, centre: new Vector3().setFromMatrixPosition(x.monde).toArray(), diametre: at(max, 1) - at(min, 1), largeur: at(max, 2) - at(min, 2), sol: at(min, 1) };
  });
  const xs = roues.map((r) => at(r.centre, 0));
  const milieu = roues.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0;
  const sol = roues.length ? Math.min(...roues.map((r) => r.sol)) : 0;
  const recaler = new Matrix4().makeTranslation(-milieu, -sol, 0);

  /** @type {Triangle[]} */
  const liste = [];
  for (const x of poses.filter((y) => !ROUE.test(y.nom))) {
    const monde = recaler.clone().multiply(x.monde);
    for (const prim of json.meshes[x.mesh].primitives) {
      const [p, n, uv] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((a) => (prim.attributes[a] === undefined ? null : lire(glb, prim.attributes[a])));
      if (!p || !n) throw new Error(`${x.nom} : positions ou normales absentes`);
      const indices = prim.indices === undefined ? Uint32Array.from({ length: p.length / 3 }, (_, i) => i) : lire(glb, prim.indices);
      const couleur = await pinceau(glb, json.materials?.[prim.material]);
      for (let t = 0; t < indices.length; t += 3) {
        const s = [at(indices, t), at(indices, t + 1), at(indices, t + 2)];
        const milieuUv = (/** @type {number} */ k) => (uv ? s.reduce((a, i) => a + at(uv, i * 2 + k), 0) / 3 : 0);
        liste.push({
          noeud: x.nom,
          p: s.flatMap((i) => v.fromArray(p, i * 3).applyMatrix4(monde).toArray()),
          n: s.flatMap((i) => v.fromArray(n, i * 3).transformDirection(monde).toArray()),
          couleur: couleur(milieuUv(0), milieuUv(1)),
        });
      }
    }
  }

  const teintes = teintesDe(liste.map((t) => t.couleur));
  const noms = teintes.map((t) => `t_${t.slice(0, 3).map((c) => c.toString(16).padStart(2, '0')).join('')}${at(t, 3) > 64 ? '_metal' : ''}`);
  /** @type {Coque[]} */
  const coques = [];
  /** @type {Parameters<typeof writeGlb>[0]} */
  const sortie = { nodes: [{ name: id, children: [] }], meshes: [], materials: teintes.map((t, i) => ({ name: at(noms, i), color: `#${at(noms, i).slice(2, 8)}`, metallic: at(t, 3) / 255, roughness: 0.5 })) };
  for (const noeud of new Set(liste.map((t) => t.noeud))) {
    const siens = liste.filter((t) => t.noeud === noeud);
    const rang = coquesDe(siens);
    /** @type {Map<number, Triangle[]>} */
    const groupes = new Map();
    siens.forEach((t, i) => groupes.set(at(rang, i), [...(groupes.get(at(rang, i)) ?? []), t]));
    [...groupes.values()].sort((a, b) => b.length - a.length).forEach((g, k) => {
      const nom = `${noeud}_${String(k + 1).padStart(2, '0')}`;
      /** @type {Map<number, Triangle[]>} */
      const parTeinte = new Map();
      for (const t of g) {
        const i = teintes.reduce((m, c, j) => (ecart(t.couleur, c) < ecart(t.couleur, at(teintes, m)) ? j : m), 0);
        parTeinte.set(i, [...(parTeinte.get(i) ?? []), t]);
      }
      const [min, max] = [Math.min, Math.max].map((f) => [0, 1, 2].map((q) => Number(g.reduce((a, t) => f(a, at(t.p, q), at(t.p, q + 3), at(t.p, q + 6)), f === Math.min ? Infinity : -Infinity).toFixed(3))));
      coques.push({ nom, triangles: g.length, min: min ?? [], max: max ?? [], teintes: Object.fromEntries([...parTeinte].sort((a, b) => b[1].length - a[1].length).map(([i, l]) => [at(noms, i), l.length])) });
      sortie.nodes[0]?.children?.push(sortie.nodes.length);
      sortie.nodes.push({ name: nom, mesh: sortie.meshes.length });
      sortie.meshes.push({ name: nom, primitives: [...parTeinte].sort((a, b) => a[0] - b[0]).map(([material, l]) => ({ material, ...souder(l) })) });
    });
  }
  return { bytes: writeGlb(sortie), coques, roues: roues.map(({ nom, centre, diametre, largeur }) => ({ nom, diametre, largeur, centre: [at(centre, 0) - milieu, at(centre, 1) - sol, at(centre, 2)] })), empattement: roues.length ? Math.max(...xs) - Math.min(...xs) : 0 };
}

/** Sommets communs réunis (même point au dixième de millimètre, même normale). @param {Triangle[]} liste */
function souder(liste) {
  /** @type {Map<string, number>} */
  const connus = new Map();
  /** @type {number[]} */
  const positions = [];
  /** @type {number[]} */
  const normals = [];
  const indices = liste.flatMap(({ p, n }) =>
    [0, 3, 6].map((k) => {
      const point = p.slice(k, k + 3).map((x) => Math.round(x * 1e4) / 1e4);
      const normale = n.slice(k, k + 3).map((x) => Math.round(x * 1e3) / 1e3);
      const cle = `${point.join()}|${normale.join()}`;
      let i = connus.get(cle);
      if (i === undefined) {
        connus.set(cle, (i = connus.size));
        positions.push(...point);
        normals.push(...normale);
      }
      return i;
    }),
  );
  return { positions: Float32Array.from(positions), normals: Float32Array.from(normals), indices: Uint32Array.from(indices) };
}

/** Relit origine.glb : les pièces de chaque coque, avec sa teinte d'origine pour matériau. @param {string | URL} fichier @returns {Map<string, Parts>} */
export function lireOrigine(fichier) {
  const glb = ouvrir(readFileSync(fichier));
  return new Map(
    glb.json.nodes.filter((/** @type {any} */ n) => n.mesh !== undefined).map((/** @type {any} */ n) => [
      n.name,
      glb.json.meshes[n.mesh].primitives.map((/** @type {any} */ p) => {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(lire(glb, p.attributes.POSITION), 3));
        geometry.setAttribute('normal', new BufferAttribute(lire(glb, p.attributes.NORMAL), 3));
        geometry.setIndex(new BufferAttribute(lire(glb, p.indices), 1));
        return { material: glb.json.materials[p.material].name, geometry };
      }),
    ]),
  );
}

/**
 * Pièces d'une coque, avec un rôle du projet à la place de la teinte d'origine.
 * @param {Map<string, Parts>} origine @param {string} nom
 * @param {string | Record<string, string>} roles un rôle pour toute la coque, ou un par teinte (`reste` : les autres teintes)
 * @returns {Parts}
 */
export function coque(origine, nom, roles) {
  const pieces = origine.get(nom);
  if (!pieces) throw new Error(`coque « ${nom} » absente du modèle d'origine`);
  return pieces.map(({ material, geometry }) => {
    const role = typeof roles === 'string' ? roles : (roles[material] ?? roles.reste);
    if (!role) throw new Error(`coque « ${nom} » : teinte ${material} sans rôle`);
    return { material: role, geometry };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [source, id] = process.argv.slice(2);
  if (!source || !id || !/^[a-z0-9-]+$/.test(id)) throw new Error('usage : node tools/vehicles/origine.mjs <source.glb> <id>');
  const { bytes, coques, roues, empattement } = await convertir(readFileSync(source), id);
  const dossier = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets-src', 'vehicles', id);
  mkdirSync(dossier, { recursive: true });
  writeFileSync(join(dossier, 'origine.glb'), bytes);
  const f = (/** @type {number[]} */ p) => p.map((x) => x.toFixed(3)).join(' ');
  for (const c of coques) console.log(`${c.nom.padEnd(20)} ${String(c.triangles).padStart(5)}  [${f(c.min)}] à [${f(c.max)}]  ${Object.entries(c.teintes).map(([t, n]) => `${t}×${n}`).join(' ')}`);
  for (const r of roues) console.log(`${r.nom} : centre ${f(r.centre)}, diamètre ${r.diametre.toFixed(3)}, largeur ${r.largeur.toFixed(3)}`);
  console.log(`empattement ${empattement.toFixed(3)} m, ${coques.reduce((a, c) => a + c.triangles, 0)} triangles sans les roues, ${(bytes.byteLength / 1024).toFixed(0)} Ko`);
}
