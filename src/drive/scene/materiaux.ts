// Matières de nuit de la sortie (§ 5.5, § 8) : une par rôle de tronçon (fusion_<rôle>, voir
// MapMaterialRole), posées par l'app sur la géométrie de la carte. Toutes partagent un jeu
// d'uniformes (`NightUniforms`) que la scène met à jour à chaque image : temps, pluie, phares,
// lampadaires proches, reflet planaire de la chaussée.
//
// Ce que les nuanceurs ajoutent à la matière standard de three :
// - lampadaires (PMB_LAMPS) : flaque de lumière au sol et reflet étiré sur le mouillé, calculés pour
//   les quelques lampadaires les plus proches (pas de vraies lumières : une boucle bornée) ;
// - chaussée mouillée (PMB_WET) : rugosité qui baisse avec la pluie, flaques en bruit de valeur ;
// - reflet planaire (PMB_REFLECT) : la scène vue dans la chaussée (src/render/planarReflection.ts) ;
// - catadioptres (PMB_RETRO) : marquage, glissières et balises renvoient la lumière des phares vers
//   qui la regarde depuis le véhicule ;
// - façades (PMB_FACADE) : étages, travées, rez-de-chaussée, encadrements, volets, balcons et
//   corniches dessinés par la matière des murs (famille tirée par bâtiment : maison, immeuble, tour),
//   fenêtres allumées par endroits en teintes variées, stores ; aucune texture ;
// - réglettes (PMB_WINDOWS) : les bandes lumineuses des tunnels ;
// - neige (PMB_SNOW) : manteau blanc sur les faces tournées vers le ciel ;
// - abri (PMB_ROAD) : abscisse, écart à l'axe et part « au sec » de chaque sommet de la chaussée
//   (sous un tunnel, ni pluie ni neige ; traces de roues dans la neige).
//
// Le décor ne prend pas la sonde de réflexion (faite pour la caisse) : vue depuis le véhicule et
// remise à jour face par face, elle faisait varier l'éclairage de tout le décor par à-coups. Le ciel
// réfléchi y est calculé (pmbSky).

