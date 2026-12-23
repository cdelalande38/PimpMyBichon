// Traces que laissent les pneus arrière en glisse (src/drive/scene/glisse.ts dit où et combien) : des rubans de gomme
// sombres sur la chaussée, discrets sur le mouillé, un sillon clair sur la neige. Un anneau de tronçons : la longueur
// est bornée, et les plus vieux s'effacent avant d'être repris. Le ruban multiplie ce qui est déjà dessiné dessous
// (résultat = sol × (1 + force × (teinte - 1))) : il prend la lumière de la chaussée sans la recalculer. Un seul
// appel de dessin, rien d'alloué par image.

import { AddEquation, BufferAttribute, CustomBlending, DstColorFactor, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, ZeroFactor } from 'three';
import { ATMOSPHERE_LAYER } from '../../render/layers.ts';
import { BRUIT_DECOR } from './materiaux.ts';

/** Tronçons gardés au plus, tous pneus confondus, et leur longueur (m) : environ 90 m par pneu, 50 m en économie. */
export const TRONCONS = { eco: 120, complet: 330 } as const;
const PAS = { eco: 0.85, complet: 0.55 } as const;
/** Temps au bout duquel une trace a disparu (s). */
const DUREE = 16;
/**
 * Le ruban suit le rail, au ras des bords de la chaussée ; elle est bombée de 6 cm à l'axe (tools/maps/build.mjs) : posé
 * au milieu (m), il est avancé vers l'œil en profondeur seulement, comme la lueur des néons, pour ne pas s'y enfoncer.
 */
const HAUSSE = 0.04;

const VERTEX = /* glsl */ `
attribute vec4 debut;
attribute vec4 fin;
attribute vec4 cotes;
attribute vec4 suite;
uniform float temps;
uniform float rang;
uniform float anneau;
varying vec2 place;
varying vec2 encre;
void main() {
  vec4 m = mix( debut, fin, position.x );
  float age = temps - suite.x;
  float vieux = ( rang - suite.y ) / anneau;
  float force = m.w * ( 1.0 - smoothstep( ${(DUREE * 0.3).toFixed(1)}, ${DUREE.toFixed(1)}, age ) ) * ( 1.0 - smoothstep( 0.7, 0.97, vieux ) );
  force *= 1.0 - smoothstep( 60.0, 130.0, distance( m.xyz, cameraPosition ) );
  gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
  if ( force < 0.004 ) return;
  vec2 c = mix( cotes.xy, cotes.zw, position.x );
  place = vec2( position.y, suite.z + position.x * distance( debut.xz, fin.xz ) );
  encre = vec2( force, suite.w );
  vec4 vue = viewMatrix * vec4( m.x + c.x * position.y, m.y + ${HAUSSE.toFixed(3)}, m.z + c.y * position.y, 1.0 );
  float loin = length( vue.xyz );
  vue.xyz *= max( 0.05, loin * 0.99 - 0.3 ) / max( loin, 1e-4 );
  gl_Position = projectionMatrix * vue;
}`;

const FRAGMENT = /* glsl */ `
varying vec2 place;
varying vec2 encre;
${BRUIT_DECOR}
void main() {
  // Bords usés, stries dans le sens de la marche, grain de l'enrobé qui perce.
  float grain = pmbNoise( vec2( place.x * 4.0 + 11.0, place.y * 9.0 ) );
  float stries = pmbNoise( vec2( place.x * 5.0 + 3.0, place.y * 0.7 ) );
  float bord = 1.0 - smoothstep( 0.45 + 0.35 * grain, 1.0, abs( place.x ) );
  float a = encre.x * bord * ( 0.62 + 0.38 * stries ) * ( 0.75 + 0.25 * grain );
  gl_FragColor = vec4( vec3( encre.y * a ), a );
}`;

/** Le ruban d'un pneu : où commence son tronçon en cours. Réécrit sur place. */
export class Ruban {
  /** Tronçon en cours dans l'anneau ; -1 : le pneu ne marque pas. */
  vif = -1;
  x = 0;
  y = 0;
  z = 0;
  force = 0;
  longueur = 0;
  /** Demi-largeur au début du tronçon (monde, à plat) ; nulle au premier. */
  nx = 0;
  nz = 0;
}

