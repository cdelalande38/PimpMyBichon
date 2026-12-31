// L'adversaire du duel dans la scène de la sortie (§ 5.5, jeu) : son véhicule, allégé, posé sur la route à
// chaque image par le moteur de la scène (moteur.ts, `poserAdversaire`). Chargé pour un duel seulement :
// une sortie sans adversaire ne charge, ne dessine et ne calcule rien de plus.
//
// Allègement (budget du § 8 : un second véhicule ne double pas la scène) : le modèle du catalogue préparé
// comme celui du joueur (roues à part pour tourner, feux arrière à lui), peint de sa couleur, sans
// habitacle posé, sans pièces montées, sans néons, sans flammes, sans capot ouvert (un moteur à l'air libre,
// lui, est posé, de série : engine.pose.apparent, un appel de dessin) ; une
// ombre de contact rendue une fois (pas d'ombre portée par le soleil) ; caché de la sonde de reflets. De
// nuit, ses feux arrière luisent (plus fort au freinage) et ses phares éblouissent de face (lueurs sans
// lumière réelle : aucune lumière de plus dans la scène, aucune matière recompilée). Son moteur : src/drive/adversaire/son.ts.
//
// Son pilote (vague W, 20 novembre 2026 : « il manque un personnage sur les véhicules de duel ») : le conducteur du
// joueur (src/scene/vehicle/conducteur.ts, même tenue, même pose au repos, moto comprise), assis sur les ancres de
// son véhicule sans habitacle (siège et jante par défaut), une passe de sa tenue teintée de sa couleur
// (`PILOTE_ADVERSAIRE.passe`). Figé : seule la caisse le penche et le roule. Deux à quatre appels de dessin (une
// passe de matières chacun), rien par image une fois assis.
//
// NOS : quand il pousse (src/drive/adversaire/pilotage.ts), ses flammes bleues sortent de ses échappements et une
// lueur bleue passe sur la chaussée derrière lui, par le rendu du NOS du joueur (src/drive/scene/nos.ts,
// `creerFlammesNos`, `creerLueur`) : deux maillages de plus, cachés hors poussée (aucun appel de dessin), compilés à la pose.

import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BufferAttribute, Group, Vector3, type MeshStandardMaterial, type Scene, type WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { BASIS_TRANSCODER_DIR } from '../../data/bench.ts';
import { manifesteLeger, modelUrl } from '../../data/vehicles.ts';
import type { Paint, VehicleManifest } from '../../data/vehicleTypes.ts';
import { effetNosRepos, NOS_RENDU, NOS_SEUIL, suivreNos } from '../../data/nos.ts';
import { ATMOSPHERE_LAYER } from '../../render/layers.ts';
import { shadowSize, VehicleShadowRig } from '../../render/vehicleShadow.ts';
import { PILOTE_ADVERSAIRE } from '../../data/adversaires.ts';
import { measureSeating, mountDriver, seatDriver, unmountDriver, useDriverRig, type DriverRig } from '../../scene/vehicle/conducteur.ts';
import { compileHidden } from '../../scene/vehicle/flammes.ts';
import { useMoteurPose } from '../../scene/vehicle/moteur.ts';
import { disposePrepared, paintZones, useVehicleWheels, type Prepared } from '../../scene/vehicle/VehicleModel.tsx';
import type { DuelEnCourse } from '../adversaire/course.ts';
import type { RailPose } from '../contrat.ts';
import { createGlare } from './ciel.ts';
import { AU_DESSUS_DU_RAIL, creerFlammesNos, creerLueur, poserLueur, VENT } from './nos.ts';
import { creerRefletVoiture } from './refletVoiture.ts';
import { asseoir, rollingWheels, wheelSteer, type Wheel } from './roues.ts';
import { montrerNoeuds } from '../../scene/vehicle/pieces.ts';
import { prepareForDrive, rollWheels, useLiberationModele, type DriveRig } from './vehicule.tsx';

/** Chargeur propre à l'adversaire : son cache est distinct de celui du joueur (même véhicule : deux copies). */
class AdversaireGLTFLoader extends GLTFLoader {}

