// Le pilote (§ 5.5, lot 1) : fait avancer le véhicule sur le rail, tout seul ou à la main.
//
// Pilote automatique : une balade. Croisière à la vitesse limite quand la carte la connaît
// (OpenStreetMap), sinon selon la route (50 km/h en agglomération ; 70, 80 ou 90 km/h hors
// agglomération selon la largeur de la chaussée), vitesse réglée d'avance sur la courbure
// (accélération latérale plafonnée à PILOT.lateral m/s²), freinage anticipé et doux (profil de vitesse
// calculé une fois à rebours, à PILOT.plannedBrake m/s²), reprise franche dans la limite du moteur,
// arrêt au bout d'un parcours ouvert.
//
// À la main : accélérateur, frein, roue libre (frein moteur), NOS. La poussée vient du moteur du
// véhicule (`DrivePerformance`, tirée du manifeste par `performanceDe`) : puissance constante
// bornée par l'adhérence au départ, résistance de l'air réglée pour que l'équilibre tombe juste
// au-dessus de la vitesse de pointe, limiteur à la vitesse de pointe. Aux passages de rapport la
// poussée est presque coupée (PILOT.engine.cut) : ça se sent. Aucun frein posé par l'app (demande du
// 16 novembre 2026 : « Le fait de cogner ralentira mais pas de freins auto ») : le gaz et le frein
// sont ceux du joueur ; trop vite dans une courbe, le véhicule élargit, frotte le bord, et c'est ce
// frottement qui le ralentit. Aucune collision : il n'y a rien d'autre sur la route.
//
// Direction à la main (`DriveInput.assist` absent ou faux, par défaut) : le joueur tient le braquage.
// Modèle dans le repère de la route : abscisse s, écart latéral e, cap relatif ψ à la tangente. Le
// volant (le manche, lissé) donne une courbure (`courbureVolant` : sensibilité qui baisse avec la
// vitesse, bornée par le braquage du véhicule) ; l'adhérence (`performance.grip`) borne la courbure
// obtenue (`courbureTenue` : au-delà, sous-virage, `DriveMotion.slip` monte) ; ψ suit la différence
// entre cette courbure et celle de la route, e suit ψ (`avanceLibre`). Sans braquer dans un virage,
// le véhicule va vers le bord extérieur ; manche lâché, son cap revient dans l'axe de la route, sans le
// ramener au milieu (`courbureStable`). Au bord
// (`bordLibre`, laneLimits moins ce que le cap fait déborder les coins), il frotte : son cap revient le
// long du bord, il perd de la vitesse (franchement de face, peu en effleurant), jamais d'arrêt net ni
// de recul. Direction assistée (`assist` vrai) : la même physique, braquée par une aide qui vise la
// place d'avant (trajectoire, manche ou bords demandés, `courbureAssistee`) ; le pilote automatique,
// lui, ne change pas.
//
// Moteur et boîte (`train`) : la boîte de src/drive/boite.ts avance à chaque sous-pas ; c'est la
// seule vérité du régime et du rapport (compte-tours, son du moteur, coupure aux passages).
//
// NOS (à la main) : chaque nouvel appui (DriveInput.nos) envoie une poussée de PILOT.nos.duration s
// (puissance relevée, vitesse de pointe relevée, plein gaz) tant que la réserve tient ; la réserve se
// vide pendant la poussée et se recharge seule, lentement.
//
// Boîte à la main (`DriveInput.manuelle`, ligne droite départ arrêté) : le joueur passe ses rapports et tient son
// régime au feu vert ; chaque geste est noté (`train.main`) et la note fait la durée du passage, la poussée du
// départ ou celle du NOS, qui a deux envois par course, sans recharge. Réglages : src/data/rodeo.ts.
//
// Placement : la route est dégagée, on prend toute sa largeur. Le véhicule suit une trajectoire de
// route dégagée (`createRacingLine`), calculée une fois : une ficelle tendue entre les bords, au
// milieu sur les longues lignes droites, et dans les virages large à l'entrée, à la corde, large à la
// sortie ; lisse, sans à-coup latéral. Sa courbure, plus douce que celle de la route, fait la vitesse
// de passage en courbe (profils). Elle est bornée par la largeur réelle de la chaussée moins la
// demi-largeur du véhicule (`setSize`, sinon celle de son genre) et une garde, plus grande à
// l'extérieur des courbes (les coins du véhicule débordent, la chaussée dessinée suit des cordes de
// 4 m), resserrée un peu avant et après les rétrécissements. En pilote automatique, le véhicule la
// suit avec un ressort amorti et ne quitte jamais la chaussée. En direction assistée, l'aide braque
// vers la place visée : le placement demandé va jusqu'au bord gauche ou droit de la chaussée ; sans
// demande, la même trajectoire que le pilote ; au manche (`steer`), le placement est progressif : la
// place visée glisse progressivement (toute la largeur en une seconde, moins vite à basse
// vitesse, rien à l'arrêt), tient au lâcher, puis revient doucement sur la trajectoire (`pasPlacement`).
//
// Caisse : `roll` est la rotation autour de l'axe avant (+X) du véhicule, au sens direct de three.js :
// positif, le toit part vers la droite (+Z du véhicule). Une voiture roule vers l'extérieur du virage
// (ressort amorti), d'autant plus qu'elle est souple (peu d'adhérence) : de l’ordre de 1 à 2° en
// pilote automatique, 2,5 à 3° à la limite (`carRollOf`) ; une moto s'incline vers l'intérieur (angle
// d'équilibre atan(v²κ/g), un peu appuyé, jusqu'à 45° et plus à la limite), un peu avant la corde
// (courbure à venir) en pilote automatique, selon la courbure réellement prise à la main. `dive` est la rotation autour de l'axe latéral, positive nez en l'air (cabrage),
// négative au freinage (plongée). Virage : la courbure de la trajectoire réellement suivie (celle de la
// route, plus le changement de place) donne le braquage des roues avant (`steer`, angle d'Ackermann sur
// l'empattement du genre de véhicule) ; le changement de place fait pivoter le véhicule (`yaw`) au lieu
// de le faire glisser en crabe. Tout s'efface à l'arrêt.
//
// Adhérence (src/data/adherence.ts, demande du 17 novembre 2026) : la météo (`setWeather`) abaisse ce
// que tiennent les pneus. À la main : on glisse plus tôt sous la pluie, nettement plus sur la neige, les
// freinages s'allongent ; la poussée au-delà de la motricité fait patiner les roues motrices
// (`DriveMotion.spin`) ; chaque essieu tient en courbe ce que la poussée, le frein et le report de
// charge lui laissent (ellipse d'adhérence) : quand l'arrière tient moins que l'avant ne tire, la caisse
// pivote (`DriveMotion.drift`, comprise dans `yaw`), rattrapable en contre-braquant, et l'aide la
// retient avant le tête-à-queue ; une traction sous-vire sous la poussée ; une moto glisse un peu de
// l'arrière. Jamais de frein posé par l'app : la caisse en travers frotte et perd de
// la vitesse, comme au bord. Le pilote automatique règle sa vitesse sur la météo et ne glisse jamais.
//
// Préparation (src/data/preparation.ts, demande du 18 novembre 2026) : les pneus, leur largeur et
// l'assiette du build changent l'adhérence et la motricité selon la météo (`PreparationRoute`, portée par
// `PerformanceRoute.preparation`), et le roulis d'une voiture. Le véhicule d'origine n'y change rien. Le
// pilote automatique lève le pied sur de mauvais pneus, jamais plus vite sur de bons.
//
// Drift au frein (src/data/adherence.ts, `DRIFT` ; demande du 18 novembre 2026) : à la main, un coup de frein
// bref (relâché avant `DRIFT.coup` s), à bonne vitesse et le manche braqué, bloque l'arrière : la caisse part du
// côté du virage (`glisse`). La glisse se tient ensuite au gaz, tant que le véhicule tourne : la dérive suit un
// angle visé, que le gaz ouvre selon la courbe prise (et les roues motrices, la météo) et que le manche règle
// (braqué dans le virage au-delà de ce que demande la route, plus d'angle ; contre-braqué, moins) ; la marche,
// elle, suit le volant dans la limite de l'avant. Gaz relâché ou virage fini, la caisse se remet droite et la
// conduite d'avant reprend ; le bord ou un freinage tenu l'arrêtent aussi. L'angle ne dépasse jamais `DRIFT.assiste` :
// pas de tête-à-queue, quel que soit le geste (retour du 24 décembre 2026). Une moto ne glisse que
// peu. Un freinage tenu, ou sans braquer, freine comme avant ; le pilote automatique ne
// drifte jamais (les temps de référence ne changent pas).
//
// Le bouton DRIFT (`demanderDrift`, puis `DriveInput.drift` tant que le doigt reste dessus) lance la même glisse sans
// toucher au frein, manche braqué ou véhicule en appui (`driftPret` : l'appui agirait). Bref, elle se tient ensuite au
// gaz, comme ci-dessus ; tenu, l'angle reste, contre de la vitesse, jusqu'au relâcher, qui la referme en douceur.
//
// Tout est déterministe : l'intégration se fait en sous-pas d'au plus 1/120 s, quel que soit `dt`.
// `step` n'alloue rien.

import { familleOf } from '../data/moteurs.ts';
import { optimisationMoteur } from '../data/optimisation.ts';
import { adherenceMeteo, DRIFT, FREINAGE, MOTRICITE, PREPARATION_ORIGINE, PRUDENCE_AUTO, SURVIRAGE, TRANSMISSION_PAR_DEFAUT, type PreparationRoute, type Transmission } from '../data/adherence.ts';
import { boiteDuVehicule, vitesseMaxBoite } from '../data/boites.ts';
import { DEPART_MAIN, NOS_MAIN, PASSAGE_MAIN, type NoteMain } from '../data/rodeo.ts';
import { boiteBoostee, CIBLE, partBoost, versCible } from '../data/boost.ts';
import { computePrep, puissanceBoostee } from '../data/enginePrep.ts';
import { preparationDe } from '../data/preparation.ts';
import type { Build, VehicleManifest } from '../data/vehicleTypes.ts';
import { essoufflement, etatInitial, fenetreDepart, fenetreNos, fenetrePassage, fenetrePremiere, monterALaMain, noteRegime, pasBoite, passageDuRapport, regimeRoues, zonesCadran, type SortieBoite } from './boite.ts';
import type { DriveInput, DriveMotion, DrivePerformance, DriveTrain, Pilot, Rail, RailPose, TrainMain, Weather } from './contrat.ts';
import { createPose } from './rail.ts';

