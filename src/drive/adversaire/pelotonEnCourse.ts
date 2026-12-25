// La course à plusieurs (§ 5.5, jeu, 25 décembre 2026 : « un mode course avec plusieurs véhicules participants. Genre 3
// ou 6 ») : le plateau, la grille, les rivaux et leurs pilotes, le classement, tenus ensemble pour la scène
// (src/drive/scene/moteur.ts), sans three.js. Chaque rival est un adversaire du duel (./course.ts) : même pilote, même
// chrono face au joueur (./duel.ts), même dessin et même bruit ; ce qui change, c'est la route partagée (./peloton.ts).
//
// - Le plateau (`tirerPlateau`) : des véhicules tous différents, tirés du fichier des adversaires ; il change à chaque
//   sortie, « Revanche » garde le même. Un rendez-vous de carrière peut en nommer : ils partent en tête.
// - L'allure : chacun garde sa carrosserie, sa couleur, son gabarit, son bruit, mais court avec les performances de série
//   du véhicule du JOUEUR : la course est serrée avec n'importe lequel, et la préparation donne l'avantage. Le premier
//   sur la grille court au niveau choisi (`COURSE_PELOTON.niveaux`), les suivants un peu en dessous (`ecart`).
// - La grille (`grillePeloton`) : en quinconce, l'avant du premier là où serait celui du joueur seul, tous les autres
//   derrière. Au début d'une route ouverte, tout avance de ce qui manque, la ligne avec.
// - L'arrivée : la même ligne pour tous. Au bout d'une route ouverte, un rival arrivé quitte la route (`sortie`) ;
//   ailleurs il continue, sans plus gêner le joueur. Ceux qui roulent encore finissent leur course hors de l'image
//   (`classement`), pour que chacun ait son temps.

import { ADVERSAIRES, adversaireParId, CONTACT_ADVERSAIRE, COURSE_PELOTON, type Adversaire, type Partants, type NiveauDuel, type ReglageContact } from '../../data/adversaires.ts';
import type { VehicleManifest } from '../../data/vehicleTypes.ts';
import { vehicleById } from '../../data/vehicles.ts';
import type { LigneClassement, PlaceCourse } from '../../jeu/contrat.ts';
import type { Pilot, Rail } from '../contrat.ts';
import { longueurSortie, pasDepart, tenuSurLaLigne, type EtatDepart } from '../depart.ts';
import { PILOT, sampleLine, type PerformanceRoute, type RacingLine } from '../pilote.ts';
import { devant, reculer } from './contact.ts';
import { DuelEnCourse, limitesSurLaLongueur, performanceDansSaCaisse, type CorpsGrille } from './course.ts';
import { armerDuel, PAS_RELEVES, pasDuel } from './duel.ts';
import { choisirCouloir, createCoureur, glisserVers, PELOTON, resoudreContacts, seRanger, vitesseDerriere, type Coureur } from './peloton.ts';
import { pasAdversaire, remettreAdversaire } from './pilotage.ts';

export interface Engage {
  adversaire: Adversaire;
  vehicule: VehicleManifest;
}

/** Le plateau d'une course : `n` rivaux aux véhicules tous différents, dans l'ordre de la grille, les `nommes` d'abord. */
export function tirerPlateau(n: number, alea: () => number = Math.random, liste: readonly Adversaire[] = ADVERSAIRES, nommes: readonly string[] = []): Engage[] {
  const tete = nommes.flatMap((id) => adversaireParId(id, liste) ?? []);
  const pris = new Set<string>();
  const tas = [...liste];
  const out: Engage[] = [];
  while (out.length < n && tas.length > 0) {
    const adversaire = tete.shift() ?? tas.splice(Math.min(tas.length - 1, Math.floor(alea() * tas.length)), 1)[0]!;
    const vehicule = vehicleById(adversaire.vehicule);
    if (!vehicule || pris.has(vehicule.id)) continue;
    pris.add(vehicule.id);
    out.push({ adversaire, vehicule });
  }
  return out;
}

