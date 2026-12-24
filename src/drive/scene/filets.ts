// Filets clairs qui filent au ras du sol, de part et d'autre de la chaussée : la route défile moins vite que ne le dit le
// cadran (allure réduite, src/drive/contrat.ts), eux vont à la vitesse du cadran. Posés le long du rail, au-delà du bord :
// jamais sur la route, même en courbe, ni au centre de l'image. Un seul maillage instancié, rien d'alloué par image.
import { BufferAttribute, DoubleSide, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2, Vector4 } from 'three';
import { ATMOSPHERE_LAYER } from '../../render/layers.ts';
import { vitesseLue, type DriveMotion, type Rail, type RailPose } from '../contrat.ts';
import { createPose } from '../rail.ts';

export const FILETS = {
  nombre: 84,
  /** Vitesse au cadran où ils apparaissent, et où ils sont tous là (m/s : 80 et 200 km/h). */
  debut: 80 / 3.6,
  plein: 200 / 3.6,
  /** Points du rail suivis : combien, leur écart (m), et le premier, derrière le véhicule (m). */
  points: 9,
  pas: 5,
  derriere: 5,
} as const;
const LONG = (FILETS.points - 1) * FILETS.pas;

/** Force des filets, 0 à 1 : nulle sous 80 km/h au cadran, et quand le véhicule avance à la vitesse du cadran (Rodéo). */
export function intensiteFilets(lue: number, vraie: number): number {
  if (!(lue > FILETS.debut) || !(lue > vraie)) return 0;
  const x = Math.min(1, (lue - FILETS.debut) / (FILETS.plein - FILETS.debut));
  return x * x * (3 - 2 * x) * Math.min(1, 4 * (1 - vraie / lue));
}

const VERTEX = /* glsl */ `
uniform vec4 axe[${FILETS.points}];
uniform vec2 gauche[${FILETS.points}];
uniform float avance;
uniform float trait;
uniform float force;
varying vec2 bord;
varying float voile;
vec3 place(float u, float lateral, float hauteur) {
  float k = clamp(u / ${FILETS.pas.toFixed(1)}, 0.0, ${(FILETS.points - 1.001).toFixed(3)});
  int i = int(k);
  vec4 p = mix(axe[i], axe[i + 1], k - float(i));
  vec2 g = mix(gauche[i], gauche[i + 1], k - float(i)) * sign(lateral) * (p.w + abs(lateral));
  return vec3(p.x + g.x, p.y + hauteur, p.z + g.y);
}
void main() {
  float id = float(gl_InstanceID);
  vec4 hasard = fract((id + 1.0) * vec4(0.75488, 0.56984, 0.43858, 0.83519));
  float course = hasard.x * ${LONG.toFixed(1)} - avance;
  float tour = floor(course / ${LONG.toFixed(1)});
  float u = course - tour * ${LONG.toFixed(1)};
  // Un autre écart et une autre hauteur à chaque passage : le motif ne se répète pas.
  vec2 sort = fract(hasard.yz - tour * vec2(0.61803, 0.41421));
  float lateral = (mod(id, 2.0) * 2.0 - 1.0) * (0.25 + 2.0 * sort.x);
  float hauteur = 0.1 + 0.5 * sort.y;
  vec4 a = projectionMatrix * modelViewMatrix * vec4(place(u, lateral, hauteur), 1.0);
  vec4 b = projectionMatrix * modelViewMatrix * vec4(place(u + trait, lateral, hauteur), 1.0);
  bord = position.xy;
  voile = 0.0;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (a.w < 1.2 || b.w < 1.2) return;
  float format = projectionMatrix[1][1] / projectionMatrix[0][0];
  vec2 sens = normalize((b.xy / b.w - a.xy / a.w) * vec2(format, 1.0) + vec2(1e-6));
  vec4 p = position.y < 0.0 ? a : b;
  float centre = abs(p.x / p.w);
  voile = force * smoothstep(0.24, 0.44, centre) * smoothstep(0.0, 3.0, u) * (1.0 - smoothstep(${(LONG - 14).toFixed(1)}, ${LONG.toFixed(1)}, u + trait));
  float demi = max(0.002, 0.006 * projectionMatrix[1][1] / p.w);
  p.xy += vec2(-sens.y / format, sens.x) * position.x * demi * p.w;
  gl_Position = p;
}`;

const FRAGMENT = /* glsl */ `
uniform float jour;
varying vec2 bord;
varying float voile;
void main() {
  float a = voile * (1.0 - bord.x * bord.x) * (1.0 - bord.y * bord.y);
  gl_FragColor = vec4(mix(vec3(0.42, 0.50, 0.66), vec3(1.0, 1.0, 0.97), jour), a * mix(0.58, 0.48, jour));
}`;

export class Filets {
  private readonly pose: RailPose = createPose();
  private readonly axe = Array.from({ length: FILETS.points }, () => new Vector4());
  private readonly gauche = Array.from({ length: FILETS.points }, () => new Vector2());
  private readonly reglages = {
    axe: { value: this.axe }, gauche: { value: this.gauche },
    avance: { value: 0 }, trait: { value: 0 }, force: { value: 0 }, jour: { value: 0 },
  };
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor() {
    const geo = new InstancedBufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.instanceCount = FILETS.nombre;
    this.mesh = new Mesh(geo, new ShaderMaterial({
      uniforms: this.reglages, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide,
    }));
    this.mesh.name = 'filets_vitesse';
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(ATMOSPHERE_LAYER);
  }

  /** Une image : `permis` faux (autre caméra, marche arrière, scène allégée) les cache ; `jour` de 0 à 1. */
  suivre(rail: Rail, motion: DriveMotion, dt: number, jour: number, permis: boolean): void {
    const lue = vitesseLue(motion);
    const force = permis ? intensiteFilets(lue, motion.speed) : 0;
    this.mesh.visible = force > 0.01;
    if (!this.mesh.visible) return;
    const r = this.reglages;
    r.avance.value = (r.avance.value + lue * dt) % (LONG * 500);
    // Pose de 1/25 s : 2,2 m à 200 km/h.
    r.trait.value = Math.min(3, lue * 0.04);
    r.force.value = force;
    r.jour.value = jour;
    const { pose, axe, gauche } = this;
    for (let i = 0; i < FILETS.points; i += 1) {
      rail.poseAt(motion.s - FILETS.derriere + i * FILETS.pas, pose);
      const [x, y, z] = pose.position;
      if (i === 0) this.mesh.position.set(x, y, z);
      const o = this.mesh.position;
      axe[i]!.set(x - o.x, y - o.y, z - o.z, pose.rive ?? pose.width / 2);
      const plat = Math.hypot(pose.tangent[0], pose.tangent[2]) || 1;
      gauche[i]!.set(pose.tangent[2] / plat, -pose.tangent[0] / plat);
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
