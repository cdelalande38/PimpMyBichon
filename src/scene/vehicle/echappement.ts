// Finition des sorties d'échappement (chrome, noir, bleui : src/data/echappement.ts), au garage comme en
// sortie. Sur un modèle qui range ses sorties dans des nœuds à part, nommés par le manifeste
// (`exhaust.nodes`) : leurs pièces de métal (rôles chrome et alu) reçoivent à la préparation une matière
// à elles (`MATIERE_SORTIE`), fusionnée à part des autres chromes (un appel de dessin de plus) ; la
// finition du build la règle ensuite (couleur, métal, rugosité, part du reflet). Le profil optionnel tips sert aux caisses sans tuyaux.

import { useLayoutEffect, useMemo } from 'react';
import { LatheGeometry, Mesh, MeshStandardMaterial, Quaternion, Vector2, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { finitionDe, POSTE_ECHAPPEMENT, type FinitionEchappement } from '../../data/echappement.ts';
import type { FinishId } from '../../data/finishes.ts';
import { materialRole } from '../../data/materialRoles.ts';
import type { VehicleManifest } from '../../data/vehicleTypes.ts';
import { softenMetal } from '../../render/metal.ts';
import { useBuilds } from '../../state/builds.ts';

/** Nom de la matière propre aux pièces de métal des sorties. */
export const MATIERE_SORTIE = 'echappement_sortie';

/**
 * Deux surfaces de révolution par profil, fusionnées pour toutes les bouches. Le bord roulé prend
 * la finition du garage. La gorge et le fond restent sombres, même avec le chrome miroir.
 * Les couples sont (rayon, position axiale), en rayons intérieurs depuis le départ du jet.
 */
export function monterEmbouts(caisse: Object3D, spec: VehicleManifest['exhaust'], geometries: BufferGeometry[], materials: Material[], order: number): void {
  if (!spec?.tips || spec.nodes) return;
  const largeur = spec.tips === 'oval' ? 1.48 : 1;
  const axe = new Vector3(0, 1, 0);
  const surface = (profil: [number, number][], material: MeshStandardMaterial) => {
    const pieces = spec.outlets.map(({ radius = 0.025, direction, position }) => {
      const points = profil.map(([r, y]) => new Vector2(r * radius, y * radius));
      const tube = new LatheGeometry(points, 24);
      tube.scale(1, 1, largeur);
      tube.applyQuaternion(new Quaternion().setFromUnitVectors(axe, new Vector3(...direction).normalize()));
      return tube.translate(...position);
    });
    const geometry = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    const mesh = new Mesh(geometry, material);
    mesh.name = material.name;
    mesh.renderOrder = order;
    caisse.add(mesh);
    geometries.push(geometry);
    materials.push(material);
  };
  const acier = new MeshStandardMaterial({ name: MATIERE_SORTIE });
  poserFinition([acier], finitionDe(undefined));
  softenMetal(acier);
  surface([[1.13, -2.6], [1.13, -0.46], [1.17, -0.4], [1.17, -0.13], [1.14, -0.03], [1.1, 0], [1.03, 0], [1, -0.04], [1, -0.15]], acier);
  const suie = new MeshStandardMaterial({ name: 'gorge_sortie', color: 0x101116, metalness: 0.12, roughness: 0.87 });
  // Le conduit plus étroit remonte sous le plancher. Les deux faces du fond se rejoignent sur
  // l'axe, à l'intérieur du manchon. Le dessous reste fermé, même vu au ras du sol.
  surface([[1, -0.15], [0.96, -0.88], [0.88, -0.96], [0, -0.96], [0, -14], [0.78, -14], [0.78, -3.2], [1.13, -2.6]], suie);
}

/** Rôles des pièces qui prennent la finition : le métal nu. */
const METAUX: ReadonlySet<string> = new Set(['chrome', 'alu']);

/**
 * À la préparation (src/scene/vehicle/VehicleModel.tsx, `prepare`, avant la fusion par matériau) : les
 * pièces de métal des nœuds `exhaust.nodes` reçoivent une copie de leur matière, nommée `MATIERE_SORTIE`
 * (une par matière d'origine), rangée dans `owned`. Rend le nombre de pièces touchées.
 */
export function separerEchappement(scene: Object3D, vehicle: Pick<VehicleManifest, 'exhaust'>, owned: Material[]): number {
  const nodes = vehicle.exhaust?.nodes ?? [];
  if (nodes.length === 0) return 0;
  const copies = new Map<Material, MeshStandardMaterial>();
  let count = 0;
  const swap = (material: Material): Material => {
    const role = materialRole(material.name);
    if (!role || !METAUX.has(role.id) || !(material instanceof MeshStandardMaterial)) return material;
    let copy = copies.get(material);
    if (!copy) {
      copy = material.clone();
      copy.name = MATIERE_SORTIE;
      softenMetal(copy);
      copies.set(material, copy);
      owned.push(copy);
    }
    count += 1;
    return copy;
  };
  for (const name of nodes) {
    scene.getObjectByName(name)?.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.material = Array.isArray(object.material) ? (object.material as Material[]).map(swap) : swap(object.material as Material);
    });
  }
  return count;
}

/** Matières des sorties d'un modèle préparé. */
export function matieresSortie(root: Object3D): MeshStandardMaterial[] {
  const found = new Set<MeshStandardMaterial>();
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    for (const material of Array.isArray(object.material) ? (object.material as Material[]) : [object.material as Material]) {
      if (material instanceof MeshStandardMaterial && material.name === MATIERE_SORTIE) found.add(material);
    }
  });
  return [...found];
}

/** Pose une finition sur les matières des sorties. */
export function poserFinition(materials: readonly MeshStandardMaterial[], finition: FinitionEchappement): void {
  for (const material of materials) {
    material.color.set(finition.rendu.color);
    material.metalness = finition.rendu.metalness;
    material.roughness = finition.rendu.roughness;
    material.envMapIntensity = finition.rendu.envMapIntensity;
  }
}

/** La finition du build sur les sorties du modèle préparé ; une image redemandée à chaque changement. */
export function useFinitionEchappement(root: Object3D, vehicle: VehicleManifest, invalidate: () => void): void {
  const finish = useBuilds((state) => state.builds[vehicle.id]?.partPaints?.[POSTE_ECHAPPEMENT]?.finish);
  const materials = useMemo(() => matieresSortie(root), [root]);
  useLayoutEffect(() => {
    if (materials.length === 0) return;
    poserFinition(materials, finitionDe({ partPaints: finish ? { [POSTE_ECHAPPEMENT]: { finish: finish as FinishId } } : undefined }));
    invalidate();
  }, [materials, finish, invalidate]);
}
