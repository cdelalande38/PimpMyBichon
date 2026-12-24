// Ce que dit le compteur du drift (src/ui/drive/DriftCompteur.tsx) d'après le score (src/jeu/drift.ts) et l'angle de la
// caisse. Pur ; les seuils viennent de `DRIFT` et `SURVIRAGE` (src/data/adherence.ts) et de `POINTS_DRIFT`.

import { DRIFT, SURVIRAGE } from '../../data/adherence.ts';
import type { RetourDrift } from '../../data/bruitages.ts';
import { MEDAILLES_DRIFT, POINTS_DRIFT } from '../../data/drift.ts';
import type { Medaille } from '../../jeu/contrat.ts';
import type { EtatDrift } from '../../jeu/drift.ts';

/**
 * Jauge d'angle (rad) : son bout, le tête-à-queue ; `perdu`, où l'arrière ne se rattrape plus tout seul ; le début du
 * rouge, avant (d'un tiers de ce qui sépare les deux). Une moto est bornée et ne part jamais en toupie : pas de rouge.
 */
export const JAUGES = {
  car: { bout: SURVIRAGE.teteAQueue, perdu: DRIFT.lache, rouge: DRIFT.lache - (SURVIRAGE.teteAQueue - DRIFT.lache) / 3 },
  bike: { bout: SURVIRAGE.moto.max, perdu: Infinity, rouge: Infinity },
} as const;

/**
 * Avance de l'alerte (s) : le temps de la lire et de contre-braquer. Sur l'angle seul, elle précédait la perte de 0,1 s,
 * trop tard pour s'en servir ; une conduite simulée qui réagit en 0,3 s évite ainsi 5 têtes-à-queue sur 6 au sec.
 */
const AVANCE = 0.35;

export type ZoneAngle = 'droit' | 'bon' | 'rouge';

/** Zone de l'angle (rad), qui tourne à `vitesse` (rad/s) ; `avant` : la zone de l'image d'avant (le rouge ne clignote pas). */
export function zoneAngle(angle: number, vitesse: number, jauge: (typeof JAUGES)[keyof typeof JAUGES], avant: ZoneAngle): ZoneAngle {
  const a = Math.abs(angle);
  if (a < POINTS_DRIFT.angleMin) return 'droit';
  const bientot = a + Math.sign(angle) * vitesse * AVANCE;
  return a >= jauge.rouge || bientot >= jauge.perdu * (avant === 'rouge' ? 0.8 : 1) ? 'rouge' : 'bon';
}

/** La ligne sous les points, du plus pressé au moins : se redresser, payé plein tarif, pneus cuits, enchaîner, hors virage. */
export type SigneDrift = '' | 'redresse' | 'plein' | 'cuit' | 'enchaine' | 'hors';

export function signeDrift(e: Pick<EtatDrift, 'cote' | 'mult' | 'depuis' | 'virage' | 'chauffe'>, zone: ZoneAngle): SigneDrift {
  if (e.cote !== 0 && zone === 'rouge') return 'redresse';
  if (e.cote !== 0 && e.virage) return 'plein';
  if (e.cote !== 0 && e.chauffe > POINTS_DRIFT.pneus.cuits) return 'cuit';
  if (e.mult > 1 && e.depuis <= POINTS_DRIFT.enchainement) return 'enchaine';
  return e.cote !== 0 ? 'hors' : '';
}

/** Sa barre, de 0 à 1 : le temps qui reste pour enchaîner, sinon l'avancement vers le prochain cran. */
export function barreDrift(e: Pick<EtatDrift, 'depuis' | 'progres'>, signe: SigneDrift): number {
  if (signe === 'redresse' || signe === 'cuit') return 1;
  return signe === 'enchaine' ? 1 - e.depuis / POINTS_DRIFT.enchainement : e.progres;
}

/** Au bout de la ligne : le cran que la barre remplit (« puis ×3 »), le multiplicateur du drift à enchaîner, ou le remède des pneus cuits. */
export function suiteDrift(e: Pick<EtatDrift, 'mult'>, signe: SigneDrift): string {
  if (signe === 'enchaine') return `×${e.mult}`;
  if (signe === 'cuit') return 'va droit';
  if (signe !== 'plein' && signe !== 'hors') return '';
  return e.mult < POINTS_DRIFT.multMax ? `puis ×${e.mult + 1}` : 'max';
}

/** Ce qui vient d'arriver depuis l'image d'avant (`fins`, `mult`) ; une seule annonce, la plus forte. */
export function retourDrift(fins: number, mult: number, e: Pick<EtatDrift, 'fins' | 'mult' | 'dernier'>): RetourDrift | null {
  const fini = e.fins > fins;
  if (fini && e.dernier <= -POINTS_DRIFT.affichage) return 'perdu';
  if (e.mult > mult) return 'cran';
  return fini && e.dernier >= POINTS_DRIFT.affichage ? 'compte' : null;
}

const POUR: Readonly<Record<Medaille, string>> = { or: 'l’or', argent: 'l’argent', bronze: 'le bronze' };

/** « Encore 560 pour l’argent » : la prochaine médaille au-dessus du score. */
export function versMedaille(total: number, paliers: Readonly<Record<Medaille, number>>): string {
  const prochaine = MEDAILLES_DRIFT.findLast((m) => total < paliers[m.id]);
  return prochaine ? `Encore ${(paliers[prochaine.id] - total).toLocaleString('fr-FR')} pour ${POUR[prochaine.id]}` : 'L’or est à toi !';
}
