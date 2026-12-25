// Peinture de carrosserie multicouche (§ 8) : un seul MeshPhysicalMaterial, complété par
// onBeforeCompile et piloté par les finitions de src/data/finishes.ts.
//  - Base : teinte, métal, paillettes (normales perturbées par cellules, en repère de la pièce).
//    Une paillette plus petite qu'un pixel ne scintille plus : elle se fond en rugosité,
//    comme à l'œil ; vue de loin (foule de paillettes par pixel) ou sur une pièce fine, son
//    éclat se fond en scintillement doux. Leur taille se règle en millimètres.
//  - Vernis (clearcoat) : léger grain de peau d'orange sur sa normale, Fresnel renforcé.
//  - Effets d'angle : candy (vernis teinté, plus profond sur les bords), caméléon (seconde
//    teinte sur les bords), nacré (irisation de three.js).
// Les réglages propres passent par des uniformes ; seuls le vernis et l'irisation de three.js,
// à 0 ou non, changent le programme (au plus 4 variantes, 3 avec les finitions actuelles,
// compilées d'avance dans l'état des passes réelles : programVariants, src/scene/bench/BenchCar.tsx).

import {
  Color,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  ShaderChunk,
  Vector3,
  type Camera,
  type Material,
  type Object3D,
  type Scene,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { FINISHES, type Finish } from '../data/finishes.ts';
import type { CutDitherProgram } from './cutDither.ts';
import { shoulder } from './metal.ts';

/** Couleur d'un métal nu, vers laquelle tire une finition peu teintée (chrome, fond de candy). */
const BARE_METAL = new Color('#e4e6ea');

interface PaintUniforms {
  pmbFlake: { value: number };
  pmbFlakeSize: { value: number };
  pmbPeel: { value: number };
  pmbFresnel: { value: number };
  pmbCandy: { value: number };
  pmbCandyColor: { value: Color };
  pmbFlip: { value: number };
  pmbFlipColor: { value: Color };
  pmbRoomMin: { value: Vector3 };
  pmbRoomMax: { value: Vector3 };
  pmbRoomProbe: { value: Vector3 };
  pmbRoomTall: { value: number };
}

function createUniforms(): PaintUniforms {
  return {
    pmbFlake: { value: 0 },
    pmbFlakeSize: { value: 0.0005 },
    pmbPeel: { value: 0 },
    pmbFresnel: { value: 0 },
    pmbCandy: { value: 0 },
    pmbCandyColor: { value: new Color(1, 1, 1) },
    pmbFlip: { value: 0 },
    pmbFlipColor: { value: new Color(1, 1, 1) },
    pmbRoomMin: { value: new Vector3() },
    pmbRoomMax: { value: new Vector3() },
    pmbRoomProbe: { value: new Vector3() },
    pmbRoomTall: { value: 1 },
  };
}

/**
 * Nombre de paillettes par côté de pixel au-delà duquel leur grain se fond en scintillement doux.
 * 16 : les cadrages photo du concept (au plus 11 à 16 paillettes de 0,35 mm par côté de pixel, en
 * densité 2) et sa vue de départ au téléphone restent tels qu'ils ont été validés.
 */
export const FLAKE_CROWD = 16;

const VERTEX_PARS = /* glsl */ `
varying vec3 vPmbWorldScaleLocal;
`;

const VERTEX_MAIN = /* glsl */ `
// Coordonnées métriques solidaires de la tôle. Le grain ne nage plus à chaque
// déplacement et garde la précision du millimètre à 10 km du départ.
vPmbWorldScaleLocal = transformed * vec3( length( modelMatrix[0].xyz ), length( modelMatrix[1].xyz ), length( modelMatrix[2].xyz ) );
`;

const FRAGMENT_PARS = /* glsl */ `
varying vec3 vPmbWorldScaleLocal;
// Paillettes par côté de pixel au-delà desquelles leur grain se fond (voir FRAGMENT_SURFACE).
#define PMB_FLAKE_CROWD ${FLAKE_CROWD.toFixed(1)}
uniform float pmbReflectionGain;
uniform float pmbFlake;
uniform float pmbFlakeSize;
uniform float pmbPeel;
uniform float pmbFresnel;
uniform float pmbCandy;
uniform vec3 pmbCandyColor;
uniform float pmbFlip;
uniform vec3 pmbFlipColor;
// Part couverte par un autocollant (src/scene/vehicle/livree.ts) : posé sur la laque, il n'en prend pas la teinte.
float pmbLivA = 0.0;

vec3 pmbHash3( vec3 p ) {
  p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
  p += dot( p, p.yxz + 33.33 );
  return fract( ( p.xxy + p.yxx ) * p.zyx );
}

// Champ aléatoire lisse (bruit de valeur), composantes de -1 à 1.
vec3 pmbNoise3( vec3 p ) {
  vec3 i = floor( p );
  vec3 f = fract( p );
  vec3 u = f * f * ( 3.0 - 2.0 * f );
  vec3 a = mix( pmbHash3( i ), pmbHash3( i + vec3( 1.0, 0.0, 0.0 ) ), u.x );
  vec3 b = mix( pmbHash3( i + vec3( 0.0, 1.0, 0.0 ) ), pmbHash3( i + vec3( 1.0, 1.0, 0.0 ) ), u.x );
  vec3 c = mix( pmbHash3( i + vec3( 0.0, 0.0, 1.0 ) ), pmbHash3( i + vec3( 1.0, 0.0, 1.0 ) ), u.x );
  vec3 d = mix( pmbHash3( i + vec3( 0.0, 1.0, 1.0 ) ), pmbHash3( i + 1.0 ), u.x );
  return mix( mix( a, b, u.y ), mix( c, d, u.y ), u.z ) * 2.0 - 1.0;
}
`;

// Après les cartes de normales : couleur d'angle, paillettes, peau d'orange.
const FRAGMENT_SURFACE = /* glsl */ `
float pmbFacing = saturate( dot( normal, normalize( vViewPosition ) ) );

// Caméléon : la seconde teinte prend les bords.
diffuseColor.rgb = mix( diffuseColor.rgb, pmbFlipColor, pmbFlip * ( 1.0 - smoothstep( 0.18, 0.85, pmbFacing ) ) );

// Paillettes : une normale inclinée au hasard par cellule. Les cellules plus petites qu'un
// pixel sont regroupées (niveaux de détail fondus) et leur effet décroît comme une moyenne.
vec3 pmbCell = vPmbWorldScaleLocal / max( pmbFlakeSize, 1e-5 );
vec3 pmbCellDx = dFdx( pmbCell );
vec3 pmbCellDy = dFdy( pmbCell );
float pmbFootprint = max( length( pmbCellDx ), length( pmbCellDy ) );
float pmbLod = max( 0.0, log2( max( pmbFootprint, 1e-4 ) ) + 0.5 );
float pmbLod0 = floor( pmbLod );
vec3 pmbFlakeA = pmbHash3( floor( pmbCell / exp2( pmbLod0 ) ) );
vec3 pmbFlakeB = pmbHash3( floor( pmbCell / exp2( pmbLod0 + 1.0 ) ) + 17.0 );
vec3 pmbFlakeDir = mix( pmbFlakeA, pmbFlakeB, fract( pmbLod ) ) * 2.0 - 1.0;
float pmbResolved = sqrt( clamp( 1.0 / max( pmbFootprint, 1e-4 ), 0.0, 1.0 ) );
// Foule : au-delà de PMB_FLAKE_CROWD paillettes par côté de pixel, un pixel en moyenne des
// centaines et sa moyenne ne varie plus d'un pixel à l'autre que comme 1 / racine de leur nombre.
// Le grain hérité (pmbResolved, en 1 / racine de la taille) décroît alors encore d'autant : en
// 1 / taille, au lieu de laisser des points clairs grands comme un pixel. Le nombre se lit sur
// l'aire de la tache du pixel sur la surface, en cellules (et non sur son plus grand côté : une
// surface vue de biais en couvre beaucoup). En deçà, rien ne change : c'est le rendu validé de
// près (cadrages photo du concept, vue de départ au téléphone).
float pmbArea = length( cross( pmbCellDx, pmbCellDy ) );
float pmbSpread = sqrt( clamp( PMB_FLAKE_CROWD / sqrt( max( pmbArea, 1e-8 ) ), 0.0, 1.0 ) );
// Pièce fine ou très courbe (tube de moto, arête) : sa normale tourne de plus de 0,1 rad par
// pixel. Un éclat par pixel y froisserait la surface et y paraîtrait gros pour l'échelle ; le
// grain s'y fond (même moyenne). Sur les panneaux de carrosserie (0,01 à 0,02 rad), rien ne change.
float pmbBend = length( fwidth( nonPerturbedNormal ) );
float pmbKeep = pmbSpread * mix(0.44, 1.0, pmbResolved) * ( 1.0 - smoothstep( 0.08, 0.3, pmbBend ) );
float pmbTilt = pmbFlake * mix( 0.06, 0.28, pmbResolved );
normal = normalize( normal + ( viewMatrix * vec4( pmbFlakeDir, 0.0 ) ).xyz * pmbTilt * pmbKeep );
// Ce que les normales ne montrent plus une à une élargit le reflet, comme une rugosité.
float pmbFlakeBlur = pmbFlake * ( 1.0 - pmbResolved ) * 0.22 + pmbTilt * ( 1.0 - pmbKeep ) * 0.5;
// Une paillette sur huit est un éclat d'alu nu, lisse comme un miroir : il renvoie la couleur
// de la lumière (argent sous le blanc, rouge ou bleu sous les LED) et ne brille que tourné vers
// une source. Trop fines pour être vues une à une, elles éclaircissent le reflet en moyenne : dans
// la foule ou sur une pièce fine, un pixel en montre la proportion (0,12), à peine plus ou moins.
float pmbSparkCell = step( 0.88, mix( pmbFlakeA.z, pmbFlakeB.z, fract( pmbLod ) ) );
pmbSparkCell = mix( 0.12, pmbSparkCell, pmbKeep );
float pmbSpark = pmbFlake * mix( 0.06, pmbSparkCell, pmbResolved );
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.92 ), pmbSpark * 0.5 );
metalnessFactor = mix( metalnessFactor, 1.0, pmbSpark );
roughnessFactor = mix( roughnessFactor, 0.1, pmbFlake * pmbSparkCell * pmbResolved );

// Peau d'orange : ondulation douce de la normale du vernis, période d'environ 2 cm,
// effacée quand elle devient plus fine qu'un pixel (elle ne ferait que du bruit).
vec3 pmbPeelCell = vPmbWorldScaleLocal * 55.0;
float pmbPeelFootprint = max( length( dFdx( pmbPeelCell ) ), length( dFdy( pmbPeelCell ) ) );
float pmbPeelSeen = 1.0 - smoothstep( 0.35, 1.0, pmbPeelFootprint );
#ifdef USE_CLEARCOAT
#ifdef PMB_ROOM
  // Au garage, un néon fin se lit dans les flancs : la même ondulation le dessinait en zigzag.
  pmbPeelSeen *= 0.25;
#endif
  clearcoatNormal = normalize( clearcoatNormal + ( viewMatrix * vec4( pmbNoise3( pmbPeelCell ), 0.0 ) ).xyz * pmbPeel * 0.016 * pmbPeelSeen );
#endif
`;

// Après la mise en place du matériau : ce qui ne se voit plus devient de la rugosité.
const FRAGMENT_MATERIAL = /* glsl */ `
material.roughness = min( 1.0, material.roughness + pmbFlakeBlur );
#ifdef USE_CLEARCOAT
  material.clearcoatRoughness = min( 1.0, material.clearcoatRoughness + pmbPeel * 0.04 * ( 1.0 - pmbPeelSeen ) );
#endif
`;

// Candy : la base est filtrée par la teinte, deux fois (aller et retour), d'autant plus
// que le regard est rasant (chemin plus long dans le vernis).
const FRAGMENT_CANDY = /* glsl */ `
// Avec scene.environment, three remplace envMapIntensity par le réglage
// global. Ici seule la réflexion de la sonde suit la finition de la pièce.
// Le gain est comprimé pour conserver la teinte sous les enseignes et les LED.
float pmbGain = sqrt( max( 0.0, pmbReflectionGain ) );
#if defined( PMB_ROOM ) && ! defined( USE_CLEARCOAT )
  // Un chrome renvoie la pièce telle qu'elle est : le noir y reste noir. Coloré, il lui faut plus de
  // lumière pour que sa teinte se lise.
  pmbGain = mix( min( pmbGain, 1.2 ), 1.3 * pmbGain, pmbVifNu );
#endif
outgoingLight += reflectedLight.indirectSpecular * ( pmbGain - 1.0 );
// Un flanc incliné vers le sol reçoit moins de lumière diffuse que l'épaule
// tournée vers le ciel. Conserver les reflets directs, y compris sur le blanc.
float pmbVersCiel = (geometryNormal * mat3(viewMatrix)).y;
float pmbBas = 1.0 - smoothstep(-0.21, 0.26, pmbVersCiel);
#ifdef PMB_ROOM
  // Au garage, la lumière tombe des rampes : le flanc s'assombrit en tournant vers le sol et en
  // descendant vers lui. Une caisse blanche ou satinée, même à panneaux plats, garde son volume.
  // Une teinte claire, vite au bout de l'échelle, en demande davantage.
  float pmbHaut = smoothstep( 0.0, pmbRoomTall, pmbRoomAt().y );
  float pmbClair = smoothstep( 0.3, 0.9, dot( diffuseColor.rgb, vec3( 1.0 / 3.0 ) ) );
  outgoingLight -= totalDiffuse * ( 1.0 - ( 1.0 - 0.48 * ( 1.0 - smoothstep( -0.45, 0.95, pmbVersCiel ) ) ) * mix( mix( 0.75, 0.22, pmbClair ), 1.0, pmbHaut ) );
#else
  outgoingLight -= totalDiffuse * (0.4 * pmbBas);
#endif
#ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= pmbGain;
#endif
float pmbNV = saturate( dot( geometryNormal, geometryViewDir ) );
vec3 pmbAbsorb = pow( max( pmbCandyColor, vec3( 1e-3 ) ), vec3( 0.8 + 0.6 / max( pmbNV, 0.2 ) ) );
outgoingLight *= mix( vec3( 1.0 ), pmbAbsorb, pmbCandy * ( 1.0 - pmbLivA ) );
#ifndef USE_CLEARCOAT
// Sans vernis (chrome, mat), le genou se pose ici : une rampe reflétée noyait toute la caisse.
${shoulder(0.6, 1.1)}
#endif
`;

// Fresnel marqué : le vernis renvoie davantage l'environnement au ras de la caisse.
const FRAGMENT_FRESNEL = /* glsl */ `
outgoingLight += clearcoatSpecularIndirect * material.clearcoat * pmbFresnel * pow( 1.0 - dotNVcc, 3.0 );
// Genou doux avant le bloom. Le pic d'une lampe conserve ses proportions RVB.
${shoulder(0.8, 1.3)}`;

// Reflets à leur place dans la pièce (au garage seulement, `setRoom`). La sonde est prise au milieu du
// véhicule ; lue telle quelle, elle suppose tout à l'infini, et un flanc plat ne montrait qu'une seule
// couleur. Le rayon réfléchi va jusqu'au mur, au sol ou au plafond de la pièce, et l'on lit la sonde
// vers ce point : le bleu passe par le nez, le rouge par la poupe, et les rampes filent quand on tourne.
const ROOM_PARS = /* glsl */ `
#ifdef PMB_ROOM
uniform vec3 pmbRoomMin;
uniform vec3 pmbRoomMax;
uniform vec3 pmbRoomProbe;
uniform float pmbRoomTall;
vec3 pmbRoomAt() {
  return cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz;
}
vec3 pmbRoomDirection( vec3 direction ) {
  vec3 at = pmbRoomAt();
  vec3 ways = max( ( pmbRoomMax - at ) / direction, ( pmbRoomMin - at ) / direction );
  return at + direction * max( 0.0, min( ways.x, min( ways.y, ways.z ) ) ) - pmbRoomProbe;
}
#endif
`;
const ROOM_READ = 'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );';
const ROOM_SAMPLE = /* glsl */ `
#ifdef PMB_ROOM
reflectVec = pmbRoomDirection( reflectVec );
#endif
${ROOM_READ}
`;
// La couche colorée (métal, candy, chrome) reçoit la lumière de la pièce pâlie : sous un néon bleu, un
// rouge filtré par sa propre teinte virait au bleu ou au noir. Le vernis garde
// les couleurs du lieu, à moitié éteintes (ramenées à leur luminance : un voile bleu pèse alors peu) ;
// celui du candy, teinté lui aussi, en garde moins encore.
const FRAGMENT_LIGHT = /* glsl */ `
#ifdef PMB_ROOM
vec3 pmbTon = diffuseColor.rgb * mix( vec3( 1.0 ), pmbCandyColor, pmbCandy );
float pmbVif = 1.0 - min( pmbTon.r, min( pmbTon.g, pmbTon.b ) ) / max( max( pmbTon.r, max( pmbTon.g, pmbTon.b ) ), 1e-3 );
radiance = mix( vec3( dot( radiance, vec3( 1.0 / 3.0 ) ) ), radiance, mix( 0.5, 0.1, pmbVif ) );
#ifdef USE_CLEARCOAT
float pmbFond = 0.55 * pmbCandy;
#else
// Le mat, sans vernis lui aussi, n'est pas concerné.
float pmbVifNu = pmbVif * metalnessFactor;
float pmbFond = 0.05 * pmbVifNu;
// L'étalonnage de l'image tire les tons sombres vers le bleu : un chrome violet passait pour indigo.
radiance *= mix( vec3( 1.0 ), vec3( 1.4, 1.0, 0.85 ), pmbVifNu );
#endif
// Candy et chrome coloré : le fond ramasse la lumière de tous côtés. Face à un mur sombre, la teinte reste là.
radiance = max( radiance, vec3( dot( iblIrradiance, vec3( RECIPROCAL_PI / 3.0 ) ) * pmbFond ) );
#ifdef USE_CLEARCOAT
clearcoatRadiance = mix( vec3( luminance( clearcoatRadiance ) ), clearcoatRadiance, mix( 0.8, 0.4, pmbCandy ) );
#endif
#endif
`;

const ANCHORS = {
  environment: '#include <envmap_physical_pars_fragment>',
  vertexPars: '#include <common>',
  vertexMain: '#include <project_vertex>',
  fragmentPars: '#include <common>',
  surface: '#include <clearcoat_normal_fragment_maps>',
  material: '#include <lights_physical_fragment>',
  light: '#include <lights_fragment_maps>',
  candy: 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',
  fresnel:
    'outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;',
} as const;

function insertAfter(source: string, anchor: string, code: string): string {
  if (!source.includes(anchor)) throw new Error(`Peinture : repère de shader introuvable (${anchor})`);
  return source.replace(anchor, `${anchor}\n${code}`);
}

/** Complète les shaders de MeshPhysicalMaterial. Exporté pour vérifier les repères (tests). */
export function patchPaintShader(shader: Pick<WebGLProgramParametersWithUniforms, 'vertexShader' | 'fragmentShader'>): void {
  let vertex = insertAfter(shader.vertexShader, ANCHORS.vertexPars, VERTEX_PARS);
  vertex = insertAfter(vertex, ANCHORS.vertexMain, VERTEX_MAIN);
  let fragment = insertAfter(shader.fragmentShader, ANCHORS.fragmentPars, FRAGMENT_PARS);
  fragment = insertAfter(fragment, ANCHORS.surface, FRAGMENT_SURFACE);
  fragment = insertAfter(fragment, ANCHORS.material, FRAGMENT_MATERIAL);
  fragment = insertAfter(fragment, ANCHORS.light, FRAGMENT_LIGHT);
  fragment = insertAfter(fragment, ANCHORS.candy, FRAGMENT_CANDY);
  fragment = insertAfter(fragment, ANCHORS.fresnel, FRAGMENT_FRESNEL);
  if (!fragment.includes(ANCHORS.environment) || !ShaderChunk.envmap_physical_pars_fragment.includes(ROOM_READ)) throw new Error('Peinture : lecture de la sonde introuvable');
  fragment = fragment.replace(
    ANCHORS.environment,
    ROOM_PARS + ShaderChunk.envmap_physical_pars_fragment.replace(ROOM_READ, ROOM_SAMPLE),
  );
  shader.vertexShader = vertex;
  shader.fragmentShader = fragment;
}

/** Pièce où se lisent les reflets : ses bornes et la position de la sonde, en mètres. */
export interface Room {
  min: readonly [number, number, number];
  max: readonly [number, number, number];
  probe: readonly [number, number, number];
}

/**
 * Reflets à leur place dans `room`, flanc ombré du toit au sol pour un véhicule haut de `height` mètres :
 * une variante de programme de plus, à poser avant la première image.
 */
export function setRoom(material: MeshPhysicalMaterial, room: Room, height: number): void {
  const uniforms = uniformsOf(material);
  uniforms.pmbRoomMin.value.set(...room.min);
  uniforms.pmbRoomMax.value.set(...room.max);
  uniforms.pmbRoomProbe.value.set(...room.probe);
  uniforms.pmbRoomTall.value = height;
  material.defines = { ...material.defines, PMB_ROOM: '' };
  material.needsUpdate = true;
}

function uniformsOf(material: MeshPhysicalMaterial): PaintUniforms {
  return material.userData.pmbPaint as PaintUniforms;
}

/**
 * Crée le matériau d'une zone peinte à partir de celui du modèle : on garde son nom et sa
 * carte de normales (joints, détails), on oublie sa couleur et ses textures de teinte.
 */
export function createPaintMaterial(source?: Material): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial();
  if (source) {
    material.name = source.name;
    // Teintes portées par les sommets (modèles allégés : un seul matériau pour tous les chromes).
    material.vertexColors = source.vertexColors;
    const normalMap = (source as Partial<MeshPhysicalMaterial>).normalMap ?? null;
    if (normalMap) {
      material.normalMap = normalMap;
      material.normalScale.copy((source as MeshPhysicalMaterial).normalScale);
    }
  }
  const uniforms = createUniforms();
  material.userData.pmbPaint = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.uniforms.pmbReflectionGain = {
      get value() {
        return material.envMapIntensity;
      },
    };
    patchPaintShader(shader);
  };
  material.customProgramCacheKey = () => 'pmb-peinture-1';
  return material;
}

