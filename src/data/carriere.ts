/// <reference types="vite/client" />
// Le mode carrière (§ 5.5, demande du commanditaire du 18 novembre 2026 : « dans le mode carrière […] on
// fait faire des circuits aux joueurs et au fur et à mesure des circuits on lui annonce le prochain […]
// afin que le joueur puisse préparer son véhicule ») : une suite ordonnée de rendez-vous imposés. Chacun
// fixe la carte, le départ, le format, la météo et le moment ; l'objectif pour passer au suivant (finir,
// ou décrocher au moins le bronze) ; la prime, payée une fois, en plus des gains de la course.
//
// Vague V (demande du 18 novembre 2026, 22 h 10 : « J'ai déjà terminé le mode carrière avec les 12 courses.
// Il faut ajouter du challenge […] Il faudra une suite ») : la carrière passe à une liste de SAISONS (titre,
// sous-titre, rendez-vous). La première reprend les douze rendez-vous d'origine, sans rien y changer
// (identifiants, primes, objectifs) : la progression, rangée par identifiant de rendez-vous, se relit
// telle quelle. Une saison s'ouvre quand la précédente est bouclée. Les objectifs montent à l'argent et à
// l'or ; un rendez-vous peut poser une ou deux CONTRAINTES vérifiables à l'arrivée (`CONTRAINTES`).
//
// La suite vit en données, dans public/assets/carriere/carriere.json (aucun identifiant de carte dans
// src/), lue au build et validée ici contre le catalogue des cartes (src/data/maps.ts) et leurs temps de
// référence (courses.json, src/data/courses.ts) : une carte, un départ ou un format inconnus, et la suite
// s'arrête avant sa saison (`PROBLEMES_CARRIERE`, relu par tests/unit/carriere.test.ts), plutôt que d'être
// trouée. Les règles de la progression sont dans src/jeu/carriere.ts.
//
// Saison 3 : un rendez-vous peut aussi se courir au drift (la médaille se prend au score, src/data/drift.ts),
// ou contre un adversaire (`objectif: "devant"` et sa difficulté, `niveau`) : en duel, sur un tour, ou en
// rodéo, sur une ligne droite de la carte (src/data/rodeo.ts). L'adversaire est celui à la mesure du véhicule du
// joueur, sauf si `rivaux` le nomme.
//
// Course à plusieurs : `partants` (3 ou 6, joueur compris), `niveau`, et l'objectif « podium » (`placesPodium`) ou
// « premier ». Le plateau se tire à chaque course, comme au menu.
//
// Saison 6 (25 décembre 2026 : « Tenir compte de tout ces nouveaux véhicules, modes et cartes ») : un rendez-vous peut
// imposer un véhicule du catalogue (`vehicule`) et nommer ses adversaires (`rivaux`), pour que la course colle à l'histoire.

import type { MeteoCourse, MomentCourse } from '../jeu/contrat.ts';
import { ADVERSAIRES, NIVEAUX_DUEL, PARTANTS, type Adversaire, type NiveauDuel, type Partants } from './adversaires.ts';
import { formatSpec, REFERENCES, type FichierCourses } from './courses.ts';
import { REFERENCES_DRIFT, type FichierDrift } from './drift.ts';
import { MAPS } from './maps.ts';
import type { MapManifest } from './mapTypes.ts';
import { departsRodeo } from './rodeo.ts';
import type { VehicleManifest } from './vehicleTypes.ts';
import { VEHICLES } from './vehicles.ts';

/** Ce qu'il faut pour passer au rendez-vous suivant : finir la course, finir avec cette médaille au moins, finir devant l'adversaire, ou, dans une course à plusieurs, monter sur le podium ou gagner. */
export type ObjectifRendezVous = 'finir' | 'bronze' | 'argent' | 'or' | 'devant' | 'podium' | 'premier';

/** Les places qui valent le podium : trois à six au départ, deux à trois. */
export const placesPodium = (partants: number): number => (partants >= 6 ? 3 : 2);
/** La dernière place qui remplit l'objectif d'une course à plusieurs ; 0 : pas une affaire de place. */
export const placeVisee = (rdv: Pick<RendezVous, 'objectif' | 'partants'>): number => (rdv.objectif === 'premier' ? 1 : rdv.objectif === 'podium' ? placesPodium(rdv.partants ?? 6) : 0);

