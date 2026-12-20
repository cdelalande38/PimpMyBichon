import { CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { creerRefletVoiture } from '../../src/drive/scene/refletVoiture.ts';

function montage() {
  const ground = new Group();
  const body = new Group();
  const node = new Group();
  ground.add(node);
  const pneu = new CylinderGeometry(0.35, 0.35, 0.2, 24).rotateZ(Math.PI / 2);
  node.add(new Mesh(pneu));
  node.position.set(1.3, 0.35, -0.8);
  const zones = new Map([['sieges', new MeshStandardMaterial()]]);
  const prepared = { wheels: { body, ground, anchors: [] }, zones };
  return { prepared, body, ground, node };
}

describe('reflet des voitures sur la chaussée', () => {
  it('suit le moyeu et le braquage des roues importées sans toucher à leur pose', () => {
    const { prepared, ground, node } = montage();
    const reflet = creerRefletVoiture(prepared, { kind: 'car' }, [{ node }])!;
    const roues = ground.getObjectByName('reflet_roues') as InstancedMesh;
    expect(roues.visible).toBe(false);
    for (const angle of [0, 0.43, -0.35]) {
      node.rotation.y = angle;
      const origine = node.quaternion.clone();
      reflet.avant();
      expect(node.visible).toBe(false);
      expect(roues.visible).toBe(true);
      expect(roues.count).toBe(1);
      const m = new Matrix4();
      roues.getMatrixAt(0, m);
      const centre = new Vector3().setFromMatrixPosition(m);
      expect(centre.distanceTo(node.position)).toBeLessThan(1e-6);
      const axe = new Vector3(0, 1, 0).transformDirection(m);
      expect(Math.abs(axe.dot(new Vector3(1, 0, 0).applyQuaternion(origine)))).toBeCloseTo(1);
      roues.geometry.computeBoundingBox();
      const taille = roues.geometry.boundingBox!.clone().applyMatrix4(m).getSize(new Vector3());
      expect(taille.y).toBeCloseTo(0.7);
      if (angle === 0) expect(taille.x).toBeCloseTo(0.2);
      reflet.apres();
      expect(node.quaternion.equals(origine)).toBe(true);
      expect(node.visible).toBe(true);
      expect(roues.visible).toBe(false);
    }
    reflet.dispose();
    expect(ground.children).toEqual([node]);
  });

  it('garde la carrosserie et restaure le pilote arrivé tard, sans rallumer les pièces retirées', () => {
    const { prepared, node, body, ground } = montage();
    const siege = new Mesh(undefined, prepared.zones.get('sieges'));
    const volant = new Group();
    volant.name = 'colonne';
    const carrosserie = new Mesh();
    body.add(siege, volant, carrosserie);
    const reflet = creerRefletVoiture(prepared, { kind: 'car', interior: { tints: ['sieges'], steeringNode: 'colonne' } }, [{ node }])!;
    const pilote = new Group();
    pilote.name = 'conducteur';
    const cache = new Group();
    cache.name = 'habitacle_pose';
    cache.visible = node.visible = false;
    body.add(pilote, cache);
    reflet.avant();
    expect(ground.getObjectByName('reflet_roues')?.visible).toBe(false);
    expect(carrosserie.visible).toBe(true);
    for (const objet of [siege, volant, pilote, cache]) expect(objet.visible).toBe(false);
    reflet.apres();
    for (const objet of [siege, volant, pilote]) expect(objet.visible).toBe(true);
    expect(cache.visible).toBe(false);
    expect(node.visible).toBe(false);
    reflet.dispose();
  });

  it('conserve les motos et les modèles sans roue montée', () => {
    const { prepared, ground, node } = montage();
    expect(creerRefletVoiture(prepared, { kind: 'bike' }, [{ node }])).toBeNull();
    expect(creerRefletVoiture(prepared, { kind: 'car' }, [])).toBeNull();
    expect(ground.children).toEqual([node]);
  });
});
