// Gouttes dans la couche réfléchissante de la tôle et du vitrage extérieur.
// On coupe deux champs de petites sphères par la surface de la pièce. Aucun UV
// requis, aucun déplacement du motif avec la caméra ou le parcours.
import { Box3, type MeshStandardMaterial } from 'three';

const CHAMP = /* glsl */ `
uniform float pmbEauCaisse;
uniform vec3 pmbSecMin;
uniform vec3 pmbSecMax;
varying vec3 vSurfaceLocale;

// Centre décalé dans chaque cellule, rayon variable. Le rayon maximal reste
// inférieur à la marge du centre pour ne jamais tronquer une goutte au bord.
vec4 bille(vec3 p) {
  vec3 h = fract(floor(p)*vec3(0.1031,0.1030,0.0973));
  h += dot(h,h.yzx+33.33);
  h = fract((h.xxy+h.yxx)*h.zyx);
  float r = 0.115 + 0.15*fract(h.x*7.37+h.z*3.1);
  vec3 d = (fract(p)-0.5-(h-0.5)*0.46)/r;
  return vec4(d, dot(d,d));
}
`;

const RELIEF = /* glsl */ `
float pmbPerle = 0.0;
float pmbBord = 0.0;
float pmbPoint = 0.0;
if (pmbEauCaisse > 0.001) {
  vec3 dx = dFdx(vSurfaceLocale);
  vec3 dy = dFdy(vSurfaceLocale);
  vec3 vx = dFdx(-vViewPosition);
  vec3 vy = dFdy(-vViewPosition);
  float taille = max(length(dx),length(dy));
  float proche = 1.0-smoothstep(0.006,0.021,taille);
  // L'eau forme un film, même lorsque les gouttes ne sont plus résolues.
  float eau = pmbEauCaisse * smoothstep(0.11,0.28,opacity);
  // Au sec dans l'habitacle (à deux millimètres près).
  if (all(greaterThan(vSurfaceLocale, pmbSecMin-0.002)) && all(lessThan(vSurfaceLocale, pmbSecMax+0.002))) eau = 0.0;
  roughnessFactor = mix(roughnessFactor, max(0.055,roughnessFactor*0.52), eau);
  if (proche > 0.0) {
    vec4 a = bille(vSurfaceLocale*19.0);
    vec4 b = bille(vSurfaceLocale*43.0+12.6);
    float fin = 1.0-smoothstep(0.002,0.009,taille);
    bool petite = b.w < a.w && b.w < 1.25 && fin > 0.0;
    vec4 g = petite ? b : a;
    float bord = clamp(taille*65.0,0.08,0.65);
    pmbPerle = (1.0-smoothstep(1.0-bord,1.0+bord,g.w))*proche*eau;
    if (petite) pmbPerle *= fin;
    vec2 pente = vec2(dot(g.xyz,dx)/max(length(dx),1e-6),dot(g.xyz,dy)/max(length(dy),1e-6));
    vec3 courbe = normalize(vx)*pente.x + normalize(vy)*pente.y;
    courbe -= normal*dot(normal,courbe);
    normal = normalize(normal + pmbPerle*0.39*courbe);
    #ifdef USE_CLEARCOAT
      clearcoatNormal = normalize(clearcoatNormal + pmbPerle*1.25*courbe);
    #endif
    pmbBord = pmbPerle*smoothstep(0.24,0.91,g.w);
    vec2 spot = pente-vec2(-0.2,0.34);
    pmbPoint = pmbPerle*(exp2(-11.0*dot(spot,spot))+0.32*smoothstep(0.31,0.74,-pente.y));
  }
}
`;

const REFLET = /* glsl */ `
outgoingLight *= 1.0 - 0.46*pmbBord;
outgoingLight += (0.18 + min(0.82,length(outgoingLight))) * vec3(0.81,0.91,1.0)*pmbPoint;
diffuseColor.a += (1.0-diffuseColor.a)*0.7*pmbPerle;
`;

/** Conserve le traitement du vernis et de la vitre. Une seule variante pour
 * toute la course, même lors d'un changement de météo à la volée.
 * `sec` : boîte abritée, dans le repère du véhicule (vide : rien ne l'est). */
export function gouttes(material: MeshStandardMaterial, pluie: { value: number }, sec = new Box3()): void {
  const appliquer = material.onBeforeCompile;
  const cle = material.customProgramCacheKey();
  material.customProgramCacheKey = () => cle + '+gouttes';
  material.onBeforeCompile = (shader, renderer) => {
    appliquer.call(material, shader, renderer);
    shader.uniforms.pmbEauCaisse = pluie;
    shader.uniforms.pmbSecMin = { value: sec.min };
    shader.uniforms.pmbSecMax = { value: sec.max };
    shader.vertexShader = 'varying vec3 vSurfaceLocale;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      `vSurfaceLocale = transformed * vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
       #include <project_vertex>`,
    );
    shader.fragmentShader = CHAMP + shader.fragmentShader
      .replace('#include <lights_physical_fragment>', RELIEF + '\n#include <lights_physical_fragment>')
      .replace('#include <opaque_fragment>', REFLET + '\n#include <opaque_fragment>');
  };
}
