// Le fil de l'écran « Jouer » : toutes les étapes, où l'on en est, et un appui pour revenir sur une étape passée.

import { useDock } from '../../../state/dock.ts';
import { niveauLieu, nomMode, pileJusqua, type Etape, type EtapeCourse } from './etapes.ts';
import type { Sortie } from './useSortie.ts';

type Pas = 'mode' | 'zone' | EtapeCourse;

export function Fil({ etape, sortie }: { etape: Etape; sortie: Sortie | null }) {
  const setLevels = useDock((state) => state.setLevels);
  const ici: Pas = etape === 'circuit' || etape === 'carriere' ? 'zone' : etape;
  const pas: Pas[] = ['mode', 'zone', ...(sortie?.etapes ?? (['section', 'meteo'] as const))];
  const noms: Readonly<Record<Pas, string>> = { mode: 'Type', zone: 'Lieu', section: 'Section', regles: sortie?.mode === 'chrono' ? 'Tours' : 'Pilotes', meteo: 'Météo' };
  const aller = (vers: Pas) => {
    if (vers === 'mode') setLevels([]);
    else if (!sortie) return;
    else if (vers === 'zone') setLevels([niveauLieu(nomMode(sortie.mode))]);
    else setLevels(pileJusqua(vers, sortie.map, sortie.mode, sortie.boucle));
  };
  return (
    <ol className="jouer-fil" aria-label="Étapes">
      {pas.map((item, i) => (
        <li key={item}>
          <button type="button" data-pas={item} aria-current={item === ici ? 'step' : undefined} disabled={i >= pas.indexOf(ici)} onClick={() => aller(item)}>
            <i aria-hidden="true">{i < pas.indexOf(ici) ? '✓' : i + 1}</i>
            {noms[item]}
          </button>
        </li>
      ))}
    </ol>
  );
}
