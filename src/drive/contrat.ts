// Sortie de nuit, lot 1 (conduite sur rail, § 5.5 du cahier des charges) : contrat entre la conduite
// et la scène.
//
// - La conduite fournit des fonctions pures et l'état : où est le véhicule sur le parcours, à quelle
//   vitesse, d'où on le regarde. Fichiers : src/drive/rail.ts, pilote.ts, cameras.ts, realisateur.ts,
//   src/state/drive.ts, src/ui/drive/.
// - La scène tient la boucle de rendu. À chaque image elle fait avancer le pilote, lit la pose du
//   véhicule et le plan de la caméra, charge et libère les tronçons de la carte, pose les lumières.
//   Fichiers : src/drive/DriveCanvas.tsx, src/drive/scene/.
//
// Repère : celui de la carte (src/data/mapTypes.ts) : le mètre, X vers l'est, Y vers le haut, Z vers
// le sud. Un véhicule a l'avant vers +X dans son propre repère (src/data/vehicleTypes.ts).

import type { Transmission } from '../data/adherence.ts';
import type { BoiteSpec } from '../data/boites.ts';
import type { MapId, MapRoute, RailGround } from '../data/mapTypes.ts';
import type { NoteMain } from '../data/rodeo.ts';
import type { FenetreRegime } from './boite.ts';
import type { PhaseDepart } from './depart.ts';

export type Vec3 = [number, number, number];

/** Où l'on est sur le parcours, et ce que la route y fait. */
export interface RailPose {
  /** Abscisse, en mètres depuis le départ. */
  s: number;
  /** Point de l'axe de la chaussée. */
  position: Vec3;
  /** Direction de la marche, unitaire. */
  tangent: Vec3;
  /** Cap : rotation autour de Y à donner au véhicule pour que son avant (+X) suive la tangente. */
  heading: number;
  /** Pente de la route, en radians, positive en montée. */
  pitch: number;
  /** Courbure, en 1/m : positive quand la route tourne à gauche, nulle en ligne droite. */
  curvature: number;
  ground: RailGround;
  urban: boolean;
  lanes: number;
  /** Largeur de la chaussée, en mètres. */
  width: number;
  /** Demi-largeur de la chaussée dessinée : là où est la bordure (m ; absent : la moitié de `width`). */
  rive?: number;
  /** Place où rouler au-delà du bord de la chaussée, à gauche et à droite (m ; `MapRoute.bords`, 0 ou absent : obstacle au bord). */
  libreGauche?: number;
  libreDroite?: number;
  /** Hauteur de la bordure du trottoir (m ; 0 ou absent : de plain-pied). */
  bordure?: number;
  /** Vitesse limite de la section, en km/h, quand la carte la connaît (RailSection.speed). */
  limit?: number;
}

/** Le parcours d'une carte, interrogeable à toute abscisse. Fourni par `createRail` (src/drive/rail.ts). */
export interface Rail {
  readonly length: number;
  readonly loop: boolean;
  /** Remplit `out` (aucune allocation par image) et le rend. Hors du parcours : borné, ou rebouclé. */
  poseAt(s: number, out: RailPose, direction?: 'lisse' | 'trace'): RailPose;
}

export type CreateRail = (route: MapRoute) => Rail;

