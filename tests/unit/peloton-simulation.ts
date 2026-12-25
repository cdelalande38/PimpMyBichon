// Une course à plusieurs hors navigateur : le peloton de l'app (src/drive/adversaire/pelotonEnCourse.ts) et un joueur
// simulé par la conduite appliquée de référence, sur une vraie carte. Mesure ce qu'un peloton peut rater : se traverser,
// sauter, sortir de la route, attendre pour rien.

import { readFileSync } from 'node:fs';
import type { MapRoute, MapStart } from '../../src/data/mapTypes.ts';
import { MAPS, validateRoute } from '../../src/data/maps.ts';
import type { NiveauDuel } from '../../src/data/adversaires.ts';
import { PILOTAGE_ADVERSAIRE } from '../../src/data/adversaires.ts';
import { vehicleById } from '../../src/data/vehicles.ts';
import type { Rail, Weather } from '../../src/drive/contrat.ts';
import { armerDepart, createDepart, distanceArrivee, pasDepart, type PhaseDepart } from '../../src/drive/depart.ts';
import { createPilot, performanceRoute } from '../../src/drive/pilote.ts';
import { createRail } from '../../src/drive/rail.ts';
import { devant } from '../../src/drive/adversaire/contact.ts';
import { limitesSurLaLongueur } from '../../src/drive/adversaire/course.ts';
import { PelotonEnCourse, tirerPlateau } from '../../src/drive/adversaire/pelotonEnCourse.ts';
import { createPiloteAdversaire, pasAdversaire, remettreAdversaire } from '../../src/drive/adversaire/pilotage.ts';

const rails = new Map<string, { route: MapRoute; rail: Rail }>();
export function carte(id: string): { route: MapRoute; rail: Rail } {
  let c = rails.get(id);
  if (!c) {
    const map = MAPS.find((m) => m.id === id)!;
    const route = validateRoute(JSON.parse(readFileSync(`public/assets/maps/${id}/${map.route}`, 'utf8')), map);
    c = { route, rail: createRail(route) };
    rails.set(id, c);
  }
  return c;
}

/** Demi-largeur et demi-longueur des modèles livrés (m), comme la scène les mesure : un camion n'est pas une moto. */
const TAILLES: Record<string, [number, number]> = {
  bobber: [0.42, 1.15], buggy: [1.16, 1.77], camion: [1.43, 2.99], concept: [1.27, 2.18], cox: [0.98, 1.91],
  'hot-rod': [1.1, 1.84], 'quatre-quatre': [1.1, 2.18], sportive: [0.37, 1.01], van: [1.14, 2.48],
};
const tailleDe = (id: string): [number, number] => TAILLES[id] ?? [0.95, 2.2];

const longueurDe = (rail: Rail, d: MapStart): number => (d.arrivee !== undefined ? distanceArrivee(rail, d) : rail.loop ? rail.length : rail.length - d.at);
/** Le départ le plus court d'une carte, d'au moins 600 m : là où l'on a le temps de se doubler. */
export function departCourt(id: string): MapStart {
  const { route, rail } = carte(id);
  return [...route.starts].filter((d) => longueurDe(rail, d) >= 600).sort((a, b) => longueurDe(rail, a) - longueurDe(rail, b))[0]!;
}

