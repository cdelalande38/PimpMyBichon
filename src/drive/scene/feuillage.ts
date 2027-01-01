// Feuillage de vraies feuilles : des bouquets modélisés dans Blender (assets-src/feuillage/), photographiés à plat dans une
// petite texture (R, V : relief ; B : lumière ; A : découpe), posés sur des rameaux autour des charpentières d'un arbre.
import { BufferAttribute, BufferGeometry, CylinderGeometry, DataTexture, LinearMipmapLinearFilter, Matrix4, PlaneGeometry, TextureLoader, Vector3, type Texture } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Sans la texture (pas encore lue, ou absente) : découpe nulle, l'arbre montre son bois. */
const VIDE = new DataTexture(new Uint8Array([128, 128, 128, 0]), 1, 1);
VIDE.needsUpdate = true;

export const FEUILLAGE_UNIFORMS: { pmbBouquets: { value: Texture } } = { pmbBouquets: { value: VIDE } };

let demande = false;
/** Lit la texture une fois, à la première carte qui en a besoin. */
export function chargerFeuillage(): void {
  if (demande || typeof document === 'undefined') return;
  demande = true;
  new TextureLoader().load(`${import.meta.env.BASE_URL}assets/shared/feuillage/platane.webp`, (t) => {
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = 4;
    FEUILLAGE_UNIFORMS.pmbBouquets.value = t;
  }, undefined, () => undefined);
}

/**
 * Platane d'alignement, 12 m : fût et charpentières, houppier de rameaux en spirale. Un sur deux suit la surface (touffe
 * ronde, moitié gauche de la texture), l'autre part du cœur vers le dehors (rameau, moitié droite). UV : u − 2, v.
 */
export function plataneFeuilluGeometry(detail: boolean): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const poser = (g: BufferGeometry, bois: number) => {
    g.setAttribute('pmbTrunk', new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(bois), 1));
    parts.push(g);
  };
  poser(new CylinderGeometry(0.17, 0.29, 5.4, 6, 1, true).translate(0, 1.9, 0), 0.75);
  for (let k = 0; k < 3; k += 1) poser(new CylinderGeometry(0.05, 0.14, 4.4, 4, 1, true).translate(0, 2.2, 0).rotateZ(-0.42).translate(0, 4.3, 0).rotateY(k * 2.1 + 0.4), 0.75);
  const n = detail ? 30 : 16;
  const dehors = new Vector3();
  const travers = new Vector3();
  const face = new Vector3();
  for (let k = 0; k < n; k += 1) {
    const y = 1 - (1.72 * (k + 0.5)) / n;
    const a = k * 2.39996;
    const r = Math.sqrt(1 - y * y);
    dehors.set(Math.cos(a) * r, y, Math.sin(a) * r);
    travers.set(-Math.sin(a), 0, Math.cos(a));
    const rond = k % 2 === 0;
    const t = (detail ? 3.1 : 4) * (1 + 0.16 * Math.sin(k * 5.3));
    const g = new PlaneGeometry(t * (k % 4 < 2 ? 1 : -1), t);
    const uv = g.getAttribute('uv');
    for (let j = 0; j < uv.count; j += 1) uv.setX(j, uv.getX(j) * 0.5 + (rond ? 0 : 0.5) - 2);
    // Axes du rameau : x en travers, y vers le dehors (ou vers le haut sur la surface), z la face.
    if (rond) {
      face.copy(dehors);
      dehors.crossVectors(face, travers).multiplyScalar(-1);
      if (dehors.y < 0) dehors.negate();
      travers.crossVectors(dehors, face);
    } else {
      face.crossVectors(travers, dehors).applyAxisAngle(dehors, k * 1.7);
      travers.crossVectors(dehors, face);
    }
    // La touffe se relève comme une jupe ; vue par la tranche, elle ne tire plus un trait au bord du houppier.
    if (rond) {
      face.applyAxisAngle(travers, -0.6 + 0.35 * Math.sin(k * 3.7));
      dehors.crossVectors(face, travers);
    }
    const loin = rond ? 0.66 : 0.6 + 0.12 * Math.sin(k * 2.9);
    const c = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(loin);
    g.applyMatrix4(new Matrix4().makeBasis(travers, dehors, face).setPosition(c.x * 3.1, 7.9 + c.y * 3.9, c.z * 3.1));
    poser(g, 0);
  }
  const fini = mergeGeometries(parts) as BufferGeometry;
  for (const p of parts) p.dispose();
  return fini;
}

