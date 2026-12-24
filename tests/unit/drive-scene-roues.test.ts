// Roues qui tournent en sortie de nuit (src/drive/scene/roues.ts) : axe pris dans le repère du
// véhicule et non du monde (le véhicule est déjà posé sur la route, cap quelconque), roue redressée
// (modèle à Z vers le haut, roues avant braquées : le cas du concept), et rotation sans voile.
import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createPose, hauteurSol } from '../../src/drive/rail.ts';
import { asseoir, creerAssise, localBox, rollingWheels } from '../../src/drive/scene/roues.ts';

/** Un véhicule posé sur la route (cap 1,2 rad), une roue dont le nœud vient d'un modèle à Z vers le haut, braquée de 30°. */
function setup(): { root: Group; node: Group; wheel: Mesh } {
  const road = new Group();
  road.rotation.y = 1.2;
  road.position.set(120, 40, -300);
  const root = new Group();
  road.add(root);
  const node = new Group();
  // Repère du modèle : Z vers le haut (−90° autour de X), roue braquée de 30° autour de la verticale du modèle.
  node.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 6));
  node.position.set(1.4, 0.35, 0.8);
  root.add(node);
  // Roue : cylindre d'axe X dans son nœud (essieu sur le côté du modèle d'origine).
  const wheel = new Mesh(new CylinderGeometry(0.35, 0.35, 0.25, 16).rotateZ(Math.PI / 2), new MeshBasicMaterial());
  node.add(wheel);
  return { root, node, wheel };
}

describe('roues qui tournent', () => {
  it('axe sur le côté du véhicule, quel que soit le cap sur la route', () => {
    const { root, node } = setup();
    const [w] = rollingWheels(root, [{ node, radius: 0.35 }]);
    expect(w).toBeDefined();
    root.updateWorldMatrix(true, true);
    const parentInRoot = root.getWorldQuaternion(new Quaternion()).invert().multiply(node.parent!.getWorldQuaternion(new Quaternion()));
    const side = w!.axis.clone().applyQuaternion(parentInRoot);
    expect(Math.abs(side.z)).toBeCloseTo(1, 5);
  });

  it('redressée puis tournée : l’essieu reste sur le côté, le centre ne bouge pas', () => {
    const { root, node } = setup();
    const [w] = rollingWheels(root, [{ node, radius: 0.35 }]);
    const centre = node.position.clone();
    for (const angle of [0, 0.7, 2.1, 4]) {
      node.quaternion.copy(new Quaternion().setFromAxisAngle(w!.axis, -angle).multiply(w!.base));
      const axle = new Vector3(1, 0, 0).applyQuaternion(node.quaternion).applyQuaternion(node.parent!.quaternion);
      // L'essieu du cylindre (X du nœud, puis Y du maillage tourné) : sur le côté du véhicule, sans voile.
      expect(Math.abs(axle.z), `angle ${angle}`).toBeCloseTo(1, 4);
      expect(node.position.distanceTo(centre)).toBe(0);
    }
  });

  it('sans redressement, l’ancien calcul (axe du monde) aurait fait tourner la roue de travers', () => {
    const { root, node } = setup();
    root.updateWorldMatrix(true, true);
    const parentWorld = node.parent!.getWorldQuaternion(new Quaternion());
    const worldAxisInParent = new Vector3(0, 0, 1).applyQuaternion(parentWorld.clone().invert());
    // Avec le véhicule au cap 1,2 rad, l'axe Z du monde n'est plus le côté du véhicule.
    expect(Math.abs(worldAxisInParent.z)).toBeLessThan(0.5);
  });

  it('une roue dont le pivot est loin de son centre reste fixe', () => {
    const { root, node, wheel } = setup();
    wheel.position.set(0.4, 0, 0);
    expect(rollingWheels(root, [{ node, radius: 0.35 }])).toEqual([]);
  });
});