import { BOUQUET, BOUQUET_JOUR, BOUQUET_NORMAL, BOUQUET_SOLEIL, FEUILLAGE_UNIFORMS, PLANCHES, type PlancheId } from './feuillage.ts';
import { conditionPaves, RAMURE_NUE } from './hiver.ts';
import {
  BufferAttribute,
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  type Material,
  Matrix4,
  MeshStandardMaterial,
  type Object3D,
  RedFormat,
  RepeatWrapping,
  ShaderChunk,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { CLIMATS } from '../../data/climats.ts';
import type { MapMaterialRole, MapRoute } from '../../data/mapTypes.ts';
import { PALMES_NUIT, PIERRE_LUMIERE } from './deco.ts';
import { HOULE_HEAD, HOULE_NORMAL, HOULE_REFLET, HOULE_SURFACE, HOULE_VERTEX, HOULE_VERTEX_HEAD } from './houle.ts';
import { NEON_FACADE, NEON_FRAGMENT, NEON_FRAGMENT_HEAD, NEON_UNIFORMS, NEON_VERTEX, NEON_VERTEX_HEAD } from './villeNeon.ts';
import { MONTAGNE_FACADE, MONTAGNE_FRAGMENT_HEAD, MONTAGNE_TOIT, MONTAGNE_VERTEX, MONTAGNE_VERTEX_HEAD } from './montagne.ts';
import { PISTE_FRAGMENT_HEAD, PISTE_VERTEX, PISTE_VERTEX_HEAD } from './circuit.ts';
import { definesPort, PORT_FRAGMENT_HEAD, PORT_NORMAL, PORT_VERTEX, PORT_VERTEX_HEAD } from './docks.ts';
import { PIERRE_FRAGMENT, PIERRE_FRAGMENT_HEAD, PIERRE_VERTEX, PIERRE_VERTEX_HEAD } from './pierre.ts';
import { SOL_FACADE, SOL_HEAD, SOL_NORMAL, SOL_ROLES, SOL_SURFACE, SOL_TOIT, SOL_UNIFORMS, loadSolTextures, releaseSolTextures, solDefines, type SolUse } from './sol.ts';

/** Lampadaires qui éclairent la chaussée, au plus (taille du tableau d'uniformes). */
export const MAX_LAMPS = 16;
/**
 * Les premiers de la liste (les plus proches) sont aussi de vraies lumières de la scène, qui
 * éclairent la caisse et font leur flaque elles-mêmes : le nuanceur n'en garde que le reflet.
 */
export const REAL_LAMPS = 2;
export const MAX_VOILIERS = 12;

/**
 * Part de la distance de bord sur laquelle un lampadaire (ou une enseigne) entre et sort de la liste
 * des plus proches : sa lumière y monte ou s'éteint en fondu, jamais d'un coup.
 */
export const LAMP_FADE = 0.35;

/** Reflet le plus fort (lumière linéaire) sous lequel une lampe est sautée : moins d'un niveau d'image sur 255. */
const LAMPE_INVISIBLE = '0.0004';

/** Enseignes au néon les plus proches dont la lumière colorée est calculée au sol et sur les murs. */
export const MAX_NEONS = 6;

export interface NightUniforms {
  pmbTime: { value: number };
  pmbVent: { value: number };
  /** 0 : sec (chaussée humide) ; 1 : pluie. */
  pmbWet: { value: number };
  pmbRain: { value: number };
  /** Milieu des phares et direction du faisceau, dans le repère de la carte. */
  pmbHeadPos: { value: Vector3 };
  pmbDemiCaisse: { value: Vector2 };
  /** Position de l’œil en orbite et rayon de dégagement du premier plan. */
  pmbOrbite: { value: Vector4 };
  pmbHeadDir: { value: Vector3 };
  pmbHeadOn: { value: number };
  /** Haut et droite du véhicule (repère de la carte), demi-écart des deux phares (0 : un seul phare, moto). */
  pmbHeadUp: { value: Vector3 };
  pmbHeadRight: { value: Vector3 };
  pmbHeadSpread: { value: number };
  /** Intensité d'un phare au cœur du faisceau (candelas, à l'échelle de la scène). */
  pmbHeadPower: { value: number };
  pmbHeadColor: { value: Color };
  /** Lune (direction vers elle) et ciel, pour le reflet calculé de l'eau. */
  pmbMoonDir: { value: Vector3 };
  pmbMoonColor: { value: Color };
  pmbSkyHorizon: { value: Color };
  pmbSkyZenith: { value: Color };
  /** Brume au sol : hauteur de sa base (plan d'eau ou creux), densité à la base (1/m), teinte. */
  pmbMistBase: { value: number };
  /** Niveau du lac voisin (climat de montagne : grève, reflets) ; très bas sans lac. */
  pmbRive: { value: number };
  pmbMistDensity: { value: number };
  pmbMistColor: { value: Color };
  /** Bancs de la brume, communs au décor et au relief lointain. */
  pmbBancs: { value: Texture };
  /** Têtes des lampadaires proches (3 nombres chacun) et leur nombre. */
  pmbLamps: { value: Float32Array };
  /** Par lampadaire : fondu d'entrée (0 à 1) et part du diffus calculé (le reste vient des vraies lumières). */
  pmbLampW: { value: Float32Array };
  pmbLampCount: { value: number };
  pmbLampColor: { value: Color };
  /** Enseignes proches : position (3 nombres) et teinte linéaire (3 nombres) de chacune, et leur nombre. */
  pmbNeons: { value: Float32Array };
  pmbNeonColors: { value: Float32Array };
  pmbNeonCount: { value: number };
  /** Fondu de chaque enseigne proche (0 à 1). */
  pmbNeonW: { value: Float32Array };
  /** Neige : 0 (aucune) à 1 (manteau blanc, flocons). */
  pmbSnow: { value: number };
  // Reflet planaire : mêmes noms que la réflexion du garage (src/render/planarReflection.ts).
  pmbReflection: { value: Texture | null };
  pmbReflectionBlur: { value: Texture | null };
  pmbReflectionMatrix: { value: Matrix4 };
  pmbReflectionStrength: { value: number };
  /** Part du miroir planaire dans le reflet d'un fleuve (0 : ciel calculé seul). */
  pmbMiroirEau: { value: number };
  pmbReflectionTexel: { value: Vector2 };
  /** Moment (src/data/moments.ts) : fenêtres allumées (1 la nuit, 0 le jour) et têtes de lampadaire allumées. */
  pmbGlow: { value: number };
  pmbLampOn: { value: number };
  /**
   * Part du jour (0 la nuit, 1 en plein jour ; src/data/moments.ts, `ciel.jour`) : teintes et dessins
   * de plein jour (vitres, enduits, herbe, enrobé). Chaque ajout de jour y est pesé : à 0, la nuit
   * reste exactement celle d'avant.
   */
  pmbJour: { value: number };
  pmbLittoral: { value: Vector4 };
  pmbParc: { value: Vector3 };
  pmbPort: { value: Vector3 };
  pmbAmarres: { value: Vector2[] };
  pmbVoiliers: { value: number };
  pmbPrairie: { value: Color };
  /**
   * Ombre du décor au soleil (decor.ts, OmbreDecor) : carte de profondeur vue du soleil, matrice du
   * repère de la carte vers la lecture ([0, 1]³), 1 quand elle est prête (0 la nuit), taille d'un
   * texel (lecture) et biais (profondeur).
   */
  pmbSunMap: { value: Texture | null };
  pmbSunMatrix: { value: Matrix4 };
  pmbSunOn: { value: number };
  pmbSunTexel: { value: number };
  pmbSunBias: { value: number };
}

/**
 * Feux de croisement (calculés dans les nuanceurs, pas de vraie lumière) : intensité au cœur du
 * faisceau, teinte halogène. La forme (coupure, lobes) est dans HEAD_BEAM plus bas.
 */
export const HEADLIGHT = { power: 17000, color: '#ffe9cc' } as const;

/**
 * Le faisceau suit la route et la plongée, pas l'inclinaison de la caisse : couchée avec une moto, la
 * bande éclairée devenait un trait en travers de la chaussée.
 */
export function orienterPhares(
  u: Pick<NightUniforms, 'pmbHeadDir' | 'pmbHeadUp' | 'pmbHeadRight'>,
  rig: { readonly group: Object3D; readonly body: Object3D },
): void {
  const plongee = rig.body.rotation.z;
  const route = rig.group.matrixWorld;
  u.pmbHeadDir.value.set(Math.cos(plongee), Math.sin(plongee), 0).transformDirection(route);
  u.pmbHeadUp.value.set(-Math.sin(plongee), Math.cos(plongee), 0).transformDirection(route);
  u.pmbHeadRight.value.set(0, 0, 1).transformDirection(route);
}

/** Lune basse au sud-est (devant le véhicule sur la plus grande partie du parcours) et ciel qu'elle éclaire. */
export const MOON = {
  direction: [0.42, 0.25, 0.87] as const,
  color: '#c9d6ff',
  horizon: '#33497f',
  zenith: '#060b1e',
} as const;

/** Brume au sol : densité à sa base (1/m), épaisseur (m, décroissance exponentielle), teinte éclairée par la lune. */
export const MIST = { density: 0.014, thickness: 3.2, color: '#3a4870' } as const;

const BLACK = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
BLACK.needsUpdate = true;

/** Bancs de brume : trois octaves de bruit lissé, raccordables bord à bord. Une lecture coûte bien moins qu'un bruit calculé à chaque pixel. */
function bancs(cote = 256): DataTexture {
  const image = new Uint8Array(cote * cote);
  let r = 20270101;
  const couches = [8, 16, 32].map((n, k) => ({ n, part: [0.55, 0.3, 0.15][k]!, grille: Float32Array.from({ length: n * n }, () => (r = (r * 16807) % 2147483647) / 2147483647) }));
  const lisse = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < cote; y += 1) {
    for (let x = 0; x < cote; x += 1) {
      let somme = 0;
      for (const { n, part, grille } of couches) {
        const [u, v] = [(x / cote) * n, (y / cote) * n];
        const [i, j, a, b] = [Math.floor(u), Math.floor(v), lisse(u % 1), lisse(v % 1)];
        const en = (di: number, dj: number) => grille[((j + dj) % n) * n + ((i + di) % n)]!;
        somme += part * ((en(0, 0) * (1 - a) + en(1, 0) * a) * (1 - b) + (en(0, 1) * (1 - a) + en(1, 1) * a) * b);
      }
      image[y * cote + x] = Math.round(somme * 255);
    }
  }
  const t = new DataTexture(image, cote, cote, RedFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
const BANCS = bancs();

export function createNightUniforms(): NightUniforms {
  return {
    pmbTime: { value: 0 },
    pmbVent: { value: 0 },
    pmbWet: { value: 0 },
    pmbRain: { value: 0 },
    pmbHeadPos: { value: new Vector3() },
    pmbDemiCaisse: { value: new Vector2() },
    pmbOrbite: { value: new Vector4(0,0,0,0) },
    pmbHeadDir: { value: new Vector3(1, 0, 0) },
    pmbHeadOn: { value: 1 },
    pmbHeadUp: { value: new Vector3(0, 1, 0) },
    pmbHeadRight: { value: new Vector3(0, 0, 1) },
    pmbHeadSpread: { value: 0.65 },
    pmbHeadPower: { value: HEADLIGHT.power },
    pmbHeadColor: { value: new Color(HEADLIGHT.color) },
    pmbMoonDir: { value: new Vector3(...MOON.direction).normalize() },
    pmbMoonColor: { value: new Color(MOON.color) },
    pmbSkyHorizon: { value: new Color(MOON.horizon) },
    pmbSkyZenith: { value: new Color(MOON.zenith) },
    pmbMistBase: { value: -1e4 },
    pmbRive: { value: -1e4 },
    pmbMistDensity: { value: MIST.density },
    pmbMistColor: { value: new Color(MIST.color) },
    pmbBancs: { value: BANCS },
    pmbLamps: { value: new Float32Array(MAX_LAMPS * 3) },
    pmbLampW: { value: new Float32Array(MAX_LAMPS * 2) },
    pmbLampCount: { value: 0 },
    pmbLampColor: { value: new Color('#ffa457') },
    pmbNeons: { value: new Float32Array(MAX_NEONS * 3) },
    pmbNeonColors: { value: new Float32Array(MAX_NEONS * 3) },
    pmbNeonCount: { value: 0 },
    pmbNeonW: { value: new Float32Array(MAX_NEONS) },
    pmbSnow: { value: 0 },
    pmbReflection: { value: BLACK },
    pmbReflectionBlur: { value: BLACK },
    pmbReflectionMatrix: { value: new Matrix4() },
    pmbReflectionStrength: { value: 0 },
    pmbMiroirEau: { value: 0 },
    pmbReflectionTexel: { value: new Vector2(1, 1) },
    pmbGlow: { value: 1 },
    pmbLampOn: { value: 1 },
    pmbJour: { value: 0 },
    pmbLittoral: { value: new Vector4(0, 0, 0, 0) },
    pmbParc: { value: new Vector3() },
    pmbPort: { value: new Vector3() },
    pmbAmarres: { value: Array.from({ length: MAX_VOILIERS }, () => new Vector2()) },
    pmbVoiliers: { value: 0 },
    pmbPrairie: { value: new Color(ROLE_LOOKS.terrain.color) },
    pmbSunMap: { value: null },
    pmbSunMatrix: { value: new Matrix4() },
    pmbSunOn: { value: 0 },
    pmbSunTexel: { value: 1 / 2048 },
    pmbSunBias: { value: 0 },
  };
}

const VERTEX_HEAD = /* glsl */ `
#ifdef PMB_REBOND
attribute vec4 _pmbrebond;
#endif
#ifdef PMB_MAT
uniform vec4 pmbOrbite;
flat varying float vPmbMat;
#endif
varying vec3 vPmbWorld;
varying vec3 vPmbNormal;
#ifdef PMB_ROAD
attribute vec4 pmbRoad;
varying vec4 vPmbRoad;
#endif
#ifdef PMB_FACADE
attribute vec3 pmbFacade;
flat varying vec3 vPmbFacade;
#endif
#ifdef PMB_REBOND
varying vec4 vPmbRebond;
#endif
#ifdef PMB_SOL_TERRAIN
varying float vPmbPave;
#endif
#ifdef PMB_QUAI
attribute vec3 pmbQuai;
varying vec3 vPmbQuai;
#endif
#ifdef PMB_EMIT
attribute float pmbEmit;
varying float vPmbEmit;
#endif
#ifdef PMB_FOLIAGE
attribute float pmbTrunk;
uniform float pmbVent;
varying float vPmbTrunk;
varying vec2 vPmbBranch;
varying vec3 vPmbTree;
#endif
${PIERRE_VERTEX_HEAD}
${NEON_VERTEX_HEAD}
${MONTAGNE_VERTEX_HEAD}
${PISTE_VERTEX_HEAD}
${PORT_VERTEX_HEAD}
${HOULE_VERTEX_HEAD}
#ifdef PMB_BALNEAIRE
flat varying vec2 vPmbLot;
#endif
`;

const VERTEX_BODY = /* glsl */ `
#if defined(PMB_FOLIAGE) && defined(USE_INSTANCING)
  // Les extrémités répondent au vent. La base du stipe et le pied des
  // feuilles restent fixes. La phase dépend de l'arbre, pas de la caméra.
  if (uv.x >= 4.0 && uv.x <= 5.0) {
    float t = uv.x - 4.0;
    float phase = dot(instanceMatrix[3].xz, vec2(0.31,0.57));
    float souplesse = t*t;
    float souffle = sin(1.37*pmbVent+phase) + 0.38*sin(2.6*pmbVent+phase+position.x);
    transformed.xz += souplesse*vec2(0.071,0.046)*souffle;
    transformed.y += souplesse*(0.075*souffle + 0.32*sin(phase + dot(position.xz,vec2(0.43,0.69))));
  }
#endif
#include <project_vertex>
{
  vec4 pmbWp = vec4( transformed, 1.0 );
  vec3 pmbN = objectNormal;
  #ifdef USE_INSTANCING
  pmbWp = instanceMatrix * pmbWp;
  pmbN = mat3( instanceMatrix ) * pmbN;
  #endif
  pmbWp = modelMatrix * pmbWp;
  vPmbWorld = pmbWp.xyz;
  #ifdef PMB_QUAI
  vPmbQuai = pmbQuai;
  #endif
  #ifdef PMB_REBOND
  vPmbRebond = _pmbrebond;
  #endif
  #ifdef PMB_SOL_TERRAIN
  // Écrit au 1/64 (tools/maps/pave.mjs) ; sans cet attribut, 0 : de l'herbe.
  vPmbPave = uv.x / 64.0;
  #endif
  vPmbNormal = mat3( modelMatrix ) * pmbN;
  #ifdef PMB_MAT
  vPmbMat = 1.0;
  #ifdef USE_INSTANCING
  // Seulement la vue principale en orbite. Lampadaires et chevrons
  // restent entiers dans les sondes, les ombres et le miroir.
  if (pmbOrbite.w > 0.0 && distance(cameraPosition,pmbOrbite.xyz)<0.02) {
    vec2 axe = (modelMatrix*instanceMatrix[3]).xz;
    float d = distance(axe,cameraPosition.xz);
    vPmbMat = smoothstep(pmbOrbite.w-0.8,pmbOrbite.w,d);
    if (vPmbMat <= 0.0) gl_Position = vec4(2.0,2.0,2.0,1.0);
  }
  #endif
  #endif
  #ifdef PMB_EMIT
  vPmbEmit = pmbEmit;
  #endif
  #ifdef PMB_ROAD
  vPmbRoad = pmbRoad;
  #ifdef PMB_OUVRAGE
  vPmbRoad.xy = uv;
  #endif
  #endif
  #ifdef PMB_FACADE
  vPmbFacade = pmbFacade;
  #endif
  ${PIERRE_VERTEX}
  ${NEON_VERTEX}
  ${MONTAGNE_VERTEX}
  ${PISTE_VERTEX}
  ${PORT_VERTEX}
  ${HOULE_VERTEX}
  #ifdef PMB_BALNEAIRE
  vPmbLot = uv;
  #endif
  #ifdef PMB_FOLIAGE
  {
    // Arbre : écorce ou feuillage, pied de l'arbre (graine de sa teinte) et hauteur dans l'arbre.
    vec4 pmbFoot = vec4( 0.0, 0.0, 0.0, 1.0 );
    #ifdef USE_INSTANCING
    pmbFoot = instanceMatrix * pmbFoot;
    #endif
    pmbFoot = modelMatrix * pmbFoot;
    vPmbTrunk = pmbTrunk;
    vPmbBranch = uv;
    vPmbTree = vec3( pmbFoot.xz, position.y );
  }
  #endif
}
`;

/**
 * Feux de croisement, pour la droite de la chaussée : intensité relative dans la direction `dir`
 * (unitaire, du phare vers le point). Coupure nette juste sous l'horizontale du véhicule à gauche,
 * relevée de 15° à droite (le bas-côté) ; point chaud juste sous la coupure, un peu à droite, qui
 * porte loin ; avant-champ faible (le sol au pied du véhicule n'est pas une flaque blanche) ; large
 * nappe latérale pour les bas-côtés. Le faisceau suit la pente et la plongée, pas le roulis.
 */
const HEAD_BEAM = /* glsl */ `
#define PMB_NAPPE 9.0
float pmbBeamShape( vec3 dir ) {
  float fwd = dot( dir, pmbHeadDir );
  if ( fwd <= 0.05 ) return 0.0;
  float av = dot( dir, pmbHeadUp );
  // Tangente de l'angle horizontal (assez proche de l'angle dans le faisceau, et sans atan).
  float ah = dot( dir, pmbHeadRight ) / fwd;
  float cut = -0.011 + clamp( ah, 0.0, 0.16 ) * 0.27;
  float above = smoothstep( cut - 0.002, cut + 0.005, av );
  float dv = ( av - cut + 0.004 ) / 0.03;
  float hv = exp( -dv * dv ) + 0.012 * exp( -av * av * 20.0 );
  float h1 = ( ah - 0.03 ) / 0.16;
  float h2 = ah / 0.62;
  float hh = 0.7 * exp( -h1 * h1 ) + 0.3 * exp( -h2 * h2 );
  return hv * hh * mix( 1.0, 0.02, above ) * smoothstep( 0.05, 0.35, fwd );
}
// Éclairement des deux phares au point P (normale N, vue V) : diffus dans .x, reflet dans .y.
vec2 pmbHeadLight( vec3 P, vec3 N, vec3 V, float shin ) {
  vec2 sum = vec2( 0.0 );
  // Au-delà de 160 m, le faisceau ne compte plus (et derrière le véhicule, il n'éclaire rien).
  vec3 rel = P - pmbHeadPos;
  if ( dot( rel, rel ) > 25600.0 || dot( rel, pmbHeadDir ) < -1.0 ) return sum;
  for ( int k = 0; k < 2; k ++ ) {
    float side = k == 0 ? 1.0 : -1.0;
    if ( k == 1 && pmbHeadSpread <= 0.0 ) break;
    vec3 Lp = pmbHeadPos + pmbHeadRight * pmbHeadSpread * side;
    vec3 v = P - Lp;
    float d2 = max( dot( v, v ), 0.25 );
    vec3 dir = v * inversesqrt( d2 );
    float I = pmbBeamShape( dir ) * pmbHeadPower / d2;
    vec3 L = -dir;
    sum.x += I * max( dot( N, L ), 0.0 );
    vec3 H = normalize( L + V );
    sum.y += I * pow( max( dot( N, H ), 0.0 ), shin ) * ( shin + 2.0 ) * 0.04;
  }
  // Nappe au sol : la zone éclairée devant le véhicule, large et régulière, la même pour un phare bas
  // ou haut. Le sol seul la reçoit : sur un panneau ou une glissière, elle éblouirait ;
  // et peu sur la neige, déjà blanche.
  float x = dot( rel, pmbHeadDir );
  float y = dot( rel, pmbHeadRight ) / ( 1.2 + pmbHeadSpread + 0.3 * max( x, 0.0 ) );
  sum.x += PMB_NAPPE * ( 1.0 - 0.8 * pmbSnow ) * smoothstep( 0.0, 5.0, x ) * exp( -x * x / 700.0 - y * y )
    * smoothstep( 0.6, 0.9, dot( N, pmbHeadUp ) ) * smoothstep( 0.0, 0.3, -dot( rel, pmbHeadUp ) );
  return sum * pmbHeadOn;
}
vec3 pmbSky( vec3 R ) {
  float y = clamp( R.y, 0.0, 1.0 );
  vec3 c = mix( pmbSkyHorizon, pmbSkyZenith, smoothstep( 0.0, 0.45, y ) );
  float m = max( dot( R, pmbMoonDir ), 0.0 );
  return c + pmbMoonColor * ( pow( m, 14.0 ) * 0.22 + pow( m, 600.0 ) * 40.0 );
}
`;

export const BRUIT_DECOR = /* glsl */ `
// Hachage sans sinus (le sinus d'un grand nombre se dégrade en aplats sur le processeur graphique),
// périodique sur 1024 cases : sans couture, sans motif visible à l'échelle de la carte.
float pmbHash( vec2 p ) {
  p = mod( p, 1024.0 );
  vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}
float pmbNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( pmbHash( i ), pmbHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( pmbHash( i + vec2( 0.0, 1.0 ) ), pmbHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
`;

/**
 * Brume au sol, la même pour le décor et pour le relief lointain (decor.ts) : sans cela, elle s'arrêtait net devant la
 * montagne. Sa densité décroît avec la hauteur au-dessus de sa base (plan d'eau proche ou creux sous la route) et
 * s'intègre le long du rayon de vue (formule fermée). Des bancs qui dérivent lui donnent du volume et un bord haut
 * irrégulier ; elle est dorée vers l'astre, prend le ciel à l'opposé, et s'assombrit au fond. Rend sa teinte et son opacité.
 */
export const BRUME = /* glsl */ `
uniform float pmbMistBase;
uniform float pmbMistDensity;
uniform vec3 pmbMistColor;
uniform sampler2D pmbBancs;
vec4 pmbBrume( vec3 monde, vec3 astre, vec3 horizon, vec3 zenith, float temps ) {
  vec3 ray = monde - cameraPosition;
  float L = length( ray );
  const float b = 1.0 / ${MIST.thickness.toFixed(2)};
  float y0 = max( cameraPosition.y - pmbMistBase, 0.0 );
  float y1 = max( monde.y - pmbMistBase, 0.0 );
  // Sans brume : rien à calculer.
  float epaisse = pmbMistDensity * L * exp( -b * min( y0, y1 ) );
  if ( epaisse < 0.01 ) return vec4( 0.0 );
  vec2 p = monde.xz + temps * vec2( 1.1, 0.5 );
  // Bancs : ni sur la route proche, où la brume est trop mince pour les montrer, ni au loin (mer, plus bas).
  float visible = smoothstep( 0.1, 0.3, epaisse ) * ( 1.0 - smoothstep( 600.0, 1400.0, L ) );
  float banc = 0.5;
  if ( visible > 0.0 ) banc = mix( 0.5, textureLod( pmbBancs, p * 0.0017, 0.0 ).r, visible );
  y1 = max( y1 + ( 0.5 - banc ) * 2.4 * ${MIST.thickness.toFixed(2)}, 0.0 );
  float dy = y1 - y0;
  float col = abs( dy ) > 0.01 ? ( exp( -b * y0 ) - exp( -b * y1 ) ) / ( b * dy ) : exp( -b * y0 );
  float opacite = 1.0 - exp( -pmbMistDensity * L * col * ( 0.45 + 1.1 * banc ) );
  // Au loin, la nappe déborde et s'effiloche sur les versants ; une vallée sous la route est une mer de brume trouée.
  float loin = smoothstep( 300.0, 1400.0, L );
  float mer = 0.5;
  if ( loin > 0.0 ) {
    mer = textureLod( pmbBancs, p * 0.0004 + 0.3, 0.0 ).r;
    float h = monde.y - pmbMistBase + ( 0.5 - mer ) * 0.09 * L;
    float nappe = ( 1.0 - exp( -60.0 * pmbMistDensity ) ) * ( 1.0 - smoothstep( -0.01 * L, 0.06 * L, h ) );
    nappe *= mix( 1.0, smoothstep( 0.26, 0.66, mer ), smoothstep( 0.0, 40.0, pmbMistBase - monde.y ) );
    opacite = mix( opacite, nappe, loin );
  }
  float face = dot( ray, astre ) / L;
  vec3 froid = mix( horizon, zenith, 0.45 );
  vec3 teinte = mix( froid, pmbMistColor, 0.3 + 0.7 * smoothstep( -0.7, 0.75, face ) );
  teinte *= ( 0.8 + 0.28 * smoothstep( 0.0, 2.5, b * y1 ) ) * ( 0.9 + 0.2 * banc ) * ( 0.75 + 0.5 * mer ) * ( 1.0 + 0.45 * pow( max( face, 0.0 ), 6.0 ) );
  return vec4( teinte, opacite );
}
`;

export const OMBRE_SOLEIL = /* glsl */ `
uniform float pmbJour;
uniform sampler2DShadow pmbSunMap;
uniform mat4 pmbSunMatrix;
uniform float pmbSunOn;
uniform float pmbSunTexel;
uniform float pmbSunBias;
// Ombre du décor au soleil (de jour) : part du soleil qui arrive au point (1 : plein soleil). Le point
// est lu un peu en avant de sa face (une face ne s'ombre pas elle-même) ; quatre lectures comparées
// (bords adoucis sur un texel, environ 17 cm) ; l'ombre s'efface au bord de la carte. La nuit, rien.
float pmbSunLight( vec3 positionMonde ) {
  if ( pmbSunOn * pmbJour <= 0.0 ) return 1.0;
  vec4 c = pmbSunMatrix * vec4( positionMonde, 1.0 );
  vec2 e = min( c.xy, 1.0 - c.xy );
  float edge = smoothstep( 0.0, 0.08, min( e.x, e.y ) );
  if ( edge <= 0.0 ) return 1.0;
  float r = c.z - pmbSunBias;
  #ifdef PMB_OMBRE_ECO
  return mix( 1.0, texture( pmbSunMap, vec3( c.xy, r ) ), edge * pmbJour );
  #else
  float t = pmbSunTexel;
  float v = texture( pmbSunMap, vec3( c.xy + vec2( -0.7, -0.3 ) * t, r ) );
  v += texture( pmbSunMap, vec3( c.xy + vec2( 0.3, -0.7 ) * t, r ) );
  v += texture( pmbSunMap, vec3( c.xy + vec2( 0.7, 0.3 ) * t, r ) );
  v += texture( pmbSunMap, vec3( c.xy + vec2( -0.3, 0.7 ) * t, r ) );
  return mix( 1.0, v * 0.25, edge * pmbJour );
  #endif
}
`;

const FRAGMENT_HEAD = /* glsl */ `
#ifdef PMB_MAT
flat varying float vPmbMat;
#endif
// Le décor ne prend pas la sonde de réflexion (voir l'en-tête du fichier) : ciel réfléchi calculé.
#undef USE_ENVMAP
#define PMB_GLARE_MAX 3.0
varying vec3 vPmbWorld;
varying vec3 vPmbNormal;
#ifdef PMB_ROAD
varying vec4 vPmbRoad;
#endif
#ifdef PMB_FACADE
flat varying vec3 vPmbFacade;
#endif
#ifdef PMB_REBOND
varying vec4 vPmbRebond;
#endif
#ifdef PMB_QUAI
varying vec3 vPmbQuai;
#endif
#ifdef PMB_EMIT
varying float vPmbEmit;
#endif
#ifdef PMB_FOLIAGE
varying float vPmbTrunk;
varying vec2 vPmbBranch;
varying vec3 vPmbTree;
#endif
#ifdef PMB_BOUQUET
uniform sampler2D pmbBouquets;
#endif
#ifdef PMB_WATER
uniform vec2 pmbAmarres[${MAX_VOILIERS}];
uniform int pmbVoiliers;
#endif
#ifdef PMB_MIROIR
uniform float pmbMiroirEau;
#endif
#ifdef PMB_LOINTAIN
uniform float pmbPortee;
#endif
${PIERRE_FRAGMENT_HEAD}
uniform float pmbTime;
uniform float pmbWet;
uniform float pmbRain;
uniform vec3 pmbHeadPos;
uniform vec2 pmbDemiCaisse;
uniform vec3 pmbHeadDir;
uniform float pmbHeadOn;
uniform vec3 pmbHeadUp;
uniform vec3 pmbHeadRight;
uniform float pmbHeadSpread;
uniform float pmbHeadPower;
uniform vec3 pmbHeadColor;
uniform vec3 pmbMoonDir;
uniform vec3 pmbMoonColor;
uniform vec3 pmbSkyHorizon;
uniform vec3 pmbSkyZenith;
uniform vec3 pmbLamps[ ${MAX_LAMPS} ];
uniform vec2 pmbLampW[ ${MAX_LAMPS} ];
uniform int pmbLampCount;
uniform vec3 pmbLampColor;
uniform vec3 pmbNeons[ ${MAX_NEONS} ];
uniform vec3 pmbNeonColors[ ${MAX_NEONS} ];
uniform int pmbNeonCount;
uniform float pmbNeonW[ ${MAX_NEONS} ];
uniform float pmbSnow;
uniform sampler2D pmbReflection;
uniform sampler2D pmbReflectionBlur;
uniform mat4 pmbReflectionMatrix;
uniform float pmbReflectionStrength;
uniform float pmbGlow;
uniform float pmbLampOn;
${OMBRE_SOLEIL}
${BRUIT_DECOR}
${BRUME}
${MONTAGNE_FRAGMENT_HEAD}
${NEON_FRAGMENT_HEAD}
${PISTE_FRAGMENT_HEAD}
${PORT_FRAGMENT_HEAD}
${HOULE_HEAD}
#ifdef PMB_BALNEAIRE
// Teintes de la maison (tools/maps/bungalows.mjs) : graine, et 1 sous le plancher.
flat varying vec2 vPmbLot;
#endif
// Créneau filtré : 1 entre a et b, bords adoucis sur la largeur d'un pixel (w) ; sans scintillement au loin.
float pmbBox( float x, float a, float b, float w ) {
  return clamp( ( x - a ) / w + 0.5, 0.0, 1.0 ) - clamp( ( x - b ) / w + 0.5, 0.0, 1.0 );
}
${HEAD_BEAM}
${SOL_HEAD}
`;

// Après l'éclairage direct : le reflet direct des vraies lumières (lune, lampadaires proches, feux
// arrière) est atténué sur le mouillé et borné (la lune basse ferait sinon une nappe blanche), pour qu'un reflet vu de face ne blanchisse pas l'image.
const HEADLIGHT_PATCH = /* glsl */ `
#ifdef PMB_ROAD
// Tunnel : lueur chaude des réglettes renvoyée par la voûte et les piédroits.
reflectedLight.indirectDiffuse += ( 1.0 - pmbMoonKeep ) * diffuseColor.rgb * vec3( 1.0, 0.72, 0.45 ) * 0.09;
#endif
#ifdef PMB_DIRECT_SPEC
// Plafond pesé par l'ombre du décor (1 la nuit) : un filet de soleil n'y fait pas un éclat sur l'enrobé lustré.
reflectedLight.directSpecular = min( reflectedLight.directSpecular * PMB_DIRECT_SPEC, vec3( 0.05 * pmbSunVis ) );
#endif
`;

const ROUGHNESS_PATCH = /* glsl */ `
#include <roughnessmap_fragment>
#ifdef PMB_MAT
// Transition tramée sans passe transparente ni changement du tri.
if (vPmbMat < 1.0 && fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(0.06711,0.00584)))) > vPmbMat) discard;
#endif
float pmbPuddle = 0.0;
float pmbGloss = 0.0;
// Météo locale : sous un tunnel (chaussée marquée « au sec » sommet par sommet), ni pluie ni neige.
float pmbDryL = 0.0;
float pmbUrban = 0.0;
#ifdef PMB_ROAD
pmbUrban = step( 1.5, vPmbRoad.z );
pmbDryL = clamp( vPmbRoad.z - 2.0 * pmbUrban, 0.0, 1.0 );
#endif
// Sous la voûte d'un tunnel (demi-largeur négative), ni lune ni ciel : la lumière vient des réglettes.
float pmbMoonKeep = 1.0;
#ifdef PMB_ROAD
pmbMoonKeep = vPmbRoad.w < 0.0 ? 0.08 : 1.0;
#endif
float pmbWetL = pmbWet * ( 1.0 - pmbDryL );
float pmbRainL = pmbRain * ( 1.0 - pmbDryL );
float pmbSnowL = pmbSnow * ( 1.0 - pmbDryL );
float pmbWetA = 0.0;
float pmbHumide = 0.0;
${SOL_SURFACE}
${HOULE_SURFACE}
#ifdef PMB_OUVRAGE
// Tablier et parapets. Les tunnels restent à zéro, y compris dans les
// tronçons qui contiennent les deux types d'ouvrage.
if (vPmbRoad.y > 0.0) {
  vec2 mur = vPmbRoad.xy - vec2(0.0,3.0);
  vec2 pixel = max(fwidth(mur),vec2(0.001));
  float chapeau = step(0.755,mur.y);
  vec2 taille = mix(vec2(0.76,0.25),vec2(1.14,0.25),chapeau);
  vec2 bloc = mur / taille;
  bloc.x += 0.5 * mod(floor(bloc.y),2.0);
  vec2 bord = abs(fract(bloc+0.5)-0.5)*taille;
  vec2 joint = (1.0-smoothstep(vec2(0.0),0.014+pixel,bord))*0.014/(0.014+pixel);
  float detail = 1.0-smoothstep(0.055,0.38,max(pixel.x,pixel.y));
  float grain = pmbNoise(mur*18.0)-0.5;
  float mousse = pmbNoise(mur*vec2(1.2,0.38));
  float pied = smoothstep(-0.02,0.18+0.21*mousse,mur.y);
  float gorge = 1.0-smoothstep(0.015,0.094,abs(mur.y-0.74));
  vec3 pierre = mix(vec3(0.27,0.242,0.209),vec3(0.41,0.39,0.35),chapeau);
  pierre *= 0.76+0.24*mousse + detail*(0.27*grain+0.28*(pmbHash(floor(bloc))-0.5));
  pierre *= (0.54+0.46*pied)*(1.0-0.42*gorge)*(1.0-0.62*max(joint.x,joint.y));
  vec2 marque = abs(vec2(mod(mur.x+5.0,10.0)-5.0,mur.y-0.57));
  vec2 boitier = 1.0-smoothstep(vec2(0.084,0.116),vec2(0.087,0.119)+pixel,marque);
  vec2 ambre = 1.0-smoothstep(vec2(0.047,0.079),vec2(0.050,0.082)+pixel,marque);
  float plot = ambre.x*ambre.y*min(1.0,0.12/pixel.x);
  pierre = mix(pierre,vec3(0.019),boitier.x*boitier.y*min(1.0,0.18/pixel.x));
  vec3 orange = vec3(1.0,0.32,0.023);
  diffuseColor.rgb = mix(pierre*(1.0-0.36*pmbWetL),orange,plot);
  totalEmissiveRadiance += orange*plot*pmbHeadOn*1.6/(1.0+0.002*dot(vViewPosition,vViewPosition));
  roughnessFactor = 0.88-0.18*chapeau-0.26*pmbWetL;
}
#endif
#ifdef PMB_QUAI
// Les UV du tablier sont en mètres depuis le premier pilier. Toutes les
// autres faces du port portent (0,0), y compris le mobilier et les coques.
vec2 coordQuai = vPmbQuai.xy;
if (coordQuai.y > 0.0) {
  vec2 largeur = max(fwidth(coordQuai),vec2(0.003));
  vec2 dalle = coordQuai*vec2(1.25,2.0);
  dalle.x += 0.5*mod(floor(dalle.y),2.0);
  vec2 bord = abs(fract(dalle+0.5)-0.5)*vec2(0.8,0.5);
  vec2 joint = (1.0-smoothstep(vec2(0.0),0.012+largeur,bord))*0.012/(0.012+largeur);
  float detail = 1.0-smoothstep(0.06,0.28,max(largeur.x,largeur.y));
  float ton = pmbHash(floor(dalle))*0.18-0.09;
  float bande = abs(abs(coordQuai.y-9.78)-2.68);
  float filet = 1.0-smoothstep(0.067,0.072+largeur.y,bande);
  vec3 pierre = mix(diffuseColor.rgb,vec3(0.16,0.062,0.033),filet);
  float pied = smoothstep(12.1,12.95,coordQuai.y);
  diffuseColor.rgb = pierre*(0.71+detail*(ton-0.45*max(joint.x,joint.y)))*(1.0-0.46*pied);
  roughnessFactor = 0.69-0.31*pmbWetL;
  vec2 d = vec2(mod(coordQuai.x+6.0,12.0)-6.0,13.0-coordQuai.y);
  totalEmissiveRadiance += vec3(1.0,0.48,0.13)*pmbLampOn*0.61/(1.0+dot(d,d)*0.84);
}
#endif
#ifdef PMB_GRAIN
float pmbPatchy = pmbNoise( vPmbWorld.xz * 0.21 + 3.7 ) * 0.6 + pmbNoise( vPmbWorld.xz * 0.9 ) * 0.4;
#ifdef PMB_LISSE
pmbPatchy = mix( 0.42, pmbPatchy, 0.3 );
#endif
#ifdef PMB_ROAD
// Filtrer séparément la largeur et la longueur des traces. Les deux
// échelles divergent quand la caméra regarde la route en enfilade.
float pmbStrie;
float pmbPolish;
{
  float lat = vPmbRoad.y;
  float latPx = max( fwidth( lat ), 0.008 );
  float dl = abs( abs( lat ) - max( abs( vPmbRoad.w ), 1.5 ) * 0.5 );
  pmbStrie = pmbNoise( vec2( lat * 6.0, vPmbRoad.x * 0.29 ) ) - 0.5;
  float nearLane = 1.0 - smoothstep( 0.06, 0.21, latPx );
  pmbStrie *= nearLane * (1.0 - smoothstep( 0.65, 2.2, fwidth(vPmbRoad.x) ));
  float trackDist = abs( dl - 0.8 + 0.17 * (pmbPatchy - 0.5) );
  float wheel = (1.0 - smoothstep( 0.08, 0.49, trackDist + pmbStrie * 0.13 ))
    * (1.0 - smoothstep( 0.16, 0.48, latPx ));
  pmbPolish = wheel * (0.72 + 0.48 * pmbPatchy + 0.54 * pmbStrie);
}
#endif
#endif
#ifdef PMB_WET
{
  // Mouillé par plaques : des zones restent plus sèches (reflets cassés, jamais un miroir), des flaques
  // brillent dans les creux.
  vec2 q = vPmbWorld.xz;
  float dryPatch = smoothstep( 0.32, 0.72, pmbNoise( q * 0.09 + 2.1 ) * 0.7 + pmbNoise( q * 0.37 ) * 0.3 );
  pmbWetA = pmbWetL * ( 1.0 - 0.6 * dryPatch );
  #if defined( PMB_ROAD ) && defined( PMB_REFLECT )
  // Au sec : l'enrobé garde des plaques à peine humides ou lustrées, qui accrochent lampes, enseignes et
  // ciel ; le soleil les sèche en partie.
  pmbHumide = ( 1.0 - pmbWetL ) * ( 1.0 - pmbSnow ) * ( 1.0 - pmbDryL ) * smoothstep( 0.5, 0.95, 1.0 - dryPatch ) * ( 0.6 - 0.25 * pmbJour );
  pmbWetA = max( pmbWetA, pmbHumide );
  #endif
  pmbPuddle = pmbRainL * smoothstep( 0.6, 0.82, pmbNoise( q * 0.055 ) * 0.75 + pmbNoise( q * 0.16 + 7.3 ) * 0.25 + 0.12 * ( pmbSolLow - 0.5 ) );
  #if defined(PMB_GRAIN) && defined(PMB_ROAD)
  pmbWetA *= 1.0 - 0.36 * pmbPolish;
  pmbPuddle *= 1.0 - 0.68 * pmbPolish;
  #endif
  // Creux du relief (liant, joints) plus mouillés que la tête des granulats (sol.ts).
  roughnessFactor = mix( roughnessFactor, PMB_WET_ROUGH, clamp( pmbWetA * ( 0.6 + 0.8 * pmbSolLow ), 0.0, 1.0 ) );
  roughnessFactor = mix( roughnessFactor, 0.05, pmbPuddle );
  diffuseColor.rgb *= 1.0 - 0.38 * pmbWetA - 0.18 * pmbPuddle;
}
#endif
float pmbGrain = 0.5;
#ifdef PMB_GRAIN
{
  // Enrobé : granulats (fins, effacés au loin), reprises et usure en plaques ; rien de téléchargé.
  vec2 q = vPmbWorld.xz;
  float px = length( fwidth( q ) );
  float fine = 1.0 - smoothstep( 0.006, 0.03, px );
  // À vitesse élevée, limiter le contraste des grains plus petits qu'un pixel.
  float g1 = mix( 0.5, pmbNoise( q * 7.0 ), 1.0 - smoothstep( 0.045, 0.16, px ) );

  #ifdef PMB_SOL_ROUTE
  // Grain lu dans la texture de l'enrobé (sol.ts) ; ici, les seules plaques d'usure.
  pmbGrain = pmbSolGrain;
  // Liant gris froid et pierre plus chaude. Le grain moyen reste lisible
  // depuis la caméra de poursuite, même quand les mipmaps lissent les cailloux.
  diffuseColor.rgb *= mix( vec3(0.78,0.81,0.87), vec3(1.19,1.15,1.08), pmbPatchy ) * (0.95 + 0.10 * g1);
  #else
  float g2 = pmbHash( floor( q * 55.0 ) );
  pmbGrain = mix( 0.5, g2, fine * 0.8 ) * 0.6 + g1 * 0.4;
  diffuseColor.rgb *= ( 0.62 + 0.76 * pmbGrain ) * ( 0.8 + 0.4 * pmbPatchy );
  #endif
  roughnessFactor = clamp( roughnessFactor * ( 0.8 + 0.45 * g1 ), 0.03, 1.0 );
  #ifdef PMB_ROAD
  {
    // Bord de chaussée : caniveau plus sombre, usure plus claire au passage des roues, regards et
    // plaques de loin en loin (en ville), traces de roues dans la neige.
    float lat = vPmbRoad.y;
    float hw = max( abs( vPmbRoad.w ), 1.5 );
    float edge = abs( lat ) - hw;
    float edgePx = max( fwidth( edge ), 0.008 );
    #ifdef PMB_LISSE
    float gutter = 0.0;
    #else
    float gutter = pmbBox( edge, -0.55, 0.05, edgePx );
    #endif
    float lane = hw * 0.5;
    // L’enrobé poli réfléchit la lumière. Le joint reste sombre au bord du caniveau.
    float joint = step( 0.001, gutter ) * pmbBox( edge, -0.50, -0.435, edgePx );
    diffuseColor.rgb *= 1.0 - 0.36 * gutter - 0.32 * joint + pmbPolish * (0.20 + 0.27 * pmbStrie);
    roughnessFactor *= 1.0 - 0.23 * pmbPolish - 0.24 * joint;
    #ifdef PMB_DALLES
    float s = vPmbRoad.x;
    if ( PMB_DALLES ) {
    // Dallage : rangs de 90 cm en travers, dalles de 1,2 m croisées, chacune sa teinte, l'herbe dans quelques joints.
    vec2 sq = vec2( vPmbRoad.x, lat );
    vec2 sw = max( fwidth( sq ), vec2( 0.003 ) );
    float rang = floor( sq.x / 0.9 );
    vec2 d = vec2( sq.x / 0.9, lat / 1.2 + 0.5 * mod( rang, 2.0 ) + 0.2 * pmbHash( vec2( rang, 5.0 ) ) );
    vec2 bord = min( fract( d ), 1.0 - fract( d ) ) * vec2( 0.9, 1.2 );
    vec2 creuse = ( 1.0 - smoothstep( vec2( 0.0 ), 0.022 + sw, bord ) ) * 0.022 / ( 0.022 + sw );
    float fente = max( creuse.x, creuse.y );
    float dalleNet = 1.0 - smoothstep( 0.12, 0.7, max( sw.x, sw.y ) );
    float ton = pmbHash( floor( d ) + 3.0 );
    float mousseD = smoothstep( 0.55, 0.75, pmbNoise( q * 0.045 + 9.0 ) );
    diffuseColor.rgb *= mix( vec3( 1.0 ), mix( vec3( 0.72, 0.73, 0.76 ), vec3( 1.3, 1.22, 1.06 ), ton ), 0.35 + 0.65 * dalleNet );
    #ifdef PMB_DALLES_BLONDES
    diffuseColor.rgb *= vec3( 3.9, 3.6, 3.1 );
    mousseD = 0.0;
    #endif
    diffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - 0.72 * fente ), diffuseColor.rgb * vec3( 0.5, 0.62, 0.26 ), mousseD * fente );
    roughnessFactor = clamp( roughnessFactor * ( 0.78 + 0.34 * ton ) + 0.3 * fente, 0.03, 1.0 );
    pmbWetA *= 1.0 - 0.5 * fente;
    }
    #else
    // Regard : un disque de 0,6 m tous les 37 m environ, sur une voie (au hasard du tronçon).
    float cell = floor( vPmbRoad.x / 37.0 );
    float hc = pmbHash( vec2( cell, 3.0 ) );
    #ifdef PMB_LISSE
    // Piste : ni regard ni caniveau, la gomme des trajectoires qui serpente d'un bord à l'autre.
    hc = 0.0;
    float gomme = lat - 0.55 * hw * sin( vPmbRoad.x * 0.011 + 2.2 * pmbNoise( vec2( vPmbRoad.x * 0.004, 5.0 ) ) );
    gomme = exp( -0.5 * ( abs( gomme ) - 0.8 ) * ( abs( gomme ) - 0.8 ) / 0.3 );
    diffuseColor.rgb *= 1.0 - gomme * ( 0.2 + 0.2 * pmbNoise( vec2( vPmbRoad.x * 0.05, lat * 3.0 ) ) );
    #endif
    if ( hc > 0.55 ) {
      vec2 c = vec2( ( cell + 0.3 + 0.4 * hc ) * 37.0, ( hc > 0.78 ? 1.0 : -1.0 ) * lane * 0.9 );
      vec2 uv = vec2( vPmbRoad.x, lat ) - c;
      float r = length(uv);
      if (r < 0.46 && px < 0.32) {
        // Fonte et collerette scellée. Les stries s’effacent avant le disque.
        float w = clamp(px, 0.002, 0.20);
        float lid = pmbBox(r, -1.0, 0.31, w) * (1.0 - smoothstep(0.13, 0.32, px));
        float seam = pmbBox(r, 0.253, 0.279, w);
        float rim = pmbBox(r, 0.279, 0.302, w);
        vec2 ribs = abs(fract(vec2(uv.x + uv.y, uv.x - uv.y) * 14.0) - 0.5);
        float grip = (1.0 - smoothstep(0.06, 0.26, min(ribs.x, ribs.y))) * fine;
        vec3 iron = vec3(0.050, 0.047, 0.046) * (1.0 + 0.42 * grip - 0.88 * seam + 0.90 * rim);
        diffuseColor.rgb = mix(diffuseColor.rgb, iron * (1.0 - 0.48 * pmbWetA), lid);
        roughnessFactor = mix(roughnessFactor, 0.52 - 0.26 * rim - 0.21 * pmbWetA, lid);
      }
    }
    #endif
    if ( pmbSnowL > 0.001 ) {
      // Neige : chaussée sombre et humide, deux traces de roues par voie, neige tassée entre elles et
      // au bord.
      float n = pmbNoise( q * 1.3 );
      float dl = abs( abs( lat ) - lane );
      float track = 1.0 - smoothstep( 0.2, 0.38, abs( dl - 0.8 ) + 0.1 * ( n - 0.5 ) );
      float side = smoothstep( -1.6, -0.2, edge );
      float slush = pmbSnowL * clamp( 0.4 * ( 1.0 - track ) * ( 0.4 + 0.7 * n ) + 0.85 * side, 0.0, 1.0 );
      diffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - 0.5 * pmbSnowL ), vec3( 0.26, 0.28, 0.31 ), slush );
      roughnessFactor = mix( mix( roughnessFactor, 0.32, pmbSnowL ), 0.85, slush );
    }
  }
  #endif
}
#endif
#ifdef PMB_MARK
{
  // Une bande de 13 cm reste large de plusieurs pixels en poursuite
  // même quand chaque ligne de l'écran couvre un mètre dans la profondeur.
  float latPx = max( fwidth( vPmbRoad.y ), 0.001 );
  float coverage = clamp( PMB_MARK / latPx, 0.12, 1.0 );
  vec2 q = vPmbWorld.xz;
  float wear = smoothstep( 0.35, 0.8, pmbNoise( q * 1.7 ) );
  float detail = 1.0 - smoothstep( 0.08, 0.46, length(fwidth(q)) );
  diffuseColor.rgb *= mix( 0.92, 1.0 - 0.35 * wear, detail );
  // Le film d'eau diffuse davantage les lumières sur la peinture rugueuse.
  pmbGrain = pmbSolGrain;
  pmbWetA *= 0.78;
  #ifdef PMB_AXE_JAUNE
  if ( abs( vPmbRoad.y ) < 0.6 ) diffuseColor.rgb *= vec3( 1.0, 0.6, 0.08 );
  #endif
  diffuseColor.rgb = mix( vec3( 0.07, 0.07, 0.08 ), diffuseColor.rgb, coverage );
}
#endif
#if defined( PMB_GRASS ) && !defined( PMB_SOL_BORD )
{
  // Accotement herbeux : touffes plus claires et terre nue par plaques, effacées au loin.
  vec2 q = vPmbWorld.xz;
  float px = length( fwidth( q ) );
  float fine = 1.0 - smoothstep( 0.02, 0.12, px );
  // En agglomération et sous les tunnels, c'est un trottoir : pas d'herbe.
  float grassy = ( 1.0 - pmbUrban ) * pmbMoonKeep;
  float tuft = smoothstep( 0.45, 0.75, pmbNoise( q * 2.3 ) ) * mix( 0.5, pmbHash( floor( q * 9.0 ) ), fine ) * grassy;
  float bare = smoothstep( 0.55, 0.8, pmbNoise( q * 0.35 + 5.1 ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.13, 0.17, 0.09 ), 0.55 * tuft * ( 1.0 - bare ) * grassy );
  diffuseColor.rgb *= 0.85 + 0.3 * tuft;
}
#endif
#ifdef PMB_FOLIAGE
// Le même programme lit les couronnes et les massifs. Les détails s’effacent avec leur taille à l’écran.
float pmbSeed = pmbHash( floor( vPmbTree.xy ) );
float pmbLeaf = 1.0;
// Platane (0,75) : écorce claire qui s'écaille par plaques. Pin (0,85) : écailles rousses, tout en hauteur.
float pmbEcorce = vPmbTrunk > 0.5 && vPmbTrunk < 0.9 ? 1.0 : 0.0;
${BOUQUET}if ( vPmbBranch.x > 7.5 ) {
  // Fût de bouleau (alpage.ts) : du bois plein. Lu comme un massif, il était découpé en entier.
} else if ( vPmbBranch.x >= 6.0 ) {
  // Feuillage des massifs. Découpe en bouquets et petits éclats de fleurs
  // sur le dessus, filtrés à distance pour éviter le fourmillement.
  vec2 q = vec2( vPmbBranch.x - 6.0, vPmbBranch.y ) * 2.0 - 1.0;
  float fin = 1.0 - smoothstep(0.025, 0.13, length(fwidth(q)));
  float bouquet = pmbNoise( q * vec2( 5.0, 4.5 ) + pmbSeed * 13.0 );
  float leaf = mix( 0.5, pmbNoise( q * vec2( 28.0, 19.0 ) + pmbSeed ), fin );
  if ( dot(q,q) > 0.76 + 0.39 * (bouquet - 0.5) + 0.63 * (leaf - 0.5) ) discard;
  float fleurs = smoothstep(0.67, 0.81, leaf) * smoothstep(0.15, 0.56, q.y) * step(0.46, pmbSeed);
  vec3 teinte = mix(vec3(0.97,0.19,0.27), vec3(1.0,0.76,0.35), step(0.72, pmbSeed));
  #ifdef PMB_ARIDE
  // Buisson sec : armoise grise ou herbe paille, sans fleur.
  diffuseColor.rgb *= mix( vec3( 0.95, 1.0, 0.95 ), vec3( 2.3, 1.75, 1.0 ), smoothstep( 0.35, 0.8, pmbSeed ) );
  #else
  diffuseColor.rgb = mix( diffuseColor.rgb, teinte, fleurs * pmbJour );
  #endif
  pmbLeaf = (0.5 + bouquet * 0.68 + leaf * 1.25) * (1.0 + q.y * 0.78);
} else if ( vPmbBranch.x >= 4.0 ) {
  // Feuille pennée. Les folioles se séparent vers les bords, le rachis reste continu.
  float t = vPmbBranch.x - 4.0;
  float v = abs( vPmbBranch.y * 2.0 - 1.0 );
  float demi = step(0.5,vPmbBranch.y);
  float u = (t-v*(0.047+0.07*t))*29.0 + pmbSeed + 0.39*demi;
  u += 0.23*sin(1.71*u + pmbSeed*9.0) * v;
  float rib = abs( fract( u ) - 0.5 );
  float fin = 1.0 - smoothstep( 0.35, 1.25, fwidth( u ) );
  float width = 0.92 - smoothstep( 0.72, 1.0, t ) * 0.81 - 0.39 * ( 1.0 - smoothstep( 0.0, 0.25, t ) );
  float longueur = pmbHash(vec2(floor(u),demi+pmbSeed));
  width -= fin*(0.19*longueur + 0.20*rib + 0.76*smoothstep(0.29+0.08*longueur,0.5,rib));
  if ( v > max( 0.055, width ) ) discard;
  pmbLeaf = 1.1 + (0.32 - rib) * fin * 1.55 + 0.18 * t + 0.35 * (1.0 - smoothstep(0.0,0.07,v));
} else if ( vPmbBranch.x >= 2.0 ) {
  float h = vPmbBranch.y;
  float x = abs( ( vPmbBranch.x - 2.0 ) * 2.0 - 1.0 );
  float etage = h * 13.0 + x * 1.85 + pmbSeed * 2.0;
  float fin = 1.0 - smoothstep( 0.008, 0.052, fwidth( h ) );
  float brin = pmbNoise( vPmbBranch * vec2( 25.0, 85.0 ) + pmbSeed * 15.0 );
  #ifdef PMB_AUTOMNE
  // Sept arbres sur dix ont un houppier rond et déchiqueté ; les autres sont des pins, plus élancés.
  if ( pmbSeed > 0.3 ) {
    vec2 q = vec2( x, h * 2.0 - 1.0 );
    float net = 1.0 - smoothstep( 0.02, 0.14, length( fwidth( q ) ) );
    vec2 g = vec2( vPmbBranch.x * 2.0, h * 2.0 );
    float grappe = pmbNoise( g * 5.0 + pmbSeed * 31.0 );
    float feuille = mix( 0.5, pmbNoise( g * 27.0 - pmbSeed * 7.0 ), net );
    if ( dot( q, q ) > 0.4 + 0.5 * grappe + 0.55 * ( feuille - 0.5 ) ) discard;
    pmbLeaf = ( 0.42 + 0.7 * grappe + 0.75 * feuille ) * ( 0.95 + 0.4 * q.y );
  } else {
    x *= 1.75;
  #endif
  float ramure = fract( etage + (brin - 0.5) * 0.42 );
  float largeur = 0.92 - ( 0.4 * ramure + 0.53 * ( 0.45 - brin ) ) * fin;
  if ( x > ( 1.0 - h ) * largeur ) discard;
  pmbLeaf = 0.6 + 0.36 * pmbSeed + brin * 0.6 + 0.52 * ( 0.5 - ramure ) * fin;
  #ifdef PMB_AUTOMNE
  }
  #endif
} else if ( vPmbTrunk < 0.5 ) {
  // Houppier maritime, UV entre 0 et 1.
  ${RAMURE_NUE}
  vec2 q = vPmbBranch * 2.0 - 1.0;
  float fin = 1.0-smoothstep(0.018,0.14,length(fwidth(q)));
  float grappe = pmbNoise(q*5.5+pmbSeed);
  float aiguilles = mix(0.5,pmbNoise(q*31.0-pmbSeed),fin);
  float tuft = grappe*0.62+aiguilles*0.38;
  if (dot(q,q) > 0.27+tuft*1.04) discard;
  #ifdef PMB_GRES
  // Feuillage clairsemé : le ciel passe entre les bouquets.
  if (tuft < 0.34 + 0.12*dot(q,q)) discard;
  #endif
  pmbLeaf = (0.45+1.34*tuft)*(1.0+0.47*q.y);
  diffuseColor.rgb *= vec3(0.88,1.08,1.23);
  #endif
}
#ifdef PMB_AUTOMNE
// Couleur du feuillage, par massifs : pins sombres, puis olive, or, orange et rouge.
vec3 pmbFeuille = vec3( 1.0 );
if ( vPmbTrunk < 0.5 ) {
  float a = clamp( 0.62 * fract( pmbSeed * 7.13 ) + 0.76 * pmbNoise( floor( vPmbTree.xy ) * 0.011 ) - 0.19, 0.0, 1.0 );
  pmbFeuille = pmbSeed <= 0.3 && vPmbBranch.x < 6.0 ? vec3( 0.34, 0.56, 0.62 )
    : a < 0.3 ? vec3( 0.82, 0.94, 0.62 ) : a < 0.56 ? vec3( 1.85, 1.35, 0.42 ) : a < 0.8 ? vec3( 2.0, 0.98, 0.32 ) : vec3( 1.75, 0.52, 0.3 );
  diffuseColor.rgb *= pmbFeuille;
}
#endif
diffuseColor.rgb *= pmbLeaf;
vec3 pmbPlaques = mix( vec3( 0.2, 0.19, 0.13 ), vec3( 0.4, 0.38, 0.27 ), smoothstep( 0.42, 0.6, pmbNoise( vec2( vPmbWorld.x + vPmbWorld.z, vPmbWorld.y * 0.7 ) * 5.3 ) ) );
#ifdef PMB_GRES
// Eucalyptus : fût lisse et crème, taché de gris ; fougères vert vif au creux des ravins.
pmbPlaques = 0.09 + pmbPlaques * vec3( 1.12, 1.1, 1.16 );
if ( vPmbBranch.x >= 4.0 && vPmbBranch.x < 6.0 ) diffuseColor.rgb *= vec3( 0.62, 1.25, 0.5 );
#endif
if ( vPmbTrunk > 0.8 ) pmbPlaques = mix( vec3( 0.1, 0.058, 0.036 ), vec3( 0.35, 0.2, 0.12 ), smoothstep( 0.3, 0.62, pmbNoise( vec2( ( vPmbWorld.x + vPmbWorld.z ) * 9.0, vPmbWorld.y * 2.3 ) ) ) );
if ( pmbEcorce > 0.5 ) diffuseColor.rgb = pmbPlaques * 0.45;
#ifdef PMB_MONTAGNE
// Bouleau : écorce blanche barrée de noir.
vec3 pmbBouleau = mix( vec3( 0.6, 0.58, 0.53 ), vec3( 0.07, 0.065, 0.06 ), smoothstep( 0.6, 0.72, pmbNoise( vec2( vPmbBranch.x * 9.0, vPmbTree.z * 5.0 ) ) ) );
if ( vPmbBranch.x > 7.5 ) diffuseColor.rgb = pmbBouleau * 0.3;
#endif
if ( pmbJour > 0.0 ) {
  // Plein jour : chaque arbre a sa teinte (vert sombre, vert jaune, vert bleuté) ; le feuillage se
  // groupe en touffes, le bas et le cœur du houppier sont plus sombres ; le fût est d'écorce brune,
  // le stipe des palmiers gris beige, cerclé. La nuit, rien ne change.
  float hs = pmbHash( floor( vPmbTree.xy * 2.0 ) + 0.5 );
  float hs2 = fract( hs * 13.7 );
  vec3 day;
  if ( vPmbTrunk > 0.5 ) {
    day = mix( vec3( 0.07, 0.045, 0.026 ), vec3( 0.23, 0.2, 0.15 ), hs2 ) * ( 0.82 + 0.18 * step( 0.5, fract( vPmbTree.z * 2.5 ) ) );
  } else ${BOUQUET_JOUR}{
    vec3 wp = vPmbWorld;
    float tuft = pmbNoise( vec2( wp.x + wp.y * 0.7, wp.z - wp.y * 0.6 ) * 1.6 ) * 0.6 + pmbNoise( vec2( wp.x - wp.y, wp.z + wp.y * 0.8 ) * 4.1 ) * 0.4;
    vec3 tint = mix( vec3( 0.78, 1.0, 1.08 ), vec3( 1.28, 1.12, 0.66 ), hs ) * ( 0.72 + 0.56 * hs2 );
    #ifdef PMB_AUTOMNE
    tint = vec3( 0.8 + 0.4 * hs2 );
    #elif defined( PMB_MONTAGNE )
    // Épicéas bleu sombre, hêtres et bouleaux d'un vert franc ou déjà doré.
    tint = vPmbBranch.x >= 2.0 && vPmbBranch.x < 4.0 ? mix( vec3( 0.42, 0.62, 0.62 ), vec3( 0.72, 0.82, 0.56 ), hs ) * ( 0.75 + 0.45 * hs2 ) : mix( vec3( 1.12, 1.42, 0.62 ), vec3( 1.95, 1.62, 0.62 ), hs * hs ) * ( 0.8 + 0.4 * hs2 );
    #elif defined( PMB_GRES )
    tint = mix( vec3( 1.0, 0.98, 0.86 ), vec3( 1.42, 1.08, 0.72 ), hs ) * ( 0.78 + 0.44 * hs2 );
    #endif
    #ifdef PMB_ARIDE
    day = diffuseColor.rgb * mix( vec3( 1.0, 0.97, 0.9 ), vec3( 1.25, 1.05, 0.72 ), hs ) * ( 0.75 + 0.5 * hs2 ) * ( 0.62 + 0.76 * tuft ) * ( 0.7 + 0.3 * smoothstep( 0.0, 1.4, vPmbTree.z ) );
    #else
    day = diffuseColor.rgb * tint * ( 0.62 + 0.76 * tuft ) * ( 0.55 + 0.45 * smoothstep( 1.0, 9.5, vPmbTree.z ) );
    #endif
  }
  if ( pmbEcorce > 0.5 ) day = pmbPlaques;
  #ifdef PMB_MONTAGNE
  if ( vPmbBranch.x > 7.5 ) day = pmbBouleau;
  #endif
  diffuseColor.rgb = mix( diffuseColor.rgb, day, pmbJour );
}
#endif
float pmbSnowCover = 0.0;
#ifdef PMB_SNOW
if ( pmbSnowL > 0.001 ) {
  // Manteau blanc sur les faces tournées vers le ciel (terrain, accotements, toits, branches).
  float up = normalize( vPmbNormal ).y;
  #if defined( PMB_MONTAGNE ) && defined( PMB_FOLIAGE )
  // Houppier rond : la neige tient par touffes, vers la cime, au lieu de blanchir d'un bloc un plan incliné.
  if ( vPmbTrunk < 0.5 && vPmbBranch.x < 1.5 ) up = 0.55 * ( pmbLeaf - 1.15 );
  #endif
  #ifdef PMB_BOUQUET
  // La neige tient sur les feuilles claires, tournées vers le ciel.
  if ( pmbFeuille3.z >= 0.0 ) up = 1.1 * ( pmbFeuille3.z - ( pmbEspece == 4 ? 0.3 : 0.5 ) );
  #endif
  float n = pmbNoise( vPmbWorld.xz * 0.8 ) - 0.5;
  pmbSnowCover = pmbSnowL * smoothstep( PMB_SNOW, PMB_SNOW + 0.22, up + 0.25 * n );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.44, 0.47, 0.53 ), pmbSnowCover );
  roughnessFactor = mix( roughnessFactor, 0.8, pmbSnowCover );
}
#endif
vec3 pmbFacadeEmit = vec3( 0.0 );
float pmbGlass = 0.0;
// De jour : reflet minimal des vitres (verre ordinaire, tours à vitrage réfléchissant) et part des baies au loin.
float pmbGlassR0 = 0.0;
float pmbGlassFar = 0.0;
#ifdef PMB_FACADE
{
  // Façade dessinée par la matière : vPmbFacade = (pied, sommet, genre + graine) du bâtiment. Genre
  // (abri.ts, genreDuPied, relu au pied des murs) : 0 ordinaire, 1 annexe, 2 hangar, 3 muret,
  // 4 édifice (église, chapelle, château).
  vec3 nW = normalize( vPmbNormal );
  float base = vPmbFacade.x;
  float hgt = max( vPmbFacade.y - base, 2.5 );
  float genre = floor( vPmbFacade.z );
  float seed = fract( vPmbFacade.z );
  float y = vPmbWorld.y - base;
  vec3 wallTint;
  float hs = fract( seed * 7.31 );
  // Familles : maison (moins de 8,5 m), immeuble (moins de 26 m), tour.
  float fam = hgt < 8.5 ? 0.0 : ( hgt < 26.0 ? 1.0 : 2.0 );
  if ( fam < 0.5 ) wallTint = hs < 0.4 ? vec3( 0.62, 0.58, 0.52 ) : ( hs < 0.75 ? vec3( 0.72, 0.68, 0.6 ) : vec3( 0.55, 0.5, 0.46 ) );
  else if ( fam < 1.5 ) wallTint = hs < 0.3 ? vec3( 0.78, 0.66, 0.5 ) : ( hs < 0.55 ? vec3( 0.8, 0.77, 0.7 ) : ( hs < 0.8 ? vec3( 0.66, 0.64, 0.62 ) : vec3( 0.78, 0.6, 0.55 ) ) );
  else wallTint = hs < 0.5 ? vec3( 0.55, 0.58, 0.62 ) : vec3( 0.66, 0.66, 0.64 );
  // Hangars : bardage (gris clair, beige, vert, bleu-gris, blanc, rouge oxyde) ; annexes : bois ou
  // enduit brut ; murets : pierre ou béton ; édifices : pierre de taille.
  vec3 genreTint = vec3( 0.0 );
  if ( genre > 1.5 && genre < 2.5 ) genreTint = hs < 0.22 ? vec3( 0.78, 0.79, 0.78 ) : ( hs < 0.4 ? vec3( 0.8, 0.74, 0.6 ) : ( hs < 0.55 ? vec3( 0.5, 0.6, 0.52 ) : ( hs < 0.72 ? vec3( 0.48, 0.56, 0.66 ) : ( hs < 0.88 ? vec3( 0.88, 0.88, 0.86 ) : vec3( 0.62, 0.38, 0.3 ) ) ) ) );
  else if ( genre > 0.5 && genre < 1.5 ) genreTint = hs < 0.45 ? vec3( 0.56, 0.42, 0.3 ) : ( hs < 0.75 ? vec3( 0.74, 0.71, 0.65 ) : vec3( 0.62, 0.6, 0.56 ) );
  else if ( genre > 2.5 && genre < 3.5 ) genreTint = hs < 0.5 ? vec3( 0.68, 0.64, 0.58 ) : vec3( 0.7, 0.7, 0.68 );
  else if ( genre > 3.5 ) genreTint = mix( vec3( 0.8, 0.75, 0.64 ), vec3( 0.66, 0.64, 0.6 ), hs );
  if ( genre > 0.5 ) wallTint = genreTint;
  if ( pmbJour > 0.0 && genre < 0.5 ) {
    // Plein jour : chaque bâtiment a son enduit (blanc cassé, crème, ocre, saumon, jaune pâle, pierre,
    // terre cuite, béton) ; les tours, béton clair, pierre ou bardage sombre.
    float hd = fract( seed * 13.37 );
    vec3 dayTint;
    if ( fam > 1.5 ) dayTint = hd < 0.4 ? vec3( 0.39, 0.57, 0.73 ) : ( hd < 0.75 ? vec3( 0.85, 0.79, 0.72 ) : vec3( 0.18, 0.26, 0.37 ) );
    else if ( hd < 0.18 ) dayTint = vec3( 0.9, 0.99, 1.06 );
    else if ( hd < 0.34 ) dayTint = vec3( 0.86, 0.87, 0.78 );
    else if ( hd < 0.46 ) dayTint = vec3( 0.8, 0.64, 0.4 );
    else if ( hd < 0.57 ) dayTint = vec3( 0.86, 0.67, 0.6 );
    else if ( hd < 0.68 ) dayTint = vec3( 0.88, 0.88, 0.64 );
    else if ( hd < 0.8 ) dayTint = vec3( 0.72, 0.73, 0.72 );
    else if ( hd < 0.88 ) dayTint = vec3( 0.7, 0.5, 0.38 );
    else dayTint = vec3( 0.58, 0.64, 0.7 );
    wallTint = mix( wallTint, dayTint, pmbJour );
  }
  diffuseColor.rgb *= wallTint * 1.6;
  ${SOL_FACADE}
  // Pierre claire, laiton, éclairage indirect sous les avancées. La même teinte
  // court sur les quatre côtés du bâtiment et se reflète dans la chaussée.
  vec3 accent = hs < 0.28 ? vec3( 0.04, 0.64, 0.88 ) : ( hs < 0.52 ? vec3( 1.0, 0.095, 0.19 ) :
                ( hs < 0.78 ? vec3( 1.0, 0.46, 0.13 ) : vec3( 0.33, 0.23, 1.0 ) ) );
  ${NEON_FACADE}
  ${MONTAGNE_FACADE}
  #ifdef PMB_BOIS
  if ( genre > 10.5 ) {
    // Devanture de planches : clins couchés ou planches debout, peinture passée qui laisse voir le bois gris.
    // Genre 11 : portes et vitrines dessinées ; genre 12 : planches seules (côtés, toit, auvent, poteaux).
    vec2 ax = normalize( vec2( -nW.z, nW.x ) + 1e-5 );
    float u = dot( vPmbWorld.xz, ax );
    bool plat = abs( nW.y ) > 0.6;
    if ( plat ) u = vPmbWorld.x * 0.8 + vPmbWorld.z * 0.6;
    float devant = genre < 11.5 ? 1.0 : 0.0;
    // La graine d'un pan dépend de ses hauteurs : la teinte se tire plutôt au sort par lot de façade.
    bool couche = devant > 0.5 && hs < 0.62;
    float lame = couche ? vPmbWorld.y / 0.17 : u / 0.23;
    float w = max( fwidth( lame ), 0.001 );
    float bord = abs( fract( lame ) - 0.5 );
    float joint = mix( smoothstep( 0.38, 0.5, bord ), 0.16, smoothstep( 0.15, 0.6, w ) );
    vec2 fil = couche ? vec2( u * 0.9, vPmbWorld.y * 21.0 ) : vec2( vPmbWorld.y * 0.9, u * 21.0 );
    float px = max( length( fwidth( vec2( u, vPmbWorld.y ) ) ), 0.0005 );
    float veine = mix( pmbNoise( fil + floor( lame ) * 3.7 ), 0.5, smoothstep( 0.012, 0.07, px ) );
    float planche = pmbHash( vec2( floor( lame ), seed * 40.0 ) );
    vec3 brut = mix( vec3( 0.2, 0.145, 0.1 ), vec3( 0.38, 0.31, 0.245 ), 0.55 * veine + 0.45 * planche );
    vec3 peint = hs < 0.17 ? vec3( 0.43, 0.09, 0.055 ) : ( hs < 0.34 ? vec3( 0.13, 0.33, 0.33 ) : ( hs < 0.52 ? vec3( 0.66, 0.6, 0.47 ) :
                 ( hs < 0.68 ? vec3( 0.55, 0.33, 0.1 ) : ( hs < 0.82 ? vec3( 0.2, 0.27, 0.38 ) : vec3( 0.32, 0.21, 0.13 ) ) ) ) );
    float usure = smoothstep( 0.3, 0.72, pmbNoise( vec2( u, vPmbWorld.y ) * 0.9 + seed * 9.0 ) * 0.6 + 0.4 * veine );
    vec3 mur = mix( peint * ( 0.8 + 0.4 * veine ), brut, devant > 0.5 ? 0.72 * usure : 1.0 );
    #ifdef PMB_BALNEAIRE
    // Clins peints de clair, entretenus : blanc, sable, vert d'eau, bleu pâle, gris galet ; le dessous reste de bois.
    float lot = vPmbLot.x;
    peint = lot < 0.26 ? vec3( 0.8, 0.79, 0.74 ) : ( lot < 0.44 ? vec3( 0.72, 0.62, 0.45 ) : ( lot < 0.6 ? vec3( 0.32, 0.56, 0.49 ) : ( lot < 0.76 ? vec3( 0.34, 0.53, 0.7 ) : ( lot < 0.88 ? vec3( 0.5, 0.52, 0.5 ) : vec3( 0.62, 0.3, 0.2 ) ) ) ) );
    mur = mix( mix( peint, vec3( 0.84, 0.82, 0.76 ), devant > 0.5 || hgt > 1.2 ? 0.0 : 0.85 ) * ( 0.88 + 0.2 * veine ), brut * mix( 1.0, 0.42, vPmbLot.y ), max( vPmbLot.y, plat ? 0.7 : 0.14 * usure ) );
    joint *= 0.55;
    #endif
    mur *= 1.0 - 0.55 * joint;
    mur *= 0.62 + 0.38 * smoothstep( 0.0, 1.2, y );
    roughnessFactor = 0.9;
    pmbSolN *= 0.2;
    if ( devant > 0.5 ) {
      // Rez-de-chaussée : travées de 2,1 m, une porte à carreaux ou une vitrine ; une rangée de fenêtres à l'étage.
      float travee = u / 2.1;
      float k = floor( travee );
      float fx = fract( travee );
      float wx = max( fwidth( travee ), 0.001 );
      float wy = max( fwidth( y ), 0.002 );
      float tir = pmbHash( vec2( k + floor( seed * 90.0 ), 11.0 ) );
      float sol = 0.55;
      float etage = hgt > 7.6 && y > 3.7 ? 1.0 : 0.0;
      bool porte = etage < 0.5 && tir < 0.36;
      vec2 a = etage > 0.5 ? vec2( 0.3, sol + 3.55 ) : ( porte ? vec2( 0.27, sol + 0.05 ) : vec2( 0.13, sol + 0.75 ) );
      vec2 b = etage > 0.5 ? vec2( 0.7, sol + 4.95 ) : ( porte ? vec2( 0.73, sol + 2.15 ) : vec2( 0.87, sol + 2.2 ) );
      float baie = pmbBox( fx, a.x, b.x, wx ) * pmbBox( y, a.y, b.y, wy );
      float cadre = pmbBox( fx, a.x - 0.05, b.x + 0.05, wx ) * pmbBox( y, a.y - 0.1, b.y + 0.12, wy ) - baie;
      vec2 c = vec2( ( fx - a.x ) / ( b.x - a.x ), ( y - a.y ) / ( b.y - a.y ) );
      float petit = 1.0 - smoothstep( 0.05, 0.3, wx );
      float croisee = max( pmbBox( fract( c.x * ( porte ? 2.0 : 3.0 ) + 0.04 ), 0.0, 0.08, wx * 3.0 ), pmbBox( fract( c.y * 2.0 + 0.03 ), 0.0, 0.06, wy * 1.6 ) ) * petit;
      if ( porte && c.y < 0.42 ) croisee = 1.0;
      float vitre = baie * ( 1.0 - croisee );
      float allume = step( 0.38, fract( tir * 7.7 + seed * 3.0 ) );
      vec3 chaud = mix( vec3( 1.0, 0.5, 0.17 ), vec3( 1.0, 0.74, 0.4 ), fract( tir * 13.0 ) );
      vec3 huisserie = mix( vec3( 0.55, 0.5, 0.41 ), peint * 0.55, step( 0.5, fract( hs * 5.0 ) ) );
      mur = mix( mur, huisserie * ( 0.75 + 0.4 * veine ), clamp( cadre + baie * croisee, 0.0, 1.0 ) );
      mur = mix( mur, vec3( 0.03, 0.032, 0.034 ), vitre );
      // Rideau et comptoir devinés derrière le carreau.
      float fond = 0.45 + 0.55 * smoothstep( 0.1, 0.75, c.y ) * ( 0.7 + 0.5 * pmbNoise( vec2( u * 3.0, y * 2.0 ) ) );
      pmbFacadeEmit = chaud * vitre * allume * fond * 1.5;
      pmbGlass = vitre * petit;
      pmbGlassR0 = 0.09;
      roughnessFactor = mix( roughnessFactor, 0.15, vitre );
    }
    diffuseColor.rgb = mur * mix( 0.3, 1.0, pmbJour );
  } else
  #endif
  if ( genre > 8.5 ) {
    // Toile rayée, ourlet du lambrequin et éclairage indirect sous le store.
    vec2 axe = normalize(vec2(-nW.z,nW.x) + 1e-5);
    float rayure = dot(vPmbWorld.xz,axe) * 1.68;
    float flou = clamp(fwidth(rayure), 0.001, 0.5);
    float blanc = mix(pmbBox(fract(rayure),0.25,0.75,flou),0.5,smoothstep(0.18,0.5,flou));
    vec3 toile = hs < 0.38 ? vec3(0.022,0.21,0.23) : (hs < 0.73 ? vec3(0.52,0.054,0.036) : vec3(0.045,0.11,0.34));
    float ourlet = genre > 9.5 ? 1.0-smoothstep(0.02,0.05,y) : 0.0;
    diffuseColor.rgb = mix(toile,vec3(0.95,0.81,0.62),blanc*(1.0-ourlet)) * mix(0.4,1.0,pmbJour);
    roughnessFactor = 0.86;
    pmbFacadeEmit = vec3(1.0,0.55,0.24) * (0.18*blanc + 0.65*ourlet + 0.46*max(-nW.y,0.0));
  } else if ( genre > 6.5 ) {
    float t = y / max(0.01,vPmbFacade.y-base);
    float w = max(fwidth(t),0.001);
    if (genre > 7.5) {
      // Verre fumé entre les montants, main courante et reflets du ciel.
      vec2 axe = normalize(vec2(-nW.z,nW.x) + 1e-5);
      float moduleX = dot(vPmbWorld.xz,axe)*0.63;
      float joint = pmbBox(fract(moduleX),0.47,0.53,max(fwidth(moduleX),0.001));
      float cadre = max(1.0-pmbBox(t,0.075,0.93,w),joint);
      vec3 verre = mix(vec3(0.036,0.095,0.135),vec3(0.16,0.29,0.32),t);
      diffuseColor.rgb = mix(verre,vec3(0.052,0.045,0.039),cadre)*mix(0.32,1.0,pmbJour);
      pmbGlass = 1.0-cadre;
      pmbGlassR0 = 0.21;
      roughnessFactor = 0.18;
      pmbFacadeEmit = mix(vec3(0.014,0.04,0.065),accent*0.095,t)*(1.0-cadre);
    } else {
      float filet = pmbBox(t,0.08,0.25,w);
      diffuseColor.rgb *= mix(vec3(1.34,1.28,1.16),vec3(0.31,0.27,0.24),filet);
      pmbFacadeEmit = mix(vec3(1.0,0.52,0.23),accent,0.38)*(0.29*filet+0.12*max(-nW.y,0.0));
    }
  } else if ( genre > 4.5 ) {
    bool awning = genre > 5.5;
    float t = y / max( 0.01, vPmbFacade.y - base );
    float w = max( fwidth( t ), 0.001 );
    float trim = pmbBox( t, 0.14, 0.32, w );
    float upper = pmbBox( t, 0.81, 0.91, w );
    float fascia = 1.0 - abs( nW.y );
    diffuseColor.rgb *= mix( vec3( 0.3, 0.36, 0.42 ), vec3( 1.18, 1.11, 0.98 ), upper + trim );
    roughnessFactor = 0.33;
    pmbFacadeEmit = accent * ( ( trim * 2.45 + upper * 0.42 ) * fascia + 0.24 * max( -nW.y, 0.0 ) ) * ( awning ? 1.0 : 0.48 );
  } else if ( abs( nW.y ) < 0.6 && genre > 0.5 && genre < 3.5 ) {
    // Annexes, hangars, murets : ni volets ni balcons. Bardage à nervures verticales (hangars) ou
    // planches (annexes en bois), effacés au loin ; portes de garage ou portes sectionnelles ; bande
    // vitrée haute sur certains hangars, petite fenêtre sur certaines annexes ; chaperon des murets.
    vec2 tdG = normalize( vec2( -nW.z, nW.x ) + vec2( 1e-4 ) );
    float uG = dot( vPmbWorld.xz, tdG );
    float hangar = step( 1.5, genre ) * step( genre, 2.5 );
    float muret = step( 2.5, genre );
    float wyG = max( length( vec2( dFdx( y ), dFdy( y ) ) ), 1e-4 );
    float wuG = max( length( vec2( dFdx( uG ), dFdy( uG ) ) ), 1e-4 );
    float pitchG = hangar > 0.5 ? 0.25 : 0.18;
    float ribOn = hangar > 0.5 || ( muret < 0.5 && hs < 0.45 ) ? 1.0 : 0.0;
    float rib = smoothstep( 0.32, 0.5, abs( fract( uG / pitchG ) - 0.5 ) ) * ( 1.0 - smoothstep( 0.2, 0.5, wuG / pitchG ) );
    vec3 wallG = diffuseColor.rgb * ( 1.0 - 0.22 * rib * ribOn );
    // Chaperon du muret (8 cm plus clair) ; ligne de faîtage du bardage.
    wallG = mix( wallG, wallG * 1.25, muret * smoothstep( hgt - 0.1, hgt - 0.06, y ) );
    float bayD = hangar > 0.5 ? 10.0 + 5.0 * fract( seed * 3.3 ) : 4.0 + 3.0 * fract( seed * 3.3 );
    float cuD = uG / bayD;
    float hD = pmbHash( vec2( floor( cuD ) + seed * 17.0, 3.0 ) );
    float dw = hangar > 0.5 ? 0.34 : ( hD > 0.5 ? 0.55 : 0.2 );
    float dh = hangar > 0.5 ? min( 4.6, hgt - 1.2 ) : ( hD > 0.5 ? min( 2.3, hgt - 0.35 ) : min( 2.05, hgt - 0.35 ) );
    float door = ( 1.0 - muret ) * step( hD, hangar > 0.5 ? 0.6 : 0.65 ) * pmbBox( fract( cuD ), 0.5 - dw * 0.5, 0.5 + dw * 0.5, wuG / bayD ) * pmbBox( y, -2.0, dh, wyG );
    float panels = 0.86 + 0.14 * mix( step( 0.5, fract( y / 0.55 ) ), 0.5, smoothstep( 0.1, 0.3, wyG / 0.55 ) );
    vec3 doorC = wallG * mix( vec3( 0.5 ), vec3( 0.9, 0.92, 0.95 ), fract( hD * 7.1 ) ) * panels;
    float ribbon = hangar * step( 0.45, fract( seed * 7.7 ) ) * pmbBox( y, hgt - 1.9, hgt - 1.0, wyG ) * pmbBox( fract( uG / 1.6 ), 0.05, 0.95, wuG / 1.6 );
    float small = ( 1.0 - hangar ) * ( 1.0 - muret ) * step( 0.78, hD ) * pmbBox( fract( cuD ), 0.06, 0.2, wuG / bayD ) * pmbBox( y, 1.1, 1.85, wyG );
    float winG = clamp( ribbon + small, 0.0, 1.0 ) * ( 1.0 - door );
    float farG = smoothstep( 0.12, 0.45, max( wuG / 1.6, wyG / 0.9 ) );
    vec3 insideG = vec3( 0.012 );
    if ( pmbJour > 0.0 ) {
      insideG = mix( insideG, vec3( 0.035, 0.035, 0.034 ), pmbJour );
      pmbGlassR0 = 0.08;
    }
    float winAvgG = hangar > 0.5 ? 0.05 : 0.01;
    vec3 nearG = mix( mix( wallG, doorC, door ), insideG, winG );
    diffuseColor.rgb = mix( nearG, wallG * ( 1.0 - winAvgG * 0.8 ), farG );
    // La nuit : une bande vitrée sur trois allumée (lumière froide d'atelier), les annexes rarement.
    float litG = step( hangar > 0.5 ? 0.66 : 0.85, pmbHash( vec2( floor( uG / 1.6 ) + seed * 9.0, 5.0 ) ) );
    vec3 tintG = vec3( 0.82, 0.9, 1.0 );
    pmbFacadeEmit = mix( winG * tintG * litG * 1.3, tintG * winAvgG * 0.3, farG );
    pmbGlass = winG * ( 1.0 - farG );
    pmbGlassFar = winAvgG * farG;
    roughnessFactor = mix( roughnessFactor, 0.14, pmbGlass );
    roughnessFactor = mix( roughnessFactor, 0.5, hangar * ( 1.0 - pmbGlass ) * ( 1.0 - door ) );
  } else if ( abs( nW.y ) < 0.6 ) {
    vec2 td = normalize( vec2( -nW.z, nW.x ) + vec2( 1e-4 ) );
    float u = dot( vPmbWorld.xz, td );
    // Édifice : hautes baies étroites (vitraux), pierre, ni volets ni balcons.
    float edifice = step( 3.5, genre );
    float storey = edifice > 0.5 ? 6.0 : ( fam < 0.5 ? 2.8 : ( fam < 1.5 ? 3.0 : 3.4 ) );
    float ground = edifice > 0.5 ? 6.0 : ( fam < 0.5 ? 2.8 : ( fam < 1.5 ? 4.0 : 4.6 ) );
    // Répartir les niveaux dans la hauteur réelle du pan. Les maisons basses
    // ont une seule rangée de baies et les tours gardent un acrotère libre.
    bool boutique = edifice < 0.5 && hgt >= 3.8 && hgt < 5.65;
    if (edifice < 0.5) {
      if (hgt < 5.65) ground = hgt;
      float disponible = hgt-ground-0.45;
      if (disponible > 0.0) storey = disponible / max(1.0,floor(disponible/storey + 0.5));
    }
    float bay = ( edifice > 0.5 ? 3.6 : ( fam < 0.5 ? 3.3 : ( fam < 1.5 ? 2.8 : 1.9 ) ) ) * ( 0.9 + 0.25 * fract( seed * 3.17 ) );
    float isGround = step( y, ground );
    float lvl = isGround > 0.5 ? 0.0 : 1.0 + floor( ( y - ground ) / storey );
    float fy = isGround > 0.5 ? y / ground : fract( ( y - ground ) / storey );
    float cu = u / bay;
    float cx = floor( cu );
    float fx = fract( cu );
    float wu = max( length( vec2( dFdx( cu ), dFdy( cu ) ) ), 1e-4 );
    float wv = max( length( vec2( dFdx( y ), dFdy( y ) ) ) / ( isGround > 0.5 ? ground : storey ), 1e-4 );
    // Au loin, une case fait moins de quelques pixels : le dessin s'efface vers sa moyenne.
    float far = smoothstep( 0.12, 0.45, max( wu, wv ) );
    float h1 = pmbHash( vec2( cx + seed * 31.0, lvl * 7.0 + seed * 13.0 ) );
    float h2 = pmbHash( vec2( cx * 1.7 + 3.1 + seed, lvl * 2.3 + seed * 5.0 ) );
    float x0 = edifice > 0.5 ? 0.4 : ( fam < 0.5 ? 0.33 : ( fam < 1.5 ? 0.26 : 0.06 ) );
    float y0 = edifice > 0.5 ? 0.25 : ( fam < 0.5 ? 0.3 : ( fam < 1.5 ? 0.24 : 0.1 ) );
    float y1 = edifice > 0.5 ? 0.85 : ( fam < 0.5 ? 0.78 : ( fam < 1.5 ? 0.8 : 0.92 ) );
    float shop = 0.0;
    if ( edifice > 0.5 ) {
      // Pas de vitrine ni de porte dessinée : des baies hautes à tous les niveaux.
    } else if ( isGround > 0.5 && (fam > 0.5 || boutique) ) {
      // Rez-de-chaussée de ville : vitrines larges, une porte de temps en temps.
      bool door = h1 < 0.22;
      x0 = door ? 0.36 : 0.08;
      y0 = door ? 0.0 : 0.12;
      y1 = min(door ? 0.62 : 0.72, boutique ? 2.79 / ground : 1.0);
      shop = 1.0;
    } else if ( isGround > 0.5 && h1 < 0.18 ) {
      // Porte de maison.
      x0 = 0.36;
      y0 = 0.0;
    }
    float inX = pmbBox( fx, x0, 1.0 - x0, wu );
    float inY = pmbBox( fy, y0, y1, wv );
    float topBand = smoothstep( hgt - 0.55, hgt - 0.45, y );
    float win = inX * inY * ( 1.0 - topBand ) * ( 1.0 - step( hgt - 0.9, y ) * ( 1.0 - isGround ) );
    // Encadrement plus clair autour de la baie (immeubles, maisons), corniche en haut, bandeau
    // au-dessus du rez-de-chaussée.
    float frame = clamp( pmbBox( fx, x0 - 0.06, 1.0 - x0 + 0.06, wu ) * pmbBox( fy, y0 - 0.06, y1 + 0.05, wv ) - inX * inY, 0.0, 1.0 ) * step( fam, 1.5 );
    float cornice = topBand + pmbBox( y, ground - 0.25, ground, wv * storey ) * step( 0.5, fam );
    // Volets des maisons, de chaque côté de la fenêtre ; certains fermés.
    float shutter = 0.0;
    vec3 shutterTint = h2 < 0.33 ? vec3( 0.25, 0.4, 0.3 ) : ( h2 < 0.66 ? vec3( 0.45, 0.3, 0.2 ) : vec3( 0.5, 0.52, 0.55 ) );
    if ( edifice < 0.5 && !boutique && ( fam < 0.5 && isGround < 0.5 || fam < 0.5 && h1 >= 0.18 ) ) {
      shutter = ( pmbBox( fx, x0 - 0.17, x0, wu ) + pmbBox( fx, 1.0 - x0, 1.0 - x0 + 0.17, wu ) ) * inY;
      if ( h2 > 0.8 ) {
        shutter = max( shutter, win );
        win = 0.0;
      }
    }
    // Balcons des immeubles : une dalle sombre et un garde-corps sous la baie, un étage sur deux.
    float balcony = 0.0;
    if ( edifice < 0.5 && fam > 0.5 && fam < 1.5 && isGround < 0.5 && fract( seed * 5.7 ) > 0.4 && mod( lvl, 2.0 ) < 1.0 )
      balcony = pmbBox( fy, 0.0, 0.07, wv ) + 0.6 * pmbBox( fy, 0.07, 0.3, wv ) * mix( step( 0.5, fract( fx * 14.0 ) ), 0.5, smoothstep( 0.025, 0.06, wu ) ) * inX;
    vec3 wall = diffuseColor.rgb;
    wall = mix( wall, wall * 1.35, clamp( frame + cornice * 0.8, 0.0, 1.0 ) );
    wall = mix( wall, shutterTint * 0.35, clamp( shutter, 0.0, 1.0 ) );
    wall = mix( wall, wall * 0.35, clamp( balcony, 0.0, 1.0 ) );
    // Fenêtres allumées : teintes variées (chaude, neutre, froide, écran bleuté), stores baissés.
    float litP = shop > 0.5 ? 0.55 : ( fam < 0.5 ? 0.45 : ( fam < 1.5 ? 0.42 : 0.38 ) );
    float lit = step( 1.0 - litP, h1 );
    vec3 warm = mix( vec3( 1.0, 0.52, 0.2 ), vec3( 1.0, 0.82, 0.58 ), h2 );
    vec3 cool = vec3( 0.75, 0.85, 1.0 );
    vec3 tv = vec3( 0.25, 0.42, 1.0 ) * ( 0.65 + 0.35 * sin( pmbTime * ( 3.0 + h2 * 5.0 ) + h1 * 30.0 ) );
    vec3 tint = h2 > 0.9 ? tv : ( h2 > 0.72 ? cool : warm );
    if ( shop > 0.5 ) tint = h2 > 0.5 ? vec3( 1.0, 0.9, 0.75 ) : vec3( 0.8, 0.92, 1.0 );
    // Lames des stores : effacées dès qu'elles font moins de deux pixels (sinon elles grouillent).
    float blind = h2 > 0.45 && h2 < 0.62 ? 0.55 + 0.45 * mix( step( 0.5, fract( fy * 18.0 ) ), 0.5, smoothstep( 0.02, 0.05, wv ) ) : 1.0;
    float glow = lit * ( 0.8 + 1.6 * fract( h2 * 13.0 ) ) * blind * ( fam > 1.5 ? 0.9 : 1.0 );
    // Au loin : la moyenne (part des baies allumées), sans motif.
    vec3 inside = vec3( 0.012 );
    if ( pmbJour > 0.0 ) {
      // Plein jour : derrière le reflet du ciel, l'intérieur se devine : pièce sombre, voilage plus ou
      // moins tiré, store à demi baissé ; vitrines du rez-de-chaussée un peu plus claires.
      float wx = clamp( ( fx - x0 ) / max( 1.0 - 2.0 * x0, 0.05 ), 0.0, 1.0 );
      float wy = clamp( ( fy - y0 ) / max( y1 - y0, 0.05 ), 0.0, 1.0 );
      float h3 = fract( h1 * 7.13 + h2 * 3.71 );
      vec3 room = vec3( 0.028, 0.027, 0.026 ) * ( 0.6 + 0.9 * h2 ) + ( shop > 0.5 ? vec3( 0.05, 0.045, 0.04 ) : vec3( 0.0 ) );
      float sheer = h3 < 0.32 && fam < 1.5 ? step( wx, 0.35 + 0.65 * fract( h3 * 9.1 ) ) : 0.0;
      float blindDay = h3 > 0.8 ? step( 1.0 - ( 0.25 + 0.6 * fract( h3 * 5.3 ) ), wy ) * mix( 0.75 + 0.25 * step( 0.5, fract( wy * 22.0 ) ), 0.87, smoothstep( 0.02, 0.05, wv ) ) : 0.0;
      vec3 day = mix( room, vec3( 0.34, 0.33, 0.31 ) * ( 0.8 + 0.3 * h2 ), sheer );
      day = mix( day, vec3( 0.26, 0.24, 0.21 ), blindDay );
      inside = mix( inside, day, pmbJour );
      // Teinte et traitement du vitrage constants par immeuble. De légères différences
      // entre panneaux cassent le reflet uniforme sur les grandes façades vitrées.
      pmbGlassR0 = fam > 1.5 ? 0.17 + 0.18 * hs + 0.055 * h2 : ( shop > 0.5 ? 0.07 : 0.09 );
    }
    // Pièces en retrait. La baie est dans le plan du mur, le fond de la pièce
    // se décale en fonction du point de vue. Les montants restent fixes sur la vitre.
    vec3 eye = normalize( cameraPosition - vPmbWorld );
    vec2 shift = vec2( dot( eye.xz, td ), eye.y ) * ( 0.38 / max( 0.26, abs( dot( eye, nW ) ) ) );
    vec2 pane = vec2( fx - x0, fy - y0 ) / vec2( 1.0 - 2.0*x0, y1-y0 );
    vec2 back = pane - shift / vec2( bay * (1.0-2.0*x0), (isGround > 0.5 ? ground : storey) * (y1-y0) );
    float jamb = pmbBox( back.x, 0.0, 1.0, wu * 2.0 ) * pmbBox( back.y, 0.0, 1.0, wv * 2.0 );
    float edgeLight = smoothstep( 0.0, 0.19, min( pane.x, 1.0 - pane.x ) );
    float curtain = smoothstep( 0.0, 0.08, back.x - fract( h1 * 15.0 ) * 0.52 );
    float mullion = max( pmbBox( fx, 0.489, 0.511, wu ), pmbBox( fy, y1-0.125, y1-0.102, wv ) );
    float detail = 1.0 - smoothstep( 0.025, 0.15, max( wu, wv ) );
    float depth = mix( 0.12, 0.39 + 0.61 * curtain, jamb ) * (0.32 + 0.68 * edgeLight);
    depth *= 0.55 + 0.58 * smoothstep( 0.02, 0.84, pane.y );
    // Deux plans derrière la vitrine. Le présentoir se décale moins vite que
    // le fond de la boutique. Les montants, eux, restent solidaires du verre.
    vec3 vitrine = vec3(0.0);
    if ( shop > 0.5 ) {
      vec2 presentoir = mix(pane,back,0.42);
      float comptoir = 1.0-smoothstep(0.2+h2*0.17,0.24+h2*0.17,presentoir.y);
      float etagere = pmbBox(back.y,0.44,0.47,wv*1.6)+pmbBox(back.y,0.65,0.68,wv*1.6);
      float rayons = pmbBox(back.y,0.47,0.65,wv)*pmbBox(fract(back.x*6.0),0.14,0.8,wu*6.0);
      float spot = 1.0-smoothstep(0.02,0.12+wu,length(vec2(abs(back.x-0.5)-0.25,back.y-0.89)));
      float gorge = pmbBox(back.y,0.79,0.816,wv*1.6);
      depth *= (1.0-0.8*comptoir)*(1.0-0.82*etagere-0.51*rayons);
      vec3 ambre = vec3(1.0,0.63,0.32);
      vitrine = (ambre*(spot*2.5+0.12*etagere) + accent*gorge) * jamb * detail * (0.12+lit);
      tint = mix(tint,accent,0.52);
      inside += vec3(0.032,0.018,0.009)*comptoir*detail;
      // Menuiserie bronze autour des grandes baies.
      float cadre = pmbBox(fx,x0-0.018,1.018-x0,wu)*pmbBox(fy,y0-0.015,y1+0.015,wv)-inX*inY;
      wall = mix(wall,vec3(0.085,0.059,0.041),clamp(cadre+win*mullion,0.0,1.0)*detail);
    }
    glow *= mix( 0.39, depth, detail );
    inside *= mix( 1.0, 0.38 + depth, detail );
    win *= 1.0 - 0.92 * mullion * detail;
    // Ombre sous le linteau, assise de l'immeuble et joint entre étages.
    wall *= ( 0.67 + 0.33 * smoothstep( 0.0, 1.6, y ) ) *
            (1.0 - 0.37 * pmbBox( fy, 0.92, 0.993, wv ));
    // Ombre de contact sous les corniches et les stores. Le soleil direct
    // est déjà occulté par la géométrie dans la carte d'ombres du décor.
    float sousFace = boutique ? abs(y-3.18) : (isGround > 0.5 ? abs(y-(ground-0.85)) : (1.0-fy)*storey);
    float occlusion = 1.0 - 0.43*(1.0-smoothstep(0.0,1.06,sousFace))*(1.0-edifice);
    vec3 near = mix( wall, inside, win ) * occlusion;
    float winAvg = ( 1.0 - 2.0 * x0 ) * ( y1 - y0 );
    diffuseColor.rgb = mix( near, wall * ( 1.0 - winAvg * 0.8 ), far );
    pmbFacadeEmit = mix( win * (tint * glow + vitrine), vec3( 1.0, 0.68, 0.44 ) * litP * winAvg * 0.42, far );
    float ledge = hgt >= 8.5 ? (fam < 1.5 ? 3.18 : 3.6) : hgt - 0.32;
    float wash = max( 0.0, 1.0 - abs( y - ledge ) * 0.77 );
    pmbFacadeEmit += accent * wash * wash * 0.32 * (1.0 - win * 0.45) * (1.0 - edifice);
    // Le ciel bleuit le verre éteint. La lumière déborde sur les embrasures.
    pmbFacadeEmit += vec3( 0.016, 0.036, 0.076 ) * ( 0.24 + 0.76*fy ) * win * (1.0-lit);
    pmbFacadeEmit += tint * frame * glow * 0.18 * (1.0 - far);
    pmbGlass = win * ( 1.0 - far );
    pmbGlassFar = winAvg * far;
    roughnessFactor = mix( roughnessFactor, 0.14, pmbGlass );
  } else {
    // Toit-terrasse vu de dessous ou de dessus (rare) : rien de plus.
  }
  // Le grain du crépi ne déforme pas les reflets des baies.
  pmbSolN *= 1.0-pmbGlass;
}
#endif
${PIERRE_FRAGMENT}
${NEON_FRAGMENT}
#ifdef PMB_ROOF
{
  // Toits : en pente, tuiles (rangs et joints) ou ardoise ; plats, terrasse gravillonnée et acrotère.
  vec3 nW = normalize( vPmbNormal );
  vec2 q = vPmbWorld.xz;
  float px = length( fwidth( q ) );
  float fine = 1.0 - smoothstep( 0.04, 0.15, px );
  float hb = pmbHash( floor( q / 9.0 ) );
  if ( nW.y < 0.96 ) {
    vec3 tile = hb < 0.55 ? vec3( 0.55, 0.26, 0.17 ) : ( hb < 0.8 ? vec3( 0.3, 0.31, 0.34 ) : vec3( 0.42, 0.36, 0.3 ) );
    float row = fract( vPmbWorld.y * 3.2 );
    vec2 hd = normalize( vec2( -nW.z, nW.x ) + vec2( 1e-4 ) );
    float col = fract( dot( q, hd ) * 2.4 + floor( vPmbWorld.y * 3.2 ) * 0.5 );
    float joint = ( 1.0 - smoothstep( 0.0, 0.12, row ) + ( 1.0 - smoothstep( 0.0, 0.06, min( col, 1.0 - col ) ) ) * 0.6 ) * fine * ( 1.0 - smoothstep( 0.03, 0.08, px ) );
    #ifdef PMB_BALNEAIRE
    // Tôle ondulée : ondes dans le sens de la pente, une teinte par toit, coulures de sel.
    hb = fract( vPmbLot.x * 7.3 );
    tile = hb < 0.34 ? vec3( 0.5, 0.52, 0.52 ) : ( hb < 0.56 ? vec3( 0.36, 0.42, 0.38 ) : ( hb < 0.78 ? vec3( 0.42, 0.17, 0.12 ) : vec3( 0.2, 0.22, 0.25 ) ) );
    float onde = dot( q, hd ) * 9.0;
    tile *= mix( 1.0, 0.8 + 0.4 * abs( fract( onde ) - 0.5 ) * 2.0, 1.0 - smoothstep( 0.2, 0.6, fwidth( onde ) ) );
    joint = 0.0;
    #endif
    diffuseColor.rgb = tile * ( 1.0 - 0.45 * clamp( joint, 0.0, 1.0 ) ) * ( 0.85 + 0.3 * pmbNoise( q * 0.6 ) );
  } else {
    float g = pmbHash( floor( q * 6.0 ) );
    diffuseColor.rgb = vec3( 0.32, 0.31, 0.3 ) * ( 0.75 + 0.5 * mix( 0.5, g, fine ) );
  }
  ${MONTAGNE_TOIT}
  ${SOL_TOIT}
}
#endif
pmbGloss = clamp( 1.0 - roughnessFactor * 1.6, 0.0, 1.0 );
`;

const EMISSIVE_PATCH = /* glsl */ `
#include <emissivemap_fragment>
#ifdef PMB_EMIT
// Les ampoules chaudes utilisent le gain positif. Les tubes reprennent la
// couleur du verre, avec un peu de lumière dès le lever du soleil.
totalEmissiveRadiance += max(vPmbEmit,0.0) * pmbLampColor * 9.0 * pmbLampOn;
#ifdef USE_COLOR
totalEmissiveRadiance += max(-vPmbEmit,0.0) * vColor.rgb * (0.32 + 3.2*pmbLampOn);
#endif
#endif
#ifdef PMB_WINDOWS
// Réglettes des tunnels (bandes horizontales sous la voûte) : lumière chaude, franche.
totalEmissiveRadiance += vec3( 1.0, 0.72, 0.42 ) * 3.2 * step( 0.5, abs( normalize( vPmbNormal ).y ) );
#endif
totalEmissiveRadiance += pmbFacadeEmit * pmbGlow;
`;

const OUTPUT_PATCH = /* glsl */ `
{
  vec3 pW = vPmbWorld;
  vec3 pmbV = normalize( cameraPosition - pW );
  vec3 pmbNw = normalize( normalize( vPmbNormal ) + pmbSolN );
  float pmbF = 0.03 + 0.97 * pow( 1.0 - clamp( dot( pmbNw, pmbV ), 0.0, 1.0 ), 5.0 );
  vec3 pmbExtra = vec3( 0.0 );
  {
    // Phares du véhicule : diffus sur tout le décor, reflet sur le mouillé (vu de face, la traînée).
    float hShin = mix( 8.0, 260.0, pmbGloss );
    vec2 hl = pmbHeadLight( pW, pmbNw, pmbV, hShin );
    pmbExtra += pmbHeadColor * ( diffuseColor.rgb * hl.x * PMB_HEAD_DIFFUSE + hl.y * pmbF * PMB_HEAD_SPEC * ( 0.12 + 0.88 * max( pmbRainL, pmbWetA ) ) * ( 0.55 + 0.9 * pmbGrain ) );
  }
  #if defined( PMB_ROAD ) && defined( PMB_REFLECT )
  {
    // Réflexion diffuse du ciel derrière les reliefs. Même sans miroir planaire,
    // les creux mouillés prennent le bleu de la voûte, les joints restent sombres.
    float satine = ( 0.17 + pmbWetA * ( 0.32 + pmbF ) ) * ( 0.68 + pmbGrain * 0.48 + 0.42 * pmbPuddle );
    pmbExtra += vec3( 0.018, 0.032, 0.064 ) * satine * pmbMoonKeep * ( 1.0 - pmbJour );
  }
  #endif
  #ifdef PMB_LAMPS
  {
    float shin = mix( 12.0, 340.0, pmbGloss );
    // Au sec, l'enrobé ne renvoie qu'une lueur étalée ; le reflet net des lampes vient avec l'eau.
    #ifdef PMB_WET
    float specWet = 0.18 + 0.82 * pmbWetA;
    #else
    float specWet = 1.0;
    #endif
    float eclat = pmbF * shin * 0.012 * PMB_LAMP_SPEC * specWet;
    float nv = dot( pmbNw, pmbV );
    float diffus = 0.0;
    float reflet = 0.0;
    for ( int i = 0; i < ${MAX_LAMPS}; i ++ ) {
      if ( i >= pmbLampCount ) break;
      vec3 Lv = pmbLamps[ i ] - pW;
      float d2 = dot( Lv, Lv );
      float att = 64.0 / max( d2, 16.0 );
      // Hors du faisceau (il éclaire vers le bas) et trop loin pour un reflet qui se voie : la plupart des lampes d'un mur.
      if ( eclat * att < ${LAMPE_INVISIBLE} && ( Lv.y < 0.0 || Lv.y * Lv.y < 0.1024 * d2 ) ) continue;
      vec2 w = pmbLampW[ i ];
      float il = inversesqrt( d2 );
      float nl = dot( pmbNw, Lv ) * il;
      float down = smoothstep( 0.32, 0.86, Lv.y * il );
      diffus += max( nl, 0.0 ) * att * down * w.y;
      // Demi-vecteur sans le normaliser : |L + V|² = 2 + 2 L.V.
      float nh = ( nl + nv ) * inversesqrt( max( 2.0 + 2.0 * dot( Lv, pmbV ) * il, 1e-4 ) );
      reflet += pow( max( nh, 0.0 ), shin ) * att * ( 0.3 + 0.7 * down ) * w.x;
    }
    pmbExtra += ( diffuseColor.rgb * ( diffus * PMB_LAMP_DIFFUSE ) + reflet * eclat ) * pmbLampColor;
    // Enseignes au néon proches : leur lumière colorée sur la chaussée et les murs, et son reflet.
    vec3 neonDiffus = vec3( 0.0 );
    vec3 neonReflet = vec3( 0.0 );
    for ( int i = 0; i < ${MAX_NEONS}; i ++ ) {
      if ( i >= pmbNeonCount ) break;
      vec3 Lv = pmbNeons[ i ] - pW;
      float d2 = dot( Lv, Lv );
      float il = inversesqrt( d2 );
      float nl = dot( pmbNw, Lv ) * il;
      vec3 force = pmbNeonColors[ i ] * ( 10.0 / max( d2, 3.0 ) * pmbNeonW[ i ] );
      float nh = ( nl + nv ) * inversesqrt( max( 2.0 + 2.0 * dot( Lv, pmbV ) * il, 1e-4 ) );
      neonDiffus += force * max( nl, 0.0 );
      neonReflet += force * pow( max( nh, 0.0 ), shin );
    }
    vec3 neon = diffuseColor.rgb * neonDiffus * ( PMB_LAMP_DIFFUSE * 0.6 ) + neonReflet * eclat;
    pmbExtra += neon;
  }
  #endif
  #ifdef PMB_RETRO
  {
    vec3 Lh = pmbHeadPos - pW;
    float dh2 = dot( Lh, Lh );
    vec3 Lhn = Lh * inversesqrt( dh2 );
    float cone = min( 1.0, pmbBeamShape( -Lhn ) * 1.6 );
    pmbExtra += pmbHeadColor * diffuseColor.rgb * pow( max( dot( Lhn, pmbV ), 0.0 ), 10.0 ) * cone * pmbHeadOn * PMB_RETRO / ( 1.0 + dh2 * 0.004 );
  }
  #endif
  #ifdef PMB_WATER
  {
    // Eau : rides animées, reflet du ciel calculé (l'horizon clair dessine les lacs sur la rive
    // sombre) et chemin de lune qui scintille.
    vec2 q = pW.xz;
    float t = pmbTime;
    // Au large, filtrer les rides plus petites que le pixel évite
    // le scintillement de la mer au ras de la route.
    float largeur = length(fwidth(q));
    float pres = 1.0-smoothstep(0.25,3.8,largeur);
    vec2 e = vec2( 0.6, 0.0 );
    #define PMB_RIPPLE( p ) ( pmbNoise( ( p ) * 0.3 + vec2( t * 0.07, t * 0.04 ) ) + 0.5 * pmbNoise( ( p ) * 1.3 - vec2( t * 0.13, -t * 0.09 ) ) + 0.25 * pres * pmbNoise( ( p ) * 4.1 + vec2( t * 0.3, t * 0.21 ) ) )
    float r0 = PMB_RIPPLE( q );
    float gx = PMB_RIPPLE( q + e.xy ) - r0;
    float gz = PMB_RIPPLE( q + e.yx ) - r0;
    float force = PMB_WATER*(0.39+0.61*pres);
    vec3 Nw = normalize( vec3( -gx * force, 1.0, -gz * force ) );
    vec3 R = reflect( -pmbV, Nw );
    R.y = abs( R.y );
    float Fw = 0.02 + 0.98 * pow( 1.0 - clamp( dot( Nw, pmbV ), 0.0, 1.0 ), 5.0 );
    vec3 reflet = pmbSky(R)*(Fw+0.26*(1.0-pmbJour));
    if (pmbVoiliers > 0) {
      // Projection courte des coques et des mâts depuis leurs amarres,
      // dans l'axe du regard. Les rides déforment le reflet, jamais la coque.
      vec2 axe = pmbV.xz / max(length(pmbV.xz),0.001);
      float coque = 0.0, matVoile = 0.0;
      for (int i=0; i<${MAX_VOILIERS}; i++) {
        if (i>=pmbVoiliers) break;
        vec2 d = q-pmbAmarres[i];
        float avant = dot(d,axe);
        float cote = abs(dot(d,vec2(-axe.y,axe.x))+gx*3.1+gz);
        float bande = smoothstep(-1.0,1.3,avant);
        coque = max(coque,bande*(1.0-smoothstep(2.6,6.0,cote))*(1.0-smoothstep(2.0,12.0,avant+5.0*gz)));
        matVoile = max(matVoile,bande*(1.0-smoothstep(0.08,0.42+largeur*0.1,cote))*(1.0-smoothstep(4.0,28.0,avant)));
      }
      reflet = mix(reflet,vec3(0.024,0.08,0.098)*(0.26+pmbJour),0.57*max(coque,matVoile));
    }
    #ifdef PMB_MIROIR
    if ( pmbMiroirEau > 0.0 ) {
      // Fleuve : la scène réfléchie par le miroir planaire. Le rayon, dévié par les rides, est lu
      // 120 m plus loin : exact quand le miroir est l'eau, approché quand c'est la chaussée mouillée.
      // Les quatre lectures étagées étirent les lumières en traînées.
      vec3 vu = vec3( 0.0 );
      float poids = 0.0;
      for ( int i = 0; i < 4; i ++ ) {
        float k = float( i ) - 1.5;
        vec3 Ri = normalize( R + vec3( 0.0, k * 0.055 * ( 0.4 + pres ), 0.0 ) );
        Ri.y = max( Ri.y, 0.012 );
        vec4 rc = pmbReflectionMatrix * vec4( pW + Ri * 120.0, 1.0 );
        if ( rc.w <= 0.0 ) continue;
        vec2 ruv = rc.xy / rc.w;
        vec2 bord = smoothstep( vec2( 0.0 ), vec2( 0.06 ), ruv ) * ( 1.0 - smoothstep( vec2( 0.94 ), vec2( 1.0 ), ruv ) );
        float p = bord.x * bord.y;
        ruv = clamp( ruv, 0.002, 0.998 );
        vu += p * mix( texture2D( pmbReflectionBlur, ruv ).rgb, texture2D( pmbReflection, ruv ).rgb, 0.35 );
        poids += p;
      }
      float part = min( 1.0, poids * 0.5 ) * pmbMiroirEau;
      reflet = mix( reflet, vu / max( poids, 1e-3 ) * min( 1.0, Fw + 0.12 + 0.2 * ( 1.0 - pmbJour ) ) * mix( 1.35, 1.0, pmbJour ), part );
      // Eau verte et profonde le jour, noire la nuit.
      reflet += vec3( 0.02, 0.034, 0.026 ) * pmbJour * ( 1.0 - Fw );
    }
    #endif
    ${HOULE_REFLET}
    pmbExtra += reflet;
  }
  #endif
  #ifdef PMB_REFLECT
  if ( pmbReflectionStrength > 0.0 ) {
    // Reflet planaire, sous la pluie seulement : cassé par le grain de l'enrobé et les zones plus
    // sèches, net dans les flaques.
    vec4 rc = pmbReflectionMatrix * vec4( pW, 1.0 );
    vec2 ruv = clamp( rc.xy / max( rc.w, 1e-4 ), 0.001, 0.999 );
    // Pellicule d'eau sur le granulat. La perturbation verticale étire les
    // sources en traînées brisées. Les flaques calmes gardent les contours.
    vec2 wave = vec2(pmbGrain - 0.5,pmbSolLow - 0.5) + pmbSolN.xz * 0.48;
    ruv = clamp( ruv + wave * vec2(0.006,0.032) * (1.0-0.8*pmbPuddle),0.002,0.998 );
    vec3 sharpR = texture2D( pmbReflection, ruv ).rgb;
    vec3 blurR = texture2D( pmbReflectionBlur, ruv ).rgb;
    float fade = 1.0 - smoothstep( 50.0, 140.0, length( cameraPosition - pW ) );
    float broken = mix( 0.45 + 0.9 * pmbGrain * pmbGrain, 1.0, pmbPuddle );
    pmbExtra += mix( blurR, sharpR, 0.29 + 0.56 * pmbPuddle ) * pmbF * pmbReflectionStrength * pmbWetA * broken * ( 0.25 + 0.75 * pmbGloss ) * fade;
  }
  #endif
  #if defined( PMB_ROAD ) && defined( PMB_REFLECT )
  if ( pmbHumide > 0.0 ) {
    // Plaques humides ou lustrées : le ciel, à l'angle rasant (sans reflet planaire, réservé à la pluie).
    // La voûte seule : la lune ou le soleil de pmbSky y ferait une tache blanche ronde, même à l'ombre.
    vec3 voute = mix( pmbSkyHorizon, pmbSkyZenith, smoothstep( 0.0, 0.45, abs( reflect( -pmbV, pmbNw ).y ) ) );
    pmbExtra += voute * pmbF * pmbHumide * ( 0.5 + 0.5 * pmbGrain ) * pmbMoonKeep * 0.8;
  }
  #endif
  #ifdef PMB_SKY
  {
    // Ciel réfléchi calculé (le décor ne prend pas la sonde) : vitres, métal des glissières.
    vec3 R = reflect( -pmbV, pmbNw );
    R.y = abs( R.y );
    vec3 sky = pmbSky( R );
    // De jour, l'acier galvanisé (glissières, mâts) renvoie un ciel terni, pas un miroir bleu.
    if ( pmbJour > 0.0 ) sky = mix( sky, vec3( dot( sky, vec3( 0.3, 0.59, 0.11 ) ) ), 0.6 * pmbJour ) * ( 1.0 - 0.35 * pmbJour );
    pmbExtra += sky * mix( pmbF, 1.0, PMB_SKY_METAL ) * PMB_SKY * mix( 0.6, 1.0, pmbGloss );
  }
  #endif
  #if defined( PMB_FACADE ) || defined( PMB_PIERRE )
  {
    vec3 R = reflect( -pmbV, pmbNw );
    R.y = abs( R.y );
    pmbExtra += pmbSky( R ) * pmbF * pmbGlass * 0.9;
    if ( pmbJour > 0.0 ) {
      // Plein jour : les vitres renvoient le ciel même vues de face (double vitrage, verre réfléchissant
      // des tours, à peine teinté) ; au loin, la moyenne des baies.
      float tour = step( 0.15, pmbGlassR0 );
      float haut = smoothstep( 0.0, 0.32, R.y );
      vec3 sky = pmbSky( R ) * mix( vec3( 1.0 ), vec3( 0.4, 0.78, 1.0 ), tour );
      // Vu d'en bas, le verre des étages hauts reçoit le ciel. Plus bas, les
      // bâtiments voisins masquent une partie de la voûte, surtout au ras du sol.
      sky *= mix( 0.32, 1.18, haut );
      pmbExtra += sky * pmbJour * ( max( pmbF, pmbGlassR0 ) - pmbF ) * pmbGlass * 0.9;
      pmbExtra += mix( pmbSkyHorizon, pmbSkyZenith, 0.35 ) * pmbJour * pmbGlassFar * 0.12;
    }
  }
  #endif
  #ifdef PMB_SNOW
  // Neige : la lumière des lampes et des phares prend davantage sur le blanc.
  pmbExtra *= 1.0 + 0.15 * pmbSnowCover;
  #endif
  outgoingLight += pmbExtra;
  #ifdef PMB_QUAI
  if (vPmbQuai.y > 0.0) {
    vec2 banc = abs(vec2(vPmbQuai.z,vPmbQuai.y-9.3));
    vec2 pot = abs(vec2(vPmbQuai.z+1.94,vPmbQuai.y-9.36));
    float bac = length(max(vec2(0.0),pot-vec2(0.42,0.39)));
    float pied = length(vec2(abs(banc.x-0.88),max(0.0,banc.y-0.17)));
    float assise = length(max(vec2(0.0),banc-vec2(0.91,0.18)));
    outgoingLight *= 0.54+0.46*pmbJour;
    outgoingLight *= (0.32+0.68*smoothstep(0.0,0.39,min(bac,pied))) *
                     (0.58+0.42*smoothstep(0.0,0.54,assise));
  }
  #endif
  #ifdef PMB_REBOND
  // Au pied des commerces, le mur masque progressivement la lumière du ciel.
  // Les bandes sous les auvents éclairent la pierre, même en dehors de la
  // liste des six enseignes proches. Garder les reliefs et les joints.
  float pied = vPmbRebond.a * vPmbRebond.a;
  outgoingLight *= 1.0 - 0.62 * pied * (0.32 + 0.68*pied);
  outgoingLight += vPmbRebond.rgb * pmbGlow * (0.055 + 0.4*diffuseColor.rgb) * (0.48 + 0.52*pied);
  #ifdef PMB_GAZON
  outgoingLight += vPmbRebond.rgb * pmbGlow * diffuseColor.rgb * 2.6;
  #endif
  #endif
  #if defined( PMB_ROAD ) && defined( PMB_REFLECT )
  // La caisse occulte le ciel sous le châssis, y compris sans miroir planaire.
  vec3 rel = pW - pmbHeadPos;
  if ( dot( rel, rel ) < 64.0 ) {
    vec2 local = vec2( dot( rel, pmbHeadDir ) + pmbDemiCaisse.x - 0.08, dot( rel, pmbHeadRight ) );
    vec2 d = abs( local ) - pmbDemiCaisse + 0.22;
    float ombre = 1.0 - smoothstep( 0.0, 0.94, length( max( d, 0.0 ) ) );
    // L'ombre se resserre au point de contact et s'efface devant les feux.
    float coeur = 1.0 - smoothstep( 0.04, 0.45, length( max( d, 0.0 ) ) );
    outgoingLight *= ( 1.0 - (0.78 - 0.41 * pmbJour) * ombre ) * (1.0 - (0.86 - 0.26 * pmbJour) * coeur);
  }
  #endif
  #ifdef PMB_FOLIAGE
  // Les palmes fines laissent passer une part du soleil en contre-jour.
  if (vPmbBranch.x >= 4.0 && vPmbBranch.x <= 5.0) {
    float contre = max(0.0,dot(normalize(vPmbWorld-cameraPosition),pmbMoonDir));
    float bout = smoothstep(4.0,4.87,vPmbBranch.x);
    vec3 seve = mix(vec3(0.011,0.034,0.006),vec3(0.069,0.112,0.017),bout);
    outgoingLight += seve*pmbMoonColor*(0.09+0.62*pow(contre,4.0))*pmbLeaf*pmbJour;
  }
  // La lumière diffuse du ciel éclaire les pointes des branches.
  outgoingLight += vec3( 0.007,0.015,0.025 ) * (1.0-pmbJour) * pmbLeaf *
                   smoothstep( 0.0, 7.0, vPmbTree.z ) * ( 1.0 - vPmbTrunk );
  #endif
  // Éblouissement borné : le reflet des phares sur le mouillé, vu de face, ne doit pas saturer
  // toute l'image (le bloom l'étalerait) ; une valeur invalide retombe au noir.
  #if defined(PMB_FOLIAGE) || (defined(PMB_RETRO) && defined(PMB_SKY))
  // La tôle et le feuillage réfléchissent les phares sans prendre le
  // blanc d’une lampe. Compression continue, teinte du reflet conservée.
  float pic = max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
  float seuil = mix(0.26,1.8,pmbJour);
  float excedent = max(0.0,pic-seuil);
  outgoingLight *= (seuil+excedent/(1.0+2.6*excedent))/(seuil+excedent);
  #endif
  #ifdef PMB_PIERRE
  ${PIERRE_LUMIERE}
  #endif
  #ifdef PMB_PALMES
  ${PALMES_NUIT}
  #endif
  outgoingLight = clamp( outgoingLight, 0.0, PMB_GLARE_MAX );
  if ( any( isnan( outgoingLight ) ) ) outgoingLight = vec3( 0.0 );
}
#include <opaque_fragment>
`;

// Brume : celle de three (FogExp2, l'horizon), puis la brume au sol (BRUME).
const FOG_PATCH = /* glsl */ `
#ifdef USE_FOG
{
  #ifdef PMB_LOINTAIN
  // Repère : visible de plus loin que le reste, sa brume est étirée à sa portée.
  float portee = vFogDepth * pmbPortee;
  float fogFactor = 1.0 - exp( - fogDensity * fogDensity * portee * portee );
  #elif defined( FOG_EXP2 )
  float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
  float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  vec3 horizon = fogColor;
  #if defined(PMB_SOL_TERRAIN) || defined(PMB_FOLIAGE)
    // La forêt lointaine se fond dans le versant, sans dessiner la
    // limite blanche de la fenêtre de tronçons devant la montagne.
    float clair = pmbJour * (1.0 - max(pmbRain, pmbSnow));
    #ifdef PMB_ARIDE
    horizon *= mix(vec3(1.0), vec3(0.72, 0.56, 0.47), clair * smoothstep(0.08, 0.8, fogFactor));
    #elif defined( PMB_GRES )
    horizon *= mix(vec3(1.0), vec3(0.6, 0.58, 0.36), clair * smoothstep(0.08, 0.8, fogFactor));
    #elif defined( PMB_AUTOMNE )
    horizon *= mix(vec3(1.0), vec3(0.54, 0.5, 0.42), clair * smoothstep(0.08, 0.8, fogFactor));
    #else
    horizon *= mix(vec3(1.0), vec3(0.35, 0.53, 0.36), clair * smoothstep(0.08, 0.8, fogFactor));
    #endif
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, horizon, fogFactor );
  vec4 mist = pmbBrume( vPmbWorld, pmbMoonDir, pmbSkyHorizon, pmbSkyZenith, pmbTime );
  #ifdef PMB_HOULE
  // Horizon net : la mer garde sa ligne sous le ciel.
  mist.a *= 0.3;
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, mist.rgb, mist.a * ( 1.0 - fogFactor ) );
}
#endif
`;

export interface NightPatch {
  lamps?: { diffuse: number; spec: number };
  wet?: { rough: number };
  reflect?: boolean;
  retro?: number;
  windows?: boolean;
  emit?: boolean;
  /** Dallage du port, UV métriques. */
  quai?: boolean;
  mat?: boolean;
  /** Enrobé de la chaussée (grain procédural). */
  grain?: boolean;
  /** Eau : force des rides du reflet calculé. */
  water?: number;
  /** Part des phares : diffus et reflet (1 par défaut). */
  head?: { diffuse: number; spec: number };
  /** Attribut `pmbRoad` (abscisse, écart à l'axe, part au sec, demi-largeur) posé au chargement du tronçon. */
  road?: boolean;
  /** Façades dessinées (attribut `pmbFacade` : pied, sommet, graine du bâtiment). */
  facade?: boolean;
  /** Océan à houle et à rouleaux (houle.ts) ; `large` : la mer jusqu'à l'horizon. */
  houle?: 'rivage' | 'large';
  /** Côte de grès (src/data/climats.ts) : falaises ocre en bancs, sable au ras de l'eau (niveau de la mer, m), herbe rase. */
  gres?: number;
  /** Plateau de montagne (montagne.ts) : bâti, prés, grève, feuillages. */
  montagne?: boolean;
  /** Bâti de pierre et de fer (pierre.ts) ; ajoure : panneaux à claire-voie. */
  pierre?: boolean;
  /** Palmiers éclairés d'en bas, la nuit (deco.ts). */
  palmes?: boolean;
  /** Petits hôtels pastel et barres à balcons (deco.ts). */
  deco?: boolean;
  ajoure?: boolean;
  /** Eau d'un fleuve : le miroir planaire remplace le ciel calculé. */
  miroir?: boolean;
  /** Repère vu de loin : part de la distance que compte la brume. */
  portee?: number;
  /** Toits : tuiles, ardoise ou terrasse. */
  roof?: boolean;
  /** Neige : orientation (composante verticale de la normale) à partir de laquelle la face blanchit. */
  snow?: number;
  /** Marquage : largeur de la bande (m), pour l'effacer quand elle devient plus fine qu'un pixel. */
  mark?: number;
  /** Accotement herbeux : touffes et terre nue par plaques. */
  grass?: boolean;
  ouvrage?: boolean;
  /** Ciel réfléchi calculé : force, et part métallique (1 : reflet teinté plein, sans Fresnel). */
  sky?: { gain: number; metal: number };
  /** Textures du sol et du bâti (sol.ts) : enrobé, marquage, bas-côté, terrain, façade. */
  sol?: SolUse;
  /** Éclairage calculé par sommet du trottoir et du terrain lors de la fabrication. */
  rebond?: boolean;
  /** Herbe sous projecteurs (route.pelouses). */
  gazon?: boolean;
  /** Arbres et palmiers (attribut `pmbTrunk`) : teinte par arbre, touffes et écorce, de jour. */
  foliage?: boolean;
  /** Planche de vraies feuilles (feuillage.ts) pour les houppiers à UV négatifs. */
  planche?: PlancheId;
  /** Pays sec (src/data/climats.ts) : sable et roche rouge, plantes sans fleurs, horizon de poussière. */
  aride?: boolean;
  /** Forêt d'automne (src/data/climats.ts) : houppiers ronds d'or et de rouge entre les pins. */
  automne?: boolean;
  /** Chaussée dallée de pierre au lieu d'enrobé. */
  dalles?: boolean;
  /** Arbres sans feuilles (hiver.ts). */
  hiver?: boolean;
  /** Portions de chaussée pavées, [début, fin] en mètres (hiver.ts). */
  paves?: ReadonlyArray<readonly [number, number]>;
  /** Portions de chaussée dallées de granit, [début, fin] en mètres (rails.ts). */
  dallage?: ReadonlyArray<readonly [number, number]>;
  /** Portions de chaussée à rails de tramway, [début, fin] en mètres (rails.ts). */
  rails?: ReadonlyArray<readonly [number, number]>;
  /** Pavés en rangs cernés de bandes claires, au lieu de petits pavés en diagonale (sol.ts). */
  rangs?: boolean;
  /** Marquage : la ligne d'axe est jaune, les rives restent blanches. */
  axeJaune?: boolean;
  /** Façades : devantures et planches d'un village de bois (genres 11 et 12, abri.ts). */
  bois?: boolean;
  /** Maisons de bord de mer : planches peintes de clair, toits de tôle ondulée. */
  balneaire?: boolean;
  /** Enseignes, écrans et viaducs d'une ville de néons (villeNeon.ts). */
  neon?: boolean;
  /** Façades : grande ville d'Asie, lots étroits et étages vitrés (villeNeon.ts). */
  villeNeon?: boolean;
  /** Piste fermée (circuit.ts) : vibreurs et dégagements de l'accotement, tribunes et grillages du rôle « neon ». */
  piste?: boolean;
  /** Port de commerce (docks.ts) : définitions du sol de béton, ou des volumes du rôle « neon ». */
  port?: Record<string, string>;
}

/**
 * Feuillage de jour : la normale bouge par touffes (la lumière du soleil s'y casse au lieu de peindre
 * chaque facette du cône d'un seul ton) ; ajouté à la normale de three (repère de la vue).
 */
const FOLIAGE_NORMAL = /* glsl */ `
#ifdef PMB_FOLIAGE
${BOUQUET_NORMAL}if ( vPmbTrunk < 0.5 ) {
  vec3 pmbFw = vPmbWorld * 1.7;
  vec3 pmbFd = vec3( pmbNoise( pmbFw.xy ) - 0.5, pmbNoise( pmbFw.yz + 3.1 ) - 0.5, pmbNoise( pmbFw.zx + 7.3 ) - 0.5 );
  // Normale de la masse de feuillage, indépendante de la face qui porte le dessin.
  vec3 dir = vec3( vPmbWorld.x - vPmbTree.x, 0.58, vPmbWorld.z - vPmbTree.y );
  vec3 mass = normalize( dir ) + pmbFd * 0.95;
  normal = normalize( normal * (vPmbBranch.x < 1.5 ? 0.06 : 0.32) + ( viewMatrix * vec4( mass, 0.0 ) ).xyz );
}
#endif
`;

const fixed = (value: number) => value.toFixed(4);

/**
 * Début de l'éclairage de three, la lune et le ciel masqués sous les tunnels (pmbMoonKeep) ; de jour, le
 * soleil masqué par l'ombre du décor (pmbSunLight : la seule lumière directionnelle est l'astre).
 */
const LIGHTS_BEGIN = `float pmbSunVis = pmbSunLight( vPmbWorld + normalize( vPmbNormal ) * 0.14 );\n${BOUQUET_SOLEIL}\n${ShaderChunk.lights_fragment_begin}`
  .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= pmbMoonKeep * pmbSunVis;')
  .replace('irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );', 'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal ) * pmbMoonKeep;');

/** Pose les ajouts de nuit sur une matière standard (une clé de programme par combinaison). */
export function patchNight<T extends MeshStandardMaterial>(material: T, uniforms: NightUniforms, patch: NightPatch): T {
  const defines: Record<string, string> = {};
  if (patch.lamps) {
    defines.PMB_LAMPS = '';
    defines.PMB_LAMP_DIFFUSE = fixed(patch.lamps.diffuse);
    defines.PMB_LAMP_SPEC = fixed(patch.lamps.spec);
  }
  if (patch.wet) {
    defines.PMB_WET = '';
    defines.PMB_WET_ROUGH = fixed(patch.wet.rough);
  }
  // Reflet direct des vraies lumières (phares surtout) atténué sur le mouillé et borné partout : vus
  // de face et en rasant, les phares feraient sinon un éblouissement qui blanchit le bas de l'image.
  // Les reflets des lampadaires (calculés plus bas) et le reflet planaire restent entiers.
  // Aucun sur les feuillages de montagne : à contre-lune, il plaquait un gris uni sur les houppiers.
  defines.PMB_DIRECT_SPEC = patch.wet ? '0.25' : patch.foliage && patch.montagne ? '0.0' : '1.0';
  if (patch.reflect) defines.PMB_REFLECT = '';
  if (patch.retro !== undefined) defines.PMB_RETRO = fixed(patch.retro);
  if (patch.windows) defines.PMB_WINDOWS = '';
  if (patch.emit) defines.PMB_EMIT = '';
  if (patch.quai) defines.PMB_QUAI = '';
  if (patch.mat) defines.PMB_MAT = '';
  if (patch.grain) defines.PMB_GRAIN = '';
  if (patch.water !== undefined) defines.PMB_WATER = fixed(patch.water);
  if (patch.road) defines.PMB_ROAD = '';
  if (patch.facade) defines.PMB_FACADE = '';
  if (patch.roof) defines.PMB_ROOF = '';
  if (patch.pierre) defines.PMB_PIERRE = '';
  if (patch.deco) defines.PMB_DECO = '';
  if (patch.ajoure) defines.PMB_AJOURE = '';
  if (patch.miroir) defines.PMB_MIROIR = '';
  if (patch.houle) defines.PMB_HOULE = '';
  if (patch.houle === 'large') defines.PMB_LARGE = '';
  if (patch.gres !== undefined) defines.PMB_GRES = `( ${fixed(patch.gres)} )`;
  if (patch.montagne) defines.PMB_MONTAGNE = '';
  if (patch.portee !== undefined) defines.PMB_LOINTAIN = '';
  if (patch.ouvrage) defines.PMB_OUVRAGE = '';
  if (patch.grass) defines.PMB_GRASS = '';
  if (patch.foliage) defines.PMB_FOLIAGE = '';
  if (patch.planche) defines.PMB_BOUQUET = `${PLANCHES[patch.planche]}`;
  if (patch.palmes) defines.PMB_PALMES = '';
  if (patch.aride) defines.PMB_ARIDE = '';
  if (patch.automne) defines.PMB_AUTOMNE = '';
  // Dalles partout, ou sur les seules portions pavées (blondes : la place d'une ville).
  if (patch.dalles) defines.PMB_DALLES = patch.paves?.length ? conditionPaves(patch.paves) : 'true';
  if (patch.dalles && patch.paves?.length) defines.PMB_DALLES_BLONDES = '';
  if (patch.hiver) defines.PMB_HIVER = '';
  if (patch.paves?.length && !patch.dalles) defines[patch.rangs ? 'PMB_RANGS' : 'PMB_PAVES'] = conditionPaves(patch.paves);
  if (patch.rails?.length) defines.PMB_RAILS = conditionPaves(patch.rails);
  if (patch.dallage?.length || patch.rails?.length) defines.PMB_DALLAGE = conditionPaves([...(patch.dallage ?? []), ...(patch.rails ?? [])]);
  if (patch.axeJaune) defines.PMB_AXE_JAUNE = '';
  if (patch.bois) defines.PMB_BOIS = '';
  if (patch.balneaire) defines.PMB_BALNEAIRE = '';
  if (patch.neon) defines.PMB_NEON = '';
  if (patch.villeNeon) defines.PMB_VILLE_NEON = '';
  if (patch.piste) defines[patch.neon ? 'PMB_PISTE' : patch.grass ? 'PMB_PISTE_BORD' : 'PMB_LISSE'] = '';
  if (patch.port) Object.assign(defines, patch.port);
  if (patch.snow !== undefined) defines.PMB_SNOW = fixed(patch.snow);
  if (patch.mark !== undefined) defines.PMB_MARK = fixed(patch.mark);
  if (patch.sky) {
    defines.PMB_SKY = fixed(patch.sky.gain);
    defines.PMB_SKY_METAL = fixed(patch.sky.metal);
  }
  if (patch.rebond) defines.PMB_REBOND = '';
  if (patch.gazon) defines.PMB_GAZON = '';
  if (patch.sol) Object.assign(defines, solDefines(patch.sol));
  defines.PMB_HEAD_DIFFUSE = fixed(patch.head?.diffuse ?? 1);
  defines.PMB_HEAD_SPEC = fixed(patch.head?.spec ?? 1);
  material.defines = { ...material.defines, ...defines };
  const key = `pmb-nuit:${Object.entries(defines)
    .map(([k, v]) => `${k}=${v}`)
    .join(',')}`;
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms, SOL_UNIFORMS, patch.neon ? NEON_UNIFORMS : null, patch.planche ? FEUILLAGE_UNIFORMS : null, patch.portee === undefined ? null : { pmbPortee: { value: patch.portee } });
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace('#include <project_vertex>', VERTEX_BODY);
    shader.fragmentShader =
      FRAGMENT_HEAD +
      shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', ROUGHNESS_PATCH)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${SOL_NORMAL}\n${PORT_NORMAL}\n${HOULE_NORMAL}\n${FOLIAGE_NORMAL}`)
        .replace('#include <lights_fragment_begin>', LIGHTS_BEGIN)
        .replace('#include <emissivemap_fragment>', EMISSIVE_PATCH)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + HEADLIGHT_PATCH)
        .replace('#include <opaque_fragment>', OUTPUT_PATCH)
        .replace('#include <fog_fragment>', FOG_PATCH);
  };
  return material;
}

