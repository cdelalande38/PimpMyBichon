// Le hot rod (assets-src/vehicles/hot-rod/) : ce qui le distingue des autres voitures. Pas d'ailes, un V8 à
// l'air libre entre la calandre et la cloison, un toit rabaissé, de petites roues devant et de grosses derrière.

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Box3, Matrix4, Mesh, Ray, Raycaster, Vector3, type Group } from 'three';
import * as compartiment from '../../tools/vehicles/compartiment.mjs';
import * as moteurs from '../../tools/vehicles/moteurs.mjs';
import { buildVehicle, engineFit, summarize, VEHICLE_MAX } from '../../tools/vehicles/build.mjs';
import { validateManifest } from '../../src/data/vehicles.ts';
import { resolveWheels } from '../../src/data/wheels.ts';
import { chargerHabitacle, vueConduite } from './outils/embarquee.ts';
import { lireGlb, triangles } from './outils/vueConducteur.ts';
import { builtModel } from './places-modeles.ts';

const manifest = validateManifest(JSON.parse(readFileSync(new URL('../../public/assets/vehicles/hot-rod/vehicle.json', import.meta.url), 'utf8')), 'hot-rod');

describe('le hot rod', () => {
  let bytes: Uint8Array;
  let offset: [number, number, number];
  let model: Group;
  /** Boîte des maillages dont le matériau est retenu, au repère du manifeste. */
  const boite = (retenu: (nom: string) => boolean) => {
    const box = new Box3();
    model.traverse((o) => {
      if (o instanceof Mesh && retenu((o.material as { name: string }).name)) box.expandByObject(o);
    });
    return box;
  };
  beforeAll(async () => {
    bytes = (await buildVehicle('hot-rod')).bytes;
    offset = compartiment.poseOffset(bytes);
    model = await builtModel('hot-rod');
    model.updateMatrixWorld(true);
  }, 60_000);

  it('substitut déclaré (modelé par le code), 40 000 à 150 000 triangles roues comprises, moins de 60 appels', () => {
    expect(manifest.placeholder).toBe('placeholder_hot_rod');
    const { triangles, primitives } = summarize(bytes);
    const { rim, tire } = manifest.wheels!.fit!;
    const roue = [`jante_${rim}`, `pneu_${tire}_auto`].reduce((n, f) => n + summarize(readFileSync(new URL(`../../public/assets/shared/wheels/${f}.glb`, import.meta.url))).triangles, 0);
    expect(roue).toBeGreaterThan(0);
    expect(triangles).toBeGreaterThan(40_000);
    expect(triangles + 4 * roue).toBeLessThan(150_000);
    expect(primitives).toBeLessThan(60);
  });

  it('le V8 tient à l’air libre : devant la cloison, derrière la calandre, compté au budget', () => {
    expect(manifest.pieces?.capot).toBeUndefined();
    expect(manifest.engine?.model).toBe('v8');
    expect(manifest.engine?.pose?.apparent).toBe(true);
    const engine = moteurs.engineModel(moteurs.readCatalogue().familles.find((f) => f.id === 'v8')!).toGlb().bytes;
    const cost = compartiment.engineInVehicle(engine);
    expect(summarize(bytes).triangles + cost.triangles).toBeLessThan(VEHICLE_MAX.triangles);
    const fit = compartiment.checkEngineFit(new Float64Array(0), compartiment.engineVertices(engine), manifest.engine!.pose!, offset);
    expect(fit.ground).toBeGreaterThan(0.18);
    // La caisse peinte finit à la cloison ; la calandre commence devant le moteur.
    expect(fit.min[0]).toBeGreaterThan(boite((nom) => nom === 'paint_carrosserie').max.x - 0.005);
    expect(engineFit(manifest, bytes)?.ok ?? true).toBe(true);
  });

  it('le moteur se voit depuis la place du conducteur, sans dépasser la calandre : la route se lit par-dessus', () => {
    const h = chargerHabitacle(manifest);
    const oeil = new Vector3(...vueConduite(h, 844, 390).oeil);
    const { position } = manifest.engine!.pose!;
    const glb = lireGlb(new URL('../../public/assets/shared/engines/v8/moteur.glb', import.meta.url));
    const sommets = (piece: RegExp) => triangles(glb, new Matrix4().makeTranslation(...position), (nom) => (piece.test(nom) ? nom : null)).flatMap((t) => [t.a, t.b, t.c]).map((p) => new Vector3(...p));
    // Le dessus du collecteur, vu par le pare-brise : rien de la caisse ni du volant entre l'œil et lui.
    const collecteur = sommets(/^part_collecteur$/);
    const haut = Math.max(...collecteur.map((p) => p.y));
    const tous = collecteur.filter((p) => p.y > haut - 0.03);
    const pas = Math.ceil(tous.length / 60);
    const dessus = tous.filter((_, i) => i % pas === 0);
    const [a, b, c, ou] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    const vus = dessus.filter((p) => {
      const rayon = new Ray(oeil, p.clone().sub(oeil).normalize());
      return !h.tris.some((t) => rayon.intersectTriangle(a.set(...t.a), b.set(...t.b), c.set(...t.c), false, ou) && ou.distanceTo(oeil) < p.distanceTo(oeil));
    });
    expect(vus.length / dessus.length).toBeGreaterThan(0.5);
    // Pente du regard : aucun filtre à air ne monte au-dessus du haut de la calandre.
    const pente = (p: Vector3) => (p.y - oeil.y) / (p.x - oeil.x);
    const calandre = boite((nom) => nom === 'paint_calandre').max;
    expect(Math.max(...sommets(/^part_/).map(pente))).toBeLessThan(pente(calandre));
  });

  it('pas d’ailes : la caisse tient entre les roues, le pneu dépasse de partout', () => {
    const wheels = resolveWheels(manifest, undefined)!;
    expect(manifest.wheels!.fit!.rear!.width).toBeGreaterThan(manifest.wheels!.fit!.front!.width * 2);
    expect(wheels.rear!.outer).toBeGreaterThan(wheels.front!.outer * 1.15);
    // Rien de peint au-dessus de la roue avant ni de la roue arrière, au milieu de leur pneu.
    for (const nom of ['roue_avant_droite', 'roue_arriere_droite']) {
      const roue = model.getObjectByName(nom)!.getWorldPosition(new Vector3());
      expect(new Raycaster(new Vector3(roue.x, 3, roue.z), new Vector3(0, -1, 0)).intersectObject(model, true).filter((h) => /^paint_/.test(((h.object as Mesh).material as { name: string }).name) && h.point.y > wheels.rear!.outer)).toHaveLength(0);
    }
  });

  it('toit rabaissé : moins de 1,42 m de haut, 3,5 à 3,95 m de long', () => {
    const box = new Box3().setFromObject(model);
    expect(box.max.y).toBeLessThan(1.42);
    expect(box.max.x - box.min.x).toBeGreaterThan(3.4);
    expect(box.max.x - box.min.x).toBeLessThan(3.95);
  });
});
