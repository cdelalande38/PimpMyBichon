// Ligne droite départ arrêté : tous les réglages de la boîte à la main (src/drive/boite.ts, src/drive/pilote.ts) et de
// l'adversaire (src/drive/adversaire/droite.ts). Une boîte dit déjà où est le bon régime (`BoiteSpec.passagePleinGaz`) :
// rien n'est écrit ici par véhicule. Mesures : tests/unit/rodeo.test.ts.

export type NoteMain = 'parfait' | 'correct' | 'rate';

/** Passage à la main. */
export const PASSAGE_MAIN = {
  /** Fenêtres avant le bon régime, en part du rupteur. */
  tot: { parfait: 0.04, correct: 0.12 },
  /** Fenêtres après le bon régime : comme avant, mais au plus cette part du chemin jusqu'au rupteur. */
  tard: { parfait: 0.5, correct: 0.7 },
  /** Durée d'un passage : celle de la boîte fois `facteur`, plus `retard` s (moteur à raccrocher). */
  facteur: { parfait: 0.6, correct: 1, rate: 1 },
  retard: { parfait: 0, correct: 0.08, rate: 0.3 },
  /** Passé le bon régime, le moteur s'essouffle jusqu'au rupteur, où il ne pousse plus : exposant de la chute. */
  essoufflement: 2,
  /** Resté dans le rouge aussi longtemps (s), le rapport suivant s'engage tout seul, noté raté. */
  secours: 1.5,
} as const;

/** Départ à la main : le régime tenu au feu vert. */
export const DEPART_MAIN = {
  /** Bon régime : part du chemin entre l'embrayage et le passage à plein gaz. */
  cible: 0.4,
  /** Fenêtres de part et d'autre, en part de la plage du moteur (du ralenti au rupteur). */
  parfait: 0.06,
  correct: 0.16,
  /** Constante de temps du moteur à vide sur la ligne (s) : le temps de viser, même au clavier. */
  reponse: 0.8,
  /** Part de la poussée perdue au vert (moteur étouffé, ou roues qui patinent), et temps pour la retrouver (s). */
  perte: { parfait: 0, correct: 0.25, rate: 0.7 },
  reprise: 0.7,
} as const;

/** NOS à la main : une poussée vaut ce que vaut le régime à l'envoi. En première ou pendant un passage, c'est raté. */
export const NOS_MAIN = {
  /** Bon régime et fenêtres de part et d'autre, en part du chemin entre le régime où l'on tombe en deuxième et le passage. */
  cible: 0.55,
  parfait: 0.15,
  correct: 0.35,
  /** Part de la poussée du NOS qui passe, jusqu'au bout de cet envoi. */
  part: { parfait: 1, correct: 0.6, rate: 0.25 },
} as const;

/** Comment un pilote conduit une ligne droite. Écarts : 0 le bon régime, ±1 la limite du parfait, ±2 celle du correct (src/drive/adversaire/droite.ts, `regimeVise`). */
export interface ConduiteDroite {
  auVert: { biais: number; hasard: number };
  passages: { biais: number; hasard: number };
  /** Ses poussées de NOS : au plus tôt à cette part de la distance (jamais en première, jamais deux à la fois), puis au régime visé. */
  nos: { a: readonly number[]; biais: number; hasard: number };
}

/** Rien à redire, le NOS dès l'entrée de la fenêtre (le second envoi tombe mieux) : la référence des temps de départ arrêté. */
export const CONDUITE_PARFAITE: ConduiteDroite = {
  auVert: { biais: 0, hasard: 0 },
  passages: { biais: 0, hasard: 0 },
  nos: { a: [0, 0], biais: -0.8, hasard: 0 },
};

/** L'adversaire de ligne droite, par niveau du duel (`NiveauDuel.id`). */
export const NIVEAUX_DROITE: Readonly<Record<string, ConduiteDroite>> = {
  facile: { auVert: { biais: -1.9, hasard: 1 }, passages: { biais: -1.6, hasard: 1 }, nos: { a: [0.3, 0.6], biais: -1.9, hasard: 1 } },
  normal: { auVert: { biais: 1.1, hasard: 1.2 }, passages: { biais: -1, hasard: 1.2 }, nos: { a: [0.15, 0.4], biais: -1, hasard: 1.2 } },
  difficile: { auVert: { biais: 0.6, hasard: 1 }, passages: { biais: -0.4, hasard: 1.1 }, nos: { a: [0.1, 0.3], biais: -0.6, hasard: 0.6 } },
};
