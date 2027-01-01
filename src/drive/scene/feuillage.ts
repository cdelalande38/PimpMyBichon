// Feuillages de vraies feuilles et de vraies aiguilles, modélisés dans Blender (assets-src/feuillage/feuillage.py) puis
// photographiés à plat dans une planche (R, V : relief ; B : lumière ; A : découpe), posés sur des rameaux. Une carte lit
// une seule planche, choisie par ses arbres ; aucune n'est nommée ici.
import { BufferAttribute, BufferGeometry, CylinderGeometry, DataTexture, Matrix4, PlaneGeometry, TextureLoader, Vector3, type Texture } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLIMATS } from '../../data/climats.ts';
import type { MapRoute } from '../../data/mapTypes.ts';

/** Première espèce de chaque planche dans les tables du nuanceur ; la montagne en a trois (hêtre, bouleau, épicéa). */
export const PLANCHES = { platane: 0, riviera: 1, montagne: 2 } as const;
export type PlancheId = keyof typeof PLANCHES;

/** Planche d'une carte : pins parasols là où poussent des palmiers, platanes, ou forêt de montagne ; sinon les arbres gardent leur dessin calculé. */
export function plancheDe(route: Pick<MapRoute, 'chunks' | 'modeles' | 'climat'>): PlancheId | null {
  const pousse = (nature: 'arbre' | 'palmier' | 'hetre') => route.chunks.some((c) => c.instances[nature]?.length);
  if ((route.climat && CLIMATS[route.climat].hiver) || !(pousse('arbre') || pousse('hetre'))) return null;
  if (pousse('palmier')) return 'riviera';
  return route.modeles?.arbre === 'platane' ? 'platane' : route.modeles?.arbre ? null : 'montagne';
}

/** Sans la planche (pas encore lue, ou absente) : découpe nulle, l'arbre montre son bois. */
const VIDE = new DataTexture(new Uint8Array([128, 128, 128, 0]), 1, 1);
VIDE.needsUpdate = true;

export const FEUILLAGE_UNIFORMS: { pmbBouquets: { value: Texture } } = { pmbBouquets: { value: VIDE } };

/** Lit une planche ; rend de quoi la libérer. */
export function chargerFeuillage(planche: PlancheId): () => void {
  if (typeof document === 'undefined') return () => undefined;
  let fini = false;
  let lue: Texture | null = null;
  new TextureLoader().load(
    `${import.meta.env.BASE_URL}assets/shared/feuillage/${planche}.webp`,
    (t) => {
      if (fini) return t.dispose();
      lue = t;
      t.anisotropy = 4;
      FEUILLAGE_UNIFORMS.pmbBouquets.value = t;
    },
    undefined,
    () => undefined,
  );
  return () => {
    fini = true;
    if (lue && FEUILLAGE_UNIFORMS.pmbBouquets.value === lue) FEUILLAGE_UNIFORMS.pmbBouquets.value = VIDE;
    lue?.dispose();
  };
}

/** Case d'une planche : u0, v0, u1, v1. */
type Case = readonly [number, number, number, number];

/** `pmbTrunk` : au-delà de 0,5, le bois ; en dessous, le rang de l'espèce dans sa planche, en dixièmes. */
function marquer(g: BufferGeometry, valeur: number): BufferGeometry {
  g.setAttribute('pmbTrunk', new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(valeur), 1));
  return g;
}

/** Plan qui porte une case de la planche (UV : u − 2, v), en miroir une fois sur deux. */
function carte(l: number, h: number, [u0, v0, u1, v1]: Case, miroir: boolean, espece = 0): BufferGeometry {
  const g = new PlaneGeometry(l, h);
  const uv = g.getAttribute('uv');
  for (let j = 0; j < uv.count; j += 1) uv.setXY(j, (miroir !== uv.getX(j) > 0.5 ? u1 : u0) - 2, uv.getY(j) > 0.5 ? v1 : v0);
  return marquer(g, espece / 10);
}

