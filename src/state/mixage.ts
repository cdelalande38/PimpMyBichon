// Volumes du son (panneau « Son », src/ui/drive/Mixage.tsx, au garage et en sortie) : la musique en
// course, le moteur, les bruits de route, les animations. La musique au garage est le volume de
// l'autoradio (src/state/radio.ts). Appliqués par src/drive/son.ts (règles dans src/drive/mixage.ts),
// src/state/engineSound.ts (moteur au garage) et src/audio/sfx/interface.ts (animations).

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { MIXAGE_ORIGINE, type ReglagesMixage } from '../drive/mixage.ts';
import { idbStorage, shareAcrossTabs } from './persistence.ts';

export const MIXAGE_KEY = 'pmb-mixage';

export type VoieMixage = keyof ReglagesMixage;

/** Les curseurs de ce store, dans l'ordre du panneau. */
export const VOIES_MIXAGE: readonly { id: VoieMixage; label: string }[] = [
  { id: 'radio', label: 'Musique en course' },
  { id: 'moteur', label: 'Moteur' },
  { id: 'route', label: 'Route' },
  { id: 'animations', label: 'Animations' },
];

/** Valeurs d'origine de la version 1 de la sauvegarde. */
const ORIGINE_V1: Readonly<Record<string, number>> = { radio: 45, moteur: 100, route: 70 };

function pourCent(value: unknown, origine: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : origine;
}

/** Lecture tolérante : une valeur illisible retombe sur celle d'origine, une valeur hors bornes y est ramenée. */
export function sanitizeMixage(raw: unknown): ReglagesMixage {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    radio: pourCent(source.radio, MIXAGE_ORIGINE.radio),
    moteur: pourCent(source.moteur, MIXAGE_ORIGINE.moteur),
    route: pourCent(source.route, MIXAGE_ORIGINE.route),
    animations: pourCent(source.animations, MIXAGE_ORIGINE.animations),
  };
}

/**
 * Sauvegarde de version 1 : une valeur restée à celle d'origine d'alors prend la nouvelle, une valeur
 * changée par le joueur est gardée. Ne passe qu'une fois : la sauvegarde est réécrite en version 2.
 */
export function migrerMixage(persisted: unknown, version: number): ReglagesMixage {
  const mixage = sanitizeMixage(persisted);
  if (version >= 2) return mixage;
  for (const voie of ['radio', 'moteur', 'route'] as const) {
    if (mixage[voie] === ORIGINE_V1[voie]) mixage[voie] = MIXAGE_ORIGINE[voie];
  }
  return mixage;
}

export interface MixageStore extends ReglagesMixage {
  regler: (voie: VoieMixage, valeur: number) => void;
  /** Retour aux valeurs d'origine. */
  origine: () => void;
}

export const useMixage = create<MixageStore>()(
  persist(
    (set) => ({
      ...MIXAGE_ORIGINE,
      regler: (voie, valeur) =>
        set((state) => {
          const value = pourCent(valeur, state[voie]);
          return value === state[voie] ? state : { [voie]: value };
        }),
      origine: () => set({ ...MIXAGE_ORIGINE }),
    }),
    {
      name: MIXAGE_KEY,
      version: 2,
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ radio, moteur, route, animations }) => ({ radio, moteur, route, animations }),
      migrate: migrerMixage,
      merge: (persisted, current) => ({ ...current, ...sanitizeMixage(persisted) }),
    },
  ),
);

// Une autre page de l'app enregistre aussi : le store relit la sauvegarde (src/state/persistence.ts).
shareAcrossTabs(useMixage);
