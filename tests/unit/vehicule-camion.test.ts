// Le camion (assets-src/vehicles/camion/) : ce qui le distingue des autres véhicules. Trois essieux, roues arrière jumelées,
// nez entier qui bascule avec le capot, pièces faites de nœuds du modèle ; et rien de tout cela chez les autres.

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Box3, BoxGeometry, Mesh, Object3D, ShaderLib, Vector3, type Group, type MeshStandardMaterial } from 'three';
import { appelsMax, buildDrivers, buildInterior, buildVehicle, buildWheels, interiorWorst, VEHICLE_MAX, withWheels } from '../../tools/vehicles/build.mjs';
import * as compartiment from '../../tools/vehicles/compartiment.mjs';
import * as moteurs from '../../tools/vehicles/moteurs.mjs';
import { checkPieces, postesOf } from '../../src/data/pieces.ts';
import type { Build } from '../../src/data/vehicleTypes.ts';
import { validateManifest, VEHICLES } from '../../src/data/vehicles.ts';
import { resolveWheels } from '../../src/data/wheels.ts';
import { GARAGE } from '../../src/data/garage.ts';
import { rollingWheels } from '../../src/drive/scene/roues.ts';
import { montrerNoeuds } from '../../src/scene/vehicle/pieces.ts';
import { jumeler } from '../../src/scene/vehicle/wheels.ts';
import { prepare } from '../../src/scene/vehicle/VehicleModel.tsx';
import { builtModel, modeleSansTextures } from './places-modeles.ts';

const manifest = validateManifest(JSON.parse(readFileSync(new URL('../../public/assets/vehicles/camion/vehicle.json', import.meta.url), 'utf8')), 'camion');
const autres = VEHICLES.filter((v) => v.id !== 'camion');

