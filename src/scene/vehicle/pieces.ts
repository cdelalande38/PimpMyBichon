// Pièces montées sur la caisse du véhicule à l'écran (aileron, kit carrosserie…, src/data/pieces.ts) :
// l'option du build, chargée du catalogue partagé (public/assets/shared/pieces/), posée sur la caisse
// (elle suit l'assiette) d'après la section `pieces` du manifeste : chaque sommet est mis à la largeur, à
// la pente et au bombé de la surface de pose, ou le long du rail (fitPositions) ; une paire (jupes) se
// pose à droite et reçoit son miroir à gauche. La pièce prend la peinture de la carrosserie, ou sa couleur
// propre (partPaints, mêmes finitions), dans un matériau à elle : la livrée (stickers) n'y glisse pas.
// Elle reçoit les reflets de l'environnement comme la caisse. Partagé par le garage (VehicleModel.tsx)
// et la sortie de nuit (src/drive/scene/vehicule.tsx). Aucun identifiant de véhicule ni d'option ici.
//
// Les fichiers se chargent hors de Suspense (cache de promesses) : au changement d'option, l'ancienne
// pièce reste posée jusqu'à l'arrivée de la nouvelle.

import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial, type Material, type MeshPhysicalMaterial, type Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { finish as findFinish } from '../../data/finishes.ts';
import { MATERIAL_ROLES } from '../../data/materialRoles.ts';
import { fitPositions, flipWinding, hasPieceFile, isNodesMount, mirrorZ, optionsFor, PIECE_NODES, PIECES_DIR, pieceFile, piecePaint, postesOf as tousLesPostes, resolvePiece, type PieceOption } from '../../data/pieces.ts';
import type { Build, Paint, VehicleManifest } from '../../data/vehicleTypes.ts';
import { softenMetal } from '../../render/metal.ts';
import { applyPaint, createPaintMaterial, setRoom, type Room } from '../../render/paint.ts';
import { masterZone, resolvePaint, useBuilds } from '../../state/builds.ts';
import type { Prepared } from './VehicleModel.tsx';

const BASE = import.meta.env.BASE_URL;
const loader = new GLTFLoader();
const sources = new Map<string, Promise<GLTF>>();

/** Rang de dessin des pièces opaques du véhicule (comme VehicleModel.tsx). */
const VEHICLE_RENDER_ORDER = -2;

/** Charge (une fois par séance) un fichier de pièce. Un échec s'oublie : le prochain appel réessaie. */
export function loadPieceSource(file: string): Promise<GLTF> {
  const url = `${BASE}${PIECES_DIR}${file}`;
  let promise = sources.get(url);
  if (!promise) {
    promise = loader.loadAsync(url);
    promise.catch(() => sources.delete(url));
    sources.set(url, promise);
  }
  return promise;
}

/** Postes posés par un fichier partagé : tous, sauf ceux faits de nœuds du modèle (le capot, ./capot.ts ; montrerNoeuds). */
function postesOf(vehicle: Pick<VehicleManifest, 'pieces'>) {
  return tousLesPostes(vehicle).filter((poste) => poste.options.some(hasPieceFile));
}

/** Les nœuds de chaque option des postes faits de nœuds, et s'ils se montrent pour ce build. */
function noeudsDe(vehicle: Pick<VehicleManifest, 'pieces'>, build: Build | undefined): Array<[node: string, visible: boolean]> {
  return tousLesPostes(vehicle).flatMap((poste) => {
    const mount = vehicle.pieces?.[poste.id];
    if (!mount || !isNodesMount(mount)) return [];
    const id = resolvePiece(vehicle, build, poste.id)?.option?.id;
    return Object.entries(mount.nodes).flatMap(([option, names]) => names.map((name): [string, boolean] => [name, option === id]));
  });
}

/** Montre les nœuds des options posées par ce build, cache les autres. */
export function montrerNoeuds(scene: Object3D, vehicle: Pick<VehicleManifest, 'pieces'>, build: Build | undefined): void {
  for (const [name, visible] of noeudsDe(vehicle, build)) {
    const node = scene.getObjectByName(name);
    if (node) node.visible = visible;
  }
}

export function meshesDesNoeuds(scene: Object3D, vehicle: Pick<VehicleManifest, 'pieces'>): Mesh[] {
  const out: Mesh[] = [];
  for (const [name] of noeudsDe(vehicle, undefined)) scene.getObjectByName(name)?.traverse((object) => void (object instanceof Mesh && out.push(object)));
  return out;
}

