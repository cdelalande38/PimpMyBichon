// Matières du sol et du bâti de la sortie : textures fabriquées par tools/maps/matieres.mjs
// (dans un dossier de public/assets/maps/ qui porte matieres.json, produites par « npm run maps:build », jamais téléchargées
// ailleurs), lues par les nuanceurs de materiaux.ts en coordonnées du monde, de la route ou de la
// façade. Aucune UV dans les tronçons : rien ne s'ajoute au poids des cartes.
//
// Chaque texture RGBA porte : relief (normale x, y dans R, G), détail de l'albédo (B : × 0,4 + 1,2 B)
// et rugosité (A : × 0,6 + 0,8 A ; pour le terrain, détail de la terre et de la roche). Elle est
// lue à deux échelles, tournées l'une par rapport à l'autre et mêlées par un bruit lent, contre la
// répétition ; le relief s'efface quand il devient plus fin qu'un pixel.
//
// Sans les fichiers (carte non fabriquée, hors ligne), une texture neutre d'un pixel les remplace :
// les matières gardent leur teinte, sans détail ni relief.

import { CHAUSSEE_PAVEE } from './hiver.ts';
import { DataTexture, RepeatWrapping, TextureLoader, Vector4, type Texture } from 'three';
import { PISTE_BORD } from './circuit.ts';
import { PORT_SOL } from './docks.ts';
import { CHAUSSEE_RAILS } from './rails.ts';
import { MAPS_DIR } from '../../data/maps.ts';
import type { MapMaterialRole } from '../../data/mapTypes.ts';
import { MONTAGNE_GREVE, MONTAGNE_SOL, MONTAGNE_VERSANT } from './montagne.ts';

export type SolId = 'enrobe' | 'dalles' | 'terrain' | 'enduit';
const SOL_IDS: readonly SolId[] = ['enrobe', 'dalles', 'terrain', 'enduit'];

/** Ce que tools/maps/matieres.mjs écrit dans matieres.json. */
export interface SolManifest {
  format: 'pmb-matieres';
  version: 1;
  matieres: Array<{ id: string; fichier: string; taille: number; tuile: number; repere: string }>;
}

// Le dossier des matières est le seul de public/assets/maps/ à porter matieres.json (aucun nom de
// dossier écrit ici : il vient du chemin trouvé).
const FOUND = import.meta.glob<unknown>('../../../public/assets/maps/*/matieres.json', { eager: true, import: 'default' });
const FOUND_KEY = Object.keys(FOUND)[0] ?? '';
/** Dossier des matières sous public/assets/maps/ (fabriqué par tools/maps/matieres.mjs). */
export const SOL_DIR = /\/maps\/([^/]+)\/matieres\.json$/.exec(FOUND_KEY)?.[1] ?? '';

/** Manifeste des matières s'il est bien formé, sinon `null` (textures neutres). */
export function readSolManifest(raw: unknown): SolManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Partial<SolManifest>;
  if (m.format !== 'pmb-matieres' || m.version !== 1 || !Array.isArray(m.matieres)) return null;
  const ok = m.matieres.every((x) => x && typeof x.id === 'string' && typeof x.fichier === 'string' && /^[a-z0-9_-]+\.(webp|png)$/.test(x.fichier) && x.tuile > 0);
  return ok ? (m as SolManifest) : null;
}

const MANIFEST = SOL_DIR ? readSolManifest(FOUND[FOUND_KEY]) : null;

/** Usage d'une texture par une matière (définition PMB_SOL_<usage> du nuanceur). */
export type SolUse = 'route' | 'marquage' | 'bord' | 'terrain' | 'facade' | 'toit';

/** Rôles des tronçons qui lisent les textures, et comment ; les autres gardent leur teinte unie. */
export const SOL_ROLES: Readonly<Partial<Record<MapMaterialRole, SolUse>>> = {
  chaussee: 'route',
  voie: 'route',
  marquage: 'marquage',
  accotement: 'bord',
  terrain: 'terrain',
  mur: 'facade',
  toit: 'toit',
};

export interface SolUniforms {
  pmbSolEnrobe: { value: Texture };
  pmbSolDalles: { value: Texture };
  pmbSolTerrain: { value: Texture };
  pmbSolEnduit: { value: Texture };
  /** Tuiles (m) : enrobé, dalles, terrain, enduit. */
  pmbSolTuiles: { value: Vector4 };
}