/** Rang du joueur sur la grille (0 : devant) : 2e sur 3, 4e sur 6. */
export function rangDepart(partants: number): number {
  return Math.floor(partants / 2);
}

/** Écarts de la grille, en mètres : d'un rang au suivant, et de pare-chocs à pare-chocs dans la même file. */
export const GRILLE_PELOTON = { rang: 2.6, file: 1.8, derriereJoueur: 5 } as const;

/**
 * La grille, dans l'ordre des rangs : l'avant du premier en `avant`, une file de chaque côté de la chaussée. Écrit les
 * places dans `s` et `offset` et rend de combien (m) tout a dû avancer (début d'une route ouverte), déjà compté.
 */
export function grillePeloton(rail: Rail, avant: number, corps: readonly CorpsGrille[], premierAGauche: boolean, garde: number, s: Float64Array, offset: Float64Array): number {
  const lim: [number, number] = [0, 0];
  let avance = 0;
  // Deux passes : la seconde pose tout à sa place une fois l'avance connue.
  for (let passe = 0; passe < 2; passe += 1) {
    let recul = 0;
    let plusLoin = Infinity;
    for (let k = 0; k < corps.length; k += 1) {
      const c = corps[k]!;
      if (k > 0) recul += GRILLE_PELOTON.rang;
      // Derrière celui de la même file ; derrière tout le monde là où la route est trop étroite pour deux.
      if (k > 1) recul = Math.max(recul, avant + avance - (s[k - 2]! - corps[k - 2]!.demiLongueur) + (k - 2 === rangDepart(corps.length) ? GRILLE_PELOTON.derriereJoueur : GRILLE_PELOTON.file));
      for (let essai = 0; essai < 2; essai += 1) {
        s[k] = avant + avance - recul - c.demiLongueur;
        limitesSurLaLongueur(rail, rail.loop ? replier(s[k]!, rail.length) : Math.max(0, s[k]!), c, lim);
        offset[k] = (k % 2 === 0) === premierAGauche ? Math.max(lim[1] - 0.35, (lim[0] + lim[1]) / 2) : Math.min(lim[0] + 0.35, (lim[0] + lim[1]) / 2);
        if (k === 0 || Math.abs(offset[k]! - offset[k - 1]!) >= c.demiLargeur + corps[k - 1]!.demiLargeur + garde) break;
        recul = avant + avance - (s[k - 1]! - corps[k - 1]!.demiLongueur) + GRILLE_PELOTON.file;
      }
      plusLoin = Math.min(plusLoin, s[k]!);
    }
    if (rail.loop || plusLoin >= 0 || passe > 0) break;
    avance = -plusLoin;
  }
  if (rail.loop) for (let k = 0; k < corps.length; k += 1) s[k] = replier(s[k]!, rail.length);
  return avance;
}

/** Écarts permis le long de la route pour un gabarit moyen (à droite, à gauche), tous les `n` pas égaux. */
interface Bords {
  droite: Float64Array;
  gauche: Float64Array;
}
const BORDS = { pas: 2, demiLongueur: 3, pente: 0.08 } as const;

/**
 * Les bords, adoucis : là où la chaussée perd un mètre d'un coup, ils se resserrent `pente` m par mètre avant et après.
 * Un véhicule qui les longe n'est jamais poussé de côté d'une image à l'autre.
 */
