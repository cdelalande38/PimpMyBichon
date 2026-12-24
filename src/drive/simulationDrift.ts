// Simulation d'un parcours de drift (format « Drift »), hors de la scène, au pas d'une image : sert à l'outil des
// paliers de médaille (tools/courses/paliers-drift.mjs, `npm run courses:drift`) et aux tests. La course se
// court comme en jeu (src/drive/depart.ts, départ arrêté, un tour) et se compte par le vrai score
// (src/jeu/drift.ts, d'après la dérive, la vitesse, le bord et les virages).
//
// Le conducteur joue au bouton DRIFT, en direction libre : le manche suit l'axe de la route ; avant chaque virage
// payé il freine jusqu'à la vitesse qu'il pourra tenir, braque du côté du virage en appuyant sur DRIFT, garde le
// doigt dessus jusqu'à la sortie, puis relâche, plein gaz. Pas de NOS ; l'angle n'est pas ouvert au manche.
//
// Deux conducteurs : l'appliqué fait tout cela à l'heure, sans se tromper (l'or, dans son meilleur style : `APPLIQUES`) ; le
// maladroit réagit en retard et se trompe à chaque virage sur la vitesse, le moment de l'appui et le dosage du manche : il
// garde le bronze à sa portée. Et des gestes qui ne doivent pas payer (`marteler`, `sansFrein`), pour le vérifier.

import { DRIFT } from '../data/adherence.ts';
import { POINTS_DRIFT } from '../data/drift.ts';
import type { MapRoute } from '../data/mapTypes.ts';
import type { StatsDrift } from '../jeu/contrat.ts';
import { bilanDrift, cotesPayes, createEtatDrift, pasDrift, zonesDrift, type ZonesDrift } from '../jeu/drift.ts';
import type { DriveInput, Rail, Weather } from './contrat.ts';
import { armerDepart, createDepart, distanceArrivee, pasDepart } from './depart.ts';
import { courbureBraquage, PILOT, volantPour, type PilotWithProfile } from './pilote.ts';
import { createPose } from './rail.ts';
import { vitesseTenable } from './simulationCourse.ts';
import { trouverVirages } from './virages.ts';

export const SIMULATION_DRIFT = {
  /** Pas imposé, en s : une image à 60 par seconde, comme en jeu. */
  dt: 1 / 60,
  /** Part visée en courbe de l'adhérence du catalogue (les pneus en tiennent `PILOT.free.tenue` fois), part du freinage le plus fort. */
  marge: 1,
  frein: 0.8,
  /** Il a fini de freiner cette distance (m) avant le virage : il y entre déjà en travers. */
  avant: 20,
  /** Il relit la route devant une image sur tant (20 fois par seconde). */
  regard: 3,
  /** Part de la vitesse tenable où il relâche le frein, et celle qu'il tolère en glisse. */
  relache: 0.94,
  tolere: 1.4,
  /** Temps entre deux appuis au moins (s). */
  rythme: 0.3,
  /** Avance de l'appui sur l'entrée de la zone payée, en secondes de route. */
  avance: 0.3,
  /** Manche ajouté du côté du virage jusqu'à ce que la caisse parte. */
  manche: 0.35,
  /** Regard du manche : distance visée devant (m, au moins), en secondes de route. */
  visee: 8,
  viseeTemps: 0.7,
} as const;

/** Ce qui sépare un conducteur simulé du geste juste. */
export interface Conducteur {
  /** Temps entre ce qu'il voit et ce que fait son pouce (s). */
  retard: number;
  /** Erreur la plus forte, tirée à chaque virage : part sur la vitesse et sur le manche, secondes sur l'appui. */
  erreur: number;
  /** Son style, à la place des réglages de même nom de `SIMULATION_DRIFT`. */
  marge?: number;
  tolere?: number;
  avance?: number;
}

export const CONDUCTEURS = {
  applique: { retard: 0, erreur: 0 },
  maladroit: { retard: 0.2, erreur: 0.2 },
} as const satisfies Record<string, Conducteur>;

/**
 * Les appliqués dont le meilleur parcours donne l'or : un seul style ratait des virages sur la neige, ou à une épingle, et
 * l'or y tombait à presque rien. Freiner ou garder DRIFT quand la caisse va trop vite, appuyer tôt ou à l'entrée.
 */
