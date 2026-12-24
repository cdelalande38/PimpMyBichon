// Traînées des lumières de la ville sur son fleuve, la nuit : une par lanterne, arche ou monument du bord de
// l'eau (route.json, « reflets », tools/maps/), couchée sur l'eau entre le pied de la lumière et l'œil. Un seul
// appel de dessin pour toute la carte, à tous les niveaux de qualité (le miroir planaire, lui, manque en économie).

import { AdditiveBlending, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { MAP_REFLET_STRIDE, type MapRoute } from '../../data/mapTypes.ts';
import { NO_MIRROR_LAYER } from '../../render/layers.ts';

const VERTEX = /* glsl */ `
uniform float uNiveau;
uniform float uPortee;
attribute vec3 aFoyer;
attribute vec3 aTeinte;
varying vec3 vTeinte;
varying vec4 vEau;
varying vec3 vMiroir;
void main() {
  vec2 v = cameraPosition.xz - aFoyer.xy;
  float D = max( length( v ), 1e-3 );
  v /= D;
  float oeil = max( cameraPosition.y - uNiveau, 0.5 );
  float part = mix( 0.03, 0.97, position.y + 0.5 );
  // Largeur : la même pente de ride, prise en travers.
  float large = 0.18 * mix( aFoyer.z, oeil, part );
  vec2 c = aFoyer.xy + v * part * D + vec2( -v.y, v.x ) * position.x * 2.0 * large;
  vEau = vec4( part * D, position.x * 2.0 * large, position.x * 2.0, aFoyer.x + aFoyer.y );
  vMiroir = vec3( aFoyer.z, oeil, D );
  // De près, les traînées se recouvrent : adoucies, l'eau ne brûle pas.
  vTeinte = aTeinte * mix( 0.45, 1.0, smoothstep( 20.0, 120.0, D ) ) * ( 1.0 - smoothstep( uPortee * 0.6, uPortee, D ) );
  gl_Position = projectionMatrix * viewMatrix * vec4( c.x, uNiveau + 0.06, c.y, 1.0 );
}`;

const FRAGMENT = /* glsl */ `
uniform float uTemps;
uniform float uOn;
varying vec3 vTeinte;
varying vec4 vEau;
varying vec3 vMiroir;
void main() {
  float bord = 1.0 - vEau.z * vEau.z;
  // Pente de la ride qui renverrait la lumière à l'œil d'ici : nulle au miroir, plus rare quand elle se redresse.
  float pente = 0.5 * ( vMiroir.x / vEau.x - vMiroir.y / max( vMiroir.z - vEau.x, 0.1 ) );
  float profil = exp( -pente * pente * 22.0 );
  // Rides en travers : des éclats serrés qui glissent, fondus en une traînée quand ils passent sous le pixel.
  float s = vEau.x * 2.3 + 1.7 * sin( vEau.y * 1.1 + uTemps * 0.9 + vEau.w ) + 0.9 * sin( vEau.x * 0.61 - uTemps * 1.3 );
  float eclat = pow( 0.5 + 0.5 * sin( s + uTemps * 1.6 ), 3.0 ) * 1.5;
  float fin = 1.0 - smoothstep( 0.8, 3.0, fwidth( vEau.x * 2.3 ) );
  gl_FragColor = vec4( vTeinte * ( bord * bord * profil * mix( 0.5, 0.1 + eclat, fin ) * uOn ), 1.0 );
}`;

/** Traînées d'une carte, ou `null` sans fleuve. */
export function createReflets(route: Pick<MapRoute, 'reflets' | 'fleuve'>, temps: { value: number }, portee: number): Mesh<InstancedBufferGeometry, ShaderMaterial> | null {
  const l = route.reflets;
  if (!l?.length || route.fleuve === undefined) return null;
  const n = Math.floor(l.length / MAP_REFLET_STRIDE);
  const foyers = new Float32Array(n * 3);
  const teintes = new Float32Array(n * 3);
  const c = new Color();
  for (let i = 0; i < n; i += 1) {
    const o = i * MAP_REFLET_STRIDE;
    foyers.set(l.slice(o, o + 3), i * 3);
    c.set(l[o + 3] ?? 0).toArray(teintes, i * 3);
  }
  const plan = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(plan.getIndex());
  geometry.setAttribute('position', plan.getAttribute('position'));
  geometry.setAttribute('aFoyer', new InstancedBufferAttribute(foyers, 3));
  geometry.setAttribute('aTeinte', new InstancedBufferAttribute(teintes, 3));
  geometry.instanceCount = n;
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uNiveau: { value: route.fleuve }, uPortee: { value: portee }, uTemps: temps, uOn: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    // Couchées sur l'eau : tirées vers l'œil, elles ne s'y battent pas.
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -8,
    side: DoubleSide,
    fog: false,
  });
  material.name = 'nuit_reflets';
  const mesh = new Mesh(geometry, material);
  mesh.name = 'sortie_reflets';
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.layers.set(NO_MIRROR_LAYER);
  return mesh;
}
