/// <reference types="vite/client" />
// L'histoire de la carrière (demande du 25 décembre 2026 : « Il faudrait ajouter du Storyteling au mode carrière ») :
// l'intro, l'ouverture et la fin de chaque saison, ce que la bande dit avant et après chaque rendez-vous. Les textes
// vivent dans public/assets/carriere/histoire.json. La lecture est tolérante : une réplique abîmée s'écarte seule
// (`PROBLEMES_HISTOIRE`), un rendez-vous ou une saison sans texte n'affiche rien, la carrière se joue toujours.

import { ADVERSAIRES } from './adversaires.ts';
import { MAPS } from './maps.ts';

/** Personnage pas encore présenté : silhouette noire, nom « ??? ». */
export const INCONNUE = 'inconnue';
/** Décor « garage » d'un tableau ; tout autre décor est un identifiant de carte. */
export const DECOR_GARAGE = 'garage';
/** Les lettres de l'enseigne, une par rendez-vous d'une saison. */
export const MOTS_ENSEIGNE = ['PIMP', 'MY', 'BICHON'] as const;
export const LETTRES_ENSEIGNE: readonly string[] = MOTS_ENSEIGNE.flatMap((mot) => [...mot]);

export const TEMPS_INTRO = ['noir', 'garage', 'enseigne', 'cartes', 'bande', 'titre'] as const;
export type TempsIntro = (typeof TEMPS_INTRO)[number];

/** Longueur d'un texte, au plus : au-delà il déborderait de sa bulle. */
export const TEXTE_MAX = 120;

export interface Replique {
  /** Identifiant d'un adversaire, `INCONNUE`, ou `null` : le narrateur. */
  qui: string | null;
  texte: string;
}

export interface Tableau extends Replique {
  decor: string;
}

export interface HistoireSaison {
  /** Couleur de l'enseigne pour cette saison, `#rrggbb`. */
  neon: string;
  ouverture: readonly Tableau[];
  fin: readonly Tableau[];
}

export interface Histoire {
  intro: readonly (Replique & { decor: TempsIntro; cartes: readonly string[] })[];
  saisons: Readonly<Record<string, HistoireSaison>>;
  rendezVous: Readonly<Record<string, { avant?: Replique; apres?: Replique }>>;
  /** Phrases après un rendez-vous manqué. */
  rates: readonly Replique[];
  problemes: readonly string[];
}

const NEON_DEFAUT = '#ff3d9a';
const objet = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const liste = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function lireHistoire(brut: unknown, { cartes, personnages }: { cartes: readonly string[]; personnages: readonly string[] }): Histoire {
  const problemes: string[] = [];
  const source = objet(brut);
  if (source.format !== 'pmb-histoire' || source.version !== 1) {
    return { intro: [], saisons: {}, rendezVous: {}, rates: [], problemes: ['format ou version inconnus (attendu : pmb-histoire, 1)'] };
  }
  const replique = (v: unknown, ici: string): Replique | undefined => {
    const { qui, texte } = objet(v);
    if (typeof texte !== 'string' || texte.trim() === '' || texte.length > TEXTE_MAX) problemes.push(`${ici} : texte manquant ou trop long (${TEXTE_MAX} signes au plus)`);
    else if (qui !== null && qui !== INCONNUE && !personnages.includes(qui as string)) problemes.push(`${ici} : personnage « ${String(qui)} » inconnu`);
    else return { qui: qui as string | null, texte };
    return undefined;
  };
  const tableaux = (v: unknown, ici: string): Tableau[] =>
    liste(v).flatMap((t, i) => {
      const lue = replique(t, `${ici}, tableau ${i + 1}`);
      const { decor } = objet(t);
      if (typeof decor === 'string' && (decor === DECOR_GARAGE || cartes.includes(decor))) return lue ? [{ ...lue, decor }] : [];
      problemes.push(`${ici}, tableau ${i + 1} : décor « ${String(decor)} » inconnu`);
      return [];
    });
  const intro = liste(source.intro).flatMap((t, i) => {
    const lue = replique(t, `intro, temps ${i + 1}`);
    const { decor, cartes: vues } = objet(t);
    if (!TEMPS_INTRO.includes(decor as TempsIntro)) {
      problemes.push(`intro, temps ${i + 1} : décor « ${String(decor)} » inconnu`);
      return [];
    }
    return lue ? [{ ...lue, decor: decor as TempsIntro, cartes: liste(vues).filter((id): id is string => cartes.includes(id as string)) }] : [];
  });
  const saisons = Object.fromEntries(
    Object.entries(objet(source.saisons)).map(([id, v]): [string, HistoireSaison] => {
      const { neon, ouverture, fin } = objet(v);
      const couleur = typeof neon === 'string' && /^#[0-9a-f]{6}$/i.test(neon) ? neon : undefined;
      if (!couleur) problemes.push(`saison « ${id} » : couleur de l’enseigne invalide`);
      return [id, { neon: couleur ?? NEON_DEFAUT, ouverture: tableaux(ouverture, `saison « ${id} », ouverture`), fin: tableaux(fin, `saison « ${id} », fin`) }];
    }),
  );
  const rendezVous = Object.fromEntries(
    Object.entries(objet(source.rendezVous)).map(([id, v]) => [id, { avant: replique(objet(v).avant, `« ${id} », avant`), apres: replique(objet(v).apres, `« ${id} », après`) }]),
  );
  const rates = liste(source.rates).flatMap((r, i) => replique(r, `phrase d’échec ${i + 1}`) ?? []);
  return { intro, saisons, rendezVous, rates, problemes };
}

const FICHIERS = import.meta.glob<unknown>('../../public/assets/carriere/histoire.json', { eager: true, import: 'default' });

export const HISTOIRE: Histoire = lireHistoire(Object.values(FICHIERS)[0], { cartes: MAPS.map((m) => m.id), personnages: ADVERSAIRES.map((a) => a.id) });

/** Couleur de l'enseigne d'une saison ; celle de la première saison écrite sans identifiant. */
export function neonDe(saison?: string): string {
  return (saison !== undefined ? HISTOIRE.saisons[saison] : Object.values(HISTOIRE.saisons)[0])?.neon ?? NEON_DEFAUT;
}
