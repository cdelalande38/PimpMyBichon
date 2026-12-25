// Le format « Drift » de la sortie (demande du 18 novembre 2026 : « Les drift donnent des points ») : ce que
// vaut un drift, et les paliers des médailles. Le calcul est dans src/jeu/drift.ts ; la glisse elle-même (le
// coup de frein, l'angle tenu au gaz) dans src/data/adherence.ts (`DRIFT`) et src/drive/pilote.ts.
//
// Un drift : la caisse en travers d'au moins `angleMin`, à `vitesseMin` au moins. Il rapporte, chaque seconde,
// `parSeconde` points à `angleRef` et `vitesseRef`, en proportion de l'angle (compté jusqu'à `angleMax`) et de la
// vitesse au-delà de `vitesseMin` (jusqu'à `vitesseMax`). C'est le virage qui paie : plein tarif quand la route tourne
// du côté du drift, `horsVirage` de ce tarif ailleurs (en ligne droite, à contre-courbe). Les zones payées viennent des
// virages de la route, sans donnée de carte : là où son rayon descend sous `zone.rayonMax` m, plus `zone.marge` m
// avant et après (l'entrée et la sortie), une case tous les `zone.pas` m.
//
// Un drift finit quand la caisse reste droite `tolerance` s ; plus court que `dureeMin`, il ne compte pas. Le
// multiplicateur (jusqu'à `multMax`) monte quand on tient : un cran toutes les `cran` s payées plein tarif, moins vite
// sous `franc` points par seconde (un drift pauvre), et un de plus à la fin du drift si la jauge a dépassé `bon`. Un
// cran vaut pour les points à venir. Il se garde `enchainement` s sans drift payé, d'un virage à l'autre. Marteler DRIFT
// ne paie pas : l'impulsion d'un appui ne remplit pas la jauge, et relancer une glisse déjà partie la vide, sans points ;
// d'un virage à l'autre d'un S, relever puis reposer le doigt ne coûte rien.
//
// Traîner DRIFT partout, sans jamais freiner, ne paie pas non plus : hors virage, la glisse chauffe les pneus ; au-delà de
// `pneus.cuits` s cumulées (comptées jusqu'à `pneus.max`), le virage ne rapporte plus que `horsVirage`, le temps qu'ils
// refroidissent : `pneus.droit` s par seconde caisse droite, `pneus.virage` en glisse dans un virage payé. Appuyer une seconde
// trop tôt et lâcher une demi-seconde trop tard ne coûte rien.
//
// Frôler le bord ne coûte rien, rouler sur le trottoir non plus ; un vrai choc (`SURVIRAGE.choc`, src/data/adherence.ts)
// perd le drift en cours et `bordCrans` crans.
// Longer un mur ne paie pas : au-delà de `frole` s de contact cumulé (compté jusqu'à `bordMax`, oublié deux fois moins
// vite), plus de points, et le drift finit, compté ; tant qu'on y est, aucun ne commence. Le compteur ne montre un drift (en cours, compté ou perdu) qu'à partir de `affichage`
// points : pas de « 2 » qui clignote.
//
// Paliers des médailles : simulés par `npm run courses:drift` (tools/courses/paliers-drift.mjs,
// src/drive/simulationDrift.ts) sur chaque départ de chaque carte, avec chaque véhicule du catalogue, au sec, sous la
// pluie et sur la neige. Résultat versionné dans public/assets/maps/<id>/drift.json, lu ici au build ; sans ce fichier,
// le format se court, sans médaille.

import type { Weather } from '../drive/contrat.ts';
import type { ManqueVirage, Medaille, NoteVirage } from '../jeu/contrat.ts';

export const POINTS_DRIFT = {
  angleMin: 0.17,
  vitesseMin: 5.5,
  parSeconde: 100,
  angleRef: 0.5,
  angleMax: 1.1,
  vitesseRef: 15,
  vitesseMax: 40,
  tolerance: 0.35,
  dureeMin: 0.4,
  enchainement: 1.5,
  multMax: 5,
  frole: 0.2,
  bordMax: 0.3,
  bordCrans: 2,
  affichage: 15,
  horsVirage: 0.02,
  zone: { rayonMax: 250, marge: 25, pas: 5 },
  cran: 1.5,
  franc: 25,
  bon: 0.5,
  pneus: { cuits: 1.5, max: 6, droit: 0.5, virage: 0.3 },
} as const;

