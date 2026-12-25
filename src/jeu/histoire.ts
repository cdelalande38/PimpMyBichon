// L'histoire de la carrière, les règles : quelle scène jouer en arrivant sur le panneau, ce que dit l'écran de fin.
// Cœur pur (tests/unit/histoire.test.ts) ; les textes sont dans src/data/histoire.ts, ce qui a été vu voyage avec
// la sauvegarde du jeu (src/state/jeu.ts, `histoire`).

import type { Saison } from '../data/carriere.ts';
import { HISTOIRE, LETTRES_ENSEIGNE, type Histoire, type Replique } from '../data/histoire.ts';
import { indexSaisonCourante, saisonBouclee, type ProgressionCarriere } from './carriere.ts';
import type { VerdictRendezVous } from './carriereCloture.ts';

/** Une scène de l'histoire ; l'ouverture et la fin sont celles d'une saison. */
export type Scene = { type: 'intro' } | { type: 'ouverture' | 'fin'; saison: string };

/** Les scènes déjà vues, par clé (`cleScene`). */
export type ScenesVues = Readonly<Record<string, true>>;

export function cleScene(scene: Scene): string {
  return scene.type === 'intro' ? 'intro' : `${scene.type}:${scene.saison}`;
}

const CLE = /^(intro|(ouverture|fin):[a-z0-9][a-z0-9-]{0,47})$/;

/** Lecture tolérante : une sauvegarde d'avant l'histoire, ou abîmée, n'a rien vu. */
export function nettoyerScenesVues(brut: unknown): ScenesVues {
  if (typeof brut !== 'object' || brut === null || Array.isArray(brut)) return {};
  return Object.fromEntries(Object.entries(brut).filter(([cle, vu]) => vu === true && CLE.test(cle))) as ScenesVues;
}

/**
 * La scène à jouer quand le joueur arrive sur la carrière ; `null` : aucune. L'intro d'abord ; puis la fin de la
 * saison qu'il vient de boucler, seulement s'il en a vu l'ouverture (un joueur déjà avancé ne subit pas le passé) ;
 * puis l'ouverture de sa saison en cours. Une scène sans tableau ne se joue pas.
 */
export function sceneAJouer(vues: ScenesVues, progression: ProgressionCarriere, saisons: readonly Saison[], histoire: Histoire = HISTOIRE): Scene | null {
  const aVoir = (scene: Scene) => !vues[cleScene(scene)] && (scene.type === 'intro' ? histoire.intro : (histoire.saisons[scene.saison]?.[scene.type] ?? [])).length > 0;
  if (aVoir({ type: 'intro' })) return { type: 'intro' };
  const index = indexSaisonCourante(progression, saisons);
  const courante = saisons[index];
  if (!courante) return null;
  const bouclee = saisonBouclee(progression, courante);
  const finie = bouclee ? courante : saisons[index - 1];
  if (finie && vues[cleScene({ type: 'ouverture', saison: finie.id })]) {
    const fin: Scene = { type: 'fin', saison: finie.id };
    if (aVoir(fin)) return fin;
  }
  const ouverture: Scene = { type: 'ouverture', saison: courante.id };
  return !bouclee && aVoir(ouverture) ? ouverture : null;
}

/** La lettre de l'enseigne d'un rendez-vous (numéro à partir de 1) ; `null` : la saison n'a pas une lettre par rendez-vous. */
export function lettreDe(numero: number, total: number): string | null {
  return total === LETTRES_ENSEIGNE.length ? (LETTRES_ENSEIGNE[numero - 1] ?? null) : null;
}

/**
 * Ce que l'écran de fin d'un rendez-vous ajoute : au premier passage réussi, le mot de la bande et la lettre gagnée ;
 * manqué, une phrase tirée du temps de la course, donc la même tant que l'écran reste ouvert. Rejoué, ou couru
 * hors de ses conditions : `null`.
 */
export function motDeFin(v: VerdictRendezVous | null, temps: number, histoire: Histoire = HISTOIRE): { replique: Replique | undefined; lettre: string | null } | null {
  if (!v || v.dejaReussi || v.raison === 'non-conforme' || v.raison === 'pas-encore') return null;
  if (v.reussi) {
    const mot = { replique: histoire.rendezVous[v.rendezVous.id]?.apres, lettre: lettreDe(v.numero, v.total) };
    return mot.replique || mot.lettre ? mot : null;
  }
  const replique = histoire.rates[Math.floor(Math.abs(temps) * 1000) % histoire.rates.length];
  return replique ? { replique, lettre: null } : null;
}
