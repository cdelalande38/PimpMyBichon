// @ts-check
// Modèle allégé d'un véhicule (leger.glb), fabriqué à partir de son modèle complet (body.glb) pour les
// rivaux d'une course à plusieurs : 22 000 triangles, 12 appels de dessin et 600 ko au plus, roues comprises.
//
// 1. Le véhicule de série est assemblé : la caisse sans ses variantes cachées (capot vitré, compartiment, options
//    non posées), le volant et les sièges d'origine, les roues d'origine à leur cote, le moteur à l'air libre.
// 2. Chaque pièce va dans une matière de l'allégé : la peinture (une seule), le divers et le chrome (couleurs de
//    sommets), le verre, les phares, les feux arrière ; chaque roue est d'une seule matière.
// 3. Ce qui ne se voit d'aucun côté part : une quarantaine de vues, du dessus, des côtés et au ras du sol, le verre laissant voir.
// 4. Le reste est simplifié à erreur égale partout (meshoptimizer, livré avec three) : l'erreur est cherchée
//    par dichotomie pour tenir le budget. Les sommets gardent leur normale d'origine, donc aucune facette ;
//    elle est refaite là où la forme simplifiée s'en écarte trop.
//
// Node seul, déterministe. Appelé par tools/vehicles/build.mjs après body.glb ; lu par src/data/vehicles.ts (manifesteLeger).

import { readFileSync } from 'node:fs';
import { Box3, LatheGeometry, Matrix4, Quaternion, Vector2, Vector3 } from 'three';
// @ts-expect-error -- module livré avec three, sans types
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { parseGlb } from '../lib/glb.mjs';
import { srgbHexToLinear, writeGlb } from './glb-writer.mjs';
import * as habitacle from './habitacle.mjs';
import { rolePbr } from './kit.mjs';
import * as moteurs from './moteurs.mjs';
import { readCatalogue, rimFile, tireFile } from './roues.mjs';

export const LEGER = 'leger.glb';
/** Budget d'un allégé, roues comprises ; `reserve` : les embouts d'échappement que l'app pose elle-même (exhaust.tips). */
export const LEGER_MAX = Object.freeze({ triangles: 22_000, drawCalls: 12, bytes: 600_000, reserve: 1_500 });

/** Triangles d'une roue, selon leur nombre `n` : assez pour qu'un pneu reste rond à 6 m. @param {number} n */
const trianglesRoue = (n) => Math.max(1_250, Math.min(2_500, Math.floor(6_400 / n)));

/** @typedef {'peinture' | 'divers' | 'chrome' | 'verre' | 'phare' | 'feu'} Groupe */
/** @typedef {{ groupe: Groupe, couleur: number[], gomme?: boolean, chromee?: boolean }} Look */
/** Maillage en sommets libres : trois positions, trois normales et une couleur par triangle, et sa matière.
 * @typedef {{ pos: number[], nor: number[], look: Look[], deux: boolean[] }} Soupe */
/** @typedef {{ noeuds: string[], matiere: any, monde: Matrix4, pos: Float32Array, nor: Float32Array, index: ArrayLike<number> }} Piece */

/** Réglages d'un rôle de matière du kit, tous renseignés. @param {string} nom */
const role = (nom) => ({ color: '#ffffff', metallic: 0, roughness: 0.5, ...rolePbr(nom) });
/** Finitions de métal nu : la pièce va au chrome, teintée. */
const METAUX = new Set(['chrome', 'chrome-colore', 'metallise']);
/** @type {Look} */
const CHROME_DE_ZONE = { groupe: 'chrome', couleur: [1, 1, 1] };
/** Un métal d'origine dans une matière de zone chromée : même reflet qu'à part. @type {Map<Look, Look>} */
const ETEINTS = new Map();
/** @param {Look} l @returns {Look} */
function eteint(l) {
  const vu = ETEINTS.get(l) ?? { ...l, couleur: l.couleur.map((v) => v * 0.4) };
  ETEINTS.set(l, vu);
  return vu;
}
/** @type {Look} */
const CHROME_PEINT = { groupe: 'chrome', couleur: [0.22, 0.24, 0.27] };
/** Tolérance de l'erreur de chaque matière : plus fine là où l'œil se pose, plus lâche dans l'ombre. */
const FINESSE = Object.freeze({ peinture: 0.5, divers: 1.15, chrome: 1.3, verre: 0.8, phare: 0.7, feu: 0.7 });

/** @returns {Soupe} */
const soupe = () => ({ pos: [], nor: [], look: [], deux: [] });

