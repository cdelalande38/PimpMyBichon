// @ts-check
// Maillages des tronçons de décor : un assembleur par rôle de matériau (fusion_<rôle>), normales
// lissées par accumulation (les sommets non partagés donnent des faces plates), écriture GLB par
// l'écrivain des véhicules (tools/vehicles/glb-writer.mjs). Déterministe.

import { writeGlb } from '../vehicles/glb-writer.mjs';

/** Rôles des matériaux (src/data/mapTypes.ts, MapMaterialRole) et teintes plates de l'aperçu. */
export const ROLES = /** @type {const} */ ({
  chaussee: { color: '#2c2e33', metallic: 0, roughness: 0.85 },
  marquage: { color: '#e6e3d8', metallic: 0, roughness: 0.6 },
  accotement: { color: '#55524a', metallic: 0, roughness: 0.95 },
  terrain: { color: '#3c4a2e', metallic: 0, roughness: 1 },
  eau: { color: '#1d3a4f', metallic: 0, roughness: 0.15 },
  mur: { color: '#8c857a', metallic: 0, roughness: 0.9 },
  toit: { color: '#5c4035', metallic: 0, roughness: 0.85 },
  fenetre: { color: '#d8c17a', metallic: 0, roughness: 0.4 },
  ouvrage: { color: '#7e7b75', metallic: 0, roughness: 0.9 },
  glissiere: { color: '#b9bdc2', metallic: 0.7, roughness: 0.4 },
  voie: { color: '#36383d', metallic: 0, roughness: 0.9 },
  pierre: { color: '#c9bda3', metallic: 0, roughness: 0.9 },
  treillis: { color: '#6b5a48', metallic: 0, roughness: 0.7 },
  neon: { color: '#d8508c', metallic: 0, roughness: 0.6 },
});

/** Dessin du bâti de pierre et de fer (volumes.mjs) : au 1/64 de mètre ou de travée. */
const PAS_UV = 1 / 64;
/** @param {number[]} v @param {number} pas @param {(i: number) => number} o */
const quantifier = (v, pas, o) => Int16Array.from(v, (x, i) => Math.max(-32767, Math.min(32767, Math.round((x - o(i)) / pas))));
/**
 * Primitive quantifiée d'un maillage à teintes, et son pas : 1/64 m jusqu'à 1 km d'envergure, doublé au-delà.
 * @param {Assembleur} a @param {[number, number, number]} origine @param {number} material
 */
const primitiveTeintee = (a, origine, material) => {
  const n = a.normales();
  let pas = 1 / 64;
  const portee = a.pos.reduce((m, v, i) => Math.max(m, Math.abs(v - (origine[i % 3] ?? 0))), 0);
  while (portee / pas > 32767) pas *= 2;
  return {
    pas,
    primitive: {
      material,
      positions: quantifier(a.pos, pas, (i) => origine[i % 3] ?? 0),
      normals: Int8Array.from({ length: (n.length / 3) * 4 }, (_, i) => (i % 4 === 3 ? 0 : Math.round((n[Math.floor(i / 4) * 3 + (i % 4)] ?? 0) * 127))),
      uv: a.uv && quantifier(a.uv, PAS_UV, () => 0),
      couleur: Uint8Array.from(a.couleur ?? []),
      indices: Uint32Array.from(a.idx),
    },
  };
};

/** @typedef {keyof typeof ROLES} Role */

export class Assembleur {
  constructor() {
    /** @type {number[]} */
    this.pos = [];
    /** @type {number[]} */
    this.idx = [];
    /** @type {number[] | undefined} */
    this.uv = undefined;
    /** @type {Uint8Array | undefined} */
    this.rebond = undefined;
    /** @type {Float32Array | undefined} */
    this.normalesReliees = undefined;
    /** Normales sur quatre octets au lieu de douze. */
    this.compact = false;
    /** Teinte et style par sommet, quatre octets (volumes.mjs). @type {number[] | undefined} */
    this.couleur = undefined;
  }
  /** @param {number} x @param {number} y @param {number} z */
  sommet(x, y, z) {
    this.pos.push(x, y, z);
    this.uv?.push(0, 0);
    return this.pos.length / 3 - 1;
  }
  /** @param {number} x @param {number} y @param {number} z @param {number} u @param {number} v */
  sommetUV(x, y, z, u, v) {
    this.uv ??= Array(this.pos.length / 3 * 2).fill(0);
    const i = this.sommet(x, y, z);
    this.uv[i * 2] = u;
    this.uv[i * 2 + 1] = v;
    return i;
  }
  /** @param {number} a @param {number} b @param {number} c */
  tri(a, b, c) {
    this.idx.push(a, b, c);
  }
  /** Quadrilatère a b c d (sens trigonométrique vu de la face visible). @param {number} a @param {number} b @param {number} c @param {number} d */
  quad(a, b, c, d) {
    this.idx.push(a, b, c, a, c, d);
  }
  get triangles() {
    return this.idx.length / 3;
  }
  normales(terrain = false) {
    if (this.normalesReliees) return this.normalesReliees;
    const n = new Float64Array(this.pos.length);
    const p = this.pos;
    for (let t = 0; t < this.idx.length; t += 3) {
      const a = /** @type {number} */ (this.idx[t]) * 3;
      const b = /** @type {number} */ (this.idx[t + 1]) * 3;
      const c = /** @type {number} */ (this.idx[t + 2]) * 3;
      const ux = (p[b] ?? 0) - (p[a] ?? 0);
      const uy = (p[b + 1] ?? 0) - (p[a + 1] ?? 0);
      const uz = (p[b + 2] ?? 0) - (p[a + 2] ?? 0);
      const vx = (p[c] ?? 0) - (p[a] ?? 0);
      const vy = (p[c + 1] ?? 0) - (p[a + 1] ?? 0);
      const vz = (p[c + 2] ?? 0) - (p[a + 2] ?? 0);
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      // Sur les replis des talus et le dessus des tunnels, une face vue
      // uniquement du dessous ne doit pas annuler la normale du sol.
      if (terrain && ny < 0) continue;
      for (const k of [a, b, c]) {
        n[k] = (n[k] ?? 0) + nx;
        n[k + 1] = (n[k + 1] ?? 0) + ny;
        n[k + 2] = (n[k + 2] ?? 0) + nz;
      }
    }
    const out = new Float32Array(n.length);
    for (let i = 0; i < n.length; i += 3) {
      const L = Math.hypot(n[i] ?? 0, n[i + 1] ?? 0, n[i + 2] ?? 0);
      if (L > 0) {
        out[i] = (n[i] ?? 0) / L;
        out[i + 1] = (n[i + 1] ?? 0) / L;
        out[i + 2] = (n[i + 2] ?? 0) / L;
      } else out[i + 1] = 1;
    }
    return out;
  }
}