/** Découpe et lumière d'un bouquet (UV négatifs) ; la moyenne d'une touffe lointaine ne doit pas la faire fondre. */
export const BOUQUET = /* glsl */ `
#ifdef PMB_BOUQUET
// Relief de la feuille (x, y) et lumière (z) ; z négatif : pas un bouquet.
vec3 pmbFeuille3 = vec3( 0.0, 0.0, -1.0 );
if ( vPmbBranch.x < 0.0 ) {
  vec2 pmbBu = vPmbBranch + vec2( 2.0, 0.0 );
  vec4 pmbBt = texture( pmbBouquets, pmbBu );
  vec2 pmbBd = fwidth( pmbBu ) * vec2( 1024.0, 512.0 );
  float pmbBl = max( 0.0, log2( max( pmbBd.x, pmbBd.y ) ) );
  // Vu par la tranche, un rameau plat ferait une lame : il s'efface, ses voisins sont de face.
  float pmbBf = abs( dot( normalize( cross( dFdx( vPmbWorld ), dFdy( vPmbWorld ) ) ), normalize( cameraPosition - vPmbWorld ) ) );
  if ( pmbBt.a * ( 1.0 + 0.16 * pmbBl ) * smoothstep( 0.1, 0.34, pmbBf ) < 0.5 ) discard;
  pmbLeaf = 0.2 + 1.8 * pmbBt.b;
  pmbFeuille3 = vec3( pmbBt.xy * 2.0 - 1.0, pmbBt.b );
} else
#endif
`;

/** Teinte de jour : du vert sombre des creux au vert jaune des feuilles du dessus, un ton par arbre (hs, hs2). */
export const BOUQUET_JOUR = /* glsl */ `
#ifdef PMB_BOUQUET
if ( pmbFeuille3.z >= 0.0 ) {
  day = mix( vec3( 0.016, 0.034, 0.011 ), vec3( 0.2, 0.27, 0.07 ), pmbFeuille3.z ) * mix( vec3( 0.86, 1.0, 1.0 ), vec3( 1.22, 1.06, 0.8 ), hs ) * ( 0.85 + 0.3 * hs2 );
  day *= 0.6 + 0.4 * smoothstep( 4.0, 9.5, vPmbTree.z );
}
#endif
`;

/** Normale : la masse du houppier, puis le relief de chaque feuille, posé dans le plan du rameau. */
export const BOUQUET_NORMAL = /* glsl */ `
#ifdef PMB_BOUQUET
if ( pmbFeuille3.z >= 0.0 ) {
  vec3 masse = normalize( vec3( vPmbWorld.x - vPmbTree.x, 0.8 * ( vPmbTree.z - 7.0 ), vPmbWorld.z - vPmbTree.y ) );
  vec3 px = dFdx( vPmbWorld ), py = dFdy( vPmbWorld );
  vec2 ux = dFdx( vPmbBranch ), uy = dFdy( vPmbBranch );
  float sens = sign( ux.x * uy.y - uy.x * ux.y );
  vec3 tx = normalize( ( px * uy.y - py * ux.y ) * sens ), ty = normalize( ( py * ux.x - px * uy.x ) * sens );
  normal = normalize( ( viewMatrix * vec4( masse + 0.85 * ( tx * pmbFeuille3.x + ty * pmbFeuille3.y ), 0.0 ) ).xyz );
}
#endif
`;

/** Les feuilles laissent passer une part du soleil : un houppier à l'ombre de lui-même garde de la lumière. */
export const BOUQUET_SOLEIL = /* glsl */ `
#ifdef PMB_BOUQUET
if ( pmbFeuille3.z >= 0.0 ) pmbSunVis = mix( 0.45 * pmbFeuille3.z, 1.0, pmbSunVis );
#endif
`;