/**
 * Contraintes d'un rendez-vous, vérifiées à l'arrivée sur ce que la course a mesuré (src/jeu/contrat.ts,
 * `ResultatCourse`) : aucune poussée de NOS (`stats.nos`), aucun choc contre le bord (`stats.chocs`), un
 * véhicule de la famille dite (`kind` du manifeste). Écartées faute de pouvoir les vérifier honnêtement
 * sans réécrire la conduite : la direction sans assistance (un réglage qui se change en route, absent du
 * résultat), la glisse (mesure en chantier pour le format Drift).
 */
export type ContrainteRendezVous = 'sans-nos' | 'sans-choc' | 'moto' | 'voiture';

export interface RendezVous {
  id: string;
  /** Petit nom du rendez-vous, affiché sous son numéro. */
  titre: string;
  /** Carte (dossier de public/assets/maps/). */
  carte: string;
  /** Départ de la carte (MapStart.id) ; en rodéo, sa ligne droite et sa distance (`departsRodeo`). */
  depart: string;
  format: 'tour1' | 'tours3' | 'drift' | 'rodeo';
  meteo: MeteoCourse;
  moment: MomentCourse;
  objectif: ObjectifRendezVous;
  /** Objectif « devant » ou course à plusieurs : la difficulté des adversaires (`NiveauDuel.id`) ; absent sinon. */
  niveau?: string;
  /** Course à plusieurs : véhicules au départ, joueur compris ; absent sinon. */
  partants?: Partants;
  /** Véhicule imposé (`VehicleManifest.id`) ; absent : au choix. */
  vehicule?: string;
  /** Adversaires nommés (`Adversaire.id`) : en tête de la grille, le plus fort d'abord, les autres places tirées au sort ; un seul en duel. */
  rivaux?: readonly string[];
  /** Prime du rendez-vous réussi, en dollars, payée une seule fois. */
  prime: number;
  /** Contraintes (deux au plus) ; vide : aucune. */
  contraintes: readonly ContrainteRendezVous[];
}

/** Une saison : une suite de rendez-vous, ouverte quand la précédente est bouclée. */
export interface Saison {
  id: string;
  /** « L'échauffement », affiché après « Saison 1 ». */
  titre: string;
  /** Une ligne sous le titre. */
  sousTitre: string;
  rendezVous: readonly RendezVous[];
  /** Haut fait accordé quand la saison est bouclée (src/data/hautsFaits.ts) ; absent : aucun. */
  hautFait?: string;
  /** Haut fait accordé quand tous ses rendez-vous ont l'or ; absent : aucun. */
  hautFaitOr?: string;
}

/** Bornes de la prime d'un rendez-vous (consigne du 18 novembre 2026 : de 40 $ à 150 $ ; vague V, saison 2 plus dure : jusqu'à 250 $ ; saison 3 : jusqu'à 350 $ ; saison 4 : jusqu'à 400 $ ; saison 5 : jusqu'à 450 $ ; saison 6 : jusqu'à 600 $). */
export const PRIME_MIN = 40;
export const PRIME_MAX = 600;
/** Rendez-vous au plus, toutes saisons comprises (taille de la sauvegarde). */
export const RENDEZ_VOUS_MAX = 72;
/** Saisons au plus. */
export const SAISONS_MAX = 6;

const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const FORMATS: readonly RendezVous['format'][] = ['tour1', 'tours3', 'drift', 'rodeo'];
const METEOS: readonly MeteoCourse[] = ['sec', 'pluie', 'neige'];
const MOMENTS_COURSE: readonly MomentCourse[] = ['jour', 'nuit'];
const OBJECTIFS: readonly ObjectifRendezVous[] = ['finir', 'bronze', 'argent', 'or', 'devant', 'podium', 'premier'];
export const CONTRAINTES: readonly ContrainteRendezVous[] = ['sans-nos', 'sans-choc', 'moto', 'voiture'];

export interface ContexteCarriere {
  cartes: readonly Pick<MapManifest, 'id' | 'droites'>[];
  /** Temps de référence par carte : ils disent les départs connus et les formats qui s'y courent. */
  references: Readonly<Record<string, FichierCourses>>;
  /** Scores de référence du drift par carte. */
  drift: Readonly<Record<string, FichierDrift>>;
  /** Difficultés de l'adversaire. */
  niveaux: readonly Pick<NiveauDuel, 'id'>[];
  /** Véhicules et adversaires qu'un rendez-vous peut nommer. */
  vehicules: readonly Pick<VehicleManifest, 'id'>[];
  adversaires: readonly Pick<Adversaire, 'id'>[];
}

