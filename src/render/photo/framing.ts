// Pose de la caméra pour un cadrage prédéfini. Module pur, sans dépendance à la scène :
// les mesures du garage (champ et distance de cadrage, cible, demi-longueur) sont passées en entrée.

import type { Framing } from '../../data/framings.ts';
import { projectBox, type BoxSize } from '../../scene/fit.ts';

export interface FramingBase {
  /** Champ vertical de cadrage, en degrés (fitCamera.fov). */
  fov: number;
  /** Distance de cadrage, en mètres (fitCamera.distance). */
  distance: number;
  /** Cible par défaut de la caméra. */
  target: readonly [number, number, number];
  /** Demi-longueur du véhicule, en mètres. */
  halfLength: number;
  /**
   * Sens de l'avant du véhicule sur l'axe x de la scène : 1 (+x) ou -1 (-x, véhicule tourné de π).
   * Les cadrages sont décrits pour un avant vers +x, caméra du côté ouvert de la pièce (+z) ;
   * avec l'avant vers -x, ils passent en miroir et la caméra reste du même côté.
   */
  frontX: number;
}

export interface FramingPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  distance: number;
  /** Rayon du disque d'ouverture, en mètres. */
  aperture: number;
}

/** Champ vertical maximal, en degrés : au-delà, la perspective déforme trop. */
const FOV_MAX = 80;

/** Sens de l'avant (1 ou -1) d'après le lacet du groupe du véhicule, en radians. */
export function frontFromTurn(turn: number): number {
  return Math.cos(turn) >= 0 ? 1 : -1;
}

export function framingPose(framing: Framing, base: FramingBase): FramingPose {
  const front = base.frontX >= 0 ? 1 : -1;
  const azimuth = front * framing.azimuth;
  const target: [number, number, number] = [
    base.target[0] + front * framing.targetAlong * base.halfLength,
    base.target[1] * framing.targetHeight,
    base.target[2],
  ];
  const distance = base.distance * framing.distance;
  const sinPolar = Math.sin(framing.polar);
  return {
    position: [
      target[0] + Math.sin(azimuth) * sinPolar * distance,
      target[1] + Math.cos(framing.polar) * distance,
      target[2] + Math.cos(azimuth) * sinPolar * distance,
    ],
    target,
    fov: Math.min(FOV_MAX, base.fov * framing.fovScale),
    distance,
    aperture: framing.aperture,
  };
}

/** Demi-longueur (m) au-delà de laquelle un véhicule est dégagé de la barre, écran couché ; les voitures gardent leur cadrage serré. */
const LONG = 2.7;
/** Barre du mode photo, écran couché, et marge au-dessus du véhicule, en pixels CSS. */
const BARRE = 104;
const HAUT = 14;

/**
 * Écran couché : un véhicule long tient en entier au-dessus de la barre. La caméra recule sur son axe et la cible descend, jusqu'à ce
 * que sa boîte (posée de `turn`) loge entre le haut de l'image et la barre. Sans effet debout, sous `LONG`, ou pour un cadrage de
 * détail (cible décalée le long du véhicule).
 */
export function degagerDeLaBarre(pose: FramingPose, framing: Framing, size: BoxSize, turn: number, width: number, height: number): FramingPose {
  if (width <= height || size.halfLength <= LONG || framing.targetAlong !== 0) return pose;
  const axe = pose.position.map((p, i) => p - (pose.target[i] ?? 0));
  const pour = (recul: number, y: number): FramingPose => {
    const target: [number, number, number] = [pose.target[0], y, pose.target[2]];
    return { ...pose, target, position: [target[0] + (axe[0] ?? 0) * recul, y + (axe[1] ?? 0) * recul, target[2] + (axe[2] ?? 0) * recul], distance: pose.distance * recul };
  };
  for (let recul = 1; ; recul += 0.04) {
    // La cible la plus haute qui garde le bas du véhicule au-dessus de la barre.
    let [bas, haut] = [pose.target[1] - 6, pose.target[1]];
    const cadre = (y: number) => {
      const p = pour(recul, y);
      return projectBox(size, turn, { eye: p.position, target: p.target, fov: p.fov, width, height });
    };
    for (let i = 0; i < 24; i += 1) {
      const y = (bas + haut) / 2;
      if (cadre(y).bottom > height - BARRE) haut = y;
      else bas = y;
    }
    const f = cadre(bas);
    if ((f.top >= HAUT && f.left >= 0 && f.right <= width) || recul > 2.5) return pour(recul, bas);
  }
}
