// Habitacle du véhicule à l'écran (§ 5.4) : le volant, le pommeau et les sièges avant choisis
// (catalogue partagé, src/data/habitacle.ts), posés sur les ancres du modèle (`volant`, `pommeau`,
// `siege_avant_*`), qui suivent la caisse (assiette). La jante du volant et le pommeau prennent leur
// couleur libre ; le pommeau et la sellerie prennent la peinture de leur zone quand le véhicule en
// déclare une. Partagé par le garage (VehicleModel.tsx) et la sortie de nuit.
//
// Les fichiers se chargent hors de Suspense (cache de promesses) : au changement de pièce,
// l'ancienne reste posée jusqu'à l'arrivée de la nouvelle.

import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, type BufferGeometry, type Material, type Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MATERIAL_ROLES } from '../../data/materialRoles.ts';
import {
  INTERIOR_CATALOGUE,
  INTERIOR_DIR,
  INTERIOR_SLOTS,
  interiorFiles,
  knobFile,
  resolveInterior,
  seatFile,
  steeringFile,
} from '../../data/habitacle.ts';
import type { Build, VehicleManifest } from '../../data/vehicleTypes.ts';
import { ORIGINE } from '../../data/wheels.ts';
import { useBuilds } from '../../state/builds.ts';
import type { Prepared } from './VehicleModel.tsx';

const BASE = import.meta.env.BASE_URL;
const loader = new GLTFLoader();
const sources = new Map<string, Promise<GLTF>>();

/** Rang de dessin des pièces opaques du véhicule (comme VehicleModel.tsx). */
const VEHICLE_RENDER_ORDER = -2;

/** Charge (une fois par séance) une pièce d'habitacle. Un échec s'oublie : le prochain appel réessaie. */
export function loadInteriorSource(file: string): Promise<GLTF> {
  const url = `${BASE}${INTERIOR_DIR}${file}`;
  let promise = sources.get(url);
  if (!promise) {
    promise = loader.loadAsync(url);
    promise.catch(() => sources.delete(url));
    sources.set(url, promise);
  }
  return promise;
}

/** Toutes les pièces du catalogue, chargées en tâche de fond à l'ouverture d'Intérieur : changer de volant ne fait plus attendre. */
export function preloadInterior(): void {
  const files = [
    ...INTERIOR_CATALOGUE.steering.map((item) => steeringFile(item.id)),
    ...INTERIOR_CATALOGUE.knobs.map((item) => knobFile(item.id)),
    ...INTERIOR_CATALOGUE.seats.map((item) => seatFile(item.id)),
  ];
  for (const file of files) void loadInteriorSource(file).catch(() => undefined);
}

/** Matériaux des rôles (chrome, alu, noir, cuir…), un par rôle pour toutes les pièces d'habitacle. */
const roleMaterials = new Map<string, MeshStandardMaterial>();
function roleMaterial(name: string): MeshStandardMaterial {
  const id = MATERIAL_ROLES.some((role) => role.id === name) ? name : 'black';
  let material = roleMaterials.get(id);
  if (!material) {
    const role = MATERIAL_ROLES.find((item) => item.id === id);
    material = new MeshStandardMaterial({ color: role?.color ?? '#121214', metalness: role?.metalness ?? 0, roughness: role?.roughness ?? 0.6 });
    // Dans l'habitacle, à l'abri du toit, les métaux renvoient moins les néons du garage qu'au dehors.
    material.envMapIntensity = (role?.envMapIntensity ?? 1) * (role && role.metalness > 0.5 ? 0.45 : 1);
    if (role?.emissive) {
      material.emissive.set(role.emissive.color);
      material.emissiveIntensity = role.emissive.intensity;
    }
    material.name = id;
    roleMaterials.set(id, material);
  }
  return material;
}

type Slot = 'steering' | 'knob' | 'seat';

type Loaded = Partial<Record<Slot, GLTF>>;

/** Pièces chargées, hors de Suspense : pendant le chargement d'un nouveau choix, le précédent reste. */
function useInteriorSources(files: Partial<Record<Slot, string | null>> | null): Loaded {
  const [loaded, setLoaded] = useState<Loaded>({});
  const steering = files?.steering ?? null;
  const knob = files?.knob ?? null;
  const seat = files?.seat ?? null;
  useEffect(() => {
    let live = true;
    const wanted: Array<[Slot, string]> = [];
    if (steering) wanted.push(['steering', steering]);
    if (knob) wanted.push(['knob', knob]);
    if (seat) wanted.push(['seat', seat]);
    for (const [slot, file] of wanted) {
      loadInteriorSource(file).then(
        (gltf) => {
          if (live) setLoaded((old) => (old[slot] === gltf ? old : { ...old, [slot]: gltf }));
        },
        () => undefined,
      );
    }
    return () => {
      live = false;
    };
  }, [steering, knob, seat]);
  return loaded;
}