function fondre(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts) as BufferGeometry;
  for (const p of parts) p.dispose();
  return g;
}

interface Houppier {
  espece: number;
  /** Rameaux, en tout et en économie ; leur taille (m). */
  n: number;
  eco: number;
  taille: number;
  /** Rayon, demi-hauteur et milieu (m). */
  rayon: number;
  haut: number;
  milieu: number;
  touffe: Case;
  rameau: Case;
}

/** Rameaux en spirale : un sur deux suit la surface (touffe ronde), l'autre part du cœur vers le dehors. */
function houppier(h: Houppier, detail: boolean): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const [dehors, travers, face] = [new Vector3(), new Vector3(), new Vector3()];
  const n = detail ? h.n : h.eco;
  for (let k = 0; k < n; k += 1) {
    const y = 1 - (1.72 * (k + 0.5)) / n;
    const a = k * 2.39996;
    const r = Math.sqrt(1 - y * y);
    dehors.set(Math.cos(a) * r, y, Math.sin(a) * r);
    travers.set(-Math.sin(a), 0, Math.cos(a));
    const rond = k % 2 === 0;
    const loin = rond ? 0.66 : 0.6 + 0.12 * Math.sin(k * 2.9);
    const c = dehors.clone().multiplyScalar(loin);
    // Axes du rameau : x en travers, y vers le dehors (ou vers le haut sur la surface), z la face.
    if (rond) {
      // La touffe se relève comme une jupe ; vue par la tranche, elle ne tire pas un trait au bord du houppier.
      face.copy(dehors).applyAxisAngle(travers, -0.6 + 0.35 * Math.sin(k * 3.7));
      dehors.crossVectors(face, travers);
    } else {
      face.crossVectors(travers, dehors).applyAxisAngle(dehors, k * 1.7);
      travers.crossVectors(dehors, face);
    }
    const t = h.taille * (detail ? 1 : Math.sqrt(h.n / h.eco)) * (1 + 0.16 * Math.sin(k * 5.3));
    parts.push(carte(t, t, rond ? h.touffe : h.rameau, k % 4 > 1, h.espece).applyMatrix4(new Matrix4().makeBasis(travers, dehors, face).setPosition(c.x * h.rayon, h.milieu + c.y * h.haut, c.z * h.rayon)));
  }
  return parts;
}

/** Fût clair et trois charpentières en V. */
function fourche(): BufferGeometry[] {
  const parts = [marquer(new CylinderGeometry(0.17, 0.29, 5.4, 6, 1, true).translate(0, 1.9, 0), 0.75)];
  for (let k = 0; k < 3; k += 1) parts.push(marquer(new CylinderGeometry(0.05, 0.14, 4.4, 4, 1, true).translate(0, 2.2, 0).rotateZ(-0.42).translate(0, 4.3, 0).rotateY(k * 2.1 + 0.4), 0.75));
  return parts;
}

const HETRE: Pick<Houppier, 'touffe' | 'rameau'> = { touffe: [0.5, 0.5, 1, 1], rameau: [0.5, 0, 1, 0.5] };

/** Platane d'alignement, 12 m. */
export const plataneFeuilluGeometry = (detail: boolean): BufferGeometry =>
  fondre([...fourche(), ...houppier({ espece: 0, n: 30, eco: 16, taille: 3.3, rayon: 3.1, haut: 3.9, milieu: 7.9, touffe: [0, 0, 0.5, 1], rameau: [0.5, 0, 1, 1] }, detail)]);

/** Hêtre, 12 m : houppier plus large et plus bas. */
export const hetreGeometry = (detail: boolean): BufferGeometry => fondre([...fourche(), ...houppier({ espece: 0, n: 26, eco: 14, taille: 3.7, rayon: 3.3, haut: 4.1, milieu: 7.5, ...HETRE }, detail)]);

/** Bouleau, 9 m : le fût blanc donné, un houppier étroit. */
export const bouleauFeuilluGeometry = (fut: BufferGeometry, detail: boolean): BufferGeometry => fondre([fut, ...houppier({ espece: 1, n: 16, eco: 10, taille: 2.5, rayon: 1.5, haut: 3, milieu: 6, ...HETRE }, detail)]);

