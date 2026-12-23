// Fumée des pneus et poudre de neige (src/drive/scene/glisse.ts dit quand et combien). Des bouffées posées dans le
// monde : elles naissent au ras du pneu, allongées sur son chemin (d'un seul tenant à grande vitesse), suivent un peu
// l'air que traîne la caisse, gonflent, montent (la poudre retombe) et se déchirent dans un bruit qui boucle : aucun
// disque, aucun bord net. La lumière est comptée aux
// quatre coins de chaque bouffée : ciel, astre et ombre du décor, lampadaires, enseignes, phares, feux arrière et
// néons du véhicule. Elle s'efface au ras de la chaussée et près de l'œil. Un seul appel de dessin, rien d'alloué
// par image.

import { BufferAttribute, Color, DataTexture, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, RepeatWrapping, ShaderMaterial, Vector3 } from 'three';
import { ATMOSPHERE_LAYER } from '../../render/layers.ts';
import { MAX_LAMPS, MAX_NEONS, OMBRE_SOLEIL, type NightUniforms } from './materiaux.ts';
import type { MomentEtat } from './moment.ts';

const VERTEX = /* glsl */ `
#define PMB_OMBRE_ECO
${OMBRE_SOLEIL}
attribute vec4 depart;
attribute vec4 elan;
attribute vec4 forme;
uniform float temps;
uniform vec3 ciel;
uniform vec3 sol;
uniform float ambiance;
uniform vec3 astre;
uniform float astreForce;
uniform vec3 versAstre;
uniform vec3 arriere;
uniform vec3 feux;
uniform vec3 neons;
uniform vec3 pmbLamps[ ${MAX_LAMPS} ];
uniform vec2 pmbLampW[ ${MAX_LAMPS} ];
uniform int pmbLampCount;
uniform vec3 pmbLampColor;
uniform vec3 pmbNeons[ ${MAX_NEONS} ];
uniform vec3 pmbNeonColors[ ${MAX_NEONS} ];
uniform float pmbNeonW[ ${MAX_NEONS} ];
uniform int pmbNeonCount;
uniform vec3 pmbHeadPos;
uniform vec3 pmbHeadDir;
uniform float pmbHeadOn;
uniform vec3 pmbHeadColor;
varying vec2 coin;
varying vec2 dessin;
varying vec3 lueur;
varying vec3 matiere;
varying vec2 versLumiere;
void main() {
  gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
  float t = temps - depart.w;
  float age = t / max( 0.001, elan.w );
  if ( elan.w <= 0.0 || t < 0.0 || age >= 1.0 ) return;
  float poudre = forme.w;
  // L'air arrête la bouffée ; la fumée chaude monte, la poudre retombe.
  float frein = mix( 2.4, 3.2, poudre );
  float rayon = forme.y * mix( 0.2, 1.0, 1.0 - exp( -3.2 * age ) );
  vec3 p = depart.xyz + elan.xyz * ( 1.0 - exp( -frein * t ) ) / frein;
  p.y += mix( 0.22 * t * t, -0.9 * t * t, poudre );
  p.y = max( p.y, depart.y ) + rayon * 0.55;
  float loin = distance( p, cameraPosition );
  // Près de l'œil, elle s'ouvre : la route reste lisible, et les plus grandes ne coûtent rien.
  float pres = smoothstep( 1.0, 5.5, loin - rayon * 0.5 );
  matiere.x = forme.z * smoothstep( 0.0, 0.05, age ) * ( 1.0 - age ) * ( 1.0 - age ) * pres;
  if ( matiere.x < 0.004 ) return;
  matiere.y = mix( 0.06, 0.62, age );
  // Allongée sur le chemin du pneu : d'un bout à l'autre, ce qu'il parcourt entre deux bouffées.
  vec3 sens = vec3( elan.x, 0.0, elan.z );
  sens *= min( 0.035 * ( 1.0 - age ) * ( 1.0 - age ), 0.3 * loin / max( length( sens ), 0.1 ) );
  vec3 droite = vec3( viewMatrix[ 0 ][ 0 ], viewMatrix[ 1 ][ 0 ], viewMatrix[ 2 ][ 0 ] );
  vec3 haut = vec3( viewMatrix[ 0 ][ 1 ], viewMatrix[ 1 ][ 1 ], viewMatrix[ 2 ][ 1 ] );
  vec4 va = viewMatrix * vec4( p - sens, 1.0 );
  vec4 vb = viewMatrix * vec4( p + sens, 1.0 );
  vec2 axe = va.xy * vb.z - vb.xy * va.z;
  axe = dot( axe, axe ) > 1e-6 ? normalize( axe * sign( va.z * vb.z ) ) : vec2( 0.0, 1.0 );
  vec2 travers = vec2( axe.y, - axe.x );
  vec2 bord = ( travers * position.x + axe * position.y ) * rayon;
  vec3 m = p + sens * position.y + droite * bord.x + haut * bord.y;
  matiere.z = ( m.y - depart.y ) / ( 0.12 + rayon * 0.4 );
  coin = position.xy;
  float graine = forme.x;
  dessin = position.xy * mix( 0.13, 0.2, fract( graine * 7.3 ) ) * vec2( graine > 0.5 ? 1.0 : -1.0, 1.0 + 0.6 * length( sens ) / rayon ) + vec2( graine, fract( graine * 5.7 ) ) + t * vec2( 0.03, -0.06 );
  // Lumière reçue ici, et le côté d'où elle vient (pour le modelé).
  float soleil = astreForce * pmbSunLight( p );
  lueur = 0.2 * ( mix( sol, ciel, 0.72 ) * ambiance + astre * soleil );
  vec3 cote = vec3( 0.0, 0.25, 0.0 ) + versAstre * soleil * 0.2;
  for ( int i = 0; i < pmbLampCount; i ++ ) {
    vec3 L = pmbLamps[ i ] - m;
    float d2 = max( dot( L, L ), 0.01 );
    float e = 0.5 * pmbLampW[ i ].x * 64.0 / max( d2, 16.0 ) * smoothstep( 0.1, 0.7, L.y * inversesqrt( d2 ) );
    lueur += pmbLampColor * e;
    cote += L * inversesqrt( d2 ) * e;
  }
  for ( int i = 0; i < pmbNeonCount; i ++ ) {
    vec3 L = pmbNeons[ i ] - m;
    float d2 = max( dot( L, L ), 0.01 );
    float e = 0.6 * pmbNeonW[ i ] * 10.0 / max( d2, 3.0 );
    lueur += pmbNeonColors[ i ] * e;
    cote += L * inversesqrt( d2 ) * e;
  }
  // Blanche, elle disperse la lumière : la teinte du soleil ou des lampadaires y passe à moitié, moins jaune le jour.
  lueur = mix( vec3( dot( lueur, vec3( 0.3, 0.59, 0.11 ) ) ), lueur, mix( 0.62, 0.3, min( 1.0, soleil ) ) ) * vec3( 0.95, 1.0, 1.07 );
  vec3 Lh = pmbHeadPos - m;
  float dh = max( length( Lh ), 0.01 );
  lueur += pmbHeadColor * ( 1.5 * pmbHeadOn * smoothstep( 0.8, 0.96, dot( -Lh / dh, pmbHeadDir ) ) / ( 1.0 + dh * 0.12 ) );
  vec3 La = arriere - m;
  float da = dot( La, La );
  lueur += feux / ( 0.6 + da ) + neons / ( 0.8 + da );
  vec2 cote2 = vec2( dot( cote, droite ), dot( cote, haut ) );
  versLumiere = normalize( vec2( dot( cote2, travers ), dot( cote2, axe ) ) + vec2( 0.0, 1e-3 ) );
  gl_Position = projectionMatrix * viewMatrix * vec4( m, 1.0 );
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D bruit;
varying vec2 coin;
varying vec2 dessin;
varying vec3 lueur;
varying vec3 matiere;
varying vec2 versLumiere;
void main() {
  float bord = 1.0 - dot( coin, coin );
  if ( bord <= 0.0 ) discard;
  vec4 b = texture2D( bruit, dessin );
  float n = b.x * 0.68 + texture2D( bruit, dessin * 2.7 + 0.37 ).x * 0.32;
  // La bouffée se déchire en vieillissant ; elle se fond dans la chaussée au lieu de s'y couper.
  float d = smoothstep( matiere.y, matiere.y + 0.62, bord * 0.62 + ( n - 0.5 ) * 1.5 ) * smoothstep( 0.0, 0.4, bord );
  float a = matiere.x * d * smoothstep( 0.0, 1.0, matiere.z );
  if ( a < 0.003 ) discard;
  float modele = dot( b.yz * 2.0 - 1.0, versLumiere ) + dot( coin, versLumiere ) * 0.35;
  gl_FragColor = vec4( lueur * ( 1.0 + 0.7 * clamp( modele, -1.0, 1.0 ) ), a );
}`;

