// Dock de personnalisation : fermé (une pastille « Personnaliser »), à son accueil (la grille de tuiles) ou sur
// une entrée, seule à l'écran ; l'entrée ouverte et ses niveaux. Seul « fermé » est sauvegardé (IndexedDB, sur le modèle
// de src/state/bench.ts, lecture tolérante) ; au lancement, le menu repart de son accueil. Le haut du dock, mesuré à
// l'écran, sert à la scène pour recadrer le véhicule au-dessus.
//
// « Retour » ramène à l'accueil d'un seul appui, d'où que l'on soit (retour du 1er janvier 2027 : plus rien à remonter). Deux
// exceptions, qui se quittent comme elles se sont ouvertes : le nuancier de la peinture, et les étapes de « Jouer ».
// Le choix dans une entrée (la zone qu'on peint, la pièce du moteur, la zone des néons) est un niveau qu'un autre choix
// remplace, jamais un étage de plus.

import { create } from 'zustand';
import type { EntryId } from '../data/dockMenu.ts';
import { createJSONStorage, persist } from 'zustand/middleware';
import { PAYSAGE } from '../app/paysage.ts';
import { idbStorage, shareAcrossTabs } from './persistence.ts';

export const DOCK_KEY = 'pmb-dock';
export const DOCK_VERSION = 2;

export type { EntryId };

export type PaintStep = 'couleur' | 'finition';

/** Ce que le menu montre : sa grille, ou une entrée. */
export type MenuLevel = 'accueil' | 'contenu';

export type PickerTarget = 'color' | 'color2';

/** Étapes de la sortie sous son mode (le mode est l'étape de départ, sans niveau). */
export const ETAPES_SORTIE = ['carriere', 'zone', 'circuit', 'reglages'] as const;
export type EtapeSortie = (typeof ETAPES_SORTIE)[number];

/** Un niveau sous l'onglet. */
export type DockLevel =
  /** Peinture : une zone, sur l'étape couleur ou finition (deux vues du même niveau). */
  | { kind: 'zone'; zone: string; step: PaintStep }
  /** Peinture : le nuancier, pour la couleur ou la seconde teinte de la zone. */
  | { kind: 'nuancier'; target: PickerTarget }
  /**
   * Sortie : une étape, avec le libellé du choix qui y a mené (« Libre », « Monaco », « Le circuit »…),
   * lu par le fil ; `lieu` : le lieu dont l'étape « circuit » montre les cartes.
   */
  | { kind: 'sortie'; etape: EtapeSortie; libelle: string; lieu?: string }
  /** L'élément choisi dans l'entrée (pièce du moteur, poste du kit, zone des néons, saison de la carrière). */
  | { kind: 'element'; element: string; libelle: string };

/** Entrées où l'on choisit un élément, puis ce qu'on en fait, sur le même écran. */
export const ENTREES_A_ELEMENT: readonly EntryId[] = ['moteur', 'carrosserie', 'neons'];

/** Ce qui est sauvegardé. */
export interface DockChoices {
  /** Vrai : dock fermé, réduit à la pastille « Personnaliser ». */
  closed: boolean;
}

export const DEFAULT_DOCK: Readonly<DockChoices> = Object.freeze({ closed: false });

const ZONE_ID = /^[a-z0-9_-]{1,40}$/i;
/** Lieu d'une carte (src/data/maps.ts, zoneOf : identifiant du manifeste, ou « carte-<id> »). */
const LIEU_ID = /^[a-z0-9_-]{1,72}$/;

function sanitizeSortieLevel(level: Record<string, unknown>): DockLevel | null {
  const etape = ETAPES_SORTIE.find((item) => item === level.etape);
  if (!etape || typeof level.libelle !== 'string' || level.libelle.length > 120) return null;
  if (etape === 'circuit') return typeof level.lieu === 'string' && LIEU_ID.test(level.lieu) ? { kind: 'sortie', etape, libelle: level.libelle, lieu: level.lieu } : null;
  return { kind: 'sortie', etape, libelle: level.libelle };
}