export interface LectureCarriere {
  saisons: readonly Saison[];
  /** Tous les rendez-vous, saison après saison. */
  rendezVous: readonly RendezVous[];
  /** Problèmes trouvés. Une saison qui en a un ferme la suite : elle et les suivantes sont écartées, celles d'avant se jouent. */
  problemes: readonly string[];
}

const texte = (value: unknown, max: number): value is string => typeof value === 'string' && value.trim() !== '' && value.length <= max;

/**
 * Valide le fichier de la carrière. Refuse une carte absente du catalogue, un départ que ses temps de
 * référence ne connaissent pas, un format qui ne s'y court pas (trois tours : sur une boucle seulement),
 * une météo, un moment, un objectif ou une contrainte inconnus, une prime hors bornes, un identifiant de
 * rendez-vous ou de saison en double, une saison vide ; un drift sans palier, une ligne droite que la carte
 * n'a pas, un adversaire sans difficulté connue, un véhicule ou un rival inconnus. Un fichier d'un autre format ou d'une autre version est refusé en entier.
 */
export function lireCarriere(raw: unknown, contexte: ContexteCarriere): LectureCarriere {
  const problemes: string[] = [];
  const where = 'public/assets/carriere/carriere.json';
  const refus = (motif: string): LectureCarriere => ({ saisons: [], rendezVous: [], problemes: [`${where} : ${motif}`] });
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return refus('ce n’est pas un objet');
  const source = raw as Record<string, unknown>;
  if (source.format !== 'pmb-carriere' || source.version !== 2) problemes.push(`${where} : format ou version inconnus (attendu : pmb-carriere, 2)`);
  const listeSaisons = Array.isArray(source.saisons) ? (source.saisons as unknown[]) : null;
  if (!listeSaisons || listeSaisons.length === 0) problemes.push(`${where} : saisons doit être une liste non vide`);
  else if (listeSaisons.length > SAISONS_MAX) problemes.push(`${where} : ${listeSaisons.length} saisons, ${SAISONS_MAX} au plus`);
  const vus = new Set<string>();
  const saisonsVues = new Set<string>();
  const saisons: Saison[] = [];
  let numero = 0;
  (listeSaisons ?? []).slice(0, SAISONS_MAX).forEach((brut, s) => {
    const laSaison = `saison n° ${s + 1}`;
    if (typeof brut !== 'object' || brut === null || Array.isArray(brut)) {
      problemes.push(`${laSaison} : ce n’est pas un objet`);
      return;
    }
    const sa = brut as Record<string, unknown>;
    if (typeof sa.id !== 'string' || !ID.test(sa.id)) problemes.push(`${laSaison} : id invalide (minuscules, chiffres et « - »)`);
    else if (saisonsVues.has(sa.id)) problemes.push(`${laSaison} : id « ${sa.id} » en double`);
    else saisonsVues.add(sa.id);
    if (!texte(sa.titre, 40)) problemes.push(`${laSaison} : titre manquant (40 signes au plus)`);
    if (!texte(sa.sousTitre, 90)) problemes.push(`${laSaison} : sousTitre manquant (90 signes au plus)`);
    for (const cle of ['hautFait', 'hautFaitOr'] as const) {
      if (sa[cle] !== undefined && (typeof sa[cle] !== 'string' || !ID.test(sa[cle]))) problemes.push(`${laSaison} : ${cle} invalide`);
    }
    const liste = Array.isArray(sa.rendezVous) ? (sa.rendezVous as unknown[]) : null;
    if (!liste || liste.length === 0) problemes.push(`${laSaison} : rendezVous doit être une liste non vide`);
    const rendezVous: RendezVous[] = [];
    for (const item of liste ?? []) {
      numero += 1;
      if (numero > RENDEZ_VOUS_MAX) {
        problemes.push(`${where} : plus de ${RENDEZ_VOUS_MAX} rendez-vous`);
        break;
      }
      const lu = lireRendezVous(item, `${laSaison}, rendez-vous n° ${rendezVous.length + 1}`, contexte, vus, problemes);
      if (lu) rendezVous.push(lu);
    }
    // Au premier problème, la suite s'arrête : ni cette saison, ni celles d'après.
    if (problemes.length > 0) return;
    saisons.push({
      id: String(sa.id),
      titre: typeof sa.titre === 'string' ? sa.titre.trim() : '',
      sousTitre: typeof sa.sousTitre === 'string' ? sa.sousTitre.trim() : '',
      rendezVous,
      ...(typeof sa.hautFait === 'string' ? { hautFait: sa.hautFait } : {}),
      ...(typeof sa.hautFaitOr === 'string' ? { hautFaitOr: sa.hautFaitOr } : {}),
    });
  });
  return { saisons, rendezVous: saisons.flatMap((saison) => saison.rendezVous), problemes };
}

