// Décor de la sortie de nuit : les tronçons de la carte autour du véhicule (chargés au fil de la
// route, libérés derrière lui), habillés par rôle (src/drive/scene/materiaux.ts), leurs instances
// (arbres et palmiers en silhouettes, lampadaires et leur halo, balises, feux tricolores et leur
// lentille allumée, enseignes au néon en agglomération ou aux commerces connus de la carte), le
// relief des tronçons chargés pour la garde des caméras (src/drive/scene/relief.ts), et le relief
// lointain en silhouette sur le ciel. Aucune carte n'est connue ici : tout vient du manifeste et de
// route.json.

import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry as Geometry,
  Camera,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DepthTexture,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LessEqualCompare,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  RedFormat,
  ShaderMaterial,
  UnsignedByteType,
  UnsignedIntType,
  Vector3,
  WebGLRenderTarget,
  type BufferGeometry,
  type Material,
  type Object3D,
  type Scene,
  type Texture,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three';
import type { Rail } from '../contrat.ts';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAP_INSTANCE_STRIDE, MAP_SHOP_KINDS, MAP_SHOP_STRIDE, type MapChunk, type MapRoute, type PermanentFile } from '../../data/mapTypes.ts';
import { ATMOSPHERE_LAYER, NO_MIRROR_LAYER } from '../../render/layers.ts';
import { createPose } from '../rail.ts';
import { cyclistes, surPiste } from './cyclistes.ts';
import { promenade } from './littoral.ts';
import { barqueGeometry, borneGeometry, botteGeometry, bouleauGeometry, futBouleau, lavoirGeometry, panneauVirageGeometry, pontonGeometry, poteauBoisGeometry, relier, rocheGeometry, roseauGeometry } from './alpage.ts';
import { ajouterCorniches } from './corniches.ts';
import { SKY } from './ciel.ts';
import { DECOR_SIGN_CELLS, formSignCells, placeSigns, shopSignCell, SIGN_ATLAS, SIGN_SIZE, type PlacedSigns, type SignSpot } from './enseignes.ts';
import { createLandmarkMaterial, BRUIT_DECOR, BRUME, MAX_VOILIERS, emitAttribute, isNoMirror, patchNight, usesRoadAttribute, type NightUniforms } from './materiaux.ts';
import { facadeAttribute, roadAttribute, tunnelLamps, tunnelSpans, type Span } from './abri.ts';
import { blocGeometry, eucalyptusGeometry, fougereGeometry, jeteeGeometry, kangourouGeometry, panneauLosangeGeometry, parasolGeometry, planchesGeometry, portiqueGeometry } from './cotier.ts';
import { bouleauFeuilluGeometry, chargerFeuillage, epiceaGeometry, hetreGeometry, pinParasolGeometry, plataneFeuilluGeometry, type PlancheId } from './feuillage.ts';
import { etalGeometry, globesGeometry, LANTERNE, lanterneGeometry, plataneGeometry } from './quais.ts';
import { chargerAtlasNeon } from './villeNeon.ts';
import { cactusGeometry, cedreGeometry, distributeurGeometry, fouleGeometry, LANTERNE_PAPIER, lampionGeometry, lanterneDePierreGeometry, lanternePapierGeometry, LUEURS, miroirGeometry, parapluiesGeometry, poteauGeometry, rocherGeometry, yuccaGeometry } from './mobilier.ts';
import { cypresGeometry, fontaineGeometry, pinGeometry, terrasseGeometry } from './pinsTerrasses.ts';
import { MONTAGNE_LOINTAIN } from './montagne.ts';
import { CLIMATS } from '../../data/climats.ts';
import { chunkAt, chunkPlan, wantedChunks, type DriveProfile } from './profil.ts';
import { addRoleMesh, createChunkRelief, Relief } from './relief.ts';

/** Hauteur de la tête d'un lampadaire et longueur de sa crosse (vers +Z de l'instance, côté chaussée). */
export const LAMP_HEAD = { height: 7.9, reach: 1.45 };
/** Tête des lampadaires d'une carte, selon leur modèle. */
export const teteLampe = (route: Pick<MapRoute, 'modeles'>) => (route.modeles?.lampadaire === 'papier' ? LANTERNE_PAPIER : route.modeles?.lampadaire ? LANTERNE : LAMP_HEAD);

/** Attribut `pmbTrunk` : 1 pour les sommets du tronc ou du stipe (écorce), 0 pour le feuillage. */
function trunkAttribute(g: BufferGeometry, trunk: boolean): BufferGeometry {
  g.setAttribute('pmbTrunk', new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(trunk ? 1 : 0), 1));
  return g;
}

export function treeGeometry(maritime = false, detail = false): BufferGeometry {
  // Trois plans croisés vus des deux côtés. Le fût descend légèrement dans le talus.
  // Les UV de la couronne occupent [2,3], distincts du tronc et des palmiers.
  const trunk = trunkAttribute(new CylinderGeometry(0.12, 0.22, maritime ? 5 : 2.3, 5, 1, true).translate(0, maritime ? 2 : 0.65, 0), true);
  const parts = [trunk];
  if (maritime && detail) {
    // Pin parasol. Les trois branches obliques portent des bouquets de
    // tailles différentes. Les cimes se chevauchent sans axe commun.
    for (let k=0; k<3; k++) {
      const angle = k*2.39, h = 2.85 + k*0.36, l = 2.35 - k*0.19;
      const branche = new CylinderGeometry(0.055,0.135,l,4,1,true)
        .translate(0,l/2,0).rotateZ(-0.88).translate(0,h,0).rotateY(angle);
      parts.push(trunkAttribute(branche,true));
      for (let j=0; j<2; j++) {
        const touffe = new PlaneGeometry(4.6-k*0.28,2.7+k*0.1)
          .rotateX(j ? -0.41 : 0.32).rotateY(j*1.53+0.29)
          .translate(l*0.73,h+l*0.63+0.48,0).rotateY(angle);
        parts.push(trunkAttribute(touffe,false));
      }
    }
    for (let j=0;j<3;j++) {
      const cime = new PlaneGeometry(5.5,2.95).rotateX(0.26).rotateY(j*Math.PI/3).translate(0,6.14,0);
      parts.push(trunkAttribute(cime,false));
    }
  }
  const plans = maritime && detail ? 0 : 3;
  for (let i = 0; i < plans; i++) {
    if (maritime) {
      parts.push(trunkAttribute(new PlaneGeometry(7.5, 4.2).translate(0, 5.2, 0).rotateY(i * Math.PI / 3), false));
      continue;
    }
    const face = new PlaneGeometry(4.9, 9).translate(0, 5.7, 0).rotateY(i * Math.PI / 3);
    const uv = face.getAttribute('uv');
    const pos = face.getAttribute('position');
    for (let j = 0; j < uv.count; j++) {
      // La passe d'ombre utilise la géométrie seule : effiler aussi la silhouette.
      const taper = 1 - 0.92 * uv.getY(j);
      pos.setX(j, pos.getX(j) * taper);
      pos.setZ(j, pos.getZ(j) * taper);
      uv.setX(j, 2.5 + (uv.getX(j) - 0.5) * taper);
    }
    parts.push(trunkAttribute(face, false));
  }
  const g = mergeGeometries(parts) as BufferGeometry;
  for (const part of parts) part.dispose();
  return g;
}

/** Arbre d'une forêt d'automne : trois plans hexagonaux ; le nuanceur (PMB_AUTOMNE) y taille un houppier rond ou un pin. */
export function feuilluGeometry(): BufferGeometry {
  const parts = [trunkAttribute(new CylinderGeometry(0.13, 0.24, 3.2, 5, 1, true).translate(0, 1.1, 0), true)];
  for (let i = 0; i < 3; i++) {
    const face = new CircleGeometry(1, 6, Math.PI / 2).scale(3.7, 4.4, 1).translate(0, 5.8, 0).rotateY((i * Math.PI) / 3);
    const uv = face.getAttribute('uv');
    for (let j = 0; j < uv.count; j++) uv.setX(j, 2 + 0.999 * uv.getX(j));
    parts.push(trunkAttribute(face, false));
  }
  const g = mergeGeometries(parts) as BufferGeometry;
  for (const part of parts) part.dispose();
  return g;
}

/** Trois buissons en quinconce, chacun sur trois plans inclinés. Le même
 * matériau que les arbres interprète les UV 6 à 7 comme du feuillage bas. */
export function shrubGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const [x, z, r] of [[-1.08, -0.16, 0.68], [0, 0.1, 1], [1.05, 0.3, 0.58]] as const) {
    for (let k = 0; k < 3; k++) {
      const face = new PlaneGeometry(2.24 * r, 1.68 * r).rotateX(0.39).rotateY(2.0944 * k + x).translate(x, 0.4 * r, z);
      const uv = face.getAttribute('uv');
      for (let j = 0; j < uv.count; j++) uv.setX(j, 6 + uv.getX(j));
      parts.push(trunkAttribute(face, false));
    }
  }
  const g = mergeGeometries(parts) as BufferGeometry;
  for (const part of parts) part.dispose();
  return g;
}

function lampGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    new CylinderGeometry(0.06, 0.1, LAMP_HEAD.height + 0.2, 5, 1, true).translate(0, (LAMP_HEAD.height + 0.2) / 2, 0),
    new BoxGeometry(0.07, 0.07, LAMP_HEAD.reach + 0.1).translate(0, LAMP_HEAD.height + 0.15, (LAMP_HEAD.reach + 0.1) / 2),
    new BoxGeometry(0.34, 0.1, 0.62).translate(0, LAMP_HEAD.height + 0.06, LAMP_HEAD.reach),
  ];
  parts.forEach((p, i) => {
    const n = p.getAttribute('position').count;
    // Seul le dessous de la tête brille : ses sommets du bas (y < tête).
    const emit = emitAttribute(n, n);
    if (i === 2) {
      const pos = p.getAttribute('position');
      for (let k = 0; k < n; k += 1) emit.setX(k, pos.getY(k) < LAMP_HEAD.height + 0.06 ? 1 : 0);
    }
    p.setAttribute('pmbEmit', emit);
  });
  const g = mergeGeometries(parts) as BufferGeometry;
  for (const p of parts) p.dispose();
  return g;
}

function baliseGeometry(): BufferGeometry {
  return new BoxGeometry(0.11, 1.05, 0.11).translate(0, 0.52, 0);
}

/** Panneau de signalisation sans texte : mât de 2,3 m et plaque ronde ou triangulaire, face à la route (+Z). */
function panneauGeometry(triangle: boolean): BufferGeometry {
  const mat = new CylinderGeometry(0.035, 0.035, 2.3, 5, 1, true).translate(0, 1.15, 0);
  const plaque = (triangle ? new CircleGeometry(0.45, 3, Math.PI / 2) : new CircleGeometry(0.33, 14)).translate(0, 2.3, 0.04);
  const dos = plaque.clone().rotateY(Math.PI).translate(0, 0, 0.0);
  const parts = [mat.toNonIndexed(), plaque.toNonIndexed(), dos.toNonIndexed()];
  for (const p of parts) p.deleteAttribute('uv');
  const g = mergeGeometries(parts) as BufferGeometry;
  for (const p of [mat, plaque, dos, ...parts]) p.dispose();
  return g;
}

/** Le stipe s’incline sous deux étages de palmes. Les UV 4 à 5 suivent la nervure,
 * de la couronne à la pointe. Cinq triangles par palme, les deux faces par le matériau. */
