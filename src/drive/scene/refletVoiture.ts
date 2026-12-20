// Le miroir de la route ne fait que 137 × 295 px en standard sur un écran de 390 × 844.
// Un seul dessin pour les roues des voitures, aux dimensions et au braquage des vraies roues.
// La caméra principale, les ombres et la sonde gardent le modèle complet.
import { CylinderGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3, type Material, type Object3D } from 'three';
import type { VehicleManifest } from '../../data/vehicleTypes.ts';
import type { WheelRig } from '../../scene/vehicle/wheels.ts';
import { localBox, type Wheel } from './roues.ts';

function pneu() {
  const geo = new CylinderGeometry(1, 1, 1, 24);
  // Même matière pour la bande de roulement et le disque, plus clair vers le moyeu.
  const p = geo.getAttribute('position');
  const couleurs = new Float32BufferAttribute(new Float32Array(p.count * 3), 3);
  for (let i = 0; i < p.count; i++) {
    const gris = Math.hypot(p.getX(i), p.getZ(i)) < 0.1 ? 0.27 : 0.012;
    couleurs.setXYZ(i, gris, gris, gris);
  }
  geo.setAttribute('color', couleurs);
  geo.clearGroups();
  return geo;
}

function gabarit(node: Object3D) {
  const box = localBox(node);
  const taille = box.getSize(new Vector3());
  if (box.isEmpty() || Math.min(taille.x, taille.y, taille.z) <= 0) return null;
  // Le cylindre a son axe sur Y. Une roue importée peut tourner autour de X ou Z.
  const m = new Matrix4();
  if (taille.x <= taille.y && taille.x <= taille.z) m.makeRotationZ(Math.PI / 2);
  else if (taille.z < taille.y) m.makeRotationX(Math.PI / 2);
  m.premultiply(new Matrix4().makeScale(taille.x, taille.y, taille.z));
  m.scale(new Vector3(0.5, 1, 0.5));
  return m.setPosition(box.getCenter(new Vector3()));
}

export function creerRefletVoiture(
  prepared: { wheels: WheelRig; zones: ReadonlyMap<string, Material> },
  vehicle: Pick<VehicleManifest, 'kind' | 'interior'>,
  wheels: readonly Pick<Wheel, 'node'>[],
) {
  // Le motard et sa fourche font partie de la silhouette. Ils restent dans le miroir.
  if (vehicle.kind !== 'car' || wheels.length === 0) return null;
  const { ground, body } = prepared.wheels;
  const formes = wheels.flatMap(({ node }) => {
    const forme = node.parent === ground ? gabarit(node) : null;
    return forme ? [{ node, forme }] : [];
  });
  if (!formes.length) return null;
  const roues = new InstancedMesh(pneu(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), formes.length);
  roues.name = 'reflet_roues';
  roues.visible = false;
  roues.frustumCulled = false;
  ground.add(roues);
  const matrice = new Matrix4();
  const masques: Object3D[] = [];
  const teintes = new Set<Material>();
  for (const id of vehicle.interior?.tints ?? []) {
    const mat = prepared.zones.get(id);
    if (mat) teintes.add(mat);
  }
  // Les sièges et le pilote arrivent après les roues. Ne masquer que les objets visibles
  // pour ne jamais rallumer une pièce déjà retirée ou cachée par la caméra embarquée.
  const filtrer = (o: Object3D) => {
    if (o.name === 'conducteur' || o.name === 'habitacle_pose' || o.name === vehicle.interior?.steeringNode ||
      (o instanceof Mesh && teintes.has(o.material))) {
      masques.push(o);
      o.visible = false;
    }
  };
  return {
    avant() {
      body.traverseVisible(filtrer);
      let count = 0;
      for (const { node, forme } of formes) {
        if (!node.visible) continue;
        node.updateMatrix();
        roues.setMatrixAt(count++, matrice.multiplyMatrices(node.matrix, forme));
        masques.push(node);
        node.visible = false;
      }
      roues.count = count;
      roues.instanceMatrix.needsUpdate = true;
      roues.visible = count > 0;
    },
    apres() {
      roues.visible = false;
      for (const o of masques) o.visible = true;
      masques.length = 0;
    },
    dispose() {
      roues.removeFromParent();
      roues.geometry.dispose();
      roues.material.dispose();
      roues.dispose();
    },
  };
}
