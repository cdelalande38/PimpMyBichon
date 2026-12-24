// Le duel du mode « Rodéo » (src/data/rodeo.ts) : une ligne droite, côte à côte, chacun sa voie, boîte à la main des
// deux côtés. Même course, même verdict et même place à l'écran que le duel (./course.ts) ; ce qui change : la grille
// (deux voies fixes, avants alignés), l'adversaire (./droite.ts, ses fautes tirées à chaque course) et l'absence de
// contact, puisque personne ne quitte sa voie.
//
// S'y ajoute ce que le joueur fait de sa boîte, lu à chaque pas dans son pilote (`DriveTrain.main`) : les notes, leur
// décompte pour l'écran de fin, l'annonce du moment (`annonce`) et le faux départ. Rien d'alloué par image.

import { ADVERSAIRES, type Adversaire, type NiveauDuel } from '../../data/adversaires.ts';
import { tempsRodeo } from '../../data/courses.ts';
import { ANNONCE_FAUX_DEPART, ANNONCE_REDESCEND, ANNONCE_RODEO_S, ANNONCE_SECOURS, ANNONCES_RODEO, FAUX_DEPART, NIVEAUX_DROITE, VOIE_RODEO, type AnnonceRodeo } from '../../data/rodeo.ts';
import type { MapStart } from '../../data/mapTypes.ts';
import type { Build, VehicleManifest } from '../../data/vehicleTypes.ts';
import { vehicleById } from '../../data/vehicles.ts';
import type { StatsRodeo } from '../../jeu/contrat.ts';
import type { DriveInput, Pilot, Rail, Weather } from '../contrat.ts';
import { tenuSurLaLigne, type EtatDepart } from '../depart.ts';
import { performanceDe } from '../pilote.ts';
import { adversaireAMesure, duelChoisi, DuelEnCourse } from './course.ts';
import { createPiloteDroite, pasDroite, remettreDroite, tempsDroite, type PiloteDroite } from './droite.ts';
import { pasDuel } from './duel.ts';

/** Vitesse à laquelle l'adversaire redescend une fois la ligne passée, en m/s : la route ne reste pas droite longtemps. */
const RETOUR_AU_CALME = 12;

export class RodeoEnCourse extends DuelEnCourse {
  private readonly droite: PiloteDroite;
  private graine: number;
  /** Ce que la course dit du joueur, remis à zéro à chaque départ. */
  private readonly stats: StatsRodeo = { vitesseLigne: 0, parfaits: 0, corrects: 0, rates: 0, auVert: 'rate', fauxDepart: false };
  /** Ce qu'il y a à dire à l'écran, et depuis combien de temps (s) ; `null` : rien. */
  annonce: AnnonceRodeo | null = null;
  private annonceDepuis = 0;
  private numeroVu = 0;
  private rapportVu = 1;
  /** Compteur d'appuis sur « rapport » vu avant le vert ; −1 : pas encore lu. */
  private appuisVus = -1;

  constructor(adversaire: Adversaire, vehicule: VehicleManifest, rail: Rail, niveau: NiveauDuel, graine: number) {
    super(adversaire, vehicule, rail, niveau, undefined, undefined, performanceDe(vehicule));
    this.graine = graine;
    this.droite = createPiloteDroite(this.pilote.pilot, NIVEAUX_DROITE[niveau.id] ?? NIVEAUX_DROITE.normal!);
  }

  protected override ranger(sJoueur: number): void {
    // Une course par graine ; la grille refaite avant les feux (modèle arrivé) garde la sienne.
    if (this.duel.lance) this.graine += 1;
    const g = this.grille;
    g.mode = 'cote';
    g.sJoueur = sJoueur;
    g.sAdversaire = sJoueur + this.corpsGJ.demiLongueur - this.corpsGA.demiLongueur;
    g.offsetJoueur = -VOIE_RODEO;
    g.offsetAdversaire = VOIE_RODEO;
    const { input } = this.droite;
    input.manuelle = true;
    input.brake = 0;
    remettreDroite(this.droite, g.sAdversaire, VOIE_RODEO, this.aCourir, this.graine);
    this.pilote.vitesse = 0;
    this.stats.parfaits = this.stats.corrects = this.stats.rates = 0;
    this.stats.auVert = 'rate';
    this.stats.fauxDepart = false;
    this.annonce = null;
    this.numeroVu = 0;
    this.rapportVu = 1;
    this.appuisVus = -1;
  }

  /** Avant le pas du joueur : est-il tenu sur la ligne ? Jusqu'au vert, puis un instant de plus après un faux départ. */
  tenir(depart: EtatDepart, input: DriveInput): boolean {
    const tenu = tenuSurLaLigne(depart);
    const appuis = input.rapport ?? 0;
    if (tenu && this.appuisVus >= 0 && appuis !== this.appuisVus && depart.phase === 'feux' && !this.stats.fauxDepart) {
      this.stats.fauxDepart = true;
      this.annoncer(ANNONCE_FAUX_DEPART);
    }
    this.appuisVus = appuis;
    return tenu || (this.stats.fauxDepart && depart.phase === 'parti' && depart.depuisVert < FAUX_DEPART);
  }

