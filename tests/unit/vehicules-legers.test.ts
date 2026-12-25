// Modèles allégés des rivaux (tools/vehicles/leger.mjs, public/assets/vehicles/<id>/leger.glb) : budget de chacun,
// nœuds et matières que l'app attend, mesures du modèle complet, ni trou ni face retournée, et le manifeste qui va avec.
// Les fichiers viennent de `npm run vehicles:build` (non versionnés) : sans eux, les contrôles de modèles sont sautés.

import { existsSync, readFileSync } from 'node:fs';
import { DoubleSide, Mesh, Raycaster, Vector3, type Group, type MeshStandardMaterial, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { legerUrl, manifesteLeger, modelUrl, VEHICLES } from '../../src/data/vehicles.ts';
import type { VehicleManifest } from '../../src/data/vehicleTypes.ts';
import { measureSeating } from '../../src/scene/vehicle/conducteur.ts';
import { LEGER_MAX } from '../../tools/vehicles/leger.mjs';
import { modeleSansTextures } from './places-modeles.ts';

// Un module .tsx échappe au typage des tests : import dynamique, la part utile de son interface écrite ici.
interface DriveModule {
  prepareForDrive: (source: Group, vehicle: VehicleManifest) => {
    prepared: { root: Group; halfLength: number; halfWidth: number; height: number };
    tails: MeshStandardMaterial[];
  };
}
const { prepareForDrive } = (await import(/* @vite-ignore */ '../../src/drive/scene/vehicule.tsx')) as DriveModule;

const fichier = (id: string, nom: string) => `public/assets/vehicles/${id}/${nom}`;
const lire = (id: string, nom: string) => modeleSansTextures(new Uint8Array(readFileSync(fichier(id, nom))));
const maillages = (racine: Object3D) => {
  const out: Mesh[] = [];
  racine.traverse((o) => {
    if (o instanceof Mesh) out.push(o);
  });
  return out;
};

describe('manifeste de l’allégé', () => {
  it.each(VEHICLES.map((v) => [v.id, v] as const))('%s : ses roues et son moteur sont dans le fichier, le reste est celui du véhicule', (_, vehicle) => {
    const leger = manifesteLeger(vehicle);
    expect(modelUrl(leger)).toBe(legerUrl(vehicle));
    expect(leger.wheels?.fit).toBeUndefined();
    expect(leger.engine?.pose).toBeUndefined();
    expect(leger.zones).toBe(vehicle.zones);
    expect(leger.exhaust).toBe(vehicle.exhaust);
  });
});

describe.skipIf(!VEHICLES.every((v) => existsSync(fichier(v.id, 'leger.glb')) && existsSync(fichier(v.id, 'body.glb'))))('modèle allégé', () => {
  it.each(VEHICLES.map((v) => [v.id, v] as const))('%s : au budget, monté comme le complet, sans trou', async (id, vehicle) => {
    const source = await lire(id, 'leger.glb');
    const meshes = maillages(source);
    const triangles = meshes.reduce((n, m) => n + (m.geometry.index?.count ?? 0) / 3, 0);
    expect(triangles + (vehicle.exhaust?.tips ? LEGER_MAX.reserve : 0)).toBeLessThanOrEqual(LEGER_MAX.triangles);
    expect(meshes.length).toBeLessThanOrEqual(LEGER_MAX.drawCalls);
    expect(readFileSync(fichier(id, 'leger.glb')).length).toBeLessThanOrEqual(LEGER_MAX.bytes);

    // Une primitive par roue, et les noms que lit l'app.
    const roues = meshes.filter((m) => m.name.startsWith('roue_'));
    expect(roues.length).toBeGreaterThanOrEqual(vehicle.kind === 'bike' ? 2 : 4);
    for (const nom of ['vitrage', 'phares', 'feux_arriere']) expect(meshes.filter((m) => m.name === nom), nom).toHaveLength(1);

    const manifeste = manifesteLeger(vehicle);
    const leger = prepareForDrive(source, manifeste);
    const complet = prepareForDrive(await lire(id, 'body.glb'), vehicle);
    expect(leger.tails.length).toBeGreaterThan(0);
    // Les cotes du complet, ses pneus d'origine montés par l'app compris (ceux d'une moto dépassent sa boîte).
    const { fit } = vehicle.wheels!;
    const attendues = { halfWidth: complet.prepared.halfWidth, height: complet.prepared.height, halfLength: complet.prepared.halfLength };
    let [arriere, avant] = [-attendues.halfLength, attendues.halfLength];
    complet.prepared.root.updateMatrixWorld(true);
    if (fit && !fit.own) complet.prepared.root.traverse((o) => {
      if (!o.name.startsWith('roue_')) return;
      const { x } = o.getWorldPosition(new Vector3());
      const cote = x > 0 ? fit.front : (fit.rear ?? fit.front);
      const rayon = cote.diameter * 0.0127 + (cote.width * cote.aspect) / 1e5;
      [arriere, avant] = [Math.min(arriere, x - rayon), Math.max(avant, x + rayon)];
    });
    attendues.halfLength = (avant - arriere) / 2;
    for (const cote of ['halfLength', 'halfWidth', 'height'] as const) expect(Math.abs(leger.prepared[cote] - attendues[cote]), cote).toBeLessThan(0.03);

    // Le pilote s'assoit au même endroit du véhicule (une moto se recentre de quelques centimètres avec ses pneus).
    const xEssieu = (racine: Object3D) => {
      let x = -Infinity;
      racine.traverse((o) => {
        if (/^(roue|wheel)/i.test(o.name)) x = Math.max(x, o.getWorldPosition(new Vector3()).x);
      });
      return x;
    };
    leger.prepared.root.updateMatrixWorld(true);
    const recul = xEssieu(leger.prepared.root) - xEssieu(complet.prepared.root);
    expect(Math.abs(recul)).toBeLessThan(0.05);
    const [a, b] = [measureSeating(leger.prepared.root, leger.prepared.root, manifeste, true), measureSeating(complet.prepared.root, complet.prepared.root, vehicle, true)];
    expect(a.pending).toBe(false);
    expect(a.seating?.kind).toBe(b.seating?.kind);
    a.seating?.seat.forEach((v, i) => expect(Math.abs(v - (b.seating?.seat[i] ?? NaN) - (i === 0 ? recul : 0)), 'assise').toBeLessThan(0.03));

    // Aucune face retournée : chacune regarde du côté de ses normales.
    const [p, q, r, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    let retournees = 0;
    for (const { geometry: g } of meshes) {
      const index = g.index!;
      for (let t = 0; t < index.count; t += 3) {
        const [i, j, k] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
        p.fromBufferAttribute(g.attributes.position!, i);
        const face = q.fromBufferAttribute(g.attributes.position!, j).sub(p).cross(r.fromBufferAttribute(g.attributes.position!, k).sub(p));
        if (face.length() < 1e-6) continue;
        if ([i, j, k].every((s) => n.fromBufferAttribute(g.attributes.normal!, s).dot(face) < 0)) retournees += 1;
      }
    }
    expect(retournees).toBe(0);

    // Ni trou : vu de tout autour, l'allégé arrête le regard là où le complet l'arrête. Les roues du complet sont posées par
    // l'app et l'allégé a ses sièges : plus près compte bien, plus loin de 6 cm est un trou. Quelques rayons rasent une silhouette.
    const pleins = (racine: Object3D) => maillages(racine).filter((m) => {
      for (let o: Object3D | null = m; o; o = o.parent) if (!o.visible) return false;
      return true;
    });
    const [vusLeger, vusComplet] = [pleins(leger.prepared.root), pleins(complet.prepared.root)];
    for (const m of vusComplet) for (const matiere of [m.material].flat()) matiere.side = DoubleSide;
    const { halfLength: L, halfWidth: W, height: H } = complet.prepared;
    const rayon = new Raycaster();
    let trous = 0;
    const RAYONS = 160;
    for (let d = 0; d < RAYONS; d += 1) {
      const angle = d * 2.399963;
      const cible = new Vector3(L * 0.85 * (((d * 0.618) % 1) * 2 - 1), H * (0.25 + 0.65 * ((d * 0.755) % 1)), W * 0.7 * (((d * 0.57) % 1) * 2 - 1));
      const oeil = new Vector3(Math.cos(angle) * 6, 1.6, Math.sin(angle) * 6);
      rayon.set(oeil, cible.sub(oeil).normalize());
      const attendu = rayon.intersectObjects(vusComplet, false)[0]?.distance ?? Infinity;
      rayon.ray.origin.x += recul;
      const loin = rayon.intersectObjects(vusLeger, false)[0]?.distance ?? Infinity;
      if (loin > attendu + 0.06) trous += 1;
    }
    expect(trous / RAYONS).toBeLessThan(0.05);
  }, 60_000);
});