/** Pièces d'un GLB (nœuds emboîtés, matrices comprises) et ancres (nœuds sans maillage). @param {Uint8Array} bytes */
function lire(bytes) {
  const parsed = parseGlb(bytes);
  if (!parsed.ok) throw new Error(`GLB illisible : ${parsed.message}`);
  const { json, bin } = parsed.container;
  const types = /** @type {Record<number, any>} */ ({ 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array });
  /** @param {number} i */
  const accesseur = (i) => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    const T = types[a.componentType];
    const n = a.type === 'SCALAR' ? 1 : 3;
    const pas = v.byteStride ?? n * T.BYTES_PER_ELEMENT;
    const debut = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const octets = n * T.BYTES_PER_ELEMENT;
    const serre = new Uint8Array(a.count * octets);
    for (let k = 0, o = debut - bin.byteOffset; k < serre.length; k += 1) serre[k] = bin[o + Math.floor(k / octets) * pas + (k % octets)] ?? 0;
    return new T(serre.buffer);
  };
  /** @type {Piece[]} */
  const pieces = [];
  /** @type {{ nom: string, monde: Matrix4 }[]} */
  const ancres = [];
  /** @param {number} i @param {Matrix4} parent @param {string[]} chemin */
  const visiter = (i, parent, chemin) => {
    const n = json.nodes[i];
    const local = n.matrix
      ? new Matrix4().fromArray(n.matrix)
      : new Matrix4().compose(new Vector3(...(n.translation ?? [0, 0, 0])), new Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new Vector3(...(n.scale ?? [1, 1, 1])));
    const monde = parent.clone().multiply(local);
    const noeuds = [...chemin, String(n.name)];
    if (n.mesh === undefined) ancres.push({ nom: String(n.name), monde });
    else
      for (const p of json.meshes[n.mesh].primitives)
        pieces.push({ noeuds, matiere: json.materials[p.material] ?? {}, monde, pos: accesseur(p.attributes.POSITION), nor: accesseur(p.attributes.NORMAL), index: accesseur(p.indices) });
    for (const c of n.children ?? []) visiter(c, monde, noeuds);
  };
  for (const i of json.scenes[json.scene ?? 0].nodes) visiter(i, new Matrix4(), []);
  return { pieces, ancres };
}

/** Ajoute une pièce, déplacée par `m`, dans une soupe. @param {Soupe} s @param {Piece} p @param {Matrix4} m @param {Look} look */
function verser(s, p, m, look) {
  const v = new Vector3();
  const miroir = m.determinant() < 0;
  for (let t = 0; t + 2 < p.index.length; t += 3) {
    for (const k of miroir ? [0, 2, 1] : [0, 1, 2]) {
      const i = /** @type {number} */ (p.index[t + k]) * 3;
      v.set(p.pos[i] ?? 0, p.pos[i + 1] ?? 0, p.pos[i + 2] ?? 0).applyMatrix4(m);
      s.pos.push(v.x, v.y, v.z);
      v.set(p.nor[i] ?? 0, p.nor[i + 1] ?? 0, p.nor[i + 2] ?? 0).transformDirection(m);
      s.nor.push(v.x, v.y, v.z);
    }
    s.look.push(look);
    s.deux.push(p.matiere.doubleSided === true);
  }
}

/**
 * Matière de l'allégé pour une pièce : sa zone de peinture (manifeste), une optique, un rôle, ou ce que le modèle lui donne.
 * @param {any} manifest @param {any} matiere @param {boolean} dedans pièce de l'habitacle : ses voyants ne sont pas des feux
 * @returns {Look}
 */
function lookDe(manifest, matiere, dedans) {
  const nom = String(matiere.name ?? '');
  const zone = manifest.zones.find((/** @type {any} */ z) => z.materials.includes(nom) || nom === `paint_${z.id}`);
  if (zone) {
    if (zone.group === 'carrosserie' && zone.linked !== false) return { groupe: 'peinture', couleur: [1, 1, 1] };
    return { groupe: METAUX.has(zone.paint.finish) ? 'chrome' : 'divers', couleur: srgbHexToLinear(zone.paint.color), chromee: zone.paint.finish === 'chrome' };
  }
  const { adapt, lights } = manifest;
  if (nom === 'glass' || adapt?.glass?.materials.includes(nom)) return dedans ? { groupe: 'divers', couleur: [0.02, 0.02, 0.025] } : { groupe: 'verre', couleur: [1, 1, 1] };
  if (!dedans && lights?.front?.includes(nom)) return { groupe: 'phare', couleur: [1, 1, 1] };
  if (!dedans && lights?.rear?.includes(nom)) return { groupe: 'feu', couleur: [1, 1, 1] };
  const lampe = adapt?.lamps?.find((/** @type {any} */ l) => l.materials.includes(nom));
  if (lampe) return { groupe: 'divers', couleur: srgbHexToLinear(lampe.color) };
  const pbr = matiere.pbrMetallicRoughness ?? {};
  if (nom === 'signal' || nom === 'tail' || nom === 'lamp') return { groupe: 'divers', couleur: srgbHexToLinear(role(nom).emissive ?? role(nom).color) };
  const logo = adapt?.plainMaterials?.includes(nom) ? adapt.plainColor : adapt?.logoTextures?.find((/** @type {any} */ l) => l.material === nom)?.color;
  if (logo) return { groupe: 'divers', couleur: srgbHexToLinear(logo) };
  // Une matière texturée sans teinte : un gris moyen, le blanc du facteur par défaut serait faux.
  const couleur = pbr.baseColorFactor?.slice(0, 3) ?? (pbr.baseColorTexture ? [0.14, 0.14, 0.15] : [0.8, 0.8, 0.82]);
  return { groupe: (pbr.metallicFactor ?? 1) >= 0.75 ? 'chrome' : 'divers', couleur };
}

/** Repère droit d'un nœud (déplacement et rotation seuls), et ce qui reste (échelle). @param {Matrix4} m */
function repere(m) {
  const t = new Vector3();
  const q = new Quaternion();
  m.decompose(t, q, new Vector3());
  return { t, q, m: new Matrix4().compose(t, q, new Vector3(1, 1, 1)) };
}

/**
 * Les roues : jante et pneu d'origine du catalogue, à la cote de l'essieu (même recalage que l'app :
 * src/scene/vehicle/wheels.ts, remapTire et jumeler), avec ce que le nœud porte déjà (disque, étrier).
 * @param {any} manifest @param {ReturnType<typeof lire>} modele @param {string} partage dossier public/assets/shared @param {number} sol hauteur du sol dans le modèle
 */