export const PILOT = {
  /**
   * Allure sur une route à virages : le véhicule avance moins vite que ne le dit le cadran, et d'autant moins qu'il va vite
   * (retour du 24 décembre 2026 : « réduire la vitesse à laquelle le véhicule avance pour mieux gérer les virages tout en
   * gardant une impression de vitesse »). À cette vitesse-ci au cadran (m/s), il avance deux fois moins vite ; à 50 km/h,
   * presque pareil. Moteur, rapports, motricité, son et caméra vivent à la vitesse du cadran ; la route, les pneus en
   * virage et les bords, à la vraie. Pas en Rodéo (`performanceDe`) : une ligne droite n'a pas de virage.
   */
  allure: 70,
  /** Croisière en agglomération, km/h. */
  urbanKmh: 50,
  /** Croisière hors agglomération : chaussée large (≥ wideWidth m, deux voies et plus), courante, étroite (< narrowWidth m). */
  wideKmh: 90,
  roadKmh: 80,
  narrowKmh: 70,
  wideWidth: 6.5,
  narrowWidth: 5.5,
  /** Accélération latérale visée en courbe, m/s² (rond-point de 17 m : ≈ 27 km/h). */
  lateral: 3.2,
  /** Freinage prévu par le profil, m/s² : doux. */
  plannedBrake: 2,
  /** Freinage de confort du pilote de balade, avant correction météo (m/s²). */
  autoBrake: 7,
  /** Freinage le plus fort du pilote automatique, m/s². */
  maxBrake: 4.5,
  /** Reprise la plus franche, m/s² ; en deçà, la part du moteur que le pilote prend (il ne roule jamais à fond). */
  accel: 4,
  autoShare: 0.6,
  /** Variation d'accélération la plus forte, m/s³ (pas d'à-coup). */
  jerk: 5,
  /** Gain de l'asservissement de vitesse, 1/s. */
  gain: 1.5,
  /** Anticipation : le pilote suit le profil à l'endroit où il sera dans ce délai, s (compense le retard du freinage progressif). */
  anticipation: 0.7,
  /**
   * Conduite à la main : frein (m/s²), roue libre (frein moteur, m/s²), vitesse de pointe et
   * adhérence d'un véhicule sans performances déclarées, freinage prévu par l'enveloppe, à-coups.
   * Le frein moteur est fort exprès (24 décembre 2026) : lever le pouce doit suffire à préparer un virage.
   */
  manual: { brake: 10, coast: 3, topKmh: 120, lateral: 4.5, jerk: 24 },
  /** Grille sans contact : distance observée (m), part de l'adhérence latérale, dosage des gaz (s). */
  departPropre: { distance: 60, marge: 0.92, dosage: 0.38 },
  // Délai à l'arrêt (s), vitesse de recul (m/s), accélération et arrêt (m/s²).
  reverse: { delay: 0.42, maxSpeed: 3.3, accel: 2.4, stop: 5.5 },
  /**
   * Direction à la main. En courbe, les pneus tiennent `tenue` fois l'adhérence du catalogue (retours des 23 et 24 décembre
   * 2026 : « elle tourne pas assez même en braquant à fond ») ; manche à fond, le volant demande `fullGrip` fois cette
   * adhérence (au plus le braquage le plus fort du véhicule ; sous `slowSpeed` m/s, la sensibilité ne monte plus) : au-delà
   * de ce qu'ils tiennent, les pneus frottent et ralentissent la voiture, de `perte` m/s² au plus au sec. Réponse du volant :
   * exposant `expo.vif` jusqu'à `expo.de` m/s, `expo.calme` à partir de `expo.a` m/s (une petite correction à 180 km/h ne
   * déporte pas la voiture). Le volant suit le manche en `tauIn` s et revient au neutre en `tauOut` s ; cap relatif le
   * plus fort (rad). Bord : retour du cap le long du bord (s), part de la vitesse perdue de face,
   * frottement (m/s²) au-delà d'un angle d'appui (rad). Glissement : dépassement de l'adhérence qui
   * donne un glissement franc (part), lissage (s) ; au bord : glissement de base, gain par radian
   * d'appui, vitesse où il est plein (m/s). Direction assistée : temps de retour sur la place visée et
   * de mise en cap (s), cap visé le plus fort (rad), cap rendu au pilote automatique : lissage (s).
   */
  free: {
    tenue: 2,
    fullGrip: 2.45,
    perte: 2,
    slowSpeed: 4,
    expo: { vif: 1.15, calme: 2.5, de: 110 / 3.6, a: 180 / 3.6 },
    tauIn: 0.08,
    tauOut: 0.12,
    yawMax: 0.6,
    edge: {
      tau: 0.15, face: 0.7, rub: 0.85, touch: 0.01,
      // En glisse, ce que l'arrière de la caisse garde de marge devant l'obstacle, en mètres.
      coin: 0.1,
      // Angles en radians. À 5° ou moins, seul le frottement agit.
      angleDoux: Math.PI / 36, angleChoc: 0.15, plein: 0.29,
      // Durées en secondes. L’appui continu coûte après un quart de seconde.
      appui: 0.25, reprise: 0.95,
      // Deux chocs distincts à plein gaz sans action sur la direction.
      chocFort: 0.205, vitesseChoc: 16, intervalle: 2,
    },
    /**
     * Sur le trottoir ou l'accotement : ce qu'il ralentit, toute la voiture dessus (m/s²) ; la secousse d'une bordure de
     * `haute` m à `vitesse` m/s et plus : la caisse roule et se cabre de `secousse` rad ; une montée compte de nouveau une
     * fois le flanc revenu de `retour` m sur la chaussée.
     */
    trottoir: { frein: 1.5, haute: 0.14, vitesse: 8, secousse: 0.012, retour: 0.1 },
    slip: { over: 0.6, tau: 0.08, edge: 0.35, edgeGain: 4, edgeSpeed: 8 },
    /**
     * Stabilité (24 décembre 2026 : « améliorer la stabilité en drift et en virage, sans que ça fasse tout seul ») : le cap
     * revient de lui-même dans l'axe de la route en `temps` s, manche au neutre. L'effet s'efface à mesure que le manche
     * s'engage : plus rien à `plein` de sa course (en butée, la voiture tourne autant que sans lui) ; caisse en travers, il
     * n'en perd que `glisse`. Rien ne suit la courbe : sans braquer, on sort du virage.
     */
    stable: { temps: 0.7, plein: 0.9, expo: 3, glisse: 0.3 },
    assist: { lateralTime: 0.6, headingTime: 0.15, yawMax: 0.35 },
    handover: 0.5,
  },
  /**
   * Moteur : rendement de la transmission, plafond d'accélération au départ (adhérence, cabrage d'une
   * moto) en m/s², équilibre de l'air au-dessus de la vitesse de pointe, roulement (m/s²), part de la
   * poussée gardée pendant un passage de rapport, bande du limiteur (part de la vitesse de pointe).
   */
  engine: { efficiency: 0.88, launch: { car: 8.5, bike: 8.4 }, dragMargin: 1.06, rolling: 0.12, cut: 0.12, limiter: 0.02 },
  /**
   * NOS : puissance ajoutée (part de la puissance), poussée ajoutée au moins (m/s², pour qu'il se sente
   * aussi sur une petite cylindrée : 45 % de 50 ch, c'est peu), vitesse de pointe relevée (facteur), durée
   * d'une poussée (s), réserve vidée par seconde de poussée, rechargée par seconde, réserve minimale pour
   * partir, temps de montée de l'effet (s).
   */
  nos: { boost: 0.45, pousseeMin: 2.2, topRatio: 1.1, duration: 3, drain: 1 / 6.5, recharge: 1 / 50, minReserve: 0.12, ramp: 0.25 },
  /**
   * Placement latéral : pulsation du ressort (rad/s), vitesse latérale la plus forte (m/s, et en
   * part de la vitesse), avance de la visée (s), retrait d'un placement demandé au bord (m), garde
   * entre le flanc et le bord (m), en courbe : rentrée de la chaussée dessinée (m², fois la courbure)
   * et débord le plus fort compté (m). Au manche (`DriveInput.steer`) : temps pour balayer toute la
   * largeur utile manche à fond (s), vitesse sous laquelle tout ralentit en proportion (m/s ; à
   * l'arrêt, rien ne bouge), tenue au lâcher (s), constante de temps du retour sur la trajectoire (s).
   */
  lane: {
    omega: 3,
    maxRate: 2.5,
    maxRatePerSpeed: 0.15,
    lead: 0.3,
    request: 0.15,
    /** Réserve pour les coins de la caisse au point de corde, en mètres. */
    assistInset: 0.45,
    clearanceCar: 0.4,
    clearanceBike: 0.45,
    chordInset: 2,
    curveMax: 1,
    steerFull: 1,
    steerSpeed: 6,
    steerHold: 1.2,
    steerReturn: 3,
  },
  /**
   * Trajectoire de route dégagée : pas (m), bornes resserrées sur ± `erode` pas (rétrécissements
   * adoucis par la fabrication), itérations et facteur de relaxation de la ficelle tendue, rappel
   * vers le milieu (au milieu sur les longues lignes droites), lissage de sa courbure (± pas).
   */
  line: { step: 4, erode: 3, iterations: 700, relax: 1.7, center: 0.003, smooth: 2 },
  /** Demi-largeur et demi-longueur d'un véhicule avant que son modèle soit posé, m. */
  halfWidth: { car: 0.95, bike: 0.45 },
  halfLength: { car: 2.2, bike: 1.05 },
  /**
   * Roulis de caisse d'une voiture (`carRollOf`) : à la limite d'adhérence, roulis d'une voiture raide
   * et d'une voiture souple (rad), adhérences (m/s²) qui les bornent, exposant supérieur à 1 pour adoucir les petits
   * mouvements autour du point milieu, plafond et amortissement critique.
   */
  roll: { manualShare: 0.48, atLimitStiff: 0.044, atLimitSoft: 0.052, gripStiff: 10, gripSoft: 5, exponent: 1.12, max: 0.055, omega: 13, damping: 1 },
  /**
   * Inclinaison d'une moto : plafond (rad), temps de réponse (s), appui ajouté à l'angle d'équilibre
   * (facteur de l'accélération latérale), anticipation sur la courbure à venir (s).
   */
  lean: { max: 0.87, tau: 0.22, gain: 1.2, anticipation: 0.4 },
  /**
   * Virage : empattement par genre (m), braquage physique le plus fort (rad), lissages de la vitesse
   * latérale, de la courbure suivie et du braquage (s), cap ajouté par un changement de place le plus
   * fort (rad), vitesse sous laquelle cap et braquage s'effacent (m/s).
   */
  steer: { wheelbase: { car: 2.6, bike: 1.45 }, max: 0.6, lateralTau: 0.12, curveTau: 0.08, tau: 0.12, yawMax: 0.105, fade: 2 },
  /** Plongée et cabrage : rad par m/s², plafond, ressort. */
  dive: { gainCar: 0.0018, gainBike: 0.003, max: 0.035, omega: 10, damping: 1 },
  /** Lissage de l'accélération ressentie par les caméras, s. */
  pullTau: 0.5,
  /** Pas du profil de vitesse, m. */
  profileStep: 1,
  /** Sous-pas d'intégration le plus long, s. */
  substep: 1 / 120,
} as const;

/** Masse et puissance d'un véhicule sans performances déclarées. */
const DEFAULT_BODY = { car: { mass: 1200, power: 100 }, bike: { mass: 280, power: 60 } } as const;

/** Un cheval-vapeur, en watts. */
const HP = 735.5;

/** Performances et préparation pour la route (pneus, largeur, assiette : src/data/preparation.ts). */
export interface PerformanceRoute extends DrivePerformance {
  /** Absente : le véhicule d'origine. */
  preparation?: PreparationRoute;
}

/**
 * Performances d'un véhicule pour la route, tirées de son manifeste : puissance (`engine.power`,
 * préparation du build comprise : reprogrammation, carburation, et les pièces optimisées sur l'établi,
 * src/data/optimisation.ts, que computePrep cumule), masse, vitesse de pointe,
 * adhérence, boîte ; un kit nitro monté grossit la poussée du NOS. Ce qui manque prend la valeur
 * d'un véhicule moyen de son genre. La vitesse de pointe est bornée par la boîte. Les pneus, leur
 * largeur et l'assiette du build (`preparation`) jouent selon la météo.
 */
export function performanceDe(
  vehicle: Pick<VehicleManifest, 'kind' | 'engine' | 'performance'> & Partial<Pick<VehicleManifest, 'wheels'>>,
  build?: Partial<Build>,
): PerformanceRoute {
  const kind = vehicle.kind;
  const spec = vehicle.performance;
  const part = partBoost(build);
  const boite = boiteDuVehicule(vehicle);
  const prep = computePrep(vehicle, build);
  const famille = familleOf(vehicle);
  const masseSerie = spec?.mass ?? DEFAULT_BODY[kind].mass;
  const allege = famille && build?.parts ? optimisationMoteur(famille, build).allege : 0;
  const hp = prep?.prepared ?? DEFAULT_BODY[kind].power;
  // Le véhicule à son niveau (src/data/boost.ts) tient lieu de série : sa pointe, sa boîte et sa traînée partent de là.
  const pointeSerie = Math.min(spec?.topKmh ?? PILOT.manual.topKmh, vitesseMaxBoite(boite) / PILOT.nos.topRatio);
  const serie = versCible(pointeSerie, CIBLE.topKmh, part);
  const gearbox = boiteBoostee(boite, serie / pointeSerie, part);
  const origine = prep ? (part > 0 ? puissanceBoostee(vehicle, build) : prep.origin) : hp;
  // La puissance requise contre l'air croît comme le cube de la vitesse.
  // Une préparation peut exploiter la marge du dernier rapport, sans dépasser le rupteur.
  const top = Math.min(vitesseMaxBoite(gearbox), serie * Math.cbrt(hp / origine));
  return {
    kind,
    mass: masseSerie - allege,
    power: hp,
    origine: { power: origine, topKmh: serie, mass: masseSerie },
    topKmh: top,
    grip: versCible(spec?.grip ?? PILOT.manual.lateral, CIBLE.grip, part),
    gearbox,
    halfWidth: PILOT.halfWidth[kind],
    halfLength: PILOT.halfLength[kind],
    nosBoost: PILOT.nos.boost + (prep?.nitro ?? 0) / hp,
    // Une moto pousse toujours par l'arrière.
    transmission: kind === 'bike' ? 'propulsion' : (spec?.transmission ?? TRANSMISSION_PAR_DEFAUT[kind]),
    preparation: preparationDe({ kind, wheels: vehicle.wheels }, build),
  };
}

/** Les mêmes sur une route à virages, à l'allure réduite : course, drift, duel, balade, temps de référence. */
export function performanceRoute(vehicle: Parameters<typeof performanceDe>[0], build?: Partial<Build>): PerformanceRoute {
  return { ...performanceDe(vehicle, build), allure: PILOT.allure };
}

/** Préparation d'un véhicule pour la route (absente : celle d'origine, rien ne change). */
function preparationRoute(performance: Pick<PerformanceRoute, 'preparation'>): PreparationRoute {
  return performance.preparation ?? PREPARATION_ORIGINE;
}

/** Roues motrices d'un véhicule (celles du manifeste, sinon celles de son genre). */
export function transmissionDe(performance: Pick<DrivePerformance, 'kind' | 'transmission'>): Transmission {
  return performance.kind === 'bike' ? 'propulsion' : (performance.transmission ?? TRANSMISSION_PAR_DEFAUT[performance.kind]);
}

/**
 * Motricité (m/s²) : accélération la plus forte que les roues motrices transmettent, sous une météo, en
 * ligne droite (pneus, largeur et assiette du build comprises).
 */
export function motriciteDe(performance: Pick<PerformanceRoute, 'kind' | 'transmission' | 'preparation'>, weather?: Weather): number {
  const meteo = weather === 'pluie' || weather === 'neige' ? weather : 'sec';
  return MOTRICITE.reference[performance.kind] * MOTRICITE.transmission[transmissionDe(performance)] * adherenceMeteo(weather).adherence * preparationRoute(performance).motricite[meteo];
}

/** Part de l'adhérence du sec que gardent les pneus du véhicule sous une météo (préparation comprise). */
export function adherenceDe(performance: Pick<PerformanceRoute, 'preparation'>, weather?: Weather): number {
  const meteo = weather === 'pluie' || weather === 'neige' ? weather : 'sec';
  return adherenceMeteo(weather).adherence * preparationRoute(performance).tenue[meteo];
}

/**
 * Poussée (m/s²) que le couple du moteur peut donner en première, à plein gaz : c'est elle qui fait
 * patiner les roues quand elle dépasse la motricité (`MOTRICITE.couple`).
 */
export function pousseeDepart(performance: Pick<DrivePerformance, 'power' | 'mass' | 'gearbox'>): number {
  const box = performance.gearbox;
  const firstGear = kmh((box.kmhPar1000[0] ?? 10) * (box.passagePleinGaz / 1000));
  return (performance.power * HP * PILOT.engine.efficiency * MOTRICITE.couple) / (Math.max(50, performance.mass) * Math.max(3, firstGear));
}

/** Décélération du frein plein à la main (m/s²), sous une météo. */
export function freinDe(weather?: Weather): number {
  return PILOT.manual.brake * adherenceMeteo(weather).adherence;
}

/**
 * Patinage visé (de 0 à 1) : la poussée du moteur (m/s²) au-delà de la motricité `tenue` (m/s²), plein à
 * `MOTRICITE.plein` de dépassement.
 */
export function patinageDe(poussee: number, tenue: number): number {
  if (!(poussee > 0) || !Number.isFinite(tenue)) return 0;
  const t = Math.max(0.1, tenue);
  return Math.min(1, Math.max(0, (poussee - t) / (MOTRICITE.plein * t)));
}

/** Excès de la poussée du moteur (m/s²) sur la motricité `tenue` (m/s²), en part de celle-ci (0 : rien ne patine). */
export function excesDe(poussee: number, tenue: number): number {
  if (!(poussee > 0) || !Number.isFinite(tenue)) return 0;
  return Math.max(0, poussee / Math.max(0.1, tenue) - 1);
}

/**
 * Accélération latérale qu'un essieu tient (m/s²) : l'adhérence `mu`, multipliée par sa charge (1 sans
 * report) et réduite par la part `long` (de 0 à 1 et au-delà) prise en long par la poussée ou le frein.
 */
export function tenueEssieu(mu: number, charge: number, long: number): number {
  const u = Math.min(1, Math.max(0, Number.isFinite(long) ? long : 0));
  return Math.max(0, mu * charge * Math.sqrt(1 - u * u));
}

/** Performances par défaut (véhicule sans manifeste) : une voiture moyenne. */
export const DEFAULT_PERFORMANCE: DrivePerformance = performanceDe({ kind: 'car' });

const G = 9.81;
const kmh = (value: number) => value / 3.6;

/**
 * Croisière d'une section de route, en m/s : la vitesse limite quand la carte la connaît
 * (OpenStreetMap, plafonnée à la pointe de la conduite à la main), sinon selon la route.
 */
export function cruiseSpeed(pose: Pick<RailPose, 'urban' | 'width' | 'lanes' | 'limit'>, topKmh: number = PILOT.manual.topKmh): number {
  let wanted: number = PILOT.roadKmh;
  if (pose.limit && pose.limit > 0) wanted = pose.limit;
  else if (pose.urban) wanted = PILOT.urbanKmh;
  else if (pose.width < PILOT.narrowWidth) wanted = PILOT.narrowKmh;
  else if (pose.width >= PILOT.wideWidth && pose.lanes >= 2) wanted = PILOT.wideKmh;
  return kmh(Math.min(wanted, topKmh));
}