/**
 * Réglage de chaque rôle : teinte de nuit, rugosité, métal, ajouts. Données, pas de code. La chaussée
 * prend peu de la sonde (faite pour la caisse : elle y verrait la bande d'horizon en miroir) ; son
 * reflet vient du reflet planaire.
 */
interface RoleLook {
  color: string;
  roughness: number;
  metalness?: number;
  envMapIntensity?: number;
  patch: NightPatch;
  /** Hors du reflet planaire (la chaussée ne se reflète pas en elle-même). */
  noMirror?: boolean;
  /** Posé sur une autre face (marquage sur la chaussée) : tiré vers la caméra, il ne s'y bat jamais. */
  decal?: boolean;
}

export const ROLE_LOOKS: Readonly<Record<MapMaterialRole, RoleLook>> = {
  // Enrobé granuleux au sec, lustré ou à peine humide par plaques (pmbHumide) ; l'eau le rend brillant.
  chaussee: { color: '#2c2d31', roughness: 0.8, envMapIntensity: 0, patch: { lamps: { diffuse: 1.9, spec: 6 }, wet: { rough: 0.1 }, reflect: true, grain: true, road: true, head: { diffuse: 1, spec: 0.3 } }, noMirror: true },
  voie: { color: '#28292d', roughness: 0.82, envMapIntensity: 0, patch: { lamps: { diffuse: 1.9, spec: 2.4 }, wet: { rough: 0.2 }, reflect: true, grain: true, road: true, head: { diffuse: 1, spec: 0.3 } }, noMirror: true },
  marquage: { color: '#bdbbb3', roughness: 0.6, envMapIntensity: 0, patch: { lamps: { diffuse: 1.6, spec: 1.6 }, wet: { rough: 0.25 }, reflect: true, retro: 10, road: true, mark: 0.13 }, noMirror: true, decal: true },
  accotement: { color: '#24211d', roughness: 0.92, envMapIntensity: 0, patch: { lamps: { diffuse: 7, spec: 0.3 }, wet: { rough: 0.5 }, road: true, grass: true, snow: 0.55, head: { diffuse: 0.7, spec: 0.3 } }, noMirror: true },
  terrain: { color: '#26301f', roughness: 1, envMapIntensity: 0, patch: { lamps: { diffuse: 6, spec: 0 }, snow: 0.5, head: { diffuse: 0.6, spec: 0 } }, noMirror: true },
  eau: { color: '#010207', roughness: 0.05, envMapIntensity: 0, patch: { lamps: { diffuse: 0, spec: 2.5 }, water: 0.5, head: { diffuse: 0, spec: 1 } }, noMirror: true },
  mur: { color: '#3a3530', roughness: 0.9, envMapIntensity: 0, patch: { lamps: { diffuse: 5, spec: 0.1 }, facade: true } },
  toit: { color: '#1c1a1a', roughness: 0.85, envMapIntensity: 0, patch: { lamps: { diffuse: 3, spec: 0.1 }, roof: true, snow: 0.25 } },
  fenetre: { color: '#20242c', roughness: 0.12, envMapIntensity: 0, patch: { windows: true } },
  ouvrage: { color: '#3a3b40', roughness: 0.85, envMapIntensity: 0, patch: { ouvrage: true, lamps: { diffuse: 5, spec: 0.2 }, retro: 2, snow: 0.6, road: true } },
  // Teinte et dessin portés par les sommets (pierre.ts) ; décor permanent de la carte.
  pierre: { color: '#ffffff', roughness: 0.9, envMapIntensity: 0, patch: { lamps: { diffuse: 1.5, spec: 0.1 }, pierre: true, snow: 0.35, head: { diffuse: 0.8, spec: 0.1 } } },
  treillis: { color: '#ffffff', roughness: 0.7, envMapIntensity: 0, patch: { lamps: { diffuse: 1.5, spec: 0.1 }, pierre: true, ajoure: true } },
  // Teinte, style et lumière propre portés par les sommets (villeNeon.ts).
  neon: { color: '#ffffff', roughness: 0.6, envMapIntensity: 0, patch: { lamps: { diffuse: 0.45, spec: 0.1 }, neon: true, snow: 0.6, head: { diffuse: 0.5, spec: 0.1 } } },
  glissiere: { color: '#8d9196', roughness: 0.35, metalness: 0.75, envMapIntensity: 0, patch: { retro: 1.5, head: { diffuse: 0.055, spec: 0.15 }, sky: { gain: 0.5, metal: 1 }, snow: 0.7 } },
};