/**
 * La note d'un virage, à sa sortie (src/jeu/viragesDrift.ts) : elle juge le geste, jamais les points.
 * - `correct`, `enorme` : part de sa longueur à passer en glisse payée ; en dessous de `correct`, ou un drift perdu contre le
 *   bord, il est raté.
 * - `familles` : ce que le véhicule sait tenir : la part du virage qu'il faut pour Propre (une moto repart moins vite d'un
 *   côté à l'autre), et l'angle moyen (rad) pour Propre et pour Énorme (une propulsion ouvre plus qu'une traction).
 * - `elan` : mètres après la ligne qui ne se jugent pas (on part arrêté) ; `longueurMin` : un bout de virage plus court non plus.
 * - `trou` : deux zones du même côté que moins de mètres séparent ne font qu'un virage.
 * Calé sur les conducteurs simulés (src/drive/simulationDrift.ts), avec chaque véhicule, par chaque météo : le maladroit a surtout Correct,
 * l'appliqué surtout Propre, Énorme reste rare.
 */
export const NOTES_DRIFT = {
  correct: 0.3,
  enorme: 0.95,
  familles: {
    propulsion: { part: 0.82, propre: 0.35, enorme: 0.55 },
    integrale: { part: 0.82, propre: 0.35, enorme: 0.5 },
    traction: { part: 0.82, propre: 0.35, enorme: 0.495 },
    moto: { part: 0.72, propre: 0.2, enorme: 0.28 },
  },
  elan: 20,
  longueurMin: 30,
  trou: 15,
} as const;

/** Un virage à drifter : son entrée et sa sortie peintes sur la chaussée ; la mini-carte le montre de la teinte de l'entrée. */
export const COULEURS_VIRAGE = { entree: '#5fc2ff', sortie: '#ff8a1f' } as const;

/** Chaque note : son nom, sa lettre (lisible sans la couleur) et sa teinte, sur fond sombre comme sous un texte sombre. */
export const NOTES_VIRAGE = {
  rate: { label: 'Raté', lettre: 'R', couleur: '#ff7585' },
  correct: { label: 'Correct', lettre: 'C', couleur: '#ffb224' },
  propre: { label: 'Propre', lettre: 'P', couleur: '#22d3b6' },
  enorme: { label: 'Énorme', lettre: 'É', couleur: '#ff7ddb' },
} as const satisfies Record<NoteVirage, { label: string; lettre: string; couleur: string }>;

/** Ce qui a manqué à un virage, après « Le 4 t’attend : » : court, pour que la phrase tienne en deux lignes, téléphone couché. */
export const MANQUES_VIRAGE = {
  bord: 'drift perdu contre le bord',
  absent: 'tu ne glisses pas du bon côté',
  cuit: 'pneus cuits, roule droit avant',
  tard: 'tu pars trop tard',
  tot: 'tu lâches trop tôt',
  coupe: 'ta glisse se coupe en route',
  angle: 'mets plus d’angle',
} as const satisfies Record<ManqueVirage, string>;

/**
 * Clé d'un record de drift dans `meilleurs`, par météo : toutes catégories, ou celui d'un véhicule. Les scores d'avant le
 * barème du 23 décembre 2026 (clés `score|…`, dont certains au martelage) restent dans la sauvegarde sans plus être proposés,
 * comme ceux d'avant l'allure réduite du 24 (`drift3|…`).
 */
export function cleScore(carte: string, depart: string, meteo: Weather, vehicule?: string): string {
  return `drift4|${carte}|${depart}|${meteo}${vehicule ? `|${vehicule}` : ''}`;
}

/** Le record d'avant la conduite d'aujourd'hui (à défaut, celui d'avant encore, sans sa météo) : il se lit à part, sans être à battre. */
export function ancienRecordDrift(meilleurs: Readonly<Record<string, number>>, carte: string, depart: string, meteo: Weather): number | undefined {
  return meilleurs[`drift3|${carte}|${depart}|${meteo}`] ?? meilleurs[`drift2|${carte}|${depart}`];
}

/**
 * Ligne d'aide du format, au départ et jusqu'au premier drift compté (retour du 19 novembre 2026 : « j'ai pas
 * compris comment ») : le geste qui fait glisser en direction libre (src/data/adherence.ts, `DRIFT`).
 */
export const AIDE_DRIFT = 'À l’entrée du virage, braque et tiens DRIFT jusqu’à la sortie.';

/**
 * Part de l'or (le meilleur parcours des conducteurs simulés appliqués, au-dessus de ceux qui ne freinent jamais) qu'il faut
 * pour chaque médaille, de la plus haute à la plus basse. Celle du bronze est un plafond : l'outil l'abaisse là où le conducteur
 * maladroit (0,2 s de retard, 20 % d'erreur) ne l'aurait pas neuf fois sur dix. `npm run courses:drift` redonne ce qu'il gagne.
 */
export const PARTS_DRIFT = { or: 1, argent: 0.5, bronze: 0.3 } as const satisfies Record<Medaille, number>;
const MEDAILLES = Object.keys(PARTS_DRIFT) as readonly Medaille[];

