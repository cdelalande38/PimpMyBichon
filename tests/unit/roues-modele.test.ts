// Roues et habitacle d'un vrai modèle qui porte les siens (manifeste : `wheels.fit.own`,
// `interior.anchors`) : d'origine il garde tout, à l'identique ; sinon les pièces du catalogue partagé
// se montent à sa place, au centre de ses moyeux, à la bonne cote, sans traverser son étrier, et ses
// propres pièces reviennent quand on repasse à l'origine.
import { readFileSync } from 'node:fs';
import { Box3, Mesh, Vector3, type Group, type Material, type Object3D } from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { interiorFiles, piecesFor, resolveInterior } from '../../src/data/habitacle.ts';
import { PREPARATION_ORIGINE } from '../../src/data/adherence.ts';
import { preparationDe } from '../../src/data/preparation.ts';
import { validateManifest, VEHICLES } from '../../src/data/vehicles.ts';
import type { Build, VehicleManifest } from '../../src/data/vehicleTypes.ts';
import { ORIGINE, outerRadius, resolveWheels, rimsFor, tiresFor, WHEEL_CATALOGUE, WHEEL_TUNE, wheelFiles, wheelOrigin, wheelsTouched } from '../../src/data/wheels.ts';
import { rollingWheels } from '../../src/drive/scene/roues.ts';
import { mountWheels, type WheelRig } from '../../src/scene/vehicle/wheels.ts';
import * as kit from '../../tools/vehicles/kit.mjs';
import { buildRim, buildTire, readCatalogue } from '../../tools/vehicles/roues.mjs';
import { modeleSansTextures } from './places-modeles.ts';

interface Prepared {
  root: Group;
  wheels: WheelRig;
  interiorOwn: { steering: Object3D[]; seat: Object3D[] };
}
const MODULE = '../../src/scene/vehicle/VehicleModel.tsx';
const { prepare } = (await import(/* @vite-ignore */ MODULE)) as { prepare: (source: Group, vehicle: VehicleManifest) => Prepared };

const vehicle = VEHICLES.find((v) => v.wheels?.fit?.own) as VehicleManifest;
const fit = vehicle.wheels!.fit!;
const catalogue = readCatalogue();
const build = (parts: Build['parts'], tune?: Build['tune']): Build => ({ paints: {}, ...(parts ? { parts } : {}), ...(tune ? { tune } : {}) });

/** Jante et pneu du catalogue, fabriqués en mémoire comme par `npm run vehicles:build`. */
async function piece(node: string, parts: ReturnType<typeof buildRim>): Promise<GLTF> {
  const model = new kit.Model(node);
  model.add(node, parts.filter((part) => !part.frein));
  if (parts.some((part) => part.frein)) model.add('frein', parts.filter((part) => part.frein));
  return { scene: await modeleSansTextures(new Uint8Array(model.toGlb().bytes)) } as unknown as GLTF;
}

const meshesUnder = (node: Object3D): Mesh[] => {
  const found: Mesh[] = [];
  node.traverse((object) => {
    if (object instanceof Mesh) found.push(object);
  });
  return found;
};
const named = (node: Object3D, names: readonly string[]) => meshesUnder(node).filter((mesh) => names.includes((mesh.material as Material).name));

/** Rayon mesuré autour de l'axe (Z du véhicule, au centre du moyeu) et étendue le long de l'axe. */
function around(prepared: Prepared, at: { x: number; y: number; z: number }, meshes: Mesh[]): { inner: number; outer: number; z: [number, number] } {
  prepared.root.updateMatrixWorld(true);
  const p = new Vector3();
  let [inner, outer, low, high] = [Infinity, 0, Infinity, -Infinity];
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      const r = Math.hypot(p.x - at.x, p.y - at.y);
      inner = Math.min(inner, r);
      outer = Math.max(outer, r);
      low = Math.min(low, p.z - at.z);
      high = Math.max(high, p.z - at.z);
    }
  }
  return { inner, outer, z: [low, high] };
}

let prepared: Prepared;
beforeAll(async () => {
  prepared = prepare(await modeleSansTextures(new Uint8Array(readFileSync(new URL(`../../public/assets/vehicles/${vehicle.id}/body.glb`, import.meta.url)))), vehicle);
}, 60_000);