/** Hasard répétable (mulberry32). */
export function alea(graine: number): () => number {
  let a = graine | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Joueur = 'normal' | 'arrete' | 'bloque' | 'zigzag' | 'freine' | 'recule';

export interface MesurePeloton {
  place: number;
  temps: number;
  /** Recouvrement le plus profond de deux caisses (m). */
  recouvrement: number;
  /** Vitesse de côté la plus forte d'un rival (m/s), et poussée la plus forte du joueur (m/s). */
  cote: number;
  poussee: number;
  /** Pas où un rival recule ou avance de plus que sa vitesse ne le permet. */
  sauts: number;
  /** Dépassement le plus grand du bord de la route par un rival (m). */
  sortie: number;
  /** Plus longue attente (s) derrière quelqu'un de plus lent, un couloir libre à côté. */
  attente: number;
  /** Plus long arrêt d'un rival en course, après 3 s (s). */
  arret: number;
  depassements: number;
  /** Du premier au dernier à l'arrivée (s). */
  etendue: number;
  /** Avance du joueur sur le meilleur des autres (s, négative : son retard). */
  avance: number;
  /** Plus grande perte de vitesse du joueur en un pas (m/s²). */
  arretNet: number;
  /** Rivaux encore en route quand la simulation s'arrête (joueur arrêté : ils doivent finir). */
  restants: number;
}

export interface OptionsPeloton {
  map: string;
  depart?: MapStart;
  partants: number;
  niveau: NiveauDuel;
  vehicule: string;
  joueur: Joueur;
  graine?: number;
  /** Joueur « bloque » : arrêté à cet instant (s), volant braqué de ce côté. */
  arret?: number;
  braque?: number;
  dt?: number;
  max?: number;
  /** NOS du joueur, comme `NiveauDuel.nos`. */
  nos?: number;
  /** Pièces de préparation du joueur (les rivaux, eux, ont toujours son véhicule d'origine). */
  pieces?: Record<string, string>;
  /** Sec, un tour et des rivaux tirés au sort, sauf indication (rendez-vous de carrière : tools/courses/faisabilite.mjs). */
  meteo?: Weather;
  tours?: number;
  rivaux?: readonly string[];
  /** Trace à chaque pas (mise au point). */
  trace?: (t: number, p: PelotonEnCourse, sJoueur: number) => void;
}

export function courseSimulee(o: OptionsPeloton): MesurePeloton {
  const { rail } = carte(o.map);
  const depart = o.depart ?? departCourt(o.map);
  const perf = performanceRoute(vehicleById(o.vehicule)!);
  const peloton = new PelotonEnCourse(tirerPlateau(o.partants - 1, alea(o.graine ?? 1), undefined, o.rivaux), rail, o.niveau, perf);
  const reference: NiveauDuel = { id: 'joueur', label: '', phrase: '', gains: 'or', allure: 1, freinage: 0.8, irregularite: 0, nos: o.nos ?? 0, audace: 1.2 };
  const pj = createPiloteAdversaire(createPilot(rail, o.pieces ? performanceRoute(vehicleById(o.vehicule)!, { parts: o.pieces }) : perf), reference, PILOTAGE_ADVERSAIRE, 7);
  const joueur = pj.pilot;
  joueur.setWeather(o.meteo ?? 'sec');
  peloton.setMeteo(o.meteo ?? 'sec');
  joueur.reset(depart.at);
  const aCourir = distanceArrivee(rail, depart);
  const etat = armerDepart(createDepart(), joueur.motion.s, rail.loop, false, o.tours ?? 1, aCourir);
  peloton.depart(joueur, perf.kind, etat, joueur.motion.s, joueur.motion.offset, o.tours ?? 1, aCourir);
  // Les modèles arrivent pendant les feux : la grille est refaite à leur taille.
  const taille = tailleDe(o.vehicule);
  joueur.setSize(...taille);
  for (const r of peloton.rivaux) r.mesurer(...tailleDe(r.vehicule.id));
  peloton.mesurerJoueur(...taille);
  remettreAdversaire(pj, joueur.motion.s, joueur.motion.offset);
  (etat as { phase: PhaseDepart }).phase = 'parti';
  etat.vert = true;
  etat.depuisVert = Infinity;
  const dt = o.dt ?? 1 / 30;
  const L = rail.length;
  const out: MesurePeloton = { place: 0, temps: 0, recouvrement: 0, cote: 0, poussee: 0, sauts: 0, sortie: 0, attente: 0, arret: 0, depassements: 0, etendue: 0, avance: 0, arretNet: 0, restants: 0 };
  const n = o.partants;
  const cs = peloton.coureurs;
  const attente = new Float64Array(n);
  const arret = new Float64Array(n);
  const ordre: number[][] = cs.map(() => cs.map(() => 0));
  const lim: [number, number] = [0, 0];
  const sPrec = cs.map((c) => c.s);
  const oPrec = cs.map((c) => c.offset);
  let pousseP = 0;
  for (let t = 0; t < (o.max ?? 240); t += dt) {
    const c0 = cs[0]!;
    // Il double comme un joueur : du côté libre de celui qu'il a devant lui, quand il va le rattraper dans les deux secondes
    // (pas de plus loin : à côté de quelqu'un, la conduite de référence passe les virages moins vite).
    let pres = 26;
    pj.lane = 0;
    for (let i = 1; i < n; i += 1) {
      const d = devant(c0.s, cs[i]!.s, L, rail.loop);
      if (d > -4 && d < Math.min(pres, 9 + 2 * Math.max(0, c0.vitesse - cs[i]!.vitesse)) && cs[i]!.present) {
        pres = d;
        limitesSurLaLongueur(rail, c0.s, { demiLargeur: c0.demiLargeur, demiLongueur: c0.demiLongueur, kind: 'car' }, lim);
        pj.lane = lim[1] - cs[i]!.offset > cs[i]!.offset - lim[0] ? -1 : 1;
      }
    }
    pj.input.steer = undefined;
    pj.input.assist = true;
    if (o.joueur === 'zigzag' && t > 3) {
      pj.input.steer = 0.5 * Math.sin(t * 1.6);
      pj.input.assist = false;
    }
    if (o.joueur === 'bloque') {
      pj.input.steer = o.braque ?? 0;
      pj.input.assist = false;
    }
    pasAdversaire(pj, dt, false);
    if ((o.joueur === 'bloque' && t > (o.arret ?? 1)) || (o.joueur === 'arrete' && t > 8) || (o.joueur === 'freine' && t % 8 > 6) || (o.joueur === 'recule' && t > 8 && t % 10 > 6)) {
      pj.input.throttle = 0;
      pj.input.brake = 1;
      pj.depuisDecision = 0;
    }
    const pousseAvant = joueur.motion.offset;
    const vAvant = joueur.motion.speed;
    pasDepart(etat, dt, true, joueur.motion.s, rail, joueur.motion.finished);
    peloton.pas(dt, joueur, etat);
    const pousse = joueur.motion.offset - pousseAvant;
    out.poussee = Math.max(out.poussee, Math.abs(pousse - pousseP) / dt);
    pousseP = pousse;
    out.arretNet = Math.max(out.arretNet, (vAvant - joueur.motion.speed) / dt);
    const vJ = joueur.motion.speed;
    pj.vitesse = vJ;
    pj.sAvant = joueur.motion.s;
    let roule = false;
    for (let i = 0; i < n; i += 1) {
      const a = cs[i]!;
      if (!a.present) continue;
      if (i > 0) {
        if (!a.arrive) roule = true;
        const ds = devant(sPrec[i]!, a.s, L, rail.loop);
        if (ds < -0.02 || ds > 100 * dt) out.sauts += 1;
        out.cote = Math.max(out.cote, Math.abs(a.offset - oPrec[i]!) / dt);
        limitesSurLaLongueur(rail, a.s, peloton.rivaux[i - 1]!.gabarit, lim);
        out.sortie = Math.max(out.sortie, a.offset - lim[1], lim[0] - a.offset);
        const libre = attendPourRien(cs, i, L, rail.loop);
        attente[i] = libre ? attente[i]! + dt : 0;
        out.attente = Math.max(out.attente, attente[i]!);
        arret[i] = !a.arrive && t > 3 && a.vitesse < 1.5 ? arret[i]! + dt : 0;
        out.arret = Math.max(out.arret, arret[i]!);
      }
      sPrec[i] = a.s;
      oPrec[i] = a.offset;
      for (let j = i + 1; j < n; j += 1) {
        const b = cs[j]!;
        if (!b.present || (i === 0 && (a.arrive || b.arrive))) continue;
        const d = devant(a.s, b.s, L, rail.loop);
        const pl = a.demiLongueur + b.demiLongueur - Math.abs(d);
        const pw = a.demiLargeur + b.demiLargeur - Math.abs(a.offset - b.offset);
        if (pl > 0 && pw > 0) out.recouvrement = Math.max(out.recouvrement, Math.min(pl, pw));
        const sens = pl > 0 ? 0 : Math.sign(d);
        if (sens !== 0) {
          if (ordre[i]![j] !== 0 && ordre[i]![j] !== sens) out.depassements += 1;
          ordre[i]![j] = sens;
        }
      }
    }
    o.trace?.(t, peloton, joueur.motion.s);
    out.temps = t;
    if (etat.phase === 'arrive' || (!roule && o.joueur !== 'normal')) break;
  }
  out.place = peloton.place;
  out.restants = peloton.rivaux.length - peloton.arrives;
  if (etat.phase === 'arrive') {
    const c = peloton.classement(etat.arrivee / 1000, { nom: 'Toi', vehicule: '', couleur: '' });
    out.place = c.place;
    out.etendue = c.classement.at(-1)!.temps - c.classement[0]!.temps;
    out.temps = etat.arrivee / 1000;
    out.avance = c.classement[c.place === 1 ? 1 : 0]!.temps - out.temps;
  }
  return out;
}

/** Vrai si `i` colle (moins de 8 m) quelqu'un de plus lent que lui dans sa file, alors qu'il y a la place de passer à côté, sur 25 m. */
function attendPourRien(cs: PelotonEnCourse['coureurs'], i: number, L: number, boucle: boolean): boolean {
  const moi = cs[i]!;
  let bouche = false;
  for (let j = 0; j < cs.length; j += 1) {
    if (j === i || !cs[j]!.present) continue;
    const d = devant(moi.s, cs[j]!.s, L, boucle);
    const jour = d - moi.demiLongueur - cs[j]!.demiLongueur;
    if (jour > 0 && jour < 8 && moi.freine && Math.abs(cs[j]!.offset - moi.offset) < moi.demiLargeur + cs[j]!.demiLargeur) bouche = true;
  }
  if (!bouche) return false;
  for (let k = 0; k <= 16; k += 1) {
    const c = moi.loVu + ((moi.hiVu - moi.loVu) * k) / 16;
    let libre = true;
    for (let j = 0; j < cs.length && libre; j += 1) {
      const lui = cs[j]!;
      if (j === i || !lui.present) continue;
      const d = devant(moi.s, lui.s, L, boucle);
      // Le chemin compte aussi : celui qui est à côté, entre le couloir et lui, barre le passage.
      const aCote = Math.abs(d) < moi.demiLongueur + lui.demiLongueur + 1;
      const w = moi.demiLargeur + lui.demiLargeur + 0.3;
      if (d > -8 && d < 25 && Math.abs(c - lui.offset) < w) libre = false;
      if (aCote && (c - lui.offset) * (moi.offset - lui.offset) < 0) libre = false;
    }
    if (libre) return true;
  }
  return false;
}
