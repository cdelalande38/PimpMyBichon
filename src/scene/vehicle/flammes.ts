// Flammes d'échappement (§ 5.5 « le véhicule vit », § 9), partagées par le NOS (src/drive/scene/nos.ts), le retour
// de flammes au lever de pied (src/drive/scene/flammes.ts) et le garage (Mécanique · Échappement : au lâcher d'un
// coup de gaz, plus bas). Une flamme par sortie déclarée par le manifeste (`exhaust.outlets`), toutes dans un seul
// maillage (un appel de dessin), avec les braises qu'elles crachent. La flamme est un volume : le nuanceur suit le
// regard à travers elle et additionne sa lumière (quatorze pas), dans un bruit qui file vers la pointe ; bouche serrée,
// cœur blanc, langues qui se déchirent, et, en gaz bleu, les anneaux de choc du gaz sous pression. Orange (feu) ou
// bleue (NOS), elle est la même. Taille, éclat et voile viennent des données (`FormeFlamme`) : elle ajoute sa
// lumière et voile un peu ce qui est derrière elle (lisible de jour sur la route claire, pas saturée de nuit).
// Vue aussi par le reflet de la route mouillée. Rien n'est alloué par image : des uniformes changent.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { AddEquation, BufferGeometry, CustomBlending, DoubleSide, Float32BufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, ZeroFactor, type Camera, type Object3D, type Scene, type WebGLRenderer } from 'three';
import { ligneDe, type RetourFlammes } from '../../data/echappement.ts';
import type { ExhaustOutlet, VehicleManifest } from '../../data/vehicleTypes.ts';
import { tuileDeBruit } from '../../render/bruit.ts';
import { ATMOSPHERE_LAYER } from '../../render/layers.ts';
import { useBuilds } from '../../state/builds.ts';
import { useFlammesGarage as useTirsGarage } from '../../ui/echappement/flammesGarage.ts';

/** Rayon d'une sortie qui n'en déclare pas (m). */
export const RAYON_SORTIE = 0.025;
/** Sous cette force, le jet est caché (aucun appel de dessin). */
export const SEUIL_VISIBLE = 0.002;

/**
 * Force du jet, de 0 à 1, d'après le temps qui lui reste : `salves` bouffées égales en durée, chacune
 * vive à l'attaque (12 % de sa durée) puis qui retombe ; chaque bouffée un quart plus faible que la
 * précédente.
 */
export function forceFlamme(vie: number, regle: Pick<RetourFlammes, 'duree' | 'salves'>): number {
  if (!(vie > 0) || !(regle.duree > 0)) return 0;
  const salves = Math.max(1, Math.min(3, Math.round(regle.salves)));
  const p = Math.min(1, Math.max(0, 1 - vie / regle.duree)) * salves;
  const rang = Math.min(salves - 1, Math.floor(p));
  const q = p - rang;
  const attaque = Math.min(1, q / 0.12);
  return attaque * attaque * (3 - 2 * attaque) * (1 - q) ** 1.3 * (1 - 0.25 * rang);
}