/** Commandes du joueur. Pilote automatique : `auto` vrai, le reste est ignoré. */
export interface DriveInput {
  auto: boolean;
  /** Accélérateur, de 0 à 1. */
  throttle: number;
  /** Frein, de 0 à 1. */
  brake: number;
  /** Bouton de frein, gâchette ou touche du clavier : autorise le recul après un arrêt franc. */
  reverse?: boolean;
  /** Placement demandé sur la chaussée : −1 à gauche de sa voie, 0 au milieu, 1 à droite. */
  lane: -1 | 0 | 1;
  /**
   * Le manche : de −1 (à fond à gauche) à 1 (à fond à droite), 0 lâché. Direction libre (par défaut) :
   * c'est le braquage, le véhicule va où on le dirige (src/drive/pilote.ts, `courbureVolant`) ; lâché,
   * il garde son cap. Direction assistée : un placement progressif, qui remplace `lane` (le véhicule se
   * déplace à une allure proportionnelle, tient sa place au lâcher, puis revient doucement sur la
   * trajectoire ; `pasPlacement`).
   */
  steer?: number;
  /**
   * Direction assistée (vrai) : l'aide braque pour suivre la route (trajectoire, placement au manche,
   * bords demandés par `lane`). Absent ou faux : direction libre, `lane` est ignoré. Aucun des deux ne
   * freine à la place du joueur.
   */
  assist?: boolean;
  /**
   * NOS : compteur des appuis sur le bouton. Chaque nouvelle valeur demande une poussée (à la main,
   * réserve suffisante) ; absent ou inchangé : rien.
   */
  nos?: number;
  /** Boîte à la main (ligne droite départ arrêté) : le joueur passe ses rapports et choisit quand monter en régime aux feux. Absent ou faux : boîte automatique. */
  manuelle?: boolean;
  /** Boîte à la main sans les aides du départ (régulateur sur la ligne, première plus facile à quitter) : l'adversaire et le banc, dont les fautes sont voulues. */
  sansAide?: boolean;
  /** « Rapport suivant » : compteur d'appuis, comme `nos` ; ignoré sans `manuelle`. */
  rapport?: number;
  /** Direction assistée ou pilote automatique : écart à l'axe (m, positif à gauche) à tenir, à la place de la trajectoire et du manche. */
  voie?: number;
  /** DRIFT tenu : la glisse part dès qu'elle le peut et garde son angle ; relâché, elle se referme. */
  drift?: boolean;
}

/** Mouvement du véhicule sur le rail, avancé par le pilote. */
export interface DriveMotion {
  /** Abscisse, en mètres. */
  s: number;
  /** Module de la vitesse en m/s, y compris pendant une manœuvre. */
  speed: number;
  /** Vitesse lue au cadran, en m/s : celle du moteur, du son et des sensations. Plus haute que `speed` quand l'allure est réduite (`DrivePerformance.allure`) ; absente : `speed`. */
  cadran?: number;
  /** Sens de déplacement, distinct du cap du véhicule. */
  reversing?: boolean;
  /** Accélération, en m/s² ; négative au freinage. */
  accel: number;
  /** Écart latéral à l'axe de la chaussée, en mètres, positif vers la gauche de la marche. */
  offset: number;
  /**
   * Roulis de la caisse d'une voiture, ou inclinaison d'une moto dans la courbe, en radians :
   * rotation autour de l'axe avant (+X) du véhicule, au sens direct de three.js ; positif, le toit
   * part vers la droite (+Z du véhicule). Une voiture roule vers l'extérieur du virage, une moto
   * s'incline vers l'intérieur.
   */
  roll: number;
  /**
   * Plongée au freinage ou cabrage à l'accélération, en radians, en plus de la pente : rotation
   * autour de l'axe latéral, de même sens que `pitch` (positive nez en l'air, négative au freinage).
   */
  dive: number;
  /** Feux stop allumés. */
  braking: boolean;
  /** Bout d'un parcours ouvert atteint : le véhicule s'arrête. */
  finished: boolean;
  /** Accélération lissée (≈ 0,5 s), en m/s² : ce que les caméras ressentent, sans les à-coups des passages. */
  pull?: number;
  /** Poussée du NOS, de 0 à 1, adoucie (champ de la caméra, lueur à l'échappement). */
  boost?: number;
  /**
   * Braquage des roues avant, en radians, positif à gauche : angle d'Ackermann (atan de l'empattement
   * du genre de véhicule × une courbure : en pilote automatique, celle de la trajectoire réellement
   * suivie, la route plus le changement de place ; à la main, celle que le volant demande, plus forte
   * que la courbure prise quand le véhicule élargit), lissé, nul à l'arrêt. Valeur physique : la scène l'amplifie pour l'image
   * (src/drive/scene/roues.ts, `wheelSteer`) ; le volant du conducteur la suit.
   */
  steer?: number;
  /**
   * Cap du véhicule relatif à la route, en radians, positif vers la gauche (rotation autour de Y, comme
   * `RailPose.heading`) ; la scène et les caméras l'ajoutent au cap de la route. Pilote automatique :
   * celui que donne un changement de place, atan(vitesse latérale / vitesse), de quelques degrés au plus,
   * nul à l'arrêt. À la main : le cap de la caisse, celui de la marche (borné à ±0,6 rad, ≈ 34°) plus
   * la dérive (`drift`) ; il peut dépasser ±0,6 rad en survirage ou en drift.
   */
  yaw?: number;
  /** Cap de déplacement relatif à la route, avant la rotation visuelle de la caisse. */
  travelYaw?: number;
  /**
   * Dérive de la caisse, en radians, positive nez à gauche de la marche : angle entre la caisse et la
   * direction où va le véhicule, quand l'arrière décroche (survirage, à la main seulement ; src/data/
   * adherence.ts). La scène reçoit déjà le cap de la caisse dans `yaw`. Pour suivre la trajectoire,
   * la caméra utilise `travelYaw`, indépendant de l’amortissement de la caisse après un choc.
   */
  drift?: number;
  /** L'impulsion d'un appui sur DRIFT (ou d'un coup de frein) : 0 aucune, 1 elle lance la glisse, 2 elle en relance une déjà partie. */
  elan?: 0 | 1 | 2;
  /** Vrai choc contre un obstacle au dernier pas (assez de face, assez vite) : lui seul coupe la glisse et perd le drift. */
  choc?: boolean;
  /** Bordures de trottoir montées depuis le départ (la secousse, la vibration du téléphone). */
  montees?: number;
  /**
   * Patinage des roues motrices, de 0 (elles tiennent) à 1 (elles patinent franchement), adouci : la
   * poussée du moteur dépasse la motricité (départ plein gaz, surtout sous la pluie ou sur la neige).
   * Les roues motrices tournent alors plus vite que la route (src/drive/scene/roues.ts) ; boucle de
   * son `burnout`. Toujours 0 en pilote automatique.
   */
  spin?: number;
  /**
   * Glissement des pneus, de 0 (ils tiennent) à 1 (ils glissent franchement), adouci (≈ 0,08 s) : à la
   * main, quand la courbure demandée dépasse l'adhérence (sous-virage) ou quand le véhicule frotte le
   * bord (d'autant plus qu'il y arrive de face et vite). Toujours 0 en pilote automatique. Pour le
   * crissement des pneus (src/audio/sfx/) ; la conduite ne joue aucun son. Monte aussi quand l'arrière
   * glisse (dérive) ou que les roues patinent.
   */
  slip?: number;
}

