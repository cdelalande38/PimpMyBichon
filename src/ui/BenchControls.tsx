// Corps du menu du garage : la grille de tuiles (src/data/dockMenu.ts), ou le contenu de l'entrée ouverte. Le nom du
// bouton d'une tuile est son mot ; la ligne de repère vit dans src/ui/Dock.tsx.

import { useRef, type ReactNode } from 'react';
import { AMBIANCES } from '../data/ambiances.ts';
import { tuiles, type EntryId } from '../data/dockMenu.ts';
import { resolveVehicle } from '../data/vehicles.ts';
import { useBench } from '../state/bench.ts';
import { useBuilds } from '../state/builds.ts';
import { useDock } from '../state/dock.ts';
import { EchappementPanel } from './echappement/EchappementPanel.tsx';
import { EnginePanel } from './engine/EnginePanel.tsx';
import { HabitaclePanel } from './habitacle/HabitaclePanel.tsx';
import { MoteurPanel } from './moteur/MoteurPanel.tsx';
import { NeonsPanel } from './neons/NeonsPanel.tsx';
import { useEntreeOuverte } from './Dock.tsx';
import { Icon } from './icons.tsx';
import { PaintControls } from './paint/PaintControls.tsx';
import { PharesPanel } from './phares/PharesPanel.tsx';
import { PictoAmbiance } from './pictos/Pictos.tsx';
import { PiecesGroupe } from './pieces/PiecesGroupe.tsx';
import { useLevelScroll, useRevealPressed } from './scroll.ts';
import { SortieEntree } from './drive/SortieEntree.tsx';
import { StickersPanel } from './stickers/StickersPanel.tsx';
import { VehiclePicker } from './vehicles/VehiclePicker.tsx';
import { WheelsPanel } from './wheels/WheelsPanel.tsx';

function AmbianceChoices() {
  const current = useBench((state) => state.ambiance);
  const choose = useBench((state) => state.choose);
  // La rangée défile : le choix en cours est amené dans le champ s'il en est sorti (relecture).
  const row = useRevealPressed<HTMLDivElement>(current);

  return (
    <div ref={row} className="chips" role="group" aria-label="Ambiance">
      {AMBIANCES.map((choice) => (
        <button key={choice.id} type="button" className="chip chip-picto" aria-pressed={current === choice.id} onClick={() => choose('ambiance', choice.id)}>
          <PictoAmbiance ambiance={choice} />
          <span className="chip-text">
            <b>{choice.label}</b>
            {choice.hint && <small>{choice.hint}</small>}
          </span>
        </button>
      ))}
    </div>
  );
}

/** Ce que dessine chaque entrée disponible de src/data/dockMenu.ts. */
export const ENTRY_BODIES: Partial<Record<EntryId, () => ReactNode>> = {
  vehicule: () => <VehiclePicker />,
  peinture: () => <PaintControls />,
  roues: () => <WheelsPanel />,
  interieur: () => <HabitaclePanel />,
  stickers: () => <StickersPanel />,
  phares: () => <PharesPanel />,
  carrosserie: () => <PiecesGroupe groupe="carrosserie" />,
  neons: () => <NeonsPanel />,
  preparation: () => <EnginePanel />,
  moteur: () => <MoteurPanel />,
  echappement: () => <EchappementPanel />,
  ambiance: () => <AmbianceChoices />,
  sortie: () => <SortieEntree />,
};

export function BenchControls() {
  const hasEngine = resolveVehicle(useBuilds((state) => state.current)).engine !== undefined;
  const entry = useEntreeOuverte();
  const derniere = useDock((state) => state.entry);
  // Un choix dans l'entrée (zone, pièce) ne fait pas défiler ; une étape de « Jouer » ou le nuancier, si.
  const etape = useDock((state) => (state.entry === 'sortie' || state.levels.at(-1)?.kind === 'nuancier' ? state.levels.length : 0));
  const openEntry = useDock((state) => state.openEntry);
  const body = useRef<HTMLDivElement>(null);
  useLevelScroll(body, `${entry?.id}/${etape}`);

  if (!entry) {
    return (
      <nav className="dock-tuiles" aria-label="Onglets de l’atelier">
        {tuiles(hasEngine).map((item) => (
          <button key={item.id} type="button" data-vedette={item.vedette} aria-current={item.id === derniere ? 'true' : undefined} onClick={() => openEntry(item.id)}>
            <Icon name={item.icon} />
            <span className="dock-label">{item.label}</span>
          </button>
        ))}
      </nav>
    );
  }
  return (
    <div ref={body} key={entry.id} className="dock-tab" data-onglet={entry.id}>
      {ENTRY_BODIES[entry.id]?.()}
    </div>
  );
}