// Un quad par sortie, posé sur l'axe du jet et tourné vers l'œil, ne sert qu'à couvrir la flamme à l'écran : la
// flamme elle-même est un volume, suivi le long du regard par le nuanceur de fragments. Elle est donc juste de dos
// (la poursuite, presque dans l'axe), de côté et de trois quarts, sans jamais s'écraser en tache.
const VERTEX = /* glsl */ `
uniform float uForce;
uniform float uTemps;
uniform float uLongueur;
uniform float uLargeur;
uniform float uCoup;
uniform float uVent;
uniform float uFeu;
uniform sampler2D uBruit;
attribute vec3 aDir;
attribute vec2 aCoin;
attribute float aGraine;
attribute float aRayon;
attribute float aBraise;
varying vec3 vOeil;
varying vec3 vRayon;
varying vec4 vForme;
varying float vGraine;
float hasard( float x ) { return fract( sin( x * 91.7 + aGraine * 37.3 ) * 4375.5 ); }
void main() {
  vGraine = aGraine;
  if ( aBraise > 0.0 ) {
    // Braises : des éclats orange crachés avec le feu, que l'air rabat vers l'arrière et qui retombent.
    float age = fract( uTemps * 1.9 + hasard( aBraise ) );
    float t = age * 0.5;
    vec3 v0 = aDir * ( 4.0 + 5.0 * hasard( aBraise + 3.1 ) ) + ( vec3( hasard( aBraise + 5.3 ), hasard( aBraise + 7.9 ), hasard( aBraise + 9.7 ) ) - 0.5 ) * 3.6;
    v0.x -= uVent * 4.0;
    vec3 vif = v0 - vec3( 0.0, 9.8 * t, 0.0 );
    vec4 p = modelViewMatrix * vec4( position + v0 * t - vec3( 0.0, 4.9 * t * t, 0.0 ), 1.0 );
    vec2 axe = ( modelViewMatrix * vec4( vif, 0.0 ) ).xy + vec2( 0.0, 1e-4 );
    vec2 sens = normalize( axe );
    float taille = ( 0.012 - 0.0012 * p.z ) * ( 1.0 - 0.6 * age ) * smoothstep( hasard( aBraise + 1.7 ), 1.0, uFeu * 1.6 ) * step( 0.01, uForce );
    p.xy += sens * ( aCoin.y * 2.0 - 1.0 ) * ( taille + min( 0.1, length( axe ) * 0.009 ) * step( 1e-5, taille ) ) + vec2( -sens.y, sens.x ) * aCoin.x * taille;
    vForme = vec4( -1.0, age, aCoin.x, aCoin.y * 2.0 - 1.0 );
    vOeil = vRayon = vec3( 0.0 );
    gl_Position = projectionMatrix * p;
    return;
  }
  // Longueur qui bat sans jamais se répéter, différente à chaque sortie ; l'allumage la gonfle.
  float bat = texture2D( uBruit, vec2( uTemps * 1.9 + aGraine * 3.0, aGraine ) ).x;
  float L = uLongueur * ( 0.7 + 0.5 * bat ) * ( 0.4 + 0.6 * uForce ) * ( 1.0 + 0.3 * uCoup );
  float R = max( uLargeur, aRayon * 2.4 ) * ( 0.6 + 0.4 * uForce ) * ( 0.92 + 0.16 * bat ) * ( 1.0 + 0.9 * uCoup );
  vec4 p0 = modelViewMatrix * vec4( position, 1.0 );
  vec3 a = normalize( ( modelViewMatrix * vec4( aDir, 0.0 ) ).xyz );
  // L'air couche vers l'arrière une flamme qui part de côté ou vers le haut (échappements latéraux, cheminées).
  vec3 vent = ( modelViewMatrix * vec4( - uVent * L, 0.0, 0.0, 0.0 ) ).xyz;
  vent -= a * dot( vent, a );
  float B = length( vent );
  vec3 b = B > 1e-3 ? vent / B : normalize( cross( a, abs( a.y ) < 0.9 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 ) ) );
  vec3 c = cross( a, b );
  vec3 p1 = p0.xyz + a * L + b * B;
  // Le quad suit l'axe du jet à l'écran (après la perspective), élargi du rayon et de la flèche de la courbe.
  float W = R * 1.25 + 0.25 * B;
  vec2 g = p1.xy * p0.z - p0.xy * p1.z;
  float lg = length( g );
  vec2 u = lg > 1e-6 ? -g / lg : vec2( 0.0, -1.0 );
  vec2 v = vec2( -u.y, u.x );
  bool bout = aCoin.y > 0.5;
  vec3 m = ( bout ? p1 : p0.xyz ) + vec3( u * ( bout ? W : -W ) + v * aCoin.x * W, 0.0 );
  vOeil = vec3( dot( -p0.xyz, a ), dot( -p0.xyz, b ), dot( -p0.xyz, c ) );
  vRayon = vec3( dot( m, a ), dot( m, b ), dot( m, c ) );
  vForme = vec4( L, R, B, aRayon );
  gl_Position = projectionMatrix * vec4( m, 1.0 );
  // Le bout du quad déborde sous la chaussée : on avance sa profondeur vers l'œil, sinon la route coupe la pointe net.
  if ( bout ) {
    vec4 devant = projectionMatrix * vec4( m * max( 0.3, 1.0 - 3.0 * W / length( m ) ), 1.0 );
    gl_Position.z = devant.z / devant.w * gl_Position.w;
  }
}`;