  override pas(dt: number, joueur: Pilot, departJoueur: EtatDepart): void {
    if (!this.enPiste) return;
    const { droite } = this;
    if (this.duel.adv.phase === 'arrive') {
      // Sa course est finie : pied levé, dans sa voie, jusqu'à une allure de promenade.
      const { input, pilot } = droite;
      const vite = pilot.motion.speed > RETOUR_AU_CALME;
      input.manuelle = false;
      input.throttle = vite ? 0 : 0.2;
      input.brake = vite ? 0.8 : 0;
      pilot.step(dt, input, pilot.performance.kind);
    } else pasDroite(droite, dt, tenuSurLaLigne(departJoueur));
    const { motion } = droite.pilot;
    this.pilote.vitesse = motion.speed;
    this.offset = motion.offset;
    pasDuel(this.duel, departJoueur, dt, motion.s, this.rail, motion.finished);
    this.lire(dt, joueur, departJoueur);
  }

  /** Le bilan du joueur, à l'arrivée (une seule allocation). */
  bilanJoueur(vitesse: number): StatsRodeo {
    return { ...this.stats, vitesseLigne: vitesse * 3.6 };
  }

  private annoncer(annonce: AnnonceRodeo): void {
    this.annonce = annonce;
    this.annonceDepuis = 0;
  }

  /** Relève ce que la boîte du joueur vient de noter. */
  private lire(dt: number, joueur: Pilot, depart: EtatDepart): void {
    this.annonceDepuis += dt;
    // Le faux départ reste dit jusqu'à ce que le véhicule soit lâché.
    if (this.annonceDepuis > ANNONCE_RODEO_S && depart.phase !== 'feux') this.annonce = null;
    const { train } = joueur;
    const main = train?.main;
    if (!train || !main || depart.phase !== 'parti') return;
    if (main.numero !== this.numeroVu) {
      this.numeroVu = main.numero;
      const { stats } = this;
      if (main.quoi === 'depart') stats.auVert = main.note;
      else if (main.quoi === 'passage') {
        if (main.note === 'parfait') stats.parfaits += 1;
        else if (main.note === 'correct') stats.corrects += 1;
        else stats.rates += 1;
      }
      this.annoncer(main.seul ? ANNONCE_SECOURS : ANNONCES_RODEO[main.quoi][main.note][main.ecart < 0 ? 0 : 1]);
    } else if (train.gear < this.rapportVu) this.annoncer(ANNONCE_REDESCEND);
    this.rapportVu = train.gear;
  }
}

/** Le joueur sur une ligne droite : son temps sans faute (s), et l'adversaire qui en est le plus près. */
export interface MesureRodeo {
  temps: number | null;
  adversaire: Adversaire | undefined;
}

const memo: { cle: string; mesure: MesureRodeo } = { cle: '', mesure: { temps: null, adversaire: undefined } };

/**
 * L'adversaire à la mesure du joueur sur cette ligne droite : le plus proche en temps sans faute (courses.json). Le
 * véhicule préparé du joueur est simulé une fois au banc (gardé) ; sans temps de référence, celui du duel.
 */
export function mesureDuRodeo(vehicle: VehicleManifest, build: Partial<Build> | undefined, carte: string, start: MapStart, meteo: Weather): MesureRodeo {
  const origine = JSON.stringify(performanceDe(vehicle));
  const prepare = JSON.stringify(performanceDe(vehicle, build));
  const cle = `${vehicle.id}|${carte}|${start.id}|${meteo}|${prepare}`;
  if (memo.cle === cle) return memo.mesure;
  const reference = tempsRodeo(carte, start.id, vehicle.id, meteo);
  const joueur = reference === null || prepare === origine ? reference : tempsDroite(vehicle, build, (start.arrivee ?? start.at) - start.at, undefined, 0, meteo);
  let meilleur: Adversaire | undefined;
  let ecart = Infinity;
  if (joueur !== null) {
    for (const a of ADVERSAIRES) {
      const d = Math.abs((tempsRodeo(carte, start.id, a.vehicule, meteo) ?? Infinity) - joueur);
      if (d < ecart) {
        ecart = d;
        meilleur = a;
      }
    }
  }
  memo.cle = cle;
  memo.mesure = { temps: joueur, adversaire: meilleur ?? adversaireAMesure(vehicle.id) };
  return memo.mesure;
}

/** Le rodéo de la sortie qui s'ouvre : l'adversaire et la difficulté du menu ; `null` si son véhicule manque au catalogue. */
export function rodeoDeLaSortie(choix: { adversaire: string | null; niveau: string | null }, rail: Rail, aMesure: Adversaire | undefined, graine: number): RodeoEnCourse | null {
  const c = duelChoisi(choix, aMesure);
  const vehicule = c && vehicleById(c.adversaire.vehicule);
  return c && vehicule ? new RodeoEnCourse(c.adversaire, vehicule, rail, c.niveau, graine) : null;
}