/** Une pile de la sortie n'est valable que dans l'ordre des étapes : carrière (puis sa saison et son rendez-vous), ou zone, circuit, réglages (sauts permis). */
function sanitizeSortieLevels(raw: readonly unknown[]): DockLevel[] {
  const levels: DockLevel[] = [];
  let rank = -1;
  for (const item of raw.slice(0, 4)) {
    if (typeof item !== 'object' || item === null || (item as Record<string, unknown>).kind !== 'sortie') break;
    const level = sanitizeSortieLevel(item as Record<string, unknown>);
    if (!level || level.kind !== 'sortie') break;
    const next = ETAPES_SORTIE.indexOf(level.etape);
    if (levels.length === 0 ? level.etape !== 'zone' && level.etape !== 'carriere' : level.etape === 'carriere' || next <= rank) break;
    levels.push(level);
    rank = next;
    if (level.etape === 'carriere') {
      // Carrière (vague V) : la saison choisie, puis le rendez-vous choisi, chacun un niveau `element`.
      for (const sous of raw.slice(1, 3)) {
        const { kind, element, libelle } = (typeof sous === 'object' && sous !== null ? sous : {}) as Record<string, unknown>;
        if (kind !== 'element' || typeof element !== 'string' || !/^[a-z0-9][a-z0-9-]{0,47}$/.test(element) || typeof libelle !== 'string' || libelle.length > 120) break;
        levels.push({ kind, element, libelle });
      }
      break;
    }
  }
  return levels;
}

function sanitizeLevel(raw: unknown): DockLevel | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const level = raw as Record<string, unknown>;
  if (level.kind === 'zone' && typeof level.zone === 'string' && ZONE_ID.test(level.zone)) {
    return { kind: 'zone', zone: level.zone, step: level.step === 'finition' ? 'finition' : 'couleur' };
  }
  if (level.kind === 'nuancier') return { kind: 'nuancier', target: level.target === 'color2' ? 'color2' : 'color' };
  return null;
}

/**
 * Une pile n'est valable que dans l'ordre de l'atelier : zone, puis nuancier (entrée Peinture) ; les
 * étapes de la sortie, dans leur ordre (entrée Sortie).
 */
export function sanitizeLevels(entry: EntryId, raw: unknown): DockLevel[] {
  if (entry === 'sortie' && Array.isArray(raw)) return sanitizeSortieLevels(raw);
  // Moteur, Carrosserie : un seul niveau sous la liste, l'élément choisi.
  if (ENTREES_A_ELEMENT.includes(entry)) {
    const first: unknown = Array.isArray(raw) ? raw[0] : undefined;
    if (typeof first !== 'object' || first === null) return [];
    const { kind, element, libelle } = first as Record<string, unknown>;
    return kind === 'element' && typeof element === 'string' && ZONE_ID.test(element) && typeof libelle === 'string' && libelle.length <= 120 ? [{ kind, element, libelle }] : [];
  }
  if (entry !== 'peinture' || !Array.isArray(raw)) return [];
  const levels: DockLevel[] = [];
  for (const item of raw.slice(0, 2)) {
    const level = sanitizeLevel(item);
    if (!level) break;
    if (levels.length === 0 && level.kind !== 'zone') break;
    if (levels.length === 1 && level.kind !== 'nuancier') break;
    levels.push(level);
  }
  return levels;
}

/** Lecture tolérante : tout ce qui n'est pas un « vrai » explicite retombe sur le dock ouvert. */
export function sanitizeDock(raw: unknown): DockChoices {
  return { closed: typeof raw === 'object' && raw !== null && (raw as Record<string, unknown>).closed === true };
}