const FRAGMENT = /* glsl */ `
#define PAS 14
uniform float uForce;
uniform float uTemps;
uniform float uFeu;
uniform float uCoup;
uniform float uEclat;
uniform float uCoeur;
uniform float uVoile;
uniform sampler2D uBruit;
varying vec3 vOeil;
varying vec3 vRayon;
varying vec4 vForme;
varying float vGraine;
void main() {
  float L = vForme.x;
  if ( L < 0.0 ) {
    float eclat = max( 0.0, 1.0 - dot( vForme.zw, vForme.zw ) );
    gl_FragColor = vec4( mix( vec3( 7.0, 3.6, 0.9 ), vec3( 2.6, 0.4, 0.03 ), vForme.y ) * eclat * eclat, 0.0 );
    return;
  }
  float R = vForme.y;
  float B = vForme.z;
  vec3 rd = normalize( vRayon );
  // Le regard dans la flamme : entrée et sortie, au plus juste pour que les pas soient serrés. Couchée par le vent,
  // elle suit une courbe : on la redresse autour du point où le regard passe au plus près d'elle.
  float A = max( dot( rd.yz, rd.yz ), 1e-6 );
  float ici = clamp( ( vOeil.x - rd.x * dot( vOeil.yz - vec2( 0.4 * B, 0.0 ), rd.yz ) / A ) / L, 0.0, 1.0 );
  float pente = 2.0 * B * ici / L;
  vec2 o = vOeil.yz - vec2( pente * vOeil.x - B * ici * ici, 0.0 );
  vec2 e = rd.yz - vec2( pente * rd.x, 0.0 );
  float W = R * 1.3 + 0.25 * B * abs( rd.x );
  A = max( dot( e, e ), 1e-6 );
  float H = dot( o, e );
  float delta = H * H - A * ( dot( o, o ) - W * W );
  if ( delta <= 0.0 ) discard;
  delta = sqrt( delta );
  float ix = 1.0 / ( abs( rd.x ) < 1e-4 ? 1e-4 : rd.x );
  vec2 x01 = ( vec2( -0.02, L ) - vOeil.x ) * ix;
  float t0 = max( 0.0, max( ( -H - delta ) / A, min( x01.x, x01.y ) ) );
  float t1 = min( ( -H + delta ) / A, max( x01.x, x01.y ) );
  if ( t1 <= t0 ) discard;
  float pas = ( t1 - t0 ) / float( PAS );
  float grain = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) + uTemps * 7.13 );
  float bouche = clamp( vForme.w * 1.3 / R, 0.18, 0.7 );
  vec3 lumiere = vec3( 0.0 );
  float matiere = 0.0;
  for ( int i = 0; i < PAS; i ++ ) {
    vec3 q = vOeil + rd * ( t0 + ( float( i ) + 0.2 + 0.6 * grain ) * pas );
    float s = clamp( q.x / L, 0.0, 1.0 );
    vec2 p = q.yz - vec2( B * s * s, 0.0 );
    // Bruit étiré dans le sens du jet, qui file vers la pointe ; deux lectures croisées font un volume.
    float n = texture2D( uBruit, vec2( q.x * 0.38 - uTemps * 3.1, p.x * 1.7 + vGraine ) ).x * 0.5
      + texture2D( uBruit, vec2( q.x * 0.55 - uTemps * 4.3 + 0.37, p.y * 2.1 + vGraine * 1.7 ) ).x * 0.5;
    // Bouche serrée, ventre au quart, pointe effilée ; les langues se déchirent en s'éloignant.
    float r = R * mix( bouche, 1.0, smoothstep( 0.0, 0.28, s ) ) * ( 1.0 - 0.62 * smoothstep( 0.3, 1.0, s ) );
    float d = length( p ) / r;
    float corps = ( 1.0 - smoothstep( 0.2, 0.95, d + ( n - 0.5 ) * mix( 0.7, 3.4, smoothstep( 0.0, 0.7, s ) ) ) )
      * ( 1.0 - smoothstep( 0.25, 1.0, s + ( n - 0.5 ) * 0.9 ) );
    float coeur = exp( -16.0 * d * d ) * ( 1.0 - smoothstep( 0.0, 0.42, s ) );
    // Anneaux de choc : des losanges clairs et réguliers dans le cœur, propres au gaz sous pression.
    float k = abs( fract( q.x / ( 0.2 + 0.5 * R ) - 0.35 ) - 0.5 ) * 2.0;
    float choc = smoothstep( 0.4, 1.0, k - d * 1.5 ) * smoothstep( 0.03, 0.1, s ) * ( 1.0 - smoothstep( 0.35, 0.75, s ) ) * ( 1.0 - uFeu );
    vec3 bleu = mix( vec3( 0.1, 0.42, 1.0 ), vec3( 0.03, 0.16, 1.0 ), smoothstep( 0.0, 0.35, s ) );
    bleu = mix( bleu, vec3( 0.12, 0.03, 0.8 ), smoothstep( 0.35, 0.9, s + ( n - 0.5 ) * 0.4 ) );
    vec3 feu = mix( vec3( 1.0, 0.5, 0.12 ), vec3( 1.0, 0.2, 0.02 ), smoothstep( 0.1, 0.7, s + ( 0.5 - n ) * 0.6 ) );
    vec3 blanc = mix( vec3( 0.45, 0.75, 1.0 ), vec3( 1.0, 0.72, 0.34 ), uFeu );
    // Le feu orange gagne par la pointe et les langues, la bouche reste bleue la dernière ; passage net, sinon les
    // deux gaz se mélangent en rose.
    float orange = smoothstep( 0.44, 0.56, uFeu * 1.75 - ( 1.0 - s ) * 0.75 + ( n - 0.5 ) * 0.7 );
    lumiere += mix( bleu, feu, orange ) * corps * uEclat + blanc * ( coeur + 1.4 * choc ) * uCoeur;
    matiere += corps + coeur;
  }
  float part = pas / R;
  // Dans l'axe, le regard traverse toute la flamme : l'éclat sature au lieu de brûler l'image.
  float m = matiere * part;
  lumiere *= part * uForce * ( 1.0 + 0.8 * uCoup ) / ( 1.0 + 0.3 * m );
  gl_FragColor = vec4( lumiere, uForce * ( 1.0 - exp( - m * uVoile ) ) );
}`;