/**
 * Écrit un GLB à partir d'assembleurs par rôle (les vides sont omis), sommets relatifs à `origine`.
 * @param {string} nom nœud racine
 * @param {Map<Role, Assembleur>} parRole
 * @param {[number, number, number]} origine
 */
export function ecrireGlb(nom, parRole, origine) {
  /** @type {any[]} */
  const meshes = [];
  /** @type {any[]} */
  const materials = [];
  /** @type {any[]} */
  const nodes = [{ name: nom, children: [] }];
  let triangles = 0;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const role of /** @type {Role[]} */ (Object.keys(ROLES))) {
    const a = parRole.get(role);
    if (!a || a.triangles === 0) continue;
    const positions = new Float32Array(a.pos.length);
    for (let i = 0; i < a.pos.length; i += 3)
      for (let k = 0; k < 3; k += 1) {
        const v = /** @type {number} */ (a.pos[i + k]);
        positions[i + k] = v - /** @type {number} */ (origine[k]);
        if (v < /** @type {number} */ (min[k])) min[k] = v;
        if (v > /** @type {number} */ (max[k])) max[k] = v;
      }
    materials.push({ name: role, ...ROLES[role] });
    // L'accotement teinté d'une piste (vibreurs.mjs) garde ses flottants : il reste jointif avec la chaussée.
    const teinte = a.couleur && role !== 'accotement' && primitiveTeintee(a, origine, materials.length - 1);
    meshes.push({ name: `fusion_${role}`, primitives: [teinte ? teinte.primitive : { material: materials.length - 1, positions, normals: a.normales(), compactNormals: role === 'terrain' || a.compact, uv: a.uv && (role === 'terrain' || role === 'pierre' ? quantifier(a.uv, PAS_UV, () => 0) : Float32Array.from(a.uv)), rebond: a.rebond, couleur: a.couleur && Uint8Array.from(a.couleur), indices: Uint32Array.from(a.idx) }] });
    nodes.push({ name: `fusion_${role}`, mesh: meshes.length - 1, ...(teinte ? { scale: [teinte.pas, teinte.pas, teinte.pas] } : {}) });
    nodes[0].children.push(nodes.length - 1);
    triangles += a.triangles;
  }
  const bytes = writeGlb({ nodes, meshes, materials, generator: 'tools/maps/build.mjs' });
  return { bytes, triangles, min, max };
}

/**
 * Écrit un GLB d'objets nommés, un nœud chacun, posé à son origine (décor chargé une fois pour toute
 * la carte : fleuve, quais, ponts, monuments, rives).
 * @param {string} nom @param {Array<{ nom: string, role: Role, maille: Assembleur }>} objets
 */
export function ecrireObjets(nom, objets) {
  /** @type {any[]} */
  const meshes = [];
  /** @type {any[]} */
  const nodes = [{ name: nom, children: [] }];
  const roles = [...new Set(objets.map((o) => o.role))];
  let triangles = 0;
  for (const { nom: n, role, maille: a } of objets) {
    // Origine au milieu de la boîte : les volumes tiennent dans la quantification.
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    a.pos.forEach((v, i) => {
      min[i % 3] = Math.min(min[i % 3] ?? 0, v);
      max[i % 3] = Math.max(max[i % 3] ?? 0, v);
    });
    const origine = /** @type {[number, number, number]} */ (min.map((v, i) => Math.round((v + (max[i] ?? 0)) / 2)));
    const material = roles.indexOf(role);
    const teinte = a.couleur && primitiveTeintee(a, origine, material);
    meshes.push({
      name: n,
      primitives: [teinte ? teinte.primitive : { material, positions: Float32Array.from(a.pos, (v, i) => v - (origine[i % 3] ?? 0)), normals: a.normales(), compactNormals: true, indices: Uint32Array.from(a.idx) }],
    });
    nodes.push({ name: n, mesh: meshes.length - 1, translation: origine, ...(teinte ? { scale: [teinte.pas, teinte.pas, teinte.pas] } : {}) });
    nodes[0].children.push(nodes.length - 1);
    triangles += a.triangles;
  }
  const bytes = writeGlb({ nodes, meshes, materials: roles.map((r) => ({ name: r, ...ROLES[r] })), generator: 'tools/maps/build.mjs' });
  return { bytes, triangles };
}
