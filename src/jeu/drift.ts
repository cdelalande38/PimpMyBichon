// Le score des drifts (format « Drift », règles dans src/data/drift.ts) : un cœur pur, sans allocation, avancé
// à chaque image par le suivi de la course (src/drive/course.ts) d'après la dérive de la caisse
// (`DriveMotion.drift`), la vitesse et le contact avec le bord. Lu par l'affichage du drift en cours
// (src/ui/drive/DriftCompteur.tsx) et, à l'arrivée, par l'écran de fin (`StatsDrift` du contrat du jeu).

import { POINTS_DRIFT } from '../data/drift.ts';
import type { Rail } from '../drive/contrat.ts';
import { createPose } from '../drive/rail.ts';
import type { Virages } from '../drive/virages.ts';
import type { StatsDrift } from './contrat.ts';

/** Où un drift est payé plein tarif : une case tous les `zone.pas` m ; 1 à gauche, 2 à droite, 3 les deux, 0 en ligne. */
export type ZonesDrift = Uint8Array;

/**
 * Les zones payées d'un parcours, une fois au départ de la course : dans chaque virage, là où la route serre vraiment
 * (un virage de `trouverVirages` peut porter 200 m presque droits), plus l'entrée et la sortie.
 */
export function zonesDrift(rail: Rail, virages: Virages): ZonesDrift {
  const { pas, marge, rayonMax } = POINTS_DRIFT.zone;
  const n = Math.max(1, Math.ceil(rail.length / pas));
  const zones = new Uint8Array(n);
  const pose = createPose();
  for (const v of virages.liste) {
    for (let s = v.debut; s <= v.fin; s += pas) {
      if (v.sens * rail.poseAt(s, pose).curvature * rayonMax < 1) continue;
      for (let d = -marge; d <= marge; d += pas) {
        const i = Math.floor((s + d) / pas);
        const k = rail.loop ? (i + n) % n : i;
        if (k >= 0 && k < n) zones[k] = zones[k]! | (v.sens > 0 ? 1 : 2);
      }
    }
  }
  return zones;
}

/** Côtés payés plein tarif à l'abscisse `s` (sans zones, aucun). */
export function cotesPayes(zones: ZonesDrift | null, s: number): number {
  return zones?.[Math.floor(s / POINTS_DRIFT.zone.pas)] ?? 0;
}

export interface EtatDrift {
  /** Drift en cours : côté de la caisse (1 à gauche, −1 à droite), 0 aucun. */
  cote: number;
  /** Points du drift en cours, avant le multiplicateur (ramenés au cran du moment quand il change). */
  points: number;
  /** Durée du drift en cours (s). */
  duree: number;
  /** Temps passé droit pendant le drift en cours (s). */
  droit: number;
  /** Multiplicateur du drift en cours, ou du prochain s'il vient à temps. */
  mult: number;
  /** Temps depuis le dernier instant payé plein tarif, ou le bord (s) ; Infinity : aucun, ou la chaîne est rompue. */
  depuis: number;
  total: number;
  meilleur: number;
  plusLong: number;
  nombre: number;
  multMax: number;
  /** Dernier drift fini : ses points (multiplicateur compris) ; négatif, les points perdus. */
  dernier: number;
  /** Drifts finis ou perdus depuis le départ (l'affichage voit qu'un vient de finir). */
  fins: number;
  /** Contact avec le bord, cumulé (s, jusqu'à `bordMax`) : monte au contact, redescend deux fois moins vite dégagé ; au-delà de `frole`, plus rien ne se paie. */
  bord: number;
  /** Le drift est payé plein tarif en ce moment : la route tourne de son côté. */
  virage: boolean;
  /** Avancement vers le prochain cran du multiplicateur pendant le drift en cours (0 à 1 ; 1 au plafond). */
  progres: number;
  /** Côté du dernier drift fini qui a été payé plein tarif, tant que la chaîne vit (0 : aucun) : l'autre côté, c'est le virage d'après. */
  avant: number;
  /** Le drift en cours a été payé plein tarif. */
  paye: boolean;
  /** Pneus (s de glisse hors virage, jusqu'à `pneus.max`) : cuits au-delà de `pneus.cuits`, ils ne marquent plus tant qu'ils n'ont pas refroidi. */
  chauffe: number;
  /** Le drift en cours vient d'un virage de l'autre côté : son premier appui se paie sans attendre. */
  libre: boolean;
}

