import { useMemo } from 'react';
import { cleRecord, seuilsDe, toursDuFormat } from '../../../data/courses.ts';
import { METEO_LABEL } from '../../../data/carriere.ts';
import { partBoost } from '../../../data/boost.ts';
import { ancienRecordDrift, cleScore, paliersDrift, scoreReference } from '../../../data/drift.ts';
import { secondesRodeo } from '../../../data/rodeo.ts';
import type { MapRoute, MapStart } from '../../../data/mapTypes.ts';
import { resolveVehicle } from '../../../data/vehicles.ts';
import { distanceArrivee, formatChrono } from '../../../drive/depart.ts';
import type { FormatCourse, MeteoCourse } from '../../../jeu/contrat.ts';
import { useBuilds } from '../../../state/builds.ts';
import { useDrive } from '../../../state/drive.ts';
import { kilometres } from '../../jeu/libelles.ts';
import { traceDepart } from './trace.ts';

interface Props {
  route: MapRoute;
  start: MapStart;
  format: FormatCourse;
  meteo: MeteoCourse;
  /** Un adversaire ou plusieurs : aucune médaille au temps à viser. */
  duel: boolean;
}

const points = (n: number) => n.toLocaleString('fr-FR');

// Reprendre les seuils du bilan de course, y compris les corrections de météo.
function objectifOr({ route, start, format, meteo, duel }: Props, vehicule: string, boost: number) {
  if (duel) return null;
  if (format === 'drift') {
    const score = scoreReference(route.id, start.id, meteo, vehicule);
    return score === null ? null : points(paliersDrift(score).or);
  }
  const seuils = seuilsDe(route.id, start.id, format, vehicule, meteo, boost);
  return seuils && (format === 'rodeo' ? secondesRodeo(seuils.or) : formatChrono(seuils.or * 1000));
}

/** Le tracé d'une section : toute la route en gris, ce qu'on court en clair, le départ et l'arrivée. */
export function Trace({ plan }: { plan: NonNullable<ReturnType<typeof traceDepart>> }) {
  return (
    <svg viewBox={plan.cadre} aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <polyline points={plan.entier} stroke="#807c94" strokeWidth="2" />
      <polyline className="plan-course" points={plan.course} stroke="var(--ambre)" strokeWidth="2.5" />
      {plan.autres.map((p) => (
        <circle key={p.id} cx={p.x} cy={p.y} r="2" fill="white" />
      ))}
      {plan.arrivee && <rect x={plan.arrivee.x - 3} y={plan.arrivee.y - 3} width="6" height="6" fill="white" />}
      <circle cx={plan.depart.x} cy={plan.depart.y} r="4.25" fill="var(--ok)" stroke="#0a0911" strokeWidth="2" />
      <circle cx={plan.depart.x} cy={plan.depart.y} r="5.25" stroke="white" />
    </svg>
  );
}

export function PlanDepart(props: Props) {
  const { route, start, format, meteo } = props;
  const { id: vehicule, name } = useBuilds((state) => resolveVehicle(state.current));
  const record = useDrive((state) => (format === 'drift' ? state.meilleurs[cleScore(route.id, start.id, meteo)] : undefined));
  const recordVehicule = useDrive((state) => (format === 'drift' ? state.meilleurs[cleScore(route.id, start.id, meteo, vehicule)] : undefined));
  const recordRodeo = useDrive((state) => (format === 'rodeo' ? state.meilleurs[cleRecord(route.id, start.id, format, vehicule)] : undefined));
  const ancien = useDrive((state) => (format === 'drift' && !record ? ancienRecordDrift(state.meilleurs, route.id, start.id, meteo) : undefined));
  // Une balade ignore l'arrivée d'une course : elle va au bout de la route, ou tourne sans fin.
  const arrivee = format === 'balade' ? undefined : start.arrivee;
  const plan = useMemo(() => traceDepart(format === 'rodeo' ? { ...route, starts: [] } : route, start.at, arrivee), [route, start.at, arrivee, format]);
  const tours = toursDuFormat(format);
  const propre = distanceArrivee(route, { at: start.at, arrivee });
  const longueur = propre || (route.loop ? Math.max(1, tours) * route.length : route.length - start.at);
  const boost = useBuilds((state) => partBoost(state.builds[vehicule]));
  const or = objectifOr(props, vehicule, boost);
  if (!plan) return null;
  return (
    <div className="plan-depart" aria-live="polite" aria-atomic="true">
      <Trace plan={plan} />
      <span>
        {route.loop && !propre ? (tours === 0 ? 'Par tour' : 'Distance') : 'Jusqu’à l’arrivée'}
        <b>{kilometres(longueur)}</b>
      </span>
      {or && (
        <span className="plan-or">
          {format === 'drift' ? 'Or, en points' : 'Objectif or'}<b>{or}</b>
        </span>
      )}
      {record && (
        <span className="plan-record">
          Record {METEO_LABEL[meteo].toLowerCase()}<b>{points(record)}</b>
          <small>{recordVehicule === record ? `avec ${name}` : recordVehicule ? `${name} : ${points(recordVehicule)}` : `${name} : à poser`}</small>
        </span>
      )}
      {recordRodeo && (
        <span className="plan-record">
          Ton record<b>{secondesRodeo(recordRodeo / 1000)}</b>
          <small>avec {name}</small>
        </span>
      )}
      {ancien && (
        <span className="plan-record">
          Ancien record<b>{points(ancien)}</b>
          <small>avant la nouvelle conduite</small>
        </span>
      )}
    </div>
  );
}