function meshesOf(gltf: GLTF): Mesh[] {
  const found: Mesh[] = [];
  gltf.scene.traverse((object) => {
    if (object instanceof Mesh) found.push(object);
  });
  return found;
}

/** Ce qui, dans un build, choisit les pièces posées (les couleurs à part) : une clé stable. */
function pieceSignature(build: Build | undefined): string {
  const { steering, knob, seats } = INTERIOR_SLOTS;
  return JSON.stringify({ parts: { [steering]: build?.parts?.[steering], [knob]: build?.parts?.[knob], [seats]: build?.parts?.[seats] } });
}

/** Levier posé sous le pommeau d'un modèle qui n'en a pas (`interior.anchors.pommeau.stem`) : tige et soufflet, hauts de 1. */
const STEM = new CylinderGeometry(0.0065, 0.0085, 1, 12).translate(0, -0.5, 0);
const BOOT = new CylinderGeometry(0.014, 0.05, 0.3, 24).translate(0, -0.85, 0);

/** Siège encastré : ce qui passerait sous le plancher est aplati à sa hauteur `y` (repère du siège). */
function cutBelow(source: BufferGeometry, y: number): BufferGeometry {
  const geometry = source.clone();
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i += 1) if (position.getY(i) < y) position.setY(i, y);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Ancre d'habitacle du modèle préparé (nœud nommé, sous la caisse). */
function anchorOf(prepared: Prepared, name: string): Object3D | undefined {
  return prepared.root.getObjectByName(name);
}

/**
 * Pose dans l'habitacle du véhicule préparé le volant, le pommeau et les sièges du build, et tient
 * leurs couleurs à jour.
 */
