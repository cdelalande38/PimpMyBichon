// Les dernières étapes de l'écran « Jouer », une fois la carte choisie, une question par écran (src/ui/drive/entree/etapes.ts) :
// - la section de route, chacune avec son tracé et sa longueur : un appui passe à la suite ;
// - les règles, dans les modes qui en ont : pilotes, difficulté, nombre de tours ;
// - la météo et le moment, avec le résumé de la course, puis « Jouer », toujours entier sous ce qui défile.

import { useMemo } from 'react';
import { openSheet } from '../../../app/useRoute.ts';
import { AIDES_FORMAT, cleRecord, FORMATS, formatSpec } from '../../../data/courses.ts';
import { cleScore } from '../../../data/drift.ts';
import type { MapStart } from '../../../data/mapTypes.ts';
import { creditLine } from '../../../data/maps.ts';
import { MOMENTS } from '../../../data/moments.ts';
import { secondesRodeo } from '../../../data/rodeo.ts';
import { resolveVehicle } from '../../../data/vehicles.ts';
import { useDuel } from '../../../drive/adversaire/choix.ts';
import { distanceArrivee } from '../../../drive/depart.ts';
import { useBuilds } from '../../../state/builds.ts';
import { useDock } from '../../../state/dock.ts';
import { useDrive, WEATHERS } from '../../../state/drive.ts';
import { kilometres } from '../../jeu/libelles.ts';
import { useRevealBelow } from '../../scroll.ts';
import { ChoixAdversaire, reditDuel, reditRodeo } from '../Duel.tsx';
import { DriveIcon } from '../icones.tsx';
import { ChoixPeloton, useReditPeloton } from '../Peloton.tsx';
import { Rappel } from './Etapes.tsx';
import { etapesCourse, LIBELLE_DEBUT, niveauCourse, nomMode, rappel, type EtapeCourse } from './etapes.ts';
import { PlanDepart, Trace } from './PlanDepart.tsx';
import { traceDepart } from './trace.ts';
import type { Sortie } from './useSortie.ts';

/** Ouvre l'étape qui suit `etape` ; `boucle` : la section choisie se court en boucle. */
function suite(etape: EtapeCourse, { map, mode, boucle }: Sortie, enBoucle = boucle): void {
  const etapes = etapesCourse(map, mode, enBoucle);
  useDock.getState().push(niveauCourse(etapes[etapes.indexOf(etape) + 1] ?? 'meteo', mode));
}

function RappelSortie({ sortie: { map, mode }, depart }: { sortie: Sortie; depart: string | null }) {
  return <Rappel choisi={nomMode(mode)} consigne={rappel(map, depart)} />;
}

