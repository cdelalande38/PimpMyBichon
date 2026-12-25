// Dernière étape de l'écran « Jouer » : le rappel des choix (mode, lieu › circuit › départ) et « Changer »,
// puis, selon le mode, ce qui sert à ce mode et rien de plus : 1 ou 3 tours (la course et le contre la montre ; 3 tours
// dit sur la case pourquoi il est grisé sur une route ouverte ou un départ qui a sa propre arrivée), l'adversaire et la difficulté (le duel), le nombre
// au départ et la difficulté (la course), le
// départ (quand la route en a plusieurs), « Nuit · Pluie » (le moment et la météo, repliés, un appui les
// ouvre) et les crédits des données de la carte (obligation de licence, repliés). « Jouer » n'est jamais dans
// ce qui défile : il est sous le corps de l'étape, entier, sur toute la largeur du menu, sous le pouce, et
// redit le mode.

import { cleScore, driftPropose } from '../../../data/drift.ts';
import { useState } from 'react';
import { openSheet } from '../../../app/useRoute.ts';
import { AIDES_FORMAT, cleRecord, FORMATS, formatCouru, formatPossible, formatSpec } from '../../../data/courses.ts';
import type { MapStart } from '../../../data/mapTypes.ts';
import { creditLine, mapById } from '../../../data/maps.ts';
import { departsRodeo, secondesRodeo } from '../../../data/rodeo.ts';
import { MODES_JEU, modeDe } from '../../../data/modes.ts';
import { MOMENTS } from '../../../data/moments.ts';
import { resolveVehicle } from '../../../data/vehicles.ts';
import { useBuilds } from '../../../state/builds.ts';
import { useDock } from '../../../state/dock.ts';
import { useDrive, WEATHERS } from '../../../state/drive.ts';
import { distanceArrivee } from '../../../drive/depart.ts';
import { kilometres } from '../../jeu/libelles.ts';
import { useRevealBelow, useRevealPressed } from '../../scroll.ts';
import { DriveIcon } from '../icones.tsx';
import { LIBELLE_DEBUT, niveauLieu, rappel } from './etapes.ts';
import { PlanDepart } from './PlanDepart.tsx';
import { useDeparts } from './useDeparts.ts';
import { useDuel } from '../../../drive/adversaire/choix.ts';
import { ChoixAdversaire, reditDuel, reditRodeo, useDuelChoisi } from '../Duel.tsx';
import { ChoixPeloton, usePelotonChoisi, useReditPeloton } from '../Peloton.tsx';

/** Phrase de la case « 3 tours » grisée : la raison est sur la case, pas en petit plus bas. */
const RAISON_SANS_BOUCLE = 'Sur un circuit fermé seulement';
const RAISON_ARRIVEE_PROPRE = 'Ce départ a sa propre arrivée';
const RAISON_SANS_VIRAGE = 'Pas assez de virages';

