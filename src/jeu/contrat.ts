// Contrat du jeu (ouvert le 17 novembre 2026 à la demande du commanditaire, cahier des charges § 5.5) :
// les types que partagent la course (src/drive/, src/ui/drive/), l'économie (src/jeu/) et ce qui se
// débloque (stickers, pièces, entrées du menu). Aucune logique ici.
//
// Le déroulé : une course se termine → la course fabrique un `ResultatCourse` → `cloturerCourse`
// (src/jeu/bilan.ts) rend le `Bilan` (gains, hauts faits, déblocages) et l'enregistre → l'écran de fin
// l'affiche. Ce qui se possède s'interroge par `possede` (src/jeu/bilan.ts).

import type { Partants } from '../data/adversaires.ts';

/** Balade : la conduite libre d'aujourd'hui, sans gain. Course : un tour, ou trois sur une carte en boucle. Drift : un tour, au score. Rodéo : une ligne droite, côte à côte, boîte à la main. */
export type FormatCourse = 'balade' | 'tour1' | 'tours3' | 'drift' | 'rodeo';

export interface FormatSpec {
  id: FormatCourse;
  label: string;
  /** Nombre de tours ; `null` pour la balade. Sur une route ouverte, un « tour » est un passage du départ à l'arrivée. */
  tours: number | null;
  /** Vrai : ne se court que sur une carte en boucle (`MapRoute.loop`). */
  boucleSeulement: boolean;
}

export type MeteoCourse = 'sec' | 'pluie' | 'neige';
export type MomentCourse = 'nuit' | 'jour';
export type Medaille = 'or' | 'argent' | 'bronze';

/** Ce que la course a mesuré, pour les gains et les hauts faits. Tout est en unités SI, sauf la vitesse. */
export interface StatsCourse {
  /** Distance parcourue, en mètres. */
  distance: number;
  /** Vitesse la plus haute atteinte, en km/h. */
  vitesseMax: number;
  /** Distance passée en dérapage, en mètres. */
  glisse: number;
  /** Nombre de chocs contre le bord de la route. */
  chocs: number;
  /** Nombre de poussées de NOS. */
  nos: number;
}

export interface ResultatCourse {
  carte: string;
  depart: string;
  vehicule: string;
  /** Part du boost du véhicule (`partBoost`, src/data/boost.ts) ; absente : de série. */
  boost?: number;
  format: Exclude<FormatCourse, 'balade'>;
  meteo: MeteoCourse;
  moment: MomentCourse;
  /** Temps total, en secondes, du vert à la ligne d'arrivée. */
  temps: number;
  /** Temps de chaque tour, en secondes (un seul élément pour un tour). */
  tours: readonly number[];
  /** Meilleur temps personnel d'avant cette course pour la même carte, le même départ et le même format ; `null` s'il n'y en avait pas. */
  ancienRecord: number | null;
  /** Meilleurs scores antérieurs sur ce départ, sous la même météo, en points, uniquement en drift : toutes catégories, et avec ce véhicule. */
  ancienScore?: number;
  ancienScoreVehicule?: number;
  /** Médaille obtenue d'après les temps de référence de la carte ; `null` si aucune. */
  medaille: Medaille | null;
  stats: StatsCourse;
  /** Format « Drift » : le score (la médaille se prend sur lui) ; absent dans les autres formats. */
  drift?: StatsDrift;
  /** Format « Rodéo » : les passages et la vitesse à la ligne ; absent dans les autres formats. */
  rodeo?: StatsRodeo;
  /** Duel et rodéo : qui a passé la ligne en premier ; absent sans adversaire. */
  duel?: StatsDuel;
  /** Course à plusieurs : la place et le classement ; absent seul en piste. Ni record ni médaille au temps. */
  peloton?: PlaceCourse;
}