function assemblerRoues(manifest, modele, partage, sol) {
  const { fit, nodes = [] } = manifest.wheels;
  const estRoue = (/** @type {string} */ nom) => /^(roue|wheel)_/i.test(nom) || nodes.includes(nom);
  const ancres = modele.ancres.filter((a) => estRoue(a.nom)).concat(
    [...new Map(modele.pieces.filter((p) => estRoue(p.noeuds.at(-1) ?? '')).map((p) => [p.noeuds.at(-1) ?? '', { nom: p.noeuds.at(-1) ?? '', monde: p.monde }])).values()],
  );
  const catalogue = /** @type {any} */ (readCatalogue());
  const genre = manifest.kind === 'bike' ? 'bike' : 'car';
  const ref = catalogue.reference[genre];
  const zone = manifest.zones.find((/** @type {any} */ z) => z.id === fit.zone);
  const lireRoue = (/** @type {string} */ f) => lire(readFileSync(`${partage}/wheels/${f}`)).pieces;
  const jante = fit.own ? [] : lireRoue(rimFile(fit.rim));
  const pneu = fit.own ? [] : lireRoue(tireFile(fit.tire, genre));
  const flanc = srgbHexToLinear(catalogue.tires.find((/** @type {any} */ t) => t.id === fit.tire).color);
  return ancres.map(({ nom, monde }, rang) => {
    const pose = repere(monde);
    const inverse = pose.m.clone().invert();
    const s = soupe();
    for (const p of modele.pieces) if (p.noeuds.includes(nom)) verser(s, p, inverse.clone().multiply(p.monde), { ...lookDe(manifest, p.matiere, false), gomme: fit.own?.tire.includes(p.matiere.name) === true });
    if (!fit.own) {
      const avant = pose.t.x > 0;
      const cote = avant ? fit.front : (fit.rear ?? fit.front);
      const largeur = cote.width / 1000;
      const rim = (cote.diameter * 0.0254) / 2;
      const outer = rim + (largeur * cote.aspect) / 100;
      // La roue touche le sol, comme dans l'app (mountWheels).
      pose.t.y = sol + outer;
      const echelle = new Matrix4().makeScale(rim / ref.rim, rim / ref.rim, largeur / ref.width);
      for (const p of jante) verser(s, p, echelle.clone().multiply(p.monde), lookDe(manifest, p.matiere, false));
      for (const p of pneu) {
        const pos = p.pos.slice();
        for (let i = 0; i < pos.length; i += 3) {
          const x = pos[i] ?? 0;
          const y = pos[i + 1] ?? 0;
          const rho = Math.hypot(x, y);
          const r = rho <= ref.rim ? rim - (ref.rim - rho) : rim + ((rho - ref.rim) * (outer - rim)) / (ref.outer - ref.rim);
          const k = rho > 1e-9 ? r / rho : 1;
          pos.set([x * k, y * k, ((pos[i + 2] ?? 0) * largeur) / ref.width], i);
        }
        const blanc = /^paint_flanc/.test(p.matiere.name) && (flanc[0] ?? 0) > 0.2;
        // Le flanc blanc un cheveu devant la gomme, que la simplification ferait passer devant lui par endroits.
        if (blanc) for (let i = 2; i < pos.length; i += 3) pos[i] = (pos[i] ?? 0) + Math.sign(pos[i] ?? 0) * 0.006;
        verser(s, { ...p, pos }, p.monde, blanc ? { groupe: 'divers', couleur: flanc } : { ...lookDe({ zones: [] }, p.matiere, false), couleur: /^paint_flanc/.test(p.matiere.name) ? flanc : srgbHexToLinear(role('rubber').color), gomme: true });
      }
      if (fit.twin && !avant) {
        const w = largeur / 2;
        const h = outer - rim;
        const profil = [[rim, -0.8 * w], [rim + 0.88 * h, -0.95 * w], [outer, -0.8 * w], [outer, 0.8 * w], [rim + 0.88 * h, 0.95 * w], [rim, 0.8 * w]];
        const g = new LatheGeometry(profil.map(([r, z]) => new Vector2(r, z)), 24).rotateX(Math.PI / 2).translate(0, 0, -(2 * w + 0.03));
        const [p, n, i] = [g.getAttribute('position').array, g.getAttribute('normal').array, g.index?.array ?? []];
        verser(s, { noeuds: [], matiere: {}, monde: new Matrix4(), pos: Float32Array.from(p), nor: Float32Array.from(n), index: i }, new Matrix4(), { groupe: 'divers', couleur: srgbHexToLinear(role('rubber').color), gomme: true });
      }
    }
    const metal = METAUX.has(zone.paint.finish);
    // Un enjoliveur chromé sur une jante peinte : gris, la matière commune de la roue ne le ferait briller que blanc.
    if (!metal) s.look = s.look.map((l) => (l.groupe === 'chrome' ? CHROME_PEINT : l));
    // Conventions du modèle : roue_*, même pour un vrai modèle dont les nœuds ont d'autres noms.
    return { nom: nom.startsWith('roue_') ? nom : `roue_${rang + 1}`, source: nom, pose, soupe: s, metal };
  });
}