/**
 * Une finition par programme de shader distinct : le vernis (clearcoat) et l'irisation, s'ils
 * passent de 0 à plus de 0, changent le programme. Sert à les compiler tous d'avance.
 */
export function programVariants<T extends Pick<Finish, 'clearcoat' | 'iridescence'>>(finishes: readonly T[]): T[] {
  const variants = new Map<string, T>();
  for (const item of finishes) {
    const key = `${item.clearcoat > 0}-${item.iridescence > 0}`;
    if (!variants.has(key)) variants.set(key, item);
  }
  return [...variants.values()];
}

/** Matériaux témoins : chaque variante du programme de peinture, pour chaque zone peinte. */
export interface PaintWitnesses {
  group: Group;
  materials: MeshPhysicalMaterial[];
  dispose: () => void;
}

/**
 * Témoins de chaque variante du programme de peinture (vernis oui/non × irisation oui/non), pour
 * chaque zone peinte de `root`, sur la géométrie d'une de ses pièces : la clé de programme dépend
 * aussi de la carte de normales de la zone et des attributs de la pièce. Ils gardent les programmes
 * en vie jusqu'à `dispose` ; la géométrie, empruntée, n'est pas libérée.
 */
export function paintWitnesses(root: Object3D, paints: readonly MeshPhysicalMaterial[]): PaintWitnesses {
  const group = new Group();
  const materials: MeshPhysicalMaterial[] = [];
  const variants = programVariants(FINISHES);
  for (const paint of paints) {
    let sample: Mesh | null = null;
    root.traverse((object) => {
      if (sample || !(object instanceof Mesh)) return;
      const used: readonly Material[] = Array.isArray(object.material) ? object.material : [object.material];
      if (used.includes(paint)) sample = object;
    });
    if (!sample) continue;
    const { geometry } = sample as Mesh;
    for (const item of variants) {
      const material = createPaintMaterial(paint);
      applyPaint(material, '#808080', item);
      // Même variante que la zone : sinon le témoin préparerait un programme que rien n'utilise.
      if (paint.defines?.PMB_ROOM !== undefined) material.defines = { ...material.defines, PMB_ROOM: '' };
      group.add(new Mesh(geometry, material));
      materials.push(material);
    }
  }
  return {
    group,
    materials,
    dispose: () => {
      for (const material of materials) material.dispose();
    },
  };
}