/** Côté de la tuile de bruit (pixels). */
const TUILE = 128;

/** Bruit à quatre octaves qui se raccorde d'un bord à l'autre : hauteur, puis sa pente (x, y). Fait une fois. */
function tuileDeBruit(): DataTexture {
  const n = TUILE;
  const h = new Float32Array(n * n);
  let graine = 7;
  for (let cases = 5, force = 0.5; cases <= 40; cases *= 2, force /= 2) {
    const grille = new Float32Array(cases * cases);
    for (let i = 0; i < grille.length; i += 1) grille[i] = (graine = (graine * 16807) % 2147483647) / 2147483647;
    const lire = (x: number, y: number) => grille[(y % cases) * cases + (x % cases)] ?? 0;
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        const u = (x * cases) / n;
        const v = (y * cases) / n;
        const i = Math.floor(u);
        const j = Math.floor(v);
        const f = (u - i) ** 2 * (3 - 2 * (u - i));
        const g = (v - j) ** 2 * (3 - 2 * (v - j));
        const haut = lire(i, j) * (1 - f) + lire(i + 1, j) * f;
        const bas = lire(i, j + 1) * (1 - f) + lire(i + 1, j + 1) * f;
        h[y * n + x] = (h[y * n + x] ?? 0) + (haut * (1 - g) + bas * g) * force * 1.07;
      }
    }
  }
  const pixels = new Uint8Array(n * n * 4);
  const octet = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const a = (dx: number, dy: number) => h[((y + dy + n) % n) * n + ((x + dx + n) % n)] ?? 0;
      pixels.set([octet((a(0, 0) - 0.5) * 1.7 + 0.5), octet(0.5 + (a(-2, 0) - a(2, 0)) * 2.4), octet(0.5 + (a(0, -2) - a(0, 2)) * 2.4), 255], (y * n + x) * 4);
    }
  }
  const texture = new DataTexture(pixels, n, n);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Bouffées gardées au plus : en économie, moins et plus brèves. */
