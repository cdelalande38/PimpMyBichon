// Menu du garage : une seule grille de tuiles, toutes visibles d'un coup, à un appui de leur écran (retour du
// 1er janvier 2027 : « ça demande trop de navigation dans les sous-menus […] quelqu'un qui ne connaît pas les menus […] va
// passer à côté de tout »). Pas d'étage intermédiaire. Ajouter une entrée, c'est une ligne ici ; le composant qui la
// dessine se branche dans src/ui/BenchControls.tsx, son icône dans src/ui/icons.tsx.

export type EntryId =
  | 'vehicule'
  | 'preparation'
  | 'peinture'
  | 'stickers'
  | 'neons'
  | 'phares'
  | 'carrosserie'
  | 'roues'
  | 'interieur'
  | 'moteur'
  | 'echappement'
  | 'ambiance'
  | 'sortie';

/** Icônes de src/ui/icons.tsx (IconName) que portent les tuiles. */
export type MenuIcon = 'voiture' | 'bombe' | 'jante' | 'siege' | 'sticker' | 'portiere' | 'phare' | 'compteur' | 'moteur' | 'echappement' | 'neon' | 'neons' | 'route';

export interface DockEntry {
  id: EntryId;
  label: string;
  icon: MenuIcon;
  /** « engine » : absente si le véhicule à l'écran ne déclare pas de moteur. */
  requires?: 'engine';
  /** Vrai : pas dans la grille ; seul « Jouer » l'ouvre. */
  cachee?: boolean;
  /** Mise en avant dans la grille. */
  vedette?: boolean;
}

/** Dans l'ordre de la grille, lue de gauche à droite : choisir, booster, puis le dehors, le dedans et le garage. */
export const DOCK_MENU: readonly DockEntry[] = [
  { id: 'vehicule', label: 'Véhicule', icon: 'voiture' },
  { id: 'preparation', label: 'Booster', icon: 'compteur', requires: 'engine', vedette: true },
  { id: 'peinture', label: 'Peinture', icon: 'bombe' },
  { id: 'stickers', label: 'Stickers', icon: 'sticker' },
  { id: 'carrosserie', label: 'Carrosserie', icon: 'portiere' },
  { id: 'roues', label: 'Roues', icon: 'jante' },
  { id: 'phares', label: 'Phares', icon: 'phare' },
  { id: 'neons', label: 'Néons', icon: 'neons' },
  { id: 'moteur', label: 'Moteur', icon: 'moteur', requires: 'engine' },
  { id: 'echappement', label: 'Échappement', icon: 'echappement', requires: 'engine' },
  { id: 'interieur', label: 'Intérieur', icon: 'siege' },
  { id: 'ambiance', label: 'Ambiance', icon: 'neon' },
  { id: 'sortie', label: 'Jouer', icon: 'route', cachee: true },
];

/** L'entrée `id`, si ce véhicule l'a ; sinon le menu reste à son accueil. */
export function entreeDe(id: EntryId, hasEngine: boolean): DockEntry | undefined {
  return DOCK_MENU.find((entry) => entry.id === id && (hasEngine || entry.requires !== 'engine'));
}

/** Les tuiles de l'accueil du menu pour ce véhicule. */
export function tuiles(hasEngine: boolean): DockEntry[] {
  return DOCK_MENU.filter((entry) => !entry.cachee && (hasEngine || entry.requires !== 'engine'));
}