/** Les options qu'un véhicule accepte, chargées en tâche de fond : changer d'aileron ne fait plus attendre. */
export function preloadPieces(vehicle: Pick<VehicleManifest, 'pieces'>): void {
  for (const poste of postesOf(vehicle)) {
    for (const option of optionsFor(vehicle, poste.id)) void loadPieceSource(pieceFile(poste.id, option.id)).catch(() => undefined);
  }
}

/** Matériaux des rôles (chrome, alu, noir…), un par rôle pour toutes les pièces montées. */
const roleMaterials = new Map<string, MeshStandardMaterial>();
function roleMaterial(name: string): MeshStandardMaterial {
  const id = MATERIAL_ROLES.some((role) => role.id === name) ? name : 'black';
  let material = roleMaterials.get(id);
  if (!material) {
    const role = MATERIAL_ROLES.find((item) => item.id === id);
    material = new MeshStandardMaterial({ color: role?.color ?? '#121214', metalness: role?.metalness ?? 0, roughness: role?.roughness ?? 0.6 });
    material.envMapIntensity = role?.envMapIntensity ?? 1;
    material.name = id;
    if (role?.metalness === 1) softenMetal(material);
    roleMaterials.set(id, material);
  }
  return material;
}

/** Nœud de la pièce qui porte ce maillage : « surface » ou « niveau » (noms de tools/vehicles/pieces.mjs) ; une pièce sur rail se pose d'après son manifeste. */
function nodeOf(mesh: Object3D): string {
  for (let node: Object3D | null = mesh; node; node = node.parent) {
    if (node.name.startsWith(PIECE_NODES.level)) return PIECE_NODES.level;
    if (node.name.startsWith(PIECE_NODES.surface)) return PIECE_NODES.surface;
  }
  return PIECE_NODES.surface;
}

/** Géométrie d'une paire : les sommets posés à droite, puis leur miroir à gauche (triangles retournés). */
function withMirror(source: BufferGeometry, fitted: Float32Array): BufferGeometry {
  const count = fitted.length / 3;
  const index = source.index ? Array.from(source.index.array) : Array.from({ length: count }, (_, i) => i);
  const positions = new Float32Array(fitted.length * 2);
  positions.set(fitted);
  positions.set(mirrorZ(fitted), fitted.length);
  const left = flipWinding(index.map((i) => i + count));
  const pair = new BufferGeometry();
  pair.setAttribute('position', new BufferAttribute(positions, 3));
  pair.setIndex([...index, ...left]);
  return pair;
}

/** Pour chaque poste : l'option choisie (`null` : aucune pièce). Une clé stable, sans les couleurs. */
function choiceSignature(vehicle: VehicleManifest, build: Build | undefined): string {
  return JSON.stringify(postesOf(vehicle).map((poste) => [poste.id, resolvePiece(vehicle, build, poste.id)?.option?.id ?? null]));
}

/** Peinture effective de chaque poste : celle de la carrosserie, ou la couleur propre. Une clé stable. */
function paintSignature(vehicle: VehicleManifest, build: Build | undefined): string {
  const master = masterZone(vehicle);
  const body = master ? resolvePaint(vehicle, build, master.id) : undefined;
  return JSON.stringify(postesOf(vehicle).map((poste) => (body ? piecePaint(body, resolvePiece(vehicle, build, poste.id)?.own) : null)));
}

type Loaded = Readonly<Record<string /* poste */, { option: PieceOption; gltf: GLTF }>>;

/** Fichiers chargés, hors de Suspense : pendant le chargement d'une nouvelle option, la précédente reste. */
function usePieceSources(vehicle: VehicleManifest, choice: string): Loaded {
  const [loaded, setLoaded] = useState<Loaded>({});
  useEffect(() => {
    let live = true;
    for (const [poste, id] of JSON.parse(choice) as Array<[string, string | null]>) {
      const option = optionsFor(vehicle, poste).find((item) => item.id === id);
      if (!option) continue;
      loadPieceSource(pieceFile(poste, option.id)).then(
        (gltf) => {
          if (live) setLoaded((old) => (old[poste]?.gltf === gltf ? old : { ...old, [poste]: { option, gltf } }));
        },
        () => undefined,
      );
    }
    return () => {
      live = false;
    };
  }, [vehicle, choice]);
  return loaded;
}

/**
 * Pose sur la caisse du véhicule préparé les pièces montées du build (aileron…) et tient leur peinture
 * à jour (couleur de la caisse ou couleur propre, part du reflet selon l'ambiance).
 *
 * Rend la signature de ce qui est posé (« aileron:haut ») : elle change quand une pièce arrive ou part.
 * Qui dépend de la silhouette du véhicule (l'ombre portée de la sortie) s'y abonne pour se refaire.
 */