export function EtapeReglages() {
  const meilleurs = useDrive((state) => state.meilleurs);
  const map = mapById(useDrive((state) => state.choice.map));
  const chosen = useDrive((state) => state.choice.start);
  const chooseMap = useDrive((state) => state.chooseMap);
  const chooseStart = useDrive((state) => state.chooseStart);
  const weather = useDrive((state) => state.weather);
  const setWeather = useDrive((state) => state.setWeather);
  const format = useDrive((state) => state.format);
  const setFormat = useDrive((state) => state.setFormat);
  const moment = useDrive((state) => state.moment);
  const setMoment = useDrive((state) => state.setMoment);
  const vehicule = useBuilds((state) => resolveVehicle(state.current).id);
  const setLevels = useDock((state) => state.setLevels);
  // En rodéo, les départs sont les lignes droites de la carte (`MapManifest.droites`), pas ceux de la route.
  const lus = useDeparts(map);
  const rodeo = format === 'rodeo';
  const starts = lus && rodeo ? { ...lus, list: departsRodeo(map) } : lus;
  const propose = (item: MapStart) => format !== 'drift' || !map || driftPropose(map.id, item.id);
  // En drift : les départs que la carte réserve à la glisse d'abord (route.json), le premier conseillé.
  const glisse = format === 'drift' ? (starts?.list.filter((item) => (item.drift ?? item.id === 'drift') && propose(item)) ?? []) : [];
  const conseil = glisse[0];
  const start = starts?.list.find((item) => item.id === chosen && propose(item)) ?? conseil ?? starts?.list.find(propose);
  // Un départ qui a sa propre arrivée se court en un passage, même sur un circuit.
  const boucle = starts?.loop === true && start?.arrivee === undefined;
  const couru = formatCouru(format, boucle);
  const formatRow = useRevealPressed<HTMLDivElement>(couru);
  const departRow = useRevealBelow<HTMLDivElement>('.entree-corps', starts?.status);
  const [cielOuvert, setCielOuvert] = useState(false);
  const duel = useDuelChoisi();
  useDuel((state) => state.adversaire);
  useDuel((state) => state.niveau);
  const mode = modeDe(couru, duel, usePelotonChoisi());
  const reditPeloton = useReditPeloton(couru);
  const nomMode = MODES_JEU.find((item) => item.id === mode)?.label ?? '';
  const libelle = starts?.status === 'erreur' ? LIBELLE_DEBUT : start?.label;

  if (!map) return <p className="drive-note">Choisis d’abord un circuit : reviens d’une étape.</p>;

  const go = () => {
    chooseMap(map.id);
    chooseStart(start?.id ?? null);
    openSheet({ name: 'sortie' });
  };
  // « Jouer » redit le mode et ce qu'il rapporte : « Contre la montre, 1 tour : chrono, dollars et hauts faits ».
  const aide = AIDES_FORMAT[couru];
  const redit = (rodeo && start ? reditRodeo(map.id, start, weather) : duel ? reditDuel() : mode === 'course' ? reditPeloton : null) ?? `${formatSpec(couru).label} : ${aide.charAt(0).toLowerCase()}${aide.slice(1)}`;
  const departs = starts?.status === 'pret' && starts.list.length > 1 ? starts.list : [];
  const choix = [...glisse, ...departs.filter((d) => !glisse.includes(d))];
  // Tant que la route se lit, les choix attendent : ils arrivent ensemble, rien ne bouge sous le doigt.
  const attente = starts?.status === 'chargement';
  const meteo = WEATHERS.find((item) => item.id === weather)?.label ?? '';
  const momentLabel = MOMENTS.find((item) => item.id === moment)?.label ?? '';

  return (
    <>
      <div className="entree-corps" data-attente={attente || undefined}>
        <div className="entree-rappel entree-rappel-reglages">
          <p>
            <b>{nomMode}</b> · {rappel(map, attente ? null : (libelle ?? null))}
          </p>
          <button type="button" className="btn entree-changer" aria-label="Changer de circuit" onClick={() => setLevels([niveauLieu(nomMode)])}>
            Changer
          </button>
        </div>
        {starts?.route && start && <PlanDepart route={starts.route} start={start} format={couru} meteo={weather} duel={duel || mode === 'course'} />}
        {attente && (
          <div className="plan-depart plan-attente" role="status">
            Le circuit arrive…
          </div>
        )}
        {mode === 'course' && <ChoixPeloton />}
        {(mode === 'course' || mode === 'chrono') && (
          <div ref={formatRow} className="chips drive-formats" role="group" aria-label="Format" data-boucle={boucle ? 'oui' : 'non'}>
            {FORMATS.filter((item) => item.tours !== null && item.id !== 'drift' && item.id !== 'rodeo').map((item) => {
              const possible = formatPossible(item.id, boucle);
              return (
                <button key={item.id} type="button" className="chip" data-format={item.id} aria-pressed={item.id === couru} disabled={!possible} onClick={() => setFormat(item.id)}>
                  <b>{item.tours === 1 ? '1 tour' : `${item.tours} tours`}</b>
                  {!possible && <small>{starts?.loop ? RAISON_ARRIVEE_PROPRE : RAISON_SANS_BOUCLE}</small>}
                </button>
              );
            })}
          </div>
        )}
        <ChoixAdversaire droite={rodeo && start ? { carte: map.id, depart: start } : undefined} />
        {departs.length > 0 && (
          <div ref={departRow} className="entree-departs" role="group" aria-label="Départ">
            {choix.map((item) => {
              const record = format === 'drift' && meilleurs[cleScore(map.id, item.id, weather)];
              const possible = propose(item);
              const propre = starts && couru !== 'balade' ? distanceArrivee(starts, item) : 0;
              const longueur = starts?.loop && !propre ? `${kilometres(starts.length)} le tour` : kilometres(propre || (starts?.length ?? 0) - item.at);
              const recordRodeo = rodeo && meilleurs[cleRecord(map.id, item.id, 'rodeo', vehicule)];
              const conseilDrift = recordRodeo ? `Record · ${secondesRodeo(recordRodeo / 1000)}` : rodeo ? 'Départ arrêté' : item === conseil ? 'Conseillé en drift' : longueur;
              return (
                <button key={item.id} type="button" className="chip" data-depart={item.id} aria-pressed={item.id === start?.id} disabled={!possible} onClick={() => chooseStart(item.id)}>
                  <b>{item.label}</b>
                  <small>{!possible ? RAISON_SANS_VIRAGE : record ? `Record · ${record.toLocaleString('fr-FR')} pts` : conseilDrift}</small>
                </button>
              );
            })}
          </div>
        )}
        <div className="entree-options">
          <button type="button" className="chip entree-ciel-resume" aria-expanded={cielOuvert} aria-controls="entree-ciel" onClick={() => setCielOuvert(!cielOuvert)}>
            <DriveIcon name={weather === 'sec' && moment !== 'nuit' ? 'soleil' : weather} />
            <b>
              {momentLabel} · {meteo}
            </b>
            <span aria-hidden="true">{cielOuvert ? '−' : '+'}</span>
          </button>
          {rodeo && weather !== 'sec' && <p className="rodeo-glisse">Route glissante : attends que ça accroche avant de passer et d’envoyer le NOS.</p>}
          <div id="entree-ciel" className="entree-ciel" hidden={!cielOuvert}>
            <div className="drive-weather" role="group" aria-label="Moment">
              {MOMENTS.map((item) => (
                <button key={item.id} type="button" className="btn drive-weather-btn" aria-pressed={moment === item.id} onClick={() => setMoment(item.id)}>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
            <div className="drive-weather" role="group" aria-label="Météo">
              {WEATHERS.map((item) => (
                <button key={item.id} type="button" className="btn drive-weather-btn" aria-pressed={weather === item.id} aria-label={item.label} onClick={() => setWeather(item.id)}>
                  <DriveIcon name={item.id === 'sec' && moment !== 'nuit' ? 'soleil' : item.id} />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
          <details className="drive-credits" data-credits={map.id}>
            <summary>Données de la carte</summary>
            <p>{map.credits.map(creditLine).join(' ; ')}.</p>
          </details>
        </div>
      </div>
      <button type="button" className="btn cta drive-go" aria-label="Jouer" aria-describedby="sortie-go-format" data-format={duel ? 'duel' : couru} data-mode={mode} onClick={go}>
        <span>Jouer</span>
        <small id="sortie-go-format" className="drive-go-format">
          {redit}
        </small>
      </button>
    </>
  );
}
