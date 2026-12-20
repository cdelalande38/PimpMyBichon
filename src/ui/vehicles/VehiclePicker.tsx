// Onglet « Véhicule » du dock : une carte par véhicule du catalogue (src/data/vehicles.ts), dans
// l'ordre du catalogue. Un substitut est annoncé, un modèle absent du build aussi. Chaque véhicule
// garde son build : en changer ne perd rien.

import { computePrep } from '../../data/enginePrep.ts';
import { performanceDe } from '../../drive/pilote.ts';
import { Apercu } from '../catalogue/Apercu.tsx';
import { modelPresent, VEHICLES, resolveVehicle } from '../../data/vehicles.ts';
import { resolvePaint, masterZone, useBuilds } from '../../state/builds.ts';
import { useBench } from '../../state/bench.ts';
import './vehicles.css';

/** Mentions sous le nom : ligne d'atelier, substitut, modèle absent ou en route. */
function notes(parts: ReadonlyArray<string | false | undefined>): string {
  return parts.filter((part): part is string => typeof part === 'string' && part !== '').join(' · ');
}

export function VehiclePicker() {
  const selection = resolveVehicle(useBuilds((state) => state.current));
  const builds = useBuilds((state) => state.builds);
  const montage = computePrep(selection, builds[selection.id]);
  const select = useBuilds((state) => state.select);
  const status = useBench((state) => state.status);

  return (
    <div data-agrandir="d-office" className="catalogue-vehicules">
      <div className="chips-vehicles" role="group" aria-label="Véhicule">
        {VEHICLES.map((vehicle) => {
          const master = masterZone(vehicle) ?? vehicle.zones[0];
          const swatch = master ? resolvePaint(vehicle, builds[vehicle.id], master.id)?.color : undefined;
          const active = vehicle.id === selection.id;
          const build = builds[vehicle.id];
          const prep = active ? montage : computePrep(vehicle, build);
          const prepare = prep && (prep.gain > 0 || prep.nitro > 0);
          const limite = prepare ? Math.round(performanceDe(vehicle, build).topKmh) : vehicle.performance?.topKmh;
          const note = notes([
            vehicle.placeholder !== undefined && 'maquette',
            modelPresent(vehicle) === false && 'modèle absent',
            active && status === 'chargement' && 'en route…',
          ]);
          return (
            <button
              key={vehicle.id}
              type="button"
              className="vehicule-carte"
              title={vehicle.hint}
              aria-pressed={active}
              data-vehicle={vehicle.id}
              onClick={() => select(vehicle.id)}
            >
              <Apercu type="garage" id={vehicle.id} />
              {swatch && <span className="vehicule-teinte" aria-hidden="true" style={{ background: swatch }} />}
              <b>{vehicle.name}</b>
              {limite && <span className="vehicule-vitesse" title="Limite hors NOS">{limite} km/h</span>}
              {prepare && <span className="vehicule-prepa">{prep.gain ? `+${prep.gain} ch` : 'NOS'}</span>}
              {note && <small>{note}</small>}
            </button>
          );
        })}
      </div>
      <div className="vehicule-fiche" aria-live="polite">
        <b>{selection.name}</b>
        {selection.performance && (
          <span>
            {selection.performance.mass.toLocaleString('fr-FR')} kg
            {selection.performance.transmission &&
              ` · ${selection.performance.transmission === 'integrale' ? 'intégrale' : selection.performance.transmission}`}
          </span>
        )}
        {montage && (montage.gain > 0 || montage.nitro > 0) ? (
          <p className="vehicule-montage">
            {montage.prepared} ch
            {montage.gain > 0 && ` · ${montage.origin} ch de série`}
            {montage.nitro > 0 && ` · NOS +${montage.nitro} ch`}
          </p>
        ) : <p>{selection.hint}</p>}
      </div>
    </div>
  );
}
