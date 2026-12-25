// Contrat des cartes de sortie (§ 5.5 et § 8 du cahier des charges).
//
// Une carte = un dossier public/assets/maps/<id>/ :
// - map.json, le manifeste, écrit à la main et versionné ;
// - les fichiers produits par tools/maps/ à partir de données géographiques ouvertes : la route
//   (route.json), les tronçons de décor (chunks/*.glb) et le relief lointain. Ils ne sont jamais
//   versionnés : « npm run maps:build » les refait à l'identique.
// Aucun identifiant de carte n'est codé en dur : le catalogue lit les manifestes.
//
// Repère d'une carte : le mètre ; X vers l'est, Y vers le haut, Z vers le sud (repère direct de
// three.js) ; origine au départ du parcours, à son altitude. Le parcours (le « rail ») est l'axe de
// la chaussée ; on s'y repère par l'abscisse s, en mètres depuis le départ.

import type { ClimatId } from './climats.ts';

export type MapId = string;

/** Route ouverte (aller simple), ville (boucle dans les rues) ou circuit (boucle fermée). */
export type MapKind = 'route' | 'ville' | 'circuit';

/** Source de données à créditer, dans CREDITS.md et à l'écran de la carte. */
export type MapCredit = {
  /** Ce qui a servi, tel qu'il doit être cité : « IGN, BD TOPO ». */
  source: string;
  /** Nom de la licence : « Licence Ouverte 2.0 », « ODbL 1.0 ». */
  licence: string;
  /** Date des données, année et mois : « 2026-11 ». */
  date: string;
};

/**
 * Lieu d'une carte, pour le menu de la sortie (retour du 18 novembre 2026 : on choisit d'abord le lieu,
 * puis le circuit du lieu) : plusieurs cartes d'un même lieu portent le même `id` et le même `label`.
 */
export type MapZone = {
  /** Identifiant du lieu, partagé par ses cartes : « monaco ». */
  id: string;
  /** Nom du lieu affiché : « Monaco ». */
  label: string;
  /** Nom court de cette carte dans son lieu : « Le circuit » ; à défaut, le nom de la carte. */
  circuit?: string;
};

/** Manifeste d'une carte : public/assets/maps/<id>/map.json. */
export type MapManifest = {
  id: MapId;
  /** Nom affiché : « Les lacs du plateau matheysin ». */
  name: string;
  /** Sous-titre du catalogue : d'où l'on part, où l'on arrive. */
  hint?: string;
  kind: MapKind;
  /** Rang dans le catalogue. */
  order: number;
  /** Lieu de la carte ; absent, la carte fait un lieu à elle seule (son nom). */
  zone?: MapZone;
  /** Fichier de la route, produit par tools/maps/, relatif au dossier de la carte : « route.json ». */
  route: string;
  credits: MapCredit[];
  /**
   * Fond de l'écran de chargement de la sortie : un rendu de la carte par le jeu lui-même (npm run
   * fonds:build, tools/fonds/), un fichier par orientation, relatif au dossier de la carte. Absent,
   * l'écran garde son fond uni.
   */
  fond?: MapBackdrop;
  /** Lignes droites du mode Rodéo (src/data/rodeo.ts) ; absent : la carte n'apparaît pas dans ce mode. */
  droites?: MapDroite[];
};

/**
 * Une ligne droite où deux véhicules courent côte à côte. Relevée à la main dans route.json et tenue par
 * `npm run maps:check` (tools/maps/droites.mjs) : assez droite, assez large, et de quoi ralentir après l'arrivée.
 */
export type MapDroite = {
  /** Identifiant dans la carte : « collins ». Les records en dépendent : ne plus le changer. */
  id: string;
  /** Nom affiché : « Collins Avenue ». */
  label: string;
  /** Abscisse du départ, en mètres. */
  at: number;
  /** Mètres courables depuis `at` : les distances du mode (`DISTANCES_RODEO`) qui y tiennent sont proposées. */
  longueur: number;
};

/** Fond d'un écran de chargement, une image par orientation (WebP, 250 Kio au plus). */
export type MapBackdrop = {
  /** Téléphone couché : 1920 × 1080. */
  paysage: string;
  /** Téléphone debout : 1080 × 1920. */
  portrait: string;
};