/**
 * Le moteur et sa boîte, avancés par le pilote à chaque sous-pas (src/drive/boite.ts) : une seule
 * vérité pour le compte-tours, le son du moteur et la coupure de poussée aux passages.
 */
export interface DriveTrain {
  /** Régime du moteur réel, en tr/min. */
  rpm: number;
  /** Rapport engagé, de 1 à `gears`. */
  gear: number;
  gears: number;
  /** Passage de rapport en cours (la poussée est coupée, l'aiguille retombe). */
  shifting: boolean;
  /** Charge du moteur, de 0 à 1 (l'accélérateur ; relâchée au frein et pendant un passage). */
  load: number;
  /** Ralenti et rupteur, en tr/min. */
  idle: number;
  redline: number;
  /** Zones du cadran, en tr/min (début du vert, de l'orange, du rouge ; fin du cadran). */
  zones: Readonly<{ vert: number; orange: number; rouge: number; max: number }>;
  /** NOS envoyé. */
  nos: boolean;
  /** Réserve de NOS, de 0 à 1 : se vide pendant la poussée, se recharge seule, lentement. */
  nosReserve: number;
  /** Boîte à la main : où passer, où tenir le moteur au feu vert, où envoyer le NOS, et la dernière note. */
  readonly main?: TrainMain;
}

export interface TrainMain {
  /** Où quitter la première, puis les autres rapports (src/drive/boite.ts, `passageDuRapport`). */
  readonly premier: FenetreRegime;
  readonly passage: FenetreRegime;
  readonly depart: FenetreRegime;
  readonly nos: FenetreRegime;
  /** Notes données depuis le départ : une nouvelle valeur, une nouvelle note à montrer. */
  numero: number;
  quoi: 'depart' | 'passage' | 'nos';
  note: NoteMain;
  /** La boîte a passé toute seule, restée trop longtemps au rupteur. */
  seul: boolean;
  /** Écart au bon régime, en tr/min : négatif trop tôt (ou moteur trop bas au vert), positif trop tard. */
  ecart: number;
}