export function EtapeSection({ sortie }: { sortie: Sortie }) {
  const { map, starts, sections, propose, conseil, start, enBoucle, couru, attente } = sortie;
  const meilleurs = useDrive((state) => state.meilleurs);
  const weather = useDrive((state) => state.weather);
  const chooseStart = useDrive((state) => state.chooseStart);
  const vehicule = useBuilds((state) => resolveVehicle(state.current).id);
  const { route } = starts;
  const liste = useRevealBelow<HTMLDivElement>('.entree-corps', starts.status);
  // Une balade ignore l'arrivée d'une section : elle va au bout de la route, ou tourne sans fin.
  const arrivee = (item: MapStart) => (couru === 'balade' ? undefined : item.arrivee);
  const traces = useMemo(
    () => new Map(route && sections.map((item) => [item.id, traceDepart({ ...route, starts: [] }, item.at, arrivee(item))])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- les sections suivent la route et le format
    [route, couru],
  );
  const longueur = (item: MapStart) => {
    const propre = couru === 'balade' ? 0 : distanceArrivee(starts, item);
    return starts.loop && !propre ? `${kilometres(starts.length)} le tour` : kilometres(propre || starts.length - item.at);
  };
  const note = (item: MapStart): string | null => {
    if (!propose(item)) return 'Pas assez de virages';
    const score = couru === 'drift' && meilleurs[cleScore(map.id, item.id, weather)];
    if (score) return `Record · ${score.toLocaleString('fr-FR')} pts`;
    const temps = couru === 'rodeo' && meilleurs[cleRecord(map.id, item.id, 'rodeo', vehicule)];
    if (temps) return `Record · ${secondesRodeo(temps / 1000)}`;
    return item === conseil ? 'Conseillé en drift' : null;
  };
  const choisir = (item: MapStart | null) => {
    chooseStart(item?.id ?? null);
    suite('section', sortie, item ? enBoucle(item) : false);
  };
  return (
    <div className="entree-corps">
      <RappelSortie sortie={sortie} depart={null} />
      {attente ? (
        <p className="plan-depart plan-attente" role="status">
          Le circuit arrive…
        </p>
      ) : (
        <div ref={liste} className="sections-liste" role="group" aria-label="Section">
          {sections.map((item) => {
            const trace = traces.get(item.id);
            const dit = note(item);
            return (
              <button key={item.id} type="button" className="section-carte" data-depart={item.id} aria-pressed={item.id === start?.id} disabled={!propose(item)} onClick={() => choisir(item)}>
                {trace && <Trace plan={trace} />}
                <b>{item.label}</b>
                {couru !== 'rodeo' && <small>{longueur(item)}</small>}
                {dit && <small className="section-note">{dit}</small>}
              </button>
            );
          })}
          {sections.length === 0 && (
            <button type="button" className="section-carte" data-depart="" onClick={() => choisir(null)}>
              <b>{LIBELLE_DEBUT}</b>
              <small>La route n’a pas pu se lire : pars de son début.</small>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function EtapeRegles({ sortie }: { sortie: Sortie }) {
  const { map, start, starts, libelle, boucle, couru, mode } = sortie;
  const setFormat = useDrive((state) => state.setFormat);
  const seule = mode === 'chrono';
  return (
    <>
      <div className="entree-corps">
        <RappelSortie sortie={sortie} depart={libelle} />
        {mode === 'course' && <ChoixPeloton />}
        <ChoixAdversaire droite={mode === 'rodeo' && start ? { carte: map.id, depart: start } : undefined} />
        {boucle && (seule || mode === 'course') && (
          <div className="chips drive-formats" role="group" aria-label="Nombre de tours">
            {FORMATS.filter((item) => item.id === 'tour1' || item.id === 'tours3').map((item) => (
              <button
                key={item.id}
                type="button"
                className="chip"
                data-format={item.id}
                aria-pressed={item.id === couru}
                onClick={() => {
                  setFormat(item.id);
                  if (seule) suite('regles', sortie);
                }}
              >
                <b>{item.tours === 1 ? '1 tour' : `${item.tours} tours`}</b>
                <small>{kilometres(starts.length * (item.tours ?? 1))}</small>
              </button>
            ))}
          </div>
        )}
      </div>
      {!seule && (
        <button type="button" className="btn cta drive-go" onClick={() => suite('regles', sortie)}>
          Suivant
        </button>
      )}
    </>
  );
}

export function EtapeMeteo({ sortie }: { sortie: Sortie }) {
  const { map, starts, start, libelle, couru, mode, attente } = sortie;
  const chooseMap = useDrive((state) => state.chooseMap);
  const chooseStart = useDrive((state) => state.chooseStart);
  const weather = useDrive((state) => state.weather);
  const setWeather = useDrive((state) => state.setWeather);
  const moment = useDrive((state) => state.moment);
  const setMoment = useDrive((state) => state.setMoment);
  const reditPeloton = useReditPeloton(couru);
  useDuel((state) => state.adversaire);
  useDuel((state) => state.niveau);

  const go = () => {
    chooseMap(map.id);
    chooseStart(start?.id ?? null);
    openSheet({ name: 'sortie' });
  };
  // « Jouer » redit le mode et ce qu'il rapporte : « Contre la montre, 1 tour : chrono, dollars et hauts faits ».
  const aide = AIDES_FORMAT[couru];
  const redit =
    (mode === 'rodeo' && start ? reditRodeo(map.id, start, weather) : mode === 'duel' ? reditDuel() : mode === 'course' ? reditPeloton : null) ??
    `${formatSpec(couru).label} : ${aide.charAt(0).toLowerCase()}${aide.slice(1)}`;
  return (
    <>
      <div className="entree-corps">
        <RappelSortie sortie={sortie} depart={libelle} />
        {attente && (
          <p className="plan-depart plan-attente" role="status">
            Le circuit arrive…
          </p>
        )}
        {starts.route && start && <PlanDepart route={starts.route} start={start} format={couru} meteo={weather} duel={mode === 'duel' || mode === 'course'} />}
        <div className="entree-ciel" role="group" aria-label="Météo">
          {WEATHERS.map((item) => (
            <button key={item.id} type="button" className="ciel-carte" data-ciel={item.id} aria-pressed={weather === item.id} onClick={() => setWeather(item.id)}>
              <DriveIcon name={item.id === 'sec' && moment !== 'nuit' ? 'soleil' : item.id} />
              {item.label}
            </button>
          ))}
        </div>
        {mode === 'rodeo' && weather !== 'sec' && <p className="rodeo-glisse">Route glissante : attends que ça accroche avant de passer et d’envoyer le NOS.</p>}
        <div className="entree-ciel" role="group" aria-label="Moment">
          {MOMENTS.map((item) => (
            <button key={item.id} type="button" className="ciel-carte" data-ciel={item.id} aria-pressed={moment === item.id} onClick={() => setMoment(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <details className="drive-credits" data-credits={map.id}>
          <summary>Données de la carte</summary>
          <p>{map.credits.map(creditLine).join(' ; ')}.</p>
        </details>
      </div>
      <button type="button" className="btn cta drive-go" aria-label="Jouer" aria-describedby="sortie-go-format" data-format={mode === 'duel' ? 'duel' : couru} data-mode={mode} onClick={go}>
        <span>Jouer</span>
        <small id="sortie-go-format" className="drive-go-format">
          {redit}
        </small>
      </button>
    </>
  );
}
