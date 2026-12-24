// Pilote de ligne droite, départ arrêté, boîte à la main : l'adversaire du rodéo et le conducteur du banc
// (src/drive/banc.ts). Mêmes commandes et même pilote que le joueur ; ses fautes sont tirées d'une graine, donc une
// même course se rejoue à l'identique. Il tient sa voie (`DriveInput.voie`) : aucun contact à calculer.
// Aucune allocation par image.

import { ADVERSAIRES, type Adversaire } from '../../data/adversaires.ts';
import { CONDUITE_PARFAITE, type ConduiteDroite } from '../../data/rodeo.ts';
import { vehicleById } from '../../data/vehicles.ts';
import type { Build, VehicleManifest } from '../../data/vehicleTypes.ts';
import { piste } from '../banc.ts';
import type { FenetreRegime } from '../boite.ts';
import type { DriveInput, DriveMotion, Weather } from '../contrat.ts';
import { createPilot, performanceDe, type PilotWithProfile } from '../pilote.ts';
import { bruitSection } from './pilotage.ts';

/** Régime visé pour un écart : 0 le bon régime, ±1 la limite du parfait, ±2 celle du correct, au-delà raté. */
export function regimeVise(f: FenetreRegime, ecart: number): number {
  const bord = ecart < 0 ? 0 : 1;
  const e = Math.abs(ecart);
  const parfait = f.parfait[bord];
  return e <= 1 ? f.cible + e * (parfait - f.cible) : parfait + (e - 1) * (f.correct[bord] - parfait);
}

export interface PiloteDroite {
  readonly pilot: PilotWithProfile;
  readonly conduite: ConduiteDroite;
  readonly input: DriveInput;
  /** Une par course : change ses fautes. */
  graine: number;
  /** Longueur de la course et chemin fait (m). */
  distance: number;
  parcouru: number;
  nosEnvoyes: number;
}

export function createPiloteDroite(pilot: PilotWithProfile, conduite: ConduiteDroite): PiloteDroite {
  return { pilot, conduite, input: { auto: false, throttle: 0, brake: 0, lane: 0, assist: true, voie: 0, manuelle: true, sansAide: true, rapport: 0, nos: 0 }, graine: 0, distance: 0, parcouru: 0, nosEnvoyes: 0 };
}

/** Le range à l'arrêt en `s`, dans sa voie (`voie` m de l'axe, positif à gauche), pour `distance` m. */
export function remettreDroite(p: PiloteDroite, s: number, voie: number, distance: number, graine: number): void {
  p.pilot.reset(s);
  p.pilot.motion.offset = p.input.voie = voie;
  p.input.throttle = 0;
  p.graine = graine;
  p.distance = distance;
  p.parcouru = 0;
  p.nosEnvoyes = 0;
}

/** Écart de la manœuvre `n` (0 le départ, puis le rapport quitté) : le travers de sa conduite, plus sa part de hasard. */
export function ecartDe(p: PiloteDroite, n: number): number {
  const r = n === 0 ? p.conduite.auVert : p.conduite.passages;
  return r.biais + r.hasard * bruitSection(n, p.graine);
}

/** Un pas de `dt` s ; `tenu` : feux pas encore au vert. */
export function pasDroite(p: PiloteDroite, dt: number, tenu: boolean): DriveMotion {
  const { pilot, input } = p;
  const { train, motion } = pilot;
  pilot.setHold(tenu);
  if (tenu) {
    // Le gaz qui tient à vide le régime visé.
    input.throttle = Math.min(1, Math.max(0, (regimeVise(train.main.depart, ecartDe(p, 0)) - train.idle) / (train.redline - train.idle)));
  } else {
    input.throttle = 1;
    if (!train.shifting && train.gear < train.gears && train.rpm >= regimeVise(train.main.passage, ecartDe(p, train.gear))) input.rapport = (input.rapport ?? 0) + 1;
    const { a, biais, hasard } = p.conduite.nos;
    const n = p.nosEnvoyes;
    const vise = regimeVise(train.main.nos, biais + hasard * bruitSection(-1 - n, p.graine));
    // Roues qui patinent encore, il garde son NOS ; moment manqué sur ce rapport, il attend le suivant.
    if (n < a.length && train.gear > 1 && !train.shifting && !train.nos && (motion.spin ?? 0) < 0.05 && p.parcouru >= a[n]! * p.distance && train.rpm >= vise && train.rpm <= Math.max(vise, train.main.nos.parfait[1]) * 1.01) {
      input.nos = (input.nos ?? 0) + 1;
      p.nosEnvoyes += 1;
    }
  }
  pilot.step(dt, input, pilot.performance.kind);
  p.parcouru += motion.speed * dt;
  return motion;
}

/** Temps d'un départ arrêté sur `distance` m (1 000 au plus), au banc (s). */
export function tempsDroite(vehicle: VehicleManifest, build: Partial<Build> | undefined, distance: number, conduite: ConduiteDroite = CONDUITE_PARFAITE, graine = 0, meteo: Weather = 'sec'): number {
  return chronoDroite(createPiloteDroite(createPilot(piste, performanceDe(vehicle, build)), conduite), 0, 0, distance, graine, meteo);
}

/** Pareil sur le rail de ce pilote, depuis `s0`, dans sa voie (`npm run courses:temps` sur les lignes droites des cartes). */
export function chronoDroite(p: PiloteDroite, s0: number, voie: number, distance: number, graine: number, meteo: Weather): number {
  const { motion } = p.pilot;
  const pas = 1 / 60;
  p.pilot.setWeather(meteo);
  remettreDroite(p, s0, voie, distance, graine);
  // Sur la ligne, le temps que le moteur se cale sur son régime.
  for (let i = 0; i < 300; i += 1) pasDroite(p, pas, true);
  for (let i = 1; i < 120 * 60; i += 1) {
    const avant = motion.s;
    pasDroite(p, pas, false);
    if (motion.s >= s0 + distance) return (i - (motion.s - s0 - distance) / (motion.s - avant)) * pas;
  }
  return Infinity;
}

/** L'adversaire à la mesure du joueur en ligne droite : le plus proche en temps de départ arrêté, préparation du joueur comprise. */
export function adversaireDeDroite(vehicle: VehicleManifest, build: Partial<Build> | undefined, distance: number, liste: readonly Adversaire[] = ADVERSAIRES, meteo: Weather = 'sec'): Adversaire | undefined {
  const temps = (v: VehicleManifest, b?: Partial<Build>) => tempsDroite(v, b, distance, CONDUITE_PARFAITE, 0, meteo);
  const joueur = temps(vehicle, build);
  let meilleur: Adversaire | undefined;
  let ecart = Infinity;
  for (const a of liste) {
    const sien = vehicleById(a.vehicule);
    const d = sien ? Math.abs(temps(sien) - joueur) : Infinity;
    if (d < ecart) {
      ecart = d;
      meilleur = a;
    }
  }
  return meilleur;
}