export function palmGeometry(etage = false): BufferGeometry {
  const trunk = new CylinderGeometry(0.13, 0.235, 7.6, 5, 1, true).translate(0, 3.8, 0);
  const p = trunk.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + p.getY(i) * 0.068);
  const pos: number[] = [];
  const uv: number[] = [];
  for (let k = 0; k < 9; k++) {
    // Phyllotaxie en spirale, les palmes neuves restent dressées.
    const a = k * 2.4;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const age = k / 8;
    const reach = 2.35 + Math.sin(age * Math.PI) * 1.05;
    const rise = 1.25 - 0.65 * age;
    const drop = 0.82 + 3.3 * age;
    const point = (t: number, side: number) => {
      const r = reach * t;
      const w = 0.28 * t * t + side * (0.13 + 0.52 * Math.sin(t * Math.PI));
      const y = 7.48 + rise * (2 * t - t * t) - drop * t * t + side * 0.18 * Math.sin(3 * t + a);
      pos.push(0.51 + c * r - sn * w, y, sn * r + c * w);
      uv.push(4 + t, 0.5 + side * 0.5);
    };
    for (const t of [0, 0.33]) {
      point(t, -1); point(t, 1); point(t + 0.33, -1);
      point(t + 0.33, -1); point(t, 1); point(t + 0.33, 1);
    }
    point(0.66,-1); point(0.66,1); point(1,0);
  }
  // Bouquet de jeunes feuilles dressées. Trois triangles par pousse.
  if (etage) {
    for (let k = 0; k < 5; k++) {
      const angle = k * 2.4 + 0.63;
      const r = 1.33 + 0.17 * k;
      const point = (t: number, side: number) => {
        const w = side * (0.08 + 0.34 * Math.sin(Math.PI * t));
        pos.push(0.51 + Math.cos(angle) * r * t - Math.sin(angle) * w,
          7.5 + t * (3.4 - 0.21 * k) - 1.38 * t * t, Math.sin(angle) * r * t + Math.cos(angle) * w);
        uv.push(4 + t, (side + 1) / 2);
      };
      point(0,-1); point(0,1); point(0.5,-1);
      point(0.5,-1); point(0,1); point(0.5,1);
      point(0.5,-1); point(0.5,1); point(1,0);
    }
  }
  const crown = new Geometry();
  crown.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  crown.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  crown.computeVertexNormals();
  trunkAttribute(crown, false);
  const stipe = trunkAttribute(trunk.toNonIndexed(), true);
  const g = mergeGeometries([stipe, crown]) as BufferGeometry;
  stipe.dispose();
  trunk.dispose();
  crown.dispose();
  return g;
}

/** Hauteur des lentilles d'un feu tricolore : rouge en haut, vert en bas. */
export const FEU = { red: 3.5, green: 2.66, lensZ: 0.2 } as const;

/** Feu tricolore : mât et boîtier sombres (la lentille allumée est une instance à part). */
function feuGeometry(): BufferGeometry {
  const parts = [new CylinderGeometry(0.07, 0.09, 3.6, 5, 1, true).translate(0, 1.8, 0), new BoxGeometry(0.5, 1.3, 0.34).translate(0, 3.08, 0)];
  for (const p of parts) p.setAttribute('pmbEmit', emitAttribute(p.getAttribute('position').count, Infinity));
  const g = mergeGeometries(parts) as BufferGeometry;
  for (const p of parts) p.dispose();
  return g;
}

