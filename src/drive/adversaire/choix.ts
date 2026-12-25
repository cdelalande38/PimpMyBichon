// Le choix du duel au menu de la sortie (§ 5.5, jeu) : le duel est-il choisi, contre quel adversaire, à quel
// niveau. Gardé sur l'appareil (IndexedDB, comme les préférences de la sortie). Le duel se court en un tour ; ce choix
// ne vaut ni en balade, ni en carrière, où le rendez-vous décide (src/jeu/carriere.ts, `duelImpose`).
//
// La course à plusieurs (`peloton`) se range ici aussi : elle partage la difficulté du duel ; l'un ou l'autre, jamais
// les deux. Aucun des deux, dans un format de course : c'est « Contre la montre ».
//
// Sans adversaire choisi (`null`), c'est celui à la mesure du joueur (`adversaireAMesure`). La sauvegarde se
// relit par `relireChoixDuel` (src/data/adversaires.ts), celle d'avant les niveaux comprise.

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ADVERSAIRES, adversaireParId, NIVEAUX_DUEL, relireChoixDuel, relireChoixPeloton, type Partants } from '../../data/adversaires.ts';
import { idbStorage, shareAcrossTabs } from '../../state/persistence.ts';
import { useSettings } from '../../state/store.ts';

export interface ChoixDuel {
  /** Le duel est choisi au menu (format « Duel »). */
  actif: boolean;
  /** Identifiant de l'adversaire choisi (public/assets/adversaires/adversaires.json) ; `null` : à ta mesure. */
  adversaire: string | null;
  /** Identifiant du niveau choisi ; `null` : celui par défaut du fichier. */
  niveau: string | null;
  /** La course à plusieurs est choisie au menu (mode « Course »). */
  peloton: boolean;
  /** Véhicules au départ ; `null` : pas encore choisi (`partantsParDefaut`). */
  partants: Partants | null;
  setPeloton: (peloton: boolean) => void;
  choisirPartants: (partants: Partants) => void;
  setActif: (actif: boolean) => void;
  choisir: (id: string) => void;
  choisirNiveau: (id: string) => void;
}

export const useDuel = create<ChoixDuel>()(
  persist(
    (set) => ({
      actif: false,
      adversaire: null,
      niveau: null,
      peloton: false,
      partants: null,
      setPeloton: (peloton) => set((state) => (state.peloton === peloton || (peloton && ADVERSAIRES.length === 0) ? state : peloton ? { peloton, actif: false } : { peloton })),
      choisirPartants: (partants) => set((state) => (state.partants === partants ? state : { partants })),
      setActif: (actif) => set((state) => (state.actif === actif || (actif && ADVERSAIRES.length === 0) ? state : actif ? { actif, peloton: false } : { actif })),
      choisir: (id) => set((state) => (adversaireParId(id) && state.adversaire !== id ? { adversaire: id } : state)),
      choisirNiveau: (id) => set((state) => (NIVEAUX_DUEL.some((n) => n.id === id) && state.niveau !== id ? { niveau: id } : state)),
    }),
    {
      name: 'pmb-duel',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({ actif: state.actif, adversaire: state.adversaire, niveau: state.niveau, peloton: state.peloton, partants: state.partants }),
      merge: (persisted, current) => ({ ...current, ...relireChoixDuel(persisted), ...relireChoixPeloton(persisted) }),
    },
  ),
);

shareAcrossTabs(useDuel);

/** Six au départ, trois quand la qualité choisie est « Économie ». */
export function partantsParDefaut(quality: string = useSettings.getState().quality): Partants {
  return quality === 'eco' ? 3 : 6;
}