function lireRendezVous(item: unknown, ici: string, contexte: ContexteCarriere, vus: Set<string>, problemes: string[]): RendezVous | null {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) {
    problemes.push(`${ici} : ce n’est pas un objet`);
    return null;
  }
  const r = item as Record<string, unknown>;
  const avant = problemes.length;
  if (typeof r.id !== 'string' || !ID.test(r.id)) problemes.push(`${ici} : id invalide (minuscules, chiffres et « - »)`);
  else if (vus.has(r.id)) problemes.push(`${ici} : id « ${r.id} » en double`);
  else vus.add(r.id);
  if (!texte(r.titre, 60)) problemes.push(`${ici} : titre manquant (60 signes au plus)`);
  const carte = typeof r.carte === 'string' ? r.carte : '';
  const references = contexte.references[carte];
  const map = contexte.cartes.find((m) => m.id === carte);
  const depart = String(r.depart);
  const connu = r.format === 'rodeo' ? departsRodeo(map).some((d) => d.id === depart) : references?.departs[depart];
  if (!map) problemes.push(`${ici} : carte « ${String(r.carte)} » inconnue du catalogue`);
  else if (!references) problemes.push(`${ici} : la carte « ${carte} » n’a pas de temps de référence (npm run courses:temps)`);
  else if (!connu) problemes.push(`${ici} : départ « ${depart} » inconnu sur « ${carte} »`);
  if (!FORMATS.includes(r.format as RendezVous['format'])) problemes.push(`${ici} : format « ${String(r.format)} » inconnu (${FORMATS.join(', ')})`);
  else if (connu) {
    const seCourt =
      r.format === 'drift' ? contexte.drift[carte]?.departs[depart]?.[r.meteo as MeteoCourse]
      : r.format === 'rodeo' ? references?.rodeo?.[depart]
      : references?.departs[depart]?.[r.format as 'tour1' | 'tours3'];
    if (!seCourt) problemes.push(`${ici} : le format « ${String(r.format)} » ne se court pas depuis « ${depart} » sur « ${carte} »`);
  }
  if (!METEOS.includes(r.meteo as MeteoCourse)) problemes.push(`${ici} : météo « ${String(r.meteo)} » inconnue`);
  if (!MOMENTS_COURSE.includes(r.moment as MomentCourse)) problemes.push(`${ici} : moment « ${String(r.moment)} » inconnu`);
  if (!OBJECTIFS.includes(r.objectif as ObjectifRendezVous)) problemes.push(`${ici} : objectif « ${String(r.objectif)} » inconnu (${OBJECTIFS.join(', ')})`);
  // Un adversaire en duel (un tour) et en rodéo ; le rodéo ne se court que pour finir devant.
  else if (r.format === 'rodeo' ? r.objectif !== 'devant' : r.objectif === 'devant' && r.format !== 'tour1') problemes.push(`${ici} : l’objectif « ${String(r.objectif)} » ne va pas avec le format « ${String(r.format)} »`);
  const peloton = r.objectif === 'podium' || r.objectif === 'premier';
  if (peloton ? !PARTANTS.includes(r.partants as Partants) : r.partants !== undefined) problemes.push(`${ici} : partants ${PARTANTS.join(' ou ')}, avec l’objectif « podium » ou « premier » (et eux seuls)`);
  if (peloton && r.format !== 'tour1' && r.format !== 'tours3') problemes.push(`${ici} : une course à plusieurs se court en un ou trois tours, pas au format « ${String(r.format)} »`);
  if (r.objectif === 'devant' || peloton ? !contexte.niveaux.some((n) => n.id === r.niveau) : r.niveau !== undefined) problemes.push(`${ici} : niveau « ${String(r.niveau)} » inconnu, ou sans adversaire à battre`);
  if (typeof r.prime !== 'number' || !Number.isInteger(r.prime) || r.prime < PRIME_MIN || r.prime > PRIME_MAX) problemes.push(`${ici} : prime entre ${PRIME_MIN} et ${PRIME_MAX} $ attendue`);
  const contraintes = r.contraintes === undefined ? [] : Array.isArray(r.contraintes) ? (r.contraintes as unknown[]) : null;
  if (!contraintes || contraintes.length > 2) problemes.push(`${ici} : contraintes : une liste de deux au plus`);
  else {
    for (const c of contraintes) if (!CONTRAINTES.includes(c as ContrainteRendezVous)) problemes.push(`${ici} : contrainte « ${String(c)} » inconnue (${CONTRAINTES.join(', ')})`);
    if (new Set(contraintes).size !== contraintes.length || (contraintes.includes('moto') && contraintes.includes('voiture'))) problemes.push(`${ici} : contraintes en double ou contradictoires`);
  }
  if (r.vehicule !== undefined && (!contexte.vehicules.some((v) => v.id === r.vehicule) || contraintes?.includes('moto') || contraintes?.includes('voiture'))) problemes.push(`${ici} : véhicule « ${String(r.vehicule)} » absent du catalogue, ou famille imposée en plus`);
  const places = peloton ? Number(r.partants) - 1 : r.objectif === 'devant' && r.format === 'tour1' ? 1 : 0;
  const rivaux = r.rivaux === undefined ? null : Array.isArray(r.rivaux) ? (r.rivaux as unknown[]) : [];
  if (rivaux && (rivaux.length === 0 || rivaux.length > places || new Set(rivaux).size !== rivaux.length || !rivaux.every((id) => contexte.adversaires.some((a) => a.id === id)))) problemes.push(`${ici} : rivaux : de un à ${places} adversaires connus, tous différents`);
  if (problemes.length !== avant) return null;
  return {
    id: r.id as string,
    titre: (r.titre as string).trim(),
    carte,
    depart: r.depart as string,
    format: r.format as RendezVous['format'],
    meteo: r.meteo as MeteoCourse,
    moment: r.moment as MomentCourse,
    objectif: r.objectif as ObjectifRendezVous,
    ...(r.objectif === 'devant' || peloton ? { niveau: r.niveau as string } : {}),
    ...(peloton ? { partants: r.partants as Partants } : {}),
    ...(r.vehicule !== undefined ? { vehicule: r.vehicule as string } : {}),
    ...(rivaux ? { rivaux: rivaux as string[] } : {}),
    prime: r.prime as number,
    contraintes: (contraintes ?? []) as ContrainteRendezVous[],
  };
}