/** Hachage déterministe d'une position : la couleur allumée d'un feu. */
const feuHash = (x: number, z: number) => {
  const v = Math.sin(x * 0.373 + z * 0.117) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * Lentilles allumées des feux d'un tronçon (rouge ou vert, tiré par la position), et leur lumière
 * (position dans le repère de la carte et teinte, 6 nombres chacune) pour les reflets de la chaussée.
 */
function feuLenses(data: readonly number[], origin: readonly number[], geometry: BufferGeometry, material: Material): { mesh: InstancedMesh | null; lights: number[] } {
  const n = data.length / MAP_INSTANCE_STRIDE;
  const lights: number[] = [];
  if (n <= 0) return { mesh: null, lights };
  const mesh = new InstancedMesh(geometry, material, n);
  const color = new Color();
  for (let i = 0; i < n; i += 1) {
    const o = i * MAP_INSTANCE_STRIDE;
    const cap = data[o + 4] ?? 0;
    const red = feuHash(data[o] ?? 0, data[o + 2] ?? 0) < 0.6;
    work.q.setFromAxisAngle(work.y, cap);
    work.p.set((data[o] ?? 0) + Math.sin(cap) * FEU.lensZ, (data[o + 1] ?? 0) + (red ? FEU.red : FEU.green), (data[o + 2] ?? 0) + Math.cos(cap) * FEU.lensZ);
    work.s.set(1, 1, 1);
    work.m.compose(work.p, work.q, work.s);
    mesh.setMatrixAt(i, work.m);
    // Au-delà de 1 : la lentille passe le seuil du halo (bloom).
    mesh.setColorAt(i, red ? color.setRGB(3.2, 0.1, 0.04) : color.setRGB(0.08, 2.6, 0.9));
    lights.push(work.p.x + (origin[0] ?? 0) + Math.sin(cap) * 0.5, work.p.y + (origin[1] ?? 0), work.p.z + (origin[2] ?? 0) + Math.cos(cap) * 0.5, ...(red ? [1, 0.07, 0.03] : [0.05, 1, 0.42]));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return { mesh, lights };
}

// Halo d'un lampadaire, face à la caméra. Dans les plans rapides, il s'étire le long de son
// déplacement à l'écran depuis l'image précédente (traînée lumineuse, pose d'environ 1/16 s) en
// gardant à peu près sa lumière totale.
const HALO_VERTEX = /* glsl */ `
uniform float uSize;
uniform float uFogFar;
uniform mat4 uPrevViewProj;
uniform float uTrail;
uniform float uAspect;
varying vec2 vUv;
varying float vFade;
varying float vStretch;
void main() {
  vUv = position.xy;
  vec4 world = modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
  vec4 view = viewMatrix * world;
  float d = -view.z;
  vFade = ( 1.0 - smoothstep( uFogFar * 0.35, uFogFar, d ) ) * smoothstep( 3.0, 16.0, d );
  vec4 clip = projectionMatrix * view;
  vec4 prev = uPrevViewProj * world;
  vec2 dl = vec2( 0.0 );
  if ( prev.w > 0.1 && clip.w > 0.1 ) dl = ( clip.xy / clip.w - prev.xy / prev.w ) * vec2( uAspect, 1.0 ) * uTrail;
  float len = min( length( dl ), 0.5 );
  vec2 ax = len > 1e-5 ? normalize( dl ) : vec2( 1.0, 0.0 );
  vec2 ay = vec2( -ax.y, ax.x );
  float sz = uSize * projectionMatrix[ 1 ][ 1 ] / max( clip.w, 1e-3 );
  vec2 off = ax * ( position.x * ( sz + len ) - len * 0.5 ) + ay * position.y * sz;
  vStretch = sz / ( sz + len );
  gl_Position = clip + vec4( off * vec2( 1.0 / uAspect, 1.0 ) * clip.w, 0.0, 0.0 );
}`;

const HALO_FRAGMENT = /* glsl */ `
uniform vec3 pmbLampColor;
uniform float uGain;
varying vec2 vUv;
varying float vFade;
varying float vStretch;
void main() {
  float r2 = dot( vUv, vUv ) * 4.0;
  float core = exp( -r2 * 40.0 ) * 3.0;
  float halo = exp( -r2 * 5.0 ) * 0.35;
  gl_FragColor = vec4( pmbLampColor * ( core + halo ) * uGain * vFade * mix( 1.0, vStretch, 0.65 ), 1.0 );
}`;

/** Caisson d'une enseigne, de jour : bord autour des tubes (m), épaisseur (m) ; sa face avant affleure juste derrière les tubes. */
export const SIGN_BOX = { border: 0.08, depth: 0.12, front: -0.015 } as const;

function signBoxGeometry(): BufferGeometry {
  const { border, depth, front } = SIGN_BOX;
  return new BoxGeometry(SIGN_SIZE.width + 2 * border, SIGN_SIZE.height + 2 * border, depth).translate(0, 0, front - depth / 2);
}

/**
 * Caissons des enseignes éteintes (de jour) : boîte laquée sombre, les tubes de verre éteints dessinés
 * sur sa face avant d'après l'atlas des enseignes (canal rouge), à peine teintés de leur couleur ;
 * éclairés par le soleil et le ciel comme le reste du décor. Rien la nuit (matière cachée : la nuit ne
 * change pas).
 */
function signDayMaterial(atlas: { value: Texture | null }): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.1, envMapIntensity: 0 });
  material.name = 'jour_enseignes';
  material.visible = false;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.pmbSignAtlas = atlas;
    shader.vertexShader = `attribute float aCell;\nvarying vec2 vSignUv;\nvarying float vSignFront;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        vec2 local = clamp( position.xy / vec2( ${SIGN_SIZE.width.toFixed(3)}, ${SIGN_SIZE.height.toFixed(3)} ) + 0.5, 0.0, 1.0 );
        float col = mod( aCell, ${SIGN_ATLAS.cols}.0 );
        float row = floor( aCell / ${SIGN_ATLAS.cols}.0 );
        vSignUv = vec2( ( col + local.x ) / ${SIGN_ATLAS.cols}.0, ( row + 1.0 - local.y ) / ${SIGN_ATLAS.rows}.0 );
        vSignFront = step( 0.5, normal.z );
      }`,
    );
    shader.fragmentShader = `uniform sampler2D pmbSignAtlas;\nvarying vec2 vSignUv;\nvarying float vSignFront;\n${shader.fragmentShader}`
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float pmbTube = smoothstep( 0.12, 0.55, texture2D( pmbSignAtlas, vSignUv ).r ) * vSignFront;
        #ifdef USE_INSTANCING_COLOR
        vec3 pmbTubeTint = vColor.rgb;
        #else
        vec3 pmbTubeTint = vec3( 1.0 );
        #endif
        diffuseColor.rgb = mix( vec3( 0.04, 0.042, 0.046 ), mix( vec3( 0.6, 0.61, 0.62 ), pmbTubeTint, 0.3 ), pmbTube );`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.2, pmbTube );');
  };
  material.customProgramCacheKey = () => 'pmb-jour-enseignes';
  return material;
}

/**
 * Calque des objets du décor qui portent ombre au soleil (bâti, ouvrages, glissières, arbres,
 * palmiers, mâts) : vus en plus par la seule caméra de l'ombre du décor (aucune autre caméra ne
 * l'active).
 */
export const SUN_CASTER_LAYER = 6;

/** Rôles des tronçons qui portent ombre (le sol la reçoit, il n'en porte pas : pas d'acné sur les talus). */
export const SUN_CASTER_ROLES: ReadonlySet<string> = new Set(['mur', 'toit', 'ouvrage', 'glissiere', 'neon']);

/**
 * Ombre du décor au soleil (de jour seulement). Le soleil est fixe pendant une sortie : la hauteur du
 * plus haut obstacle (bâti, arbres, mâts) est rendue, vue du soleil, dans une carte de profondeur
 * qui couvre un carré autour du véhicule, poussé devant lui le long de la route ; elle n'est refaite
 * que quand un tronçon arrive ou part, quand le véhicule a roulé `move` mètres, ou quand le soleil
 * tourne (passage de la nuit au jour) : jamais à chaque image. Les matières du décor la lisent
 * (materiaux.ts, pmbSunLight) et n'éteignent que la part du soleil : le ciel éclaire toujours l'ombre.
 * La nuit, elle n'est ni rendue ni lue (la nuit ne change pas).
 *
 * Projection oblique le long du rayon du soleil : (x − kx·(y − yc), z − kz·(y − yc)) avec
 * k = soleil.xz / soleil.y, profondeur = hauteur. Un point est à l'ombre si un obstacle passe
 * au-dessus de lui sur son rayon vers le soleil.
 */
export const OMBRE_DECOR = {
  /** Texels de la carte (côté) ; économie : la moitié. */
  size: 2048,
  /** Demi-côté couvert au sol (m). */
  half: 170,
  /** Centre de la carte poussé devant le véhicule, le long de la route (m). */
  ahead: 75,
  /** Écart du centre voulu au-delà duquel la carte est refaite (m). */
  move: 45,
  /** Demi-hauteur couverte autour du centre (m). */
  depth: 300,
  /** Biais (m) : un point est éclairé tant qu'aucun obstacle ne passe à plus de `bias` au-dessus de son rayon. */
  bias: 0.05,
} as const;

/** La passe d'ombre du décor : sa cible, sa caméra oblique et le déclencheur posé dans la scène. */
class OmbreDecor {
  readonly target: WebGLRenderTarget;
  /** Projection oblique (repère de la carte vers l'espace de découpe) et sa version de lecture ([0, 1]³). */
  private readonly camera = new Camera();
  private readonly lecture: Matrix4;
  private readonly material = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, fog: false });
  /**
   * Maillage vide (un appel de dessin sans sommet), premier de la passe principale : rend la carte
   * quand elle est à refaire, avant tout le décor de l'image.
   */
  readonly trigger: Mesh;
  private readonly uniforms: NightUniforms;
  private readonly center = new Vector3(Number.NaN, 0, 0);
  private readonly wanted = new Vector3();
  private readonly sun = new Vector3();
  private dirty = true;
  /** Rendus de la carte depuis le début de la sortie (diagnostic). */
  renders = 0;

  constructor(uniforms: NightUniforms, size: number) {
    this.uniforms = uniforms;
    const depth = new DepthTexture(size, size, UnsignedIntType);
    depth.compareFunction = LessEqualCompare;
    depth.minFilter = LinearFilter;
    depth.magFilter = LinearFilter;
    this.target = new WebGLRenderTarget(size, size, { depthBuffer: true, depthTexture: depth, format: RedFormat, type: UnsignedByteType, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false });
    this.target.texture.name = 'ombre_decor';
    this.camera.layers.set(SUN_CASTER_LAYER);
    this.camera.matrixAutoUpdate = false;
    this.camera.matrixWorldAutoUpdate = false;
    this.lecture = uniforms.pmbSunMatrix.value;
    this.material.name = 'ombre_decor';
    const g = new Geometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
    g.setDrawRange(0, 0);
    const m = new MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
    m.name = 'ombre_decor_declencheur';
    this.trigger = new Mesh(g, m);
    this.trigger.name = 'ombre_decor';
    this.trigger.frustumCulled = false;
    this.trigger.renderOrder = -1000;
    // Vu de la seule caméra principale (ni sonde, ni reflet) : un appel vide par image, pas plus.
    this.trigger.layers.set(ATMOSPHERE_LAYER);
    this.trigger.onBeforeRender = (renderer, scene, camera) => this.render(renderer, scene as Scene, camera);
    // Diagnostic (page d'aperçu de la sortie) : refaire la carte à la prochaine image.
    this.trigger.userData.refaire = () => this.invalidate();
    uniforms.pmbSunTexel.value = 1 / size;
    uniforms.pmbSunBias.value = OMBRE_DECOR.bias / (2 * OMBRE_DECOR.depth);
  }

  /** La carte est à refaire (tronçon arrivé ou parti). */
  invalidate(): void {
    this.dirty = true;
  }

  /**
   * Centre voulu (devant le véhicule en x, y, z, le long de sa marche tx, tz) : la carte est marquée à
   * refaire quand il s'est écarté du centre rendu, ou quand le soleil a tourné. Rien ne se fait la nuit.
   */
  follow(x: number, y: number, z: number, tx: number, tz: number): void {
    const u = this.uniforms;
    const sun = u.pmbMoonDir.value;
    if (u.pmbJour.value <= 0 || sun.y < 0.12) {
      u.pmbSunOn.value = 0;
      return;
    }
    this.wanted.set(x + tx * OMBRE_DECOR.ahead, y, z + tz * OMBRE_DECOR.ahead);
    const dx = this.wanted.x - this.center.x;
    const dz = this.wanted.z - this.center.z;
    if (!(dx * dx + dz * dz < OMBRE_DECOR.move * OMBRE_DECOR.move) || Math.abs(this.wanted.y - this.center.y) > OMBRE_DECOR.depth * 0.3) this.dirty = true;
    // Après une nuit à l’arrêt, la texture du jour peut encore être valable.
    if (this.sun.distanceToSquared(sun) > 1e-5) this.dirty = true;
    if (!this.dirty && u.pmbSunMap.value) u.pmbSunOn.value = 1;
  }

  private render(renderer: WebGLRenderer, scene: Scene, camera: Camera): void {
    // Seulement pendant la passe de la caméra principale (ni la sonde, ni le reflet), et à la demande.
    if (!this.dirty || !camera.layers.isEnabled(ATMOSPHERE_LAYER)) return;
    const u = this.uniforms;
    const sun = u.pmbMoonDir.value;
    if (u.pmbJour.value <= 0 || sun.y < 0.12 || this.wanted.x !== this.wanted.x) return;
    this.dirty = false;
    this.renders += 1;
    this.center.copy(this.wanted);
    this.sun.copy(sun);
    const kx = sun.x / sun.y;
    const kz = sun.z / sun.y;
    const { half, depth } = OMBRE_DECOR;
    const { x: cx, y: cy, z: cz } = this.center;
    // Découpe : x' = (x − kx·(y − cy) − cx) / half, y' = (z − kz·(y − cy) − cz) / half, z' = −(y − cy) / depth.
    const p = this.camera.projectionMatrix;
    p.set(1 / half, -kx / half, 0, (kx * cy - cx) / half, 0, -kz / half, 1 / half, (kz * cy - cz) / half, 0, -1 / depth, 0, cy / depth, 0, 0, 0, 1);
    this.camera.projectionMatrixInverse.copy(p).invert();
    // Lecture : la même, ramenée dans [0, 1]³ (texture et profondeur).
    this.lecture.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(p);
    const previous = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const mip = renderer.getActiveMipmapLevel();
    const override = scene.overrideMaterial;
    const background = scene.background;
    scene.overrideMaterial = this.material;
    scene.background = null;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(previous, face, mip);
    scene.overrideMaterial = override;
    scene.background = background;
    u.pmbSunMap.value = this.target.depthTexture;
    u.pmbSunOn.value = 1;
  }

  dispose(): void {
    this.uniforms.pmbSunOn.value = 0;
    this.uniforms.pmbSunMap.value = null;
    this.target.dispose();
    this.material.dispose();
    this.trigger.geometry.dispose();
    (this.trigger.material as Material).dispose();
  }
}

/** Objets posés en instances avec la matière à teintes de sommets. */
const OBJETS = { cactus: cactusGeometry, rocher: rocherGeometry, bloc: blocGeometry, miroir: miroirGeometry, distributeur: distributeurGeometry, lanterne: lanterneDePierreGeometry, lampion: lampionGeometry, poteau: poteauGeometry, foule: fouleGeometry, parapluies: parapluiesGeometry, terrasse: terrasseGeometry, fontaine: fontaineGeometry, portique: portiqueGeometry, kangourou: kangourouGeometry, losange: panneauLosangeGeometry, jetee: jeteeGeometry, parasol: parasolGeometry, planches: planchesGeometry, roseau: roseauGeometry, roche: rocheGeometry, ponton: pontonGeometry, barque: barqueGeometry, botte: botteGeometry, poteaubois: poteauBoisGeometry, borne: borneGeometry, virage: panneauVirageGeometry, lavoir: lavoirGeometry } as const;
/** Arbres posés en plus de l'essence de la carte, avec la matière du feuillage. */
const ESSENCES = { pin: pinGeometry, cypres: cypresGeometry, fougere: fougereGeometry, bouleau: bouleauGeometry } as const;
type ObjetPose = keyof typeof OBJETS;

/** Lumières colorées des distributeurs et des lanternes d'un tronçon (position dans la carte et teinte, 6 nombres). */
function lueurs(data: readonly number[], origin: readonly number[], { y, z, teinte }: (typeof LUEURS)[keyof typeof LUEURS]): number[] {
  const out: number[] = [];
  for (let o = 0; o + 4 < data.length; o += MAP_INSTANCE_STRIDE) {
    const cap = data[o + 4] ?? 0;
    out.push((data[o] ?? 0) + (origin[0] ?? 0) + Math.sin(cap) * z, (data[o + 1] ?? 0) + (origin[1] ?? 0) + y, (data[o + 2] ?? 0) + (origin[2] ?? 0) + Math.cos(cap) * z, ...teinte);
  }
  return out;
}

/** Matières et géométries partagées par tous les tronçons. */
export class DecorKit {
  readonly tree: BufferGeometry;
  readonly maritime: BufferGeometry;
  readonly lamp: BufferGeometry;
  readonly etal = etalGeometry();
  readonly balise = baliseGeometry();
  /** Objets d'ailleurs, à teintes de sommets : construits à la première carte qui en pose. */
  private readonly objets = new Map<ObjetPose | 'hetre' | keyof typeof ESSENCES, BufferGeometry>();
  readonly panneaux = [panneauGeometry(false), panneauGeometry(true)] as const;
  readonly palm: BufferGeometry;
  readonly shrub = shrubGeometry();
  readonly feu = feuGeometry();
  readonly lens = new CircleGeometry(0.19, 12);
  readonly halo = new PlaneGeometry(1, 1);
  /** Mât d'une enseigne sur pied : boîte unité, à l'échelle dans sa matrice. */
  readonly pole = new BoxGeometry(1, 1, 1, 1, 1, 1);
  /** Caisson d'une enseigne (de jour), et l'atlas de ses tubes (posé avec les enseignes). */
  readonly signBox = signBoxGeometry();
  readonly signAtlas: { value: Texture | null } = { value: null };
  readonly signDayMaterial = signDayMaterial(this.signAtlas);

  readonly treeMaterial: MeshStandardMaterial;
  readonly beachMaterial: MeshStandardMaterial;
  readonly lampMaterial: MeshStandardMaterial;
  /** Lanternes de papier : leurs teintes sont dans la géométrie (beachMaterial). */
  readonly papier: boolean;
  readonly poleMaterial: MeshStandardMaterial;
  readonly baliseMaterial: MeshStandardMaterial;
  /** Lentilles allumées des feux : teinte par instance, au-delà de 1. */
  readonly lensMaterial = new MeshBasicMaterial({ color: '#ffffff' });
  readonly haloMaterial: ShaderMaterial;
  readonly farMaterial: MeshStandardMaterial;
  /** Voile d'horizon du relief lointain et sa part minimale (0 la nuit ; de jour, il est loin et voilé) : src/data/moments.ts. */
  readonly farHaze: Color;
  readonly farHazeMin = { value: 0 };
  /** Uniformes de la sortie (l'ombre du décor les lit et les pose). */
  readonly uniforms: NightUniforms;
  private readonly fogFar: number;
  private readonly planche: PlancheId | null;
  private readonly libererPlanche: () => void;
  private readonly reperes = new Map<string, MeshStandardMaterial>();

  constructor(uniforms: NightUniforms, fogFar: number, quai = false, modeles: MapRoute['modeles'] = {}, climat?: MapRoute['climat'], planche: PlancheId | null = null) {
    const aride = climat !== undefined && CLIMATS[climat].aride === true;
    const automne = climat !== undefined && CLIMATS[climat].automne === true;
    const gres = climat !== undefined && CLIMATS[climat].gres === true;
    const montagne = climat !== undefined && CLIMATS[climat].montagne === true;
    const hiver = climat !== undefined && CLIMATS[climat].hiver === true;
    this.planche = planche;
    this.libererPlanche = planche ? chargerFeuillage(planche) : () => undefined;
    this.tree = planche === 'montagne' ? epiceaGeometry() : planche === 'platane' ? plataneFeuilluGeometry(fogFar >= 600) : modeles.arbre === 'platane' ? plataneGeometry(fogFar >= 600) : modeles.arbre === 'cedre' ? cedreGeometry() : modeles.arbre === 'yucca' ? yuccaGeometry() : modeles.arbre === 'feuillu' ? feuilluGeometry() : modeles.arbre === 'eucalyptus' ? eucalyptusGeometry() : treeGeometry();
    this.lamp = modeles.lampadaire === 'lanterne' ? lanterneGeometry() : modeles.lampadaire === 'papier' ? lanternePapierGeometry() : modeles.lampadaire === 'globes' ? globesGeometry() : lampGeometry();
    this.papier = modeles.lampadaire === 'papier';
    this.maritime = planche === 'riviera' ? pinParasolGeometry(fogFar >= 600) : treeGeometry(true, fogFar >= 600);
    this.palm = palmGeometry(fogFar >= 600);
    this.uniforms = uniforms;
    this.fogFar = fogFar;
    this.pole.setAttribute('pmbEmit', emitAttribute(this.pole.getAttribute('position').count, Infinity));
    this.treeMaterial = patchNight(new MeshStandardMaterial({ color: '#294034', roughness: 1, envMapIntensity: 0, side: DoubleSide }), uniforms, { snow: 0.05, foliage: true, planche: planche ?? undefined, aride, automne, hiver, gres: gres ? 0 : undefined, palmes: modeles.bati === 'deco', montagne });
    this.treeMaterial.name = 'nuit_arbre';
    this.beachMaterial = patchNight(new MeshStandardMaterial({ vertexColors: true, roughness: 0.79, envMapIntensity: 0, side: DoubleSide }), uniforms, { emit: true, quai, snow: 0.55, lamps: { diffuse: 1.8, spec: 0 }, head: gres ? { diffuse: 0.35, spec: 1 } : undefined });
    // Les lampadaires peuvent disparaître au premier plan. Les feux
    // et panneaux restent solidaires de leur propre support.
    const acier = (mat: boolean) => patchNight(new MeshStandardMaterial({ color: '#4a4d52', roughness: 0.5, metalness: 0.6, envMapIntensity: 0 }), uniforms, { emit: true, mat, sky: { gain: 0.35, metal: 1 }, snow: 0.7 });
    this.lampMaterial = acier(true);
    if (this.lamp.hasAttribute('color')) {
      this.lampMaterial.vertexColors = true;
      this.lampMaterial.color.set('#ffffff');
    }
    this.poleMaterial = acier(false);
    this.lampMaterial.name = 'nuit_lampadaire';
    this.baliseMaterial = patchNight(new MeshStandardMaterial({ color: '#d9d8d2', roughness: 0.6, envMapIntensity: 0 }), uniforms, { retro: 14 });
    this.baliseMaterial.name = 'nuit_balise';
    this.lensMaterial.name = 'nuit_feu';
    this.haloMaterial = new ShaderMaterial({
      vertexShader: HALO_VERTEX,
      fragmentShader: HALO_FRAGMENT,
      uniforms: {
        pmbLampColor: uniforms.pmbLampColor,
        uSize: { value: 3.2 },
        uGain: { value: 1.3 },
        uFogFar: { value: fogFar },
        uPrevViewProj: { value: new Matrix4() },
        uTrail: { value: 0 },
        uAspect: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      fog: false,
    });
    this.haloMaterial.name = 'nuit_halo';
    // Relief lointain : une silhouette à peine bleutée, hors de la brume (elle mangerait la ligne de
    // crête), qui s'éclaircit au loin vers la couleur de l'horizon (les crêtes se détachent l'une de
    // l'autre). Sa profondeur est repoussée au fond (au-delà d'environ 2 km de tout le reste) : grossier,
    // il dépasse par endroits la chaussée des tronçons (rampe du départ), et ne doit jamais la cacher.
    // Dans sa tranche du tampon de profondeur, la profondeur suit le logarithme de la distance : avec
    // la profondeur ordinaire, toutes ses crêtes y tombaient sur la même valeur et se battaient
    // (crêtes lointaines qui clignotent en roulant).
    this.farMaterial = new MeshStandardMaterial({ color: '#0a0f1e', roughness: 1, envMapIntensity: 0 });
    this.farMaterial.fog = false;
    this.farMaterial.name = 'nuit_lointain';
    const haze = new Color(SKY.horizon).multiplyScalar(0.55);
    this.farHaze = haze;
    this.farMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uHaze = { value: haze };
      shader.uniforms.uHazeMin = this.farHazeMin;
      shader.uniforms.uDay = uniforms.pmbJour;
      // La brume au sol monte au pied des versants : la même que celle du décor.
      for (const nom of ['pmbMistBase', 'pmbMistDensity', 'pmbMistColor', 'pmbBancs', 'pmbMoonDir', 'pmbSkyHorizon', 'pmbSkyZenith', 'pmbTime'] as const) shader.uniforms[nom] = uniforms[nom];
      shader.vertexShader = `varying float vVille;\nvarying float vMur;\n${shader.vertexShader}`.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        // Part de ville (tools/maps/pave.mjs), 2 sur un rempart, 3 sur un hameau (crete.mjs, vMur : hauteur) ; sans cet attribut, 0 : des prés et des bois.
        vVille = uv.x / 64.0;
        vMur = uv.y / 64.0;
        gl_Position.z = ( 0.99985 + 0.00014 * clamp( log2( max( gl_Position.w, 150.0 ) / 150.0 ) / 7.4, 0.0, 1.0 ) ) * gl_Position.w;`,
      );
      shader.fragmentShader = `varying float vVille;\nvarying float vMur;\nuniform vec3 uHaze;\nuniform float uHazeMin;\nuniform float uDay;\nuniform vec3 pmbMoonDir;\nuniform vec3 pmbSkyHorizon;\nuniform vec3 pmbSkyZenith;\nuniform float pmbTime;\n${BRUIT_DECOR}\n${BRUME}\n${shader.fragmentShader}`.replace(
        '#include <opaque_fragment>',
        `float portee = length( vViewPosition );
        float voile = max( smoothstep( 1200.0, 11000.0, portee ) * 0.8, uHazeMin );
        ${aride || montagne ? 'vec3 lumiereNue = outgoingLight;' : ''}
        if ( vVille > 2.5 ) {
          // Hameau d'un vallon : murs clairs, toits gris, fenêtres allumées la nuit.
          outgoingLight = ( 0.7 * outgoingLight / max( diffuse, vec3( 1e-3 ) ) + 0.25 ) * mix( vec3( 0.55, 0.5, 0.42 ), vec3( 0.16, 0.155, 0.15 ), step( 0.5, vMur ) ) * mix( 0.05, 1.0, uDay );
          outgoingLight += vec3( 1.0, 0.5, 0.18 ) * 0.8 * step( vMur, 0.5 ) * ( 1.0 - uDay );
          voile *= 0.6;
        } else if ( vVille > 1.5 ) {
          // Rempart : la pierre pâle qui file d'une crête à l'autre, son chemin rougi par les lanternes.
          outgoingLight = ( 0.6 * outgoingLight / max( diffuse, vec3( 1e-3 ) ) + 0.35 ) * vec3( 0.5, 0.43, 0.33 ) * mix( 0.05, 1.0, uDay );
          outgoingLight += vec3( 0.2, 0.06, 0.016 ) * smoothstep( 0.72, 1.0, vMur ) * ( 1.0 - uDay );
          voile *= 0.7;
        } else if ( vVille > 0.5 ) {
          // Ville : le pavé de près, puis des îlots de zinc et de pierre coupés de rues.
          vec3 sol = cameraPosition - vViewPosition * mat3( viewMatrix );
          vec2 p = mat2( 0.9, 0.436, -0.436, 0.9 ) * sol.xz / 19.0;
          float fin = 1.0 - smoothstep( 0.3, 1.1, length( fwidth( p ) ) );
          float g = fract( sin( dot( floor( p ), vec2( 41.3, 289.1 ) ) ) * 4375.85 );
          vec2 f = abs( fract( p ) - 0.5 );
          vec3 toit = mix( vec3( 0.15, 0.175, 0.205 ), vec3( 0.3, 0.27, 0.22 ), step( 0.64, g ) ) * ( 0.75 + 0.5 * fract( g * 7.3 ) );
          toit = mix( vec3( 0.18, 0.187, 0.195 ), toit * ( 1.0 - 0.6 * step( 0.4, max( f.x, f.y ) ) ), fin );
          vec3 ville = mix( vec3( 0.185, 0.178, 0.165 ) * ( 0.8 + 0.4 * pmbNoise( sol.xz * 0.05 ) ), toit, smoothstep( 300.0, 750.0, portee ) );
          outgoingLight *= ville * mix( 0.12, 1.0, uDay ) / max( diffuse, vec3( 1e-3 ) );
          voile = mix( voile, max( uHazeMin, 0.88 * smoothstep( 300.0, 5000.0, portee ) ), uDay );
        } else if ( uDay > 0.0 ) {
          // Pentes rocheuses et versants boisés. La variation de couleur reste
          // calée sur les reliefs réels, même en panoramique ou dans un reflet.
          vec3 terrain = cameraPosition - vViewPosition * mat3( viewMatrix );
          vec3 normale = normal * mat3( viewMatrix );
          // Deux directions obliques cassent les traînées verticales
          // sur les versants qui font face à la caméra.
          vec2 q = mat2(0.8,0.6,-0.6,0.8)*terrain.xz;
          vec2 pente = q + terrain.y * vec2(-0.24,0.17);
          float px = length(fwidth(pente));
          float fin = 1.0-smoothstep(2.5,12.0,px);
          float massif = pmbNoise(pente*0.0043);
          float combe = pmbNoise(pente*0.013 + 2.8*massif);
          float futaie = pmbNoise(pente*0.046 + combe);
          float aiguille = (pmbNoise(pente*0.19)-0.5)*fin;
          float bois = smoothstep(0.27,0.74,0.48*massif+0.32*combe+0.2*futaie+0.21*aiguille);
          float penteRoche = 1.0-smoothstep(0.70,0.95,normale.y+0.22*(combe-0.5)+0.1*aiguille);
          vec2 strate = vec2(q.x*0.012,terrain.y*0.078+q.y*0.009+combe*1.6);
          float cassure = abs(2.0*pmbNoise(strate)-1.0);
          float roche = smoothstep(0.27,0.84,penteRoche + 0.26*(futaie-0.5) + 0.13*cassure);
          // La matière de base est verte. Rééquilibrer le calcaire en
          // lumière linéaire et laisser les fonds de vallée dans le bleu.
          vec3 teinte = mix(vec3(0.115,0.27,0.285),vec3(0.92,0.96,0.49),bois);
          teinte *= (0.73+0.48*futaie+0.55*aiguille);
          vec3 calcaire = vec3(1.48,0.91,1.76)*(0.50+0.39*combe+0.29*cassure+0.20*aiguille);
          teinte = mix(teinte,calcaire,roche);
          ${automne ? `// Forêt d'automne : massifs d'or et de rouille entre les pins.
          float dore = smoothstep(0.42,0.62,0.55*pmbNoise(pente*0.021+3.0)+0.45*pmbNoise(pente*0.09));
          float rouge = smoothstep(0.55,0.7,pmbNoise(pente*0.034+11.0));
          teinte = mix(teinte,mix(vec3(1.3,1.0,0.42),vec3(1.45,0.7,0.36),rouge)*(0.55+0.6*futaie+0.6*aiguille),dore*(1.0-roche)*0.85);
          teinte = mix(teinte,vec3(1.2,1.08,1.0)*(0.5+0.39*combe+0.29*cassure),roche*0.9);` : ''}
          ${gres ? `// Collines d'eucalyptus gris-vert, clairières de paille (seules, contre le terrain détaillé), falaises ocre au bord de l'eau.
          teinte = mix(vec3(1.55,1.2,0.74),vec3(0.62,0.68,0.6),smoothstep(0.24,0.66,bois)*smoothstep(60.0,700.0,portee))*(0.62+0.5*futaie+0.4*aiguille);
          teinte = mix(teinte,vec3(1.9,1.22,0.86)*(0.5+0.4*combe+0.35*cassure),roche);` : ''}
          outgoingLight *= mix(vec3(1.0),teinte,uDay);
          ${aride ? `// Collines nues : sable pâle au pied, bancs rouille, crêtes dans l'ombre.
          float strates = pmbNoise(vec2(terrain.y*0.045+combe*1.4,q.x*0.0016));
          teinte = mix(vec3(0.82,0.66,0.56),vec3(1.22,1.1,1.0),massif)*(0.78+0.3*futaie+0.3*aiguille);
          teinte = mix(teinte,mix(vec3(0.62,0.4,0.33),vec3(1.12,0.86,0.72),strates)*(0.7+0.35*cassure),roche);
          outgoingLight = lumiereNue*mix(vec3(1.0),teinte,uDay);` : ''}
          float brume = 1.0 - smoothstep(-90.0,420.0,terrain.y-cameraPosition.y);
          float distanceVoile = smoothstep(0.0,1.0,log2(1.0+portee*0.0007)/4.2);
          float jour = mix(uHazeMin*(0.075+0.36*brume),0.88,distanceVoile);
          voile = mix( voile, jour, uDay );
        }
        ${montagne ? `if ( vVille < 0.5 ) ${MONTAGNE_LOINTAIN}` : ''}
        outgoingLight = mix( outgoingLight, uHaze, voile );
        vec4 nappe = pmbBrume( cameraPosition - vViewPosition * mat3( viewMatrix ), pmbMoonDir, pmbSkyHorizon, pmbSkyZenith, pmbTime );
        outgoingLight = mix( outgoingLight, nappe.rgb, nappe.a );
        #include <opaque_fragment>`,
      );
    };
    this.farMaterial.customProgramCacheKey = () => (aride ? 'pmb-nuit-lointain-aride' : automne ? 'pmb-nuit-lointain-automne' : gres ? 'pmb-nuit-lointain-gres' : montagne ? 'pmb-nuit-lointain-montagne' : 'pmb-nuit-lointain');
  }

  /**
   * Moment posé (0 la nuit, 1 le jour ; moteur.ts, applyMoment) : ce qui ne se montre que de jour. Les
   * caissons des enseignes éteintes paraissent passé la mi-chemin (la nuit, ils ne sont pas dessinés).
   */
  poserJour(jour: number): void {
    this.signDayMaterial.visible = jour > 0.5;
  }

  /** Géométrie d'un objet d'ailleurs (mobilier.ts). */
  objet(nature: ObjetPose): BufferGeometry {
    let g = this.objets.get(nature);
    if (!g) this.objets.set(nature, (g = OBJETS[nature]()));
    return g;
  }

  /** Feuillu d'une forêt mêlée : la même silhouette que le platane des quais, sous la matière des arbres. */
  feuillu(): BufferGeometry {
    let g = this.objets.get('hetre');
    if (!g) this.objets.set('hetre', (g = (this.planche === 'montagne' ? hetreGeometry : plataneGeometry)(this.fogFar >= 600)));
    return g;
  }

  essence(nature: keyof typeof ESSENCES): BufferGeometry {
    let g = this.objets.get(nature);
    if (!g) this.objets.set(nature, (g = nature === 'bouleau' && this.planche === 'montagne' ? bouleauFeuilluGeometry(futBouleau(), this.fogFar >= 600) : ESSENCES[nature]()));
    return g;
  }

  /** Matière d'un repère vu jusqu'à `portee` mètres : une par rôle et par portée. */
  repere(role: 'pierre' | 'treillis' | 'neon', portee: number): MeshStandardMaterial {
    const cle = `${role}|${portee}`;
    let m = this.reperes.get(cle);
    if (!m) this.reperes.set(cle, (m = createLandmarkMaterial(this.uniforms, role, this.fogFar, portee)));
    return m;
  }

  dispose(): void {
    for (const m of this.reperes.values()) m.dispose();
    for (const g of this.objets.values()) g.dispose();
    this.libererPlanche();
    for (const g of [this.tree, this.maritime, this.lamp, this.etal, this.balise, ...this.panneaux, this.palm, this.shrub, this.feu, this.lens, this.halo, this.pole, this.signBox]) g.dispose();
    for (const m of [this.treeMaterial, this.beachMaterial, this.lampMaterial, this.poleMaterial, this.baliseMaterial, this.lensMaterial, this.haloMaterial, this.farMaterial, this.signDayMaterial]) m.dispose();
  }
}