function creerBords(rail: Rail, kind: 'car' | 'bike', line: RacingLine | undefined): Bords {
  const n = Math.max(2, Math.ceil(rail.length / BORDS.pas));
  const pas = rail.length / n;
  const droite = new Float64Array(n + 1);
  const gauche = new Float64Array(n + 1);
  const corps: CorpsGrille = { demiLargeur: PILOT.halfWidth[kind], demiLongueur: BORDS.demiLongueur, kind };
  const lim: [number, number] = [0, 0];
  for (let i = 0; i <= n; i += 1) {
    limitesSurLaLongueur(rail, i * pas, corps, lim);
    droite[i] = line ? Math.max(lim[0], sampleLine(line.right, line, i * pas)) : lim[0];
    gauche[i] = line ? Math.min(lim[1], sampleLine(line.left, line, i * pas)) : lim[1];
  }
  const max = BORDS.pente * pas;
  // Dans un sens puis dans l'autre ; deux fois, pour que le début d'une boucle connaisse sa fin.
  for (let tour = 0; tour < (rail.loop ? 2 : 1); tour += 1) {
    for (let i = 0; i <= n; i += 1) {
      const p = i > 0 ? i - 1 : rail.loop ? n : 0;
      droite[i] = Math.max(droite[i]!, droite[p]! - max);
      gauche[i] = Math.min(gauche[i]!, gauche[p]! + max);
    }
    for (let i = n; i >= 0; i -= 1) {
      const p = i < n ? i + 1 : rail.loop ? 0 : n;
      droite[i] = Math.max(droite[i]!, droite[p]! - max);
      gauche[i] = Math.min(gauche[i]!, gauche[p]! + max);
    }
  }
  return { droite, gauche };
}

/** Écarts permis en `s` à un véhicule de `large` m de plus (en demi-largeur) que le gabarit moyen. */
function bordsIci(b: Bords, s: number, large: number, rail: Rail, out: [number, number]): void {
  const n = b.droite.length - 1;
  const x = Math.max(0, Math.min(n, (s / rail.length) * n));
  const i = Math.min(n - 1, Math.floor(x));
  const t = x - i;
  out[0] = b.droite[i]! * (1 - t) + b.droite[i + 1]! * t + large;
  out[1] = b.gauche[i]! * (1 - t) + b.gauche[i + 1]! * t - large;
  if (out[0] > out[1]) out[0] = out[1] = (out[0] + out[1]) / 2;
}

const replier = (s: number, longueur: number): number => ((s % longueur) + longueur) % longueur;

/** Un rival du peloton : un adversaire de duel, avec sa place dans le peloton. */
export class RivalEnCourse extends DuelEnCourse {
  readonly corps: Coureur = createCoureur();
  /** Rang sur la grille (0 : devant). */
  rang = 0;
  /** Mètres faits au-delà du bout d'une route ouverte, une fois arrivé. */
  sortie = 0;
  readonly gabarit: CorpsGrille = { demiLargeur: 0.95, demiLongueur: 2.2, kind: 'car' };
  surMesure: (() => void) | null = null;

  override mesurer(demiLargeur: number, demiLongueur: number): void {
    super.mesurer(demiLargeur, demiLongueur);
    this.corps.demiLargeur = this.gabarit.demiLargeur = demiLargeur;
    this.corps.demiLongueur = this.gabarit.demiLongueur = demiLongueur;
    this.surMesure?.();
  }
}

export class PelotonEnCourse {
  readonly rivaux: readonly RivalEnCourse[];
  readonly niveau: NiveauDuel;
  readonly partants: Partants;
  /** Place du joueur (1 : devant) et écart (s) avec celui de devant, ou de derrière quand il mène (`null` au ras de la ligne) ; `voisin` : qui. */
  place: number;
  ecart: number | null = null;
  voisin: RivalEnCourse | null = null;
  enPiste = false;
  /** Rivaux déjà arrivés. */
  arrives = 0;
  /** Appelé après chaque grille posée : la scène y repose la ligne de départ. */
  surGrille: ((ligne: number) => void) | null = null;
  readonly joueur: Coureur = createCoureur();
  /** Le joueur, puis les rivaux. */
  readonly coureurs: readonly Coureur[];
  private readonly rail: Rail;
  private readonly contact: ReglageContact;
  private readonly corpsGrille: CorpsGrille[];
  private readonly corpsJ: CorpsGrille = { demiLargeur: 0.95, demiLongueur: 2.2, kind: 'car' };
  private readonly sGrille: Float64Array;
  private readonly offsetGrille: Float64Array;
  private readonly limites: [number, number] = [0, 0];
  private pousse = 0;
  private readonly bords = new Map<'car' | 'bike', Bords>();
  private bordsJ: Bords | null = null;
  private depuis: { pilote: Pilot; etat: EtatDepart; s: number; offset: number; tours: number; aCourir: number } | null = null;