/** L'arrivée d'une course à plusieurs (src/drive/adversaire/pelotonEnCourse.ts). */
export interface PlaceCourse {
  /** Place du joueur, 1 pour le premier. */
  place: number;
  /** Véhicules au départ, joueur compris. */
  partants: Partants;
  /** Niveau couru (identifiant du fichier des adversaires) et son palier de gains. */
  niveau: string;
  palier: Medaille;
  /** Tous les participants, dans l'ordre d'arrivée. */
  classement: readonly LigneClassement[];
}

export interface LigneClassement {
  nom: string;
  vehicule: string;
  /** Couleur de sa carrosserie (#rrggbb). */
  couleur: string;
  /** Temps de course, en secondes. */
  temps: number;
  joueur?: boolean;
}

/** L'issue d'une course contre un adversaire (src/drive/adversaire/duel.ts, `VerdictDuel`). */
export interface StatsDuel {
  gagne: boolean;
  /** Écart à l'arrivée, en secondes (≥ 0). */
  ecart: number;
  /** Son nom d'atelier. */
  adversaire: string;
}

/** Ce que le joueur a fait de sa boîte en ligne droite (src/drive/adversaire/rodeo.ts). */
export interface StatsRodeo {
  /** Vitesse au passage de la ligne d'arrivée, en km/h. */
  vitesseLigne: number;
  /** Passages de rapport, par note. */
  parfaits: number;
  corrects: number;
  rates: number;
  /** Note du départ au vert. */
  auVert: 'parfait' | 'correct' | 'rate';
  /** Parti avant le vert : retenu un instant (src/data/rodeo.ts, `FAUX_DEPART`). */
  fauxDepart: boolean;
}

/** La note d'un virage au format « Drift », et ce qui lui a le plus manqué (src/jeu/viragesDrift.ts). */
export type NoteVirage = 'rate' | 'correct' | 'propre' | 'enorme';
export type ManqueVirage = 'bord' | 'absent' | 'cuit' | 'tard' | 'tot' | 'coupe' | 'angle';

export interface BilanVirage {
  note: NoteVirage;
  manque: ManqueVirage;
  /** De 0 à 1 : la part du virage tenue, à la mesure de l'angle. */
  qualite: number;
  /** Mètres de glisse qu'il reste à y prendre. */
  reste: number;
}

/** Ce que les drifts d'une course ont rapporté (src/jeu/drift.ts). */
export interface StatsDrift {
  /** Score total, en points. */
  score: number;
  /** Le meilleur drift (multiplicateur compris), en points. */
  meilleur: number;
  /** Le plus long drift, en secondes. */
  plusLong: number;
  /** Drifts comptés. */
  nombre: number;
  /** Multiplicateur le plus haut atteint. */
  multMax: number;
  /** Ses virages, dans l'ordre du parcours. */
  virages?: readonly BilanVirage[];
}

export interface LigneGain {
  /** Ce qui rapporte, en clair (« Course finie », « Médaille d'or », « Record battu »…). */
  motif: string;
  dollars: number;
}

export interface Gains {
  dollars: number;
  detail: readonly LigneGain[];
}

/** Ce qui se gagne ou s'achète : identifiant stable, rangé par famille. */
export type FamilleArticle = 'sticker' | 'pack' | 'entree' | 'piece' | 'carte';

export interface Article {
  id: string;
  famille: FamilleArticle;
  label: string;
  /** Prix en dollars ; `null` : ne s'achète pas, se gagne par un haut fait. */
  prix: number | null;
}

export interface Recompense {
  dollars?: number;
  /** Identifiants d'articles offerts. */
  articles?: readonly string[];
}

export interface HautFait {
  id: string;
  label: string;
  /** Ce qu'il faut faire, en une phrase tutoyée. */
  description: string;
  recompense: Recompense;
}

/** Ce que l'écran de fin affiche : le résultat, les gains, ce qui vient d'être obtenu. */
export interface Bilan {
  resultat: ResultatCourse;
  gains: Gains;
  /** Solde après la course, en dollars. */
  solde: number;
  /** Hauts faits obtenus par cette course. */
  hautsFaits: readonly HautFait[];
  /** Articles débloqués par cette course (par les hauts faits). */
  deblocages: readonly Article[];
}