interface LoadedChunk {
  index: number;
  group: Group;
  /** Têtes des lampadaires du tronçon, dans le repère de la carte. */
  lamps: Float32Array;
  geometries: BufferGeometry[];
  instanced: InstancedMesh[];
  /** Géométries d'instances propres au tronçon (enseignes). */
  owned: BufferGeometry[];
  /** Enseignes : position et teinte (6 nombres chacune), dans le repère de la carte. */
  neons: Float32Array;
  /** Parapluies de la foule (carrefour piéton) : ouverts sous la pluie. */
  parapluies: InstancedMesh | null;
  /** Petits objets (instances, bord de route) : masqués quand le tronçon est loin dans la brume. */
  details: Object3D[];
}

const work = { m: new Matrix4(), q: new Quaternion(), p: new Vector3(), s: new Vector3(), y: new Vector3(0, 1, 0) };

/** Pose des instances d'une nature dans un maillage instancié (une instance sur `every`). */
function instanced(data: readonly number[], every: number, geometry: BufferGeometry, material: Material, head: typeof LAMP_HEAD | null = null): InstancedMesh | null {
  const total = data.length / MAP_INSTANCE_STRIDE;
  const n = Math.ceil(total / every);
  if (n <= 0) return null;
  const mesh = new InstancedMesh(geometry, material, n);
  let k = 0;
  for (let i = 0; i < total; i += every) {
    const o = i * MAP_INSTANCE_STRIDE;
    const scale = data[o + 3] ?? 1;
    const cap = data[o + 4] ?? 0;
    work.q.setFromAxisAngle(work.y, cap);
    work.p.set(data[o] ?? 0, data[o + 1] ?? 0, data[o + 2] ?? 0);
    if (head) {
      // Halo : à la tête du lampadaire, au bout de sa crosse.
      work.p.x += Math.sin(cap) * head.reach * scale;
      work.p.z += Math.cos(cap) * head.reach * scale;
      work.p.y += (head.height - 0.15) * scale;
    }
    work.s.set(scale, scale, scale);
    work.m.compose(work.p, work.q, work.s);
    mesh.setMatrixAt(k, work.m);
    k += 1;
  }
  mesh.count = k;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Vers le bas : ce qu'il y a au pied d'une enseigne. */
const pied = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
pied.layers.enableAll();

/** Un fichier du décor permanent est demandé à cette distance de l'endroit où il se verrait, m : 4 s à 250 km/h. */
const AVANCE_FIXE = 280;

/** Un fichier du décor permanent : sa boîte (x, z, x, z), la distance où il se voit, son chargement. */
interface FichierFixe extends PermanentFile {
  boite: readonly [number, number, number, number];
  portee: number;
  charge: Promise<void> | null;
  pret: boolean;
}

/** Fichiers du décor permanent d'une carte ; le premier (fleuve, grands repères) se voit de partout. */
export function fichiersFixes(route: Pick<MapRoute, 'permanent'>, fogFar: number): FichierFixe[] {
  const p = route.permanent;
  if (!p) return [];
  return [
    { ...p, boite: [-Infinity, -Infinity, Infinity, Infinity], portee: Infinity, charge: null, pret: false },
    ...(p.parts ?? []).map((x) => ({ ...x, portee: Math.max(fogFar, ...Object.values(x.portees)) + 30, charge: null, pret: false })),
  ];
}

/** Distance d'un point à une boîte (x, z, x, z), m ; 0 dedans. */
export function distanceBoite(b: readonly [number, number, number, number], x: number, z: number): number {
  return Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]));
}

