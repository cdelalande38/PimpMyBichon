// Ligne droite départ arrêté : tous les réglages de la boîte à la main (src/drive/boite.ts, src/drive/pilote.ts) et de
// l'adversaire (src/drive/adversaire/droite.ts). Une boîte dit déjà où est le bon régime (`BoiteSpec.passagePleinGaz`) :
// rien n'est écrit ici par véhicule. Mesures : tests/unit/rodeo.test.ts.
//
// Le mode « Rodéo » (tout en bas) : ses distances, ses voies, son faux départ, sa caméra, ses mots. Les lignes droites
// sont dans les manifestes des cartes (`MapManifest.droites`), jamais ici.

import type { MapManifest, MapStart } from './mapTypes.ts';

export type NoteMain = 'parfait' | 'correct' | 'rate';

/** Passage à la main. */
export const PASSAGE_MAIN = {
  /** Fenêtres avant le bon régime, en part du rupteur. */
  tot: { parfait: 0.04, correct: 0.12 },
  /** Fenêtres après le bon régime : comme avant, mais au plus cette part du chemin jusqu'au rupteur. */
  tard: { parfait: 0.5, correct: 0.7 },
  /**
   * En première, tout va plus vite : des fenêtres plus larges, pour un pouce qui réagit 0,4 s après que RAPPORT s'allume.
   * Si un moteur préparé les traverse en moins de `duree` s, elles s'ouvrent plus tôt (src/drive/boite.ts, `fenetrePremiere`).
   */
  premier: { tot: { parfait: 0.08, correct: 0.14 }, tard: { parfait: 0.5, correct: 0.85 }, duree: 0.45 },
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
  /**
   * Un seul geste : tenir Gaz. Le régulateur cale le moteur un peu au-dessus du bon régime (part de la plage), hors du
   * parfait mais dans le correct ; et le moteur monte (constante de temps, s) de sorte qu'un appui au deuxième feu rouge
   * (src/drive/depart.ts) traverse le parfait au vert. Les deux se règlent ensemble : tests/unit/rodeo.test.ts.
   */
  regulateur: 0.075,
  reponse: 0.3,
  /** Sans régulateur (l'adversaire, le banc), le moteur monte à ce rythme-là (s). */
  reponseSansAide: 0.8,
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

/** Ce que l'écran dit de chaque niveau en ligne droite, où l'on ne freine pas. */
export const PHRASES_DROITE: Readonly<Record<string, string>> = {
  facile: 'Passe ses rapports trop tôt',
  normal: 'Propre, quelques ratés',
  difficile: 'Bon départ, NOS bien placé',
};

/** Distances courues, en mètres : une ligne droite offre celles qui y tiennent. */
export const DISTANCES_RODEO = [400, 1000] as const;

/** « 13,42 s » : en ligne droite, tout se joue au centième. */
export function secondesRodeo(s: number): string {
  return `${Math.max(0, s).toFixed(2).replace('.', ',')} s`;
}

/** Écart de chaque voie à l'axe de la chaussée, en mètres : le joueur à droite, l'adversaire à gauche. Deux caisses de 2 m s'y croisent à plus de 2 m. */
export const VOIE_RODEO = 2.1;

/** Départs du mode sur une carte : un par ligne droite et par distance ; aucun, la carte n'y est pas proposée. */
export function departsRodeo(map: Pick<MapManifest, 'droites'> | undefined): MapStart[] {
  return (map?.droites ?? []).flatMap((d) =>
    DISTANCES_RODEO.filter((m) => m <= d.longueur).map((m) => ({ id: `${d.id}-${m}`, label: `${d.label} · ${m.toLocaleString('fr-FR')} m`, at: d.at, arrivee: d.at + m })),
  );
}

/**
 * Rapport demandé pendant les feux : l'embrayage est lâché, le véhicule reste retenu ce temps (s) après le vert. Assez
 * pour que ça coûte (un départ raté en coûte autant), pas assez pour perdre d'avance ; et comme le chrono part au vert
 * pour les deux, rien n'est ajouté au temps en douce. Les gaz tenus trop tôt, eux, sont déjà punis par la note du départ.
 */
export const FAUX_DEPART = 0.5;

/** Médailles : le temps d'un départ arrêté sans faute, sous la météo courue (`npm run courses:temps`), fois ce coefficient :
 * l'or, deux ou trois fautes légères ; l'argent, une course correcte ; le bronze, une première course avec un peu de NOS. */
export const MEDAILLES_RODEO = { or: 1.03, argent: 1.08, bronze: 1.18 } as const;

/**
 * La caméra de poursuite en rodéo (src/drive/cameras.ts) : collée et basse à l'arrêt, elle recule et s'ouvre avec la
 * vitesse. `cote` et `vise` : la caméra et ce qu'elle vise, décalés vers la voie d'à côté (m), pour que l'adversaire
 * entre dans le cadre ; `recul` derrière le pare-chocs et `hauteur` au-dessus du toit (m), à l'arrêt puis à `vitesse`
 * m/s. Debout, l'image est étroite : plus de recul pour tenir les deux véhicules.
 */
export const CAMERA_RODEO = {
  couche: { cote: 0.9, vise: 0, recul: [2.6, 4.6], hauteur: [0.35, 0.75] },
  debout: { cote: 1.7, vise: 0.7, recul: [8, 9], hauteur: [0.8, 1.2] },
  vitesse: 50,
  /** Champ ajouté à celui de la poursuite, de l'arrêt à `vitesse` (degrés). */
  champ: [4, 12],
} as const;

/** Une annonce à l'écran reste ce temps (s de course). */
export const ANNONCE_RODEO_S = 1.6;

export type AnnonceRodeo = { note: NoteMain; texte: string };

/** Ce que l'écran dit d'une manœuvre : `avant` le bon régime, `apres`, ou pile dedans. */
export const ANNONCES_RODEO: Readonly<Record<'depart' | 'passage' | 'nos', Readonly<Record<NoteMain, readonly [avant: AnnonceRodeo, apres: AnnonceRodeo]>>>> = {
  depart: {
    parfait: [{ note: 'parfait', texte: 'Départ parfait' }, { note: 'parfait', texte: 'Départ parfait' }],
    correct: [{ note: 'correct', texte: 'Bon départ, un peu mou' }, { note: 'correct', texte: 'Bon départ, un peu fort' }],
    rate: [{ note: 'rate', texte: 'Moteur étouffé' }, { note: 'rate', texte: 'Ça patine' }],
  },
  passage: {
    parfait: [{ note: 'parfait', texte: 'Parfait' }, { note: 'parfait', texte: 'Parfait' }],
    correct: [{ note: 'correct', texte: 'Correct, un peu tôt' }, { note: 'correct', texte: 'Correct, un peu tard' }],
    rate: [{ note: 'rate', texte: 'Raté, trop tôt' }, { note: 'rate', texte: 'Raté, trop tard' }],
  },
  nos: {
    parfait: [{ note: 'parfait', texte: 'NOS parfait' }, { note: 'parfait', texte: 'NOS parfait' }],
    correct: [{ note: 'correct', texte: 'NOS un peu tôt' }, { note: 'correct', texte: 'NOS un peu tard' }],
    rate: [{ note: 'rate', texte: 'NOS gâché, trop tôt' }, { note: 'rate', texte: 'NOS gâché, trop tard' }],
  },
};

/** Ce que la boîte fait sans toi, et le faux départ. */
export const ANNONCE_SECOURS: AnnonceRodeo = { note: 'rate', texte: 'Trop tard, la boîte passe seule' };
export const ANNONCE_REDESCEND: AnnonceRodeo = { note: 'rate', texte: 'Trop tôt, la boîte redescend' };
export const ANNONCE_FAUX_DEPART: AnnonceRodeo = { note: 'rate', texte: 'Faux départ : retenu 0,5 s' };