describe('les choix d’un modèle qui a ses roues et son habitacle', () => {
  it('l’origine d’abord, puis tout le catalogue ; rien de choisi, rien à charger', () => {
    expect(rimsFor(vehicle).map((rim) => rim.id)).toEqual([ORIGINE, ...WHEEL_CATALOGUE.rims.filter((rim) => rim.kind === 'car').map((rim) => rim.id)]);
    expect(tiresFor(vehicle).map((tire) => tire.id)).toEqual([ORIGINE, ...WHEEL_CATALOGUE.tires.map((tire) => tire.id)]);
    expect(wheelOrigin(vehicle)).toEqual({ rim: ORIGINE, tire: ORIGINE });
    const stock = resolveWheels(vehicle, undefined)!;
    expect([stock.rim?.id, stock.tire?.id]).toEqual([ORIGINE, ORIGINE]);
    expect(wheelFiles(vehicle, stock)).toEqual({ rim: null, tire: null });
    expect(wheelsTouched({ paints: {} }, 'roues')).toBe(false);
    expect(wheelFiles(vehicle, resolveWheels(vehicle, build({ pneus: 'tout_terrain' })))).toEqual({ rim: null, tire: expect.stringContaining('tout_terrain') });
    for (const slot of ['steering', 'knob', 'seats'] as const) expect(piecesFor(vehicle, slot)[0]?.id).toBe(ORIGINE);
    const interior = resolveInterior(vehicle, undefined)!;
    expect(interiorFiles(interior)).toEqual({ steering: null, knob: null, seat: null });
    expect(resolveInterior(vehicle, build({ sieges: 'baquet', volant: 'disparu' }))!.seats?.id).toBe('baquet');
    expect(resolveInterior(vehicle, build({ volant: 'disparu' }))!.steering?.id).toBe(ORIGINE);
  });

  it('avec ses roues, il roule exactement comme avant ; un autre pneu compte par météo', () => {
    expect(preparationDe(vehicle, undefined)).toEqual(PREPARATION_ORIGINE);
    expect(preparationDe(vehicle, build({ jantes: 'huit_branches', volant: 'sport' }))).toEqual(PREPARATION_ORIGINE);
    expect(preparationDe(vehicle, build({ pneus: 'tout_terrain' })).tenue.neige).toBeGreaterThan(1.1);
    expect(preparationDe(vehicle, build({ pneus: 'piste' })).tenue.sec).toBeGreaterThan(1);
    expect(preparationDe(vehicle, build({ pneus: 'piste' })).tenue.pluie).toBeLessThan(1);
  });

  it('un manifeste faux est refusé en le disant', () => {
    const raw = JSON.parse(readFileSync(new URL(`../../public/assets/vehicles/${vehicle.id}/vehicle.json`, import.meta.url), 'utf8')) as { wheels: { fit: Record<string, unknown> }; interior: Record<string, unknown> };
    const wrong = (change: (m: typeof raw) => void) => {
      const copy = structuredClone(raw);
      change(copy);
      return () => validateManifest(copy, vehicle.id);
    };
    expect(wrong((m) => (m.wheels.fit.own = { rim: [] }))).toThrow(/wheels\.fit\.own/);
    expect(wrong((m) => (m.interior.anchors = { volant: { position: [0, 1] } }))).toThrow(/interior\.anchors/);
    expect(wrong((m) => delete m.interior.seatNodes)).toThrow(/interior\.seats/);
  });
});