export interface DecorStatus {
  /** Tronçons chargés. */
  loaded: number;
  /** La fenêtre voulue est entièrement chargée. */
  complete: boolean;
  /** Un chargement a échoué alors qu'aucun tronçon n'était là (hors ligne à la première sortie). */
  failed: boolean;
}

export class Decor {
  private readonly maritime: boolean;
  /** Maisons de pays (« modeles.bati »: « montagne ») : ni corniche lumineuse, ni enseigne au néon, ni panneau nu. */
  private readonly pays: boolean;
  readonly root = new Group();
  /** Têtes de lampadaires de tous les tronçons chargés (3 nombres chacune). */
  lamps = new Float32Array(0);
  lampCount = 0;
  /** Enseignes des tronçons chargés : positions (3 nombres) et teintes (3 nombres), et leur nombre. */
  neonPositions = new Float32Array(0);
  neonColors = new Float32Array(0);
  neonCount = 0;
  readonly status: DecorStatus = { loaded: 0, complete: false, failed: false };
  /** Sol et bâti des tronçons chargés, pour la garde des caméras. */
  readonly relief = new Relief();
  /** Enseignes : leur matière et le rail (posés par le moteur ; sans eux, pas d'enseigne). */
  signs: { material: ShaderMaterial; rail: Rail } | null = null;
  private readonly loader = new GLTFLoader();
  private readonly loaded = new Map<number, LoadedChunk>();
  private readonly pending = new Set<number>();
  private readonly wanted: number[] = [];
  private lastAt = -2;
  private disposed = false;
  private retryAt = 0;
  private nextCheck = 0;
  private readonly wantedInfo = { route: 0 };
  private readonly nearOnly = new Set<number>();
  /** Décor permanent de la carte (quais, ponts, immeubles, repères) : ses fichiers, leur chargement, ses maillages et leur portée. */
  private readonly fixes: FichierFixe[];
  private readonly reliefFixe = createChunkRelief();
  private readonly permanents: Array<{ mesh: Mesh; portee: number; enseignes: boolean }> = [];
  /** Tunnels de la route (météo locale, lampes de voûte). */
  readonly spans: Span[];

  private readonly base: string;
  private readonly route: MapRoute;
  private readonly roles: ReadonlyMap<string, Material>;
  private readonly kit: DecorKit;
  private readonly profile: DriveProfile;
  /** Ombre du décor au soleil (de jour). */
  private readonly ombre: OmbreDecor;
  readonly piste?: ReturnType<typeof cyclistes>;
  private readonly oublierAtlas: () => void;

  constructor(base: string, route: MapRoute, roles: ReadonlyMap<string, Material>, kit: DecorKit, profile: DriveProfile) {
    const parc = route.promenade;
    if (parc) {
      kit.uniforms.pmbLittoral.value.set(parc.origine[0], parc.origine[2], ...parc.direction);
      if (!parc.port) kit.uniforms.pmbParc.value.set(parc.debut, parc.fin, parc.repere);
      else {
        const [tx, tz] = parc.direction;
        kit.uniforms.pmbPort.value.set(parc.debut, parc.fin, parc.repere);
        kit.uniforms.pmbVoiliers.value = Math.min(MAX_VOILIERS, parc.port.voiliers.length);
        parc.port.voiliers.slice(0, MAX_VOILIERS).forEach(([s,r], i) => {
          const u = s - parc.repere;
          kit.uniforms.pmbAmarres.value[i]!.set(parc.origine[0] + tx*u - tz*r, parc.origine[2] + tz*u + tx*r);
        });
      }
    }
    if (parc && !parc.port && profile.treeEvery === 1) {
      this.piste = cyclistes(parc, kit.beachMaterial);
      this.root.add(this.piste.mesh);
    }
    this.oublierAtlas = route.neons ? chargerAtlasNeon(base + route.neons.atlas) : () => undefined;
    this.pays = route.modeles?.bati === 'montagne';
    this.maritime = route.chunks.some((c) => c.instances.palmier?.length);
    this.base = base;
    this.route = route;
    this.roles = roles;
    this.kit = kit;
    this.profile = profile;
    this.spans = tunnelSpans(route.sections);
    this.fixes = fichiersFixes(route, profile.fogFar);
    this.root.name = 'sortie_decor';
    // Économie (brume plus proche) : carte d'ombre deux fois moins fine.
    this.ombre = new OmbreDecor(kit.uniforms, profile.fogFar < 600 ? OMBRE_DECOR.size / 2 : OMBRE_DECOR.size);
    this.root.add(this.ombre.trigger);
  }