function neutral(): DataTexture {
  const t = new DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** Uniformes partagés par toutes les matières de la sortie (une seule copie des textures). */
export const SOL_UNIFORMS: SolUniforms = {
  pmbSolEnrobe: { value: neutral() },
  pmbSolDalles: { value: neutral() },
  pmbSolTerrain: { value: neutral() },
  pmbSolEnduit: { value: neutral() },
  pmbSolTuiles: { value: new Vector4(1.5, 1, 4, 2) },
};

const KEYS: Record<SolId, keyof Omit<SolUniforms, 'pmbSolTuiles'>> = {
  enrobe: 'pmbSolEnrobe',
  dalles: 'pmbSolDalles',
  terrain: 'pmbSolTerrain',
  enduit: 'pmbSolEnduit',
};

let requested = false;
const loaded: Texture[] = [];

/**
 * Charge les textures une fois (au premier passage dans la sortie) ; tant qu'elles manquent, la
 * texture neutre les remplace. Rien ne se passe hors d'un navigateur (tests) ni sans manifeste.
 */
export function loadSolTextures(base: string = import.meta.env.BASE_URL): void {
  if (requested || !MANIFEST || typeof document === 'undefined') return;
  requested = true;
  const loader = new TextureLoader();
  for (const m of MANIFEST.matieres) {
    if (!(SOL_IDS as readonly string[]).includes(m.id)) continue;
    const id = m.id as SolId;
    SOL_UNIFORMS.pmbSolTuiles.value.setComponent(SOL_IDS.indexOf(id), m.tuile);
    loader.load(
      `${base}${MAPS_DIR}${SOL_DIR}/${m.fichier}`,
      (t) => {
        t.wrapS = RepeatWrapping;
        t.wrapT = RepeatWrapping;
        t.anisotropy = 4;
        t.needsUpdate = true;
        SOL_UNIFORMS[KEYS[id]].value = t;
        loaded.push(t);
      },
      undefined,
      () => {
        // Fichier absent ou illisible : la texture neutre reste, la sortie roule sans détail.
      },
    );
  }
}

/**
 * Libère la mémoire des textures sur le processeur graphique (fin de la sortie). Les images restent :
 * three les renvoie à la prochaine sortie, sans nouveau téléchargement.
 */
export function releaseSolTextures(): void {
  for (const t of loaded) t.dispose();
}

/**
 * Définitions du nuanceur pour un usage. Sans manifeste (matières non fabriquées), aucune : les
 * matières gardent exactement leur dessin d'avant les textures, sans lecture inutile.
 */
export function solDefines(use: SolUse, manifest: SolManifest | null = MANIFEST): Record<string, string> {
  return manifest ? { PMB_SOL: '', [`PMB_SOL_${use.toUpperCase()}`]: '' } : {};
}

/** En-tête du nuanceur de fragment (après celui de materiaux.ts : pmbNoise, pmbHash, pmbBox). */
export const SOL_HEAD = /* glsl */ `
// Relief ajouté à la normale (repère du monde), grain de l'enrobé (reflets cassés), creux (flaques) :
// neutres pour les matières sans texture.
vec3 pmbSolN = vec3( 0.0 );
float pmbSolGrain = 0.5;
float pmbSolLow = 0.5;
#ifdef PMB_SOL_TERRAIN
varying float vPmbPave;
#endif
#ifdef PMB_SOL
uniform sampler2D pmbSolEnrobe;
uniform sampler2D pmbSolDalles;
uniform sampler2D pmbSolTerrain;
uniform sampler2D pmbSolEnduit;
uniform vec4 pmbSolTuiles;
uniform vec3 pmbPrairie;
uniform vec4 pmbLittoral;
uniform vec3 pmbParc;
uniform vec3 pmbPort;
// Deux lectures (tuile, puis tuile × 2,6 tournée de 37°), mêlées par un bruit lent : pas de motif
// répété visible au loin. Le relief de la seconde est ramené dans le repère de la première.
vec4 pmbSolTex( sampler2D t, vec2 p, float tile ) {
  vec4 a = texture( t, p / tile );
  vec2 r = mat2( 0.8, 0.6, -0.6, 0.8 ) * p;
  vec4 b = texture( t, r / ( tile * 2.6 ) + 0.37 );
  vec2 bn = mat2( 0.8, -0.6, 0.6, 0.8 ) * ( b.xy - 0.5 ) + 0.5;
  b.xy = bn;
  float m = 0.25 + 0.5 * pmbNoise( p * ( 0.21 / tile ) + 5.3 );
  return mix( a, b, m );
}
#endif
// Plein jour : une herbe n'est jamais d'une seule teinte (pré fauché, herbe sèche, coins plus verts),
// à plusieurs échelles (80, 22 et 5 m) ; facteur autour de 1, pesé par pmbJour à l'usage.
vec3 pmbDayGrass( vec2 q ) {
  float m1 = pmbNoise( q * 0.012 + 7.7 );
  float m2 = pmbNoise( q * 0.045 + 2.9 );
  float m3 = pmbNoise( q * 0.19 + 11.3 );
  vec3 tint = mix( vec3( 0.47, 0.93, 1.05 ), vec3( 1.31, 1.16, 0.68 ), smoothstep( 0.32, 0.74, m1 * 0.6 + m2 * 0.4 ) );
  float m4 = pmbNoise( q * 0.7 + 3.3 );
  return tint * ( 0.54 + 0.46 * m2 + 0.32 * m3 + 0.22 * m4 );
}
#if defined( PMB_SOL_TERRAIN ) || defined( PMB_SOL_BORD )
// De près, l'herbe a des brins et des touffes, plus clairs et plus jaunes au bout, sombres au pied. Chaque échelle
// s'efface avant de scintiller, et la teinte moyenne ne change pas.
vec3 pmbBrins( vec2 q, float px ) {
  if ( px > 0.5 ) return vec3( 1.0 );
  float fins = texture( pmbSolTerrain, mat2( 0.8, 0.6, -0.6, 0.8 ) * q / ( pmbSolTuiles.z * 0.37 ) ).b - 0.5;
  float touffes = ( pmbNoise( q * 2.1 + 1.9 ) - 0.5 ) * ( 1.0 - smoothstep( 0.16, 0.5, px ) ) + ( pmbNoise( q * 5.7 ) - 0.5 ) * ( 1.0 - smoothstep( 0.06, 0.2, px ) );
  float h = clamp( 2.4 * fins * ( 1.0 - smoothstep( 0.2, 0.5, px ) ) + 0.95 * touffes, -0.6, 0.8 );
  return ( 1.0 + h ) * mix( vec3( 1.0 ), vec3( 1.25, 1.03, 0.66 ), clamp( 1.4 * h, 0.0, 1.0 ) );
}
#endif
#ifdef PMB_GRES
// Herbe rase du bord de mer : paille, olive et touffes sombres couchées par le vent.
vec3 pmbRase( vec2 q ) {
  float m1 = pmbNoise( q * 0.017 + 5.1 );
  float m2 = pmbNoise( q * 0.08 + 2.2 );
  float touffe = mix( pmbNoise( q * vec2( 1.5, 2.3 ) ), 0.5, smoothstep( 0.12, 0.5, length( fwidth( q ) ) ) );
  return mix( vec3( 0.72, 0.8, 0.86 ), vec3( 1.32, 1.12, 0.98 ), smoothstep( 0.3, 0.72, 0.55 * m1 + 0.45 * m2 ) ) * ( 0.6 + 0.35 * m2 + 0.5 * touffe );
}
#endif
${MONTAGNE_SOL}
#ifdef PMB_ARIDE
// Sable : plaques pâles, plaques rouges et cailloutis, de jour comme de nuit.
vec3 pmbSable( vec2 q ) {
  float m1 = pmbNoise( q * 0.014 + 3.1 );
  float m2 = pmbNoise( q * 0.06 + 9.2 );
  float m3 = pmbNoise( q * 0.43 + 1.7 );
  float grain = mix( pmbNoise( q * 5.1 ), 0.5, smoothstep( 0.05, 0.25, length( fwidth( q ) ) ) );
  return mix( vec3( 1.02, 0.84, 0.7 ), vec3( 1.1, 1.08, 1.02 ), smoothstep( 0.3, 0.72, 0.6 * m1 + 0.4 * m2 ) ) * ( 0.74 + 0.22 * m2 + 0.2 * m3 + 0.16 * grain );
}
#endif
`;

/**
 * Surface : posée dans materiaux.ts juste avant la pluie (qui assombrit et lisse ce qu'elle trouve).
 * Variables de materiaux.ts disponibles : diffuseColor, roughnessFactor, pmbUrban, pmbMoonKeep,
 * vPmbWorld, vPmbNormal, vPmbRoad (rôles de la route).
 */
export const SOL_SURFACE = /* glsl */ `
#ifdef PMB_SOL
{
  vec2 q = vPmbWorld.xz;
  float px = length( fwidth( q ) );
  // Relief effacé quand la texture devient plus fine qu'un pixel (sinon il scintille au loin).
  float reliefNear = 1.0 - smoothstep( 0.008, 0.035, px );
  #ifdef PMB_DOCKS_SOL
${PORT_SOL}
  #else
  #if defined( PMB_SOL_ROUTE ) || defined( PMB_SOL_MARQUAGE )
  {
    // Enrobé : granulats, liant, fissures fines ; en repère du monde pour que le marquage, posé
    // dessus, en suive exactement le grain.
    vec4 t = pmbSolTex( pmbSolEnrobe, q, pmbSolTuiles.x );
    // Le filtrage de la texture lisse les pierres en poursuite. Récupérer
    // le contraste à mi-distance puis le laisser décroître au loin.
    float contraste = mix( 1.2, 0.64, pmbJour ) + 0.72 * smoothstep( 0.008, 0.036, px ) * (1.0 - smoothstep(0.06, 0.22, px));
    #ifdef PMB_LISSE
    contraste *= 0.42;
    #endif
    float mul = 1.0 + contraste * (t.b - 0.5);
    pmbSolGrain = t.b;
    pmbSolLow = clamp( 0.5 - ( t.b - 0.5 ) * 2.0, 0.0, 1.0 );
    vec2 n = ( t.xy - 0.5 ) * 2.0;
    #ifdef PMB_SOL_ROUTE
    diffuseColor.rgb *= mul;
    roughnessFactor = clamp( roughnessFactor * ( 0.6 + 0.8 * t.a ), 0.04, 1.0 );
    pmbSolN = vec3( n.x, 0.0, n.y ) * 0.3 * reliefNear;
    #ifdef PMB_ROAD
    {
      // Rapiéçages : un rectangle d'enrobé plus récent (plus sombre, plus lisse) sur une voie, tous
      // les 30 m environ au hasard, bordé d'un joint de bitume brillant ; fissure pontée qui serpente
      // près de l'axe (bitume noir et lisse), par endroits. De jour, au soleil, un joint noir et net
      // de 6 cm tout autour dessinait un cadre sur la route (vu derrière le véhicule au départ du
      // plateau) : le jour, le joint est plus fin (3,5 cm), gris de bitume vieilli et usé par
      // endroits, ses bords suivent une reprise faite à la main, et l'enrobé neuf tranche moins.
      float s = vPmbRoad.x;
      float lat = vPmbRoad.y;
      float hw = max( abs( vPmbRoad.w ), 1.5 );
      float w = max( px, 0.01 );
      if (pmbParc.y > pmbParc.x) {
        // Ligne de rive usée et plots réfléchissants. La peinture se fond
        // dans le granulat de la chaussée quand la perspective la comprime.
        float avenue = smoothstep(239.0,253.0,s)*(1.0-smoothstep(738.0,752.0,s));
        float rive = abs(lat) - hw + 0.41;
        float rivePx = max(0.008, fwidth(rive));
        float paint = pmbBox(rive,-0.063,0.063,rivePx) * (0.33+0.62*smoothstep(0.13,0.6,t.b));
        float plot = pmbBox(abs(mod(s,7.5)-3.75),-1.0,0.077,w)*pmbBox(rive,0.105,0.21,rivePx);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.69,0.62,0.46),avenue*paint);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(1.0,0.58,0.12),avenue*plot);
        float gouttiere = smoothstep(-0.02,0.4,rive);
        diffuseColor.rgb *= 1.0 - avenue*gouttiere*(0.29+0.28*t.b);
        roughnessFactor *= 1.0 - avenue*(0.19*gouttiere+0.26*plot);
      }
      float cell = floor( s / 31.0 );
      float h = pmbHash( vec2( cell, 17.0 ) );
      #ifdef PMB_LISSE
      h = 0.0;
      #endif
      if ( h > 0.55 ) {
        float s0 = ( cell + 0.1 + 0.45 * fract( h * 7.3 ) ) * 31.0;
        float len = 2.0 + 9.0 * fract( h * 13.1 );
        float a = fract( h * 3.7 ) > 0.5 ? 0.25 + 0.6 * fract( h * 5.1 ) : -hw + 0.3 + 0.4 * fract( h * 5.1 );
        float b = a + 1.0 + ( hw * 0.55 ) * fract( h * 9.7 );
        float wob = ( pmbNoise( vec2( s, lat ) * 1.9 + h * 40.0 ) - 0.5 ) * 0.07 * pmbJour;
        float jw = mix( 0.06, 0.035, pmbJour );
        float inP = pmbBox( s + wob, s0, s0 + len, w ) * pmbBox( lat - wob, a, b, w );
        float ring = clamp( pmbBox( s + wob, s0 - jw, s0 + len + jw, w ) * pmbBox( lat - wob, a - jw, b + jw, w ) - inP, 0.0, 1.0 );
        ring *= mix( 1.0, 0.25 + 0.75 * smoothstep( 0.3, 0.62, pmbNoise( vec2( s + lat, h * 31.0 ) * 2.3 ) ), pmbJour );
        float age = fract( h * 21.7 );
        diffuseColor.rgb *= mix( 1.0, age > 0.5 ? mix( 0.68, 0.86, pmbJour ) : mix( 1.18, 1.07, pmbJour ), inP );
        roughnessFactor = mix( roughnessFactor, roughnessFactor * ( age > 0.5 ? 0.82 : 1.05 ), inP );
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * mix( 0.35, 0.62, pmbJour ), ring );
        roughnessFactor = mix( roughnessFactor, 0.3, ring );
      }
      float path = 0.45 * sin( s * 0.043 + 1.7 ) + 0.25 * sin( s * 0.117 ) + 0.4;
      float run = smoothstep( 0.6, 0.66, pmbNoise( vec2( s * 0.025, 3.1 ) ) );
      #ifdef PMB_LISSE
      run = 0.0;
      #endif
      float sealed = pmbBox( lat, path - 0.012, path + 0.012, w ) * min( 1.0, 0.012 / w ) * run * step( 2.6, hw );
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 0.5, sealed );
      roughnessFactor = mix( roughnessFactor, 0.3, sealed );
      ${CHAUSSEE_PAVEE}
    }
    #ifdef PMB_PAVES
    {
    float s = vPmbRoad.x;
    if ( PMB_PAVES ) {
      // Petits pavés de basalte de 11 cm (route.json, « paves »), en diagonale et ondulés comme posés à la main :
      // têtes usées et bombées, chacune un peu penchée (l'éclat des lampes saute de l'une à l'autre), joints noirs.
      vec2 p = mat2( 0.7071, 0.7071, -0.7071, 0.7071 ) * vPmbRoad.xy / 0.112;
      p += 0.9 * sin( p.yx * 0.13 );
      vec2 id = floor( p );
      vec2 c = abs( fract( p ) - 0.5 );
      float net = 1.0 - smoothstep( 0.22, 0.85, length( fwidth( p ) ) );
      float joint = smoothstep( 0.35, 0.47, max( c.x, c.y ) + 0.25 * min( c.x, c.y ) * step( 0.36, min( c.x, c.y ) ) );
      // Au loin, les pavés se groupent par 2, 4, 8… en long et en travers : la plus petite maille de deux pixels porte
      // la teinte, fondue d'une taille à l'autre. Sans elle, la rue vire à l'enrobé à dix mètres.
      vec2 maille = max( vec2( 0.0 ), log2( fwidth( vPmbRoad.xy ) / 0.056 ) );
      vec2 fondu = fract( maille );
      vec2 groupe = vPmbRoad.xy / 0.112 / exp2( floor( maille ) );
      float loin = mix(
        mix( pmbHash( floor( groupe ) ), pmbHash( floor( groupe * vec2( 0.5, 1.0 ) ) ), fondu.x ),
        mix( pmbHash( floor( groupe * vec2( 1.0, 0.5 ) ) ), pmbHash( floor( groupe * 0.5 ) ), fondu.x ), fondu.y );
      float ton = mix( loin, pmbHash( id ), net );
      float plage = pmbNoise( q * 0.33 + 2.0 ) * 0.6 + pmbNoise( q * 1.4 ) * 0.4;
      vec3 basalte = mix( vec3( 0.034, 0.035, 0.041 ), vec3( 0.1, 0.095, 0.091 ), mix( 0.45, ton, 0.45 + 0.55 * net ) );
      diffuseColor.rgb = basalte * ( 0.62 + 0.76 * plage ) * ( 1.0 - 0.78 * joint * net ) * ( 1.0 - 0.14 * ( 1.0 - net ) );
      roughnessFactor = mix( 0.6, 0.5 + 0.2 * ton + 0.35 * joint, 0.3 + 0.7 * net );
      pmbSolLow = mix( 0.5, 0.25 + 0.75 * joint, net );
      pmbSolGrain = mix( 0.5, 0.7 - 0.5 * joint, net );
      pmbSolN = vec3( ton - 0.5, 0.0, mix( loin, pmbHash( id + 19.0 ), net ) - 0.5 ) * ( 0.015 + 0.325 * net );
    }
    }
    #endif
    ${CHAUSSEE_RAILS}
    #endif
    #else
    {
      // Marquage : la peinture part d'abord sur la tête des granulats (le gris de l'enrobé
      // reparaît), par plaques ; elle en suit le relief.
      float worn = smoothstep( 0.35, 0.75, pmbNoise( q * 0.8 + 4.0 ) ) * smoothstep( 0.52, 0.7, t.b );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.085, 0.085, 0.09 ) * mul, worn * 0.85 );
      roughnessFactor = mix( roughnessFactor, 0.85, worn );
      pmbSolN = vec3( n.x, 0.0, n.y ) * 0.2 * reliefNear;
    }
    #endif
  }
  #endif
  #if defined( PMB_SOL_BORD ) && defined( PMB_ROAD )
  {
    // Bas-côté : en agglomération, bordure de béton puis dalles du trottoir (repère de la route : les
    // joints suivent la rue) ; ailleurs, gravillons au bord de l'enrobé puis herbe sur terre.
    float lat = abs( vPmbRoad.y );
    float hw = max( abs( vPmbRoad.w ), 1.5 );
    float d = lat - hw;
    float w = max( px, 0.01 );
    vec3 base = diffuseColor.rgb;
    float lum = dot( base, vec3( 0.3, 0.59, 0.11 ) );
    #ifdef PMB_GRES
    // Ni bordure ni dalles : le village garde son bas-côté de gravier.
    const bool dalles = false;
    #else
    bool dalles = pmbUrban > 0.5;
    #endif
    if ( dalles ) {
      vec2 rp = vec2( vPmbRoad.x, lat );
      vec4 t = texture( pmbSolDalles, rp / pmbSolTuiles.y );
      float curb = pmbBox( d, -0.2, 0.22, w );
      #ifdef PMB_MONTAGNE
      // Trottoir de village : enrobé gris et sable, repris par plaques, derrière une bordure de granit.
      t = texture( pmbSolEnrobe, q / pmbSolTuiles.x );
      rp.y = 0.0;
      lum *= mix( 0.62 + 0.3 * pmbNoise( q * 0.23 + 5.0 ), 0.95, curb );
      #endif
      // Teinte propre à chaque dalle (six rangées par tuile) et salissures à grande échelle.
      float slab = pmbHash( floor( rp / ( pmbSolTuiles.y / 6.0 ) ) + 7.0 );
      vec3 concrete = vec3( lum ) * vec3( 2.3, 2.3, 2.35 ) * ( 0.88 + 0.24 * slab ) * ( 0.85 + 0.3 * pmbNoise( q * 0.3 ) );
      // Blocs de bordure, terre accumulée dans les joints et avaloir en fonte.
      float joint = pmbBox( abs(fract(rp.x + 0.5) - 0.5), -1.0, 0.012, w );
      float terre = (0.3 + 0.7 * pmbNoise(q * 2.5)) * (1.0 - smoothstep(0.0, 0.46, abs(d - 0.23)));
      diffuseColor.rgb = mix( concrete * (0.4 + 1.2 * t.b), concrete * (1.24 - 0.55 * joint), curb );
      diffuseColor.rgb *= 1.0 - 0.32 * terre;
      float u = mod(rp.x + 9.0, 18.0) - 9.0;
      float drain = pmbBox(u, -0.34, 0.34, w) * pmbBox(d, 0.26, 0.65, w);
      float fentes = pmbBox(fract(u * 15.0), 0.16, 0.72, w * 15.0) * pmbBox(d, 0.3, 0.61, w);
      fentes = mix(fentes, 0.5, smoothstep(0.015, 0.07, w));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.078,0.073,0.066) * (1.0 - 0.86 * fentes), drain);
      roughnessFactor = clamp( roughnessFactor * mix( 0.6 + 0.8 * t.a, 0.85, curb ), 0.04, 1.0 );
      vec2 n = ( t.xy - 0.5 ) * 2.0 * ( 1.0 - curb );
      // Repère de la route : l'abscisse avance à peu près le long de x ou z selon le cap ; le relief
      // des dalles est léger, on le pose dans le plan sans tourner (aucune direction privilégiée).
      pmbSolN = vec3( n.x, 0.0, n.y ) * 0.35 * reliefNear;
      pmbSolLow = 1.0 - t.b;
    } else {
      #ifdef PMB_PISTE_BORD
${PISTE_BORD}
      #else
      vec4 t = pmbSolTex( pmbSolTerrain, q, pmbSolTuiles.z );
      #ifdef PMB_GRES
      // Gravier roulé : le grain du terrain, resserré (l'enrobé y laisserait ses fissures).
      vec4 g = texture( pmbSolTerrain, q * 2.3 / pmbSolTuiles.z );
      #else
      vec4 g = texture( pmbSolEnrobe, q / pmbSolTuiles.x );
      #endif
      float gravel = 1.0 - smoothstep( 0.25, 0.9, d + 0.35 * ( pmbNoise( q * 1.7 ) - 0.5 ) );
      vec3 gravelC = vec3( lum ) * vec3( 1.9, 1.8, 1.65 ) * ( 0.4 + 1.2 * g.b );
      // Le gravier se fond dans la prairie avec la même teinte au bord du terrain.
      vec3 grassC = pmbPrairie * ( 0.4 + 1.2 * t.b );
      #ifdef PMB_ARIDE
      grassC *= pmbSable( q );
      #elif defined( PMB_GRES )
      // Gravier ocre du bas-côté et des belvédères, repris par l'herbe rase par endroits.
      gravel = 1.0 - 0.8 * smoothstep( 0.52, 0.72, pmbNoise( q * 0.42 ) + 0.12 * smoothstep( 0.8, 2.0, d ) ) * smoothstep( 0.5, 1.3, d );
      gravelC = mix( vec3( 1.0 ), vec3( 0.62, 0.72, 1.0 ), 1.0 - pmbJour ) * vec3( lum ) * vec3( 2.05, 1.62, 1.1 ) * ( 0.45 + 1.1 * g.b );
      grassC *= pmbRase( q );
      #else
      #ifdef PMB_MONTAGNE
      grassC *= pmbPre( q );
      #endif
      if ( pmbJour > 0.0 ) grassC = mix( grassC, grassC * pmbDayGrass( q ), pmbJour );
      grassC *= pmbBrins( q, px );
      #endif
      diffuseColor.rgb = mix( grassC, gravelC, gravel );
      vec2 n = ( mix( t.xy, g.xy, gravel ) - 0.5 ) * 2.0;
      #ifdef PMB_GRES
      // Sous le soleil rasant, un relief plus fort dessinait des vagues dans le gravier.
      n *= 0.4;
      #endif
      pmbSolN = vec3( n.x, 0.0, n.y ) * 0.4 * reliefNear;
      #endif
    }
  }
  #endif
  #ifdef PMB_SOL_TERRAIN
  {
    // Terrain : herbe, terre par plaques et sur les pentes moyennes, roche sur les fortes pentes
    // (projection par l'axe dominant de la normale, sans étirer la roche sur les talus).
    vec3 nW = normalize( vPmbNormal );
    float up = nW.y;
    vec2 pr = abs( nW.x ) > abs( nW.z ) ? vPmbWorld.zy : vPmbWorld.xy;
    vec4 tf = pmbSolTex( pmbSolTerrain, q, pmbSolTuiles.z );
    vec4 ts = up < 0.86 ? texture( pmbSolTerrain, pr / pmbSolTuiles.z ) : tf;
    float steep = 1.0 - smoothstep( 0.7, 0.86, up );
    vec4 t = mix( tf, ts, steep );
    float macro = pmbNoise( q * 0.035 + 1.3 ) * 0.65 + pmbNoise( q * 0.11 ) * 0.35;
    float strate = pmbNoise(vec2(dot(q,vec2(0.19,0.14)),vPmbWorld.y*1.18+macro*2.7));
    float rockM = 1.0-smoothstep(0.64,0.856,up+0.15*(macro-0.5)+0.064*(strate-0.5));
    float dirtM = max( smoothstep( 0.68, 0.85, macro ) * 0.55, 1.0 - smoothstep( 0.78, 0.88, up ) ) * ( 1.0 - rockM );
    vec3 base = diffuseColor.rgb;
    float lum = dot( base, vec3( 0.3, 0.59, 0.11 ) );
    vec3 grass = base * mix( vec3( 1.12, 1.0, 0.8 ), vec3( 0.9, 1.04, 1.15 ), macro ) * ( 0.4 + 1.2 * t.b );
    #ifdef PMB_ARIDE
    // Désert : sable ocre semé de gravier, ravines plus rouges, bancs de roche rouille et crème.
    grass = base * pmbSable( q ) * ( 0.5 + t.b );
    vec3 dirt = base * vec3( 1.02, 0.83, 0.7 ) * ( 0.45 + 1.1 * t.a );
    float banc = pmbNoise( vec2( vPmbWorld.y * 0.55 + macro * 1.7, dot( q, vec2( 0.011, 0.007 ) ) ) );
    vec3 rock = base * mix( vec3( 0.78, 0.5, 0.38 ), vec3( 1.22, 1.02, 0.84 ), smoothstep( 0.35, 0.68, banc ) ) * ( 0.62 + 0.5 * strate ) * ( 0.4 + 1.2 * t.a );
    #elif defined( PMB_GRES )
    // Côte de grès : herbe rase, terre rousse sur les pentes, falaises en bancs ocre et crème, sable au ras de l'eau.
    grass = base * pmbRase( q ) * ( 0.5 + t.b );
    vec3 dirt = vec3( lum ) * vec3( 1.75, 1.2, 0.72 ) * ( 0.45 + 1.1 * t.a );
    float assise = vPmbWorld.y * 0.42 + 0.9 * macro + 0.5 * pmbNoise( q * 0.05 );
    float banc = pmbNoise( vec2( assise * 1.6, dot( q, vec2( 0.013, 0.009 ) ) ) );
    // Joints entre les bancs, par endroits seulement, et diaclases debout.
    float fente = mix( 1.0, smoothstep( 0.0, 0.16, abs( fract( assise + 0.8 * pmbNoise( vec2( assise * 0.4, 7.0 ) ) ) - 0.5 ) ), smoothstep( 0.35, 0.62, pmbNoise( vec2( floor( assise ) * 3.7, dot( q, vec2( 0.021, 0.027 ) ) ) ) ) ) * ( 0.78 + 0.22 * smoothstep( 0.2, 0.42, pmbNoise( pr * vec2( 0.55, 0.16 ) ) ) );
    vec3 rock = vec3( lum ) * mix( vec3( 1.7, 1.0, 0.5 ), vec3( 2.5, 1.95, 1.3 ), smoothstep( 0.3, 0.72, banc ) ) * mix( 0.62, 1.0, fente ) * ( 0.7 + 0.5 * strate ) * ( 0.45 + 1.1 * t.a );
    float haut = vPmbWorld.y - PMB_GRES;
    // Le sable couvre le bas en pente douce ; au pied des falaises il ne reste que la roche mouillée.
    float sable = 1.0 - smoothstep( 1.6, 2.9, haut + 1.6 * ( macro - 0.5 ) );
    vec3 sec = vec3( lum ) * vec3( 2.75, 2.2, 1.45 ) * ( 0.86 + 0.2 * t.b + 0.14 * pmbNoise( q * 0.7 ) );
    vec3 mouille = sec * vec3( 0.5, 0.5, 0.55 );
    float marge = smoothstep( 0.35, 0.95, haut + 0.3 * pmbNoise( q * 0.14 ) );
    sec = mix( mouille, sec, marge );
    grass = mix( grass, sec, sable );
    dirt = mix( dirt, sec, sable );
    rock *= mix( 0.42, 1.0, smoothstep( 0.4, 2.2, haut + macro ) );
    #else
    #ifdef PMB_MONTAGNE
    grass *= mix( pmbPre( q ), vec3( 0.86, 0.86, 0.72 ), 1.0 - smoothstep( 0.9, 0.96, up ) );
    #endif
    if ( pmbJour > 0.0 ) grass = mix( grass, grass * pmbDayGrass( q ), pmbJour );
    grass *= pmbBrins( q, px );
    vec3 dirt = vec3( lum ) * vec3( 1.45, 1.1, 0.78 ) * ( 0.4 + 1.2 * t.a );
    vec3 rock = vec3( lum ) * vec3( 1.5, 1.48, 1.45 ) * ( 0.4 + 1.2 * t.a );
    rock *= (0.68+0.58*strate)*mix(vec3(1.06,0.97,0.84),vec3(0.84,0.95,1.09),macro);
    #endif
    ${MONTAGNE_VERSANT}
    diffuseColor.rgb = mix( mix( grass, dirt, dirtM ), rock, rockM );
    ${MONTAGNE_GREVE}
    // Ville pavée (tools/maps/pave.mjs) : la part de pavé passe de 0 à 1 en 16 m, 0,5 au bord des pelouses.
    float rive = ( vPmbPave - 0.5 ) * 16.0;
    float paveM = clamp( rive / max( px, 0.01 ) + 0.5, 0.0, 1.0 ) * step( 0.001, vPmbPave );
    if ( paveM > 0.0 ) {
      // Grandes plages de pavés gris et de dalles blondes, usées par endroits ; bordure de pierre au ras de l'herbe.
      vec2 r = mat2( 0.906, 0.423, -0.423, 0.906 ) * q;
      vec4 d = texture( pmbSolDalles, r / pmbSolTuiles.y );
      vec4 g = texture( pmbSolEnrobe, r / pmbSolTuiles.x );
      float net = 1.0 - smoothstep( 0.03, 0.14, px );
      vec2 b = vec2( r.x * 3.2 + 0.5 * mod( floor( r.y * 5.0 ), 2.0 ), r.y * 5.0 );
      float joint = 1.0 - pmbBox( fract( b.x ), 0.08, 0.92, px * 3.2 ) * pmbBox( fract( b.y ), 0.1, 0.9, px * 5.0 );
      float gres = ( 1.0 - 0.38 * joint * net ) * mix( 1.0, 0.8 + 0.4 * pmbHash( floor( b ) ), net );
      float dalle = smoothstep( 0.46, 0.54, pmbNoise( q * 0.021 + 4.1 ) );
      vec3 sol = lum * mix( 1.3, 1.75, pmbJour ) * mix( vec3( 0.95, 0.95, 0.98 ) * gres, vec3( 1.16, 1.07, 0.92 ) * ( 0.5 + d.b ), dalle );
      sol *= ( 0.8 + 0.4 * g.b ) * ( 0.8 + 0.4 * macro );
      // Trame des places, ce qui se lit depuis la route : panneaux de sept mètres plus ou moins usés, cernés d'un rang clair ;
      // rien sur un talus, où elle se déformerait.
      float plat = smoothstep( 0.965, 0.99, up );
      vec2 k = r / 7.0;
      vec2 kw = fwidth( k );
      float rang = 1.0 - pmbBox( fract( k.x ), 0.055, 0.945, kw.x ) * pmbBox( fract( k.y ), 0.055, 0.945, kw.y );
      sol *= mix( 1.0, 0.7 + 0.5 * pmbHash( floor( k ) ), plat );
      sol = mix( sol, lum * mix( 1.7, 2.35, pmbJour ) * vec3( 1.1, 1.05, 0.95 ) * ( 0.7 + 0.6 * d.b ), 0.65 * rang * plat );
      sol = mix( sol, lum * vec3( 2.1, 2.0, 1.8 ), pmbBox( rive, -1.0, 0.24, px ) * net );
      diffuseColor.rgb = mix( diffuseColor.rgb, sol, paveM );
      t.xy = mix( t.xy, mix( vec2( 0.5 ), d.xy, dalle ), paveM );
      rockM *= 1.0 - paveM;
      roughnessFactor = mix( roughnessFactor, 0.86, paveM );
    }
    if (pmbParc.y > pmbParc.x) {
      // Même repère qu'au montage des postes de plage (littoral.ts).
      vec2 delta = q - pmbLittoral.xy;
      float s = pmbParc.z + dot(delta,pmbLittoral.zw);
      float r = dot(delta,vec2(-pmbLittoral.w,pmbLittoral.z));
      float park = smoothstep(pmbParc.x,pmbParc.x+42.0,s)*(1.0-smoothstep(pmbParc.y-60.0,pmbParc.y,s));
      float path = pmbBox(r,10.3,15.7,max(px,0.02));
      float dune = smoothstep(16.0,28.0,r + 13.0*(macro-0.5) + 2.4*(t.a-0.5));
      vec3 sand = mix(vec3(0.8,0.66,0.47),vec3(0.62,0.5,0.35),macro)*(0.72+0.56*t.a);
      // Laisse de mer : le sable fonce et se tasse au ras de l'eau.
      sand *= mix(vec3(0.5,0.52,0.56),vec3(1.0),smoothstep(-0.85,-0.35,vPmbWorld.y+0.12*macro));
      // Promenade de dalles rosées, vagues crème d'un bord à l'autre ; joints tous les 75 cm de près.
      float dallesNet = 1.0-smoothstep(0.03,0.16,px);
      float vague = pmbBox(fract(s*0.11+0.42*sin((r-12.6)*1.9)),0.0,0.26,px*0.2);
      vec3 trail = mix(vec3(0.6,0.27,0.22),vec3(0.74,0.6,0.46),vague)*(0.8+0.4*t.a);
      vec2 dalle = fract(vec2(s,r)/0.75);
      trail *= 1.0-0.3*dallesNet*(1.0-pmbBox(dalle.x,0.03,0.97,px/0.75)*pmbBox(dalle.y,0.03,0.97,px/0.75));
      trail *= mix(1.0,0.86+0.28*pmbHash(floor(vec2(s,r)/0.75)),dallesNet);
      // Terrasse continue côté ville. Un liseré de pierre et des bandes
      // d'ombre ancrent les marquises et les massifs aux pieds des hôtels.
      vec2 axe = vec2(s,r);
      vec4 sol = texture(pmbSolDalles,axe/pmbSolTuiles.y);
      float pave = smoothstep(-15.0,-11.2,r)*(1.0-smoothstep(-6.48,-6.27,r));
      float bord = smoothstep(0.05,0.14,abs(r+7.13));
      vec3 galerie = mix(vec3(0.42,0.13,0.1),vec3(0.66,0.47,0.38),bord)*(0.37+1.23*sol.b);
      galerie *= 0.52+0.48*smoothstep(-11.2,-7.0,r);
      diffuseColor.rgb = mix(diffuseColor.rgb,galerie,pave*park);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(sand,trail,path), park*max(dune,path));
    }
    if (pmbPort.y > pmbPort.x) {
      vec2 delta = q - pmbLittoral.xy;
      float s = pmbPort.z + dot(delta,pmbLittoral.zw);
      float r = dot(delta,vec2(-pmbLittoral.w,pmbLittoral.z));
      float zone = smoothstep(pmbPort.x-8.0,pmbPort.x+4.0,s)*(1.0-smoothstep(pmbPort.y-4.0,pmbPort.y+8.0,s));
      zone *= smoothstep(10.0,13.0,r)*(1.0-smoothstep(84.0,90.0,r));
      vec4 sol = texture(pmbSolDalles,vec2(s,r)/pmbSolTuiles.y);
      float contact = smoothstep(13.0,17.0,r)*(1.0-smoothstep(76.0,82.0,r));
      vec3 pave = mix(vec3(0.31,0.265,0.21),vec3(0.15,0.142,0.13),smoothstep(27.5,28.0,r));
      pave *= (0.32+0.68*contact)*(0.46+1.06*sol.b+0.13*macro);
      diffuseColor.rgb = mix(diffuseColor.rgb,pave,zone);
    }
    roughnessFactor = mix( roughnessFactor, 0.82, rockM );
    vec2 n = ( t.xy - 0.5 ) * 2.0 * mix( 0.35, 1.0, rockM );
    pmbSolN = mix( vec3( n.x, 0.0, n.y ), abs( nW.x ) > abs( nW.z ) ? vec3( 0.0, n.y, n.x ) : vec3( n.x, n.y, 0.0 ), steep ) * 0.6 * reliefNear;
  }
  #endif
  #endif
}
#endif
`;

/**
 * Façades : posé dans le dessin des façades de materiaux.ts, après la teinte du bâtiment
 * (variables : nW, base, hgt, seed, y). Enduit lu dans le plan du mur ; d'un bâtiment à l'autre,
 * grain plus ou moins gros, teinte décalée, soubassement plus sombre et salissures sous l'égout.
 */
export const SOL_FACADE = /* glsl */ `
#ifdef PMB_SOL_FACADE
if ( abs( nW.y ) < 0.6 ) {
  vec2 tdS = normalize( vec2( -nW.z, nW.x ) + vec2( 1e-4 ) );
  vec2 p = vec2( dot( vPmbWorld.xz, tdS ), vPmbWorld.y );
  float k = fract( seed * 11.7 );
  float tile = pmbSolTuiles.w * ( 0.6 + 0.9 * k );
  vec4 t = texture( pmbSolEnduit, p / tile + seed * 3.1 );
  float px = max( length( fwidth( p ) ), 1e-4 );
  float reliefNear = 1.0 - smoothstep( 0.01, 0.04, px );
  vec3 jitter = 1.0 + 0.1 * vec3( fract( seed * 3.7 ) - 0.5, fract( seed * 5.3 ) - 0.5, fract( seed * 9.1 ) - 0.5 );
  // De jour, l'enduit au soleil : grain moins contrasté (sinon la façade paraît tachée).
  diffuseColor.rgb *= jitter * mix( 2.0 * t.b, 0.78 + 0.44 * t.b, pmbJour );
  // Soubassement (60 cm, éclaboussures) et coulures sous la corniche.
  float plinth = 1.0 - smoothstep( 0.45, 0.7, y + 0.15 * t.b );
  float streak = smoothstep( hgt - 2.2, hgt - 0.6, y ) * smoothstep( 0.45, 0.8, pmbNoise( vec2( p.x * 1.3, 0.0 ) + seed * 7.0 ) );
  diffuseColor.rgb *= ( 1.0 - 0.3 * plinth ) * ( 1.0 - 0.3 * streak );
  if ( pmbJour > 0.0 ) {
    // Plein jour : soubassement de pierre ou d'enduit plus sombre (90 cm), propre à chaque bâtiment.
    float socle = ( 1.0 - smoothstep( 0.85, 0.92, y + 0.04 * t.b ) ) * step( 0.35, fract( seed * 2.9 ) );
    vec3 stone = mix( vec3( 0.62, 0.6, 0.57 ), vec3( 0.5, 0.47, 0.44 ), fract( seed * 6.1 ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * stone * ( 0.85 + 0.3 * t.b ), socle * pmbJour );
  }
  roughnessFactor = clamp( roughnessFactor * ( 0.6 + 0.8 * t.a ), 0.04, 1.0 );
  vec2 n = ( t.xy - 0.5 ) * 2.0 * ( 0.4 + 0.6 * k );
  pmbSolN = ( vec3( tdS.x, 0.0, tdS.y ) * n.x + vec3( 0.0, 1.0, 0.0 ) * n.y ) * 0.5 * reliefNear;
}
#endif
`;

/**
 * Toits : posé à la fin du dessin des toits de materiaux.ts (variables : nW, q, fine, hb). Tuiles
 * plus ou moins cuites une à une, salissures (enduit lu à grande échelle) et mousse par plaques.
 */
export const SOL_TOIT = /* glsl */ `
#ifdef PMB_SOL_TOIT
{
  vec4 t = texture( pmbSolEnduit, q / ( pmbSolTuiles.w * 2.5 ) + hb );
  float slope = step( nW.y, 0.96 );
  vec2 hdS = normalize( vec2( -nW.z, nW.x ) + vec2( 1e-4 ) );
  float rowS = floor( vPmbWorld.y * 3.2 );
  float tid = pmbHash( vec2( floor( dot( q, hdS ) * 2.4 + rowS * 0.5 ), rowS ) );
  diffuseColor.rgb *= mix( 1.0, 0.84 + 0.32 * tid, fine * slope );
  diffuseColor.rgb *= 0.55 + 0.9 * t.b;
  float moss = smoothstep( 0.58, 0.8, pmbNoise( q * 0.35 + hb * 9.0 ) ) * slope;
  diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.7, 0.88, 0.55 ), moss * 0.6 );
  roughnessFactor = clamp( roughnessFactor * ( 0.6 + 0.8 * t.a ), 0.04, 1.0 );
}
#endif
`;

/**
 * Relief : ajouté à la normale de three (repère de la vue) juste après ses cartes de normales ; le
 * même relief sert aux reflets calculés de materiaux.ts (phares, lampadaires).
 */
export const SOL_NORMAL = /* glsl */ `
#ifdef PMB_SOL
normal = normalize( normal + ( viewMatrix * vec4( pmbSolN, 0.0 ) ).xyz );
#endif
`;