let ktx2: KTX2Loader | null = null;
function ktx2Loader(gl: WebGLRenderer): KTX2Loader {
  ktx2 ??= new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}${BASIS_TRANSCODER_DIR}`).detectSupport(gl);
  return ktx2;
}

/** Peinture de l'adversaire : sa couleur sur la carrosserie (zones du groupe « carrosserie »), le reste d'origine. */
export function peinturesAdversaire(vehicle: Pick<VehicleManifest, 'zones'>, couleur: string): Record<string, Paint> {
  const out: Record<string, Paint> = {};
  for (const zone of vehicle.zones) out[zone.id] = zone.group === 'carrosserie' && zone.linked !== false ? { ...zone.paint, color: couleur as Paint['color'] } : { ...zone.paint };
  return out;
}

/** Nœuds de l'habitacle d'un modèle (conventions des modèles, src/data/vehicleTypes.ts), cachés chez l'adversaire. */
const HABITACLE = /^(habitacle|volant|siege_|interieur|interior)/i;

/** Feux de l'adversaire : intensité des feux arrière au freinage (fois le repos). */
const FREINAGE = 3.2;

/**
 * Pose l'adversaire sur le rail (aucune allocation) : la pose de la route à son abscisse, son écart (pilote
 * et évitement), son cap, son roulis, ses roues ; feux arrière et lueur des phares selon la nuit (`phares`,
 * de 0 le jour à 1 la nuit). Caché hors de la course ou tant que son modèle n'est pas posé.
 */
export function poserAdversaire(rig: DriveRig, duel: DuelEnCourse, pose: RailPose, dt: number, phares: number): void {
  const visible = duel.enPiste && duel.modele === 'pret';
  if (rig.group.visible !== visible) rig.group.visible = visible;
  if (!visible) return;
  const motion = duel.pilote.pilot.motion;
  duel.pilote.pilot.rail.poseAt(motion.s, pose);
  const tx = pose.tangent[0];
  const tz = pose.tangent[2];
  const hl = Math.hypot(tx, tz) || 1;
  const assise = asseoir(rig.assise, rig.wheels, pose, duel.offset, (motion.yaw ?? 0) + duel.cap, motion.roll, motion.dive, dt);
  rig.group.position.set(pose.position[0] + (tz / hl) * duel.offset, pose.position[1] + assise.y, pose.position[2] - (tx / hl) * duel.offset);
  rig.group.rotation.set(assise.roulis, pose.heading + (motion.yaw ?? 0) + duel.cap, assise.tangage);
  rig.body.rotation.set(motion.roll, 0, motion.dive);
  const vitesse = duel.pilote.vitesse;
  rollWheels(rig, vitesse * dt, wheelSteer(motion.steer ?? 0, vitesse, duel.vehicule.kind));
  const k = motion.braking ? FREINAGE : 1;
  for (let i = 0; i < rig.tails.length; i += 1) (rig.tails[i] as { emissiveIntensity: number }).emissiveIntensity = rig.tailBase * k;
  rig.glareGain.value = phares;
  rig.group.updateMatrixWorld();
}

/** Part des triangles du pilote gardée chez un rival de la course à plusieurs : ils sont cinq. */
const PILOTE_LEGER = 0.28;

/** Simplifie sur place le pilote d'un rival (meshoptimizer, livré avec three) ; en échec, il garde ses triangles. */
async function allegerPilote(rig: DriverRig): Promise<void> {
  // @ts-expect-error -- module livré avec three, sans types
  const { MeshoptSimplifier } = (await import('three/examples/jsm/libs/meshopt_simplifier.module.js')) as { MeshoptSimplifier: Simplificateur };
  await MeshoptSimplifier.ready;
  for (const mesh of rig.meshes) {
    const { geometry } = mesh;
    // Boucles et rivets : un appel de dessin pour rien, de dos et à cette distance.
    if (mesh.name === 'conducteur_metal') mesh.visible = false;
    const index = geometry.getIndex();
    if (!index || geometry.userData.allege) continue;
    geometry.userData.allege = true;
    const [allege] = MeshoptSimplifier.simplify(Uint32Array.from(index.array), geometry.getAttribute('position').array as Float32Array, 3, 3 * Math.round((index.count * PILOTE_LEGER) / 3), 0.05, ['Prune']);
    geometry.setIndex(new BufferAttribute(Uint16Array.from(allege), 1));
  }
}
interface Simplificateur {
  ready: Promise<void>;
  simplify(index: Uint32Array, positions: Float32Array, pas: number, cible: number, erreur: number, options: string[]): [Uint32Array, number];
}

/** Le pilote de l'adversaire (voir l'en-tête), assis dès que son véhicule est mesuré ; `tenue` : sa couleur. */
function usePiloteAdversaire(prepared: Prepared, vehicle: VehicleManifest, tenue: string, leger: boolean): void {
  const rig = useDriverRig(vehicle, true);
  const essais = useRef(0);
  useLayoutEffect(() => {
    if (!rig) return undefined;
    essais.current = 0;
    const passe = rig.meshes.find((m) => m.name === `conducteur_${PILOTE_ADVERSAIRE.passe}`);
    if (passe) (passe.material as MeshStandardMaterial).color.set(tenue);
    if (leger) allegerPilote(rig).catch(() => undefined);
    return () => unmountDriver(rig);
  }, [rig, prepared, tenue, leger]);
  useFrame(() => {
    // Assis (ou renoncé après six essais espacés) : plus rien à faire.
    if (!rig || rig.root.parent || essais.current > 60) return;
    essais.current += 1;
    if (essais.current % 10 !== 1) return;
    const caisse = prepared.root.getObjectByName('caisse');
    if (!caisse) return;
    const started = performance.now();
    const { seating } = measureSeating(prepared.root, caisse, vehicle, true);
    if (!seating) return;
    seatDriver(rig, seating);
    mountDriver(rig, caisse, Math.round(performance.now() - started));
  });
}

/** Ce que le modèle posé donne au moteur de la scène (moteur.ts, `setAdversaire`). */
export interface ModeleAdversaire {
  reflet: DriveRig['reflet'];
  wheels: Wheel[];
  tails: MeshStandardMaterial[];
  measure: { halfLength: number; halfWidth: number; height: number };
}

/** Le modèle de l'adversaire posé (ou retiré, `null`) : roues, feux et mesures sur son rig, le duel prévenu. */
export function poserModeleAdversaire(rig: DriveRig, duel: DuelEnCourse, model: ModeleAdversaire | null): void {
  rig.reflet = model?.reflet ?? null;
  rig.wheels = model?.wheels ?? [];
  rig.distance = 0;
  rig.tails = model?.tails ?? [];
  rig.tailBase = model?.tails[0]?.emissiveIntensity ?? 10;
  rig.measure = model?.measure ?? null;
  if (model) duel.mesurer(model.measure.halfWidth, model.measure.halfLength);
  if (model) duel.modele = 'pret';
}

interface Props {
  duel: DuelEnCourse;
  rig: DriveRig;
  bodyEnv: number;
  onModel: (model: ModeleAdversaire | null) => void;
  /** Le modèle allégé (tools/vehicles/leger.mjs), pour une course à plusieurs ; sinon le complet. */
  leger?: boolean;
}

/** Le véhicule de l'adversaire, posé dans `rig.body`. À monter sous Suspense et un garde-fou (SceneBoundary). */
export function DriveAdversaire({ duel, rig, bodyEnv, onModel, leger = false }: Props) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene) as Scene;
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const vehicle = useMemo(() => (leger ? manifesteLeger(duel.vehicule) : duel.vehicule), [leger, duel.vehicule]);
  const gltf = useLoader(AdversaireGLTFLoader, modelUrl(vehicle), (loader) => {
    loader.setKTX2Loader(ktx2Loader(gl));
  });
  const drive = useMemo(() => {
    const prepared = prepareForDrive(gltf.scene, vehicle, rig.pluie, rig.eclairage);
    // Ses pièces d'origine, pas celles que le joueur a montées sur le sien.
    montrerNoeuds(prepared.prepared.root, vehicle, undefined);
    // Pas d'habitacle : sièges, volant et planche du modèle restent dans le garage.
    prepared.prepared.root.traverse((o) => {
      if (HABITACLE.test(o.name)) o.visible = false;
    });
    return prepared;
  }, [gltf, vehicle, rig.pluie, rig.eclairage]);
  useEffect(
    () => () => {
      disposePrepared(drive.prepared);
      for (const m of drive.owned.materials) m.dispose();
    },
    [drive],
  );
  useLiberationModele(gltf.scene, AdversaireGLTFLoader, modelUrl(vehicle));
  const peintures = useMemo(() => peinturesAdversaire(vehicle, duel.adversaire.couleur), [vehicle, duel.adversaire.couleur]);
  usePiloteAdversaire(drive.prepared, vehicle, duel.adversaire.couleur, leger);
  useLayoutEffect(() => paintZones(drive.prepared.zones, peintures, bodyEnv), [drive, peintures, bodyEnv]);
  const { stamp, spins } = useVehicleWheels(drive.prepared, vehicle, invalidate, { merge: false, origine: true });
  const moteur = useMoteurPose(drive.prepared.wheels.body, vehicle, vehicle.engine?.pose?.apparent === true, bodyEnv, invalidate, true);
  const wheels = useMemo(() => rollingWheels(drive.prepared.root, spins, vehicle.kind), [drive, spins, vehicle.kind]);
  const { halfLength, halfWidth, height } = drive.prepared;
  const isBike = vehicle.kind === 'bike';

  // Phares : deux lueurs aux coins avant (une pour une moto), vues de face la nuit ; aucune lumière réelle.
  const glares = useMemo(() => {
    const g = new Group();
    g.name = 'adversaire_phares';
    const y = isBike ? Math.min(1.05, height * 0.72) : Math.min(0.75, height * 0.42);
    const spread = isBike ? 0 : Math.max(0.3, halfWidth - 0.28);
    const points = drive.phares.length ? drive.phares : (isBike ? [0] : [-spread, spread]).map((z) => new Vector3(halfLength + 0.04, y, z));
    const meshes = points.map((p) => {
      const glare = createGlare(rig.glareGain);
      glare.position.copy(p);
      glare.layers.set(ATMOSPHERE_LAYER);
      g.add(glare);
      return glare;
    });
    return { group: g, meshes };
  }, [halfLength, halfWidth, height, isBike, drive.phares, rig.glareGain]);
  useEffect(
    () => () => {
      for (const m of glares.meshes) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
    [glares],
  );

  // Ombre de contact, rendue une fois (à l'arrivée des roues), au sol sous la caisse.
  const shadow = useMemo(() => new VehicleShadowRig(shadowSize({ halfLength, halfWidth, height })), [halfLength, halfWidth, height]);
  useEffect(() => () => shadow.dispose(), [shadow]);
  const pending = useRef(true);
  useLayoutEffect(() => {
    pending.current = true;
    shadow.compile(gl);
  }, [gl, shadow, stamp, moteur.visible]);
  useFrame(() => {
    if (!pending.current) return;
    pending.current = false;
    shadow.render(gl, drive.prepared.root, scene);
  });

  // NOS : les flammes dans sa caisse, la lueur dans son groupe posé sur la route, derrière ses sorties.
  const outlets = vehicle.exhaust?.outlets;
  const nos = useMemo(() => (outlets && outlets.length > 0 ? { jets: creerFlammesNos(outlets), lueur: creerLueur(), effet: effetNosRepos() } : null), [outlets]);
  useEffect(
    () => () => {
      if (!nos) return;
      nos.jets.dispose();
      nos.lueur.mesh.geometry.dispose();
      nos.lueur.mesh.material.dispose();
    },
    [nos],
  );
  // Ce que l'image relit et réécrit (posé par l'effet : l'image ne touche pas au mémo).
  const nosVivant = useRef<typeof nos>(null);
  useLayoutEffect(() => {
    if (!nos || !outlets) return undefined;
    const caisse = drive.prepared.root.getObjectByName('caisse') ?? drive.prepared.root;
    caisse.add(nos.jets.mesh);
    rig.group.updateWorldMatrix(true, true);
    const p = new Vector3();
    const centre = new Vector3();
    for (const o of outlets) centre.add(rig.group.worldToLocal(caisse.localToWorld(p.set(o.position[0], o.position[1], o.position[2]))));
    centre.divideScalar(outlets.length);
    nos.lueur.mesh.position.set(centre.x - NOS_RENDU.lueur.recul, AU_DESSUS_DU_RAIL, centre.z);
    rig.group.add(nos.lueur.mesh);
    compileHidden(nos.jets.mesh, gl, camera, scene);
    compileHidden(nos.lueur.mesh, gl, camera, scene);
    nosVivant.current = nos;
    return () => {
      nosVivant.current = null;
      nos.jets.mesh.removeFromParent();
      nos.lueur.mesh.removeFromParent();
    };
  }, [nos, outlets, drive, rig, gl, camera, scene]);
  useFrame((state, delta) => {
    const nos = nosVivant.current;
    if (!nos) return;
    const { pilot } = duel.pilote;
    const effet = suivreNos(nos.effet, pilot.train.nos, pilot.motion.boost ?? 0, delta, true);
    const allume = rig.group.visible && effet.force > NOS_SEUIL;
    nos.jets.poser(allume ? effet.force : 0, state.clock.elapsedTime, effet.feu, effet.coup, VENT);
    nos.lueur.mesh.visible = allume;
    if (allume) poserLueur(nos.lueur, effet, state.clock.elapsedTime);
  }, 0.5);

  useLayoutEffect(() => {
    const reflet = rig.pluie ? creerRefletVoiture(drive.prepared, vehicle, wheels) : null;
    onModel({ reflet, wheels, tails: drive.tails, measure: { halfLength, halfWidth, height } });
    return () => {
      onModel(null);
      reflet?.dispose();
    };
  }, [rig.pluie, vehicle, wheels, drive, halfLength, halfWidth, height, onModel]);

  return (
    <primitive object={rig.group} dispose={null}>
      <primitive object={shadow.root} dispose={null} />
      <primitive object={rig.body} dispose={null}>
        <primitive object={drive.prepared.root} dispose={null} />
        <primitive object={glares.group} dispose={null} />
      </primitive>
    </primitive>
  );
}