  /** Rendus de la carte d'ombre du décor depuis le début de la sortie (diagnostic). */
  get ombreRendus(): number {
    return this.ombre.renders;
  }

  /** Relief lointain, une fois pour toute la sortie. */
  async loadFar(): Promise<void> {
    const far = this.route.far;
    if (!far) return;
    const gltf = await this.loader.loadAsync(this.base + far.file);
    if (this.disposed) return;
    gltf.scene.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const role = (o.material as Material).name;
      (o.material as Material).dispose();
      o.material = (role === 'eau' && this.roles.get('large')) || this.kit.farMaterial;
    });
    gltf.scene.name = 'sortie_lointain';
    gltf.scene.userData.farGeometries = true;
    this.root.add(gltf.scene);
  }

  /**
   * Un fichier du décor permanent, une fois : gardé jusqu'à la fin de la sortie. Les enseignes se posent sur
   * ses façades : un tronçon attend ceux qu'il touche.
   */
  private loadPermanent(fixe: FichierFixe): Promise<void> {
    fixe.charge ??= this.lirePermanent(fixe).then(
      () => {
        fixe.pret = true;
      },
      (e: unknown) => {
        fixe.charge = null;
        throw e;
      },
    );
    return fixe.charge;
  }

  private async lirePermanent(fixe: FichierFixe): Promise<void> {
    const gltf = await this.loader.loadAsync(this.base + fixe.file);
    const meshes: Mesh[] = [];
    gltf.scene.traverse((o) => {
      if (o instanceof Mesh) meshes.push(o);
    });
    gltf.scene.updateMatrixWorld(true);
    const relief = this.reliefFixe;
    for (const o of meshes) {
      const source = o.material as Material;
      const role = source.name;
      source.dispose();
      if (this.disposed) {
        o.geometry.dispose();
        continue;
      }
      const portee = fixe.portees[o.name];
      o.material = portee ? this.kit.repere(role === 'treillis' || role === 'neon' ? role : 'pierre', portee) : (this.roles.get(role) as Material);
      if (isNoMirror(role)) o.layers.set(NO_MIRROR_LAYER);
      if (role === 'pierre' || role === 'neon') o.layers.enable(SUN_CASTER_LAYER);
      this.permanents.push({ mesh: o, portee: portee ?? this.profile.fogFar, enseignes: role === 'pierre' && !portee });
      if (role === 'treillis') continue;
      // Garde des caméras : l'eau porte, le bâti ne se traverse pas (positions remises en mètres).
      const g = o.geometry as BufferGeometry;
      const p = g.getAttribute('position');
      const metres = new Float32Array(p.count * 3);
      const k = o.scale.x;
      for (let i = 0; i < p.count; i += 1) {
        metres[i * 3] = p.getX(i) * k;
        metres[i * 3 + 1] = p.getY(i) * k;
        metres[i * 3 + 2] = p.getZ(i) * k;
      }
      addRoleMesh(relief, role === 'pierre' ? 'toit' : role, metres, g.getIndex()?.array ?? null, o.position.x, o.position.y, o.position.z);
    }
    if (this.disposed) return;
    this.relief.set(-1, relief);
    gltf.scene.name = 'sortie_permanent';
    this.root.add(gltf.scene);
    this.ombre.invalidate();
  }

  /**
   * Fenêtre de tronçons autour de l'abscisse `s` (caméra en `cx`, `cz`) : charge ce qui manque, libère
   * le reste. La fenêtre va jusqu'où la brume a tout mangé, et prend les tronçons proches de la caméra
   * (lacets) : aucun tronçon n'apparaît ni ne disparaît dans le champ.
   */
  update(s: number, now: number, cx = Number.NaN, cz = Number.NaN): void {
    this.followSun(s);
    const at = chunkAt(this.route.chunks, s);
    if (at === this.lastAt && now < this.nextCheck && (this.status.complete || now < this.retryAt)) return;
    this.lastAt = at;
    this.nextCheck = now + 400;
    const p = this.profile;
    const plan = chunkPlan(p);
    wantedChunks(this.route.chunks, s, p.behind, p.ahead, this.route.loop, plan.reach, cx, cz, cx === cx ? plan.near : 0, plan.cap, this.wanted, this.wantedInfo);
    // Tronçons pris par leur seule proximité (rue parallèle, lacet plus haut) : leur sol et leurs
    // bâtiments, sans leurs petits objets (budget d'appels de dessin).
    this.nearOnly.clear();
    for (let k = this.wantedInfo.route; k < this.wanted.length; k += 1) this.nearOnly.add(this.wanted[k] as number);
    const before = this.loaded.size;
    for (const [index, chunk] of this.loaded) if (!this.wanted.includes(index)) this.unload(chunk);
    let complete = true;
    // Décor permanent : attendu quand il se voit, demandé d'avance quand on s'en approche.
    for (const f of this.fixes) {
      if (f.pret) continue;
      const loin = cx === cx ? distanceBoite(f.boite, cx, cz) - f.portee : 0;
      if (loin < 0) complete = false;
      if (loin < AVANCE_FIXE && !f.charge) {
        this.loadPermanent(f).catch(() => {
          this.retryAt = performance.now() + 3000;
        });
      }
    }
    for (const index of this.wanted) {
      if (this.loaded.has(index)) continue;
      complete = false;
      if (!this.pending.has(index)) void this.load(index);
    }
    this.status.complete = complete;
    this.status.loaded = this.loaded.size;
    if (this.loaded.size !== before) this.collectLamps();
    if (cx === cx) this.hideFogged(cx, cz, p.fogFar + 30, p.fogFar * 0.7);
  }

  /** Carte d'ombre du décor : centrée devant le véhicule (abscisse `s`), le long de sa marche. */
  private followSun(s: number): void {
    const { rail, step } = this.route;
    const count = Math.floor(rail.length / 3);
    if (count < 2) return;
    const i = Math.max(0, Math.min(count - 2, Math.round(s / step)));
    const x = rail[i * 3] ?? 0;
    const tx = (rail[(i + 1) * 3] ?? 0) - x;
    const tz = (rail[(i + 1) * 3 + 2] ?? 0) - (rail[i * 3 + 2] ?? 0);
    const tl = Math.hypot(tx, tz) || 1;
    this.ombre.follow(x, rail[i * 3 + 1] ?? 0, rail[i * 3 + 2] ?? 0, tx / tl, tz / tl);
  }

  /**
   * Tronçons chargés mais entièrement au-delà de la brume pleine : gardés (la route ne s'arrête pas
   * avant la brume) mais pas dessinés. Au-delà de `detail` mètres (il ne reste qu'environ 15 % de
   * l'image sous la brume), leurs petits objets (arbres, lampadaires et halos, que les lumières
   * lointaines relaient, enseignes, piquets) ne sont pas dessinés : budget d'appels de dessin (§ 8).
   */
  private hideFogged(cx: number, cz: number, far: number, detail: number): void {
    for (const { mesh, portee } of this.permanents) {
      const b = mesh.geometry.boundingSphere;
      if (!b) continue;
      const k = mesh.scale.x;
      mesh.visible = Math.hypot(mesh.position.x + b.center.x * k - cx, mesh.position.z + b.center.z * k - cz) < portee + 30 + b.radius * k;
    }
    for (const c of this.loaded.values()) {
      const b = this.route.chunks[c.index]?.box;
      if (!b) continue;
      const dx = Math.max((b[0] ?? 0) - cx, 0, cx - (b[3] ?? 0));
      const dz = Math.max((b[2] ?? 0) - cz, 0, cz - (b[5] ?? 0));
      const d2 = dx * dx + dz * dz;
      c.group.visible = d2 < far * far;
      const near = d2 < detail * detail && !this.nearOnly.has(c.index);
      for (let i = 0; i < c.details.length; i += 1) (c.details[i] as Object3D).visible = near;
      if (c.parapluies) c.parapluies.visible = near && this.kit.uniforms.pmbRain.value > 0.2;
    }
  }

  private async load(index: number): Promise<void> {
    const chunk = this.route.chunks[index] as MapChunk;
    this.pending.add(index);
    try {
      const [x0, , z0, x1, , z1] = chunk.box;
      const touches = this.fixes.filter((f) => f.boite[0] < x1 + 45 && f.boite[2] > x0 - 45 && f.boite[1] < z1 + 45 && f.boite[3] > z0 - 45);
      const [gltf] = await Promise.all([this.loader.loadAsync(this.base + chunk.file), ...touches.map((f) => this.loadPermanent(f))]);
      if (this.disposed) return;
      this.pending.delete(index);
      if (!this.wanted.includes(index)) {
        gltf.scene.traverse((o) => {
          if (o instanceof Mesh) {
            o.geometry.dispose();
            (o.material as Material).dispose();
          }
        });
        return;
      }
      this.add(index, chunk, gltf.scene);
      this.status.failed = false;
    } catch {
      this.pending.delete(index);
      // Hors ligne ou fichier absent : on réessaie plus tard ; sans aucun tronçon, c'est l'échec.
      if (this.loaded.size === 0) this.status.failed = true;
      this.retryAt = performance.now() + 3000;
      this.lastAt = -2;
    }
  }

  private add(index: number, chunk: MapChunk, scene: Object3D): void {
    const group = new Group();
    group.name = `troncon_${index}`;
    group.position.set(...chunk.origin);
    const geometries: BufferGeometry[] = [];
    const relief = createChunkRelief();
    const walls: Mesh[] = [];
    // Ses hôtels portent leurs propres enseignes (tools/maps/deco.mjs).
    const deco = this.route.modeles?.bati === 'deco';
    const [ox, oy, oz] = chunk.origin;
    const meshes: Mesh[] = [];
    scene.traverse((o) => {
      if (o instanceof Mesh) meshes.push(o);
    });
    for (const o of meshes) {
      const source = o.material as Material;
      const role = source.name || o.name.replace(/^fusion_/, '');
      const material = this.roles.get(role);
      source.dispose();
      this.prepare(o, role, chunk);
      geometries.push(o.geometry);
      const geometry = o.geometry as BufferGeometry;
      const indices = geometry.getIndex();
      addRoleMesh(relief, role, geometry.getAttribute('position').array, indices ? indices.array : null, ox + o.position.x, oy + o.position.y, oz + o.position.z);
      if (role === 'mur') walls.push(o);
      if (!material || geometry.getAttribute('position').count === 0) {
        o.visible = false;
        continue;
      }
      o.material = material;
      if (isNoMirror(role)) o.layers.set(NO_MIRROR_LAYER);
      if (SUN_CASTER_ROLES.has(role) || (deco && role === 'pierre')) o.layers.enable(SUN_CASTER_LAYER);
      // Circuit : grillages, bandes et tribunes, les plus proches, avant le bâti et le sol qu'ils cachent.
      if (role === 'neon' && this.route.modeles?.bord) o.renderOrder = -1;
    }
    group.add(scene);
    this.relief.set(index, relief);
    const owned: BufferGeometry[] = [];
    const instancedMeshes: InstancedMesh[] = [];
    const put = (mesh: InstancedMesh | null, caster = false) => {
      if (!mesh) return;
      instancedMeshes.push(mesh);
      group.add(mesh);
      if (caster) mesh.layers.enable(SUN_CASTER_LAYER);
    };
    const { arbre, lampadaire, balise, feu, palmier, massif, etal, hetre } = chunk.instances;
    const tete = teteLampe(this.route);
    const parc = this.route.promenade;
    const arbresQuai: [number,number][] = [];
    const degager = (data: readonly number[], arbuste = false) => {
      if (!parc || (!this.piste && !parc.port) || this.profile.treeEvery !== 1) return data;
      const libres: number[] = [];
      const [tx,tz] = parc.direction;
      for (let k=0;k<data.length;k+=MAP_INSTANCE_STRIDE) {
        const x = chunk.origin[0]+data[k]!, z = chunk.origin[2]+data[k+2]!;
        if (this.piste && surPiste(parc,x,z)) continue;
        const dx = x-parc.origine[0], dz = z-parc.origine[2];
        const s = parc.repere+dx*tx+dz*tz, r = -dx*tz+dz*tx;
        if (parc.port && s >= parc.debut && s < parc.fin && r > 6.5 && r < 13.3) {
          // Laisser libre l'allée devant les bancs. Les buissons forment
          // une rangée basse derrière les sièges, le long de la balustrade.
          if (arbuste) {
            const d = 11.84-r;
            const y = this.route.rail[3*Math.round(s/this.route.step)+1] ?? parc.origine[1];
            libres.push(data[k]!-d*tz, y+0.18-chunk.origin[1], data[k+2]!+d*tx,
              Math.min(data[k+3]!,0.84), Math.atan2(-tz,tx));
            continue;
          }
          if (parc.port.bancs.some(b => s>b-2.65 && s<b+1.4 && r<10.15)) continue;
          if (r > 7.3 && r < 11.6) arbresQuai.push([s,r]);
        }
        libres.push(...data.slice(k,k+MAP_INSTANCE_STRIDE));
      }
      return libres;
    };
    if (massif && this.profile.treeEvery === 1) put(instanced(degager(massif,true), 1, this.kit.shrub, this.kit.treeMaterial), true);
    if (arbre) put(instanced(degager(arbre), this.profile.treeEvery, this.maritime ? this.kit.maritime : this.kit.tree, this.kit.treeMaterial), true);
    if (hetre) put(instanced(hetre, this.profile.treeEvery, this.kit.feuillu(), this.kit.treeMaterial), true);
    if (palmier) put(instanced(degager(palmier), this.profile.treeEvery, this.kit.palm, this.kit.treeMaterial), true);
    for (const nature of Object.keys(ESSENCES) as Array<keyof typeof ESSENCES>) {
      const data = chunk.instances[nature];
      if (data) put(instanced(data, this.profile.treeEvery, this.kit.essence(nature), this.kit.treeMaterial), true);
    }
    let feuxLights: number[] = [];
    if (feu) {
      put(instanced(feu, 1, this.kit.feu, this.kit.poleMaterial), true);
      const lenses = feuLenses(feu, chunk.origin, this.kit.lens, this.kit.lensMaterial);
      put(lenses.mesh);
      feuxLights = lenses.lights;
    }
    if (lampadaire) {
      put(instanced(lampadaire, 1, this.kit.lamp, this.kit.papier ? this.kit.beachMaterial : this.kit.lampMaterial), true);
      const halo = instanced(lampadaire, 1, this.kit.halo, this.kit.haloMaterial, tete);
      if (halo) {
        // Les halos ne bloquent rien et passent après l'opaque ; ils se reflètent sur la chaussée.
        halo.renderOrder = 5;
        put(halo);
      }
    }
    if (etal) put(instanced(etal, 1, this.kit.etal, this.kit.beachMaterial), true);
    const lumieresObjets: number[] = [];
    let parapluies: InstancedMesh | null = null;
    for (const nature of Object.keys(OBJETS) as ObjetPose[]) {
      // Les parapluies vont avec la foule : mêmes places, ouverts quand il pleut.
      const data = chunk.instances[nature === 'parapluies' ? 'foule' : nature];
      if (!data) continue;
      if (nature === 'parapluies') {
        parapluies = instanced(data, this.profile.treeEvery, this.kit.objet(nature), this.kit.beachMaterial);
        put(parapluies);
        continue;
      }
      put(instanced(data, nature === 'cactus' || nature === 'rocher' || nature === 'bloc' || nature === 'roseau' || nature === 'foule' ? this.profile.treeEvery : 1, this.kit.objet(nature), this.kit.beachMaterial), true);
      if (nature === 'distributeur' || nature === 'lanterne' || nature === 'terrasse' || nature === 'fontaine') lumieresObjets.push(...lueurs(data, chunk.origin, LUEURS[nature]));
    }
    if (balise) put(instanced(balise, 1, this.kit.balise, this.kit.baliseMaterial));
    // Piquets tous les 50 m et panneaux sans texte de loin en loin (ronds et triangles, un côté puis
    // l'autre) : fondus en un seul maillage par tronçon, un seul appel de dessin.
    const roadside = this.roadside(chunk);
    const details: Object3D[] = [];
    if (this.route.promenade && this.profile.treeEvery === 1) {
      const plage = promenade(chunk, this.route.promenade, this.route, arbresQuai);
      if (plage) {
        const parc = new Mesh(plage, this.kit.beachMaterial);
        parc.layers.enable(SUN_CASTER_LAYER);
        owned.push(plage);
        group.add(parc);
        details.push(parc);
      }
    }
    // Fils d'une ligne électrique, lisses et piquets d'une clôture : une géométrie par tronçon, bâtie ici.
    for (const nature of ['cloture', 'poteaubois'] as const) {
      const g = this.profile.treeEvery === 1 && chunk.instances[nature] ? relier(chunk.instances[nature], nature) : null;
      if (!g) continue;
      owned.push(g);
      const lien = new Mesh(g, this.kit.beachMaterial);
      group.add(lien);
      details.push(lien);
    }
    if (roadside) {
      owned.push(roadside.geometry);
      group.add(roadside);
      details.push(roadside);
    }
    // Une ville de néons a ses enseignes bâties avec elle.
    const placed = this.signs && !this.route.neons && !deco && !this.pays ? this.placeSigns(chunk, group, [...walls, ...this.permanents.filter((o) => o.enseignes).map((o) => o.mesh)]) : null;
    if (placed?.signs) {
      owned.push(placed.signs.geometry);
      put(placed.signs);
      const boxes = this.signBoxes(placed.signs);
      owned.push(boxes.geometry);
      put(boxes);
    }
    if (placed && placed.poles.length > 0) {
      const poles = new InstancedMesh(this.kit.pole, this.kit.poleMaterial, placed.poles.length);
      placed.poles.forEach((m, i) => poles.setMatrixAt(i, m));
      poles.instanceMatrix.needsUpdate = true;
      poles.computeBoundingSphere();
      poles.layers.set(NO_MIRROR_LAYER);
      put(poles);
    }
    if (this.profile.treeEvery === 1 && !this.route.neons && !this.pays) {
      for (const mur of walls) ajouterCorniches(mur.geometry, oy + mur.position.y, this.route.terrasses);
    }
    const vault = tunnelLamps(this.spans, chunk.from, chunk.to, this.route.rail, this.route.step);
    const lamps = new Float32Array(((lampadaire?.length ?? 0) / MAP_INSTANCE_STRIDE) * 3 + vault.length);
    lamps.set(vault, lamps.length - vault.length);
    for (let i = 0; i * MAP_INSTANCE_STRIDE < (lampadaire?.length ?? 0); i += 1) {
      const o = i * MAP_INSTANCE_STRIDE;
      const l = lampadaire as number[];
      const scale = l[o + 3] ?? 1;
      const cap = l[o + 4] ?? 0;
      lamps[i * 3] = chunk.origin[0] + (l[o] ?? 0) + Math.sin(cap) * tete.reach * scale;
      lamps[i * 3 + 1] = chunk.origin[1] + (l[o + 1] ?? 0) + tete.height * scale;
      lamps[i * 3 + 2] = chunk.origin[2] + (l[o + 2] ?? 0) + Math.cos(cap) * tete.reach * scale;
    }
    this.root.add(group);
    details.push(...instancedMeshes);
    this.loaded.set(index, { index, group, lamps, geometries, instanced: instancedMeshes, owned, neons: new Float32Array([...(placed?.lights ?? []), ...feuxLights, ...lumieresObjets, ...(chunk.lueurs ?? []).map((v, i) => (i % 6 < 3 ? v + (chunk.origin[i % 6] ?? 0) : v))]), details, parapluies });
    this.status.loaded = this.loaded.size;
    this.status.complete = this.wanted.every((i) => this.loaded.has(i)) && !this.fixes.some((f) => f.charge && !f.pret);
    this.collectLamps();
    this.ombre.invalidate();
  }

  /**
   * Piquets de bord de route (hors agglomération, hors ouvrages) : un tous les 50 m de chaque côté,
   * à 1 m du bord de la chaussée, d'après le rail et la largeur des sections ; leur catadioptre
   * s'allume dans les phares à cadence régulière (l'impression de vitesse en vient beaucoup).
   */
  private roadsidePosts(chunk: MapChunk, every: number, margin: number, shift: number, out: number[]): void {
    const { rail, step, sections } = this.route;
    const count = Math.floor(rail.length / 3);
    const single = every > 100;
    for (let s = Math.ceil((chunk.from - shift) / every) * every + shift; s < chunk.to; s += every) {
      if (s < chunk.from) continue;
      const sec = sections.find((x) => s >= x.from && s < x.to);
      if (!sec || sec.urban || sec.ground !== 'sol') continue;
      const i = Math.max(0, Math.min(count - 2, Math.round(s / step)));
      const x = rail[i * 3] ?? 0;
      const y = rail[i * 3 + 1] ?? 0;
      const z = rail[i * 3 + 2] ?? 0;
      const tx = (rail[(i + 1) * 3] ?? 0) - x;
      const tz = (rail[(i + 1) * 3 + 2] ?? 0) - z;
      const tl = Math.hypot(tx, tz) || 1;
      const off = sec.width / 2 + margin;
      for (const side of single ? [this.route.modeles?.conduite === 'gauche' || Math.round(s / every) % 2 !== 0 ? 1 : -1] : [1, -1]) {
        // Gauche de la marche : (tz, −tx) ; la face des panneaux regarde ceux qui arrivent.
        out.push(x + (side * off * tz) / tl - chunk.origin[0], y - chunk.origin[1], z - (side * off * tx) / tl - chunk.origin[2], 1, Math.atan2(-tx, -tz));
      }
    }
  }

  /**
   * Bord de route hors agglomération et hors ouvrages, d'après le rail et la largeur des sections :
   * piquets tous les 50 m de chaque côté à 1 m du bord (leur catadioptre s'allume dans les phares à
   * cadence régulière : l'impression de vitesse en vient beaucoup), panneaux sans texte de loin en
   * loin. Un seul maillage par tronçon.
   */
  private roadside(chunk: MapChunk): Mesh | null {
    // Une piste fermée ou un port a ses dégagements : ni piquet ni panneau dedans.
    if (this.route.modeles?.bord && this.route.modeles.bord !== 'course') return null;
    const parts: BufferGeometry[] = [];
    const kinds: Array<[number, number, number, BufferGeometry]> = [
      [50, 1, 0, this.kit.balise],
      // Un village de montagne a ses propres panneaux, posés avant les virages (tools/maps/montagne.mjs).
      ...(this.pays ? [] : ([[420, 1.6, 0, this.kit.panneaux[0]], [610, 1.6, 230, this.kit.panneaux[1]]] as Array<[number, number, number, BufferGeometry]>)),
    ];
    for (const [every, margin, shift, base] of kinds) {
      const data: number[] = [];
      this.roadsidePosts(chunk, every, margin, shift, data);
      for (let o = 0; o + 4 < data.length; o += MAP_INSTANCE_STRIDE) {
        work.q.setFromAxisAngle(work.y, data[o + 4] ?? 0);
        work.p.set(data[o] ?? 0, data[o + 1] ?? 0, data[o + 2] ?? 0);
        work.s.set(1, 1, 1);
        const g = base.index ? base.toNonIndexed() : base.clone();
        for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
        g.applyMatrix4(work.m.compose(work.p, work.q, work.s));
        parts.push(g);
      }
    }
    if (parts.length === 0) return null;
    const merged = mergeGeometries(parts) as BufferGeometry | null;
    for (const g of parts) g.dispose();
    if (!merged) return null;
    merged.computeBoundingSphere();
    const mesh = new Mesh(merged, this.kit.baliseMaterial);
    mesh.name = 'bord_de_route';
    return mesh;
  }

  /**
   * Attributs posés au chargement : chaussée, marquage et accotements (abscisse, écart à l'axe, part au sec,
   * demi-largeur), murs (pied, sommet et graine du bâtiment : façades dessinées), fenêtres (seules
   * restent les réglettes des tunnels ; les baies des façades sont dessinées par la matière des murs).
   */
  private prepare(o: Mesh, role: string, chunk: MapChunk): void {
    const g = o.geometry as BufferGeometry;
    const origin = [chunk.origin[0] + o.position.x, chunk.origin[1] + o.position.y, chunk.origin[2] + o.position.z];
    // Compatibilité avec un tronçon de l'ancien cache hors ligne.
    if ((this.route.terrasses || this.route.pelouses) && (role === 'terrain' || role === 'accotement') && !g.hasAttribute('_pmbrebond')) {
      g.setAttribute('_pmbrebond', new BufferAttribute(new Uint8Array(g.getAttribute('position').count * 4), 4, true));
    }
    if (role === 'ouvrage' && !g.hasAttribute('uv')) {
      g.setAttribute('uv', new BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    }
    if (usesRoadAttribute(role)) {
      const attr = roadAttribute(g.getAttribute('position').array, origin, this.route.rail, this.route.step, chunk.from, chunk.to, this.route.sections, this.spans);
      g.setAttribute('pmbRoad', new BufferAttribute(attr, 4));
    } else if (role === 'mur') {
      const flat = g.index ? g.toNonIndexed() : g;
      if (flat !== g) {
        g.dispose();
        o.geometry = flat;
      }
      flat.setAttribute('pmbFacade', new BufferAttribute(facadeAttribute(flat.getAttribute('position').array, origin), 3));
    } else if (role === 'fenetre') {
      const flat = g.index ? g.toNonIndexed() : g;
      const pos = flat.getAttribute('position');
      const keep: number[] = [];
      const a = new Vector3();
      const b = new Vector3();
      const c = new Vector3();
      for (let t = 0; t + 2 < pos.count; t += 3) {
        a.fromBufferAttribute(pos, t);
        b.fromBufferAttribute(pos, t + 1);
        c.fromBufferAttribute(pos, t + 2);
        const n = b.sub(a).cross(c.sub(a));
        if (Math.abs(n.y) > 0.5 * n.length()) for (let k = 0; k < 3; k += 1) keep.push(pos.getX(t + k), pos.getY(t + k), pos.getZ(t + k));
      }
      const out = new Geometry();
      out.setAttribute('position', new BufferAttribute(new Float32Array(keep), 3));
      out.computeVertexNormals();
      if (flat !== g) flat.dispose();
      g.dispose();
      o.geometry = out;
    }
  }

  /**
   * Caissons des enseignes d'un tronçon (de jour) : mêmes places, mêmes teintes et mêmes cases de
   * l'atlas que leurs tubes ; un appel de dessin, et aucun la nuit (matière cachée).
   */
  private signBoxes(signs: InstancedMesh): InstancedMesh {
    const geometry = this.kit.signBox.clone();
    const cells = signs.geometry.getAttribute('aCell');
    const cell = cells ? Float32Array.from(cells.array as ArrayLike<number>) : new Float32Array(signs.count);
    geometry.setAttribute('aCell', new InstancedBufferAttribute(cell, 1));
    const mesh = new InstancedMesh(geometry, this.kit.signDayMaterial, signs.count);
    mesh.instanceMatrix.array.set(signs.instanceMatrix.array);
    mesh.instanceMatrix.needsUpdate = true;
    if (signs.instanceColor) mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(signs.instanceColor.array), 3);
    mesh.computeBoundingSphere();
    mesh.name = 'enseignes_caissons';
    return mesh;
  }

  /**
   * Enseignes d'un tronçon. Commerces connus (OpenStreetMap) : une enseigne par commerce, du côté où
   * il est, au mot de sa nature, et des enseignes d’ambiance (un point tous les 36 m). Sinon, au
   * jugé : sur les façades des sections en agglomération, un point tous les 18 m.
   */
  private placeSigns(chunk: MapChunk, group: Group, walls: Mesh[]): PlacedSigns | null {
    const signs = this.signs;
    if (!signs) return null;
    const spots: SignSpot[] = [];
    const known = Array.isArray(chunk.shops);
    const shops = chunk.shops ?? [];
    for (let k = 0; k + MAP_SHOP_STRIDE <= shops.length; k += MAP_SHOP_STRIDE) {
      const s = shops[k] ?? 0;
      const kind = MAP_SHOP_KINDS[shops[k + 4] ?? -1];
      if (!kind) continue;
      const pose = signs.rail.poseAt(s, createPose());
      const tangent = new Vector3(pose.tangent[0], 0, pose.tangent[2]).normalize();
      const dx = chunk.origin[0] + (shops[k + 1] ?? 0) - pose.position[0];
      const dz = chunk.origin[2] + (shops[k + 3] ?? 0) - pose.position[2];
      // Gauche de la marche : (tz, 0, −tx).
      const side = dx * tangent.z - dz * tangent.x >= 0 ? 1 : -1;
      spots.push({ s, point: new Vector3(...pose.position), tangent, width: pose.width, cell: shopSignCell(kind, this.route.enseignes), side, always: true });
    }
    const every = known ? 36 : 18;
    const ambiance = this.route.enseignes ? formSignCells(this.route.enseignes) : DECOR_SIGN_CELLS;
    // Vieille ville pavée : les enseignes de ses commerces, pas de néon d'ambiance devant ses monuments, sauf si elle a les siennes.
    for (const section of this.route.paves && !this.route.enseignes ? [] : this.route.sections) {
      if (!section.urban || section.ground !== 'sol') continue;
      const from = Math.max(section.from, chunk.from) + 8;
      const to = Math.min(section.to, chunk.to) - 4;
      for (let s = Math.ceil(from / every) * every; s <= to; s += every) {
        const pose = signs.rail.poseAt(s, createPose());
        const tangent = new Vector3(pose.tangent[0], 0, pose.tangent[2]).normalize();
        const cell = known ? ambiance[Math.floor(Math.abs(Math.sin(s * 12.9898) * 43758.5453)) % ambiance.length] : undefined;
        spots.push({ s, point: new Vector3(...pose.position), tangent, width: section.width, ...(cell === undefined ? {} : { cell }) });
      }
    }
    if (spots.length === 0) return null;
    group.updateMatrixWorld(true);
    // L'atlas des tubes, pour les caissons de jour.
    this.kit.signAtlas.value ??= (signs.material.uniforms.uAtlas?.value as Texture | undefined) ?? null;
    const terrain = group.getObjectByName('fusion_terrain');
    return placeSigns(walls, spots, group.position, signs.material, (spot, side) => this.piedLibre(chunk, spot, side, terrain, group.getObjectByName('fusion_eau')));
  }

  /**
   * Une enseigne sur pied a-t-elle sa place de ce côté ? Dans la ville, loin des bouts du tronçon (sa voisine est
   * dans l'autre), jamais côté eau, ni au bord d'une pelouse quand la carte sait dire où est le pavé.
   */
  private piedLibre(chunk: MapChunk, spot: SignSpot, side: 1 | -1, terrain: Object3D | undefined, mer: Object3D | undefined): boolean {
    if (spot.s < chunk.from + 24 || spot.s > chunk.to - 24) return false;
    if (!this.route.sections.some((x) => x.urban && x.ground === 'sol' && spot.s >= x.from && spot.s < x.to)) return false;
    const [dx, dz] = [spot.tangent.z * side, -spot.tangent.x * side];
    const eau = this.relief.waterNear(spot.point.y);
    // La nappe de la mer passe sous la terre, au-delà du couloir : on n'y regarde pas si loin que pour un fleuve.
    const portee = this.route.fleuve === undefined ? 60 : 120;
    for (let d = spot.width / 2 + 3; d < portee; d += 4) {
      const [x, z] = [spot.point.x + dx * d, spot.point.z + dz * d];
      if (!(this.relief.ground(x, z) < eau + 0.15)) continue;
      // Terre au ras de la mer : c'est le contour de l'eau qui tranche.
      if (spot.point.y > eau + 1 || !mer) return false;
      pied.ray.origin.set(x, spot.point.y + 30, z);
      if (pied.intersectObject(mer, true).length) return false;
    }
    if (!this.route.pave) return true;
    if (!terrain) return false;
    const d = spot.width / 2 + 4;
    pied.ray.origin.set(spot.point.x + dx * d, spot.point.y + 30, spot.point.z + dz * d);
    const sol = pied.intersectObject(terrain, true)[0];
    return (sol?.uv?.x ?? 0) > 32;
  }

  private unload(chunk: LoadedChunk): void {
    this.root.remove(chunk.group);
    for (const g of chunk.geometries) g.dispose();
    for (const g of chunk.owned) g.dispose();
    for (const m of chunk.instanced) m.dispose();
    this.loaded.delete(chunk.index);
    this.relief.delete(chunk.index);
    this.collectLamps();
    this.ombre.invalidate();
  }

  private collectNeons(): void {
    let n = 0;
    for (const c of this.loaded.values()) n += c.neons.length / 6;
    this.neonPositions = new Float32Array(n * 3);
    this.neonColors = new Float32Array(n * 3);
    let k = 0;
    for (const c of this.loaded.values()) {
      for (let i = 0; i < c.neons.length; i += 6) {
        this.neonPositions.set(c.neons.subarray(i, i + 3), k * 3);
        this.neonColors.set(c.neons.subarray(i + 3, i + 6), k * 3);
        k += 1;
      }
    }
    this.neonCount = n;
  }

  private collectLamps(): void {
    this.collectNeons();
    let n = 0;
    for (const c of this.loaded.values()) n += c.lamps.length;
    const all = new Float32Array(n);
    let k = 0;
    for (const c of this.loaded.values()) {
      all.set(c.lamps, k);
      k += c.lamps.length;
    }
    this.lamps = all;
    this.lampCount = n / 3;
  }

  /** Triangles déclarés par la carte pour les tronçons chargés (hors instances). */
  chunkTriangles(): number {
    let t = 0;
    for (const c of this.loaded.values()) t += this.route.chunks[c.index]?.triangles ?? 0;
    return t;
  }

  dispose(): void {
    this.disposed = true;
    for (const chunk of [...this.loaded.values()]) this.unload(chunk);
    this.root.traverse((o) => {
      if (o instanceof Mesh && (o.material === this.kit.farMaterial || o.material === this.roles.get('large'))) o.geometry.dispose();
    });
    for (const { mesh } of this.permanents) mesh.geometry.dispose();
    this.piste?.dispose();
    this.oublierAtlas();
    this.ombre.dispose();
    this.root.clear();
  }
}
