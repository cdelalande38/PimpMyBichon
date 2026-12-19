// La carrosserie lit la même carte d'ombre et les mêmes enseignes que la
// chaussée. Le point est reconstruit en coordonnées monde à partir de la
// vue courante, y compris dans le reflet planaire et pour le second pilote.
import { Mesh, ShaderChunk, MeshStandardMaterial, type Object3D, type Material } from 'three';
import { materialRole } from '../../data/materialRoles.ts';
import { MAX_NEONS, OMBRE_SOLEIL, type NightUniforms } from './materiaux.ts';

const SOLEIL = /* glsl */ `
vec3 pmbPointCaisse = cameraPosition - vViewPosition * mat3(viewMatrix);
float pmbSoleilCaisse = pmbSunLight(pmbPointCaisse);
` + ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= pmbSoleilCaisse;',
);

const ENSEIGNES = /* glsl */ `
uniform vec3 pmbNeons[${MAX_NEONS}];
uniform vec3 pmbNeonColors[${MAX_NEONS}];
uniform float pmbNeonW[${MAX_NEONS}];
uniform int pmbNeonCount;
`;

const REFLETS = /* glsl */ `
// À l'ombre, les rebonds du sol baissent mais le ciel reste visible dans le vernis.
reflectedLight.indirectDiffuse *= mix(vec3(0.66, 0.73, 0.83), vec3(1.0), pmbSoleilCaisse);
reflectedLight.indirectSpecular *= mix(0.84, 1.0, pmbSoleilCaisse);
#ifndef PMB_OMBRE_ECO
if (pmbNeonCount > 0) {
  vec3 nCaisse = geometryNormal * mat3(viewMatrix);
  vec3 vCaisse = geometryViewDir * mat3(viewMatrix);
  vec3 rayon = reflect(-vCaisse, nCaisse);
  float poli = 1.0 - smoothstep(0.13, 0.65, material.roughness);
  float fresnel = 0.22 + 0.78 * pow(1.0 - saturate(dot(nCaisse, vCaisse)), 3.0);
  vec3 lueur = vec3(0.0);
  for (int i = 0; i < ${MAX_NEONS}; ++i) {
    if (i >= pmbNeonCount) break;
    vec3 delta = pmbNeons[i] - pmbPointCaisse;
    float d2 = max(dot(delta, delta), 0.01);
    vec3 L = delta * inversesqrt(d2);
    float face = saturate(dot(nCaisse, L));
    // Distance du rayon au bandeau lumineux, plus large que haut. La
    // rugosité élargit le reflet et en réduit le pic. Aucune lumière
    // du côté opposé de la tôle ou derrière le rayon réfléchi.
    vec3 ecart = delta - rayon * max(0.0, dot(delta, rayon));
    float largeur = mix(0.072, 0.006, poli) * d2;
    float bande = dot(ecart.xz, ecart.xz) / (2.8 + largeur) + ecart.y * ecart.y / (0.13 + largeur);
    float eclat = (0.45 + 3.8 * poli) * fresnel / (1.0 + bande * bande);
    float portee = pmbNeonW[i] * 40.0 / (40.0 + d2);
    lueur += pmbNeonColors[i] * portee * face * (0.36 * diffuseColor.rgb + vec3(eclat));
  }
  reflectedLight.directSpecular += lueur * smoothstep(0.08, 0.28, opacity);
}
#endif
`;

/** Sur une matière propre au véhicule, après la peinture, le vitrage et les gouttes. */
export function eclairerCaisse(m: MeshStandardMaterial, u: NightUniforms, eco: boolean): void {
  const appliquer = m.onBeforeCompile;
  const cle = m.customProgramCacheKey() + (eco ? '+ombre-eco' : '+ombre-enseignes');
  m.customProgramCacheKey = () => cle;
  m.onBeforeCompile = (shader, renderer) => {
    appliquer.call(m, shader, renderer);
    for (const nom of ['pmbSunMap', 'pmbSunMatrix', 'pmbSunTexel', 'pmbSunBias', 'pmbSunOn', 'pmbJour'] as const) {
      shader.uniforms[nom] = u[nom];
    }
    if (!eco) {
      for (const nom of ['pmbNeonCount', 'pmbNeons', 'pmbNeonColors', 'pmbNeonW'] as const) shader.uniforms[nom] = u[nom];
    }
    shader.fragmentShader = (eco ? '#define PMB_OMBRE_ECO\n' : ENSEIGNES) + OMBRE_SOLEIL + shader.fragmentShader
      .replace('#include <lights_fragment_begin>', SOLEIL)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + REFLETS);
  };
}

/** Les pneus et les garnitures viennent souvent du cache du garage.
 * Une copie par matière et par pilote, même pour quatre roues identiques.
 * Les feux, les vitrages et les zones peintes ont déjà leur propre montage. */
export function ombrerAccessoires(root: Object3D, u: NightUniforms): () => void {
  const copies = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  const poses: [Mesh, Material, Material][] = [];
  root.traverse(obj => {
    if (!(obj instanceof Mesh)) return;
    const source = obj.material as Material | Material[];
    if (!(source instanceof MeshStandardMaterial) || source.transparent) return;
    const role = materialRole(source.name)?.id;
    if (role !== 'alu' && role !== 'chrome' && role !== 'rubber' && role !== 'black') return;
    let copie = copies.get(source);
    if (!copie) {
      copie = source.clone();
      // Un seul échantillon de la carte d'ombre, sans les six enseignes.
      eclairerCaisse(copie, u, true);
      copies.set(source, copie);
    }
    obj.material = copie;
    poses.push([obj, source, copie]);
  });
  return () => {
    for (const [mesh, source, copie] of poses) if (mesh.material === copie) mesh.material = source;
    for (const copie of copies.values()) copie.dispose();
  };
}