/** Centre de la voie où roule le véhicule (la voie de droite), en mètres vers la gauche de l'axe. */
export function laneCenter(pose: Pick<RailPose, 'width' | 'lanes'>): number {
  if (pose.lanes < 2) return 0;
  const lane = pose.width / pose.lanes;
  return -(pose.width / 2 - lane / 2);
}

/**
 * Écart le plus grand permis à l'axe, du côté le plus serré : la demi-chaussée moins la demi-largeur
 * du véhicule, la garde au bord et, en courbe, ce que les coins du véhicule débordent à l'extérieur
 * (flèche de sa demi-longueur) plus ce que la chaussée dessinée rentre (cordes de 4 m).
 */
export function laneBound(
  pose: Pick<RailPose, 'width'> & Partial<Pick<RailPose, 'curvature'>>,
  kind: 'car' | 'bike',
  halfWidth: number = PILOT.halfWidth[kind],
  halfLength: number = PILOT.halfLength[kind],
): number {
  const limits = laneLimits(pose, kind, halfWidth, halfLength, LIMITS);
  return Math.max(0, Math.min(-limits[0], limits[1]));
}

const LIMITS: [number, number] = [0, 0];

/**
 * Écarts permis à l'axe, [à droite (négatif), à gauche (positif)] : du côté de l'extérieur du virage,
 * les coins débordent et la chaussée dessinée rentre ; du côté de l'intérieur, rien de plus que la
 * garde. Chaussée trop étroite : les deux bornes se rejoignent au milieu de ce qui reste.
 */
export function laneLimits(
  pose: Pick<RailPose, 'width'> & Partial<Pick<RailPose, 'curvature'>>,
  kind: 'car' | 'bike',
  halfWidth: number,
  halfLength: number,
  out: [number, number],
): [number, number] {
  const clearance = kind === 'bike' ? PILOT.lane.clearanceBike : PILOT.lane.clearanceCar;
  const k = pose.curvature ?? 0;
  const L = PILOT.lane;
  const outward = Math.min(L.curveMax, Math.abs(k) * (L.chordInset + (halfLength * halfLength) / 2));
  const room = pose.width / 2 - halfWidth - clearance;
  // Virage à gauche (k > 0) : l'extérieur est à droite (écart négatif).
  let right = -(room - (k > 0 ? outward : 0));
  let left = room - (k < 0 ? outward : 0);
  if (right > left) right = left = (right + left) / 2;
  out[0] = right;
  out[1] = left;
  return out;
}

/**
 * À la main, ce que la place libre au-delà du bord de la chaussée (`RailPose.libreGauche`, `libreDroite`, m) ajoute aux
 * écarts de `laneLimits` : le flanc va jusqu'au bout de cette place. La garde au bord n'est rendue en entier que si
 * l'obstacle est au moins aussi loin qu'elle ; au ras de la chaussée (0), rien ne change.
 */
export function placeAuDela(libre: number | undefined, kind: 'car' | 'bike'): number {
  const l = libre !== undefined && libre > 0 ? libre : 0;
  return Math.min(2 * l, l + (kind === 'bike' ? PILOT.lane.clearanceBike : PILOT.lane.clearanceCar));
}

/** Placement au manche : la place visée, son poids face à la trajectoire, la tenue qui reste. */
export interface PlacementManche {
  /** Écart visé à l'axe, m, positif vers la gauche de la marche. */
  target: number;
  /** Sens du dernier geste et origine du glissé en mètres. */
  side: number;
  /** Part de la visée manuelle, progressive en sortie de zone morte. */
  influence: number;
  origin: number;
  /** 1 : la place du manche ; 0 : la trajectoire ; entre les deux, le retour en cours. */
  weight: number;
  /** Tenue au lâcher qui reste, s. */
  hold: number;
}

export function createPlacementManche(): PlacementManche {
  return { target: 0, side: 0, influence: 0, origin: 0, weight: 0, hold: 0 };
}

/**
 * Un sous-pas du placement au manche, fonction pure de l'état donné (modifié sur place) : manche
 * poussé (`steer`, −1 à gauche, 1 à droite), la place visée glisse progressivement ;
 * lâché, elle tient `steerHold` s, puis revient sur la trajectoire (`line`) avec la constante de temps
 * `steerReturn`. Tout ralentit sous `steerSpeed` m/s : à l'arrêt, rien ne bouge. Bornée par [lo, hi]
 * (laneLimits : droite négative, gauche positive). Rend l'écart visé, continu d'un pas à l'autre.
 */
export function pasPlacement(state: PlacementManche, steer: number, line: number, lo: number, hi: number, speed: number, h: number, position?: number): number {
  const L = PILOT.lane;
  const moving = Math.min(1, Math.max(0, speed) / L.steerSpeed);
  const push = Number.isFinite(steer) ? Math.max(-1, Math.min(1, steer)) : 0;
  if (Math.abs(push) > 1e-3) {
    // Reprendre à la position réelle si la visée précédente est du mauvais
    // côté du véhicule. Sinon il faudrait d'abord rembobiner tout l'écart
    // accumulé pendant le virage avant de pouvoir quitter la glissière.
    if (state.weight < 1) {
      state.target = position ?? (line + state.weight * state.influence * (state.target - line));
      state.origin = state.target;
      state.weight = 1;
    } else if (position !== undefined && state.side * push < 0) {
      state.target = state.origin = position;
    }
    // La course du pointeur fixe aussi la distance demandée. Maintenir
    // un léger écart, même longtemps, ne doit pas mener au trottoir.
    const largeur = Math.max(0, hi - lo);
    state.side = Math.sign(push);
    const amplitude = Math.abs(push);
    // Une correction infime conserve le suivi de la trajectoire en courbe.
    state.influence = Math.min(1, amplitude / 0.18);
    const bord = push > 0 ? lo : hi;
    const course = Math.min(Math.abs(bord - state.origin), 1.8 + largeur * amplitude ** 2);
    const destination = state.origin - Math.sign(push) * course * amplitude;
    const rate = Math.min(largeur, 6) * amplitude * (0.45 + 0.55 * Math.min(1, amplitude * 2.5)) / L.steerFull;
    state.target += clampTo(destination - state.target, rate * moving * h);
    state.hold = L.steerHold * Math.min(1, amplitude * 2);
  } else if (state.weight > 0) {
    // Au lâcher, ne pas finir tout le déplacement accumulé pendant que
    // les pneus étaient en appui. Garder une petite avance pour la fluidité.
    if (state.side !== 0 && position !== undefined && moving > 0) {
      state.target = position + clampTo(state.target - position, 0.15);
      state.side = 0;
    }
    if (state.hold > 0) state.hold = Math.max(0, state.hold - h * moving);
    else {
      state.weight *= Math.exp((-h * moving) / L.steerReturn);
      if (state.weight < 1e-3) state.weight = 0;
    }
  }
  state.target = Math.max(lo, Math.min(hi, state.target));
  return line + state.weight * state.influence * (state.target - line);
}

/** Trajectoire de route dégagée, échantillonnée tous les `step` mètres le long du rail. */
export interface RacingLine {
  readonly step: number;
  readonly loop: boolean;
  /** Écart à l'axe, m, positif vers la gauche de la marche. */
  readonly offset: Float64Array;
  /** Bornes visées (droite, négative ; gauche, positive), m. */
  readonly right: Float64Array;
  readonly left: Float64Array;
  /** Courbure de la trajectoire, 1/m, positive quand elle tourne à gauche. */
  readonly curvature: Float64Array;
}

/**
 * Trajectoire de route dégagée pour un véhicule : une ficelle tendue (relaxation projetée) entre les
 * bornes de la chaussée, rappelée doucement vers le milieu ; puis sa courbure, lissée.
 */
export function createRacingLine(rail: Rail, kind: 'car' | 'bike', halfWidth: number, halfLength: number): RacingLine {
  const P = PILOT.line;
  const loop = rail.loop;
  const n = loop ? Math.max(4, Math.round(rail.length / P.step)) : Math.max(2, Math.ceil(rail.length / P.step) + 1);
  const step = loop ? rail.length / n : rail.length / Math.max(1, n - 1);
  const cx = new Float64Array(n);
  const cz = new Float64Array(n);
  const nx = new Float64Array(n);
  const nz = new Float64Array(n);
  const lo = new Float64Array(n);
  const hi = new Float64Array(n);
  const pose = createPose();
  const lim: [number, number] = [0, 0];
  for (let i = 0; i < n; i += 1) {
    rail.poseAt(Math.min(rail.length, i * step), pose, 'trace');
    const [tx, , tz] = pose.tangent;
    const flat = Math.hypot(tx, tz) || 1;
    cx[i] = pose.position[0];
    cz[i] = pose.position[2];
    // Gauche de la marche : (tz, −tx).
    nx[i] = tz / flat;
    nz[i] = -tx / flat;
    laneLimits(pose, kind, halfWidth, halfLength, lim);
    lo[i] = lim[0];
    hi[i] = lim[1];
  }
  const at = (i: number) => (loop ? ((i % n) + n) % n : Math.min(n - 1, Math.max(0, i)));
  const right = new Float64Array(n);
  const left = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    let r = -Infinity;
    let l = Infinity;
    for (let k = -P.erode; k <= P.erode; k += 1) {
      r = Math.max(r, lo[at(i + k)]!);
      l = Math.min(l, hi[at(i + k)]!);
    }
    if (r > l) r = l = (r + l) / 2;
    right[i] = r;
    left[i] = l;
  }
  const offset = new Float64Array(n);
  for (let i = 0; i < n; i += 1) offset[i] = Math.max(right[i]!, Math.min(left[i]!, 0));
  const first = loop ? 0 : 1;
  const last = loop ? n : n - 1;
  for (let it = 0; it < P.iterations; it += 1) {
    for (let i = first; i < last; i += 1) {
      const a = at(i - 1);
      const b = at(i + 1);
      const ox = (cx[a]! + nx[a]! * offset[a]! + cx[b]! + nx[b]! * offset[b]!) / 2 - (cx[i]! + nx[i]! * offset[i]!);
      const oz = (cz[a]! + nz[a]! * offset[a]! + cz[b]! + nz[b]! * offset[b]!) / 2 - (cz[i]! + nz[i]! * offset[i]!);
      const pull = ox * nx[i]! + oz * nz[i]! - P.center * offset[i]!;
      offset[i] = Math.max(right[i]!, Math.min(left[i]!, offset[i]! + P.relax * pull));
    }
  }
  // Courbure de la trajectoire : angle entre deux cordes, par mètre ; lissée.
  const raw = new Float64Array(n);
  for (let i = first; i < last; i += 1) {
    const a = at(i - 1);
    const b = at(i + 1);
    const ux = cx[i]! + nx[i]! * offset[i]! - (cx[a]! + nx[a]! * offset[a]!);
    const uz = cz[i]! + nz[i]! * offset[i]! - (cz[a]! + nz[a]! * offset[a]!);
    const wx = cx[b]! + nx[b]! * offset[b]! - (cx[i]! + nx[i]! * offset[i]!);
    const wz = cz[b]! + nz[b]! * offset[b]! - (cz[i]! + nz[i]! * offset[i]!);
    const angle = Math.atan2(ux * wz - uz * wx, ux * wx + uz * wz);
    // Repère de la carte : un virage à gauche donne un produit vectoriel négatif.
    raw[i] = -angle / Math.max(1e-6, (Math.hypot(ux, uz) + Math.hypot(wx, wz)) / 2);
  }
  if (!loop && n > 2) {
    raw[0] = raw[1]!;
    raw[n - 1] = raw[n - 2]!;
  }
  const curvature = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    let sum = 0;
    for (let k = -P.smooth; k <= P.smooth; k += 1) sum += raw[at(i + k)]!;
    curvature[i] = sum / (2 * P.smooth + 1);
  }
  return { step, loop, offset, right, left, curvature };
}

/** Valeur d'un échantillonnage de la trajectoire à l'abscisse `s` (interpolée, rebouclée ou bornée). */
export function sampleLine(values: Float64Array, line: RacingLine, s: number): number {
  const n = values.length;
  let u = s / line.step;
  if (line.loop) {
    u = ((u % n) + n) % n;
    const i = Math.floor(u);
    const t = u - i;
    return values[i]! + (values[(i + 1) % n]! - values[i]!) * t;
  }
  u = Math.min(n - 1, Math.max(0, u));
  const i = Math.min(n - 2, Math.floor(u));
  const t = u - i;
  return values[i]! + (values[i + 1]! - values[i]!) * t;
}

/** Profil de vitesse du pilote automatique le long du rail, échantillonné tous les `step` mètres. */
export interface SpeedProfile {
  readonly step: number;
  /** Vitesse visée par le pilote automatique, m/s. */
  readonly auto: Float64Array;
}

/** Vitesse et pente (dv/ds) du profil à l'abscisse `s`, écrites dans `out` ([v, dv/ds]). */
export function sampleProfile(values: Float64Array, step: number, rail: Rail, s: number, out: [number, number]): [number, number] {
  const n = values.length;
  let u = s / step;
  if (rail.loop) u = ((u % (n - 1)) + (n - 1)) % (n - 1);
  else u = Math.min(n - 1, Math.max(0, u));
  const i = Math.min(n - 2, Math.floor(u));
  const t = u - i;
  const a = values[i]!;
  const b = values[i + 1]!;
  out[0] = a + (b - a) * t;
  out[1] = (b - a) / step;
  return out;
}

/**
 * Calcule une fois le profil du pilote automatique pour un véhicule : courbure et croisière, puis
 * freinage anticipé à rebours. À la main, aucun profil : le joueur freine lui-même.
 */
export function createSpeedProfile(rail: Rail, performance: PerformanceRoute = DEFAULT_PERFORMANCE, line?: RacingLine, weather?: Weather): SpeedProfile {
  const step = PILOT.profileStep;
  const n = Math.max(2, Math.ceil(rail.length / step) + 1);
  const auto = new Float64Array(n);
  const pose = createPose();
  const meteo = adherenceMeteo(weather);
  // Pneus moins bons que ceux d'origine sous cette météo : il lève le pied d'autant ; meilleurs : rien de plus.
  const prudence = Math.min(1, adherenceDe(performance, weather) / meteo.adherence);
  // Au sec, le plafond d'avant (PILOT.lateral) ; sous la pluie et sur la neige, une part de celui-ci.
  // Sur chaussée glissante, il garde une marge pour le cas où il n’arrondit pas tout le virage.
  const margeAxe = Math.sqrt(1 - meteo.adherence);
  const autoLateral = Math.min(PILOT.lateral, performance.grip) * meteo.lateraleAuto * prudence;
  for (let i = 0; i < n; i += 1) {
    rail.poseAt(Math.min(rail.length, i * step), pose);
    // Courbure de la trajectoire suivie quand on la connaît (plus douce que celle de la route).
    const k = Math.max(Math.abs(line ? sampleLine(line.curvature, line, i * step) : pose.curvature), Math.abs(pose.curvature) * margeAxe, 1e-6);
    // La croisière se lit au cadran, comme les panneaux de la route.
    auto[i] = Math.min(vitesseVraie(cruiseSpeed(pose, performance.topKmh), performance.allure) * meteo.croisiere, Math.sqrt(autoLateral / k));
  }
  const backward = (values: Float64Array, brake: number) => {
    if (!rail.loop) values[n - 1] = 0;
    // Boucle : deux tours à rebours, pour que le début du parcours voie la fin.
    const passes = rail.loop ? 2 : 1;
    for (let pass = 0; pass < passes; pass += 1) {
      for (let i = n - 2; i >= 0; i -= 1) {
        const next = rail.loop && i === n - 2 && pass > 0 ? values[0]! : values[i + 1]!;
        values[i] = Math.min(values[i]!, Math.sqrt(next * next + 2 * brake * step));
      }
      if (rail.loop) values[n - 1] = values[0]!;
    }
  };
  backward(auto, Math.min(PILOT.plannedBrake, PILOT.autoBrake * meteo.adherence * prudence * PRUDENCE_AUTO.freinPrevu));
  return { step, auto };
}