  constructor(plateau: readonly Engage[], rail: Rail, niveau: NiveauDuel, performance: PerformanceRoute, contact: ReglageContact = CONTACT_ADVERSAIRE) {
    this.rail = rail;
    this.niveau = niveau;
    this.contact = contact;
    this.partants = (plateau.length + 1) as Partants;
    this.place = rangDepart(this.partants) + 1;
    this.rivaux = plateau.map(({ adversaire, vehicule }, k) => {
      const { kind } = vehicule;
      const regle = { ...niveau, ...COURSE_PELOTON.niveaux[this.partants]?.[niveau.id] };
      const recul = 1 - COURSE_PELOTON.ecart * k;
      // Moins de moteur et un freinage plus tôt : l'écart se creuse aussi sur une route tout en virages.
      const sien: NiveauDuel = { ...regle, allure: regle.allure * recul, freinage: regle.freinage * recul, irregularite: k > 0 ? Math.max(niveau.irregularite, COURSE_PELOTON.irregularite) : niveau.irregularite };
      const rival = new RivalEnCourse(adversaire, vehicule, rail, sien, undefined, contact, performanceDansSaCaisse(performance, kind));
      rival.rang = k < rangDepart(this.partants) ? k : k + 1;
      rival.gabarit.kind = kind;
      rival.corps.demiLargeur = rival.gabarit.demiLargeur = PILOT.halfWidth[kind];
      rival.corps.demiLongueur = rival.gabarit.demiLongueur = PILOT.halfLength[kind];
      rival.surMesure = () => this.regriller();
      return rival;
    });
    this.coureurs = [this.joueur, ...this.rivaux.map((r) => r.corps)];
    this.corpsGrille = Array.from({ length: this.partants }, () => ({ demiLargeur: 0.95, demiLongueur: 2.2, kind: 'car' }));
    this.sGrille = new Float64Array(this.partants);
    this.offsetGrille = new Float64Array(this.partants);
  }

  get pret(): boolean {
    return this.rivaux.every((r) => r.pret);
  }

  /** Le modèle du joueur posé : la grille est refaite si les feux ne sont pas encore partis. */
  mesurerJoueur(demiLargeur: number, demiLongueur: number): void {
    this.corpsJ.demiLargeur = demiLargeur;
    this.corpsJ.demiLongueur = demiLongueur;
    this.regriller();
  }

  private regriller(): void {
    const d = this.depuis;
    if (d && tenuSurLaLigne(d.etat)) this.depart(d.pilote, this.corpsJ.kind, d.etat, d.s, d.offset, d.tours, d.aCourir);
  }

  /**
   * Nouveau départ, après celui du joueur (`etat`, armé en `sLigne`) : la grille, chacun à sa place, l'arrivée commune.
   * `aCourir` : mètres de la ligne à l'arrivée propre au départ, 0 sinon.
   */
  depart(pilote: Pilot, kind: 'car' | 'bike', etat: EtatDepart, sLigne: number, offsetLigne: number, tours: number, aCourir: number): void {
    const { rail } = this;
    this.enPiste = true;
    this.depuis = { pilote, etat, s: sLigne, offset: offsetLigne, tours, aCourir };
    this.corpsJ.kind = kind;
    this.bordsJ = null;
    const ligneDesRangs = rangDepart(this.partants);
    Object.assign(this.corpsGrille[ligneDesRangs]!, this.corpsJ);
    for (const r of this.rivaux) Object.assign(this.corpsGrille[r.rang]!, r.gabarit);
    // La file du joueur est du côté de sa trajectoire : au vert, il n'a personne à croiser pour la rejoindre.
    const avance = grillePeloton(rail, sLigne + this.corpsJ.demiLongueur, this.corpsGrille, offsetLigne > 0 === (ligneDesRangs % 2 === 0), this.contact.garde, this.sGrille, this.offsetGrille);
    const ligne = sLigne + avance;
    const reste = aCourir > 0 ? aCourir - avance : 0;
    const s = this.sGrille[ligneDesRangs]!;
    pilote.motion.s = s;
    pilote.motion.offset = this.offsetGrille[ligneDesRangs]!;
    etat.ligne = ligne;
    etat.aCourir = reste;
    etat.sPrec = s;
    etat.parcouru = devant(ligne, s, rail.length, rail.loop);
    this.pousse = 0;
    this.poser(this.joueur, s, pilote.motion.offset);
    this.joueur.demiLargeur = this.corpsJ.demiLargeur;
    this.joueur.demiLongueur = this.corpsJ.demiLongueur;
    this.arrives = 0;
    for (const r of this.rivaux) {
      const sr = this.sGrille[r.rang]!;
      // Sur sa trajectoire possible, et sur ce que la route permettra juste après : rien ne le recentre au vert.
      r.corps.s = sr;
      this.borner(r, 0);
      const or = Math.max(r.corps.loVu, Math.min(r.corps.hiVu, this.offsetGrille[r.rang]!));
      r.enPiste = true;
      r.sortie = r.cap = 0;
      r.offset = or;
      remettreAdversaire(r.pilote, sr, or);
      armerDuel(r.duel, sr, rail.loop, rail.loop ? tours : 1, devant(ligne, sr, rail.length, rail.loop), reste);
      this.poser(r.corps, sr, or);
    }
    this.classer();
    this.surGrille?.(ligne);
  }