/** La caisse de série, habitacle et moteur à l'air libre compris, sans les roues. @param {any} manifest @param {ReturnType<typeof lire>} modele @param {string} partage */
function assemblerCaisse(manifest, modele, partage, /** @type {string[]} */ roues) {
  const caisse = soupe();
  const dedans = soupe();
  const capot = manifest.pieces?.capot;
  const absents = new Set([capot?.glazed, capot?.bay, ...roues, ...(manifest.wheels?.grounded ?? [])]);
  for (const poste of Object.values(manifest.pieces ?? {}))
    for (const [option, noms] of Object.entries(/** @type {any} */ (poste).nodes ?? {})) if (option !== /** @type {any} */ (poste).default) for (const nom of noms) absents.add(nom);
  const interieurs = manifest.lights?.interior ?? [];
  for (const p of modele.pieces) {
    if (p.noeuds.some((n) => absents.has(n))) continue;
    const interieur = p.noeuds.some((n) => n === 'habitacle' || interieurs.includes(n) || /^interior/i.test(n));
    verser(interieur ? dedans : caisse, p, p.monde, lookDe(manifest, p.matiere, interieur));
  }
  const { interior, engine } = manifest;
  const poser = (/** @type {string} */ fichier, /** @type {string} */ ancre, /** @type {number} */ echelle, /** @type {(nom: string) => Look | undefined} */ interieur) => {
    const a = modele.ancres.find((x) => x.nom === ancre);
    if (!a) return;
    const m = a.monde.clone().multiply(new Matrix4().makeScale(echelle, echelle, echelle));
    for (const p of lire(readFileSync(`${partage}/habitacle/${fichier}`)).pieces) verser(dedans, p, m.clone().multiply(p.monde), interieur(p.matiere.name) ?? lookDe(manifest, p.matiere, true));
  };
  if (interior && !interior.seatNodes) {
    const { anchors, steering } = habitacle.readCatalogue();
    const volant = /** @type {any} */ (steering.find((x) => x.id === interior.steering.default));
    poser(habitacle.steeringFile(volant.id), anchors.steering, 1, (nom) => (nom === 'paint_volant' ? { groupe: 'divers', couleur: srgbHexToLinear(volant.color) } : undefined));
    // Sans zone de sellerie, l'app habille les sièges du cuir d'origine (src/scene/vehicle/habitacle.ts).
    const cuir = (/** @type {string} */ nom) => (nom === 'paint_sellerie' && !interior.seats.zone ? { groupe: /** @type {Groupe} */ ('divers'), couleur: srgbHexToLinear(role('leather').color) } : undefined);
    for (const nom of anchors.seats) poser(habitacle.seatFile(interior.seats.default), nom, interior.seats.scale ?? 1, cuir);
  }
  if (engine?.pose?.apparent) {
    const famille = /** @type {any} */ (moteurs.readCatalogue().familles.find((f) => f.id === engine.model));
    const retires = new Set([moteurs.SUPPORT_NODE]);
    for (const { echange } of famille.pieces) for (const o of echange?.options ?? []) if (o.id !== echange.origine) for (const n of Object.keys(o.noeuds)) retires.add(`${moteurs.PART_PREFIX}${n}`);
    const [x, y, z] = engine.pose.position;
    const e = engine.pose.scale ?? 1;
    // Repère du véhicule posé (centré, au sol) : l'écart est rendu par `centrage`.
    const m = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), ((engine.pose.yaw ?? 0) * Math.PI) / 180), new Vector3(e, e, e));
    for (const p of lire(readFileSync(`${partage}/engines/${moteurs.engineFile(engine.model)}`)).pieces) if (!p.noeuds.some((n) => retires.has(n))) verser(dedans, p, m.clone().multiply(p.monde), lookDe({ zones: [] }, p.matiere, false));
  }
  return { caisse, dedans };
}

/** Pas de la grille de vue, et jeu de profondeur d'un point tenu pour visible, en mètres. */
const PIXEL = 0.007;
const JEU = 0.004;
/** Vues réparties sur la sphère, et points d'essai d'un triangle (barycentriques). */
const VUES = 72;
const ESSAIS = /** @type {const} */ ([[1 / 3, 1 / 3], [0.8, 0.1], [0.1, 0.8], [0.1, 0.1], [0.45, 0.45], [0.45, 0.1], [0.1, 0.45]]);

/**
 * Triangles vus d'au moins une direction : une image de profondeur par vue (sans perspective), le verre ne cache rien.
 * Un triangle se voit s'il gagne une case, ou si l'un de ses points d'essai affleure.
 * @param {Soupe[]} soupes @param {number} bas composante verticale la plus basse des directions de vue (−1 : de partout)
 * @returns {Uint8Array[]} par soupe, 1 par triangle vu
 */