export const APPLIQUES: readonly Conducteur[] = [
  CONDUCTEURS.applique,
  { retard: 0, erreur: 0, tolere: 9, avance: 1.2 },
  { retard: 0, erreur: 0, tolere: 9, avance: 1.2, marge: 0.7 },
  { retard: 0, erreur: 0, avance: 1.2, marge: 1.8 },
];

/**
 * Manche (de −1 à 1, comme `DriveInput.steer`) qui ramène le véhicule sur l'axe de la route : la courbure de
 * la route ici, plus ce qui rattrape l'écart et le cap vus à la distance visée.
 */
export function mancheVersAxe(pilot: PilotWithProfile, kRoute: number): number {
  const m = pilot.motion;
  const v = m.speed;
  const kind = pilot.performance.kind;
  const L = Math.max(SIMULATION_DRIFT.visee, v * SIMULATION_DRIFT.viseeTemps);
  const cap = m.travelYaw ?? ((m.yaw ?? 0) - (m.drift ?? 0));
  const voulue = Math.max(-courbureBraquage(kind), Math.min(courbureBraquage(kind), kRoute + (2 * (-m.offset - cap * L)) / (L * L)));
  return volantPour(voulue, v, pilot.performance.grip, kind);
}

/** Virages payés du départ à l'arrivée : les changements de côté comptent, un virage continu n'en fait qu'un. */
export function viragesPayes(rail: Rail, depart: Pick<OptionsDrift, 'at' | 'arrivee'>): number {
  const { pas } = POINTS_DRIFT.zone;
  const cotes = cotesAPrendre(rail, zonesDrift(rail, trouverVirages(rail)));
  const longueur = distanceArrivee(rail, depart) || (rail.loop ? rail.length : rail.length - depart.at);
  let n = 0;
  let avant = 0;
  for (let d = 0; d < longueur; d += pas) {
    const cote = cotes[Math.floor(((depart.at + d) % rail.length) / pas)] ?? 0;
    if (cote !== 0 && cote !== avant) n += 1;
    avant = cote;
  }
  return n;
}

/** Côté où drifter, par case de `zones` (1 à gauche, −1 à droite, 0 aucun) : là où les deux sont payés, celui de la courbe la plus proche. */
function cotesAPrendre(rail: Rail, zones: ZonesDrift): Int8Array {
  const { pas, marge, rayonMax } = POINTS_DRIFT.zone;
  const pose = createPose();
  const sens = (s: number) => {
    const k = rail.poseAt(rail.loop ? (s + rail.length) % rail.length : s, pose).curvature;
    return Math.abs(k) * rayonMax >= 1 ? Math.sign(k) : 0;
  };
  return Int8Array.from(zones, (z, i) => {
    if (z !== 3) return z === 2 ? -1 : z;
    for (let d = 0; d <= marge; d += 1) {
      const proche = sens((i + 0.5) * pas + d) || sens((i + 0.5) * pas - d);
      if (proche) return proche;
    }
    return 0;
  });
}

/**
 * Un geste qui ne doit pas payer : ce que fait le pouce à cette image (`doigt`, réécrit), et s'il vient d'appuyer sur DRIFT.
 * `axe` : le manche qui suit la route ; `cote` : le virage payé ici ou juste devant (1 à gauche, −1 à droite, 0 aucun).
 */
export type Geste = (doigt: DriveInput, pilot: PilotWithProfile, axe: number, cote: number) => boolean;

/** Marteler DRIFT toutes les `periode` s, un côté puis l'autre, plein gaz : le doigt reste `appui` s, le manche poussé de `pousse` depuis l'axe (ou le milieu : `absolu`). */
export function marteler(periode: number, appui: number, pousse: number, absolu = false): Geste {
  let depuis = 0;
  let cote = 1;
  let parti = false;
  return (doigt, _pilot, axe) => {
    depuis += SIMULATION_DRIFT.dt;
    const appuie = depuis >= periode;
    if (appuie) {
      depuis = 0;
      cote = -cote;
      parti = true;
    }
    doigt.drift = parti && depuis < appui;
    doigt.steer = depuis < 0.1 ? Math.max(-1, Math.min(1, (absolu ? 0 : axe) - cote * pousse)) : axe;
    return appuie;
  };
}

