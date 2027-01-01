import { useMemo } from 'react';
import type { Build, VehicleManifest } from '../../data/vehicleTypes.ts';
import { essaiDepart } from '../../drive/banc.ts';
import { adherenceDe, performanceDe } from '../../drive/pilote.ts';

export function mesures(vehicle: VehicleManifest, build?: Partial<Build>) {
  const perf = performanceDe(vehicle, build);
  return {
    puissance: perf.power,
    masse: perf.mass,
    pointe: perf.topKmh,
    adherence: perf.grip * adherenceDe(perf, 'sec'),
    cent: essaiDepart(vehicle, build)?.cent,
  };
}

function chiffre(valeur: number, precision: number) {
  return valeur.toFixed(precision).replace('.', ',');
}

export function Jauge({ nom, valeur, avant, unite, plafond, precision = 0, inverse = false }: {
  nom: string;
  valeur: number;
  avant: number;
  unite: string;
  plafond: number;
  precision?: number;
  inverse?: boolean;
}) {
  // Pour le 0–100, la barre représente l'accélération moyenne en m/s². Un temps plus court la remplit.
  const largeur = (n: number) => 100 * Math.min(1, (inverse ? 100 / 3.6 / n : n) / plafond);
  const actuel = largeur(valeur);
  const repere = largeur(avant);
  const ecart = Number(valeur.toFixed(precision)) - Number(avant.toFixed(precision));
  const mieux = inverse ? ecart < 0 : ecart > 0;
  return (
    <div className="perf-ligne" data-mieux={ecart ? mieux : undefined}>
      <dt>{nom}</dt>
      <dd>
        <span className="perf-piste" aria-hidden="true">
          <span style={{ width: actuel + '%' }} />
          {ecart !== 0 && <i style={{ left: Math.min(actuel, repere) + '%', width: Math.abs(actuel - repere) + '%' }} />}
        </span>
        <b>{chiffre(valeur, precision)}&nbsp;{unite}</b>
        <strong>{ecart ? (ecart > 0 ? '+' : '−') + chiffre(Math.abs(ecart), precision) : '—'}</strong>
      </dd>
    </div>
  );
}

/** Sans achat, le repère est le véhicule de série. Pendant l'essai, on remplace une seule pièce du montage. */
export function Jauges({ vehicle, build, essai }: {
  vehicle: VehicleManifest;
  build?: Build;
  essai?: { cle: string; niveau: string };
}) {
  const { cle, niveau } = essai ?? {};
  const serie = useMemo(() => mesures(vehicle), [vehicle]);
  const montage = useMemo(() => build ? mesures(vehicle, build) : serie, [vehicle, build, serie]);
  const avant = essai ? montage : serie;
  const apres = useMemo(() => cle && niveau
    ? mesures(vehicle, { ...build, parts: { ...build?.parts, [cle]: niveau } })
    : montage, [vehicle, build, cle, niveau, montage]);
  const allege = avant.masse - apres.masse;
  return (
    <section className="perf-moteur" aria-label="Performances sur piste sèche" aria-live="polite" data-essai={essai ? 'apercu' : 'montage'}>
      <div className="perf-entete">
        <b>{essai ? 'Essai avant achat' : 'Montage'} · sec</b>
        <span>{apres.masse} kg {allege !== 0 && <strong data-surpoids={allege < 0}>{allege > 0 ? '−' : '+'}{Math.abs(allege)} kg</strong>}</span>
        <span>{essai ? 'vs actuel' : 'vs série'}</span>
      </div>
      <dl>
        <Jauge nom="Puissance" valeur={apres.puissance} avant={avant.puissance} unite="ch" plafond={serie.puissance * 1.6} />
        {apres.cent && avant.cent && <Jauge nom="0–100 km/h" valeur={apres.cent} avant={avant.cent} unite="s" precision={2} plafond={10} inverse />}
        <Jauge nom="Pointe" valeur={apres.pointe} avant={avant.pointe} unite="km/h" precision={1} plafond={serie.pointe * 1.25} />
        <Jauge nom="Adhérence" valeur={apres.adherence} avant={avant.adherence} unite="m/s²" precision={2} plafond={serie.adherence * 1.25} />
      </dl>
    </section>
  );
}