/** Ce qui porte la chaussée sur une section du parcours. */
export type RailGround = 'sol' | 'pont' | 'tunnel';

/** Section homogène du parcours, entre deux abscisses. */
export type RailSection = {
  from: number;
  to: number;
  ground: RailGround;
  /** En agglomération : lampadaires, façades proches, vitesse de croisière plus basse. */
  urban: boolean;
  /** Nombre de voies, tous sens confondus. */
  lanes: number;
  /** Largeur de la chaussée, en mètres. */
  width: number;
  /**
   * Vitesse limite, en km/h, quand la donnée la connaît (OpenStreetMap, maxspeed) : le pilote
   * automatique la suit. Absente des cartes fabriquées sans elle.
   */
  speed?: number;
};

/** Point de départ proposé au joueur. */
export type MapStart = {
  id: string;
  /** Nom affiché : « Laffrey ». */
  label: string;
  /** Abscisse du départ. */
  at: number;
  /**
   * Abscisse de son arrivée, quand il a la sienne (distance : src/drive/depart.ts, `distanceArrivee`). Sur une
   * boucle, elle peut être après la ligne qui boucle, donc plus petite que `at`. Absente : le bout de la route,
   * ou le tour complet sur une boucle.
   */
  arrivee?: number;
  /** Départ choisi pour la glisse : proposé en premier en mode drift. */
  drift?: true;
};

/**
 * Rôles des matériaux d'un tronçon. Comme pour les véhicules, chaque tronçon ne porte qu'un maillage
 * par rôle, nommé `fusion_<rôle>`, avec un matériau du même nom que le rôle : l'app y pose ses
 * propres matières (chaussée mouillée, eau qui reflète, fenêtres éclairées), réglables sans refaire
 * la carte.
 */
export type MapMaterialRole =
  | 'chaussee'
  | 'marquage'
  | 'accotement'
  | 'terrain'
  | 'eau'
  | 'mur'
  | 'toit'
  | 'fenetre'
  | 'ouvrage'
  | 'glissiere'
  | 'voie'
  /** Bâti de pierre et fer à claire-voie du décor permanent (`MapRoute.permanent`). */
  | 'pierre'
  | 'treillis'
  /** Enseignes, écrans, fils et viaducs d'une ville de néons (`MapRoute.neons`). */
  | 'neon';

/**
 * Objets répétés, posés par l'app à partir d'une seule géométrie par nature. Feux tricolores et
 * palmiers viennent d'OpenStreetMap (absents des cartes fabriquées sans lui) ; cactus, roches, miroirs,
 * distributeurs et lanternes, des choix de carte.json (« semis », « mobilier »).
 */
export type MapInstanceKind = 'arbre' | 'lampadaire' | 'balise' | 'feu' | 'palmier' | 'massif' | 'etal' | 'cactus' | 'rocher' | 'miroir' | 'distributeur' | 'lanterne' | 'lampion' | 'poteau' | 'foule' | 'hetre' | 'pin' | 'cypres' | 'terrasse' | 'fontaine' | 'portique' | 'kangourou' | 'losange' | 'jetee' | 'parasol' | 'planches' | 'fougere' | 'bloc' | 'bouleau' | 'roseau' | 'roche' | 'ponton' | 'barque' | 'botte' | 'cloture' | 'poteaubois' | 'borne' | 'virage' | 'lavoir';

/** Nombres par instance dans `MapChunk.instances` : x, y, z, échelle, cap (radians autour de Y). */
export const MAP_INSTANCE_STRIDE = 5;

/**
 * Genres de commerces au bord du parcours (OpenStreetMap : amenity, shop, tourism), pour les
 * enseignes de la sortie de nuit. Seul le genre est gardé : jamais le nom ni la marque.
 */
export const MAP_SHOP_KINDS = ['bar', 'cafe', 'resto', 'glaces', 'club', 'pharmacie', 'station', 'hotel', 'garage', 'lavage', 'pneus', 'pieces', 'pain', 'cinema', 'boutique'] as const;
export type MapShopKind = (typeof MAP_SHOP_KINDS)[number];