export function useHabitacle(prepared: Prepared, vehicle: VehicleManifest, invalidate: () => void): void {
  const signature = useBuilds((state) => pieceSignature(state.builds[vehicle.id]));
  const steeringColor = useBuilds((state) => state.builds[vehicle.id]?.partPaints?.[INTERIOR_SLOTS.steering]?.color);
  const knobColor = useBuilds((state) => state.builds[vehicle.id]?.partPaints?.[INTERIOR_SLOTS.knob]?.color);
  const resolved = useMemo(() => {
    const build = JSON.parse(signature) as Build;
    return resolveInterior(vehicle, { ...build, paints: {}, partPaints: { ...(steeringColor ? { [INTERIOR_SLOTS.steering]: { color: steeringColor } } : {}), ...(knobColor ? { [INTERIOR_SLOTS.knob]: { color: knobColor } } : {}) } });
  }, [vehicle, signature, steeringColor, knobColor]);
  const files = interiorFiles(resolved);
  const loaded = useInteriorSources(files);

  // Matériaux propres : la jante du volant et le pommeau sans zone de peinture.
  const own = useMemo(() => {
    const rim = new MeshStandardMaterial({ color: '#141416', roughness: 0.55, metalness: 0 });
    rim.name = 'paint_volant';
    rim.envMapIntensity = 0.4;
    const knob = new MeshStandardMaterial({ color: '#141416', roughness: 0.35, metalness: 0 });
    knob.name = 'paint_pommeau';
    knob.envMapIntensity = 0.8;
    return { rim, knob };
  }, []);
  useEffect(
    () => () => {
      own.rim.dispose();
      own.knob.dispose();
    },
    [own],
  );

  const steeringId = resolved?.steering?.id;
  const knobId = resolved?.knob?.id;
  const seatId = resolved?.seats?.id;
  const knobZone = resolved?.knobZone ?? null;
  const seatZone = resolved?.seatZone ?? null;
  const seatScale = resolved?.seatScale ?? 1;
  useLayoutEffect(() => {
    const added: Object3D[] = [];
    const cut: BufferGeometry[] = [];
    const hidden: Object3D[] = [];
    const material = (name: string): Material => {
      const base = name.split('.')[0] ?? name;
      if (base === 'paint_volant') return own.rim;
      if (base === 'paint_pommeau') return (knobZone ? prepared.zones.get(knobZone) : undefined) ?? own.knob;
      if (base === 'paint_sellerie') return (seatZone ? prepared.zones.get(seatZone) : undefined) ?? roleMaterial('leather');
      return roleMaterial(base);
    };
    // Pendant le chargement d'un nouveau choix, la pièce précédente reste posée.
    const pose = (gltf: GLTF | undefined, id: string | undefined, anchors: readonly string[], scale = 1) => {
      if (!gltf || !id || id === ORIGINE) return;
      for (const name of anchors) {
        const anchor = anchorOf(prepared, name);
        if (!anchor) continue;
        const spec = vehicle.interior?.anchors?.[name];
        const under = spec?.floor === undefined ? 0 : (spec.floor - spec.position[1]) / scale;
        const group = new Group();
        group.name = 'habitacle_pose';
        group.scale.setScalar(scale);
        for (const mesh of meshesOf(gltf)) {
          const geometry = under > 0 ? cutBelow(mesh.geometry as BufferGeometry, under) : (mesh.geometry as BufferGeometry);
          if (geometry !== mesh.geometry) cut.push(geometry);
          const copy = new Mesh(geometry, material((mesh.material as Material).name));
          copy.renderOrder = VEHICLE_RENDER_ORDER;
          copy.position.copy(mesh.position);
          copy.quaternion.copy(mesh.quaternion);
          group.add(copy);
        }
        if (spec?.stem) {
          for (const [geometry, role] of [[STEM, 'chrome'], [BOOT, 'black']] as const) {
            const part = new Mesh(geometry, roleMaterial(role));
            part.scale.y = spec.stem;
            part.renderOrder = VEHICLE_RENDER_ORDER;
            group.add(part);
          }
        }
        anchor.add(group);
        added.push(group);
      }
    };
    const { anchors } = INTERIOR_CATALOGUE;
    const declared = Object.keys(vehicle.interior?.anchors ?? {}).filter((name) => name.startsWith('siege_'));
    const seatAnchors = declared.length > 0 ? declared : anchors.seats;
    pose(loaded.steering, steeringId, [anchors.steering]);
    pose(loaded.knob, knobId, [anchors.knob]);
    const first = added.length;
    pose(loaded.seat, seatId, seatAnchors, seatScale);
    if (declared.length > 0) {
      // Places déclarées par le manifeste (fixes sur la caisse) : fusionnées, quatre sièges ne coûtent pas plus d'appels de dessin qu'un.
      const { body } = prepared.wheels;
      body.updateWorldMatrix(true, true);
      const toBody = body.matrixWorld.clone().invert();
      const byMaterial = new Map<Material, BufferGeometry[]>();
      for (const seat of added.splice(first)) {
        for (const child of seat.children) {
          const { geometry, material: mat, matrixWorld } = child as Mesh<BufferGeometry, Material>;
          byMaterial.set(mat, [...(byMaterial.get(mat) ?? []), geometry.clone().applyMatrix4(matrixWorld).applyMatrix4(toBody)]);
        }
        seat.removeFromParent();
      }
      const group = new Group();
      group.name = 'habitacle_pose';
      for (const [mat, list] of byMaterial) {
        const merged = mergeGeometries(list, false);
        for (const geometry of merged ? [merged] : list) {
          const mesh = new Mesh(geometry, mat);
          mesh.renderOrder = VEHICLE_RENDER_ORDER;
          group.add(mesh);
          cut.push(geometry);
        }
        if (merged) for (const geometry of list) geometry.dispose();
      }
      body.add(group);
      added.push(group);
    }
    // Le volant et les sièges du modèle s'effacent dès que les pièces choisies sont là.
    if (loaded.steering && steeringId !== ORIGINE) hidden.push(...(prepared.interiorOwn?.steering ?? []));
    if (loaded.seat && seatId !== ORIGINE) hidden.push(...(prepared.interiorOwn?.seat ?? []));
    for (const object of hidden) object.visible = false;
    prepared.root.updateMatrixWorld(true);
    invalidate();
    return () => {
      for (const object of added) object.removeFromParent();
      for (const geometry of cut) geometry.dispose();
      for (const object of hidden) object.visible = true;
    };
  }, [prepared, vehicle, loaded, steeringId, knobId, seatId, knobZone, seatZone, seatScale, own, invalidate]);

  // Couleurs libres : repeintes sans reposer les pièces.
  const rimColor = resolved?.steeringColor;
  const rimRoughness = resolved?.steering?.roughness ?? 0.55;
  const ownKnob = resolved?.knobColor;
  useLayoutEffect(() => {
    if (rimColor) own.rim.color.set(rimColor);
    own.rim.setValues({ roughness: rimRoughness });
    if (ownKnob) own.knob.color.set(ownKnob);
    invalidate();
  }, [own, rimColor, rimRoughness, ownKnob, invalidate]);
}