function visibles(soupes, bas) {
  // `any` : la boucle ne lit que des rangs valides, une vérification par case la ralentirait pour rien.
  const pos = /** @type {any} */ (Float32Array.from(soupes.flatMap((s) => s.pos)));
  const n = pos.length / 9;
  const verre = Uint8Array.from(soupes.flatMap((s) => s.look), (l) => (l.groupe === 'verre' ? 1 : 0));
  const deux = Uint8Array.from(soupes.flatMap((s) => s.deux), Number);
  const vu = new Uint8Array(n);
  const q = /** @type {any} */ (new Float32Array(pos.length));
  for (let d = 0; d < VUES; d += 1) {
    const dy = 1 - (2 * (d + 0.5)) / VUES;
    if (dy < bas) continue;
    const phi = d * Math.PI * (3 - Math.sqrt(5));
    const axe = new Vector3(Math.cos(phi) * Math.sqrt(1 - dy * dy), dy, Math.sin(phi) * Math.sqrt(1 - dy * dy));
    const u = new Vector3().crossVectors(Math.abs(dy) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0), axe).normalize();
    const v = new Vector3().crossVectors(axe, u);
    // Sommets projetés, en cases ; profondeur croissante vers l'œil.
    let u0 = Infinity;
    let v0 = Infinity;
    let u1 = -Infinity;
    let v1 = -Infinity;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i];
      const y = pos[i + 1];
      const z = pos[i + 2];
      const a = (x * u.x + y * u.y + z * u.z) / PIXEL;
      const b = (x * v.x + y * v.y + z * v.z) / PIXEL;
      q[i] = a;
      q[i + 1] = b;
      q[i + 2] = x * axe.x + y * axe.y + z * axe.z;
      if (a < u0) u0 = a;
      if (a > u1) u1 = a;
      if (b < v0) v0 = b;
      if (b > v1) v1 = b;
    }
    for (let i = 0; i < q.length; i += 3) {
      q[i] += 1 - u0;
      q[i + 1] += 1 - v0;
    }
    const W = Math.ceil(u1 - u0) + 3;
    const H = Math.ceil(v1 - v0) + 3;
    const prof = /** @type {any} */ (new Float32Array(W * H).fill(-Infinity));
    const gagnant = new Int32Array(W * H).fill(-1);
    const face = new Uint8Array(n);
    // Les pièces pleines d'abord ; le verre ensuite, qui ne cache rien.
    for (const passe of [0, 1])
      for (let t = 0; t < n; t += 1) {
        if (verre[t] !== passe) continue;
        const i = t * 9;
        const ax = q[i];
        const ay = q[i + 1];
        const bx = q[i + 3];
        const by = q[i + 4];
        const cx = q[i + 6];
        const cy = q[i + 7];
        const aire = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        if (aire === 0 || (aire < 0 && !deux[t])) continue;
        face[t] = 1;
        if (passe && vu[t]) continue;
        const az = q[i + 2];
        const bz = q[i + 5];
        const cz = q[i + 8];
        const y1 = Math.max(ay, by, cy);
        const x0 = Math.ceil(Math.min(ax, bx, cx));
        const x1 = Math.max(ax, bx, cx);
        for (let y = Math.ceil(Math.min(ay, by, cy)); y <= y1; y += 1)
          for (let x = x0; x <= x1; x += 1) {
            const l1 = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / aire;
            const l2 = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / aire;
            const l3 = 1 - l1 - l2;
            if (l1 < 0 || l2 < 0 || l3 < 0) continue;
            const z = l1 * az + l2 * bz + l3 * cz;
            const c = y * W + x;
            if (z <= prof[c]) continue;
            if (passe) vu[t] = 1;
            else {
              prof[c] = z;
              gagnant[c] = t;
            }
          }
      }
    for (const t of gagnant) if (t >= 0) vu[t] = 1;
    for (let t = 0; t < n; t += 1) {
      if (vu[t] || !face[t]) continue;
      const i = t * 9;
      for (const [a, b] of ESSAIS) {
        const c = 1 - a - b;
        const x = Math.round(a * q[i] + b * q[i + 3] + c * q[i + 6]);
        const y = Math.round(a * q[i + 1] + b * q[i + 4] + c * q[i + 7]);
        if (a * q[i + 2] + b * q[i + 5] + c * q[i + 8] >= prof[y * W + x] - JEU) {
          vu[t] = 1;
          break;
        }
      }
    }
  }
  let o = 0;
  return soupes.map((s) => vu.slice(o, (o += s.look.length)));
}

/** Maillage indexé, sommets soudés. @typedef {{ pos: Float32Array, attr: Float32Array, index: Uint32Array }} Maille */

/** Deux normales plus proches que cet angle (cosinus) se fondent, et la plus grande face garde la sienne : un panneau reste plat, son arrondi porte la différence. */
const MEME_NORMALE = Math.cos((22 * Math.PI) / 180);

/** Soude les triangles retenus d'une soupe. @param {Soupe} s @param {(t: number) => boolean} garder @returns {Maille} */
function souder(s, garder) {
  /** Par position et couleur : les sommets déjà faits, un par normale. @type {Map<string, number[]>} */
  const vus = new Map();
  /** @type {number[]} */ const pos = [];
  /** @type {number[]} */ const attr = [];
  /** @type {number[]} */ const index = [];
  const aire = (/** @type {number} */ t) => {
    const [a, b, c] = [0, 3, 6].map((k) => new Vector3().fromArray(s.pos, t * 9 + k));
    return /** @type {Vector3} */ (b).sub(/** @type {Vector3} */ (a)).cross(/** @type {Vector3} */ (c).sub(/** @type {Vector3} */ (a))).length();
  };
  const faces = s.look.flatMap((_, t) => (garder(t) ? [{ t, a: aire(t) }] : [])).sort((x, y) => y.a - x.a || x.t - y.t);
  for (const { t } of faces) {
    const { couleur } = /** @type {Look} */ (s.look[t]);
    const tri = [0, 1, 2].map((k) => {
      const i = (t * 3 + k) * 3;
      const p = s.pos.slice(i, i + 3).map((v) => Math.round(v * 2e4) / 2e4);
      const n = s.nor.slice(i, i + 3);
      const cle = `${p}|${couleur}`;
      const freres = vus.get(cle) ?? [];
      let r = freres.find((f) => n.reduce((somme, v, c) => somme + v * (attr[f * 6 + c] ?? 0), 0) > MEME_NORMALE);
      if (r === undefined) {
        r = pos.length / 3;
        vus.set(cle, [...freres, r]);
        pos.push(...p);
        attr.push(...n, ...couleur);
      }
      return r;
    });
    if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) index.push(...tri);
  }
  return { pos: Float32Array.from(pos), attr: Float32Array.from(attr), index: Uint32Array.from(index) };
}