/** Nombres par commerce dans `MapChunk.shops` : abscisse du parcours, x, y, z (relatifs à `origin`), rang dans MAP_SHOP_KINDS. */
export const MAP_SHOP_STRIDE = 5;

/** Tronçon de décor, chargé puis libéré au fil de la route. */
export type MapChunk = {
  /** Fichier GLB, relatif au dossier de la carte : « chunks/000.glb ». */
  file: string;
  /** Abscisses du parcours couvertes par ce tronçon. */
  from: number;
  to: number;
  /** Position du tronçon dans le repère de la carte ; ses sommets et ses instances lui sont relatifs. */
  origin: [number, number, number];
  /** Boîte englobante dans le repère de la carte : minX, minY, minZ, maxX, maxY, maxZ. */
  box: [number, number, number, number, number, number];
  triangles: number;
  /** Instances par nature, `MAP_INSTANCE_STRIDE` nombres chacune, relatives à `origin`. */
  instances: Partial<Record<MapInstanceKind, number[]>>;
  /**
   * Commerces au bord du parcours, `MAP_SHOP_STRIDE` nombres chacun (carte enrichie par
   * OpenStreetMap ; une liste vide dit que la donnée existe et qu'il n'y a pas de commerce ici).
   * Absent : la sortie pose ses enseignes au jugé.
   */
  shops?: number[];
  /** Lumières colorées des enseignes bâties avec la ville : x, y, z (relatifs à `origin`) et teinte linéaire, six nombres chacune. */
  lueurs?: number[];
};

/** Un fichier du décor permanent. */
export type PermanentFile = { file: string; triangles: number; portees: Record<string, number> };

/** Nombres par lumière dans `MapRoute.reflets`. */
export const MAP_REFLET_STRIDE = 4;

/** Nombres par point dans `MapRoute.rail` : x, y, z. */
export const MAP_RAIL_STRIDE = 3;

/** Parc en bord de mer sur une section droite et plane. Couples [abscisse, écart côté plage] en mètres. */
export type Promenade = {
  debut: number;
  fin: number;
  repere: number;
  origine: [number, number, number];
  direction: [number, number];
  /** Axe, retrait de la façade, largeur disponible (m). */
  postes?: [number, number][];
  parasols?: [number, number][];
  port?: {
    niveau: number;
    voiliers: [number, number][];
    bancs: number[];
  };
};

