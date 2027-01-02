// L'écran « Jouer », plein écran (demande du 2 janvier 2027 : « que ça prenne tout l'écran et on choisit en plusieurs
// step »), ouvert par le bouton « Jouer » du garage (src/ui/Dock.tsx), toujours visible. Il vit dans le dock, en entrée de
// la section cachée « Jouer » (src/data/dockMenu.ts), une question à la fois, chacune remplace la précédente :
// 1. le type de course, en grandes cartes (src/ui/drive/entree/Modes.tsx) ; la carrière a son panneau (src/ui/carriere/) ;
// 2. le lieu (lu dans les manifestes des cartes, champ `zone`), puis son circuit s'il en a plusieurs ;
// 3. la section de route, puis, selon le mode, les pilotes ou le nombre de tours ;
// 4. la météo et le moment, et « Jouer » (src/ui/drive/entree/EtapesCourse.tsx).
// Le fil en tête (src/ui/drive/entree/Fil.tsx) dit où l'on en est et ramène à une étape passée. Les étapes sont des niveaux
// du dock (src/state/dock.ts) : « Retour » et Échap remontent d'une étape. Aucun lieu ni aucune carte n'est écrit ici.

import { useEffect } from 'react';
import { MAPS } from '../../data/maps.ts';
import { modeDe } from '../../data/modes.ts';
import { useDock } from '../../state/dock.ts';
import { useDrive } from '../../state/drive.ts';
import { CarrierePanneau } from '../carriere/CarrierePanneau.tsx';
import { useDuelChoisi } from './Duel.tsx';
import { etapeDe } from './entree/etapes.ts';
import { EtapeCircuit, EtapeLieu } from './entree/Etapes.tsx';
import { EtapeMeteo, EtapeRegles, EtapeSection } from './entree/EtapesCourse.tsx';
import { Fil } from './entree/Fil.tsx';
import { EtapeMode } from './entree/Modes.tsx';
import { useSortie } from './entree/useSortie.ts';
import { usePelotonChoisi } from './Peloton.tsx';
import './drive.css';

/**
 * « Entrée » lance (vague X) : « Continuer » aux modes, « Suivant », « Jouer » à la météo et sur la fiche de la carrière.
 * Seulement quand Entrée n'a rien d'autre à faire : sur un bouton, il l'active (un choix déjà allumé met à
 * part : Entrée y lance, il n'y aurait rien à changer).
 */
function useEntreeLance(): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return;
      const cible = event.target instanceof HTMLElement ? event.target : null;
      const actif = cible?.closest('button, a, summary, input, select, textarea');
      if (actif && actif.getAttribute('aria-pressed') !== 'true') return;
      const modele = document.querySelector<HTMLButtonElement>('footer.dock .carriere-choix button');
      if (modele) {
        event.preventDefault();
        modele.focus();
        return;
      }
      const lancer = document.querySelector<HTMLButtonElement>('footer.dock .drive-entry .drive-go, footer.dock .drive-entry .carriere-sortir, footer.dock .drive-entry .jouer-continuer');
      if (!lancer || lancer.disabled) return;
      event.preventDefault();
      lancer.click();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function SortieEntree() {
  const levels = useDock((state) => state.levels);
  const etape = etapeDe(levels);
  const top = levels.at(-1);
  const sortie = useSortie(etape === 'section' || etape === 'regles' || etape === 'meteo');
  const mode = modeDe(useDrive((state) => state.format), useDuelChoisi(), usePelotonChoisi());
  useEntreeLance();

  if (MAPS.length === 0) {
    return <p className="drive-empty">Aucune carte de sortie dans cette version. Elles arrivent avec la prochaine.</p>;
  }

  return (
    <div className="drive-entry" data-etape={etape}>
      {etape !== 'carriere' && <Fil etape={etape} sortie={sortie} />}
      {etape === 'mode' && <EtapeMode />}
      {/* La carrière : la fiche défile dans le panneau, « Jouer » reste dessous, hors de ce qui défile
          (retour du 18 novembre 2026 : la fiche passait derrière le bouton, et le menu était trop bas). */}
      {etape === 'carriere' && (
        <div className="entree-carriere">
          <CarrierePanneau />
        </div>
      )}
      {etape === 'zone' && <EtapeLieu mode={mode} />}
      {etape === 'circuit' && top?.kind === 'sortie' && <EtapeCircuit lieu={top.lieu ?? ''} mode={mode} />}
      {sortie && etape === 'section' && <EtapeSection sortie={sortie} />}
      {sortie && etape === 'regles' && <EtapeRegles sortie={sortie} />}
      {sortie && etape === 'meteo' && <EtapeMeteo sortie={sortie} />}
    </div>
  );
}
