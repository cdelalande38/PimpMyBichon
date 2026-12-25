// Volumes du son (§ 5.5 « Son ») : cinq curseurs de 0 à 100 % et « Valeurs d’origine », effet immédiat.
// Ils vivent dans les réglages du garage (src/ui/SettingsPanel.tsx, onglet « Son ») et dans ceux de la
// sortie (src/ui/drive/Reglages.tsx). « Musique au garage » est le volume de l’autoradio
// (src/state/radio.ts), les quatre autres sont gardés par src/state/mixage.ts.
// Pour les parcours, un témoin caché, toujours monté, porte le mélange appliqué et l’état du moteur :
// data-radio (volume de la musique en course), data-moteur-niveau, data-route, data-animations
// (niveaux), data-bruitage et data-bruitages (dernier bruitage ponctuel parti, et leur nombre),
// data-moteur (sans-son, muet, attente d’un geste, coupe, demarre, tourne), data-regime (tr/min),
// data-rapport, data-niveau.

import { useId, type CSSProperties } from 'react';
import { setVolume } from '../../audio/radio/player.ts';
import { jouerSonInterface } from '../../audio/sfx/interface.ts';
import { useSonSortie } from '../../drive/son.ts';
import { useMixage, VOIES_MIXAGE, type VoieMixage } from '../../state/mixage.ts';
import { DEFAULT_PREFS, useRadio } from '../../state/radio.ts';
import './mixage.css';

const AIDE: Record<VoieMixage | 'garage', string> = {
  radio: 'La musique pendant que tu roules.',
  garage: 'La musique à l’atelier : le volume de l’autoradio.',
  moteur: 'Le moteur, à l’atelier comme sur la route.',
  route: 'Pneus, vent, pluie, freinage, rapports, échappement.',
  animations: 'Gains, annonces, feux de départ.',
};

/** « Animations » lâché : un son de gain à ce niveau (« change » natif : relâchement du doigt ; React n’expose que « input »). */
function auLacher(input: HTMLInputElement) {
  const jouer = () => jouerSonInterface('gain');
  input.addEventListener('change', jouer);
  return () => input.removeEventListener('change', jouer);
}

/** Les cinq curseurs et « Valeurs d’origine ». */
export function MixageCurseurs() {
  const id = useId();
  const reglages = useMixage();
  const garage = Math.round(useRadio((state) => state.volume) * 100);
  // Tant que la radio n’a pas relu sa sauvegarde, ne pas y écrire : on écraserait ce qu’elle porte.
  const enLecture = useRadio((state) => state.status === 'chargement');
  const voies = VOIES_MIXAGE.map((voie) => ({
    id: voie.id as VoieMixage | 'garage',
    label: voie.label,
    valeur: reglages[voie.id],
    pas: 5,
    regler: (valeur: number) => reglages.regler(voie.id, valeur),
  }));
  // Pas de 1 : l’autoradio règle ce volume au pour cent près.
  voies.splice(1, 0, { id: 'garage', label: 'Musique au garage', valeur: garage, pas: 1, regler: (valeur) => setVolume(valeur / 100) });
  return (
    <div className="mixage" role="group" aria-label="Volumes">
      {voies.map(({ id: voie, label, valeur, pas, regler }) => (
        <label key={voie} className="mixage-voie" data-voie={voie}>
          <span className="mixage-nom">{label}</span>
          <span className="mixage-valeur" aria-hidden="true">
            {valeur} %
          </span>
          <input
            ref={voie === 'animations' ? auLacher : undefined}
            type="range"
            aria-label={label}
            aria-describedby={`${id}-${voie}`}
            min={0}
            max={100}
            step={pas}
            value={valeur}
            disabled={voie === 'garage' && enLecture}
            aria-valuetext={`${valeur} %`}
            style={{ '--part': `${valeur}%` } as CSSProperties}
            onChange={(event) => regler(Number(event.currentTarget.value))}
          />
          <span className="mixage-aide" id={`${id}-${voie}`}>
            {AIDE[voie]}
          </span>
        </label>
      ))}
      <button
        type="button"
        className="btn mixage-origine"
        disabled={enLecture}
        onClick={() => {
          reglages.origine();
          setVolume(DEFAULT_PREFS.volume);
        }}
      >
        Valeurs d’origine
      </button>
    </div>
  );
}

/** Témoin caché du son de la sortie, pour les parcours (voir l'en-tête). */
export function SonEtat() {
  const { etat, regime, rapport, niveau, radio, route, animations, bruitage, bruitages } = useSonSortie();
  return (
    <span
      className="drive-son-etat"
      hidden
      data-moteur={etat}
      data-regime={regime}
      data-rapport={rapport}
      data-niveau={niveau.toFixed(2)}
      data-radio={radio.toFixed(2)}
      data-moteur-niveau={niveau.toFixed(2)}
      data-route={route.toFixed(2)}
      data-animations={animations.toFixed(2)}
      data-bruitage={bruitage}
      data-bruitages={bruitages}
    />
  );
}