export function createEtatDrift(): EtatDrift {
  return { cote: 0, points: 0, duree: 0, droit: 0, mult: 1, depuis: Infinity, total: 0, meilleur: 0, plusLong: 0, nombre: 0, multMax: 1, dernier: 0, fins: 0, bord: 0, virage: false, progres: 0, avant: 0, paye: false, chauffe: 0, libre: false };
}

export function remettreDrift(e: EtatDrift): EtatDrift {
  e.cote = 0;
  e.points = 0;
  e.duree = 0;
  e.droit = 0;
  e.mult = 1;
  e.depuis = Infinity;
  e.total = 0;
  e.meilleur = 0;
  e.plusLong = 0;
  e.nombre = 0;
  e.multMax = 1;
  e.dernier = 0;
  e.fins = 0;
  e.bord = 0;
  e.virage = false;
  e.progres = 0;
  e.avant = 0;
  e.paye = false;
  e.chauffe = 0;
  e.libre = false;
  return e;
}

/**
 * Points par seconde d'un drift à cet angle (rad, valeur absolue) et à cette vitesse (m/s), comptée au-delà de
 * `vitesseMin` : en simple proportion, un virage pris au pas rapportait autant qu'à fond (il dure plus longtemps).
 */
export function pointsParSeconde(angle: number, vitesse: number): number {
  const P = POINTS_DRIFT;
  const v = Math.max(0, Math.min(vitesse, P.vitesseMax) - P.vitesseMin) / (P.vitesseRef - P.vitesseMin);
  return P.parSeconde * (Math.min(Math.abs(angle), P.angleMax) / P.angleRef) * v;
}

/** Points du drift en cours, multiplicateur compris. */
export function pointsEnCours(e: EtatDrift): number {
  return Math.round(e.points * e.mult);
}

/** Nouveau multiplicateur : il vaut pour les points à venir, ceux du drift en cours gardent leur valeur. */
function changerMult(e: EtatDrift, mult: number): void {
  e.points *= e.mult / mult;
  e.mult = mult;
}

function fermer(e: EtatDrift): void {
  if (e.paye) e.avant = e.cote;
  e.paye = false;
  e.cote = 0;
  e.virage = false;
  e.progres = 0;
}

/** Le drift en cours est fini : compté (assez long) ; s'il était bon, le multiplicateur monte pour le suivant. */
export function compterDrift(e: EtatDrift): void {
  if (e.cote === 0) return;
  const P = POINTS_DRIFT;
  // La durée en travers : sans le temps passé droit à la fin.
  const duree = e.duree - e.droit;
  const bon = e.progres >= P.bon;
  fermer(e);
  if (duree < P.dureeMin) return;
  const valeur = pointsEnCours(e);
  e.total += valeur;
  e.meilleur = Math.max(e.meilleur, valeur);
  e.plusLong = Math.max(e.plusLong, duree);
  e.nombre += 1;
  e.multMax = Math.max(e.multMax, e.mult);
  e.dernier = valeur;
  e.fins += 1;
  if (bon) e.mult = Math.min(P.multMax, e.mult + 1);
}

/** Vrai choc (la chaîne baisse de `bordCrans` crans) ou tête-à-queue (elle repart à 1) : le drift en cours est perdu. */
export function perdreDrift(e: EtatDrift, toupie: boolean): void {
  if (e.cote === 0) return;
  e.dernier = -pointsEnCours(e);
  e.fins += 1;
  e.points = 0;
  fermer(e);
  e.mult = toupie ? 1 : Math.max(1, e.mult - POINTS_DRIFT.bordCrans);
  e.depuis = toupie ? Infinity : 0;
}

/**
 * Un pas de `dt` s : dérive de la caisse `angle` (rad, positive à gauche), vitesse (m/s), bord touché
 * (`contact` ≠ 0), côtés payés ici (`cotesPayes`), impulsion en cours (`DriveMotion.elan`), vrai choc contre le bord
 * (`DriveMotion.choc`). Rien d'alloué.
 */
