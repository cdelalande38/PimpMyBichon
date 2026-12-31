// NOS en sortie (src/data/nos.ts) : pendant la poussée, une flamme à chaque sortie d'échappement déclarée par le
// manifeste (`exhaust.outlets` ; un véhicule sans sortie déclarée n'en a pas), et sa lumière sur la chaussée. La
// flamme est celle du retour de flammes (src/scene/vehicle/flammes.ts : un volume, un quad par sortie, un seul
// maillage) réglée en gaz bleu : boule de feu orange à l'envoi, cœur blanc et anneaux de choc, langues qui
// tirent sur le violet, orange quand elle s'éteint. Deux
// maillages, cachés hors poussée (aucun appel de dessin), compilés à la pose (pas d'à-coup au premier
// envoi). La scène publie `data-nos-flamme` (« oui » tant qu'une flamme brûle) pour les parcours, pour l'effet
// du joueur seulement. Rien n'est alloué par image : des uniformes changent.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { AddEquation, CustomBlending, DstColorFactor, Mesh, OneFactor, PlaneGeometry, ShaderMaterial, Vector3, ZeroFactor, type Object3D, type Scene } from 'three';
import { liveNos, NOS_RENDU, NOS_SEUIL, type EffetNos } from '../../data/nos.ts';
import type { ExhaustOutlet, VehicleManifest } from '../../data/vehicleTypes.ts';
import { compileHidden, creerFlammes, type FlammesRig } from '../../scene/vehicle/flammes.ts';
import { DRIVE_STAGE_CLASS } from '../contrat.ts';

