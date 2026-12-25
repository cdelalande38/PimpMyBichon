// Pictogrammes des cartes de l'écran « Jouer » (src/data/modes.ts) : un trait, 24 × 24, à la couleur du texte.
// Un mode de plus, c'est une ligne ici ; sans dessin, la carte garde son nom.

import type { ModeId } from '../../../data/modes.ts';

const TRAITS: Readonly<Record<ModeId | 'continuer', string>> = {
  continuer: 'M8 5.5v13l10.5-6.5z',
  carriere: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4',
  course: 'M5 21V4M5 5h14v8H5M9.7 5v8M14.3 5v8M5 9h14',
  chrono: 'M12 7a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM9.5 3h5M12 3v4M12 14l2.8-3M18 7.5l1.4-1.4',
  duel: 'M4 8h13l-3-3M20 16H7l3 3',
  drift: 'M4 18c7 0 11-3 12-9M16 9l-.5-4M16 9l4-1M4 21h5M13 21h7',
  balade: 'M9 4 5 20M15 4l4 16M12 6v2M12 11v3M12 17v3',
  rodeo: 'M4 12h16M15 7l5 5-5 5',
};

export function PictoMode({ id }: { id: ModeId | 'continuer' }) {
  return (
    <svg className="jouer-picto" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={TRAITS[id]} />
    </svg>
  );
}