export function pasDrift(e: EtatDrift, dt: number, angle: number, vitesse: number, contact: number, payes: number, elan: number, choc = false): EtatDrift {
  const P = POINTS_DRIFT;
  if (!(Number.isFinite(dt) && dt > 0)) return e;
  const a = Number.isFinite(angle) ? angle : 0;
  const v = Number.isFinite(vitesse) ? vitesse : 0;
  const touche = contact !== 0 && Number.isFinite(contact);
  const toupie = Math.abs(a) > P.toupie;
  e.bord = touche ? Math.min(P.bordMax, e.bord + dt) : Math.max(0, e.bord - dt / 2);
  if (choc) e.bord = P.bordMax;
  // Seul un vrai choc, ou la toupie, perd le drift (retour du 23 décembre 2026 : « dès qu'on frôle les bords ça casse le drift »).
  if (e.cote !== 0 && (toupie || choc)) {
    perdreDrift(e, toupie);
    return e;
  }
  // Un frôlement paie comme le reste ; appuyé au mur au-delà de `frole` s, plus rien ne se paie, et le drift finit compté.
  // Un nouveau drift attend que le contact soit oublié (`bord` à 0) : relancé aussitôt, le compteur clignotait tout le
  // long d'un trottoir (retour du 19 novembre 2026).
  const glisse = Math.abs(a) >= P.angleMin && v >= P.vitesseMin && !toupie && (e.cote !== 0 ? e.bord < P.frole : e.bord === 0);
  const cote = a > 0 ? 1 : -1;
  // Changement de côté sans se remettre droit : le drift compte, le suivant s'enchaîne aussitôt.
  if (glisse && e.cote !== 0 && cote !== e.cote) compterDrift(e);
  // Relancer une glisse déjà partie (marteler DRIFT) ne paie pas. Sauf d'un virage à l'autre d'un S : le doigt levé puis
  // reposé de l'autre côté ne coûte rien, le temps de cette impulsion.
  if (e.cote === 0) e.libre = e.avant === -cote;
  if (elan === 0) e.libre = false;
  const impulsion = e.libre ? 0 : elan;
  // Traîner la glisse d'un virage à l'autre cuit les pneus : le virage ne paie plus. Rouler droit les refroidit vite, le virage peu.
  const { pneus } = P;
  if (Math.abs(a) < P.angleMin) e.chauffe = Math.max(0, e.chauffe - pneus.droit * dt);
  else if (payes !== 0) e.chauffe = Math.max(0, e.chauffe - pneus.virage * dt);
  else e.chauffe = Math.min(pneus.max, e.chauffe + dt);
  e.virage = glisse && e.chauffe <= pneus.cuits && impulsion !== 2 && (payes & (cote > 0 ? 1 : 2)) !== 0;
  // La chaîne ne vit que des virages : en ligne droite elle s'éteint, même en travers.
  e.depuis = e.virage ? 0 : e.depuis + dt;
  if (e.depuis > P.enchainement) {
    changerMult(e, 1);
    e.progres = 0;
    e.avant = 0;
    e.depuis = Infinity;
  }
  if (e.cote === 0) {
    if (!glisse) return e;
    e.cote = cote;
    e.points = 0;
    e.duree = 0;
    e.droit = 0;
  }
  e.duree += dt;
  if (!glisse) {
    e.droit += dt;
    if (e.droit >= P.tolerance) compterDrift(e);
    return e;
  }
  e.droit = 0;
  const debit = pointsParSeconde(a, v);
  e.points += debit * dt * (e.virage ? 1 : P.horsVirage);
  // Tenir paie : un cran de plus chaque fois que la jauge est pleine. Une impulsion n'est pas encore tenir ; relancer la vide.
  if (e.virage) e.paye = true;
  if (impulsion === 2) e.progres = 0;
  else if (e.virage && impulsion === 0) e.progres += (dt / P.cran) * Math.min(1, debit / P.franc);
  if (e.progres >= 1 && e.mult < P.multMax) {
    changerMult(e, e.mult + 1);
    e.progres -= 1;
  }
  if (e.mult === P.multMax) e.progres = 1;
  return e;
}

/** À l'arrivée : le drift en cours compte, puis le bilan (une seule allocation). */
export function bilanDrift(e: EtatDrift): StatsDrift {
  compterDrift(e);
  return { score: e.total, meilleur: e.meilleur, plusLong: Math.round(e.plusLong * 10) / 10, nombre: e.nombre, multMax: e.multMax };
}