const LUEUR_VERTEX = /* glsl */ `
varying vec2 vP;
void main() {
  vP = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;

const LUEUR_FRAGMENT = /* glsl */ `
uniform float uForce;
uniform float uFeu;
varying vec2 vP;
void main() {
  // Forte sous les sorties (vers +x), elle s'étale et s'éteint derrière, sans bord de plaque.
  vec2 p = vec2( vP.x - 0.45, vP.y );
  p.x *= p.x > 0.0 ? 1.8 : 0.72;
  float g = 1.0 / ( 1.0 + 14.0 * dot( p, p ) );
  g *= smoothstep( 1.0, 0.45, length( vP ) );
  // Mélange « fond × lumière » : la flamme éclaire le bitume, son grain et ses lignes, au lieu de le couvrir.
  gl_FragColor = vec4( mix( vec3( 0.16, 0.42, 1.0 ), vec3( 1.0, 0.45, 0.12 ), uFeu ) * g * uForce, 1.0 );
}`;

/** Hauteur de la lueur au-dessus du rail (m), comme celle des néons (src/drive/scene/neons.ts). */
export const AU_DESSUS_DU_RAIL = 0.075;

/** Vent de la route qui couche les flammes parties de côté ou vers le haut (part de leur longueur). */
export const VENT = 0.7;

export function creerFlammesNos(outlets: readonly ExhaustOutlet[]): FlammesRig {
  const jets = creerFlammes(outlets, 'nos_flamme');
  jets.regler(NOS_RENDU.flamme);
  jets.mesh.renderOrder = 12;
  return jets;
}

export function creerLueur() {
  const uniforms = { uForce: { value: 0 }, uFeu: { value: 0 } };
  const material = new ShaderMaterial({
    vertexShader: LUEUR_VERTEX,
    fragmentShader: LUEUR_FRAGMENT,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: DstColorFactor,
    blendDst: OneFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
    fog: false,
  });
  material.name = 'nos_lueur';
  const geometry = new PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'nos_lueur';
  mesh.scale.set(NOS_RENDU.lueur.longueur, 1, NOS_RENDU.lueur.largeur);
  mesh.renderOrder = 10;
  mesh.visible = false;
  return { mesh, uniforms };
}

/** Force et teinte de la lumière sur la chaussée : elle tremble avec la flamme. */
export function poserLueur(lueur: ReturnType<typeof creerLueur>, effet: EffetNos, temps: number): void {
  const tremble = 0.85 + 0.15 * Math.sin(temps * 53) * Math.sin(temps * 31 + 1);
  lueur.uniforms.uForce.value = effet.force * NOS_RENDU.lueur.force * tremble * (1 + effet.coup);
  lueur.uniforms.uFeu.value = effet.feu ** 2;
}

/** Le véhicule posé sur le rail (cap et pente, sans roulis : src/drive/scene/vehicule.tsx). */
function groupeDuVehicule(root: Object3D): Object3D | null {
  let o: Object3D | null = root;
  while (o && o.name !== 'sortie_vehicule') o = o.parent;
  return o;
}

/**
 * Les flammes et la lueur d'un véhicule, menés par `effet` : celui du joueur par défaut (`liveNos`, avancé par
 * le moteur de la scène) ; un autre véhicule passe le sien, et rien n'est publié sur la scène pour lui.
 */
export function useNosSortie(root: Object3D, vehicle: VehicleManifest, effet: EffetNos = liveNos): void {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene) as Scene;
  const outlets = vehicle.exhaust?.outlets;
  const rig = useMemo(() => (outlets && outlets.length > 0 ? { jets: creerFlammesNos(outlets), lueur: creerLueur() } : null), [outlets]);
  useEffect(
    () => () => {
      if (!rig) return;
      rig.jets.dispose();
      rig.lueur.mesh.geometry.dispose();
      rig.lueur.mesh.material.dispose();
    },
    [rig],
  );
  // Ce que l'image relit et réécrit (le rig y est posé par l'effet : l'image ne touche pas au mémo).
  const vivant = useRef({ rig: null as typeof rig, stage: null as HTMLElement | null, brule: false, groupe: null as Object3D | null });
  useLayoutEffect(() => {
    if (!rig) return undefined;
    const caisse = root.getObjectByName('caisse') ?? root;
    caisse.add(rig.jets.mesh);
    compileHidden(rig.jets.mesh, gl, camera, scene);
    compileHidden(rig.lueur.mesh, gl, camera, scene);
    const v = vivant.current;
    v.rig = rig;
    v.stage = effet === liveNos ? gl.domElement.closest<HTMLElement>(`.${DRIVE_STAGE_CLASS}`) : null;
    if (v.stage) v.stage.dataset.nosFlamme = 'non';
    return () => {
      caisse.remove(rig.jets.mesh);
      rig.lueur.mesh.removeFromParent();
      if (v.stage) delete v.stage.dataset.nosFlamme;
      v.stage = null;
      v.rig = null;
      v.groupe = null;
      v.brule = false;
    };
  }, [rig, root, gl, camera, scene, effet]);

  // Après le moteur de la scène (priorité 0), qui avance l'effet ; avant la chaîne d'image (1).
  useFrame((state) => {
    const v = vivant.current;
    const rig = v.rig;
    if (!rig || !outlets) return;
    const force = effet.force;
    const allume = force > NOS_SEUIL;
    if (allume && !v.groupe) {
      // Première poussée : la lueur va dans le groupe posé sur le rail, derrière les sorties (une fois).
      const groupe = groupeDuVehicule(root);
      const caisse = root.getObjectByName('caisse') ?? root;
      if (groupe) {
        groupe.updateWorldMatrix(true, true);
        const p = new Vector3();
        const centre = new Vector3();
        for (const o of outlets) centre.add(groupe.worldToLocal(caisse.localToWorld(p.set(o.position[0], o.position[1], o.position[2]))));
        centre.divideScalar(outlets.length);
        rig.lueur.mesh.position.set(centre.x - NOS_RENDU.lueur.recul, AU_DESSUS_DU_RAIL, centre.z);
        groupe.add(rig.lueur.mesh);
        v.groupe = groupe;
      }
    }
    rig.jets.poser(allume ? force : 0, state.clock.elapsedTime, effet.feu, effet.coup, VENT);
    rig.lueur.mesh.visible = allume && v.groupe !== null;
    if (allume) {
      poserLueur(rig.lueur, effet, state.clock.elapsedTime);
    }
    if (allume !== v.brule) {
      v.brule = allume;
      if (v.stage) v.stage.dataset.nosFlamme = allume ? 'oui' : 'non';
    }
  }, 0.5);
}