  private poser(c: Coureur, s: number, offset: number): void {
    c.s = c.s0 = s;
    c.offset = c.offset0 = c.couloir = c.ligne = offset;
    c.vitesse = c.cote = c.depuis = c.coteACote = c.range = c.attend = 0;
    c.present = true;
    c.arrive = c.freine = c.frotte = false;
  }

  /** Aperçu, balade : personne n'est là. */
  retirer(): void {
    this.enPiste = false;
    this.depuis = null;
    for (const r of this.rivaux) r.enPiste = false;
  }

  setMeteo(meteo: Parameters<NonNullable<Pilot['setWeather']>>[0]): void {
    for (let i = 0; i < this.rivaux.length; i += 1) this.rivaux[i]!.pilote.pilot.setWeather(meteo);
  }

  /** Une image, après le pas du joueur et de son départ. `auto` : le pilote automatique tient le volant, on ne le pousse pas. */
  pas(dt: number, pilote: Pilot, etat: EtatDepart, auto = false): void {
    if (!this.enPiste) return;
    const { rail, rivaux, coureurs, joueur, contact } = this;
    const L = rail.length;
    const boucle = rail.loop;
    const pasT = Math.max(0, Number.isFinite(dt) ? dt : 0);
    if (tenuSurLaLigne(etat)) {
      for (let i = 0; i < rivaux.length; i += 1) pasAdversaire(rivaux[i]!.pilote, dt, true);
      return;
    }
    // Où chacun va, seul sur la route.
    const mj = pilote.motion;
    joueur.s0 = joueur.s;
    joueur.offset0 = joueur.offset;
    joueur.s = mj.s;
    const retour = contact.ecartParSeconde * pasT;
    this.pousse -= Math.max(-retour, Math.min(retour, this.pousse));
    this.bordsJ ??= this.bordsDe(this.corpsJ.kind);
    bordsIci(this.bordsJ, mj.s, this.corpsJ.demiLargeur - PILOT.halfWidth[this.corpsJ.kind], rail, this.limites);
    // Il peut être sur le trottoir : le contact ne l'en retire pas d'un coup.
    joueur.lo = auto ? mj.offset : Math.min(this.limites[0], mj.offset);
    joueur.hi = auto ? mj.offset : Math.max(this.limites[1], mj.offset);
    joueur.offset = Math.max(joueur.lo, Math.min(joueur.hi, mj.offset + this.pousse));
    joueur.vitesse = mj.reversing ? -mj.speed : mj.speed;
    joueur.arrive = etat.phase === 'arrive';
    for (let i = 0; i < rivaux.length; i += 1) {
      const r = rivaux[i]!;
      const c = r.corps;
      if (!c.present) {
        r.sortie += r.pilote.vitesse * pasT;
        continue;
      }
      const motion = pasAdversaire(r.pilote, dt, false);
      c.s0 = c.s;
      c.offset0 = c.offset;
      c.s = motion.s;
      c.vitesse = motion.speed;
      c.ligne = motion.offset;
      this.borner(r, motion.speed);
      if (motion.finished) {
        // Le bout d'une route ouverte : il en sort sur sa lancée.
        c.present = false;
        r.pilote.vitesse = Math.max(8, c.vitesse);
      }
    }
    // Chacun choisit son couloir d'après tous les autres, puis règle son allure sur ceux qui le bouchent.
    for (let i = 1; i < coureurs.length; i += 1) {
      const c = coureurs[i]!;
      if (!c.present) continue;
      const couloir = c.couloir;
      choisirCouloir(coureurs, i, contact.garde, pasT, L, boucle);
      seRanger(coureurs, i, pasT, L, boucle);
      const limite = vitesseDerriere(coureurs, i, L, boucle);
      c.freine = limite < c.vitesse - 0.3;
      // Tant qu'il n'est pas reparti, il attend encore.
      if (limite < c.vitesse + 1) c.attend += pasT;
      else if (c.vitesse > 2) c.attend = Math.max(0, c.attend - 2 * pasT);
      if (limite < c.vitesse) {
        const v = Math.max(limite, c.vitesse - PELOTON.freinFort * pasT);
        c.s = reculer(c.s, (c.vitesse - v) * pasT, L, boucle);
        c.vitesse = v;
      }
      glisserVers(c, couloir, pasT);
    }
    joueur.vitesse = Math.abs(joueur.vitesse);
    resoudreContacts(coureurs, contact, pasT, L, boucle);
    // Et voilà où il est vraiment.
    mj.s = joueur.s;
    this.pousse = joueur.offset - mj.offset;
    mj.offset = joueur.offset;
    mj.speed = Math.max(0, joueur.vitesse);
    this.arrives = 0;
    for (let i = 0; i < rivaux.length; i += 1) {
      const r = rivaux[i]!;
      const c = r.corps;
      const { motion } = r.pilote.pilot;
      if (c.present) {
        motion.s = c.s;
        motion.speed = c.vitesse;
        r.pilote.vitesse = c.vitesse;
        r.pilote.sAvant = c.s;
        // Son nez suit le chemin qu'il fait vraiment.
        r.cap += (Math.atan2(c.cote, Math.max(6, c.vitesse)) - (motion.travelYaw ?? 0) - r.cap) * Math.min(1, pasT / 0.12);
        r.offset = c.offset;
        if (c.freine) motion.braking = true;
      }
      pasDuel(r.duel, etat, dt, motion.s, rail, motion.finished);
      c.arrive = r.duel.adv.phase === 'arrive';
      if (c.arrive) this.arrives += 1;
    }
    this.classer(etat);
  }