/** Fait avancer le véhicule. Fourni par `createPilot` (src/drive/pilote.ts). */
export interface Pilot {
  readonly motion: DriveMotion;
  /** Accélération latérale réelle et plafond des pneus sur ce revêtement, en m/s². */
  readonly lateral?: number;
  readonly gripDisponible?: number;
  /** Impulsion du frein à main, consommée au prochain pas. */
  demanderDrift?(): void;
  /** Un appui sur DRIFT, là, maintenant, ferait partir la caisse. */
  readonly driftPret?: boolean;
  readonly contact?: number;
  /** Moteur et boîte (pilote de src/drive/pilote.ts) ; absent d'un pilote qui n'en tient pas. */
  readonly train?: DriveTrain;
  /** Roues motrices du véhicule (src/data/adherence.ts) : la scène fait tourner celles-là plus vite quand elles patinent. */
  readonly transmission?: Transmission;
  /** Demi-largeur et demi-longueur hors tout du véhicule posé, en mètres (marge au bord de la chaussée). */
  setSize?(halfWidth: number, halfLength: number): void;
  /** Départ arrêté. En campagne, grille centrée et départ dosé en assistée si le bord est interdit. */
  reset(s: number, grille?: 'centre' | 'sans-choc'): void;
  /**
   * Départ arrêté (src/drive/depart.ts) : tenu (vrai), le véhicule reste à l'arrêt quoi que demandent
   * les commandes ; l'accélérateur à la main fait seulement monter le régime à vide. Absent d'un pilote
   * qui ne sait pas tenir.
   */
  setHold?(held: boolean): void;
  /**
   * Météo de la sortie (src/data/adherence.ts) : à la main, elle abaisse l'adhérence, la motricité et le
   * freinage ; le pilote automatique règle sa vitesse dessus. Absent d'un pilote qui l'ignore.
   */
  setWeather?(weather: Weather): void;
  /** Avance de `dt` secondes (borné par l'appelant à 0,1 s). */
  step(dt: number, input: DriveInput, kind: 'car' | 'bike'): DriveMotion;
}

/**
 * Ce que le pilote sait du véhicule (src/drive/pilote.ts, `performanceDe`) : tiré du manifeste
 * (engine.power, performance) et de la boîte ; rien n'est écrit par véhicule dans le code.
 */
export interface DrivePerformance {
  kind: 'car' | 'bike';
  /** Masse en ordre de marche, en kg. */
  mass: number;
  /** Puissance, en chevaux. */
  power: number;
  /** Référence aérodynamique avant préparation. La carrosserie reste la même. */
  origine?: { power: number; topKmh: number; mass?: number };
  /** Vitesse de pointe en ligne droite, en km/h. */
  topKmh: number;
  /** Accélération latérale la plus forte à la main, en m/s². */
  grip: number;
  /** Vitesse au cadran (m/s) où le véhicule avance vraiment deux fois moins vite (`PILOT.allure`) ; absente : le cadran dit vrai. */
  allure?: number;
  gearbox: BoiteSpec;
  /** Demi-largeur et demi-longueur hors tout, en mètres (avant que le modèle soit posé : celles du genre de véhicule). */
  halfWidth: number;
  halfLength: number;
  /** Puissance ajoutée par le NOS, en part de la puissance (un kit nitro monté la grossit). */
  nosBoost?: number;
  /** Roues motrices (`performance.transmission` du manifeste ; absente : src/data/adherence.ts, TRANSMISSION_PAR_DEFAUT). */
  transmission?: Transmission;
}

export type CreatePilot = (rail: Rail, performance?: DrivePerformance) => Pilot;

/** Vitesse lue au cadran, en m/s : ce que montrent, font entendre et ressentir l'écran, le son et la caméra. */
export const vitesseLue = (motion: Pick<DriveMotion, 'speed' | 'cadran'>): number => motion.cadran ?? motion.speed;

/** Les six caméras du § 5.5. */
export type CameraId = 'poursuite' | 'rasante' | 'avant' | 'embarquee' | 'travelling' | 'orbite';

export const CAMERA_IDS: readonly CameraId[] = ['poursuite', 'rasante', 'avant', 'embarquee', 'travelling', 'orbite'];

/** Ce que la caméra doit savoir du véhicule, dans le repère de la carte. */
export interface VehicleFrame {
  kind: 'car' | 'bike';
  /** Point au sol, au centre de l'empattement. */
  position: Vec3;
  heading: number;
  /** Pente de la route plus plongée de caisse. */
  pitch: number;
  roll: number;
  halfLength: number;
  halfWidth: number;
  height: number;
}

