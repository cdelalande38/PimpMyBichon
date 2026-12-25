// Ce que rapporte une course, en dollars (§ 5.5, jeu : courses, dollars et hauts faits). Tout est ici,
// en données : `calculerGains` (src/jeu/gains.ts) lit ce tableau et ne connaît aucun chiffre.
//
// Les prix de la boutique (src/data/boutique.ts) sont réglés d'après ces gains : une course d'un tour finie
// sans choc rapporte 60 $ au minimum, 100 $ avec une médaille d'or ; un premier pack coûte donc environ
// deux à trois courses, le dernier une dizaine. Les hauts faits (src/data/hautsFaits.ts) ajoutent des
// dollars par-dessus, une seule fois chacun.

import type { FormatCourse, Medaille, MeteoCourse } from '../jeu/contrat.ts';

/** Formats qui rapportent ; la balade n'a ni chrono ni gain. */
export type FormatPaye = Exclude<FormatCourse, 'balade'>;

export interface BaremeFormat {
  /** Course menée jusqu'à la ligne d'arrivée. */
  base: number;
  /** Bonus d'une médaille, selon sa couleur. */
  medaille: Readonly<Record<Medaille, number>>;
  /** Record personnel battu (il faut qu'il y ait eu un temps avant). */
  record: number;
  /** Aucun choc contre le bord de la route. */
  sansChoc: number;
  /** Rouler sous la pluie ou la neige paie plus : l'adhérence se mérite. Le sec ne paie rien de plus. */
  meteo: Readonly<Record<MeteoCourse, number>>;
}

export const ECONOMIE: Readonly<Record<FormatPaye, BaremeFormat>> = {
  tour1: {
    base: 40,
    medaille: { bronze: 15, argent: 30, or: 60 },
    record: 25,
    sansChoc: 20,
    meteo: { sec: 0, pluie: 10, neige: 20 },
  },
  tours3: {
    base: 110,
    medaille: { bronze: 25, argent: 50, or: 100 },
    record: 40,
    sansChoc: 50,
    meteo: { sec: 0, pluie: 25, neige: 50 },
  },
  // Drift (vague V) : l'échelle de la course d'un tour ; la médaille se prend sur le score, pas de record de temps.
  drift: {
    base: 40,
    medaille: { bronze: 15, argent: 30, or: 60 },
    record: 0,
    sansChoc: 20,
    meteo: { sec: 0, pluie: 10, neige: 20 },
  },
  // Rodéo : un duel de 90 s ramené aux 15 à 35 s d'une ligne droite, feux et écran de fin compris. Rien pour
  // l'absence de choc : il n'y en a jamais.
  rodeo: {
    base: 10,
    medaille: { bronze: 5, argent: 10, or: 18 },
    record: 6,
    sansChoc: 0,
    meteo: { sec: 0, pluie: 2, neige: 5 },
  },
};

/** Motifs affichés à l'écran de fin, un par ligne de gain. */
export const MOTIFS_GAIN = {
  base: { tour1: 'Course d’un tour finie', tours3: 'Course de trois tours finie', drift: 'Parcours de drift fini', rodeo: 'Rodéo fini' },
  medaille: { or: 'Médaille d’or', argent: 'Médaille d’argent', bronze: 'Médaille de bronze' },
  record: 'Record battu',
  sansChoc: 'Aucun choc contre le bord de la route',
  meteo: { sec: '', pluie: 'Course sous la pluie', neige: 'Course sous la neige' },
} as const;

/**
 * Le duel (§ 5.5, jeu ; src/drive/adversaire/cloture.ts) : la course compte comme une course d'un tour (lignes
 * ci-dessus), et la victoire rapporte en plus, selon le niveau de l'adversaire ; battre un niveau pour la
 * première fois verse une prime, une seule fois (son haut fait, src/data/hautsFaits.ts, le retient).
 */
export interface BaremeDuel {
  victoire: Readonly<Record<Medaille, number>>;
  prime: Readonly<Record<Medaille, number>>;
}

export const ECONOMIE_DUEL: Readonly<BaremeDuel> = {
  victoire: { bronze: 15, argent: 30, or: 50 },
  prime: { bronze: 40, argent: 80, or: 150 },
};

/** La victoire en rodéo, à la même échelle que ses lignes ci-dessus. */
export const ECONOMIE_DUEL_RODEO: Readonly<BaremeDuel> = {
  victoire: { bronze: 6, argent: 11, or: 18 },
  prime: { bronze: 15, argent: 30, or: 50 },
};

/**
 * La course à plusieurs (src/drive/adversaire/pelotonEnCourse.ts) : les lignes de son format ci-dessus, sans médaille ni
 * record, puis la place, selon la difficulté. Une première victoire à six a son haut fait (src/data/hautsFaits.ts).
 */
export interface BaremePeloton {
  /** Par place, la première d'abord, à six au départ. */
  places: readonly Readonly<Record<Medaille, number>>[];
  /** À trois au départ : la part de ces montants, et combien de places paient. */
  aTrois: { part: number; places: number };
}

export const ECONOMIE_PELOTON: Readonly<BaremePeloton> = {
  places: [
    { bronze: 40, argent: 70, or: 110 },
    { bronze: 20, argent: 40, or: 60 },
    { bronze: 10, argent: 20, or: 30 },
  ],
  aTrois: { part: 0.6, places: 2 },
};

/** Motif de la ligne de place, par place payée. */
export const MOTIFS_PELOTON = ['Premier de la course', 'Deuxième de la course', 'Troisième de la course'] as const;

export const MOTIFS_DUEL = {
  victoire: 'Duel gagné',
  victoireRodeo: 'Rodéo gagné',
  prime: 'Première victoire à ce niveau',
} as const;