  /** Les bords de la route pour une famille de véhicules, calculés une fois. */
  private bordsDe(kind: 'car' | 'bike'): Bords {
    let bords = this.bords.get(kind);
    if (!bords) this.bords.set(kind, (bords = creerBords(this.rail, kind, this.rivaux.find((r) => r.gabarit.kind === kind)?.pilote.pilot.line)));
    return bords;
  }

  /** Ce que la route permet au rival, ici et devant lui (elle peut se resserrer). */
  private borner(r: RivalEnCourse, vitesse: number): void {
    const c = r.corps;
    const { rail, limites } = this;
    const { kind } = r.gabarit;
    const bords = this.bordsDe(kind);
    const large = c.demiLargeur - PILOT.halfWidth[kind];
    bordsIci(bords, c.s, large, rail, limites);
    c.lo = c.loVu = limites[0];
    c.hi = c.hiVu = limites[1];
    for (let k = 1; k <= 3; k += 1) {
      const s = c.s + Math.max(5, vitesse * 0.6) * k;
      bordsIci(bords, rail.loop ? s % rail.length : Math.min(rail.length, s), large, rail, limites);
      c.loVu = Math.max(c.loVu, limites[0]);
      c.hiVu = Math.min(c.hiVu, limites[1]);
    }
    if (c.loVu > c.hiVu) c.loVu = c.hiVu = (c.loVu + c.hiVu) / 2;
  }