/** Glissière laquée de blanc (route.json, « modeles ») : mate, elle prend la teinte des néons et des phares. */
const GLISSIERE_BLANCHE: RoleLook = { color: '#d8dad6', roughness: 0.55, envMapIntensity: 0, patch: { lamps: { diffuse: 3.2, spec: 0.8 }, retro: 1.2, head: { diffuse: 0.16, spec: 0.1 }, snow: 0.7 } };

/** Matière d'un repère (monument) : celle de son rôle, sa brume étirée à `portee` mètres au lieu de `fogFar`. */
export function createLandmarkMaterial(uniforms: NightUniforms, role: 'pierre' | 'treillis' | 'neon', fogFar: number, portee: number): MeshStandardMaterial {
  const look = ROLE_LOOKS[role];
  const m = new MeshStandardMaterial({ color: look.color, roughness: look.roughness, envMapIntensity: 0 });
  m.name = `nuit_repere_${role}`;
  if (role === 'treillis') ajourer(m);
  // Seul un port a des repères au rôle « neon » : grues, navire, pont et ville au large.
  return patchNight(m, uniforms, { ...look.patch, portee: Math.min(1, fogFar / portee), ...(role === 'neon' ? { port: { PMB_DOCKS: '' } } : {}) });
}

/** Fer à claire-voie : vu des deux faces, son opacité est la part de métal du pixel. */
function ajourer(m: MeshStandardMaterial): void {
  m.side = DoubleSide;
  m.transparent = true;
  m.depthWrite = false;
}