export interface PilotWithProfile extends Pilot {
  readonly profile: SpeedProfile;
  readonly line: RacingLine;
  readonly rail: Rail;
  readonly performance: PerformanceRoute;
  readonly train: DriveTrain & { readonly main: TrainMain };
  /** À la main : bord touché (−1 à droite, 1 à gauche, 0 libre) pendant le dernier pas. */
  readonly contact: number;
  /** Aide à la relance active après des chocs répétés à plein gaz. */
  readonly relance: boolean;
  /** Accélération latérale réellement prise (m/s², positive vers la gauche), au dernier sous-pas. */
  readonly lateral: number;
  /** Ce que les pneus tiennent en courbe à la main, sous cette météo (m/s²). */
  readonly gripDisponible: number;
  setSize(halfWidth: number, halfLength: number): void;
  setHold(held: boolean): void;
  setWeather(weather: Weather): void;
  /** Météo prise en compte. */
  readonly weather: Weather;
  /** Part de l'adhérence du sec que gardent les pneus sous cette météo (préparation comprise). */
  readonly adherence: number;
  /** Glisse lancée au frein ou au bouton (`DRIFT`) : 1 la caisse part à gauche, −1 à droite, 0 aucune. */
  readonly glisse: number;
}

function newMotion(allure?: number): DriveMotion {
  return { s: 0, speed: 0, get cadran() { return vitesseCadran(this.speed, allure); }, accel: 0, offset: 0, roll: 0, dive: 0, braking: false, finished: false, pull: 0, boost: 0, steer: 0, yaw: 0, slip: 0, drift: 0, spin: 0 };
}

/** La vitesse vraie (m/s) d'un véhicule dont le cadran dit `cadran` (m/s), à cette allure (`PILOT.allure` ; infinie : la même). */
export function vitesseVraie(cadran: number, allure = Infinity): number {
  return cadran / (1 + cadran / allure);
}

/** Ce que dit le cadran (m/s) à cette vitesse vraie (m/s) : l'inverse de `vitesseVraie`. */
export function vitesseCadran(vraie: number, allure = Infinity): number {
  return vraie / Math.max(0.05, 1 - vraie / allure);
}

/** Ce que vaut sur la route une accélération du cadran, à cette vitesse vraie (m/s) : la pente de `vitesseVraie`. */
function echelleAllure(vraie: number, allure = Infinity): number {
  return Math.max(0.05, 1 - vraie / allure) ** 2;
}

/** Accélération du moteur à plein gaz, avant la résistance de l'air (m/s²), et ce qui freine (m/s²). */
export interface EngineModel {
  /** À la vitesse `v` (m/s), au régime `rpm` (tr/min ; absent : puissance pleine), NOS envoyé ou non. */
  thrust(v: number, nos: boolean, rpm?: number, motricite?: number): number;
  resist(v: number): number;
  /** Vitesse que le limiteur ne laisse pas dépasser, m/s. */
  cap(nos: boolean): number;
}

/**
 * Part de la puissance disponible à un régime : la souplesse de la boîte au ralenti, pleine au
 * régime de passage à plein gaz et au-delà.
 */
export function powerShare(rpm: number, box: DrivePerformance['gearbox']): number {
  const x = (rpm - box.ralenti) / Math.max(1, box.passagePleinGaz - box.ralenti);
  return box.souplesse + (1 - box.souplesse) * Math.min(1, Math.max(0, x));
}