/** Réglage de la caméra d'orbite, tenu par le geste du joueur. */
export interface OrbitView {
  /** Angle autour du véhicule, en radians, 0 derrière lui. */
  yaw: number;
  /** Élévation, en radians. */
  pitch: number;
  /** Distance, en mètres. */
  distance: number;
}

/** Plan rendu par une caméra. */
export interface CameraShot {
  position: Vec3;
  target: Vec3;
  /** Champ vertical, en degrés. */
  fov: number;
  /**
   * Inclinaison de l'image autour de l'axe de visée, en radians, appliquée après la visée
   * (`camera.rotateZ`) : positive, la caméra penche vers sa gauche. Absente : droite.
   */
  roll?: number;
}

/**
 * Plan d'une caméra à un instant. Fourni par src/drive/cameras.ts. `time` est le temps de sortie, en
 * secondes ; `out` est rempli et rendu (aucune allocation par image).
 */
export type CameraShotOf = (
  id: CameraId,
  frame: VehicleFrame,
  motion: DriveMotion,
  rail: Rail,
  time: number,
  orbit: OrbitView,
  out: CameraShot,
) => CameraShot;

/** Mode réalisateur : choisit la caméra tout seul. Fourni par `createDirector` (src/drive/realisateur.ts). */
export interface Director {
  /** Caméra à montrer à l'instant `time` ; change de plan de temps en temps, jamais plus d'une fois par seconde. */
  pick(time: number, motion: DriveMotion, pose: RailPose): CameraId;
  reset(): void;
}

export type CreateDirector = () => Director;

export type Weather = 'sec' | 'pluie' | 'neige';

/** Ce que la scène publie pour l'interface, quatre fois par seconde au plus. */
export interface DriveTelemetry {
  /** La carte et le véhicule sont posés, la première image est rendue. */
  ready: boolean;
  /** Le chargement a échoué (carte absente, hors ligne à la première sortie). */
  failed: boolean;
  speedKmh: number;
  /** Abscisse, en mètres. */
  s: number;
  /** Part du parcours faite, de 0 à 1. */
  progress: number;
  /** Vitesse conseillée dans le virage en km/h, nulle en dehors du freinage. */
  cibleVirage?: number;
  /** Inviter à relâcher les gaz après plusieurs impacts sans correction. */
  relance?: boolean;
  /** Sortie finie : bout d'un parcours ouvert, ou arrivée propre au départ passée (le véhicule roule encore). */
  finished: boolean;
  /** Départ arrêté (src/drive/depart.ts) : « attente », « feux », « parti » ou « arrive » ; absent : « attente ». */
  depart?: PhaseDepart;
}

/**
 * État de la sortie, tenu par src/state/drive.ts (`useDrive`, jamais sauvegardé sauf la météo et la
 * caméra préférées). L'interface écrit les commandes ; la scène les lit à chaque image par
 * `useDrive.getState()` et publie la télémétrie par `setTelemetry`.
 */
export interface DriveStore {
  /** Carte de la sortie en cours, ou `null` au garage. */
  map: MapId | null;
  /** Départ choisi (MapStart.id), ou `null` pour le premier. */
  start: string | null;
  camera: CameraId;
  /** Mode réalisateur : la caméra change toute seule. */
  director: boolean;
  weather: Weather;
  input: DriveInput;
  orbit: OrbitView;
  /** Ralenti (appui long). */
  slow: boolean;
  paused: boolean;
  telemetry: DriveTelemetry;
  setTelemetry: (telemetry: DriveTelemetry) => void;
  /** La scène n'a pas pu se poser (route absente, hors ligne à la première sortie, erreur de rendu). */
  fail: () => void;
}

/**
 * Attributs que la scène pose sur son élément racine (classe `drive-stage`), pour les parcours :
 * `data-sortie` (« chargement », « prete » ou « erreur »), `data-carte`, `data-vehicule`, `data-s`
 * (abscisse arrondie au mètre), `data-vitesse` (km/h arrondis), `data-camera`, `data-troncons`
 * (nombre de tronçons chargés), `data-meteo`, `data-depart` (phase du départ arrêté) et `data-chrono`
 * (chrono en dixièmes de seconde).
 */
export const DRIVE_STAGE_CLASS = 'drive-stage';