/** Les martelages essayés : une impulsion après l'autre, ou une glisse par côté ; doigt bref ou à demi. */
export const MARTELAGES = [0.62, 1.2].flatMap((periode) => [
  [periode, 0.1, 0.3, false],
  [periode, 0.1, 0.5, true],
  [periode, periode / 2, 0.3, false],
]) as readonly (readonly [number, number, number, boolean])[];

/**
 * Plein gaz sans jamais freiner, DRIFT gardé partout et réappuyé dès que la glisse meurt ; `ouvre` : manche de plus dans le
 * virage ; `leve` : le doigt se lève en ligne droite, et le manche lance la glisse comme l'appliqué.
 */
export function sansFrein(ouvre = 0, leve = false): Geste {
  let depuis = 0;
  return (doigt, pilot, axe, cote) => {
    depuis += SIMULATION_DRIFT.dt;
    const mort = pilot.glisse === 0 && depuis > SIMULATION_DRIFT.rythme;
    const veut = !leve || cote !== 0;
    const appuie = veut && mort && pilot.driftPret === true;
    doigt.drift = veut && (!mort || appuie);
    doigt.steer = Math.max(-1, Math.min(1, axe - cote * (leve && pilot.glisse === 0 ? SIMULATION_DRIFT.manche : ouvre)));
    if (appuie) depuis = 0;
    return appuie;
  };
}

/** Les conducteurs sans frein essayés : le manche sur l'axe, ou de plus en plus ouvert. */
export const TENUS: readonly (readonly [number, boolean])[] = [...[0, 0.15, 0.3, 0.5].map((ouvre) => [ouvre, false] as const), ...[0, 0.1, 0.2, 0.3].map((ouvre) => [ouvre, true] as const)];

export interface SimulationDrift extends StatsDrift {
  /** Temps du parcours, en s ; Infinity s'il n'a pas fini dans le temps donné. */
  temps: number;
  /** Appuis sur DRIFT. */
  appuis: number;
  /** Temps passé au bord, en s. */
  bord: number;
}

export interface OptionsDrift {
  /** Abscisse du départ (MapStart.at), en m. */
  at: number;
  /** Abscisse de son arrivée propre (MapStart.arrivee), s'il en a une. */
  arrivee?: number;
  meteo: Weather;
  conducteur?: Conducteur;
  /** À la place du conducteur : un geste qui ne doit pas payer. */
  geste?: Geste;
  /** Les seuls virages payés où le conducteur drifte (0 : le premier après le départ) ; tous par défaut. */
  seulement?: readonly number[];
  /** Graine des erreurs du maladroit (1 par défaut) : un autre parcours, reproductible. */
  graine?: number;
  /** Temps de route au plus, en s. */
  max?: number;
}