/**
 * Compile sans rien dessiner les variantes de la peinture dans l'état des passes réelles : cible
 * de rendu non nulle liée (reflet du sol et scène du composeur rendent tous deux dans une cible :
 * espace de travail linéaire, sans tone mapping ; avec la cible nulle, la clé serait « sRGB + tone
 * mapping », jamais utilisée, et la variante se compilerait quand même au premier toucher d'une
 * finition, sur le fil principal), lumières, brume et environnement de `scene` tels qu'ils sont à
 * l'appel. Les programmes se compilent ensuite en tâche de fond (KHR_parallel_shader_compile) ;
 * une variante déjà compilée ne coûte rien.
 */
export function warmPaintPrograms(gl: WebGLRenderer, witnesses: PaintWitnesses, scene: Scene, camera: Camera, target: WebGLRenderTarget): void {
  const previous = gl.getRenderTarget();
  gl.setRenderTarget(target);
  try {
    gl.compile(witnesses.group, camera, scene);
  } finally {
    gl.setRenderTarget(previous);
  }
}

/**
 * Programmes des témoins, tels que `warmPaintPrograms` vient de les créer (ou de les retrouver) :
 * ceux qu'une zone peinte prendra au premier choix d'une finition, le programme de three étant
 * partagé par clé. À attendre (`programsReady`), puis à amorcer hors des images (`primeCutDither`).
 */
