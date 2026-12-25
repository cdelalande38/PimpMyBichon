// Les modes de l'écran « Jouer » (vague X, 21 novembre 2026) : une carte par mode, avec une ligne qui dit ce
// qu'on y gagne. Ajouter un mode, c'est une ligne ici et un pictogramme dans
// src/ui/drive/entree/PictosModes.tsx ; une entrée `disponible: false` garde sa place sans carte à l'écran.
// Un mode règle le format de la sortie (src/data/courses.ts), et le duel ou la course à plusieurs
// (src/drive/adversaire/choix.ts). « Course » se court à 3 ou 6 ; seul face au temps, c'est « Contre la montre » :
// `formatDuMode`, `modeDe` (logique pure, testée dans tests/unit/entree-sortie.test.ts).

import type { FormatCourse } from '../jeu/contrat.ts';

export type ModeId = 'carriere' | 'course' | 'chrono' | 'duel' | 'drift' | 'balade' | 'rodeo';

export interface ModeJeu {
  id: ModeId;
  label: string;
  /** Ce qu'on y gagne, en une ligne courte (une ligne de la colonne du paysage, sans être coupée). */
  aide: string;
  /** Faux : la place est prévue, aucune carte n'est montrée tant que le mode n'existe pas. */
  disponible: boolean;
}

export const MODES_JEU: readonly ModeJeu[] = [
  { id: 'carriere', label: 'Carrière', aide: 'Des épreuves et des primes', disponible: true },
  { id: 'course', label: 'Course', aide: 'À 3 ou 6, vise le podium', disponible: true },
  { id: 'chrono', label: 'Contre la montre', aide: 'Seul, vise l’or', disponible: true },
  { id: 'duel', label: 'Duel', aide: 'Un pilote à battre, des dollars', disponible: true },
  { id: 'drift', label: 'Drift', aide: 'Des points à chaque glisse', disponible: true },
  { id: 'rodeo', label: 'Rodéo', aide: 'Tout droit, au bon rapport', disponible: true },
  { id: 'balade', label: 'Balade', aide: 'Pour le plaisir, sans gain', disponible: true },
];

/** Formats de « Course » et de « Contre la montre » : un tour, ou trois. */
const FORMATS_COURSE: readonly FormatCourse[] = ['tour1', 'tours3'];

/** Format qu'un mode de sortie règle ; la course et le contre la montre gardent un format déjà choisi (1 ou 3 tours), le duel se court en un tour. */
export function formatDuMode(mode: Exclude<ModeId, 'carriere'>, actuel: FormatCourse): FormatCourse {
  if (mode === 'balade' || mode === 'drift' || mode === 'rodeo') return mode;
  if (mode === 'duel') return 'tour1';
  return FORMATS_COURSE.includes(actuel) ? actuel : 'tour1';
}

/** Mode de sortie que dit le format choisi (et le duel, ou la course à plusieurs) : l'inverse de `formatDuMode`. */
export function modeDe(format: FormatCourse, duel: boolean, peloton = false): Exclude<ModeId, 'carriere'> {
  if (format === 'rodeo') return 'rodeo';
  if (duel) return 'duel';
  if (format === 'balade' || format === 'drift') return format;
  return peloton ? 'course' : 'chrono';
}

/** « Course, 3 tours », « Duel » : le mode, et le nombre de tours quand il y en a trois. */
export function nomDuMode(mode: Exclude<ModeId, 'carriere'>, format: FormatCourse): string {
  const label = MODES_JEU.find((item) => item.id === mode)?.label ?? '';
  return format === 'tours3' && (mode === 'course' || mode === 'chrono') ? `${label}, 3 tours` : label;
}