describe('les roues montées', () => {
  it('d’origine : aucune pièce ne bouge, même rayon de roulement', () => {
    const before = prepared.wheels.anchors.map((anchor) => ({ parts: meshesUnder(anchor.node).map((m) => m.uuid), at: anchor.node.position.toArray() }));
    const mounted = mountWheels(prepared.wheels, vehicle, resolveWheels(vehicle, undefined)!, { rim: null, tire: null, rimPaint: null, mark: '#fff' } as never);
    expect(prepared.wheels.anchors.map((anchor) => ({ parts: meshesUnder(anchor.node).map((m) => m.uuid), at: anchor.node.position.toArray() }))).toEqual(before);
    mounted.spins.forEach((spin, i) => expect(spin.radius).toBe(prepared.wheels.anchors[i]!.base.y));
    expect(rollingWheels(prepared.root, mounted.spins)).toHaveLength(4);
    mounted.dispose();
  });

  const width = fit.width ?? [fit.front.width, fit.front.width];
  it('chaque jante, aux cotes extrêmes : centrée sur le moyeu, à la cote, autour de l’étrier, puis rendue', async () => {
    const tires = new Map<string, GLTF>();
    for (const entry of catalogue.tires) tires.set(entry.id, await piece('pneu', buildTire(entry, 'car', catalogue)));
    const rims = new Map<string, GLTF>();
    for (const entry of catalogue.rims.filter((rim) => rim.kind === 'car')) rims.set(entry.id, await piece('jante', buildRim(entry, catalogue)));
    const stock = prepared.wheels.anchors.map((anchor) => ({ parts: meshesUnder(anchor.node).length, tire: around(prepared, { ...anchor.base }, named(anchor.node, fit.own!.tire)) }));
    const tireIds = [ORIGINE, ...tires.keys()];
    const cases = [ORIGINE, ...rims.keys()].flatMap((rim, i) => [fit.front, { diameter: fit.diameter[0], width: width[0], aspect: fit.aspect[1] }, { diameter: fit.diameter[1], width: width[1], aspect: fit.aspect[0] }].map((size, j) => ({ rim, tire: tireIds[(i + j) % tireIds.length]!, size })));
    for (const { rim, tire, size } of cases) {
      const label = `${rim}, ${tire}, ${size.width}/${size.aspect} R${size.diameter}`;
      const resolved = resolveWheels(vehicle, build({ jantes: rim, pneus: tire }, { [WHEEL_TUNE.diameter]: size.diameter, [WHEEL_TUNE.width]: size.width, [WHEEL_TUNE.aspect]: size.aspect }))!;
      const mounted = mountWheels(prepared.wheels, vehicle, resolved, { rim: rims.get(rim) ?? null, tire: tires.get(tire) ?? null, rimPaint: null, mark: '#ffffff' } as never);
      const radius = outerRadius(size);
      prepared.wheels.anchors.forEach((anchor, i) => {
        const at = anchor.node.getWorldPosition(new Vector3());
        // Le pneu touche le sol : le moyeu monte du rayon gagné.
        expect(at.y, label).toBeCloseTo(anchor.base.y + radius - outerRadius(fit.front), 3);
        const brake = named(anchor.node, ['Brake', 'BrakeDisc']);
        expect(brake.length, label).toBeGreaterThan(0);
        const whole = around(prepared, at, meshesUnder(anchor.node));
        // Mesuré autour de l'axe du véhicule : le carrossage du modèle élargit le pneu d'origine d'autant.
        expect(Math.abs(whole.outer - stock[i]!.tire.outer - radius + outerRadius(fit.front)), label).toBeLessThan(0.012);
        // Largeur : pas plus que le pneu d'origine et ce que la cote ajoute, des deux côtés (aile, triangle).
        const grow = Math.max(0, (size.width - fit.front.width) / 2000) + 0.012;
        expect(whole.z[0], label).toBeGreaterThan(stock[i]!.tire.z[0] - grow - 0.01);
        expect(whole.z[1], label).toBeLessThan(stock[i]!.tire.z[1] + grow + 0.01);
        // L'étrier et le disque tiennent dans le fût.
        const disc = around(prepared, at, brake);
        expect(disc.outer, label).toBeLessThan((size.diameter * 0.0254) / 2);
      });
      expect(new Set(mounted.spins.map((spin) => spin.radius.toFixed(4))).size, label).toBe(1);
      mounted.dispose();
      prepared.wheels.anchors.forEach((anchor, i) => expect(meshesUnder(anchor.node).length, label).toBe(stock[i]!.parts));
    }
  }, 120_000);

  it('un modèle qui a ses freins n’en reçoit pas d’autres', async () => {
    const rim = await piece('jante', buildRim(catalogue.rims.find((r) => r.id === 'cinq_batons')!, catalogue));
    const count = (meshes: Mesh[]) => meshes.reduce((n, mesh) => n + (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3, 0);
    const { node } = prepared.wheels.anchors[0]!;
    const kept = count(meshesUnder(node)) - count(named(node, fit.own!.rim));
    const brakes = count(meshesUnder(rim.scene.getObjectByName('frein')!));
    const mounted = mountWheels(prepared.wheels, vehicle, resolveWheels(vehicle, build({ jantes: 'cinq_batons' }))!, { rim, tire: null, rimPaint: null, mark: '#ffffff' } as never);
    expect(brakes).toBeGreaterThan(0);
    expect(count(meshesUnder(node))).toBe(kept + count(meshesUnder(rim.scene)) - brakes);
    mounted.dispose();
  });
});

describe('l’habitacle monté', () => {
  it('ses ancres sont sur la caisse, son volant pend à la sienne sans bouger, ses sièges se retirent', () => {
    const anchors = vehicle.interior!.anchors!;
    prepared.root.updateMatrixWorld(true);
    for (const [name, spec] of Object.entries(anchors)) {
      const at = prepared.root.getObjectByName(name)!.getWorldPosition(new Vector3());
      expect(at.distanceTo(new Vector3(...spec.position)), name).toBeLessThan(1e-6);
    }
    const [wheel] = prepared.interiorOwn.steering;
    expect(wheel?.parent?.name).toBe('volant');
    // Le centre du volant d'origine est sur l'ancre, et l'ancre regarde le conducteur (vers l'arrière et le haut).
    expect(new Box3().setFromObject(wheel!).getCenter(new Vector3()).distanceTo(new Vector3(...anchors.volant!.position))).toBeLessThan(0.12);
    const axis = new Vector3(0, 0, 1).applyQuaternion(prepared.root.getObjectByName('volant')!.quaternion);
    expect(axis.x).toBeLessThan(-0.9);
    expect(axis.y).toBeGreaterThan(0.2);
    // Les quatre sièges, et eux seuls, sous le pavillon et entre les portes.
    expect(prepared.interiorOwn.seat.length).toBeGreaterThan(0);
    const box = new Box3();
    for (const object of prepared.interiorOwn.seat) box.expandByObject(object);
    expect(box.max.y).toBeLessThan(1.1);
    expect(Math.max(-box.min.z, box.max.z)).toBeLessThan(0.82);
  });
});
