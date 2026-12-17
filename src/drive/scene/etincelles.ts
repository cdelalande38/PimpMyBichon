// Projection balistique dans le monde. Une particule déjà émise ne suit
// plus la caisse quand le joueur se dégage ou change de côté.
import { AdditiveBlending, BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import type { MapRoute } from '../../data/mapTypes.ts';
import { ATMOSPHERE_LAYER } from '../../render/layers.ts';
import type { DriveMotion, RailPose, VehicleFrame } from '../contrat.ts';

export function bordDur(route: MapRoute, pose: RailPose, cote: number): boolean {
  if (!cote) return false;
  if (pose.urban || pose.ground !== 'sol') return true;
  const g = route.glissieres;
  const masque = g?.cotes[Math.floor(pose.s / g.pas)] ?? 0;
  return (masque & (cote > 0 ? 1 : 2)) !== 0;
}

const VERTEX = /* glsl */ `
attribute vec4 depart;
attribute vec4 vitesse;
uniform float temps;
varying vec2 uvTrait;
varying float age;
void main() {
  float t = temps - depart.w;
  age = t / max(0.001, vitesse.w);
  if (vitesse.w <= 0.0 || age >= 1.0 || t < 0.0) {
    gl_Position = vec4(2.,2.,2.,1.);
    return;
  }
  vec3 p = depart.xyz + vitesse.xyz * t;
  float chute = 4.905*t*t;
  p.y -= chute;
  vec4 vue = viewMatrix * vec4(p,1.);
  vec3 v = mat3(viewMatrix) * (vitesse.xyz - vec3(0.,9.81*t,0.));
  vec2 axe = normalize(v.xy + vec2(0.0001));
  float epaisseur = (0.018 + min(0.016,-vue.z * 0.0011)) * (1.-0.5*age);
  float longueur = min(0.20, epaisseur + length(v.xy)*0.016);
  vue.xy += axe * position.x * longueur + vec2(-axe.y,axe.x) * position.y * epaisseur;
  uvTrait = position.xy;
  gl_Position = projectionMatrix * vue;
}`;
const FRAGMENT = /* glsl */ `
varying vec2 uvTrait;
varying float age;
void main() {
  float noyau = max(0., 1.-dot(uvTrait,uvTrait));
  vec3 teinte = mix(vec3(6.,2.8,0.45), vec3(2.4,0.35,0.025), age);
  gl_FragColor = vec4(teinte, noyau*noyau*(1.-age*age));
}`;

export class Etincelles {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly depart: InstancedBufferAttribute;
  private readonly vitesse: InstancedBufferAttribute;
  private readonly temps = { value: 0 };
  private prochain = 0;
  private reste = 0;
  private precedent = 0;
  private fin = 0;
  private graine = 1;

  private readonly leger: boolean;

  constructor(leger: boolean) {
    this.leger = leger;
    const geo = new InstancedBufferGeometry();
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.instanceCount = leger ? 24 : 72;
    const tampon = () => new InstancedBufferAttribute(new Float32Array(geo.instanceCount * 4), 4).setUsage(DynamicDrawUsage);
    this.depart = tampon();
    this.vitesse = tampon();
    geo.setAttribute('depart', this.depart);
    geo.setAttribute('vitesse', this.vitesse);
    this.mesh = new Mesh(
      geo,
      new ShaderMaterial({
        uniforms: { temps: this.temps },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.mesh.name = 'etincelles_bord';
    this.mesh.layers.set(ATMOSPHERE_LAYER);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  private hasard() {
    this.graine = (Math.imul(this.graine, 1664525) + 1013904223) >>> 0;
    return this.graine / 4294967296;
  }

  suivre(dt: number, cote: number, m: DriveMotion, cadre: VehicleFrame) {
    if (dt <= 0) return;
    const t = (this.temps.value += dt);
    this.mesh.visible = t < this.fin;
    if (!cote || m.speed < 2 || m.finished) {
      this.precedent = this.reste = 0;
      return;
    }
    const sens = m.reversing ? -1 : 1;
    const angle = Math.max(0, sens * cote * (m.travelYaw ?? 0));
    const force = Math.min(1, m.speed / 28) * (0.48 + 0.52 * Math.min(1, angle / 0.18));
    const densite = this.leger ? 0.32 : 1;
    if (cote !== this.precedent) this.reste = 1 + densite * (5 + 13 * force);
    this.precedent = cote;
    this.reste += dt * densite * (26 + 145 * force);
    if (this.reste < 1) return;
    const c = Math.cos(cadre.heading),
      s = Math.sin(cadre.heading);
    // +X avant, +Z droite, contact positif à gauche. Le coin qui
    // dépasse peut être le coin arrière pendant une dérive.
    const nez = Math.max(-1, Math.min(1, cote * (m.yaw ?? 0) * 14)) * cadre.halfLength * 0.68;
    const lateral = -cote * (cadre.halfWidth + 0.06);
    const [x, y, z] = cadre.position;
    while (this.reste >= 1) {
      this.reste--;
      const i = this.prochain;
      this.prochain = (i + 1) % this.mesh.geometry.instanceCount;
      const avant = nez + (this.hasard() - 0.5) * 0.32;
      const recul = -sens * (1.8 + this.hasard() * Math.min(10, m.speed * 0.42));
      const ecart = -cote * (0.5 + this.hasard() * 4.2);
      const vertical = 0.45 + this.hasard() * (1.6 + force * 1.8);
      const duree = 0.095 + this.hasard() * 0.22;
      this.depart.setXYZW(
        i,
        x + c * avant + s * lateral,
        y + avant * Math.sin(cadre.pitch) + 0.19 + this.hasard() * 0.19,
        z - s * avant + c * lateral,
        t,
      );
      this.vitesse.setXYZW(i, c * recul + s * ecart, vertical + recul * Math.sin(cadre.pitch), -s * recul + c * ecart, duree);
      this.fin = Math.max(this.fin, t + duree);
    }
    this.depart.needsUpdate = this.vitesse.needsUpdate = true;
    this.mesh.visible = true;
  }

  reset() {
    this.mesh.visible = false;
    this.vitesse.array.fill(0);
    this.vitesse.needsUpdate = true;
    this.prochain = this.precedent = this.reste = this.fin = this.temps.value = 0;
    this.graine = 1;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