  /** Qui est où : la place du joueur, et l'écart avec celui de devant (de derrière quand il mène). */
  private classer(etat?: EtatDepart): void {
    let devantLui = 0;
    let voisin: RivalEnCourse | null = null;
    let meilleur = Infinity;
    const ici = etat?.parcouru ?? 0;
    for (let i = 0; i < this.rivaux.length; i += 1) {
      const r = this.rivaux[i]!;
      const { adv } = r.duel;
      // Le duel compte depuis la ligne : tant qu'on est derrière elle, c'est la distance signée qui dit qui mène.
      const avant = etat && r.duel.lance ? (adv.phase === 'arrive' || etat.phase === 'arrive' ? r.duel.position === 2 : adv.parcouru > ici) : r.rang < rangDepart(this.partants);
      if (avant) devantLui += 1;
      const d = Math.abs(adv.parcouru - ici);
      // Le plus proche devant passe avant tous ceux de derrière.
      const poids = avant ? d - 1e9 : d;
      if (poids < meilleur) {
        meilleur = poids;
        voisin = r;
      }
    }
    this.place = devantLui + 1;
    this.voisin = voisin;
    // Le temps d'écart se lit au passage d'un même point : pas avant que les deux aient passé le premier relevé.
    this.ecart = voisin && Math.min(ici, voisin.duel.adv.parcouru) > PAS_RELEVES ? voisin.duel.ecart : null;
  }

  /**
   * Le classement, une fois le joueur arrivé en `temps` s : ceux qui roulent encore finissent seuls, hors de l'image
   * (`FIN.max` s au plus : au-delà, à leur vitesse moyenne), et reprennent leur place sur la route.
   */
  classement(temps: number, joueur: Pick<LigneClassement, 'nom' | 'vehicule' | 'couleur'>): PlaceCourse {
    const lignes = this.rivaux.map((r) => ({ nom: r.adversaire.nom, vehicule: r.vehicule.name, couleur: r.adversaire.couleur, temps: this.tempsDe(r) }));
    const tout = [{ ...joueur, temps, joueur: true }, ...lignes].sort((a, b) => a.temps - b.temps);
    return { place: tout.findIndex((l) => 'joueur' in l) + 1, partants: this.partants, niveau: this.niveau.id, palier: this.niveau.gains, classement: tout };
  }

  private tempsDe(r: RivalEnCourse): number {
    const { adv } = r.duel;
    if (adv.phase === 'arrive') return adv.arrivee / 1000;
    const { motion } = r.pilote.pilot;
    const { s, offset, speed } = motion;
    const reserve = r.pilote.pilot.train.nosReserve;
    const fin: EtatDepart = { ...adv, tempsTours: adv.tempsTours.slice() };
    for (let t = 0; t < FIN.max && fin.phase !== 'arrive'; t += FIN.dt) {
      const m = pasAdversaire(r.pilote, FIN.dt, false);
      pasDepart(fin, FIN.dt, true, m.s, this.rail, m.finished);
    }
    const chrono = fin.phase === 'arrive' ? fin.arrivee : (fin.chrono * longueurSortie(fin, this.rail)) / Math.max(1, fin.parcouru);
    remettreAdversaire(r.pilote, s, offset);
    motion.speed = r.pilote.vitesse = speed;
    r.pilote.pilot.train.nosReserve = reserve;
    return chrono / 1000;
  }
}

/** La fin de course de ceux qui roulent encore : pas (s) et durée simulée au plus (s) : une soixantaine de millisecondes au pire sur le poste. */
const FIN = { dt: 0.1, max: 40 } as const;

/** La course à plusieurs en cours, pour l'interface et le son ; `null` hors course à plusieurs. */
export const livePeloton: { current: PelotonEnCourse | null } = { current: null };