/** Épicéa, 10 m : l'arbre entier sur trois plans croisés, effilés comme lui (la passe d'ombre ne lit que la géométrie). */
export function epiceaGeometry(): BufferGeometry {
  const parts = [marquer(new CylinderGeometry(0.12, 0.22, 2.3, 5, 1, true).translate(0, 0.65, 0), 1)];
  for (let i = 0; i < 3; i += 1) {
    const g = carte(4.9, 9, [0, 0, 0.5, 1], i === 1, 2).translate(0, 5.7, 0);
    const [pos, uv] = [g.getAttribute('position'), g.getAttribute('uv')];
    for (let j = 0; j < pos.count; j += 1) {
      const effile = 1 - 0.92 * uv.getY(j);
      pos.setX(j, pos.getX(j) * effile);
      uv.setX(j, -1.75 + (uv.getX(j) + 1.75) * effile);
    }
    parts.push(g.rotateY((i * Math.PI) / 3));
  }
  return fondre(parts);
}

/** Pin parasol, 8 m : fût nu, trois branches, des bouquets en dôme serrés sous une même cime, d'autres à plat vus d'en bas. */
export function pinParasolGeometry(detail: boolean): BufferGeometry {
  const parts = [marquer(new CylinderGeometry(0.12, 0.22, 5, 5, 1, true).translate(0, 2, 0), 1)];
  const [dome, plat]: [Case, Case] = [[0, 0, 0.5, 1], [0.5, 0, 1, 1]];
  // Le fond du dôme est au quart de sa case.
  const bouquet = (x: number, y: number, z: number, t: number, k: number) => {
    for (let j = 0; j < 2; j += 1) parts.push(carte(t, t, dome, (j + k) % 2 > 0).rotateY(k * 1.3 + (j * Math.PI) / 2).translate(x, y + t / 4, z));
  };
  if (!detail) {
    bouquet(0, 4.9, 0, 7.6, 0);
    parts.push(carte(6.2, 6.2, plat, false).rotateX(-Math.PI / 2).translate(0, 5.5, 0));
    return fondre(parts);
  }
  for (let k = 0; k < 3; k += 1) {
    const a = k * 2.1;
    parts.push(marquer(new CylinderGeometry(0.05, 0.13, 2.6, 4, 1, true).translate(0, 1.3, 0).rotateZ(-0.85).translate(0, 3.7, 0).rotateY(a), 1));
    parts.push(carte(4.3, 4.3, plat, k === 1).rotateX(-Math.PI / 2 + 0.22).translate(1.25, 5.55 + k * 0.22, 0).rotateY(a + 0.5));
  }
  for (let k = 0; k < 5; k += 1) bouquet(Math.cos(k * 1.257) * 1.85, 4.95 + 0.3 * Math.sin(k * 2.6), Math.sin(k * 1.257) * 1.85, 3.9, k);
  bouquet(0, 5.5, 0, 4.9, 2);
  return fondre(parts);
}

/** Découpe et lumière d'un bouquet (UV négatifs) ; la moyenne d'une touffe lointaine ne doit pas la faire fondre. */
export const BOUQUET = /* glsl */ `
#ifdef PMB_BOUQUET
// Relief de la feuille (x, y) et lumière (z) ; z négatif : pas un bouquet.
vec3 pmbFeuille3 = vec3( 0.0, 0.0, -1.0 );
int pmbEspece = PMB_BOUQUET + int( vPmbTrunk * 10.0 + 0.5 );
if ( vPmbBranch.x < 0.0 ) {
  vec2 pmbBu = vPmbBranch + vec2( 2.0, 0.0 );
  vec4 pmbBt = texture( pmbBouquets, pmbBu );
  vec2 pmbBd = fwidth( pmbBu ) * vec2( textureSize( pmbBouquets, 0 ) );
  float pmbBl = max( 0.0, log2( max( pmbBd.x, pmbBd.y ) ) );
  // Vu par la tranche, un rameau plat ferait une lame : il s'efface, ses voisins sont de face.
  float pmbBf = abs( dot( normalize( cross( dFdx( vPmbWorld ), dFdy( vPmbWorld ) ) ), normalize( cameraPosition - vPmbWorld ) ) );
  if ( pmbBt.a * ( 1.0 + 0.16 * pmbBl ) * smoothstep( 0.1, 0.34, pmbBf ) < 0.5 ) discard;
  pmbLeaf = 0.2 + 1.8 * pmbBt.b;
  pmbFeuille3 = vec3( pmbBt.xy * 2.0 - 1.0, pmbBt.b );
} else
#endif
`;