/** Une normale qui se retourne vaut cette erreur de forme, en mètres ; une couleur qui change, la seconde. */
const POIDS = Object.freeze({ normale: 0.05, couleur: 0.03 });

/** Simplifie une maille à une erreur donnée (m) ; `libre` : même à travers une arête vive ou un changement de couleur. @param {Maille} m @param {number} erreur @param {boolean} libre @returns {Uint32Array} */
function simplifier(m, erreur, libre) {
  if (m.index.length === 0) return m.index;
  // Les poids se comptent en part de la plus grande dimension du maillage, l'erreur en mètres.
  const taille = MeshoptSimplifier.getScale(m.pos, 3);
  const [n, c] = [POIDS.normale / taille, POIDS.couleur / taille];
  return MeshoptSimplifier.simplifyWithAttributes(m.index, m.pos, 3, m.attr, 6, [n, n, n, c, c, c], null, 0, erreur, ['ErrorAbsolute', 'Prune', ...(libre ? [/** @type {const} */ ('Permissive')] : [])])[0];
}

/** Au-delà de cette erreur (m), mieux vaut simplifier à travers les arêtes vives que déformer davantage. */
const ERREUR_FRANCHE = 0.006;

/** Indices des mailles à la plus petite erreur qui tient dans `cible` triangles. @param {{ maille: Maille, finesse: number, libre?: boolean }[]} mailles @param {number} cible */
function simplifierTout(mailles, cible) {
  const chercher = (/** @type {boolean} */ libre) => {
    let [bas, haut] = [Math.log(1e-4), Math.log(0.12)];
    const essai = (/** @type {number} */ e) => mailles.map(({ maille, finesse, libre: seul }) => simplifier(maille, Math.exp(e) * finesse, libre || seul === true));
    let meilleur = essai(haut);
    for (let k = 0; k < 11; k += 1) {
      const milieu = (bas + haut) / 2;
      const r = essai(milieu);
      if (r.reduce((somme, i) => somme + i.length / 3, 0) <= cible) [meilleur, haut] = [r, milieu];
      else bas = milieu;
    }
    return { indices: meilleur, erreur: Math.exp(haut) };
  };
  const franc = chercher(false);
  if (franc.erreur <= ERREUR_FRANCHE) return franc;
  const libre = chercher(true);
  return libre.erreur < franc.erreur ? libre : franc;
}

/** Au-delà de cet écart (cosinus) avec sa face, une normale d'origine n'éclaire plus juste la forme simplifiée ; elle est refaite avec les faces voisines à moins de l'angle suivant. */
const NORMALE_FAUSSE = Object.freeze({ brillant: Math.cos((20 * Math.PI) / 180), autres: Math.cos((55 * Math.PI) / 180) });
/** Deux normales refaites plus proches que cet angle : un seul sommet. */
const MEME_SOMMET = Math.cos((25 * Math.PI) / 180);
const MEME_FACE = Math.cos((35 * Math.PI) / 180);

/** Normale de chaque coin d'une maille simplifiée : celle du sommet, ou refaite sur la forme simplifiée. @param {Maille} m @param {Uint32Array} index @param {number} fausse @returns {Vector3[]} */
function normalesDesCoins(m, index, fausse) {
  const point = (/** @type {number} */ i) => new Vector3().fromArray(m.pos, i * 3);
  const cle = (/** @type {number} */ i) => m.pos.subarray(i * 3, i * 3 + 3).join();
  /** Faces (normale longue du double de leur aire) autour de chaque position. @type {Map<string, Vector3[]>} */
  const autour = new Map();
  /** @type {Vector3[]} */ const faces = [];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = /** @type {[number, number, number]} */ ([...index.subarray(t, t + 3)]);
    const f = point(b).sub(point(a)).cross(point(c).sub(point(a)));
    faces.push(f);
    for (const i of [a, b, c]) autour.set(cle(i), [...(autour.get(cle(i)) ?? []), f]);
  }
  return Array.from(index, (i, k) => {
    const n = new Vector3().fromArray(m.attr, i * 6).normalize();
    const f = /** @type {Vector3} */ (faces[Math.floor(k / 3)]);
    const l = f.length();
    if (l === 0 || n.dot(f) >= fausse * l) return n;
    const somme = new Vector3();
    for (const v of autour.get(cle(i)) ?? []) if (v.dot(f) >= MEME_FACE * l * v.length()) somme.add(v);
    return somme.normalize();
  });
}

