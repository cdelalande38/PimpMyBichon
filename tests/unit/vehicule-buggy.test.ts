// Le buggy (assets-src/vehicles/buggy/) : ce qui le distingue des autres voitures. Sa cuve et ses ailes
// suivent le modèle d'origine (origine.glb), son moteur est à l'air libre, ses pneus arrière sont plus
// larges, son habitacle est ouvert sous l'arceau.

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Box3, Mesh, MeshBasicMaterial, Raycaster, Vector3, type Group } from 'three';
import { coque, lireOrigine } from '../../tools/vehicles/origine.mjs';
import * as compartiment from '../../tools/vehicles/compartiment.mjs';
import * as moteurs from '../../tools/vehicles/moteurs.mjs';
import { buildVehicle, engineFit, summarize, VEHICLE_MAX } from '../../tools/vehicles/build.mjs';
import { validateManifest } from '../../src/data/vehicles.ts';
import { resolveWheels } from '../../src/data/wheels.ts';
import { INTERIOR_CATALOGUE } from '../../src/data/habitacle.ts';
import { builtModel, poseSeats, resolveEye } from './places-modeles.ts';

const manifest = validateManifest(JSON.parse(readFileSync(new URL('../../public/assets/vehicles/buggy/vehicle.json', import.meta.url), 'utf8')), 'buggy');

describe('le buggy', () => {
  let bytes: Uint8Array;
  let offset: readonly number[];
  let model: Group;
  beforeAll(async () => {
    bytes = (await buildVehicle('buggy')).bytes;
    offset = compartiment.poseOffset(bytes);
    model = await builtModel('buggy');
    model.updateMatrixWorld(true);
  }, 60_000);

  it('substitut déclaré (modelé par le code), 40 000 à 120 000 triangles', () => {
    expect(manifest.placeholder).toBe('placeholder_buggy');
    const { triangles, primitives } = summarize(bytes);
    expect(triangles).toBeGreaterThan(40_000);
    expect(triangles).toBeLessThan(120_000);
    expect(primitives).toBeLessThan(60);
  });

  it('garde les volumes du modèle d’origine : cuve et ailes à 3 cm près', () => {
    const origine = lireOrigine(new URL('../../assets-src/vehicles/buggy/origine.glb', import.meta.url));
    // Au rayon vertical (cuve et faîte des ailes) : hauteur du dessus aux mêmes points des deux modèles.
    const dessusDe = (meshes: Mesh[], x: number, z: number) => new Raycaster(new Vector3(x, 3, z), new Vector3(0, -1, 0)).intersectObjects(meshes, false)[0]?.point.y;
    const mat = new MeshBasicMaterial({ side: 2 });
    const source = ['body_01', 'body_03', 'body_04', 'body_05', 'body_06'].flatMap((nom) => coque(origine, nom, 'black').map((part) => new Mesh(part.geometry, mat)));
    const pose: Mesh[] = [];
    model.traverse((o) => {
      if (o instanceof Mesh && /^paint_(carrosserie|capot|ailes)/.test((o.material as { name: string }).name)) pose.push(o);
    });
    for (const [x, z] of [[0.8, 0.15], [1, 0.25], [1.2, 0.15], [1.35, 0.1], [-1, 0.2], [1.02, 0.75], [0.8, 0.75], [1.25, 0.75], [-1.02, 0.8], [-0.75, 0.8], [-1.3, 0.8]] as const) {
      const avant = dessusDe(source, x, z);
      const apres = dessusDe(pose, x - (offset[0] ?? 0), z);
      expect(avant, `${x}, ${z}`).toBeDefined();
      expect(Math.abs((apres ?? 9) - (avant ?? 0)), `${x}, ${z}`).toBeLessThan(0.03);
    }
  });

  it('son moteur est à l’air libre : compté au budget, haut sur pattes, derrière la cuve et entre les haubans', () => {
    expect(manifest.pieces?.capot).toBeUndefined();
    expect(manifest.engine?.pose?.apparent).toBe(true);
    const famille = moteurs.readCatalogue().familles.find((f) => f.id === manifest.engine?.model);
    const engine = moteurs.engineModel(famille!).toGlb().bytes;
    const cost = compartiment.engineInVehicle(engine);
    expect(compartiment.capotWorst(manifest, bytes, cost)).toMatchObject(cost);
    const { triangles } = summarize(bytes);
    expect(triangles + cost.triangles).toBeLessThan(VEHICLE_MAX.triangles);
    const fit = compartiment.checkEngineFit(new Float64Array(0), compartiment.engineVertices(engine), manifest.engine!.pose!, compartiment.poseOffset(bytes));
    expect(fit.ground).toBeGreaterThan(0.2);
    // Dos de la cuve en x = −1,222 et haubans à ±0,39 m (repère du modèle ; le bilan est posé).
    expect(fit.max[0]).toBeLessThan(-1.222 - (offset[0] ?? 0));
    expect(Math.max(fit.max[2], -fit.min[2])).toBeLessThan(0.39);
    expect(engineFit(manifest, bytes)?.ok ?? true).toBe(true);
  });

  it('pneus tout-terrain, nettement plus larges derrière', () => {
    const wheels = resolveWheels(manifest, undefined);
    expect(wheels?.tire?.id).toBe('tout_terrain');
    expect(manifest.wheels!.fit!.rear!.width).toBeGreaterThan(manifest.wheels!.fit!.front!.width * 1.4);
    expect(wheels!.rear!.outer).toBeGreaterThan(wheels!.front!.outer);
  });

  it('habitacle ouvert : le ciel au-dessus des sièges, la tête sous l’arceau, l’œil au-dessus du pare-brise', () => {
    expect(manifest.cabin?.sky).toBeUndefined();
    const remove = poseSeats(model, INTERIOR_CATALOGUE.anchors.seats, 'baquet', manifest.interior?.seats?.scale ?? 1);
    const eye = new Vector3(...(resolveEye(model, manifest.interiorView!).eye as [number, number, number]));
    remove();
    const above = new Raycaster(eye, new Vector3(0, 1, 0)).intersectObject(model, true);
    expect(above).toHaveLength(0);
    const cage = new Box3().setFromObject(model).max.y;
    expect(cage - eye.y).toBeGreaterThan(0.25);
    // Vers l'horizon, droit devant : rien, pas même la vitre.
    expect(new Raycaster(eye, new Vector3(1, 0, 0)).intersectObject(model, true)).toHaveLength(0);
  });
});