const FICHIERS = import.meta.glob<unknown>('../../public/assets/carriere/carriere.json', { eager: true, import: 'default' });
const LECTURE = lireCarriere(Object.values(FICHIERS)[0] ?? null, { cartes: MAPS, references: REFERENCES, drift: REFERENCES_DRIFT, niveaux: NIVEAUX_DUEL, vehicules: VEHICLES, adversaires: ADVERSAIRES });

/** Les saisons, dans l'ordre ; vide si le fichier manque ou s'il est refusé. */
export const SAISONS: readonly Saison[] = LECTURE.saisons;
/** Tous les rendez-vous, saison après saison (la progression les suit dans cet ordre). */
export const CARRIERE: readonly RendezVous[] = LECTURE.rendezVous;
/** Ce qui fait refuser le fichier de la carrière (vide quand tout va bien). */
export const PROBLEMES_CARRIERE: readonly string[] = LECTURE.problemes;

export function rendezVousParId(id: string | null | undefined, carriere: readonly RendezVous[] = CARRIERE): RendezVous | undefined {
  return id ? carriere.find((rdv) => rdv.id === id) : undefined;
}

/** Place d'un rendez-vous : sa saison (rang 0 pour la première) et son rang dans la saison (0 pour le premier). */
export interface PlaceRendezVous {
  saison: Saison;
  indexSaison: number;
  rang: number;
}

export function placeDe(id: string | null | undefined, saisons: readonly Saison[] = SAISONS): PlaceRendezVous | null {
  if (!id) return null;
  for (let s = 0; s < saisons.length; s += 1) {
    const saison = saisons[s]!;
    const rang = saison.rendezVous.findIndex((rdv) => rdv.id === id);
    if (rang >= 0) return { saison, indexSaison: s, rang };
  }
  return null;
}