/** Réunit des mailles simplifiées en une primitive ; ses sommets inutiles partent. @param {{ maille: Maille, index: Uint32Array }[]} parts @param {number} material @param {boolean} couleurs @param {boolean} brillant ses reflets montreraient une normale approximative */
function primitive(parts, material, couleurs, brillant) {
  /** @type {number[]} */ const positions = [];
  /** @type {number[]} */ const normals = [];
  /** @type {number[]} */ const couleur = [];
  /** @type {number[]} */ const indices = [];
  for (const { maille, index } of parts) {
    const normales = normalesDesCoins(maille, index, brillant ? NORMALE_FAUSSE.brillant : NORMALE_FAUSSE.autres);
    /** Sommets déjà écrits d'un sommet d'origine, un par normale. @type {Map<number, { n: Vector3, r: number }[]>} */
    const rangs = new Map();
    index.forEach((i, k) => {
      const n = /** @type {Vector3} */ (normales[k]);
      const freres = rangs.get(i) ?? [];
      let r = freres.find((f) => f.n.dot(n) > MEME_SOMMET)?.r;
      if (r === undefined) {
        r = positions.length / 3;
        rangs.set(i, [...freres, { n, r }]);
        positions.push(...maille.pos.subarray(i * 3, i * 3 + 3));
        // Un octet par composante, le quatrième de bourrage (glb-writer.mjs).
        normals.push(...n.toArray().map((v) => Math.round(v * 127)), 0);
        couleur.push(...[...maille.attr.subarray(i * 6 + 3, i * 6 + 6)].map((v) => Math.round(Math.min(1, v) * 255)), 255);
      }
      indices.push(r);
    });
  }
  return { material, positions: Float32Array.from(positions), normals: Int8Array.from(normals), indices: Uint32Array.from(indices), ...(couleurs ? { couleur: Uint8Array.from(couleur) } : {}) };
}

/**
 * Fabrique le modèle allégé d'un véhicule.
 * @param {any} manifest vehicle.json @param {Uint8Array} complet body.glb @param {string} partage dossier public/assets/shared, déjà fabriqué
 * @param {readonly number[]} centrage écart entre le repère du modèle et celui du véhicule posé (compartiment.mjs, poseOffset)
 * @returns {Promise<{ bytes: Uint8Array, erreur: number }>} `erreur` : plus grand écart de forme de la caisse, en mètres
 */