export const BOUFFEES = { eco: 60, complet: 220 } as const;

export class Fumee {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** Arrière du véhicule du joueur (monde), lumière de ses feux et de ses néons : écrits par glisse.ts. */
  readonly arriere = new Vector3();
  readonly feux = new Color(0, 0, 0);
  readonly neons = new Color(0, 0, 0);
  private readonly depart: InstancedBufferAttribute;
  private readonly elan: InstancedBufferAttribute;
  private readonly forme: InstancedBufferAttribute;
  private readonly temps = { value: 0 };
  private readonly ambiance = { value: 0 };
  private readonly astreForce = { value: 0 };
  private readonly bruit = tuileDeBruit();
  private readonly duree: number;
  private prochain = 0;
  private fin = 0;
  private graine = 1;

  constructor(nuit: NightUniforms, look: MomentEtat, leger: boolean) {
    this.duree = leger ? 0.9 : 1.4;
    const geo = new InstancedBufferGeometry();
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.instanceCount = leger ? BOUFFEES.eco : BOUFFEES.complet;
    const tampon = () => new InstancedBufferAttribute(new Float32Array(geo.instanceCount * 4), 4).setUsage(DynamicDrawUsage);
    geo.setAttribute('depart', (this.depart = tampon()));
    geo.setAttribute('elan', (this.elan = tampon()));
    geo.setAttribute('forme', (this.forme = tampon()));
    this.mesh = new Mesh(
      geo,
      new ShaderMaterial({
        // Les lumières de la nuit et du moment sont lues là où la scène les écrit (mêmes objets).
        uniforms: {
          ...nuit,
          temps: this.temps,
          bruit: { value: this.bruit },
          ciel: { value: look.ambianceCiel },
          sol: { value: look.ambianceSol },
          ambiance: this.ambiance,
          astre: { value: look.astre },
          astreForce: this.astreForce,
          versAstre: { value: look.astreDirection },
          arriere: { value: this.arriere },
          feux: { value: this.feux },
          neons: { value: this.neons },
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.mesh.name = 'fumee_pneus';
    this.mesh.layers.set(ATMOSPHERE_LAYER);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.visible = false;
  }

  /** Bouffées qu'un pneu peut lâcher par seconde sans que la réserve n'efface les plus jeunes. */
  get debit(): number {
    return this.mesh.geometry.instanceCount / this.duree / 2.4;
  }

  private hasard(): number {
    this.graine = (Math.imul(this.graine, 1664525) + 1013904223) >>> 0;
    return this.graine / 4294967296;
  }

  avancer(dt: number, look: MomentEtat): void {
    this.temps.value += dt;
    this.ambiance.value = look.ambianceIntensite;
    this.astreForce.value = look.astreIntensite;
    this.mesh.visible = this.temps.value < this.fin;
  }

  /**
   * `nombre` bouffées le long du chemin d'un pneu pendant `dt` (de `x0, z0` à `x, z`) : `dose` (0 à 1) les épaissit,
   * `poudre` (0 à 1) en fait de la neige, (`jx`, `jz`) est le souffle du pneu qui patine (m/s).
   */
  naitre(nombre: number, dt: number, x0: number, z0: number, x: number, y: number, z: number, dose: number, poudre: number, jx: number, jz: number): void {
    const vx = (x - x0) / dt;
    const vz = (z - z0) / dt;
    for (let k = 0; k < nombre; k += 1) {
      const i = this.prochain;
      this.prochain = (i + 1) % this.mesh.geometry.instanceCount;
      const f = (k + this.hasard()) / nombre;
      const ne = this.temps.value - dt * (1 - f);
      const duree = this.duree * (0.62 + 0.38 * this.hasard()) * (0.55 + 0.45 * dose) * (1 - 0.35 * poudre);
      const suit = 0.35 + 0.25 * this.hasard();
      this.depart.setXYZW(i, x0 + (x - x0) * f + (this.hasard() - 0.5) * 0.18, y, z0 + (z - z0) * f + (this.hasard() - 0.5) * 0.18, ne);
      this.elan.setXYZW(i, vx * suit + jx + (this.hasard() - 0.5) * 1.6, 0.35 + this.hasard() * (0.7 + 1.5 * poudre), vz * suit + jz + (this.hasard() - 0.5) * 1.6, duree);
      this.forme.setXYZW(i, this.hasard(), (0.8 + 0.9 * this.hasard()) * (0.6 + 0.55 * dose) * (1 - 0.3 * poudre), (0.08 + 0.24 * dose) * (1 + 0.25 * poudre), poudre);
      this.fin = Math.max(this.fin, ne + duree);
    }
    if (nombre > 0) this.depart.needsUpdate = this.elan.needsUpdate = this.forme.needsUpdate = this.mesh.visible = true;
  }

  reset(): void {
    this.mesh.visible = false;
    this.elan.array.fill(0);
    this.elan.needsUpdate = true;
    this.prochain = this.fin = this.temps.value = 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.bruit.dispose();
  }
}