export interface DockState extends DockChoices {
  menu: MenuLevel;
  /** L'entrée ouverte ; à l'accueil du menu, la dernière ouverte. */
  entry: EntryId;
  levels: DockLevel[];
  hydrated: boolean;
  /** Haut du dock agrandi, en pixels CSS depuis le haut de l'écran ; `null` : pas encore mesuré. */
  top: number | null;
  /** Dernière zone de peinture choisie (pressée dans la liste des zones) ; `null` : la première. */
  zone: string | null;
  setTop: (top: number | null) => void;
  /** Ferme le dock (pastille « Personnaliser ») ou le rouvre là où on l'avait laissé. */
  setClosed: (closed: boolean) => void;
  /** Descend d'un niveau. */
  push: (level: DockLevel) => void;
  /** Remplace toute la pile sous le contenu (la sortie rouvre sur les réglages de la dernière sortie). */
  setLevels: (levels: readonly DockLevel[]) => void;
  /** Revient à l'accueil du menu (nuancier, « Jouer » : d'un niveau) ; rend faux si l'on y était déjà. */
  back: () => boolean;
  /** Ouvre une entrée (tuile, pastille de la pièce…), sur une zone de peinture si elle est donnée. */
  openEntry: (entry: EntryId, zone?: string) => void;
}

/**
 * Lancé en paysage (audit des menus, A6 ; décision du 22 novembre 2026) : le menu s'ouvre FERMÉ, le garage en
 * plein écran, « Personnaliser » et « Jouer » à portée du pouce. Une seule fois, au premier chargement de la
 * sauvegarde (une relecture venue d'un autre onglet ne referme rien), et sans toucher à la sauvegarde : un
 * lancement suivant en portrait retrouve le menu comme le joueur l'y avait laissé. Tourner le téléphone ensuite
 * ne change rien au menu (niveau et panneau restent).
 */
let fermeAuLancement = false;
let lancementFait = false;

export const useDock = create<DockState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_DOCK,
      menu: 'accueil',
      entry: 'vehicule',
      levels: [],
      hydrated: false,
      top: null,
      zone: null,
      setTop: (top) => set((state) => (state.top === top ? state : { top })),
      // Fermer ramène le menu à son accueil (retour du 16 novembre 2026) : rouvert par « Personnaliser »,
      // il montre sa grille, pas le niveau où on l'avait quitté.
      setClosed: (closed) => set(closed ? { closed: true, menu: 'accueil', levels: [] } : { closed: false }),
      push: (level) =>
        set((state) => {
          const levels = sanitizeLevels(state.entry, [...state.levels, level]);
          return { levels, zone: level.kind === 'zone' ? level.zone : state.zone };
        }),
      setLevels: (levels) =>
        set((state) => ({
          levels: sanitizeLevels(state.entry, [...levels]),
          zone: levels.findLast((level) => level.kind === 'zone')?.zone ?? state.zone,
        })),
      back: () => {
        const { levels, menu, entry } = get();
        if (menu === 'accueil') return false;
        if (levels.length > 0 && (entry === 'sortie' || levels.at(-1)?.kind === 'nuancier')) set({ levels: levels.slice(0, -1) });
        else set({ menu: 'accueil', levels: [] });
        return true;
      },
      openEntry: (entry, zone) =>
        set((state) => ({
          menu: 'contenu',
          entry,
          levels: zone === undefined ? [] : sanitizeLevels(entry, [{ kind: 'zone', zone, step: 'couleur' }]),
          zone: zone ?? state.zone,
          closed: false,
        })),
    }),
    {
      name: DOCK_KEY,
      version: DOCK_VERSION,
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ closed }) => ({ closed: closed && !fermeAuLancement }),
      migrate: (persisted) => sanitizeDock(persisted),
      merge: (persisted, current) => ({ ...current, ...sanitizeDock(persisted) }),
      onRehydrateStorage: () => () => {
        const ferme = !lancementFait && globalThis.matchMedia?.(PAYSAGE).matches === true;
        lancementFait = true;
        if (ferme) fermeAuLancement = true;
        useDock.setState(ferme ? { hydrated: true, closed: true } : { hydrated: true });
      },
    },
  ),
);

// Une autre page de l'app enregistre aussi : le store relit la sauvegarde (src/state/persistence.ts).
shareAcrossTabs(useDock);
