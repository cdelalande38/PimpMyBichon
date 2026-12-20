import { useMemo } from 'react';
import { computePrep } from '../../data/enginePrep.ts';
import type { Build, VehicleManifest } from '../../data/vehicleTypes.ts';
import { essaiDepart, seuilNos } from '../../drive/banc.ts';

function temps(secondes: number | null) {
  return secondes === null ? '—' : secondes.toFixed(2).replace('.', ',') + ' s';
}

interface Comparaison {
  vehicle: VehicleManifest;
  build?: Build;
  option?: { slot: string; id: string; label: string };
}

/** En haut de la fiche, série / montage. Avant l'achat, montage / pièce essayée. */
export function Banc({ vehicle, build, option }: Comparaison) {
  const { slot, id } = option ?? {};
  const essai = useMemo(() => slot && id ? { ...build, parts: { ...build?.parts, [slot]: id } } : build, [build, slot, id]);
  const actuel = option ? build : undefined;
  const nitro = !!computePrep(vehicle, essai)?.nitro;
  const avant = useMemo(() => essaiDepart(vehicle, actuel, nitro), [vehicle, actuel, nitro]);
  const apres = useMemo(() => essai === actuel ? avant : essaiDepart(vehicle, essai, nitro), [vehicle, essai, actuel, avant, nitro]);
  if (!avant || !apres) return null;
  const gain = avant.kilometre - apres.kilometre;

  return (
    <section className="engine-banc" aria-label="Essai sur piste sèche" data-essai={option ? 'apercu' : 'montage'}>
      <div className="banc-titre">
        <strong>{option ? 'Essai avant achat' : 'Départ arrêté'}</strong>
        <span>{nitro ? `NOS à ${seuilNos(vehicle)} km/h` : 'Sec · sans NOS'}</span>
      </div>
      <table>
        <thead>
          <tr><th scope="col">Sur piste</th><th scope="col">{option ? 'Actuel' : 'Série'}</th><th scope="col">{option?.label ?? 'Ton réglage'}</th></tr>
        </thead>
        <tbody>
          <tr><th scope="row">0–100 km/h</th><td>{temps(avant.cent)}</td><td>{temps(apres.cent)}</td></tr>
          <tr><th scope="row">1 000 m</th><td>{temps(avant.kilometre)}</td><td>{temps(apres.kilometre)}</td></tr>
          <tr><th scope="row">À l’arrivée</th><td>{Math.round(avant.vitesse)} km/h</td><td>{Math.round(apres.vitesse)} km/h</td></tr>
        </tbody>
      </table>
      {Math.abs(gain) >= 0.005 && (
        <p data-gain={gain > 0}>{temps(Math.abs(gain))} {gain > 0 ? 'de moins' : 'de plus'} sur 1 km</p>
      )}
    </section>
  );
}
