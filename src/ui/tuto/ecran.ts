// Sur quel écran est-on ? Fonctions pures (testées sans navigateur) : la route des panneaux, la vue,
// le dock. Le branchement sur les stores vit dans Tutos.tsx, sans toucher aux écrans eux-mêmes.

import type { Route } from '../../app/router.ts';
import type { EcranKey } from '../../data/tutos.ts';
import type { EntryId } from '../../data/dockMenu.ts';
import type { MenuLevel } from '../../state/dock.ts';
import type { ViewMode } from '../../state/view.ts';

export interface EcranFaits {
  route: Route;
  vue: ViewMode;
  dock: { closed: boolean; entry: EntryId; menu: MenuLevel };
  /** Étape de « Jouer » qui a son tutoriel à elle (la carrière, les pilotes d'une course ou d'un duel, les sections d'un drift). */
  jouer?: 'carriere' | 'course' | 'duel' | 'drift';
  /** La sortie se court en rodéo : ses commandes ont leur tutoriel. */
  rodeo?: boolean;
}

/** Écran courant ; `null` : un écran sans tutoriel prévu (lien de build reçu, carnet de commandes…). */
export function ecranCourant({ route, vue, dock, jouer, rodeo }: EcranFaits): EcranKey | null {
  switch (route.name) {
    case 'photo':
      return 'photo';
    case 'sortie':
      return rodeo ? 'sortie:rodeo' : 'sortie';
    case 'radio':
    case 'reglages':
    case 'capot':
      return `panneau:${route.name}`;
    case 'garage':
      break;
    default:
      return null;
  }
  // L'entrée « Intérieur » du dock fait entrer dans la vue intérieure : son tutoriel passe avant.
  const contenu = !dock.closed && dock.menu === 'contenu';
  if (vue === 'interieur' && !(contenu && dock.entry === 'interieur')) return 'vue:interieur';
  // Menu fermé ou à sa grille : l'accueil, qui explique le menu.
  if (!contenu) return 'accueil';
  return dock.entry === 'sortie' && jouer ? `jouer:${jouer}` : `entree:${dock.entry}`;
}

/** Les écrans du garage (pas un panneau ni la photo) : l'accueil s'y propose en premier. */
export function ecranDuGarage(ecran: EcranKey | null): boolean {
  return ecran === 'accueil' || ecran === 'vue:interieur' || (ecran?.startsWith('entree:') ?? false);
}

/** Paramètre d'adresse qui réactive le premier passage sous un navigateur piloté : `?tuto=1`. */
export const PARAM_TUTO = 'tuto';

// Navigateur piloté (navigator.webdriver) : aucun tutoriel ne se propose tout seul, pour que les parcours automatiques restent inchangés ; `?tuto=1` dans l'adresse le réactive (tests/e2e/tuto.spec.ts).
export function premierPassageActif(webdriver: boolean, search: string): boolean {
  if (!webdriver) return true;
  return new URLSearchParams(search).get(PARAM_TUTO) === '1';
}