export function paintWitnessPrograms(gl: WebGLRenderer, witnesses: PaintWitnesses): CutDitherProgram[] {
  const programs = new Set<CutDitherProgram>();
  for (const material of witnesses.materials) {
    const program = (gl.properties.get(material) as { currentProgram?: CutDitherProgram } | undefined)?.currentProgram;
    if (program) programs.add(program);
  }
  return [...programs];
}

/** Couleur de base effective : la teinte choisie, mêlée au métal nu selon la finition. */
export function paintBaseColor(hex: string, finish: Pick<Finish, 'tint'>): Color {
  return BARE_METAL.clone().lerp(new Color(hex), Math.min(1, Math.max(0, finish.tint)));
}

/** Seconde teinte du caméléon : la teinte choisie, tournée sur la roue chromatique. */
export function flipColor(hex: string, finish: Pick<Finish, 'flipHue'>): Color {
  return new Color(hex).offsetHSL(finish.flipHue / 360, 0, 0);
}

/**
 * Réglages propres à une zone, par-dessus ceux de la finition : taille de paillette, en
 * millimètres, et seconde teinte du caméléon. Absents : ceux de la finition.
 */
export interface PaintOptions {
  flake?: number;
  color2?: string;
}

/** Applique une teinte et une finition à un matériau de carrosserie. */
export function applyPaint(
  material: MeshPhysicalMaterial,
  hex: string,
  finish: Finish,
  options?: PaintOptions,
): void {
  material.color.copy(paintBaseColor(hex, finish));
  material.metalness = finish.metalness;
  material.roughness = finish.roughness;
  material.clearcoat = finish.clearcoat;
  material.clearcoatRoughness = finish.clearcoatRoughness;
  material.iridescence = finish.iridescence;
  material.iridescenceIOR = finish.iridescenceIOR;
  // three 0.187 : la plage d'épaisseur passe par ces deux réglages (l'ancien tableau est déprécié).
  material.iridescenceThicknessMinimum = 100;
  material.iridescenceThicknessMaximum = finish.iridescenceThickness;
  material.envMapIntensity = finish.envMapIntensity;

  const uniforms = uniformsOf(material);
  uniforms.pmbFlake.value = finish.flake;
  uniforms.pmbFlakeSize.value = (options?.flake ?? finish.flakeSize) / 1000;
  uniforms.pmbPeel.value = finish.orangePeel;
  uniforms.pmbFresnel.value = finish.fresnel;
  uniforms.pmbCandy.value = finish.candy;
  uniforms.pmbCandyColor.value.set(hex);
  uniforms.pmbFlip.value = finish.flip;
  if (options?.color2 === undefined) uniforms.pmbFlipColor.value.copy(flipColor(hex, finish));
  else uniforms.pmbFlipColor.value.set(options.color2);
  // Passer d'une finition sans vernis ni irisation à l'inverse change le programme du shader.
  material.needsUpdate = true;
}

/** Réglages de peinture lus par le shader, pour les tests. */
export function paintUniforms(material: MeshPhysicalMaterial): Readonly<Record<string, number>> {
  const uniforms = uniformsOf(material);
  return {
    flake: uniforms.pmbFlake.value,
    flakeSize: uniforms.pmbFlakeSize.value,
    orangePeel: uniforms.pmbPeel.value,
    fresnel: uniforms.pmbFresnel.value,
    candy: uniforms.pmbCandy.value,
    flip: uniforms.pmbFlip.value,
  };
}