export function usePieces(prepared: Prepared, vehicle: VehicleManifest, invalidate: () => void, bodyEnv: number, options: { preload?: boolean; room?: Room } = {}): string {
  const choice = useBuilds((state) => choiceSignature(vehicle, state.builds[vehicle.id]));
  // Ce que montrent les postes faits de nœuds du modèle : une clé stable, vide quand le véhicule n'en a pas.
  const noeuds = useBuilds((state) => noeudsDe(vehicle, state.builds[vehicle.id]).filter(([, visible]) => visible).map(([name]) => name).join('|'));
  useLayoutEffect(() => {
    montrerNoeuds(prepared.root, vehicle, useBuilds.getState().builds[vehicle.id]);
    invalidate();
  }, [prepared, vehicle, noeuds, invalidate]);
  const painted = useBuilds((state) => paintSignature(vehicle, state.builds[vehicle.id]));
  const loaded = usePieceSources(vehicle, choice);
  const postes = useMemo(() => postesOf(vehicle), [vehicle]);
  // Un matériau de peinture par poste, à la pièce seule.
  const paints = useMemo(() => {
    const made = new Map<string, MeshPhysicalMaterial>(postes.map((poste) => [poste.id, createPaintMaterial()]));
    if (options.room) for (const material of made.values()) setRoom(material, options.room, prepared.height);
    return made;
  }, [postes, options.room, prepared.height]);
  useEffect(
    () => () => {
      for (const material of paints.values()) material.dispose();
    },
    [paints],
  );
  useEffect(() => {
    if (options.preload && postes.length > 0) preloadPieces(vehicle);
  }, [options.preload, postes, vehicle]);

  useLayoutEffect(() => {
    const wanted = new Map(JSON.parse(choice) as Array<[string, string | null]>);
    const added: Group[] = [];
    const geometries: BufferGeometry[] = [];
    for (const poste of postes) {
      // Aucune pièce : retirée tout de suite ; une autre option : la précédente reste jusqu'à l'arrivée de la nouvelle.
      if (!wanted.get(poste.id)) continue;
      const source = loaded[poste.id];
      const mount = vehicle.pieces?.[poste.id];
      if (!source || !mount) continue;
      const group = new Group();
      group.name = `piece_${poste.id}`;
      source.gltf.scene.updateMatrixWorld(true);
      const floor = vehicle.wheels?.floor;
      source.gltf.scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        const geometry = (object.geometry as BufferGeometry).clone().applyMatrix4(object.matrixWorld);
        const fitted = fitPositions(geometry.getAttribute('position').array, nodeOf(object), mount, poste, source.option, floor);
        const name = (object.material as Material).name;
        const material: Material = name.startsWith('paint_') ? (paints.get(poste.id) ?? roleMaterial('black')) : roleMaterial(name);
        // Une paire (jupes) : la pièce de droite et son miroir à gauche, dans le même maillage (un seul
        // appel de dessin), triangles du miroir remis à l'endroit.
        const posed = poste.mirror ? withMirror(geometry, fitted) : geometry;
        if (!poste.mirror) geometry.setAttribute('position', new BufferAttribute(fitted, 3));
        posed.computeVertexNormals();
        posed.computeBoundingBox();
        posed.computeBoundingSphere();
        geometries.push(posed);
        const mesh = new Mesh(posed, material);
        mesh.name = `${group.name}_${name}`;
        mesh.renderOrder = VEHICLE_RENDER_ORDER;
        group.add(mesh);
      });
      prepared.wheels.body.add(group);
      added.push(group);
    }
    prepared.root.updateMatrixWorld(true);
    invalidate();
    return () => {
      for (const group of added) group.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
    };
  }, [prepared, vehicle, postes, loaded, choice, paints, invalidate]);

  // Peinture : repeinte sans reposer les pièces.
  useLayoutEffect(() => {
    const list = JSON.parse(painted) as Array<Paint | null>;
    postes.forEach((poste, rank) => {
      const paint = list[rank];
      const material = paints.get(poste.id);
      if (!paint || !material) return;
      const finish = findFinish(paint.finish);
      applyPaint(material, paint.color, finish, { flake: paint.flake, color2: paint.color2 });
      material.envMapIntensity = finish.envMapIntensity * bodyEnv;
    });
    invalidate();
  }, [painted, postes, paints, bodyEnv, invalidate]);

  return useMemo(() => {
    const wanted = new Map(JSON.parse(choice) as Array<[string, string | null]>);
    const posees = postes
      .map((poste) => {
        const source = loaded[poste.id];
        return wanted.get(poste.id) && source && vehicle.pieces?.[poste.id] ? `${poste.id}:${source.option.id}` : '';
      })
      .join('|');
    return noeuds ? `${posees}|${noeuds}` : posees;
  }, [choice, loaded, postes, vehicle, noeuds]);
}