export async function fabriquerLeger(manifest, complet, partage, centrage) {
  await MeshoptSimplifier.ready;
  const decalage = new Vector3(centrage[0], centrage[1], centrage[2]);
  if (manifest.engine?.pose?.apparent) manifest = { ...manifest, engine: { ...manifest.engine, pose: { ...manifest.engine.pose, position: new Vector3(...manifest.engine.pose.position).add(decalage).toArray() } } };
  const modele = lire(complet);
  const roues = assemblerRoues(manifest, modele, partage, decalage.y);
  const { caisse, dedans } = assemblerCaisse(manifest, modele, partage, roues.map((r) => r.source));

  // Les noms du manifeste pour le verre et les optiques : l'app les règle comme celles du modèle complet.
  const zone = manifest.zones.find((/** @type {any} */ z) => z.group === 'carrosserie' && z.linked !== false);
  const metal = roues.some((r) => r.metal);
  // Un chrome de zone reflète plus fort que le chrome d'origine : la matière commune prend le nom de sa zone, le reste s'assombrit d'autant.
  const chromee = (/** @type {any} */ z) => z.paint.finish === 'chrome';
  const zoneChrome = manifest.zones.find((/** @type {any} */ z) => z.id !== manifest.wheels.fit.zone && chromee(z));
  if (zoneChrome) for (const s of [caisse, dedans]) s.look = s.look.map((l) => (l.groupe !== 'chrome' ? l : l.chromee ? CHROME_DE_ZONE : eteint(l)));
  /** @type {import('./glb-writer.mjs').GlbMaterial[]} */
  const materials = [
    { name: `paint_${zone.id}`, color: zone.paint.color, metallic: 0, roughness: 0.4 },
    { name: 'divers', color: '#ffffff', metallic: 0, roughness: 0.55 },
    { name: zoneChrome ? `paint_${zoneChrome.id}` : 'chrome', color: '#ffffff', metallic: 1, roughness: 0.1 },
    { ...role('glass'), name: manifest.adapt?.glass?.materials[0] ?? 'glass' },
    { ...role('lamp'), name: manifest.lights?.front?.[0] ?? 'lamp' },
    { ...role('tail'), name: manifest.lights?.rear?.[0] ?? 'tail' },
    // Une matière par roue : du métal si la jante en est (la gomme, presque noire, n'y reflète rien), sinon de la peinture.
    { name: 'roue', color: '#ffffff', metallic: metal ? 1 : 0, roughness: metal ? 0.22 : 0.55 },
  ];
  /** @type {Groupe[]} */
  const groupes = ['peinture', 'divers', 'chrome', 'verre', 'phare', 'feu'];

  const parRoue = trianglesRoue(roues.length);
  const [vuCaisse, vuDedans] = /** @type {[Uint8Array, Uint8Array]} */ (visibles([caisse, dedans], -0.2));
  const lots = groupes.flatMap((groupe) => [
    { groupe, finesse: FINESSE[groupe], maille: souder(caisse, (t) => vuCaisse[t] === 1 && caisse.look[t]?.groupe === groupe) },
    { groupe, finesse: 2.2, maille: souder(dedans, (t) => vuDedans[t] === 1 && dedans.look[t]?.groupe === groupe) },
  ]).filter((l) => l.maille.index.length > 0);

  /** @type {{ name: string, primitives: ReturnType<typeof primitive>[] }[]} */
  const meshes = [];
  /** @type {number[]} */
  const children = [];
  /** @type {import('./glb-writer.mjs').GlbNode[]} */
  const nodes = [{ name: String(manifest.id), children }];
  const poser = (/** @type {import('./glb-writer.mjs').GlbNode} */ n) => children.push(nodes.push(n) - 1);
  const rang = (/** @type {Groupe} */ g) => groupes.indexOf(g);
  /** @type {Map<string, number>} */
  const dejaFaites = new Map();
  for (const { nom, pose, soupe: s } of roues) {
    // Les roues d'un essieu sont la même : une géométrie, plusieurs nœuds.
    const cle = `${s.look.length}|${s.pos.reduce((somme, v, i) => somme + Math.round(v * 1e4) * ((i % 97) + 1), 0)}`;
    let mesh = dejaFaites.get(cle);
    if (mesh === undefined) {
      const [vu] = /** @type {[Uint8Array]} */ (visibles([s], -1));
      // La gomme à part : ses crampons se fondent sans entraîner la jante ni le flanc blanc.
      const parts = [true, false].map((gomme) => ({ maille: souder(s, (t) => vu[t] === 1 && (s.look[t]?.gomme === true) === gomme), finesse: 1, libre: gomme })).filter((l) => l.maille.index.length > 0);
      // Un pneu lisse reste rond ; les milliers de facettes d'un pneu à crampons prendraient la part de la jante.
      for (const l of parts) if (l.libre) l.finesse = l.maille.index.length / 3 > 5_000 ? 1.6 : 0.6;
      const { indices } = simplifierTout(parts, parRoue);
      dejaFaites.set(cle, (mesh = meshes.push({ name: nom, primitives: [primitive(parts.map(({ maille }, i) => ({ maille, index: /** @type {Uint32Array} */ (indices[i]) })), materials.length - 1, true, false)] }) - 1));
    }
    poser({ name: nom, mesh, translation: pose.t.toArray(), rotation: pose.q.toArray() });
  }
  // La caisse prend ce que les roues laissent, en triangles et en poids (16 octets par sommet, 20 avec sa couleur, 2 par indice).
  const poids = (/** @type {typeof meshes} */ liste) => liste.flatMap((m) => m.primitives).reduce((somme, p) => somme + (p.positions.length / 3) * ('couleur' in p ? 20 : 16) + p.indices.length * 2, 12_000);
  const corps = (/** @type {number} */ cible) => {
    const { indices, erreur } = simplifierTout(lots, cible);
    const parties = /** @type {[string, Groupe[]][]} */ ([['carrosserie', ['peinture', 'divers', 'chrome']], ['vitrage', ['verre']], ['phares', ['phare']], ['feux_arriere', ['feu']]]).map(([name, contenu]) => ({
      name,
      primitives: contenu.flatMap((groupe) => {
        const parts = lots.flatMap((l, i) => (l.groupe === groupe ? [{ maille: l.maille, index: /** @type {Uint32Array} */ (indices[i]) }] : [])).filter((p) => p.index.length > 0);
        return parts.length > 0 ? [primitive(parts, rang(groupe), groupe === 'divers' || groupe === 'chrome', groupe === 'peinture' || groupe === 'chrome')] : [];
      }),
    })).filter((m) => m.primitives.length > 0);
    return { parties, erreur };
  };
  let cible = LEGER_MAX.triangles - (manifest.exhaust?.tips ? LEGER_MAX.reserve : 0) - parRoue * roues.length;
  let { parties, erreur } = corps(cible);
  while (poids([...meshes, ...parties]) > LEGER_MAX.bytes) ({ parties, erreur } = corps((cible = Math.floor(cible * 0.95))));
  // La boîte du complet (roues vides comptées pour leur rayon, src/scene/vehicle/VehicleModel.tsx, prepare), en deux sommets
  // sans face : l'app centre et mesure l'allégé comme lui.
  const boite = new Box3();
  for (const p of modele.pieces) for (let i = 0; i < p.pos.length; i += 3) boite.expandByPoint(new Vector3().fromArray(p.pos, i).applyMatrix4(p.monde));
  for (const a of modele.ancres) {
    if (!roues.some((r) => r.source === a.nom) || modele.pieces.some((p) => p.noeuds.includes(a.nom))) continue;
    const { t } = repere(a.monde);
    const rayon = Math.max(0.05, t.y);
    boite.expandByPoint(t.clone().addScalar(rayon)).expandByPoint(t.clone().subScalar(rayon));
  }
  const peinte = /** @type {ReturnType<typeof primitive>} */ (parties[0]?.primitives[0]);
  peinte.positions = Float32Array.from([...peinte.positions, ...boite.min.toArray(), ...boite.max.toArray()]);
  peinte.normals = Int8Array.from([...peinte.normals, 0, 127, 0, 0, 0, 127, 0, 0]);
  for (const m of parties) poser({ name: m.name, mesh: meshes.push(m) - 1 });
  // Ancres du pilote et de l'habitacle, à la même place que dans le modèle complet.
  for (const a of modele.ancres) {
    if (a.nom === nodes[0]?.name || roues.some((r) => r.source === a.nom)) continue;
    const { t, q } = repere(a.monde);
    poser({ name: a.nom, translation: t.toArray(), rotation: q.toArray() });
  }
  // Matières sans pièce : retirées, les rangs suivent.
  const utiles = [...new Set(meshes.flatMap((m) => m.primitives.map((p) => p.material)))].sort((a, b) => a - b);
  for (const m of meshes) for (const p of m.primitives) p.material = utiles.indexOf(p.material);
  return { bytes: writeGlb({ nodes, meshes, materials: utiles.map((i) => /** @type {import('./glb-writer.mjs').GlbMaterial} */ (materials[i])), generator: 'PimpMyBichon tools/vehicles/leger.mjs' }), erreur };
}
