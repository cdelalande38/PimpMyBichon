// Départ arrêté sur piste sèche. Même pilote, même boîte et mêmes pneus qu'en course.
// Aucun passage par les stores du jeu, le chrono ou la sauvegarde du joueur.
import type { Build, VehicleManifest } from '../data/vehicleTypes.ts';
import { createPilot, performanceDe } from './pilote.ts';
import { createRail } from './rail.ts';

const longueur = 1100;
export const piste = createRail({
  format: 'pmb-carte', version: 1, id: 'banc', loop: false, length: longueur, step: 10,
  rail: Array.from({ length: longueur / 10 + 1 }, (_, i) => [i * 10, 0, 0]).flat(),
  sections: [{ from: 0, to: longueur, ground: 'sol', urban: false, lanes: 2, width: 10 }],
  chunks: [], starts: [], far: null,
});

// Même vitesse de déclenchement dans les deux colonnes, après le 0 à 100.
export function seuilNos(vehicle: VehicleManifest) {
  return Math.max(100, Math.round((vehicle.performance?.topKmh ?? 0) * 2 / 3));
}

export function essaiDepart(vehicle: VehicleManifest, build?: Partial<Build>, nitro = false) {
  const pilot = createPilot(piste, performanceDe(vehicle, build));
  const gaz = { auto: false, throttle: 1, brake: 0, lane: 0, nos: 0 } as const;
  const seuil = seuilNos(vehicle);
  const plein = { ...gaz, nos: 1 };
  let declenche = false;
  let cent: number | null = null;
  const pas = 1 / 60;
  for (let i = 0; i < 90 * 60; i++) {
    const { speed, s } = pilot.motion;
    if (nitro && speed * 3.6 >= seuil) declenche = true;
    const suite = pilot.step(pas, declenche ? plein : gaz, vehicle.kind);
    if (cent === null && suite.speed * 3.6 >= 100) cent = (i + (100 / 3.6 - speed) / (suite.speed - speed)) * pas;
    if (suite.s >= 1000) {
      const fraction = (1000 - s) / (suite.s - s);
      return { cent, kilometre: (i + fraction) * pas, vitesse: (speed + fraction * (suite.speed - speed)) * 3.6 };
    }
  }
  return null;
}