/** Teinte de jour (à la place des bruits de l'ancien dessin) : du creux sombre aux feuilles claires du dessus, par espèce (platane, pin, hêtre, bouleau, épicéa), un ton par arbre (hs, hs2). */
export const BOUQUET_JOUR = /* glsl */ `
#ifdef PMB_BOUQUET
if ( pmbFeuille3.z >= 0.0 ) {
  const vec3 CREUX[5] = vec3[5]( vec3( 0.016, 0.034, 0.011 ), vec3( 0.012, 0.03, 0.012 ), vec3( 0.018, 0.04, 0.01 ), vec3( 0.03, 0.05, 0.012 ), vec3( 0.008, 0.02, 0.014 ) );
  const vec3 CLAIR[5] = vec3[5]( vec3( 0.2, 0.27, 0.07 ), vec3( 0.13, 0.22, 0.075 ), vec3( 0.2, 0.31, 0.06 ), vec3( 0.3, 0.36, 0.09 ), vec3( 0.085, 0.15, 0.075 ) );
  day = mix( CREUX[pmbEspece], CLAIR[pmbEspece], pmbFeuille3.z ) * mix( vec3( 0.86, 1.0, 1.0 ), vec3( 1.22, 1.06, 0.8 ), hs ) * ( 0.85 + 0.3 * hs2 );
  day *= 0.6 + 0.4 * smoothstep( 4.0, 9.5, vPmbTree.z + ( pmbEspece == 1 ? 2.0 : 0.0 ) );
} else
#endif
`;

/** Normale (de même) : la masse du houppier (un cône pour l'épicéa), puis le relief de chaque feuille, posé dans le plan du rameau. */
export const BOUQUET_NORMAL = /* glsl */ `
#ifdef PMB_BOUQUET
if ( pmbFeuille3.z >= 0.0 ) {
  vec3 masse = vec3( vPmbWorld.x - vPmbTree.x, 0.0, vPmbWorld.z - vPmbTree.y );
  masse.y = pmbEspece == 4 ? 0.3 + 0.5 * length( masse ) : 0.8 * ( vPmbTree.z - ( pmbEspece == 1 ? 5.2 : pmbEspece == 3 ? 5.6 : 7.0 ) );
  vec3 px = dFdx( vPmbWorld ), py = dFdy( vPmbWorld );
  vec2 ux = dFdx( vPmbBranch ), uy = dFdy( vPmbBranch );
  float sens = sign( ux.x * uy.y - uy.x * ux.y );
  vec3 tx = normalize( ( px * uy.y - py * ux.y ) * sens ), ty = normalize( ( py * ux.x - px * uy.x ) * sens );
  normal = normalize( ( viewMatrix * vec4( normalize( masse ) + 0.85 * ( tx * pmbFeuille3.x + ty * pmbFeuille3.y ), 0.0 ) ).xyz );
} else
#endif
`;

/** Les feuilles laissent passer une part du soleil : un houppier à l'ombre de lui-même garde de la lumière. */
export const BOUQUET_SOLEIL = /* glsl */ `
#ifdef PMB_BOUQUET
if ( pmbFeuille3.z >= 0.0 ) pmbSunVis = mix( 0.45 * pmbFeuille3.z, 1.0, pmbSunVis );
#endif
`;
