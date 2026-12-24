// Boîte de vitesses fictive de la sortie de nuit (§ 5.5, § 9 « Sur la route ») : régime du moteur
// d'après la vitesse, avec des rapports. Fonctions pures, sans allocation cachée (avec `out`),
// testées par tests/unit/drive-son-boite.test.ts et drive-compte-tours.test.ts ; les boîtes sont
// des données (src/data/boites.ts). Une seule vérité : le pilote (src/drive/pilote.ts) fait avancer
// la boîte à chaque sous-pas ; le compte-tours et le son du moteur lisent son régime et son rapport.
// Le régime rendu est celui du moteur réel ; `regimeJoue` le ramène à ce que les enregistrements
// savent jouer.

import type { BoiteSpec } from '../data/boites.ts';
import { DEPART_MAIN, NOS_MAIN, PASSAGE_MAIN, type NoteMain } from '../data/rodeo.ts';

export interface EtatBoite {
  /** Rapport engagé, de 1 au nombre de rapports. */
  rapport: number;
  /** Régime du moteur réel, en tr/min. */
  regime: number;
  /** Temps restant du passage de rapport en cours, en secondes (0 hors passage). */
  passage: number;
}

export interface EntreeBoite {
  vitesseKmh: number;
  /** Accélérateur, de 0 à 1 (en pilote automatique : déduit de l'accélération). */
  charge: number;
  /** Frein appuyé : l'accélérateur est relâché. */
  frein: boolean;
  /** Boîte à la main : aucun rapport ne monte tout seul (`monterALaMain`), et le moteur monte librement à l'arrêt, jusqu'au régulateur de départ. */
  manuelle?: boolean;
  /** Sans ce régulateur (`DriveInput.sansAide`). */
  sansAide?: boolean;
}

export interface SortieBoite extends EtatBoite {
  /** Charge à faire entendre, de 0 à 1 : nulle au frein, presque nulle pendant un passage. */
  charge: number;
}

/** Sous cette vitesse, en km/h, le véhicule est à l'arrêt : premier rapport, embrayage débrayé. */
export const VITESSE_ARRET = 1;
/** Charge pendant un passage de rapport : on lève le pied. */
export const CHARGE_PASSAGE = 0.1;
/** Marge contre le pompage : on ne monte un rapport que si le suivant tourne à 10 % au-dessus du rétrogradage. */
const MARGE_POMPAGE = 1.1;
/** Constante de temps du régime hors passage, en secondes. */
const TAU_REGIME = 0.08;

const unite = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

/** Rapprochement exponentiel de `cible`, de constante de temps `tau`, en `dt` secondes. */
export function suivre(valeur: number, cible: number, dt: number, tau: number): number {
  if (!(tau > 0) || !Number.isFinite(valeur)) return cible;
  if (!(dt > 0)) return valeur;
  return cible + (valeur - cible) * Math.exp(-dt / tau);
}

export function etatInitial(ralenti: number): EtatBoite {
  return { rapport: 1, regime: ralenti, passage: 0 };
}

/** Régime des roues sur un rapport, en tr/min : ce que ferait le moteur embrayé. */
export function regimeRoues(vitesseKmh: number, boite: BoiteSpec, rapport: number): number {
  const n = boite.kmhPar1000.length;
  const k = boite.kmhPar1000[Math.min(n, Math.max(1, rapport)) - 1] ?? 1;
  return (Math.max(0, vitesseKmh) / Math.max(0.1, k)) * 1000;
}

/**
 * Régime de passage au rapport supérieur : en croisière tôt, à plein gaz tard. La courbe est au carré
 * de la charge : sur un filet de gaz on passe tout près du régime de croisière (une moto qui tient
 * 50 km/h en ville ne reste pas en première à mi-régime), et le plein gaz garde son passage tardif.
 */
export function seuilPassage(boite: BoiteSpec, charge: number): number {
  const c = unite(charge);
  return boite.passageCroisiere + (boite.passagePleinGaz - boite.passageCroisiere) * c * c;
}

/**
 * Avance la boîte de `dt` secondes : choix du rapport (monte selon la charge, rétrograde sous le
 * seuil), passage qui fait tomber la charge et rejoindre au régime le rapport suivant, embrayage qui
 * patine au départ, ralenti à l'arrêt, rupteur.
 */