describe('véhicule posé sur le sol', () => {
  /** Une voiture (ou une moto, sans écart de voie) dans son groupe de route, et le sol sous le bas de chaque pneu. */
  const voiture = (voie = 0.8, bordure = 0.14) => {
    const groupe = new Group();
    groupe.rotation.order = 'YZX';
    const caisse = new Group();
    caisse.rotation.order = 'XZY';
    groupe.add(caisse);
    const poses = voie ? [[1.3, voie], [1.3, -voie], [-1.3, voie], [-1.3, -voie]] : [[0.7, 0], [-0.7, 0]];
    const roues = poses.map(([x = 0, z = 0]) => {
      const node = new Group();
      // Repère du modèle à Z vers le haut et au centimètre, comme dans certains fichiers.
      const modele = new Group();
      modele.rotation.x = -Math.PI / 2;
      modele.scale.setScalar(0.01);
      modele.add(node);
      caisse.add(modele);
      node.position.set(x * 100, -z * 100, 33);
      node.add(new Mesh(new CylinderGeometry(33, 33, 20, 16), new MeshBasicMaterial()));
      return { node, radius: 0.33 };
    });
    const wheels = rollingWheels(caisse, roues);
    const pose = { ...createPose(), width: 7, rive: 3.5, bordure, s: 10 };
    const assise = creerAssise();
    const poser = (offset: number, { yaw = 0, roll = 0, dive = 0, dt = 0 } = {}) => {
      asseoir(assise, wheels, pose, offset, yaw, roll, dive, dt);
      groupe.position.y = assise.y;
      groupe.rotation.set(assise.roulis, yaw, assise.tangage);
      caisse.rotation.set(roll, 0, dive);
      groupe.updateWorldMatrix(true, true);
      // Route vers +X : la gauche (écart positif) est −Z.
      return wheels.map((w) => {
        const p = w.node.getWorldPosition(new Vector3());
        return p.y - 0.33 - pose.pitch * p.x - hauteurSol(pose, offset - p.z);
      });
    };
    return { assise, pose, poser, wheels };
  };

  it('chaque pneu touche le sol : au milieu, à cheval sur la bordure, tout entier dessus, en travers', () => {
    const { wheels, poser, assise } = voiture();
    expect(wheels).toHaveLength(4);
    for (const offset of [0, 1.5, 2.72, 3, -3, 4.6, -4.6]) {
      for (const yaw of [0, 0.3, -0.5]) {
        assise.s = Number.NaN;
        for (const ecart of poser(offset, { yaw })) expect(Math.abs(ecart), `écart ${offset}, cap ${yaw}`).toBeLessThan(0.02);
      }
    }
  });

  it('la caisse penche du côté de la chaussée, remonte de la bordure, et reste droite une fois dessus', () => {
    const { poser, assise } = voiture();
    poser(3.4);
    // Roues de gauche (−Z) sur le trottoir : toit vers la droite, roulis positif.
    expect(assise.roulis).toBeGreaterThan(0.05);
    expect(assise.y).toBeGreaterThan(0.06);
    assise.s = Number.NaN;
    poser(5);
    expect(assise.y).toBeCloseTo(0.14, 2);
    expect(Math.abs(assise.roulis)).toBeLessThan(0.01);
  });

  it('la montée est progressive, le roulis et la plongée de la caisse ne décollent pas les pneus', () => {
    const { poser, assise } = voiture();
    poser(2.5);
    let avant = assise.y;
    for (let offset = 2.5; offset < 4.6; offset += 0.03) {
      for (const ecart of poser(offset, { dt: 1 / 60, roll: 0.03, dive: 0.01 })) expect(Math.abs(ecart)).toBeLessThan(0.045);
      expect(Math.abs(assise.y - avant)).toBeLessThan(0.02);
      avant = assise.y;
    }
  });

  it('une moto suit le sol sans pencher', () => {
    const { poser, assise } = voiture(0);
    for (const ecart of poser(4.5, { roll: 0.4 })) expect(Math.abs(ecart)).toBeLessThan(0.03);
    expect(assise.roulis).toBeCloseTo(0, 9);
    expect(assise.y).toBeCloseTo(0.14, 6);
  });
});

describe('boîte d’une roue', () => {
  it('dans le repère de la caisse, elle ne grossit pas avec le cap de la route', () => {
    const { root, node, wheel } = setup();
    // Un maillage tourné d'un huitième de tour autour de l'essieu ne la grossit pas non plus.
    node.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    wheel.rotation.x = Math.PI / 4;
    root.updateWorldMatrix(true, true);
    const box = localBox(node, root, true);
    // Roue de 25 cm de large, centrée à 0,8 m : le flanc est à 0,925 m.
    expect(box.max.z).toBeCloseTo(0.925, 4);
    expect(box.min.z).toBeCloseTo(0.675, 4);
    expect(box.max.y).toBeCloseTo(0.7, 2);
  });
});
