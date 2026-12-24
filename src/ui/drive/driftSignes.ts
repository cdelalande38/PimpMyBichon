// Ce que dit le compteur du drift (src/ui/drive/DriftCompteur.tsx) d'après le score (src/jeu/drift.ts) et l'angle de la
// caisse. Pur ; les seuils viennent de `DRIFT` et `SURVIRAGE` (src/data/adherence.ts) et de `POINTS_DRIFT`.

import { DRIFT, SURVIRAGE } from '../../data/adherence.ts';
import type { RetourDrift } from '../../data/bruitages.ts';
import { POINTS_DRIFT } from '../../data/drift.ts';
import type { Medaille } from '../../jeu/contrat.ts';
import type { EtatDrift } from '../../jeu/drift.ts';

/** Bout de la jauge d'angle (rad) : l'angle le plus fort, borné en voiture comme à moto (retour du 24 décembre 2026). */
export const JAUGES = { car: DRIFT.assiste, bike: SURVIRAGE.moto.max } as const;

/** La ligne sous les points, du plus pressé au moins : payé plein tarif, pneus cuits, enchaîner, hors virage. */
export type SigneDrift = '' | 'plein' | 'cuit' | 'enchaine' | 'hors';

export function signeDrift(e: Pick<EtatDrift, 'cote' | 'mult' | 'depuis' | 'virage' | 'chauffe'>): SigneDrift {
  if (e.cote !== 0 && e.virage) return 'plein';
  if (e.cote !== 0 && e.chauffe > POINTS_DRIFT.pneus.cuits) return 'cuit';
  if (e.mult > 1 && e.depuis <= POINTS_DRIFT.enchainement) return 'enchaine';
  return e.cote !== 0 ? 'hors' : '';
}

/** Sa barre, de 0 à 1 : le temps qui reste pour enchaîner, sinon l'avancement vers le prochain cran. */
export function barreDrift(e: Pick<EtatDrift, 'depuis' | 'progres'>, signe: SigneDrift): number {
  if (signe === 'cuit') return 1;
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
  const prochaine = (['bronze', 'argent', 'or'] as const).find((id) => total < paliers[id]);
  return prochaine ? `Encore ${(paliers[prochaine] - total).toLocaleString('fr-FR')} pour ${POUR[prochaine]}` : 'L’or est à toi !';
}