export function pasBoite(etat: EtatBoite, entree: EntreeBoite, boite: BoiteSpec, ralenti: number, dt: number, out?: SortieBoite): SortieBoite {
  const r = out ?? { rapport: 1, regime: ralenti, passage: 0, charge: 0 };
  const rendre = (rapport: number, regime: number, passage: number, charge: number): SortieBoite => {
    r.rapport = rapport;
    r.regime = regime;
    r.passage = passage;
    r.charge = charge;
    return r;
  };
  const n = Math.max(1, boite.kmhPar1000.length);
  const v = Math.max(0, Number.isFinite(entree.vitesseKmh) ? entree.vitesseKmh : 0);
  const charge = entree.frein ? 0 : unite(entree.charge);
  const pas = Math.min(0.5, Math.max(0, Number.isFinite(dt) ? dt : 0));
  let rapport = Math.min(n, Math.max(1, Math.round(etat.rapport) || 1));
  let passage = Math.max(0, etat.passage);
  const regime = Number.isFinite(etat.regime) ? etat.regime : ralenti;

  // À l'arrêt : premier rapport, débrayé ; un coup d'accélérateur fait monter un peu le régime.
  if (v < VITESSE_ARRET) {
    if (entree.manuelle) {
      const D = DEPART_MAIN;
      const vise = ralenti + (boite.rupteur - ralenti) * charge;
      if (entree.sansAide) return rendre(1, suivre(regime, vise, pas, D.reponseSansAide), 0, charge);
      const plafond = cibleDepart(boite) + D.regulateur * (boite.rupteur - boite.ralenti);
      return rendre(1, suivre(regime, Math.min(plafond, vise), pas, D.reponse), 0, charge);
    }
    const cible = ralenti + (Math.max(ralenti, boite.embrayage) - ralenti) * charge * 0.5;
    return rendre(1, suivre(regime, cible, pas, 0.15), 0, charge);
  }

  // Passage en cours : la charge tombe, le régime rejoint celui du nouveau rapport.
  if (passage > 0) {
    passage = Math.max(0, passage - pas);
    const cible = Math.min(boite.rupteur, Math.max(ralenti, regimeRoues(v, boite, rapport)));
    return rendre(rapport, suivre(regime, cible, pas, boite.dureePassage / 3), passage, Math.min(charge, CHARGE_PASSAGE));
  }

  // Choix du rapport.
  if (
    !entree.manuelle &&
    rapport < n &&
    regimeRoues(v, boite, rapport) >= seuilPassage(boite, charge) &&
    regimeRoues(v, boite, rapport + 1) >= boite.retrograde * MARGE_POMPAGE
  ) {
    // Le passage commence : le régime reste en haut cet instant, la charge tombe.
    return rendre(rapport + 1, regime, boite.dureePassage, Math.min(charge, CHARGE_PASSAGE));
  }
  if (rapport > 1 && regimeRoues(v, boite, rapport) < boite.retrograde) {
    rapport -= 1;
    passage = boite.dureePassage * 0.6;
  }

  // Embrayé : le régime suit les roues, sans tomber sous le ralenti ; au départ, l'embrayage patine.
  const roues = regimeRoues(v, boite, rapport);
  let cible = Math.max(ralenti, roues);
  if (rapport === 1 && roues < boite.embrayage) cible = Math.max(cible, ralenti + (boite.embrayage - ralenti) * charge);
  cible = Math.min(boite.rupteur, cible);
  return rendre(rapport, suivre(regime, cible, pas, passage > 0 ? boite.dureePassage / 3 : TAU_REGIME), passage, charge);
}

/** Le bon régime (tr/min) et les bornes de ses deux fenêtres ; hors de `correct`, c'est raté. */
export interface FenetreRegime {
  cible: number;
  parfait: readonly [number, number];
  correct: readonly [number, number];
}

/** Où passer à la main : autour du passage à plein gaz de la boîte, sans jamais aller jusqu'au rupteur. */
export function fenetrePassage(boite: BoiteSpec, { tot, tard }: Pick<typeof PASSAGE_MAIN, 'tot' | 'tard'> | typeof PASSAGE_MAIN.premier = PASSAGE_MAIN): FenetreRegime {
  const cible = boite.passagePleinGaz;
  const reste = boite.rupteur - cible;
  const bornes = (note: 'parfait' | 'correct') => [cible - tot[note] * boite.rupteur, cible + Math.min(tot[note] * boite.rupteur, tard[note] * reste)] as const;
  return { cible, parfait: bornes('parfait'), correct: bornes('correct') };
}

/** Où quitter la première : assez tôt pour que le pouce ait `duree` s, quand le moteur y prend `montee` tr/min par seconde, mais jamais si tôt que la boîte redescende. */
export function fenetrePremiere(boite: BoiteSpec, montee: number): FenetreRegime {
  const { cible, parfait, correct } = fenetrePassage(boite, PASSAGE_MAIN.premier);
  const plancher = (boite.retrograde * MARGE_POMPAGE * boite.kmhPar1000[1]!) / boite.kmhPar1000[0]!;
  const debut = Math.min(parfait[0], Math.max(plancher, correct[1] - PASSAGE_MAIN.premier.duree * montee));
  return { cible, parfait: [debut, parfait[1]], correct: [Math.min(correct[0], Math.max(plancher, debut - (parfait[0] - correct[0]))), correct[1]] };
}

/** La fenêtre où quitter ce rapport à la main : celle de la première est plus large. */
export function passageDuRapport(main: { readonly premier: FenetreRegime; readonly passage: FenetreRegime }, rapport: number): FenetreRegime {
  return rapport === 1 ? main.premier : main.passage;
}