/** Forme et éclat d'un jet au plus fort (m, puis sans unité). */
export type FormeFlamme = Pick<RetourFlammes, 'longueur' | 'largeur' | 'eclat' | 'coeur' | 'voile'>;

export interface FlammesRig {
  mesh: Mesh<BufferGeometry, ShaderMaterial>;
  /** Forme et éclat du jet le plus fort, d'après la ligne. */
  regler: (forme: FormeFlamme) => void;
  /**
   * Force du jet (0 : caché), temps (s) qui l'anime, part de feu orange (1) ou de gaz bleu (0), coup d'allumage
   * (0 à 1), vent de la route (0 à l'arrêt). Aucune allocation.
   */
  poser: (force: number, temps: number, feu?: number, coup?: number, vent?: number) => void;
  dispose: () => void;
}

/** Braises par sortie : des quads de plus dans le même maillage. */
export const BRAISES = 12;

/**
 * Géométrie des jets : par sortie, un quad pour la flamme puis un par braise, quatre sommets chacun (bouche
 * répétée, direction, coin, graine, rayon, rang de la braise ; 0 : la flamme).
 */
export function geometrieFlammes(outlets: readonly ExhaustOutlet[]): BufferGeometry {
  const position: number[] = [];
  const dir: number[] = [];
  const coin: number[] = [];
  const graine: number[] = [];
  const rayon: number[] = [];
  const braise: number[] = [];
  const index: number[] = [];
  outlets.forEach((outlet, i) => {
    const length = Math.hypot(...outlet.direction) || 1;
    for (let rang = 0; rang <= BRAISES; rang += 1) {
      const o = braise.length;
      for (const c of [-1, 0, 1, 0, -1, 1, 1, 1]) coin.push(c);
      for (let k = 0; k < 4; k += 1) {
        position.push(...outlet.position);
        dir.push(...outlet.direction.map((x) => x / length));
        graine.push(0.11 + i * 0.37);
        rayon.push(outlet.radius ?? RAYON_SORTIE);
        braise.push(rang);
      }
      // Sens direct à l'écran (le quad est bâti face à la caméra) : (bouche gauche, bout gauche, bouche droite), etc.
      index.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('aDir', new Float32BufferAttribute(dir, 3));
  geometry.setAttribute('aCoin', new Float32BufferAttribute(coin, 2));
  geometry.setAttribute('aGraine', new Float32BufferAttribute(graine, 1));
  geometry.setAttribute('aRayon', new Float32BufferAttribute(rayon, 1));
  geometry.setAttribute('aBraise', new Float32BufferAttribute(braise, 1));
  geometry.setIndex(index);
  return geometry;
}

/** Les jets d'un véhicule : un maillage caché, prêt à cracher. */
export function creerFlammes(outlets: readonly ExhaustOutlet[], nom = 'sortie_flammes'): FlammesRig {
  const bruit = tuileDeBruit();
  const uniforms = {
    uForce: { value: 0 },
    uTemps: { value: 0 },
    uLongueur: { value: 0.4 },
    uLargeur: { value: 0.07 },
    uFeu: { value: 1 },
    uCoup: { value: 0 },
    uVent: { value: 0 },
    uBruit: { value: bruit },
    uEclat: { value: 1 },
    uCoeur: { value: 0.3 },
    uVoile: { value: 1 },
  };
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    transparent: true,
    depthWrite: false,
    // Prémultiplié : la couleur s'ajoute, l'alpha voile le fond ; l'alpha de la cible ne bouge pas.
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendEquationAlpha: AddEquation,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
    side: DoubleSide,
    fog: false,
  });
  material.name = nom;
  const mesh = new Mesh(geometrieFlammes(outlets), material);
  mesh.name = nom;
  // Calque 0 gardé : la route mouillée renvoie la flamme.
  mesh.layers.enable(ATMOSPHERE_LAYER);
  // Les quads sont étirés par le nuanceur : la sphère englobante des bouches ne les contient pas.
  mesh.frustumCulled = false;
  mesh.renderOrder = 11;
  mesh.visible = false;
  return {
    mesh,
    regler: (forme) => {
      uniforms.uLongueur.value = forme.longueur;
      uniforms.uLargeur.value = forme.largeur;
      uniforms.uEclat.value = forme.eclat;
      uniforms.uCoeur.value = forme.coeur;
      uniforms.uVoile.value = forme.voile;
    },
    poser: (force, temps, feu = 1, coup = 0, vent = 0) => {
      uniforms.uForce.value = force;
      uniforms.uTemps.value = temps;
      uniforms.uFeu.value = feu;
      uniforms.uCoup.value = coup;
      uniforms.uVent.value = vent;
      mesh.visible = force > SEUIL_VISIBLE;
    },
    dispose: () => {
      mesh.geometry.dispose();
      material.dispose();
      bruit.dispose();
    },
  };
}

/** Compile le programme d'un objet caché (montré le temps de la compilation) : rien à compiler au premier jet. */
export function compileHidden(object: Object3D, gl: WebGLRenderer, camera: Camera, scene: Scene): void {
  const visible = object.visible;
  object.visible = true;
  gl.compile(object, camera, scene);
  object.visible = visible;
}

/**
 * Garage (src/scene/vehicle/VehicleModel.tsx) : au lâcher d'un coup de gaz tenu dans Mécanique ·
 * Échappement (src/ui/echappement/flammesGarage.ts compte les tirs), la ligne libre crache par les
 * sorties déclarées, comme en sortie. Les jets sont posés dans la caisse ; le garage, rendu à la demande,
 * redemande une image tant qu'un jet brûle. La scène publie `data-flammes-garage` (tirs vus) et
 * `data-flamme-garage` (« oui » tant qu'un jet brûle) pour les parcours. Rien sans sortie déclarée.
 */
export function useFlammesGarage(root: Object3D, vehicle: VehicleManifest, invalidate: () => void): void {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene) as Scene;
  const regle = useBuilds((state) => ligneDe(state.builds[vehicle.id]).flammes ?? null);
  const outlets = vehicle.exhaust?.outlets;
  // Les jets ne sont faits que pour une ligne qui crache : rien à compiler sinon.
  const rig = useMemo(() => (regle && outlets && outlets.length > 0 ? creerFlammes(outlets) : null), [outlets, regle]);
  useEffect(() => () => rig?.dispose(), [rig]);
  const tirs = useTirsGarage((state) => state.tirs);
  const vivant = useRef({ vie: 0, vus: tirs, brule: false, stage: null as HTMLElement | null });
  useLayoutEffect(() => {
    if (!rig || !regle) return undefined;
    rig.regler(regle);
    const caisse = root.getObjectByName('caisse') ?? root;
    caisse.add(rig.mesh);
    compileHidden(rig.mesh, gl, camera, scene);
    return () => {
      caisse.remove(rig.mesh);
    };
  }, [rig, regle, root, gl, camera, scene]);
  useLayoutEffect(() => {
    const stage = gl.domElement.closest<HTMLElement>('.stage');
    const v = vivant.current;
    v.stage = stage;
    return () => {
      if (stage) {
        delete stage.dataset.flammesGarage;
        delete stage.dataset.flammeGarage;
      }
      v.stage = null;
    };
  }, [gl]);
  // Un tir de plus : le jet part (si la ligne crache et que le véhicule a des sorties).
  useEffect(() => {
    const v = vivant.current;
    if (tirs === v.vus) return;
    v.vus = tirs;
    if (!rig || !regle) return;
    v.vie = regle.duree;
    if (v.stage) v.stage.dataset.flammesGarage = String(tirs);
    invalidate();
  }, [tirs, rig, regle, invalidate]);
  useFrame((state, delta) => {
    const v = vivant.current;
    if (!rig || !regle || (v.vie <= 0 && !v.brule)) return;
    v.vie = Math.max(0, v.vie - Math.min(0.1, delta));
    const force = forceFlamme(v.vie, regle);
    rig.poser(force, state.clock.elapsedTime);
    const allume = force > SEUIL_VISIBLE;
    if (allume !== v.brule) {
      v.brule = allume;
      if (v.stage) v.stage.dataset.flammeGarage = allume ? 'oui' : 'non';
    }
    // Rendu à la demande : une image de plus tant que le jet brûle (et une pour l'éteindre).
    if (v.vie > 0) invalidate();
  });
}
