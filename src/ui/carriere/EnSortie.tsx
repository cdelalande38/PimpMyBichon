// La carrière pendant la sortie :
// - `EtiquetteRendezVous`, sous le nom de la carte (une ligne dans src/ui/drive/DriveScreen.tsx) : c'est un
//   rendez-vous, son numéro, son objectif (le temps, les points ou l'adversaire de ce véhicule) ;
// - `RouteImposee`, dans les réglages (src/ui/drive/Reglages.tsx) à la place des choix du moment et de la
//   météo : ils se lisent, grisés, sans se changer ; ça se prépare au garage, avant de partir.

import { CONTRAINTE_LABEL, METEO_LABEL, MOMENT_LABEL, rendezVousParId } from '../../data/carriere.ts';
import { momentCourse, MOMENTS } from '../../data/moments.ts';
import { useDrive, WEATHERS } from '../../state/drive.ts';
import { numeroRendezVous } from './FicheRendezVous.tsx';
import { cibleDe, useRival, useVehiculeCourant } from './useCarriere.ts';
import './carriere.css';

export function EtiquetteRendezVous() {
  const enCours = useDrive((state) => state.rendezVous);
  const vehicule = useVehiculeCourant();
  const echec = useDrive((state) => state.fin ? null : state.objectifRate);
  const rdv = rendezVousParId(enCours?.id);
  const rival = useRival(rdv);
  if (!enCours || !rdv) return null;
  if (echec) {
    const motif = echec === 'bord' ? 'Bord touché' : echec === 'nos' ? 'NOS utilisé' : echec === 'devance' ? rdv.partants ? (rdv.objectif === 'premier' ? 'La victoire est prise' : 'Le podium est complet') : `${rival?.nom ?? 'Ton rival'} a fini devant` : 'Temps dépassé';
    return (
      <div className="drive-echec">
        <span role="alert"><b>Objectif raté</b> {motif}</span>
        <button type="button" onClick={() => useDrive.getState().commencer()}>Retenter</button>
      </div>
    );
  }
  const cible = cibleDe(rdv, vehicule, rival);
  // Les identifiants des objectifs sont des mots : « Objectif : or, sous 1:05.7 », « Objectif : devant Nova, en Normal ».
  const objectif = `Objectif : ${rdv.objectif}${cible ? `${rival ? '' : ','} ${cible}` : ''}`;
  return (
    <span className="drive-rendez-vous" data-objectif={rdv.objectif}>
      <b>{numeroRendezVous(rdv.id, enCours.numero, enCours.total)}</b>
      <small>{[objectif, ...rdv.contraintes.map((c) => CONTRAINTE_LABEL[c].court.charAt(0).toLowerCase() + CONTRAINTE_LABEL[c].court.slice(1))].join(' · ')}</small>
    </span>
  );
}

/** Une rangée de puces grisées, celle imposée allumée. */
function Impose({ nom, options, valeur }: { nom: string; options: readonly { id: string; label: string }[]; valeur: string }) {
  return (
    <div className="drive-choix" role="group" aria-label={nom}>
      <span className="drive-choix-nom" aria-hidden="true">
        {nom}
      </span>
      <div className="drive-choix-puces">
        {options.map((option) => (
          <button key={option.id} type="button" className="drive-puce" aria-pressed={option.id === valeur} disabled>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function RouteImposee() {
  const enCours = useDrive((state) => state.rendezVous);
  const moment = useDrive((state) => state.moment);
  const weather = useDrive((state) => state.weather);
  if (!enCours) return null;
  return (
    <>
      <Impose nom="Moment" options={MOMENTS.filter((item) => item.id !== 'aurore')} valeur={moment} />
      <Impose nom="Météo" options={WEATHERS} valeur={weather} />
      <p className="drive-impose">
        {MOMENT_LABEL[momentCourse(moment)]}, {METEO_LABEL[weather].toLowerCase()} : imposé par le rendez-vous {enCours.numero}. Ça se prépare au garage, avant de partir.
      </p>
    </>
  );
}
