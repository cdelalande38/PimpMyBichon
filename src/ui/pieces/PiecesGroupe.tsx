// Entrée « Carrosserie » du menu : les postes de pièces montées (aileron, capot, lame avant, jupes, diffuseur…), tirés
// des données : le groupe du catalogue des pièces (src/data/pieces.ts), les postes que le manifeste du véhicule déclare.
// Sur un seul écran : les postes en haut, chacun avec ce qui y est posé ; dessous, le panneau du poste choisi
// (PiecesPanel), et la caméra du garage le cadre au-dessus du menu (src/scene/cadrageZone.ts). Le poste choisi est un
// niveau du dock (src/state/dock.ts, `element`), le premier par défaut. Un véhicule sans aucun poste (une moto) le dit.

import { useEffect, useLayoutEffect, useRef } from 'react';
import { groupeById, mountOf, postesDuGroupe, resolvePiece, zoneDuPoste } from '../../data/pieces.ts';
import { resolveVehicle } from '../../data/vehicles.ts';
import { useZoneFocus } from '../../scene/cadrageZone.ts';
import { useBuilds } from '../../state/builds.ts';
import { useDock } from '../../state/dock.ts';
import { useView } from '../../state/view.ts';
import { useRevealPressed } from '../scroll.ts';
import { PiecesPanel } from './PiecesPanel.tsx';
import './pieces.css';

export function PiecesGroupe({ groupe: groupeId }: { groupe: string }) {
  const vehicle = resolveVehicle(useBuilds((state) => state.current));
  const build = useBuilds((state) => state.builds[vehicle.id]);
  const top = useDock((state) => state.levels.at(-1));
  const groupe = groupeById(groupeId);
  const postes = postesDuGroupe(groupeId).filter((poste) => mountOf(vehicle, poste.id) !== undefined);
  const poste = (top?.kind === 'element' && postes.find((item) => item.id === top.element)) || postes[0];
  const row = useRevealPressed<HTMLDivElement>(poste?.id);
  const mount = poste ? mountOf(vehicle, poste.id) : undefined;

  // Cadrage du poste ouvert. On regarde la caisse de dehors.
  const root = useRef<HTMLDivElement>(null);
  const cadre = poste && mount ? zoneDuPoste(mount, poste) : null;
  const cadreCle = cadre ? JSON.stringify(cadre) : '';
  useEffect(() => {
    const box = cadreCle ? (JSON.parse(cadreCle) as NonNullable<typeof cadre>) : null;
    useZoneFocus.getState().setFocus(box && poste ? { vehicle: vehicle.id, zone: `piece-${poste.id}`, box } : null);
  }, [vehicle.id, poste, cadreCle]);
  useEffect(() => {
    useView.getState().setMode('atelier');
    return () => {
      useZoneFocus.getState().setFocus(null);
      useZoneFocus.getState().setCoverTop(null);
    };
  }, []);
  // Haut du menu à l'écran : le poste se cadre au-dessus.
  useLayoutEffect(() => {
    const dock = root.current?.closest<HTMLElement>('footer.dock') ?? root.current;
    if (!dock) return undefined;
    const measure = () => useZoneFocus.getState().setCoverTop(Math.round(dock.getBoundingClientRect().top));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(dock);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  if (!groupe) return null;
  if (!poste) {
    return (
      <div ref={root} className="pieces" data-testid="pieces" data-groupe={groupeId}>
        <p className="pieces-empty">{`${vehicle.name} ${groupe.absent}`}</p>
      </div>
    );
  }
  return (
    <div ref={root} className="pieces-groupe" data-testid="pieces-groupe" data-groupe={groupeId} data-poste={poste.id}>
      <div ref={row} className="pieces-postes" role="group" aria-label={groupe.label}>
        {postes.map((item) => {
          const pose = resolvePiece(vehicle, build, item.id);
          return (
            <button
              key={item.id}
              type="button"
              className="pieces-poste"
              data-poste={item.id}
              aria-pressed={item.id === poste.id}
              onClick={() => useDock.getState().setLevels([{ kind: 'element', element: item.id, libelle: item.label }])}
            >
              <b>{item.label}</b>
              <small>{pose?.option?.label ?? item.none.label}</small>
            </button>
          );
        })}
      </div>
      <PiecesPanel key={`${vehicle.id}/${poste.id}`} poste={poste.id} />
    </div>
  );
}
