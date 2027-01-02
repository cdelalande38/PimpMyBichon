// Étapes de choix de l'écran « Jouer » après le mode : le lieu et le circuit du lieu, en affiches qui se partagent tout
// l'écran (la suite : src/ui/drive/entree/EtapesCourse.tsx). Une seule à l'écran ; chacune remplace la précédente
// (src/ui/drive/entree/etapes.ts). En tête de chaque étape, une ligne relit ce qui est déjà choisi.

import { cartesDuFormat, circuitLabel, mapById, zoneById, zoneOf, zonesOf } from '../../../data/maps.ts';
import { useDock } from '../../../state/dock.ts';
import { useDrive } from '../../../state/drive.ts';
import { PictoCarte } from '../../pictos/Pictos.tsx';
import { Apercu } from '../../catalogue/Apercu.tsx';
import { apresCircuit, apresLieu, nomMode, type ModeSortie } from './etapes.ts';

/** Ligne de tête d'une étape : ce qui est déjà choisi (en clair), puis ce qu'on attend. */
export function Rappel({ choisi, consigne }: { choisi?: string; consigne: string }) {
  return (
    <p className="entree-rappel">
      {choisi && <b>{choisi}</b>}
      {choisi && ' · '}
      {consigne}
    </p>
  );
}

/** Le lieu (plateau matheysin, Monaco, Miami…) : un lieu à un seul circuit mène droit à la suite. */
export function EtapeLieu({ mode }: { mode: ModeSortie }) {
  const zones = zonesOf(cartesDuFormat(useDrive((state) => state.format)));
  const chosen = useDrive((state) => state.choice.map);
  const chooseMap = useDrive((state) => state.chooseMap);
  const push = useDock((state) => state.push);
  const current = mapById(chosen);
  const pressed = current ? zoneOf(current).id : null;
  return (
    <div className="entree-corps">
      <Rappel choisi={nomMode(mode)} consigne={`${zones.length} lieux`} />
      <div className="parcours-liste" role="group" aria-label="Lieu">
        {zones.map((zone) => {
          const first = zone.maps.find((map) => map.kind === 'circuit') ?? zone.maps[0];
          return (
            <button
              key={zone.id}
              type="button"
              className="parcours-carte"
              data-zone={zone.id}
              aria-pressed={zone.id === pressed}
              onClick={() => {
                const { niveau, carte } = apresLieu(zone, mode);
                if (carte) chooseMap(carte.id);
                push(niveau);
              }}
            >
              <Apercu type="lieu" id={first?.id} />
              {first && <PictoCarte id={first.id} />}
              <span className="parcours-texte">
                <b>{zone.label}</b>
                <small>{zone.maps.length > 1 ? `${zone.maps.length} circuits` : (first && circuitLabel(first))}</small>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Les circuits du lieu choisi, et seulement eux, avec leur miniature. */
export function EtapeCircuit({ lieu, mode }: { lieu: string; mode: ModeSortie }) {
  const zone = zoneById(lieu, cartesDuFormat(useDrive((state) => state.format)));
  const chosen = useDrive((state) => state.choice.map);
  const chooseMap = useDrive((state) => state.chooseMap);
  const push = useDock((state) => state.push);
  if (!zone) return <p className="drive-note">Ce lieu n’est plus au catalogue : reviens d’une étape.</p>;
  return (
    <div className="entree-corps">
      <Rappel choisi={zone.label} consigne={`${zone.maps.length} circuits`} />
      <div className="parcours-liste" role="group" aria-label="Circuit">
        {zone.maps.map((map) => (
          <button
            key={map.id}
            type="button"
            className="parcours-carte"
            data-carte={map.id}
            aria-pressed={map.id === chosen}
            onClick={() => {
              chooseMap(map.id);
              push(apresCircuit(map, mode));
            }}
          >
            <Apercu type="lieu" id={map.id} />
            <PictoCarte id={map.id} />
            <span className="parcours-texte">
              <b>{circuitLabel(map)}</b>
              {map.hint && <small>{map.hint}</small>}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