/**
 * Virages payés qu'il faut sur un parcours pour le proposer en drift (l'outil écarte les autres) : avec un seul, l'or se
 * prenait en une glisse ; avec trois, un conducteur maladroit n'avait pas toujours le bronze. L'outil écarte aussi ceux où
 * deux virages suffisent à l'or (une seule longue courbe y porte presque tout le score).
 */
export const VIRAGES_MIN = 4;

/** Les points qu'il faut pour l'or et pour le bronze. */
export interface SeuilsDrift {
  or: number;
  bronze: number;
}

/** Seuils d'un départ par une météo, dans drift.json : la médiane du catalogue, et par véhicule. */
export interface ReferenceDrift extends SeuilsDrift {
  vehicules: Readonly<Record<string, SeuilsDrift>>;
}

/** public/assets/maps/<id>/drift.json, écrit par l'outil. */
export interface FichierDrift {
  format: 'pmb-drift';
  version: 3;
  /** Par départ (MapStart.id), puis par météo. */
  departs: Readonly<Record<string, Readonly<Partial<Record<Weather, ReferenceDrift>>>>>;
}

const objet = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {});
const positif = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const seuils = (value: unknown): value is SeuilsDrift => positif(objet(value).or) && positif(objet(value).bronze);

/** Lecture tolérante d'un drift.json : ce qui est mal formé est écarté (pas de médaille, le format se court). */
export function lireFichierDrift(raw: unknown): FichierDrift | null {
  const source = objet(raw);
  if (source.format !== 'pmb-drift' || source.version !== 3) return null;
  const departs: Record<string, Partial<Record<Weather, ReferenceDrift>>> = {};
  for (const [depart, parMeteo] of Object.entries(objet(source.departs))) {
    for (const meteo of ['sec', 'pluie', 'neige'] as const) {
      const reference = objet(objet(parMeteo)[meteo]);
      if (!seuils(reference)) continue;
      const vehicules = Object.fromEntries(Object.entries(objet(reference.vehicules)).filter((e): e is [string, SeuilsDrift] => seuils(e[1])));
      (departs[depart] ??= {})[meteo] = { or: reference.or, bronze: reference.bronze, vehicules };
    }
  }
  return { format: 'pmb-drift', version: 3, departs };
}

const FICHIERS = import.meta.glob<unknown>('../../public/assets/maps/*/drift.json', { eager: true, import: 'default' });

/** Scores de référence par carte (dossier de la carte), lus au build. */
export const REFERENCES_DRIFT: Readonly<Record<string, FichierDrift>> = Object.fromEntries(
  Object.entries(FICHIERS)
    .map(([path, raw]) => [path.split('/').slice(-2)[0] ?? '', lireFichierDrift(raw)] as const)
    .filter((entry): entry is readonly [string, FichierDrift] => entry[0] !== '' && entry[1] !== null),
);

/** Seuils d'un départ par cette météo : ceux du véhicule s'il a été simulé, sinon la médiane ; `null` sans référence. */
export function scoreReference(carte: string, depart: string, meteo: Weather, vehicule?: string, references: Readonly<Record<string, FichierDrift>> = REFERENCES_DRIFT): SeuilsDrift | null {
  const ref = references[carte]?.departs[depart]?.[meteo];
  if (!ref) return null;
  return (vehicule ? ref.vehicules[vehicule] : undefined) ?? ref;
}

/** Un départ est-il proposé en drift ? L'outil écarte ceux qui n'ont presque pas de virage ; sans fichier, la carte les garde tous. */
export function driftPropose(carte: string, depart: string, references: Readonly<Record<string, FichierDrift>> = REFERENCES_DRIFT): boolean {
  const fichier = references[carte];
  return !fichier || fichier.departs[depart] !== undefined;
}

/** Paliers des médailles (points) : l'argent est une part de l'or, arrondie à la dizaine. */
export function paliersDrift({ or, bronze }: SeuilsDrift): Readonly<Record<Medaille, number>> {
  return { or, argent: Math.round((or * PARTS_DRIFT.argent) / 10) * 10, bronze };
}

/** Médaille d'un score ; `null` sous le bronze ou sans référence. */
export function medailleDrift(score: number, reference: SeuilsDrift | null): Medaille | null {
  if (reference === null || !(Number.isFinite(score) && score > 0)) return null;
  const paliers = paliersDrift(reference);
  return MEDAILLES.find((id) => score >= paliers[id]) ?? null;
}

/** « 12 450 points ». */
export function formatPoints(n: number): string {
  return `${Math.round(Number.isFinite(n) ? n : 0).toLocaleString('fr-FR')} points`;
}