function cibleDepart(boite: BoiteSpec): number {
  return boite.embrayage + DEPART_MAIN.cible * (boite.passagePleinGaz - boite.embrayage);
}

/** Régime à avoir au feu vert, à la main. */
export function fenetreDepart(boite: BoiteSpec): FenetreRegime {
  const D = DEPART_MAIN;
  const cible = cibleDepart(boite);
  const plage = boite.rupteur - boite.ralenti;
  return { cible, parfait: [cible - D.parfait * plage, cible + D.parfait * plage], correct: [cible - D.correct * plage, cible + D.correct * plage] };
}

/** Où envoyer le NOS à la main : le moteur remonté de sa chute en deuxième, avant le passage suivant. */
export function fenetreNos(boite: BoiteSpec): FenetreRegime {
  const N = NOS_MAIN;
  const chute = regimeRoues(boite.kmhPar1000[0]! * (boite.passagePleinGaz / 1000), boite, 2);
  const plage = boite.passagePleinGaz - chute;
  const cible = chute + N.cible * plage;
  return { cible, parfait: [cible - N.parfait * plage, cible + N.parfait * plage], correct: [cible - N.correct * plage, cible + N.correct * plage] };
}

export function noteRegime(regime: number, fenetre: FenetreRegime): NoteMain {
  const dans = (bornes: readonly [number, number]) => regime >= bornes[0] && regime <= bornes[1];
  return dans(fenetre.parfait) ? 'parfait' : dans(fenetre.correct) ? 'correct' : 'rate';
}

/** Engage le rapport suivant à la main, avec la durée que vaut le régime. `null` : rien à engager (dernier rapport, passage en cours, arrêt). */
export function monterALaMain(etat: EtatBoite, boite: BoiteSpec, fenetre: FenetreRegime, vitesseKmh: number): NoteMain | null {
  if (etat.passage > 0 || etat.rapport >= boite.kmhPar1000.length || !(vitesseKmh >= VITESSE_ARRET)) return null;
  const note = noteRegime(etat.regime, fenetre);
  etat.rapport += 1;
  etat.passage = boite.dureePassage * PASSAGE_MAIN.facteur[note] + PASSAGE_MAIN.retard[note];
  return note;
}

/** Part de la poussée qui reste passé le bon régime, à la main : 1 jusque-là, 0 au rupteur. */
export function essoufflement(regimeDesRoues: number, boite: BoiteSpec): number {
  const x = (regimeDesRoues - boite.passagePleinGaz) / Math.max(1, boite.rupteur - boite.passagePleinGaz);
  return 1 - Math.min(1, Math.max(0, x)) ** PASSAGE_MAIN.essoufflement;
}

/** Zones du compte-tours, en tr/min : début du vert, de l'orange (il est temps de passer), du rouge ; fin du cadran. */
export interface ZonesCadran {
  vert: number;
  orange: number;
  rouge: number;
  max: number;
}

/**
 * Zones du cadran d'après la boîte : vert du rétrogradage jusqu'un peu avant le passage à plein gaz
 * (la plage utile), orange jusqu'au passage (le témoin s'allume, la boîte passe au bout), rouge du
 * passage au rupteur ; le cadran finit un peu au-delà du rupteur.
 */
export function zonesCadran(boite: BoiteSpec): ZonesCadran {
  const orange = boite.passagePleinGaz - 0.22 * (boite.passagePleinGaz - boite.retrograde);
  const rouge = boite.passagePleinGaz + 0.35 * (boite.rupteur - boite.passagePleinGaz);
  const pas = boite.rupteur > 9000 ? 2000 : 1000;
  return { vert: boite.retrograde, orange, rouge, max: Math.ceil((boite.rupteur * 1.04) / pas) * pas };
}

/** Zone du cadran où se trouve un régime. */
export function zoneDe(regime: number, zones: ZonesCadran): 'bas' | 'vert' | 'orange' | 'rouge' {
  if (regime >= zones.rouge) return 'rouge';
  if (regime >= zones.orange) return 'orange';
  if (regime >= zones.vert) return 'vert';
  return 'bas';
}

/**
 * Régime à faire jouer aux enregistrements : le régime réel tel quel s'il tient dans la plage que
 * les boucles savent jouer ; sinon, la plage du moteur réel (ralenti → rupteur) est ramenée sur
 * celle des sons, pour que montées et passages restent audibles.
 */
export function regimeJoue(reel: number, ralenti: number, rupteur: number, plage: { min: number; max: number } | null): number {
  if (!plage) return reel;
  const r = Number.isFinite(reel) ? reel : ralenti;
  if (rupteur <= plage.max) return Math.min(plage.max, Math.max(plage.min, r));
  const t = (r - ralenti) / Math.max(1, rupteur - ralenti);
  return plage.min + Math.min(1, Math.max(0, t)) * (plage.max - plage.min);
}
