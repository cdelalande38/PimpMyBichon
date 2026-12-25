// Ciel étoilé d'un véhicule (src/scene/cabin.ts place les points) : un seul maillage instancié, un appel de dessin, dans le
// repère du véhicule. Le garage (src/scene/GarageCanvas.tsx, CabinLights) et la sortie (src/drive/scene/vehicule.tsx,
// useCielSortie) montrent le même.

import { CircleGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';
import type { StarrySky } from '../../data/vehicleTypes.ts';
import { starLayout } from '../cabin.ts';

/**
 * Force des points du ciel étoilé : au-delà de 1, ils passent le seuil du halo (bloom). Assez haut
 * pour qu'un point de quelques millimètres, plus petit qu'un pixel, se lise encore sur le pavillon.
 */
const STAR_GLOW = 2.4;
/** Disque d'un point du ciel, tourné vers le bas (on le voit depuis les sièges). */
const STAR_DISC = new CircleGeometry(1, 8).rotateX(Math.PI / 2);

export function buildSky(sky: StarrySky): InstancedMesh {
  const layout = starLayout(sky);
  const material = new MeshBasicMaterial({ color: new Color(sky.color).multiplyScalar(STAR_GLOW), toneMapped: false, fog: false });
  const mesh = new InstancedMesh(STAR_DISC, material, layout.length);
  mesh.name = 'ciel_etoile';
  const matrix = new Matrix4();
  layout.forEach((star, i) => {
    matrix.makeScale(star.radius, star.radius, star.radius).setPosition(star.x, star.y, star.z);
    mesh.setMatrixAt(i, matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Libère le maillage et sa matière ; le disque, partagé, reste. */
export function disposeSky(mesh: InstancedMesh): void {
  mesh.dispose();
  (mesh.material as MeshBasicMaterial).dispose();
}