/** Un parcours de drift simulé (un tour, ou du départ à l'arrivée), du vert à l'arrivée. */
export function simulerDrift(pilot: PilotWithProfile, route: Pick<MapRoute, 'loop'>, options: OptionsDrift): SimulationDrift {
  const S = SIMULATION_DRIFT;
  const { rail } = pilot;
  const kind = pilot.performance.kind;
  const { retard, erreur, marge = S.marge, tolere = S.tolere, avance = S.avance }: Conducteur = options.conducteur ?? CONDUCTEURS.applique;
  const zones = zonesDrift(rail, trouverVirages(rail));
  const cotes = cotesAPrendre(rail, zones);
  const coteA = (s: number) => cotes[Math.floor((rail.loop ? s % rail.length : Math.min(s, rail.length - 1)) / POINTS_DRIFT.zone.pas)] ?? 0;
  pilot.setWeather(options.meteo);
  pilot.setHold(false);
  pilot.reset(options.at);
  const etat = armerDepart(createDepart(), pilot.motion.s, route.loop, false, 1, distanceArrivee(rail, options));
  etat.phase = 'parti';
  etat.vert = true;
  etat.depuisVert = Infinity;
  const score = createEtatDrift();
  const grip = pilot.performance.grip * pilot.adherence * marge;
  const frein = PILOT.manual.brake * pilot.adherence * S.frein;
  const pose = createPose();
  // Tirage reproductible (congruentiel) des erreurs du maladroit, de −erreur à +erreur.
  let graine = options.graine ?? 1;
  const tirer = () => {
    graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0;
    return erreur * ((2 * graine) / 0xffffffff - 1);
  };
  let surVitesse = tirer();
  let surAppui = tirer();
  let surManche = tirer();
  // Ce que le conducteur décide n'arrive au pouce que `retard` s plus tard.
  const attente = Array.from({ length: Math.round(retard / S.dt) + 1 }, (): DriveInput => ({ auto: false, throttle: 1, brake: 0, lane: 0, steer: 0, drift: false }));
  const doigt: DriveInput = { auto: false, throttle: 1, brake: 0, lane: 0, steer: 0, drift: false };
  let freine = false;
  let tenable = Infinity;
  let depuis = Infinity;
  let avant = 0;
  let virage = -1;
  let appuis = 0;
  let bord = 0;
  const arrivee = () => etat.phase === 'arrive';
  for (let i = 0; i * S.dt < (options.max ?? 3600) && !arrivee(); i += 1) {
    const m = pilot.motion;
    const paye = coteA(m.s) || coteA(m.s + m.speed * Math.max(0, avance + surAppui));
    if (paye !== avant) {
      avant = paye;
      if (paye !== 0) virage += 1;
      surVitesse = tirer();
      surAppui = tirer();
      surManche = tirer();
    }
    const cote = !options.seulement || options.seulement.includes(virage) ? paye : 0;
    // Il freine au-delà de ce qu'il pourra tenir, un peu en dessous pour ne pas y revenir aussitôt ; en glisse, la caisse
    // en travers ralentit déjà : il ne lâche DRIFT pour le frein que bien au-delà.
    if (!options.geste && i % S.regard === 0) {
      tenable = Math.min(
        vitesseTenable(pilot, m.s, m.speed, grip, frein, pose, 0),
        vitesseTenable(pilot, m.s + S.avant, m.speed, grip, frein, pose, 0),
      );
    }
    freine = m.speed > (1 + surVitesse) * (freine ? S.relache : cote !== 0 && pilot.glisse === cote ? tolere : 1) * tenable;
    const voulu = attente[i % attente.length]!;
    voulu.drift = !freine && cote !== 0 && m.speed > DRIFT.freinMain.vitesse * 1.05;
    voulu.throttle = freine ? 0 : 1;
    voulu.brake = freine ? 1 : 0;
    // Le manche suit l'axe ; du côté du virage en appuyant, tant que la caisse n'y est pas (à gauche : négatif).
    // Il regarde la route là où il sera quand son pouce agira.
    const suivi = (1 + surManche) * mancheVersAxe(pilot, rail.poseAt(m.s + m.speed * retard, pose).curvature);
    voulu.steer = Math.max(-1, Math.min(1, voulu.drift && pilot.glisse !== cote ? suivi - cote * S.manche : suivi));
    const input = options.geste ? doigt : attente[(i + 1) % attente.length]!;
    // Le doigt se pose sur DRIFT quand le bouton est prêt ; si la caisse n'est pas du bon côté, il se relève et se repose.
    depuis += S.dt;
    if (options.geste ? options.geste(doigt, pilot, mancheVersAxe(pilot, rail.poseAt(m.s, pose).curvature), cote) : input.drift && pilot.glisse !== cote && pilot.driftPret && depuis >= S.rythme) {
      pilot.demanderDrift?.();
      appuis += 1;
      depuis = 0;
    }
    const motion = pilot.step(S.dt, input, kind);
    if (pilot.contact !== 0) bord += S.dt;
    pasDrift(score, S.dt, motion.drift ?? 0, motion.speed, pilot.contact, cotesPayes(zones, motion.s), motion.elan ?? 0, motion.choc === true);
    pasDepart(etat, S.dt, true, motion.s, rail, motion.finished);
  }
  return { ...bilanDrift(score), temps: arrivee() ? etat.arrivee / 1000 : Infinity, appuis, bord };
}