/** Route d'une carte : public/assets/maps/<id>/route.json, produit par tools/maps/. */
export type MapRoute = {
  terrasses?: boolean;
  /** Pelouses éclairées par les projecteurs des monuments : lumière portée par les sommets du terrain (tools/maps/pelouses.mjs). */
  pelouses?: boolean;
  promenade?: Promenade;
  format: 'pmb-carte';
  version: 1;
  id: MapId;
  /** Vrai si le parcours se referme : après le dernier point, on repart du premier. */
  loop: boolean;
  /** Longueur du parcours, en mètres : (nombre de points − 1) × step. */
  length: number;
  /** Pas du rail, en mètres : le point i est à l'abscisse i × step. */
  step: number;
  /** Axe de la chaussée, lissé et rééchantillonné à pas constant : `MAP_RAIL_STRIDE` nombres par point. */
  rail: number[];
  /** Sections du parcours, jointives, de 0 à `length`. */
  sections: RailSection[];
  /** Masque des glissières par intervalle de rail en mètres, 1 à gauche, 2 à droite. */
  glissieres?: { pas: number; cotes: number[] };
  /**
   * Place où rouler au-delà du bord de la chaussée (trottoir, accotement), tous les `pas` mètres depuis le départ : à
   * gauche et à droite de la marche, jusqu'au premier obstacle (m ; 0 : mur, glissière ou poteau au bord), et hauteur de
   * la bordure à monter (m). Absent : la voiture reste sur la chaussée. `rive` : demi-largeur de la chaussée dessinée
   * (m), un peu plus que celle de la section dans les virages et aux changements de largeur : là où est la bordure.
   */
  bords?: { pas: number; gauche: number[]; droite: number[]; bordure: number[]; rive?: number[] };
  /** Piste fermée (tools/maps/vibreurs.mjs) : place dessinée entre la chaussée et la glissière ou le mur de pneus, à gauche puis à droite (m), une valeur par station. */
  piste?: { place: number[][]; virages?: number[][] };
  /** Tronçons de décor, dans l'ordre du parcours. */
  chunks: MapChunk[];
  starts: MapStart[];
  /** Relief lointain (silhouettes sur le ciel), en un seul fichier dans le repère de la carte. */
  far: { file: string; triangles: number } | null;
  /**
   * Décor permanent. Avec les premiers tronçons : le fleuve et les repères vus de toute la carte ; puis des
   * `parts` chargées en approchant (`boite` : x, z, x, z) : quais, ponts, immeubles de pierre, autres repères.
   * `portees` : distance (m) où la brume efface un repère, par nom de nœud ; les autres nœuds suivent la
   * brume de la route. Absent des cartes sans quais ni repères.
   */
  permanent?: PermanentFile & { parts?: Array<PermanentFile & { boite: [number, number, number, number] }> };
  /** Le terrain porte sa part de pavé (tools/maps/pave.mjs). */
  pave?: boolean;
  /** Chaussée pavée : abscisses de début et de fin, en mètres. Petits pavés en diagonale, ou en rangs (`modeles.chaussee: 'rangs'`). Ailleurs, de l'enrobé. */
  paves?: Array<[number, number]>;
  /** Chaussée en grandes dalles de granit : abscisses de début et de fin, en mètres. */
  dallage?: Array<[number, number]>;
  /** Chaussée à rails de tramway sur ses dalles de granit : abscisses de début et de fin, en mètres (tools/maps/tramway.mjs). */
  rails?: Array<[number, number]>;
  /** Lumières au bord du fleuve dont la nuit étire le reflet, `MAP_REFLET_STRIDE` nombres chacune : x, z, hauteur sur l'eau, teinte (0xrrggbb). */
  reflets?: number[];
  /** Océan à houle (tools/maps/houle.mjs, src/drive/scene/houle.ts) : niveau de l'eau (m, repère de la carte). */
  mer?: { niveau: number };
  /** Niveau du fleuve (m, repère de la carte) : son eau prend le miroir planaire. */
  fleuve?: number;
  /**
   * Modèle d'un objet répété, quand le lieu n'a pas celui de tous les jours. `axe` : ligne centrale jaune ;
   * `lampadaire: 'papier'` : lanterne de papier au bout d'une perche courte (`'globes'` : trois globes laiteux) ; `chaussee: 'dalles'` : dallage de pierre ;
   * `virage: 'panneaux'` : chevrons sans glissière ajoutée (`'rares'` : quelques-uns, dehors des virages serrés ; `'creneaux'` : dressés sur le parapet) ; `bord: 'piste'` : vibreurs, graviers et bitume peint (circuit.ts), `'course'` : circuit en ville, tribunes et grillages seuls, `'port'` : béton d'un port de commerce (docks.ts) ; `bati` : devantures de planches (`bois`), immeubles étroits et vitrés (`neon`), maisons peintes de bord de mer (`balneaire`), petits hôtels pastel à néons (`deco`) ;
   * `conduite: 'gauche'` : les panneaux de bord de route sont tous à gauche. `trottoirs: false` : village au bas-côté de gravier.
   */
  modeles?: { arbre?: 'platane' | 'cedre' | 'yucca' | 'feuillu' | 'eucalyptus'; lampadaire?: 'lanterne' | 'papier' | 'globes'; chaussee?: 'dalles' | 'rangs'; glissiere?: 'blanche'; axe?: 'jaune'; virage?: 'panneaux' | 'creneaux' | 'rares'; bati?: 'bois' | 'neon' | 'balneaire' | 'deco' | 'montagne'; conduite?: 'gauche'; trottoirs?: false; bord?: 'piste' | 'course' | 'port' };
  /** Ville de néons (tools/maps/neons.mjs) : atlas des mots d'enseigne, relatif au dossier de la carte. */
  neons?: { atlas: string };
  /** Climat du lieu (src/data/climats.ts) : sol, ciel et brume. Absent : celui de tous les jours. */
  climat?: ClimatId;
  /** Mot de l'enseigne d'un commerce, par nature, quand le pays n'a pas celui de tous les jours. */
  enseignes?: Partial<Record<MapShopKind, string>>;
};