export function engineModel(performance: DrivePerformance): EngineModel {
  const E = PILOT.engine;
  const box = performance.gearbox;
  const watts = performance.power * HP * E.efficiency;
  const mass = Math.max(50, performance.mass);
  const top = kmh(performance.topKmh);
  // Caler la traînée une fois pour la carrosserie de série. La recalculer avec les
  // chevaux achetés absorbait une partie du gain, même en roue libre.
  const serie = performance.origine ?? performance;
  const wattsSerie = serie.power * HP * E.efficiency;
  const equilibrium = kmh(serie.topKmh) * E.dragMargin;
  const lastGear = box.kmhPar1000[box.kmhPar1000.length - 1] ?? 30;
  const topShare = powerShare((equilibrium * 3.6 * 1000) / lastGear, box);
  const drag = (wattsSerie * topShare) / (mass * equilibrium * equilibrium * equilibrium) - E.rolling / (equilibrium * equilibrium);
  // Un peu plus de couple au départ, toujours borné par la motricité du train moteur.
  // Le départ dépend du rapport poids/puissance, toujours sous la limite des pneus.
  const rapport = (performance.power / serie.power) * ((serie.mass ?? mass) / mass);
  const launch = E.launch[performance.kind] * Math.min(1.12, Math.cbrt(rapport));
  const boxTop = kmh(vitesseMaxBoite(box));
  const cap = (nos: boolean) => Math.min(boxTop, top * (nos ? PILOT.nos.topRatio : 1));
  const modele: EngineModel = {
    cap,
    resist: (v) => Math.max(0, drag) * v * v + (v > 0.05 ? E.rolling : 0),
    thrust(v, nos, rpm, motricite = Infinity) {
      const parPuissance = (watts * (rpm === undefined ? 1 : powerShare(rpm, box))) / (mass * Math.max(v, 0.5));
      let a = Math.min(launch, parPuissance);
      if (nos) {
        // NOS : sa part de puissance (et un départ un peu plus fort) ; ou, si c'est plus, `pousseeMin` de plus
        // que sans lui, plus ce qu'un kit nitro ajoute au-delà de la part de base. Limiteur et motricité bornent.
        const part = performance.nosBoost ?? PILOT.nos.boost;
        const serieNos = Math.max(Math.min(launch * 1.08, parPuissance * (1 + PILOT.nos.boost)), a + PILOT.nos.pousseeMin);
        // Une électrovanne dose le supplément du kit selon ce que les pneus peuvent
        // encore passer au sol. À saturation, on garde au moins la poussée de série.
        a = serieNos + Math.min(Math.max(0, motricite - serieNos), a * Math.max(0, part - PILOT.nos.boost));
      }
      // Limiteur : la poussée s'éteint en approchant de la vitesse de pointe.
      const limit = cap(nos);
      const band = limit * E.limiter;
      if (v > limit - band) a *= Math.min(1, Math.max(0, (limit - v) / band));
      return a;
    },
  };
  const { allure } = performance;
  if (allure === undefined) return modele;
  // Allure réduite : tout se calcule à la vitesse du cadran, puis se rend à l'échelle de la route.
  return {
    cap: (nos) => vitesseVraie(modele.cap(nos), allure),
    resist: (v) => echelleAllure(v, allure) * modele.resist(vitesseCadran(v, allure)),
    thrust(v, nos, rpm, motricite = Infinity) {
      const e = echelleAllure(v, allure);
      return e * modele.thrust(vitesseCadran(v, allure), nos, rpm, motricite / e);
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Virage (demande du 16 novembre 2026 : « voir la voiture qui tourne, roues plus direction ; moto ça
// penche ») : fonctions pures, sans allocation, appelées à chaque sous-pas par le bloc « Caisse ».

const clampTo = (value: number, max: number) => Math.max(-max, Math.min(max, value));

/**
 * Cap ajouté par un changement de place (rad, positif vers la gauche, comme `RailPose.heading`) :
 * atan(vitesse latérale / vitesse), borné à `PILOT.steer.yawMax`, effacé à l'arrêt.
 */
export function yawOf(lateralRate: number, speed: number): number {
  const S = PILOT.steer;
  const v = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  if (v <= 0 || !Number.isFinite(lateralRate)) return 0;
  return clampTo(Math.atan2(lateralRate, Math.max(v, S.fade)), S.yawMax) * Math.min(1, v / S.fade);
}

/**
 * Braquage des roues avant (rad, positif à gauche) qui fait suivre une courbure (1/m, positive à
 * gauche) : angle d'Ackermann atan(empattement × courbure), borné, effacé à l'arrêt.
 */
export function steerOf(curvature: number, speed: number, kind: 'car' | 'bike'): number {
  const S = PILOT.steer;
  if (!Number.isFinite(curvature) || !Number.isFinite(speed)) return 0;
  return clampTo(Math.atan(S.wheelbase[kind] * curvature), S.max) * Math.min(1, Math.max(0, speed) / S.fade);
}

/** Roulis d'une voiture à la limite d'adhérence (rad) : plus fort pour une voiture souple (peu d'adhérence). */
export function rollLimitOf(grip: number): number {
  const R = PILOT.roll;
  const soft = Math.min(1, Math.max(0, (R.gripStiff - grip) / (R.gripStiff - R.gripSoft)));
  return R.atLimitStiff + (R.atLimitSoft - R.atLimitStiff) * soft;
}

/**
 * Roulis visé d'une voiture (rad, positif toit à droite) pour une accélération latérale (m/s², positive
 * vers la gauche) : vers l'extérieur, `rollLimitOf(grip)` à la limite, une montée progressive avant.
 */
export function carRollOf(lateral: number, grip: number): number {
  const R = PILOT.roll;
  if (!Number.isFinite(lateral)) return 0;
  const g = Math.max(1, Number.isFinite(grip) ? grip : PILOT.manual.lateral);
  const x = Math.min(1, Math.abs(lateral) / g);
  return clampTo(Math.sign(lateral) * rollLimitOf(g) * Math.pow(x, R.exponent), R.max);
}

/** Inclinaison visée d'une moto (rad, négative vers la gauche) : angle d'équilibre, un peu appuyé, borné. */
export function bikeLeanOf(lateral: number): number {
  const L = PILOT.lean;
  if (!Number.isFinite(lateral)) return 0;
  return clampTo(-Math.atan((L.gain * lateral) / G), L.max);
}

// ---------------------------------------------------------------------------------------------
// Direction à la main (demande du 16 novembre 2026 : « on dirait qu'un auto pilot nous pilote encore
// un peu sur la direction ») : fonctions pures, sans allocation, appelées à chaque sous-pas.

/** Courbure la plus forte que le braquage du véhicule permet, 1/m. */
export function courbureBraquage(kind: 'car' | 'bike'): number {
  return Math.tan(PILOT.steer.max) / PILOT.steer.wheelbase[kind];
}

/** Courbure demandée volant à fond (1/m) : `fullGrip` fois l'adhérence du catalogue ; au pas, le braquage du véhicule. */
function courbureAFond(speed: number, grip: number, kind: 'car' | 'bike'): number {
  const F = PILOT.free;
  const v = Math.max(F.slowSpeed, Number.isFinite(speed) ? speed : 0);
  const g = Math.max(1, Number.isFinite(grip) ? grip : PILOT.manual.lateral);
  return Math.min(courbureBraquage(kind), (F.fullGrip * g) / (v * v));
}

/** Exposant de la réponse du volant à cette vitesse : vif en ville et en virage, calme à très grande vitesse. */
function exposantVolant(speed: number): number {
  const E = PILOT.free.expo;
  return E.vif + (E.calme - E.vif) * Math.min(1, Math.max(0, ((Number.isFinite(speed) ? speed : 0) - E.de) / (E.a - E.de)));
}

/**
 * Courbure demandée par le volant (1/m, positive à gauche) : `volant` de −1 (à fond à gauche) à 1 (à fond à droite),
 * comme le manche. C'est la seule courbe de réponse de la direction : le pouce, la souris, la manette et le clavier
 * arrivent ici en proportion de leur course.
 */
export function courbureVolant(volant: number, speed: number, grip: number, kind: 'car' | 'bike'): number {
  if (!Number.isFinite(volant) || volant === 0) return 0;
  const u = clampTo(volant, 1);
  return -Math.sign(u) * Math.pow(Math.abs(u), exposantVolant(speed)) * courbureAFond(speed, grip, kind);
}

/** Le volant (de −1 à 1) qui demande cette courbure (1/m, positive à gauche) : l'inverse de `courbureVolant`. */
export function volantPour(courbure: number, speed: number, grip: number, kind: 'car' | 'bike'): number {
  return -Math.sign(courbure) * Math.min(1, Math.abs(courbure) / courbureAFond(speed, grip, kind)) ** (1 / exposantVolant(speed));
}

/**
 * Stabilité de la direction libre : la courbure (1/m) qui ramène le cap relatif `psi` dans l'axe de la route. Elle ne connaît
 * ni la courbe de la route ni la place sur la chaussée : tenir le virage reste au joueur.
 */
export function courbureStable(volant: number, psi: number, speed: number, glisse: boolean): number {
  const T = PILOT.free.stable;
  const reste = 1 - (glisse ? T.glisse : 1) * Math.min(1, Math.abs(volant) / T.plein) ** T.expo;
  return (-psi * reste) / (T.temps * Math.max(PILOT.free.slowSpeed, speed));
}

/** Direction assistée : le placement au manche reste plus doux que le volant autour du neutre. */
function placementDoux(steer: number): number {
  return steer * (0.53 + 0.47 * steer * steer);
}

/** Courbure obtenue : celle demandée, bornée par l'adhérence (au-delà, le véhicule élargit). */
export function courbureTenue(demandee: number, speed: number, grip: number): number {
  if (!Number.isFinite(demandee)) return 0;
  const v2 = Number.isFinite(speed) ? speed * speed : 0;
  if (v2 < 1e-6) return demandee;
  return clampTo(demandee, Math.max(1, Number.isFinite(grip) ? grip : PILOT.manual.lateral) / v2);
}

/** Glissement des pneus en sous-virage, de 0 (ils tiennent) à 1 (ils glissent franchement). */
export function glissementSousVirage(demandee: number, speed: number, grip: number): number {
  if (!Number.isFinite(demandee) || !Number.isFinite(speed)) return 0;
  const ratio = (Math.abs(demandee) * speed * speed) / Math.max(1, Number.isFinite(grip) ? grip : PILOT.manual.lateral);
  return Math.min(1, Math.max(0, (ratio - 1) / PILOT.free.slip.over));
}

/** Ce que le cap relatif fait déborder les coins du véhicule sur le côté (m). */
export function debordCap(psi: number, halfWidth: number, halfLength: number): number {
  if (!Number.isFinite(psi)) return 0;
  return Math.max(0, halfLength * Math.abs(Math.sin(psi)) + halfWidth * (Math.cos(psi) - 1));
}

/** Mouvement libre dans le repère de la route, tenu par le pilote à la main. */
export interface EtatLibre {
  /** Écart à l'axe (m, positif à gauche) et cap relatif à la tangente (rad, positif à gauche). */
  offset: number;
  psi: number;
  /** Courbure obtenue au dernier pas (1/m, positive à gauche). */
  curvature: number;
  /** Bord touché : −1 à droite, 1 à gauche, 0 libre ; angle d'appui vers le bord (rad). */
  contact: number;
  push: number;
}

export function createEtatLibre(): EtatLibre {
  return { offset: 0, psi: 0, curvature: 0, contact: 0, push: 0 };
}

/**
 * Un sous-pas du mouvement libre : la courbure demandée, bornée par l'adhérence, fait tourner le
 * véhicule ; son cap relatif suit la différence avec la courbure de la route ici (`kRoad`), son écart
 * suit son cap. Rend le chemin signé le long de l’axe (m).
 */
export function avanceLibre(state: EtatLibre, demandee: number, kRoad: number, speed: number, grip: number, h: number, reversing = false): number {
  const F = PILOT.free;
  const v = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  const kr = Number.isFinite(kRoad) ? kRoad : 0;
  const k = courbureTenue(demandee, v, grip);
  const d = (reversing ? -v : v) * h;
  const ds = (d * Math.cos(state.psi)) / Math.max(0.2, 1 - kr * state.offset);
  state.offset += d * Math.sin(state.psi);
  state.psi = clampTo(state.psi + d * k - kr * ds, F.yawMax);
  state.curvature = k;
  return ds;
}

/**
 * Le bord : l'écart reste dans [lo, hi] (laneLimits, droite négative), moins ce que le cap de la caisse
 * (`body`, par défaut celui de la marche) fait déborder les coins. Au contact, le cap vers le bord revient le long du bord en `edge.tau` s et le
 * véhicule perd de la vitesse : d'autant plus qu'il arrive de face. Rend la décélération (m/s²).
 */
export function bordLibre(state: EtatLibre, lo: number, hi: number, halfWidth: number, halfLength: number, speed: number, h: number, body: number = state.psi, reversing = false): number {
  const E = PILOT.free.edge;
  // Les coins débordent selon le cap de la caisse (`body` : la marche plus la dérive, en survirage).
  const extra = debordCap(body, halfWidth, halfLength);
  let a = lo + extra;
  let b = hi - extra;
  if (a > b) a = b = (lo + hi) / 2;
  let side = 0;
  if (state.offset > b) {
    state.offset = b;
    side = 1;
  } else if (state.offset < a) {
    state.offset = a;
    side = -1;
  }
  state.contact = side;
  if (side === 0) {
    state.push = 0;
    return 0;
  }
  const inward = reversing ? -side : side;
  const push = Math.max(0, inward * state.psi);
  state.push = push;
  const v = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  state.psi -= inward * push * (1 - Math.exp(-h / E.tau));
  // En glissant le long du mur, conserver la composante tangentielle de la
  // vitesse. La perte angulaire est quadratique aux petits angles. Le
  // frottement s’efface au pas pour pouvoir repartir même en appui.
  const frottement = E.rub * Math.min(1, push / E.touch) * Math.min(1, v / 5);
  return (E.face * v * (1 - Math.cos(push))) / E.tau + frottement;
}

/**
 * Direction assistée : la courbure qui ramène le véhicule sur la place visée (`err`, m, positif à
 * gauche) en `lateralTime` s, cap mis en `headingTime` s, bornée par le braquage du véhicule.
 */
export function courbureAssistee(err: number, psi: number, kRoad: number, offset: number, speed: number, kind: 'car' | 'bike'): number {
  const A = PILOT.free.assist;
  const v = Math.max(1, Number.isFinite(speed) ? speed : 0);
  const wanted = clampTo(Math.atan2((Number.isFinite(err) ? err : 0) / A.lateralTime, v), A.yawMax);
  const keep = (kRoad * Math.cos(psi)) / Math.max(0.2, 1 - kRoad * offset);
  return clampTo(keep + (wanted - psi) / (A.headingTime * v), courbureBraquage(kind));
}

export function createPilot(rail: Rail, performance: PerformanceRoute = DEFAULT_PERFORMANCE): PilotWithProfile {
  let line = createRacingLine(rail, performance.kind, performance.halfWidth, performance.halfLength);
  let profile = createSpeedProfile(rail, performance, line);
  const engine = engineModel(performance);
  const box = performance.gearbox;
  const kind0 = performance.kind;
  const { allure } = performance;
  /** Ce que dit le cadran (km/h) à une vitesse vraie (m/s) : les rapports et le régime en vivent. */
  const auCadran = (v: number) => 3.6 * vitesseCadran(v, allure);
  const motion = newMotion(allure);
  const pose = createPose();
  const sample: [number, number] = [0, 0];
  const gearOut: SortieBoite = { rapport: 1, regime: box.ralenti, passage: 0, charge: 0 };
  const gearIn = { vitesseKmh: 0, charge: 0, frein: false, manuelle: false, sansAide: false };
  /** Ce que la première prend au bon régime, à plein gaz (tr/min par seconde). */
  const parMs = 3600 / box.kmhPar1000[0]!;
  const montee = parMs * engine.thrust(box.passagePleinGaz / parMs, false, box.passagePleinGaz);
  const main: TrainMain = { premier: fenetrePremiere(box, montee), passage: fenetrePassage(box), depart: fenetreDepart(box), nos: fenetreNos(box), numero: 0, quoi: 'depart', note: 'correct', seul: false, ecart: 0 };
  const train = {
    rpm: box.ralenti,
    gear: 1,
    gears: box.kmhPar1000.length,
    shifting: false,
    load: 0,
    idle: box.ralenti,
    redline: box.rupteur,
    zones: zonesCadran(box),
    nos: false,
    nosReserve: 1,
    main,
  };
  let gearState = etatInitial(box.ralenti);
  let halfWidth: number = performance.halfWidth ?? PILOT.halfWidth[kind0];
  let halfLength: number = performance.halfLength ?? PILOT.halfLength[kind0];
  const here: [number, number] = [0, 0];
  let accel = 0;
  let offsetRate = 0;
  /** Placement au manche (`DriveInput.steer`). */
  const manche = createPlacementManche();
  let rollRate = 0;
  let diveRate = 0;
  // Caisse (virage) : écart du sous-pas précédent, vitesse latérale et courbure suivie lissées.
  let lastOffset = 0;
  let lateralRate = 0;
  let pathCurvature = 0;
  // À la main : mouvement libre, volant (le manche lissé), mode du sous-pas précédent (passage de
  // relais sans à-coup), cap rendu au pilote automatique qui s'efface, accélération latérale prise.
  const free = createEtatLibre();
  let volant = 0;
  let mode: 'auto' | 'main' | null = null;
  let yawCarry = 0;
  let lateralNow = 0;
  /** Bord touché pendant le dernier pas (un sous-pas suffit). */
  let touched = 0;
  /** Laissé au-delà de la chaussée par la direction libre : l'aide et le pilote automatique l'y ramènent sans le recaler. */
  let dehors = false;
  let nosLeft = 0;
  /** Dernier compteur d'appuis du NOS vu (`null` : pas encore lu ; la première lecture ne lance rien). */
  let nosSeen: number | null = null;
  /** Boîte à la main : dernier compteur d'appuis vu, temps dans le rouge (s), tenu sur la ligne au pas d'avant, part de poussée perdue au départ. */
  let rapportVu: number | null = null;
  let rouge = 0;
  let surLaLigne = false;
  let perteDepart = 0;
  /** Moteur trop haut au vert : ce sont les roues qui patinent. */
  let surregime = false;
  /** Part de la poussée du NOS qui passe, à cet envoi (1 hors boîte à la main). */
  let nosPart = 1;
  /** Tenu sur la ligne de départ (feux pas encore au vert, src/drive/depart.ts) : il n'avance pas. */
  let held = false;
  // Adhérence (src/data/adherence.ts) : météo, adhérence qu'elle laisse, motricité ; à la main, dérive de
  // la caisse et sa vitesse (rad, rad/s), patinage, accélération longitudinale lissée (report de charge).
  let weather: Weather = 'sec';
  let wetGrip = adherenceDe(performance, weather);
  let traction = motriciteDe(performance, weather);
  // Roulis de caisse d'une voiture : l'assiette le change (posée au sol, plus à plat).
  const rollShare = preparationRoute(performance).roulis;
  const transmission = transmissionDe(performance);
  const driveFront = transmission !== 'propulsion';
  // Poussée que le couple du moteur peut donner en première, pour juger le patinage (m/s²).
  const torquePush = pousseeDepart(performance);
  const driveRear = transmission !== 'traction';
  let drift = 0;
  let driftRate = 0;
  let spin = 0;
  let exces = 0;
  let axLisse = 0;
  // Drift au frein (DRIFT) : durée de l'appui en cours sur le frein (s ; −1 relâché), glisse lancée (côté : 1
  // la caisse part à gauche, −1 à droite, 0 aucune), amorce qui reste (s), angle visé (rad, signé), gaz du sous-pas.
  let appui = -1;
  /** Manche le plus braqué pendant l'appui (signé) : il donne le côté de la glisse ; frein le plus appuyé. */
  let appuiManche = 0;
  let appuiFrein = 0;
  let glisseCote = 0;
  let freinMain = false;
  /** DRIFT est resté tenu au-delà de l'amorce : au relâcher, la glisse se referme. */
  let glisseTenue = false;
  /** DRIFT gardé enfoncé n'a pas encore lancé de glisse. */
  let driftArme = true;
  /** L'impulsion en cours a relancé une glisse déjà partie. */
  let relance = false;
  /** Dernières commandes reçues : `driftPret` les lit. */
  let commandes: DriveInput | null = null;
  let sortieGrille = 0;
  let departPropre = 0;
  let amorce = 0;
  let cibleGlisse = 0;
  let gazMain = 0;
  /** Temps (s) pendant lequel la rotation de la caisse reste amortie après un contact avec le bord (`SURVIRAGE.bordTenu`). */
  let bordTenu = 0;
  /** Temps (s) pendant lequel la dérive se referme encore après un vrai choc. */
  let chocTenu = 0;
  /** Le flanc est passé par-dessus la bordure. */
  let monte = false;
  // Vitesse de rotation visuelle après un contact (rad/s).
  let vitesseCaisse = 0;
  // Après un choc, les roues reprennent progressivement de la motricité.
  let choc = 0;
  // En assistée, éviter de pouvoir terminer la course à fond sur les murs.
  // Une correction, même brève, rend aussitôt la puissance disponible.
  const tenueRelative = Math.sqrt(performance.grip / 9.5);
  let chocsConsecutifs = 0;
  let delaiChoc = 0;
  // Temps passé en appui continu sur le bord, en secondes de simulation.
  let appuiBord = 0;
  let arretFreine = 0;

  function reset(s: number, grille?: 'centre' | 'sans-choc'): void {
    const start = rail.loop ? s : Math.min(rail.length, Math.max(0, Number.isFinite(s) ? s : 0));
    rail.poseAt(start, pose);
    motion.s = pose.s;
    sortieGrille = grille ? 24 : 0;
    departPropre = grille === 'sans-choc' ? PILOT.departPropre.distance : 0;
    freinMain = glisseTenue = relance = false;
    driftArme = true;
    commandes = null;
    motion.reversing = false;
    arretFreine = 0;
    motion.speed = 0;
    motion.accel = 0;
    laneLimits(pose, kind0, halfWidth, halfLength, here);
    motion.offset = Math.max(here[0], Math.min(here[1], grille ? 0 : sampleLine(line.offset, line, pose.s)));
    motion.roll = 0;
    motion.dive = 0;
    motion.steer = 0;
    motion.yaw = 0;
    motion.travelYaw = 0;
    motion.slip = 0;
    motion.drift = 0;
    motion.elan = 0;
    motion.spin = 0;
    drift = 0;
    driftRate = 0;
    spin = 0;
    exces = 0;
    axLisse = 0;
    appui = -1;
    glisseCote = 0;
    amorce = 0;
    cibleGlisse = 0;
    motion.choc = monte = false;
    motion.montees = 0;
    bordTenu = chocTenu = vitesseCaisse = choc = chocsConsecutifs = delaiChoc = appuiBord = 0;
    free.offset = motion.offset;
    free.psi = 0;
    free.curvature = 0;
    free.contact = 0;
    free.push = 0;
    volant = 0;
    mode = null;
    yawCarry = 0;
    lateralNow = 0;
    touched = 0;
    dehors = false;
    lastOffset = motion.offset;
    lateralRate = 0;
    pathCurvature = 0;
    motion.braking = true;
    motion.finished = !rail.loop && pose.s >= rail.length;
    motion.pull = 0;
    motion.boost = 0;
    accel = 0;
    offsetRate = 0;
    manche.weight = 0;
    manche.hold = 0;
    rollRate = 0;
    diveRate = 0;
    nosLeft = 0;
    gearState = etatInitial(box.ralenti);
    train.rpm = box.ralenti;
    train.gear = 1;
    train.shifting = false;
    train.load = 0;
    train.nos = false;
    main.numero = rouge = perteDepart = 0;
    surLaLigne = false;
  }

  function noter(quoi: TrainMain['quoi'], note: NoteMain, ecart: number): void {
    main.numero += 1;
    main.quoi = quoi;
    main.note = note;
    main.seul = false;
    main.ecart = Math.round(ecart);
  }

  /** Boîte à la main : note du départ au vert, appuis sur « rapport suivant », secours au rupteur. Rend la part de la poussée qui passe au sol. */
  function stepMain(h: number, speed: number, input: DriveInput): number {
    const count = input.rapport ?? 0;
    const appuye = rapportVu !== null && count !== rapportVu;
    rapportVu = count;
    if (!gearIn.manuelle) {
      surLaLigne = surregime = false;
      perteDepart = 0;
      return 1;
    }
    const regime = gearState.regime;
    if (surLaLigne) {
      surLaLigne = false;
      const note = noteRegime(regime, main.depart);
      const ecart = regime - main.depart.cible;
      noter('depart', note, ecart);
      train.nosReserve = 1;
      perteDepart = DEPART_MAIN.perte[note];
      surregime = ecart > 0;
    }
    perteDepart *= Math.exp(-h / DEPART_MAIN.reprise);
    rouge = regime > main.passage.correct[1] && gearState.passage <= 0 ? rouge + h : 0;
    if (appuye || rouge >= PASSAGE_MAIN.secours) {
      const note = monterALaMain(gearState, box, gearIn.sansAide ? main.passage : passageDuRapport(main, gearState.rapport), auCadran(speed));
      if (note) {
        noter('passage', note, regime - main.passage.cible);
        main.seul = !appuye;
        train.shifting = true;
        rouge = 0;
      }
    }
    const souffle = gearState.rapport < train.gears ? essoufflement(regimeRoues(auCadran(speed), box, gearState.rapport), box) : 1;
    return souffle * (1 - perteDepart);
  }

  /** Accélération voulue par l'asservissement sur un profil : suivi plus anticipation de sa pente. */
  function track(values: Float64Array, s: number, v: number): number {
    // Le plus contraignant des deux : ici, ou là où l'on sera bientôt (jamais une sortie de virage
    // vue d'avance comme une raison d'accélérer dans le virage).
    sampleProfile(values, profile.step, rail, s, sample);
    const hereV = sample[0];
    const hereSlope = sample[1];
    sampleProfile(values, profile.step, rail, s + v * PILOT.anticipation, sample);
    if (hereV <= sample[0]) return PILOT.gain * (hereV - v) + hereSlope * v;
    return PILOT.gain * (sample[0] - v) + sample[1] * v;
  }

  /** La boîte avance d'un sous-pas : régime, rapport, passage. */
  function stepGearbox(h: number, speed: number, load: number, brake: boolean): void {
    gearIn.vitesseKmh = auCadran(speed);
    gearIn.charge = load;
    gearIn.frein = brake;
    pasBoite(gearState, gearIn, box, box.ralenti, h, gearOut);
    gearState.rapport = gearOut.rapport;
    gearState.regime = gearOut.regime;
    gearState.passage = gearOut.passage;
    train.rpm = gearOut.regime;
    train.gear = gearOut.rapport;
    train.shifting = gearOut.passage > 0;
    train.load = gearOut.charge;
  }

  /** Réserve et poussée du NOS : un nouvel appui (à la main, réserve suffisante) lance une poussée. */
  function stepNos(h: number, input: DriveInput): boolean {
    const N = PILOT.nos;
    const count = input.nos ?? 0;
    if (nosSeen === null) nosSeen = count;
    const pressed = count !== nosSeen;
    nosSeen = count;
    if (input.auto || motion.reversing || input.brake > 0.05) nosLeft = 0;
    else if (pressed && nosLeft <= 0 && train.nosReserve >= N.minReserve) {
      nosLeft = N.duration;
      nosPart = 1;
      if (gearIn.manuelle) {
        // Juste après un passage, l'aiguille finit de tomber : ce sont les roues qui disent le régime.
        const regime = Math.min(gearState.regime, regimeRoues(auCadran(motion.speed), box, gearState.rapport));
        const note = gearState.rapport === 1 || gearState.passage > 0 ? 'rate' : noteRegime(regime, main.nos);
        noter('nos', note, regime - main.nos.cible);
        nosPart = NOS_MAIN.part[note];
      }
    }
    const on = nosLeft > 0 && train.nosReserve > 0;
    if (on) {
      nosLeft = Math.max(0, nosLeft - h);
      train.nosReserve = Math.max(0, train.nosReserve - N.drain * h);
      if (train.nosReserve <= 0) nosLeft = 0;
    } else {
      nosLeft = 0;
      // Boîte à la main : la réserve du départ, et rien de plus.
      if (!gearIn.manuelle) train.nosReserve = Math.min(1, train.nosReserve + N.recharge * h);
    }
    train.nos = on;
    motion.boost = (motion.boost ?? 0) + ((on ? 1 : 0) - (motion.boost ?? 0)) * Math.min(1, h / N.ramp);
    return on;
  }

  /** Ce que l'avant tient au dernier sous-pas (m/s², pour le glissement en sous-virage) ; glisse de l'arrière (0 à 1). */
  let capFront = performance.grip;
  let rearSlide = 0;

  /**
   * À la main : chaque essieu tient en courbe ce que lui laissent la poussée, le frein et le report de
   * charge ; l'avant tire la courbure demandée (au plus ce qu'il tient : au-delà, sous-virage), l'arrière
   * suit tant qu'il tient, plus ce que la dérive lui demande pour se refermer. Quand il ne tient plus,
   * la caisse pivote (`drift`), retenue par l'aide au-delà de `retenue`. Rend la courbure de la marche (1/m) :
   * la moyenne de ce que tirent les deux essieux. Sans allocation.
   */
  function courbeTenue(kCmd: number, speed: number, kind: 'car' | 'bike', driveUse: number, brakeUse: number, h: number): number {
    const S = SURVIRAGE;
    const mu = tenueMain();
    const report = Math.max(-S.reportMax, Math.min(S.reportMax, (S.report * axLisse) / G));
    // Gaz à fond (le bouton est tout ou rien), les roues motrices gardent de quoi tenir une part de la courbe.
    const gaz = Math.min(S.gazMax, driveUse);
    const longF = brakeUse * FREINAGE.avant + (driveFront ? gaz : 0);
    const longR = brakeUse * FREINAGE.arriere + (driveRear ? gaz : 0);
    // L'avant garde toujours un peu de direction (une traction qui patine sous-vire, elle ne file pas droit).
    const capF = Math.max(0.15 * mu, tenueEssieu(mu, 1 - report, longF));
    const capR = tenueEssieu(mu, (1 + (report > 0 ? report * S.gainArriere : report)) * S.equilibre, longR);
    capFront = capF;
    const v2 = speed * speed;
    const need = v2 * kCmd;
    const aF = Math.max(-capF, Math.min(capF, need));
    const bike = kind === 'bike';
    const stiff = (bike ? S.moto.raideur : S.raideur) * mu;
    if (glisseCote !== 0) {
      // Glisse lancée au frein : la caisse suit l'angle visé, la marche suit le volant dans la limite de l'avant.
      tenirGlisse(h, bike);
      return v2 > 0.25 ? aF / v2 : kCmd;
    }
    const aRwant = aF + stiff * drift;
    const aR = Math.max(-capR, Math.min(capR, aRwant));
    const sliding = Math.abs(aRwant) > capR + 1e-6;
    rearSlide = sliding ? Math.min(1, (Math.abs(aRwant) - capR) / (0.3 * mu) + Math.abs(drift) / S.glisse) : Math.min(1, Math.abs(drift) / S.glisse);
    // La marche serre plus, la caisse ne part pas plus vite en tête-à-queue : son élan reste à l'échelle de `mu`.
    const pivot = S.pivot / PILOT.free.tenue;
    const damping = sliding ? S.amortiGlisse : 2 * S.amortissement * Math.sqrt(pivot * stiff);
    // Passé `retenue`, l'aide contre-braque : l'arrière glisse, sans demi-tour.
    const retenu = aF * drift > 0 ? Math.min(1, Math.max(0, (Math.abs(drift) - S.retenue.de) / (S.retenue.a - S.retenue.de))) : 0;
    driftRate += (pivot * (aF * (1 - retenu) - aR) - damping * driftRate) * h;
    drift += driftRate * h;
    if (bike && Math.abs(drift) > S.moto.max) {
      drift = Math.sign(drift) * S.moto.max;
      driftRate = 0;
    }
    return v2 > 0.25 ? (aF + aR) / 2 / v2 : kCmd;
  }

  /** Glisse lancée au frein : la dérive revient sur l'angle visé (ressort amorti, plus lent sur le mouillé). */
  function tenirGlisse(h: number, bike: boolean): void {
    const R = DRIFT.ressort;
    const w = R.pulsation * Math.sqrt(Math.max(0.1, wetGrip));
    driftRate += (w * w * (cibleGlisse - drift) - 2 * R.amortissement * w * driftRate) * h;
    drift += driftRate * h;
    if (bike && Math.abs(drift) > SURVIRAGE.moto.max) {
      drift = Math.sign(drift) * SURVIRAGE.moto.max;
      driftRate = 0;
    }
    rearSlide = Math.min(1, Math.abs(drift) / SURVIRAGE.glisse);
  }

  /** Ce que les pneus tiennent en courbe à la main (m/s²), sous la météo du moment. */
  function tenueMain(): number {
    return Math.max(0.5, performance.grip * PILOT.free.tenue * wetGrip);
  }

  /** Ce que la caisse en travers frotte (m/s²). */
  function frottement(): number {
    return SURVIRAGE.frottement * Math.max(0.5, performance.grip * wetGrip) * Math.abs(Math.sin(drift));
  }

  /** Le trottoir ou l'accotement sous le flanc : ce qu'il ralentit (m/s²), et la secousse quand le flanc passe la bordure. */
  function pasTrottoir(speed: number, kind: 'car' | 'bike'): number {
    const T = PILOT.free.trottoir;
    const cote = free.offset < 0 ? -1 : 1;
    const flanc = cote * free.offset + halfWidth - (pose.rive ?? pose.width / 2);
    if (flanc <= 0 || !(cote > 0 ? pose.libreGauche : pose.libreDroite)) {
      if (flanc < -T.retour) monte = false;
      return 0;
    }
    if (!monte) {
      monte = true;
      const force = Math.min(1, (pose.bordure ?? 0) / T.haute) * Math.min(1, speed / T.vitesse);
      if (force > 0.1) {
        motion.montees = (motion.montees ?? 0) + 1;
        // Impulsion d'un ressort amorti : il monte de `secousse`, puis revient. À gauche, le toit part vers la droite.
        if (kind === 'car') rollRate += cote * force * T.secousse * PILOT.roll.omega * Math.E;
        diveRate += force * T.secousse * PILOT.dive.omega * Math.E;
      }
    }
    return T.frein * Math.min(1, flanc / (2 * halfWidth)) * Math.min(1, speed / 5);
  }

  /**
   * Côté où un appui sur DRIFT ferait partir la caisse, à cet instant (1 à gauche, −1 à droite) ; 0 : il ne ferait
   * rien. Le pilote et l'écran (`driftPret`) lisent la même réponse.
   */
  function coteDrift(speed: number, input: DriveInput): number {
    const F = DRIFT.freinMain;
    if (held || input.auto || input.voie !== undefined || motion.finished || motion.reversing || speed < F.vitesse || input.brake || chocTenu > 0) return 0;
    if (kind0 === 'car' && Math.abs(drift) > DRIFT.lache) return 0;
    const manche = Number.isFinite(input.steer) ? (input.steer as number) : 0;
    // En conduite assistée on peut déjà être en courbe, manche au neutre.
    if (Math.abs(manche) >= F.manche) return -Math.sign(manche);
    return Math.abs(lateralNow) >= F.appui ? Math.sign(lateralNow) : 0;
  }

  /**
   * Drift au frein et au bouton (DRIFT), à la main : l'appui sur le frein est chronométré ; franc et relâché avant `coup` s, à
   * bonne vitesse et le manche braqué, il lance la glisse du côté du manche ; tenu plus longtemps, c'est un freinage, qui
   * arrête la glisse. Le bouton DRIFT la lance sans frein ; tenu, il garde l'angle. Pendant la glisse, l'angle visé : le gaz l'ouvre, le manche le règle (direction libre) :
   * braqué au-delà de ce que demande la route ici (`kRoad`), plus d'angle ; en deçà, moins.
   */
  function pasCoupDeFrein(h: number, input: DriveInput, speed: number, kRoad: number, assist: boolean, bike: boolean): void {
    const D = DRIFT;
    const manche = Number.isFinite(input.steer) ? clampTo(input.steer as number, 1) : 0;
    if (input.brake > 0.05) {
      if (appui < 0) appuiManche = appuiFrein = 0;
      appui = Math.max(0, appui) + h;
      if (Math.abs(manche) > Math.abs(appuiManche)) appuiManche = manche;
      // Franc : atteint d'emblée (le bouton, un coup de manche), pas au bout d'un freinage dosé.
      if (appui <= D.montee) appuiFrein = Math.max(appuiFrein, input.brake);
      if (appui > D.coup) glisseCote = 0;
    } else if (appui >= 0) {
      if (appui <= D.coup && appuiFrein >= D.franc && speed >= D.vitesseMin && Math.abs(appuiManche) >= D.braquageMin) {
        // Manche à gauche (négatif) : virage à gauche, la caisse part à gauche (dérive positive).
        relance = Math.abs(drift) >= D.fin;
        glisseCote = appuiManche < 0 ? 1 : -1;
        amorce = D.blocage;
        glisseTenue = false;
      }
      appui = -1;
    }
    // DRIFT : l'appui, ou le doigt posé dessus un peu tôt (la glisse part dès qu'elle le peut). Un appui, une glisse :
    // finie d'elle-même (trop lent, le bord), elle ne repart qu'au suivant, sinon DRIFT gardé partout paierait partout.
    const tenu = input.drift === true;
    if (!tenu) driftArme = true;
    const cote = freinMain || (tenu && driftArme && glisseCote === 0) ? coteDrift(speed, input) : 0;
    freinMain = false;
    if (cote) {
      driftArme = false;
      relance = Math.abs(drift) >= D.fin;
      glisseCote = cote;
      amorce = D.freinMain.duree;
      glisseTenue = false;
    } else if (tenu && (manche * glisseCote >= D.freinMain.bascule || lateralNow * glisseCote <= -D.freinMain.appui)) {
      // Dans un S, sans lever le doigt : le manche poussé franchement de l'autre côté, ou la marche, y fait basculer la caisse.
      glisseCote = -glisseCote;
    }
    if (glisseCote === 0) return;
    if (speed < D.vitesseFin || (!bike && Math.abs(drift) > D.lache)) {
      glisseCote = 0;
      return;
    }
    // Manche qui suit la route ici : seul ce qui le dépasse ouvre l'angle.
    const route = -glisseCote * volantPour(kRoad, speed, performance.grip, kind0);
    const dansLeVirage = assist ? 0 : clampTo(-glisseCote * volant - route, 1);
    // Ce que la courbe prise (au dernier sous-pas) demande aux pneus, du côté de la glisse : en ligne droite, rien.
    const virage = Math.min(1, Math.max(0, (D.virage * glisseCote * speed * speed * free.curvature) / Math.max(0.5, performance.grip * wetGrip)));
    let cible = D.angle * D.transmission[transmission] * D.meteo[weather] * Math.pow(gazMain, D.expo) * Math.max(0, virage + D.braquage * dansLeVirage);
    if (bike) cible *= D.moto;
    cible = Math.min(cible, D.assiste);
    if (amorce > 0 || tenu) {
      if (amorce <= 0) glisseTenue = true;
      amorce -= h;
      cible = Math.max(cible, D.amorce * (bike ? D.moto : 1));
    } else {
      if (glisseTenue) cible = 0;
      if (cible < D.fin && Math.abs(drift) < D.fin) {
        // Plus de gaz (ou DRIFT relâché), caisse droite : la glisse est finie, la conduite d'avant reprend.
        glisseCote = 0;
        return;
      }
    }
    cibleGlisse = glisseCote * cible;
  }

  function substep(h: number, input: DriveInput, kind: 'car' | 'bike'): void {
    const v = motion.speed;
    sortieGrille = Math.max(0, sortieGrille - v * h);
    if (departPropre > 0) departPropre = Math.max(0, departPropre - v * h);
    rail.poseAt(motion.s, pose);
    const E = PILOT.free.edge;
    const gazContinu = input.assist && input.throttle >= 0.9 && !input.steer && !input.lane && !input.brake && nosLeft <= 0;
    if (!gazContinu) chocsConsecutifs = 0;
    delaiChoc = Math.max(0, delaiChoc - h);
    choc = Math.max(0, choc - h / E.reprise);
    if (input.auto) choc = chocsConsecutifs = delaiChoc = appuiBord = 0;
    const R = PILOT.reverse;
    const reculDemande = !input.auto && input.reverse && input.brake > 0.1 && input.throttle < 0.05;
    arretFreine = reculDemande && v === 0 ? arretFreine + h : 0;
    if (arretFreine >= R.delay && (rail.loop || motion.s > 0)) motion.reversing = true;
    const recul = motion.reversing === true;
    gearIn.manuelle = input.manuelle === true && !input.auto && !recul;
    const nos = stepNos(h, input);
    const passe = stepMain(h, v, input);
    // Pendant un passage de rapport, la poussée est presque coupée.
    const cut = train.shifting ? PILOT.engine.cut : 1;
    let wanted: number;
    let jerk: number;
    let load: number;
    let braking: boolean;
    // Parts de l'adhérence prises en long par la poussée (rapportée à la motricité) et par le frein.
    let driveUse = 0;
    let brakeUse = 0;
    if (recul) {
      // Gaz, lâcher ou passage en automatique : finir de s’arrêter avant de repartir.
      wanted = reculDemande ? input.brake * R.accel : -R.stop;
      jerk = Infinity;
      braking = !reculDemande;
      load = reculDemande ? input.brake * 0.32 : 0;
      spin = exces = 0;
      gazMain = 0;
    } else if (input.auto) {
      const thrust = engine.thrust(v, false, train.rpm);
      const echelle = echelleAllure(v, allure);
      const resist = engine.resist(v);
      // Freinage et reprise bornés par ce que les pneus tiennent sous la météo (au sec, les plafonds d'avant).
      const target = Math.max(-Math.min(PILOT.maxBrake, PILOT.autoBrake * wetGrip * PRUDENCE_AUTO.frein), track(profile.auto, motion.s, v));
      // Reprise : une part de ce que le moteur donne (une Cox reprend en douceur, une voiture de course franchement).
      wanted = Math.min(PILOT.accel, PILOT.autoShare * (thrust * cut - resist), echelle * traction * PRUDENCE_AUTO.reprise, target);
      jerk = PILOT.jerk;
      braking = wanted <= -0.6;
      // Charge : ce qu'il faut de moteur pour tenir l'accélération voulue (un filet en croisière).
      load = braking ? 0 : Math.min(1, Math.max(0.15, (wanted + resist) / Math.max(0.1, thrust)));
    } else {
      const brake = Math.min(1, Math.max(0, input.brake));
      // Le NOS, c'est plein gaz.
      let throttle = nos ? 1 : Math.min(1, Math.max(0, input.throttle));
      const resist = engine.resist(v);
      const mu = tenueMain();
      const latUse = Math.min(0.95, Math.abs(lateralNow) / mu);
      // Poussée et motricité se jugent à la même échelle : une roue ne patine ni plus ni moins à l'allure réduite.
      const echelle = echelleAllure(v, allure);
      const tenue = echelle * traction * Math.sqrt(1 - latUse * latUse);
      // Boîte à la main : en première, le NOS ne fait que patiner.
      const nosPerdu = nos && gearIn.manuelle && gearState.rapport === 1;
      let force = engine.thrust(v, nos && !nosPerdu, train.rpm, tenue);
      if (nos && nosPart < 1) force = nosPart * force + (1 - nosPart) * engine.thrust(v, false, train.rpm);
      // Si la grille précède immédiatement une épingle, laisser aux pneus de quoi tourner.
      // L'horizon se réduit jusqu'à disparaître. Pas de frein automatique ni de contact effacé.
      if (departPropre > 0 && input.assist && !nos && !freinMain && !glisseCote && throttle > 0 && force > 0) {
        let courbe = 0;
        for (let d = 0; d <= departPropre; d += line.step) {
          courbe = Math.max(courbe, Math.abs(sampleLine(line.curvature, line, motion.s + d)));
        }
        if (courbe > 0) {
          const cible = Math.sqrt(mu * PILOT.departPropre.marge / courbe);
          const reprise = Math.max(0, (cible - v) / PILOT.departPropre.dosage);
          throttle = Math.min(throttle, (resist + reprise) / force);
        }
      }
      gazMain = throttle;
      // Motricité : ce que les roues motrices transmettent, moins ce que la courbe leur prend déjà ; au-delà,
      // elles patinent et transmettent un peu moins.
      const push = throttle * force * cut;
      // Excès de poussée sur la motricité (part, lissé) : il fait le patinage (plein à `MOTRICITE.plein`) et
      // la poussée perdue, qui croît avec lui sans plafond avant `perteMax` (plus de puissance sur la neige :
      // plus de roues qui patinent, moins de poussée transmise).
      const pousse = Math.min(push, throttle * echelle * torquePush * (nos ? 1 + (performance.nosBoost ?? PILOT.nos.boost) : 1));
      const lisse = Math.min(1, h / MOTRICITE.tau);
      spin += (Math.max(patinageDe(pousse, tenue), nosPerdu ? 1 : surregime ? Math.min(1, 1.5 * perteDepart) : 0) - spin) * lisse;
      if (spin < 1e-4) spin = 0;
      // Boîte à la main : la glisse d'un moteur à plein régime, sans NOS. Sinon, là où les pneus ne passent pas la
      // puissance, un moteur mal tenu irait plus vite qu'un moteur bien mené.
      const glisse = gearIn.manuelle ? throttle * Math.min(engine.thrust(v, false), echelle * torquePush) : pousse;
      exces += (excesDe(glisse, tenue) - exces) * lisse;
      if (exces < 1e-4) exces = 0;
      driveUse = push / (echelle * traction);
      brakeUse = brake;
      wanted = passe * Math.min(push, tenue * (1 - Math.min(MOTRICITE.perteMax, (MOTRICITE.perte * exces) / MOTRICITE.plein))) - resist - brake * PILOT.manual.brake * wetGrip;
      if (chocsConsecutifs >= 2) {
        // La relance reste franche à basse vitesse. Au-delà, seule la
        // poussée est plafonnée, la voiture continue d’accélérer.
        const relance = 0.27 * performance.grip / 9.5 + Math.max(0, 22 * tenueRelative - v);
        wanted = Math.min(wanted, relance);
      }
      if (throttle === 0 && brake === 0) wanted -= PILOT.manual.coast;
      if (glisseCote !== 0 && glisseTenue && input.drift) {
        // DRIFT tenu : le plein gaz ne fait plus élargir le virage près de la limite des pneus, et la caisse en travers
        // ralentit d'autant plus que la marche tourne peu de son côté (en ligne droite, elle ne se tient pas longtemps).
        const F = DRIFT.freinMain;
        const droit = Math.min(1, Math.max(0, 1 - glisseCote * free.curvature * F.rayon));
        if (droit > 0 || latUse > F.limite) wanted = Math.min(wanted, frottement() - F.perte * droit - F.freine * Math.max(0, latUse - F.limite));
      }
      // Aucun frein posé par l'app : seuls le bord et la caisse en travers ralentissent, plus bas.
      wanted = Math.max(-PILOT.manual.brake, wanted);
      jerk = PILOT.manual.jerk;
      braking = brake > 0;
      load = brake > 0 ? 0 : throttle;
    }
    const delta = wanted - accel;
    const limit = jerk * h;
    accel += Math.max(-limit, Math.min(limit, delta));
    axLisse += (accel - axLisse) * Math.min(1, h / SURVIRAGE.reportTau);
    let speed = v + accel * h;
    if (recul) speed = Math.min(R.maxSpeed, speed);
    if (speed <= 0) {
      speed = 0;
      if (accel < 0) accel = 0;
    }
    // À la main : le mouvement libre (chemin fait le long de l'axe), repris d'où en est le véhicule.
    const kRoad = pose.curvature;
    let kCmd = 0;
    let advance = speed * h;
    if (!input.auto || recul) {
      if (mode !== 'main') {
        free.offset = motion.offset;
        free.psi = clampTo(motion.travelYaw ?? motion.yaw ?? 0, PILOT.free.yawMax);
        free.curvature = pathCurvature;
        volant = 0;
        drift = 0;
        driftRate = 0;
        appui = -1;
        glisseCote = 0;
        mode = 'main';
      }
      if (recul) {
        // La stabilité de l'asservissement s'inverse en reculant : raisonner
        // sur le cap opposé pour ramener le véhicule vers la place visée.
        const steer = input.steer ?? 0;
        laneLimits(pose, kind, halfWidth, halfLength, here);
        const cible = -steer * (steer < 0 ? here[1] : -here[0]);
        kCmd = input.assist
          ? courbureAssistee(cible - free.offset, -free.psi, kRoad, free.offset, speed, kind)
          : courbureVolant(steer, speed, performance.grip, kind);
      } else if (input.assist === true) {
        volant = 0;
        const lead = motion.s + (rail.loop ? 1 : Math.sign(rail.length - motion.s) || 1) * speed * PILOT.lane.lead;
        laneLimits(pose, kind, halfWidth, halfLength, here);
        // La trajectoire idéale peut toucher sa borne au point de corde.
        // Garder de la place pour le porte-à-faux avant de mêler le geste
        // du joueur. Un braquage volontaire conserve toute sa course.
        const left = sampleLine(line.left, line, lead);
        const right = sampleLine(line.right, line, lead);
        const inset = Math.min(PILOT.lane.assistInset, (left - right) * 0.25);
        let target = Math.max(right + inset, Math.min(left - inset, sampleLine(line.offset, line, lead)));
        // Départ de campagne au centre. Rejoindre la ligne progressivement sur les premiers mètres.
        if (sortieGrille > 0) target *= 1 - sortieGrille / 24;
        if (input.voie !== undefined) target = input.voie;
        else if (input.steer !== undefined) target = pasPlacement(manche, placementDoux(input.steer), target, here[0], here[1], speed, h, free.offset);
        else {
          manche.weight = 0;
          if (input.lane < 0) target = left - PILOT.lane.request;
          else if (input.lane > 0) target = right + PILOT.lane.request;
        }
        target = Math.max(here[0], Math.min(here[1], target));
        kCmd = courbureAssistee(target - free.offset, free.psi, kRoad, free.offset, speed, kind);
      } else {
        manche.weight = 0;
        const want = Number.isFinite(input.steer) ? clampTo(input.steer as number, 1) : 0;
        const returning = Math.abs(want) < Math.abs(volant) && want * volant >= 0;
        volant += (want - volant) * (1 - Math.exp(-h / (returning ? PILOT.free.tauOut : PILOT.free.tauIn)));
        if (Math.abs(volant) < 1e-4 && want === 0) volant = 0;
        kCmd = courbureVolant(volant, speed, performance.grip, kind) + courbureStable(volant, free.psi, speed, glisseCote !== 0);
      }
      if (!recul) pasCoupDeFrein(h, input, speed, kRoad, input.assist === true, kind === 'bike');
      else appui = -1;
      // Direction assistée : l'aide tient la caisse (pas de dérive, sauf la glisse lancée au frein, dont elle
      // tient l'angle), la météo borne quand même la courbe.
      const kPath = recul || input.assist === true ? kCmd : courbeTenue(kCmd, speed, kind, driveUse, brakeUse, h);
      if (recul || input.assist === true) {
        if (glisseCote !== 0) tenirGlisse(h, kind === 'bike');
        else {
          drift = 0;
          driftRate = 0;
          rearSlide = 0;
        }
        capFront = tenueMain();
      }
      advance = avanceLibre(free, kPath, kRoad, speed, input.assist === true ? capFront : performance.grip * 2, h, recul);
    }
    motion.accel = (recul ? v - speed : speed - v) / h;
    motion.speed = speed;
    stepGearbox(h, speed, load, braking);
    let s = motion.s + advance;
    if (rail.loop) {
      s = ((s % rail.length) + rail.length) % rail.length;
    } else if (s <= 0 && recul) {
      s = 0;
      motion.reversing = false;
      motion.speed = motion.accel = accel = 0;
    } else if (s >= rail.length || (rail.length - s < 0.25 && speed < 0.6 && input.auto)) {
      s = rail.length;
      motion.speed = 0;
      motion.accel = 0;
      accel = 0;
      motion.finished = true;
    }
    motion.s = s;

    rail.poseAt(s, pose);
    laneLimits(pose, kind, halfWidth, halfLength, here);
    const S = PILOT.steer;
    if (!input.auto || recul) {
      // À la main : le bord (frottement, cap ramené le long du bord, vitesse perdue), puis la caisse.
      // Les bornes d'ici, resserrées comme celles de la trajectoire un peu avant et après les
      // rétrécissements (les coins du véhicule y arrivent avant son centre).
      let lo = Math.max(here[0], sampleLine(line.right, line, s));
      let hi = Math.min(here[1], sampleLine(line.left, line, s));
      if (lo > hi) lo = hi = (lo + hi) / 2;
      if (input.assist !== true) {
        // Direction libre : le trottoir et l'accotement sont ouverts jusqu'au premier obstacle.
        dehors = free.offset < lo || free.offset > hi;
        lo -= placeAuDela(pose.libreDroite, kind);
        hi += placeAuDela(pose.libreGauche, kind);
      } else if (dehors) {
        const coins = debordCap(free.psi + drift, halfWidth, halfLength);
        dehors = motion.offset - coins < lo || motion.offset + coins > hi;
        lo = Math.min(lo, motion.offset - coins);
        hi = Math.max(hi, motion.offset + coins);
      }
      // En glisse, l'arrière qui balaie mange la garde plutôt que la chaussée ; il en reste un peu devant l'obstacle.
      const balaie = Math.max(0, debordCap(free.psi + drift, halfWidth, halfLength) - debordCap(free.psi, halfWidth, halfLength));
      if (balaie > 0) {
        const garde = kind === 'bike' ? PILOT.lane.clearanceBike : PILOT.lane.clearanceCar;
        const libre = input.assist !== true;
        lo -= Math.min(balaie, Math.max(E.coin, garde - E.coin - (libre ? pose.libreDroite ?? 0 : 0)));
        hi += Math.min(balaie, Math.max(E.coin, garde - E.coin - (libre ? pose.libreGauche ?? 0 : 0)));
      }
      const scrub = bordLibre(free, lo, hi, halfWidth, halfLength, motion.speed, h, free.psi + drift, recul);
      if (free.contact !== 0) {
        touched = free.contact;
        // La vitesse latérale seule classait un effleurement rapide comme
        // un accident. Même sous la pluie, pas de pénalité différée à 5°.
        const incidence = Math.max(0, free.push - E.angleChoc) / (E.plein - E.angleChoc);
        const coup = Math.min(1, incidence) * Math.min(1, motion.speed / 12);
        choc = Math.max(choc, coup);
        if (coup >= SURVIRAGE.choc) {
          // La glisse est coupée ; le doigt resté sur DRIFT la relance une fois dégagé.
          motion.choc = driftArme = true;
        }
        // La glisse lancée au bouton survit au frôlement ; un arrière parti tout seul, le bord l'aide à revenir.
        if (coup >= SURVIRAGE.choc || glisseCote === 0) chocTenu = SURVIRAGE.bordTenu;
        if (gazContinu && free.push > E.chocFort && motion.speed > E.vitesseChoc && delaiChoc === 0) {
          chocsConsecutifs++;
          delaiChoc = E.intervalle;
        }
        appuiBord += h;
      } else {
        // Un raccord de chaussée peut interrompre très brièvement le contact.
        appuiBord = Math.max(0, appuiBord - 4 * h);
      }
      // Le frottement prolongé coûte de la vitesse seulement contre le mur.
      const pression = free.contact ? Math.min(1, Math.max(0, (appuiBord - E.appui) / 0.5)) : 0;
      const appuiLong = Math.min(10, motion.speed * 0.28) * pression * Math.min(1, free.push / E.angleDoux);
      // L'énergie dissipée dépend de l'angle. Pas de seconde pénalité au
      // seul motif de la vitesse, ni de coupure moteur après le dégagement.
      const perte = Math.max(0, motion.speed - 16 * tenueRelative) * 5 * choc ** 2 + appuiLong;
      // La caisse en travers frotte : elle perd de la vitesse (ce n'est pas un frein posé par l'app).
      // Direction libre, hors glisse : les pneus à qui l'on demande plus qu'ils ne tiennent en font perdre un peu aussi.
      const pneus = recul || input.assist === true || glisseCote !== 0 ? 0 : PILOT.free.perte * wetGrip * glissementSousVirage(kCmd, motion.speed, capFront);
      const sideways = frottement() + pneus + pasTrottoir(motion.speed, kind);
      if ((scrub > 0 || sideways > 0 || perte > 0) && !motion.finished) {
        const plafond = Math.min(25, motion.speed * 1.45);
        motion.speed = Math.max(0, motion.speed - (Math.min(plafond, scrub + perte) + sideways) * h);
        motion.accel = (recul ? v - motion.speed : motion.speed - v) / h;
      }
      // Après un vrai choc, la dérive se referme (la glisse lancée s'arrête) ; un frôlement la laisse (retour du 23 décembre
      // 2026 : « dès qu'on frôle les bords ça casse le drift »). Au pas, la caisse se remet dans l’axe.
      if (free.contact !== 0) bordTenu = SURVIRAGE.bordTenu;
      else if (bordTenu > 0) bordTenu -= h;
      if (chocTenu > 0) {
        chocTenu -= h;
        glisseCote = 0;
        drift *= Math.exp(-h / SURVIRAGE.bord);
        driftRate *= Math.exp(-h / SURVIRAGE.bord);
      }
      if (motion.speed < SURVIRAGE.remise.vitesse) {
        const k = Math.exp(-h / SURVIRAGE.remise.tau);
        drift *= k;
        driftRate *= k;
      }
      if (Math.abs(drift) < 1e-5 && Math.abs(driftRate) < 1e-4) drift = driftRate = 0;
      const F = PILOT.free;
      const edgeSlip = free.contact !== 0 ? Math.min(1, F.slip.edge + F.slip.edgeGain * free.push) * Math.min(1, motion.speed / F.slip.edgeSpeed) : 0;
      const slipWanted = Math.max(glissementSousVirage(kCmd, motion.speed, capFront), edgeSlip, rearSlide, spin);
      motion.slip = (motion.slip ?? 0) + (slipWanted - (motion.slip ?? 0)) * Math.min(1, h / F.slip.tau);
      motion.offset = free.offset;
      motion.drift = drift;
      motion.elan = glisseCote === 0 || amorce <= 0 ? 0 : relance ? 2 : 1;
      motion.spin = spin;
      // Au bord, le contact referme la dérive. Un amortisseur
      // critique freine la rotation avant de l’inverser, sans agir sur les
      // roues ni sur la trajectoire. Solution exacte à cible fixe sur h.
      const cap = free.psi + drift;
      if (bordTenu > 1e-4) {
        const omega = 2.5 / bordTenu; // 60 ms pendant le contact, de plus en plus court à la sortie.
        const ecart = (motion.yaw ?? 0) - cap;
        const pente = vitesseCaisse + omega * ecart;
        const attenuation = Math.exp(-omega * h);
        motion.yaw = cap + (ecart + pente * h) * attenuation;
        vitesseCaisse = (vitesseCaisse - omega * pente * h) * attenuation;
      } else {
        vitesseCaisse = 0;
        motion.yaw = cap;
      }
      // La caméra suit la marche même lorsque le choc amortit la rotation
      // de la caisse différemment de la dérive.
      motion.travelYaw = free.psi;
      // Pour rendre la main au pilote automatique sans à-coup.
      lateralRate = motion.speed * Math.sin(free.psi);
      lastOffset = motion.offset;
      pathCurvature = free.curvature;
      const wheelAngle = motion.steer ?? 0;
      motion.steer = wheelAngle + (steerOf(kCmd, motion.speed, kind) - wheelAngle) * Math.min(1, h / S.tau);
      lateralNow = motion.speed * motion.speed * free.curvature;
      if (kind === 'bike') {
        // Elle se couche selon la courbure réellement prise.
        motion.roll += (bikeLeanOf(lateralNow) - motion.roll) * Math.min(1, h / PILOT.lean.tau);
        rollRate = 0;
      } else {
        const w = PILOT.roll.omega;
        rollRate += (w * w * (carRollOf(lateralNow, performance.grip) * rollShare * PILOT.roll.manualShare - motion.roll) - 2 * PILOT.roll.damping * w * rollRate) * h;
        motion.roll += rollRate * h;
      }
    } else {
      // Placement : la trajectoire de route dégagée, visée un peu en avant ; à la main, le bord gauche ou
      // droit demandé, ou la place tenue au manche (progressive, rien ne bouge à l'arrêt). Jamais au-delà
      // des bornes d'ici.
      const lead = s + (rail.loop ? 1 : Math.sign(rail.length - s) || 1) * speed * PILOT.lane.lead;
      if (mode !== 'auto') {
        bordTenu = chocTenu = vitesseCaisse = 0;
        monte = false;
        // On reprend d'où en est le véhicule : sa vitesse latérale, et son cap qui s'efface doucement.
        const rate = speed * Math.sin(motion.travelYaw ?? motion.yaw ?? 0);
        offsetRate = rate;
        lateralRate = rate;
        lastOffset = motion.offset;
        yawCarry = mode === 'main' ? (motion.yaw ?? 0) - yawOf(rate, speed) : 0;
        manche.weight = 0;
        mode = 'auto';
      }
      let target = input.voie ?? sampleLine(line.offset, line, lead);
      target = Math.max(here[0], Math.min(here[1], target));
      const omega = PILOT.lane.omega;
      offsetRate += (omega * omega * (target - motion.offset) - 2 * omega * offsetRate) * h;
      const maxRate = Math.max(PILOT.lane.maxRate, PILOT.lane.maxRatePerSpeed * speed);
      offsetRate = Math.max(-maxRate, Math.min(maxRate, offsetRate));
      dehors &&= motion.offset < here[0] || motion.offset > here[1];
      const lo = dehors ? Math.min(here[0], motion.offset) : here[0];
      const hi = dehors ? Math.max(here[1], motion.offset) : here[1];
      motion.offset = Math.max(lo, Math.min(hi, motion.offset + offsetRate * h));

      // Caisse. La vitesse latérale (changement de place), lissée, fait pivoter le véhicule (`yaw`) ; la
      // courbure réellement suivie (la route ici, plus la variation de ce cap par mètre) fait le braquage
      // des roues avant et l'accélération latérale du roulis.
      if (pose.s !== s) rail.poseAt(s, pose);
      lateralRate += ((motion.offset - lastOffset) / h - lateralRate) * Math.min(1, h / S.lateralTau);
      lastOffset = motion.offset;
      const yawBefore = motion.travelYaw ?? motion.yaw ?? 0;
      yawCarry *= Math.exp(-h / PILOT.free.handover);
      if (Math.abs(yawCarry) < 1e-5) yawCarry = 0;
      // Le dérapage résiduel s’efface sur la caisse. La reprise du pilote
      // ne le transforme ni en braquage des roues, ni en coup de caméra.
      motion.travelYaw = yawOf(lateralRate, speed);
      motion.yaw = motion.travelYaw + yawCarry;
      const followed = pose.curvature + (motion.travelYaw - yawBefore) / (h * Math.max(speed, S.fade));
      pathCurvature += (followed - pathCurvature) * Math.min(1, h / S.curveTau);
      const wheelAngle = motion.steer ?? 0;
      motion.steer = wheelAngle + (steerOf(pathCurvature, speed, kind) - wheelAngle) * Math.min(1, h / S.tau);
      const lateral = speed * speed * pathCurvature;
      lateralNow = lateral;
      motion.slip = (motion.slip ?? 0) * Math.max(0, 1 - h / PILOT.free.slip.tau);
      // Le pilote automatique ne glisse ni ne patine jamais.
      drift = driftRate = spin = exces = 0;
      glisseCote = 0;
      appui = -1;
      motion.drift = 0;
      motion.spin = 0;
      if (kind === 'bike') {
        // Elle se couche un peu avant la corde : la courbure à venir sur la trajectoire s'ajoute.
        const ahead = sampleLine(line.curvature, line, s + speed * PILOT.lean.anticipation) - sampleLine(line.curvature, line, s);
        const lean = bikeLeanOf(lateral + speed * speed * ahead);
        motion.roll += (lean - motion.roll) * Math.min(1, h / PILOT.lean.tau);
        rollRate = 0;
      } else {
        const roll = carRollOf(lateral, performance.grip) * rollShare;
        const w = PILOT.roll.omega;
        rollRate += (w * w * (roll - motion.roll) - 2 * PILOT.roll.damping * w * rollRate) * h;
        motion.roll += rollRate * h;
      }
    }
    if (recul && motion.speed === 0 && !reculDemande) {
      motion.reversing = false;
      accel = 0;
    }
    motion.pull = (motion.pull ?? 0) + (motion.accel - (motion.pull ?? 0)) * Math.min(1, h / PILOT.pullTau);
    const gain = kind === 'bike' ? PILOT.dive.gainBike : PILOT.dive.gainCar;
    const dive = Math.max(-PILOT.dive.max, Math.min(PILOT.dive.max, gain * (kind === 'bike' ? motion.accel : clampTo(motion.accel, 10))));
    const w = PILOT.dive.omega;
    diveRate += (w * w * (dive - motion.dive) - 2 * PILOT.dive.damping * w * diveRate) * h;
    motion.dive += diveRate * h;
  }

  function step(dt: number, input: DriveInput, kind: 'car' | 'bike'): DriveMotion {
    const span = Math.min(0.1, Math.max(0, Number.isFinite(dt) ? dt : 0));
    if (span > 0) {
      touched = 0;
      motion.choc = false;
    }
    commandes = input;
    gearIn.sansAide = input.sansAide === true;
    if (held || motion.finished || motion.reversing || input.auto) freinMain = false;
    if (span > 0 && !motion.finished && !held) {
      const count = Math.max(1, Math.ceil(span / PILOT.substep - 1e-9));
      const h = span / count;
      for (let i = 0; i < count && !motion.finished; i += 1) substep(h, input, kind);
    } else if (span > 0) {
      // Arrivé : la caisse se pose, le véhicule ne bouge plus, le moteur retombe au ralenti.
      motion.roll *= Math.max(0, 1 - span * 4);
      motion.dive *= Math.max(0, 1 - span * 4);
      motion.steer = (motion.steer ?? 0) * Math.max(0, 1 - span * 4);
      motion.yaw = (motion.yaw ?? 0) * Math.max(0, 1 - span * 4);
      motion.travelYaw = (motion.travelYaw ?? 0) * Math.max(0, 1 - span * 4);
      motion.pull = (motion.pull ?? 0) * Math.max(0, 1 - span * 4);
      motion.slip = (motion.slip ?? 0) * Math.max(0, 1 - span * 8);
      spin *= Math.max(0, 1 - span * 8);
      exces *= Math.max(0, 1 - span * 8);
      drift *= Math.max(0, 1 - span * 4);
      driftRate = 0;
      motion.spin = spin;
      motion.drift = drift;
      if (held) {
        // Tenu sur la ligne : un appui sur le NOS ne part pas ; l'accélérateur fait monter le régime à vide.
        nosSeen = input.nos ?? 0;
        rapportVu = input.rapport ?? 0;
        surLaLigne = gearIn.manuelle = input.manuelle === true && !input.auto;
        nosLeft = 0;
        motion.speed = 0;
        motion.accel = 0;
      }
      stepNos(span, input);
      const revs = held && !input.auto ? input.throttle : 0;
      stepGearbox(span, 0, revs, !held || input.brake > 0.05);
    }
    // À la main, les feux stop sont ceux du joueur : un bord qui ralentit n'est pas un freinage.
    motion.braking = input.auto
      ? motion.finished || motion.speed < 0.05 || motion.accel < -0.6
      : motion.finished || (motion.reversing ? input.throttle > 0 : input.brake > 0.05 || (motion.speed < 0.05 && !(input.throttle > 0)));
    return motion;
  }

  /** Mesures du modèle posé : la trajectoire et les profils sont recalculés s'ils changent. */
  function setSize(width: number, length: number): void {
    const w = Number.isFinite(width) && width > 0.1 && width < 3 ? width : halfWidth;
    const l = Number.isFinite(length) && length > 0.3 && length < 8 ? length : halfLength;
    if (Math.abs(w - halfWidth) < 0.03 && Math.abs(l - halfLength) < 0.05) return;
    halfWidth = w;
    halfLength = l;
    line = createRacingLine(rail, kind0, halfWidth, halfLength);
    profile = createSpeedProfile(rail, performance, line, weather);
  }

  /** Météo : adhérence, motricité, freinage ; le profil du pilote automatique est recalculé. */
  function setWeather(next: Weather): void {
    if (next === weather || !(next === 'sec' || next === 'pluie' || next === 'neige')) return;
    weather = next;
    wetGrip = adherenceDe(performance, weather);
    traction = motriciteDe(performance, weather);
    profile = createSpeedProfile(rail, performance, line, weather);
  }

  /** Tient le véhicule sur la ligne (vrai) ou le lâche (faux). */
  function setHold(on: boolean): void {
    held = on;
  }

  reset(0);
  return {
    motion,
    get profile() {
      return profile;
    },
    get line() {
      return line;
    },
    rail,
    performance,
    train,
    transmission,
    get contact() {
      return touched;
    },
    get relance() {
      return chocsConsecutifs >= 2;
    },
    demanderDrift() {
      if (!held && !motion.finished && !motion.reversing) freinMain = true;
    },
    get driftPret() {
      return commandes !== null && coteDrift(motion.speed, commandes) !== 0;
    },
    get gripDisponible() {
      return tenueMain();
    },
    get lateral() {
      return lateralNow;
    },
    get weather() {
      return weather;
    },
    get adherence() {
      return wetGrip;
    },
    get glisse() {
      return glisseCote;
    },
    reset,
    step,
    setSize,
    setHold,
    setWeather,
  };
}