export class Traces {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly debut: InstancedBufferAttribute;
  private readonly fin: InstancedBufferAttribute;
  private readonly cotes: InstancedBufferAttribute;
  private readonly suite: InstancedBufferAttribute;
  private readonly temps = { value: 0 };
  private readonly rang = { value: 0 };
  private readonly pas: number;
  private jusqua = 0;

  constructor(leger: boolean) {
    this.pas = leger ? PAS.eco : PAS.complet;
    const geo = new InstancedBufferGeometry();
    // Face au ciel : le travers du ruban est à droite de la marche.
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    // x : du début (0) à la fin (1) du tronçon ; y : d'un bord à l'autre.
    geo.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    geo.instanceCount = leger ? TRONCONS.eco : TRONCONS.complet;
    const tampon = () => new InstancedBufferAttribute(new Float32Array(geo.instanceCount * 4), 4).setUsage(DynamicDrawUsage);
    geo.setAttribute('debut', (this.debut = tampon()));
    geo.setAttribute('fin', (this.fin = tampon()));
    geo.setAttribute('cotes', (this.cotes = tampon()));
    geo.setAttribute('suite', (this.suite = tampon()));
    this.mesh = new Mesh(
      geo,
      new ShaderMaterial({
        uniforms: { temps: this.temps, rang: this.rang, anneau: { value: geo.instanceCount } },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: DstColorFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendSrcAlpha: ZeroFactor,
        blendDstAlpha: OneFactor,
      }),
    );
    this.mesh.name = 'traces_pneus';
    this.mesh.layers.set(ATMOSPHERE_LAYER);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
  }

  avancer(dt: number): void {
    this.temps.value += dt;
    this.mesh.visible = this.temps.value < this.jusqua;
  }

  private prendre(): number {
    const i = this.rang.value % this.mesh.geometry.instanceCount;
    this.rang.value += 1;
    return i;
  }

  /** Le pneu du ruban touche la chaussée en (x, y, z) : `force` (0 à 1), demi-largeur (m), `teinte` (0 : gomme ; plus de 1 : éclaircit). */
  tirer(r: Ruban, x: number, y: number, z: number, force: number, demi: number, teinte: number): void {
    if (r.vif < 0) {
      if (force <= 0.02) return;
      r.x = x;
      r.y = y;
      r.z = z;
      r.force = r.nx = r.nz = 0;
      r.vif = this.prendre();
      return;
    }
    const dx = x - r.x;
    const dz = z - r.z;
    const long = Math.hypot(dx, dz);
    if (long < 0.05) return;
    const nx = (-dz / long) * demi;
    const nz = (dx / long) * demi;
    if (r.nx === 0 && r.nz === 0) {
      r.nx = nx;
      r.nz = nz;
    }
    const i = r.vif;
    this.debut.setXYZW(i, r.x, r.y, r.z, r.force);
    this.fin.setXYZW(i, x, y, z, force);
    this.cotes.setXYZW(i, r.nx, r.nz, nx, nz);
    this.suite.setXYZW(i, this.temps.value, this.rang.value, r.longueur, teinte);
    this.debut.needsUpdate = this.fin.needsUpdate = this.cotes.needsUpdate = this.suite.needsUpdate = this.mesh.visible = true;
    this.jusqua = this.temps.value + DUREE;
    if (force <= 0.02) r.vif = -1;
    else if (long >= this.pas) {
      r.x = x;
      r.y = y;
      r.z = z;
      r.force = force;
      r.nx = nx;
      r.nz = nz;
      r.longueur = (r.longueur + long) % 512;
      r.vif = this.prendre();
    }
  }

  reset(): void {
    this.mesh.visible = false;
    this.debut.array.fill(0);
    this.fin.array.fill(0);
    this.debut.needsUpdate = this.fin.needsUpdate = true;
    this.temps.value = this.rang.value = this.jusqua = 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