describe('le camion', () => {
  let bytes: Uint8Array;
  let summary: Awaited<ReturnType<typeof buildVehicle>>['summary'];
  let model: Group;
  beforeAll(async () => {
    ({ bytes, summary } = await buildVehicle('camion'));
    model = await builtModel('camion');
    model.updateMatrixWorld(true);
  }, 60_000);

  it('substitut déclaré, sous les solives du garage, 60 000 à 185 000 triangles et moins de 70 appels à l’écran, roues comprises', () => {
    expect(manifest.placeholder).toBe('placeholder_camion');
    const box = new Box3().setFromObject(model);
    expect(box.max.y).toBeLessThan(GARAGE.room.height - 0.3);
    expect(box.max.x - box.min.x).toBeLessThan(6);
    const couts = compartiment.nodeCosts(bytes);
    const caches = ['capot_moteur_vitre', 'compartiment_moteur'].reduce((n, nom) => n + couts.get(nom)!.triangles, 0);
    const trop = compartiment.noeudsEnTrop(manifest, bytes);
    const { rim, tire } = manifest.wheels!.fit!;
    const roues = buildWheels();
    const [j, p] = [roues.get(`jante_${rim}.glb`)!, roues.get(`pneu_${tire}_auto.glb`)!];
    // Capot fermé : ni sa variante vitrée, ni le compartiment.
    const vus = summary.triangles + trop.triangles - caches + 6 * (j.triangles + p.triangles);
    expect(vus).toBeGreaterThan(60_000);
    // Relevé de 170 000 à 185 000 le 25 décembre : la cabine de concours (console, cadrans, capitons, rideaux) en ajoute 10 500.
    expect(vus).toBeLessThan(185_000);
  });

  it('tient le budget du § 8 au pire cas : six roues, habitacle, conducteur, pièces et capot les plus lourds', () => {
    const full = withWheels('camion', summary, buildWheels())!;
    expect(full.anchors).toBe(6);
    const engine = moteurs.engineModel(moteurs.readCatalogue().familles.find((f) => f.id === 'six-en-ligne-diesel')!).toGlb().bytes;
    const plus = [interiorWorst(summary, buildInterior()), [...buildDrivers().values()].find((d) => d.kind === 'car')!.budget, compartiment.noeudsEnTrop(manifest, bytes), compartiment.capotWorst(manifest, bytes, compartiment.engineInVehicle(engine))!];
    expect(plus.reduce((sum, item) => sum + item.triangles, full.triangles)).toBeLessThan(VEHICLE_MAX.triangles);
    expect(plus.reduce((sum, item) => sum + item.drawCalls, full.drawCalls)).toBeLessThanOrEqual(appelsMax(6));
    expect(appelsMax(4)).toBe(VEHICLE_MAX.drawCalls);
  }, 60_000);

  it('trois essieux : deux roues qui braquent, quatre qui portent, toutes tournent', () => {
    const ancres: Object3D[] = [];
    model.traverse((o) => void (o.name.startsWith('roue_') && ancres.push(o)));
    // Le modèle n'a que des ancres vides : l'app y pose la roue du catalogue.
    const roue = new BoxGeometry(0.8, 0.8, 0.25);
    for (const ancre of ancres) ancre.add(new Mesh(roue));
    model.updateMatrixWorld(true);
    const wheels = rollingWheels(model, ancres.map((node) => ({ node, radius: 0.42 })), 'car');
    for (const ancre of ancres) ancre.clear();
    expect(wheels).toHaveLength(6);
    expect(wheels.filter((w) => w.steer).map((w) => w.node.name).sort()).toEqual(['roue_avant_droite', 'roue_avant_gauche']);
  });

  it('roues arrière jumelées, à toute cote, dans la largeur de la caisse ; aucun autre véhicule n’en a', () => {
    const { rear } = resolveWheels(manifest, undefined)!;
    const pneu = new BoxGeometry(0.1, 0.1, rear!.width / 1000);
    const deux = jumeler(pneu, rear!);
    deux.computeBoundingBox();
    const { min, max } = deux.boundingBox!;
    expect(max.z).toBeCloseTo(rear!.width / 2000, 6);
    expect(min.z).toBeCloseTo(-1.5 * (rear!.width / 1000) - 0.03, 2);
    expect(max.y).toBeCloseTo(rear!.outer, 2);
    for (const v of autres) expect(v.wheels?.fit?.twin, v.id).toBeUndefined();
  });

  it('ses pièces se montrent une option à la fois ; le nez reste quand le capot est vitré ou déposé', () => {
    expect(postesOf(manifest).map((p) => p.id)).toEqual(['jupes', 'capot', 'pare_soleil', 'rampe_toit', 'pare_buffle']);
    const vus = (build: Build | undefined) => {
      montrerNoeuds(model, manifest, build);
      return ['pare_soleil_court', 'pare_soleil_long', 'rampe_projecteurs', 'rampe_projecteurs_feux', 'rampe_arceau', 'pare_buffle_tubes', 'pare_buffle_lame'].filter((nom) => model.getObjectByName(nom)!.visible);
    };
    expect(vus(undefined)).toEqual(['pare_soleil_court', 'rampe_projecteurs', 'rampe_projecteurs_feux']);
    expect(vus({ paints: {}, parts: { pare_soleil: 'long', rampe_toit: 'aucune', pare_buffle: 'lame' } })).toEqual(['pare_soleil_long', 'pare_buffle_lame']);
    expect(manifest.pieces?.capot).toMatchObject({ follows: 'nez_basculant' });
    expect(model.getObjectByName('nez_basculant')!.position.toArray()).toEqual(model.getObjectByName('capot_moteur')!.position.toArray());
    // Aucun autre véhicule n'a de pièce faite de nœuds, ni de nez qui suit.
    for (const v of autres) for (const mount of Object.values(v.pieces ?? {})) expect('nodes' in mount || 'follows' in mount, v.id).toBe(false);
  });

  it('un poste fait de nœuds mal déclaré est refusé', () => {
    const problemes = (mount: unknown) => {
      const out: string[] = [];
      checkPieces({ pieces: { rampe_toit: mount } }, out);
      return out.join();
    };
    const bon = manifest.pieces!.rampe_toit as object;
    expect(problemes(bon)).toBe('');
    expect(problemes({ ...bon, nodes: { projecteurs: [] } })).toMatch(/nodes/);
    expect(problemes({ ...bon, nodes: { inconnue: ['a'] } })).toMatch(/nodes/);
    expect(problemes({ ...bon, frame: undefined })).toMatch(/frame/);
  });

  it('la livrée tient sur toutes les peintures touchées, nez basculant compris', async () => {
    const { livery } = prepare(await modeleSansTextures(bytes), manifest);
    expect(livery!.skipped).toEqual([]);
    expect(livery!.materials.map((m) => m.material.name).sort()).toEqual(['paint_bande', 'paint_cabine', 'paint_capot', 'paint_toit']);
    // Les cadres du dessus se lisent l'avant en haut : largeur en travers du camion, hauteur dans sa longueur.
    for (const [id, enTravers] of [['capot', false], ['toit', true]] as const) {
      const { size } = manifest.livery!.find((zone) => zone.id === id)!;
      expect(size[0] > size[1], id).toBe(enTravers);
    }
  });

  it('il ne pleut pas dans la cabine : la planche peinte se fusionne avec la tôle et reste au sec', async () => {
    const { root } = prepare(await modeleSansTextures(bytes), manifest, { value: 1 });
    const tole = new Set<Mesh>();
    root.traverse((o) => void (o instanceof Mesh && (o.material as MeshStandardMaterial).name === 'paint_cabine' && tole.add(o)));
    expect(tole.size).toBe(1);
    const shader = { ...ShaderLib.physical, uniforms: {} } as Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
    ([...tole][0]!.material as MeshStandardMaterial).onBeforeCompile(shader, {} as Parameters<MeshStandardMaterial['onBeforeCompile']>[1]);
    const sec = new Box3(shader.uniforms.pmbSecMin!.value as Vector3, shader.uniforms.pmbSecMax!.value as Vector3);
    expect(sec.containsPoint(new Vector3(0.88, 1.45, 0.5))).toBe(true);
    // La boîte s'arrête à la planche : ni portes, ni capot, ni toit.
    expect(sec.getSize(new Vector3()).x).toBeLessThan(0.1);
    expect(sec.max.y).toBeLessThan(1.6);
    expect(sec.max.z).toBeLessThan(0.86);
  });

  it('le nez bascule vers l’avant sans toucher le sol ni sortir du garage', () => {
    const nez = [model.getObjectByName('nez_basculant')!, model.getObjectByName('capot_moteur')!];
    const { angle } = manifest.pieces!.capot as { angle: number };
    for (const n of nez) n.rotation.z = (angle * Math.PI) / 180;
    model.updateMatrixWorld(true);
    const box = new Box3();
    for (const n of nez) n.traverse((o) => void (o instanceof Mesh && box.expandByObject(o, true)));
    for (const n of nez) n.rotation.z = 0;
    model.updateMatrixWorld(true);
    expect(box.min.y).toBeGreaterThan(0.05);
    expect(box.max.y).toBeLessThan(GARAGE.room.height);
  });
});