/** Ce que dit l'objectif, en clair. */
export const OBJECTIF_LABEL: Readonly<Record<ObjectifRendezVous, string>> = {
  finir: 'Finir la course',
  bronze: 'Le bronze au moins',
  argent: 'L’argent au moins',
  or: 'L’or',
  devant: 'Finir devant',
  podium: 'Finir sur le podium',
  premier: 'Finir premier',
};

/** Ce qu'on y court, en clair : un tour contre un adversaire est un duel ; à plusieurs, le nombre au départ compte. */
export function epreuveDe(rdv: Pick<RendezVous, 'format' | 'objectif' | 'partants'>): string {
  if (rdv.partants) return `Course à ${rdv.partants}${rdv.format === 'tours3' ? ', 3 tours' : ''}`;
  return rdv.format === 'tour1' && rdv.objectif === 'devant' ? 'Duel' : formatSpec(rdv.format).label;
}

/** Contraintes, en clair : le libellé court (fiche, étiquette en course) et ce qui la fait manquer (écran de fin). */
export const CONTRAINTE_LABEL: Readonly<Record<ContrainteRendezVous, { court: string; manque: string }>> = {
  'sans-nos': { court: 'Sans NOS', manque: 'tu as poussé le NOS' },
  'sans-choc': { court: 'Sans toucher le bord', manque: 'tu as touché le bord' },
  moto: { court: 'À moto', manque: 'il fallait une moto' },
  voiture: { court: 'En voiture', manque: 'il fallait une voiture' },
};

export const METEO_LABEL: Readonly<Record<MeteoCourse, string>> = { sec: 'Au sec', pluie: 'Sous la pluie', neige: 'Sous la neige' };
export const MOMENT_LABEL: Readonly<Record<MomentCourse, string>> = { jour: 'De jour', nuit: 'De nuit' };

/**
 * Conseils de préparation, une ligne, tirés de la météo, du moment et du format. Sans promesse chiffrée :
 * l'effet réel des pneus, de la suspension et de la puissance selon la météo est l'affaire du lot
 * « preparation » (src/data/adherence.ts), dont le conseil chiffré viendra remplacer celui-ci.
 */
export const CONSEILS = {
  meteo: {
    sec: 'Route sèche : la puissance passe au sol, c’est le moment de la sortir.',
    pluie: 'Pluie : pense aux pneus et à l’assiette, la route glisse.',
    neige: 'Neige : des pneus qui mordent, une assiette relevée, et doux sur la pédale.',
  },
  nuit: 'De nuit, des phares qui portent loin.',
  tours3: 'Trois tours : garde du NOS pour la fin.',
  drift: 'Au drift, freine avant le virage, puis tiens DRIFT jusqu’à la sortie.',
  rodeo: 'Au rodéo, passe tes rapports dans le vert et le NOS dans le bleu.',
  devant: 'En duel, garde du NOS pour repasser devant.',
  peloton: 'Dans le peloton, double du côté libre et garde du NOS pour la fin.',
} as const satisfies { meteo: Readonly<Record<MeteoCourse, string>> } & Record<'nuit' | 'tours3' | 'drift' | 'rodeo' | 'devant' | 'peloton', string>;

/** Ce qui s'ajoute au conseil de la météo : la nuit, puis l'épreuve. */
export function conseilsEpreuve(rdv: Pick<RendezVous, 'moment' | 'format' | 'objectif' | 'contraintes' | 'partants'>): string[] {
  const parts: string[] = [];
  if (rdv.moment === 'nuit') parts.push(CONSEILS.nuit);
  if (rdv.partants) {
    if (!rdv.contraintes.includes('sans-nos')) parts.push(CONSEILS.peloton);
  } else if (rdv.format !== 'tour1') parts.push(CONSEILS[rdv.format]);
  else if (rdv.objectif === 'devant' && !rdv.contraintes.includes('sans-nos')) parts.push(CONSEILS.devant);
  return parts;
}

/** La ligne de conseil d'un rendez-vous. */
export function conseilDe(rdv: Pick<RendezVous, 'meteo' | 'moment' | 'format' | 'objectif' | 'contraintes' | 'partants'>): string {
  return [CONSEILS.meteo[rdv.meteo], ...conseilsEpreuve(rdv)].join(' ');
}