/** Part de la distance que compte la brume sur l'océan : son horizon se voit de loin. */
const PORTEE_MER = 0.11;

/** Les matières des rôles, une par rôle, partagées par tous les tronçons ; fleuve : l'eau prend le miroir planaire. */
export function createRoleMaterials(uniforms: NightUniforms, terrasses = false, fleuve = false, lieu: Pick<MapRoute, 'climat' | 'modeles' | 'paves' | 'mer' | 'pelouses' | 'rails' | 'dallage' | 'piste'> = {}): Map<string, MeshStandardMaterial> {
  const out = new Map<string, MeshStandardMaterial>();
  const aride = lieu.climat !== undefined && CLIMATS[lieu.climat].aride === true;
  const automne = lieu.climat !== undefined && CLIMATS[lieu.climat].automne === true;
  const gres = lieu.climat !== undefined && CLIMATS[lieu.climat].gres === true;
  const montagne = lieu.climat !== undefined && CLIMATS[lieu.climat].montagne === true;
  // Port de commerce : le même béton, mouillé et miroitant, de la chaussée aux terre-pleins.
  const port = lieu.modeles?.bord === 'port' ? definesPort(lieu.piste) : undefined;
  for (const [role, ordinaire] of Object.entries(ROLE_LOOKS) as Array<[MapMaterialRole, RoleLook]>) {
    const beton = port && (role === 'accotement' || role === 'terrain');
    const look = role === 'glissiere' && lieu.modeles?.glissiere === 'blanche' ? GLISSIERE_BLANCHE : beton ? { ...ROLE_LOOKS.chaussee, patch: { ...ROLE_LOOKS.chaussee.patch, road: role === 'accotement', snow: 0.45 } } : ordinaire;
    const m = new MeshStandardMaterial({ color: look.color, roughness: look.roughness, metalness: look.metalness ?? 0, envMapIntensity: look.envMapIntensity ?? 1 });
    m.name = `nuit_${role}`;
    if (role === 'treillis') ajourer(m);
    // Épingles étagées sous un climat déclaré : le versant du lacet d'en face se voit aussi de dos.
    if (role === 'terrain' && lieu.climat) m.side = DoubleSide;
    if (look.decal) {
      m.polygonOffset = true;
      m.polygonOffsetFactor = -1;
      m.polygonOffsetUnits = -4;
    }
    const rebond = terrasses && (role === 'terrain' || role === 'accotement');
    patchNight(m, uniforms, {
      // Le bord d'un dallage est une rigole de pierre nue : ni herbe ni terre.
      ...look.patch, ...(role === 'accotement' && lieu.modeles?.chaussee === 'dalles' && !lieu.paves ? { grass: false } : { sol: SOL_ROLES[role] }), rebond, gazon: lieu.pelouses && role === 'terrain', ...(fleuve && role === 'eau' ? { miroir: true } : {}),
      aride: aride && (role === 'terrain' || role === 'accotement'),
      automne: automne && role === 'terrain',
      dalles: role === 'chaussee' && lieu.modeles?.chaussee === 'dalles',
      paves: role === 'chaussee' ? lieu.paves : undefined,
      rails: role === 'chaussee' ? lieu.rails : undefined,
      dallage: role === 'chaussee' ? lieu.dallage : undefined,
      rangs: lieu.modeles?.chaussee === 'rangs',
      axeJaune: role === 'marquage' && lieu.modeles?.axe === 'jaune',
      bois: role === 'mur' && (lieu.modeles?.bati === 'bois' || lieu.modeles?.bati === 'balneaire'),
      balneaire: (role === 'mur' || role === 'toit') && lieu.modeles?.bati === 'balneaire',
      deco: role === 'pierre' && lieu.modeles?.bati === 'deco',
      villeNeon: role === 'mur' && lieu.modeles?.bati === 'neon',
      piste: role === 'neon' ? lieu.modeles?.bord === 'piste' || lieu.modeles?.bord === 'course' : (lieu.modeles?.bord === 'piste' && (role === 'accotement' || role === 'chaussee')) || (port !== undefined && (beton || role === 'chaussee')),
      port: port && (role === 'neon' ? { PMB_DOCKS: '' } : beton || role === 'chaussee' ? port : undefined),
      montagne: (role === 'mur' || role === 'toit' ? lieu.modeles?.bati === 'montagne' : montagne && (role === 'terrain' || role === 'accotement' || role === 'eau')),
      gres: gres && (role === 'terrain' || role === 'accotement') ? (lieu.mer?.niveau ?? -1000) : undefined,
      ...(role === 'eau' && lieu.mer ? { houle: 'rivage', portee: PORTEE_MER } : {}),
    });
    if (SOL_ROLES[role]) m.addEventListener('dispose', releaseSolTextures);
    out.set(role, m);
  }
  if (lieu.mer) {
    const eau = out.get('eau')!;
    const large = new MeshStandardMaterial({ roughness: eau.roughness, envMapIntensity: 0 });
    large.color = eau.color;
    large.name = 'nuit_large';
    out.set('large', patchNight(large, uniforms, { ...ROLE_LOOKS.eau.patch, houle: 'large', portee: PORTEE_MER }));
  }
  // Partager la même couleur, y compris pendant le changement d’heure.
  uniforms.pmbPrairie.value = out.get('terrain')!.color;
  loadSolTextures();
  return out;
}

/** Le chargeur et le programme GLSL doivent viser les mêmes géométries. */
export function usesRoadAttribute(role: string): boolean {
  return ROLE_LOOKS[role as MapMaterialRole]?.patch.road === true;
}

export function isNoMirror(role: string): boolean {
  return ROLE_LOOKS[role as MapMaterialRole]?.noMirror === true;
}

/** Attribut d'émission (0 ou 1 par sommet) pour les têtes de lampadaire. */
export function emitAttribute(count: number, from: number): BufferAttribute {
  const data = new Float32Array(count);
  data.fill(1, from);
  return new BufferAttribute(data, 1);
}

export function disposeMaterials(materials: Iterable<Material>): void {
  for (const m of materials) m.dispose();
}
