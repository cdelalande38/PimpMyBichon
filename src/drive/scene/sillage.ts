// Eau chassée par les pneus. Un tirage déterministe par particule, deux jets
// dans le repère du véhicule. Seule l'horloge de simulation les fait avancer.
import { BufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3 } from 'three';
import { ATMOSPHERE_LAYER } from '../../render/layers.ts';

const VERTEX = /* glsl */ `
uniform vec3 essieu;
uniform float temps;
uniform float vitesse;
uniform float force;
uniform float feux;
varying vec2 disque;
varying vec4 voile;
void main() {
  float id = float(gl_InstanceID);
  vec4 hasard = fract((id+1.0)*vec4(0.75488,0.56984,0.43858,0.83519));
  float droite = mod(id,2.0);
  float fin = step(62.0,id);
  float duree = mix(0.15,0.32,hasard.z);
  float age = fract(temps/duree + hasard.x);
  float t = age*duree;
  float distanceM = t*vitesse*(0.82+0.24*hasard.w);
  float cote = mix(essieu.y,essieu.z,droite);
  float hauteur = 0.051 + t*(1.15+1.92*hasard.y) - 4.905*t*t;
  float largeur = (hasard.w-0.5)*(0.18 + t*4.2) + sign(cote)*t*0.68;
  vec3 p = vec3(essieu.x-0.14-distanceM,hauteur,cote+largeur);
  vec4 vue = modelViewMatrix * vec4(p,1.0);
  float taille = mix(0.096+0.38*age,0.004+hasard.z*0.007,fin);
  disque = position.xy;
  // Les gouttes s'étirent dans leur direction de déplacement à l'écran.
  vec3 vitesseVue = mat3(modelViewMatrix)*vec3(-vitesse,1.15+1.92*hasard.y-9.81*t,largeur);
  vec2 direction = normalize(vitesseVue.xy+vec2(0.0001));
  float trait = fin*min(length(vitesseVue.xy)*0.0015,0.032);
  vec2 decalage = disque*taille + direction*dot(disque,direction)*trait;
  vue.xy += vec2(decalage.x,decalage.y*min(1.0,hauteur/max(0.001,taille+trait)));
  gl_Position = projectionMatrix * vue;
  float rouge = feux*(1.0-smoothstep(0.42,2.1,distanceM));
  vec3 couleur = mix(vec3(0.52,0.62,0.85),vec3(1.24,0.14,0.11),rouge);
  float opacite = mix(0.078,0.54,fin)*force*smoothstep(0.0,0.12,age)*(1.0-smoothstep(0.26,1.0,age));
  voile = vec4(couleur*(1.0+fin*0.85),opacite);
}`;

const FRAGMENT = /* glsl */ `
varying vec2 disque;
varying vec4 voile;
void main() {
  float a = max(0.0,1.0-dot(disque,disque));
  gl_FragColor = vec4(voile.rgb,voile.a*a*a);
}`;

export class Sillage {
  readonly essieu = new Vector3();
  private readonly reglages = {
    essieu: { value: this.essieu },
    temps: { value: 0 }, vitesse: { value: 0 }, force: { value: 0 }, feux: { value: 0 },
  };
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor() {
    const geo = new InstancedBufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0]),3));
    geo.setIndex([0,1,2, 0,2,3]);
    geo.instanceCount = 222;
    this.mesh = new Mesh(geo, new ShaderMaterial({
      uniforms: this.reglages, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, depthWrite: false,
    }));
    this.mesh.name = 'eau_pneus';
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(ATMOSPHERE_LAYER);
  }

  suivre(temps: number, vitesse: number, pluie: number, feux: number): void {
    const force = pluie * Math.min(1, Math.max(0, (vitesse-3)/16));
    this.mesh.visible = force > 0.01 && this.essieu.x < 0;
    if (!this.mesh.visible) return;
    this.reglages.temps.value = temps;
    this.reglages.vitesse.value = Math.min(36, vitesse);
    this.reglages.force.value = force;
    this.reglages.feux.value = feux;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
