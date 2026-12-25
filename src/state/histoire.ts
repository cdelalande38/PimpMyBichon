// La scène de l'histoire à l'écran (séance seulement) : le panneau de la carrière la demande, src/ui/histoire/Scenes.tsx
// la joue par-dessus tout, les tutoriels attendent qu'elle soit finie. Ce qui a été vu est dans src/state/jeu.ts.

import { create } from 'zustand';
import type { Scene } from '../jeu/histoire.ts';

export const useHistoire = create<{ scene: Scene | null }>()(() => ({ scene: null }));

export function jouerScene(scene: Scene | null): void {
  useHistoire.setState({ scene });
}
