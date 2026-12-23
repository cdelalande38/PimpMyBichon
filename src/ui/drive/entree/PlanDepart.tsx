import { useMemo } from 'react';
import { indulgence, seuilsMedailles, tempsReference, toursDuFormat } from '../../../data/courses.ts';
import { paliersDrift, scoreReference } from '../../../data/drift.ts';
import type { MapRoute, MapStart } from '../../../data/mapTypes.ts';
import { resolveVehicle } from '../../../data/vehicles.ts';
import { distanceArrivee, formatChrono } from '../../../drive/depart.ts';
import type { FormatCourse, MeteoCourse } from '../../../jeu/contrat.ts';
import { useBuilds } from '../../../state/builds.ts';
import { kilometres } from '../../jeu/libelles.ts';
import { traceDepart } from './trace.ts';

interface Props {
  route: MapRoute;
  start: MapStart;
  format: FormatCourse;
  meteo: MeteoCourse;
  duel: boolean;
}

// Reprendre les seuils du bilan de course, y compris les corrections de météo.
function objectifOr({ route, start, format, meteo, duel }: Props, vehicule: string) {
  if (duel || format === 'balade') return null;
  if (format === 'drift') {
    const score = scoreReference(route.id, start.id, vehicule);
    return score === null ? null : paliersDrift(score).or.toLocaleString('fr-FR') + ' pts';
  }
  const ref = tempsReference(route.id, start.id, format, vehicule);
  return ref && formatChrono(seuilsMedailles(ref, indulgence(route.id, meteo)).or * 1000);
}

export function PlanDepart(props: Props) {
  const { route, start, format } = props;
  const vehicule = useBuilds((state) => resolveVehicle(state.current).id);
  const plan = useMemo(() => traceDepart(route, start.at, start.arrivee), [route, start.at, start.arrivee]);
  const tours = toursDuFormat(format);
  const propre = distanceArrivee(route, start);
  const longueur = propre || (route.loop ? Math.max(1, tours) * route.length : route.length - start.at);
  const or = objectifOr(props, vehicule);
  if (!plan) return null;
  return (
    <div className="plan-depart" aria-live="polite" aria-atomic="true">
      <svg viewBox="0 0 124 56" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <polyline points={plan.entier} stroke="#807c94" strokeWidth="2" />
        <polyline className="plan-course" points={plan.course} stroke="var(--ambre)" strokeWidth="2.5" />
        {plan.autres.map((p) => (
          <circle key={p.id} cx={p.x} cy={p.y} r="2" fill="white" />
        ))}
        {plan.arrivee && <rect x={plan.arrivee.x - 3} y={plan.arrivee.y - 3} width="6" height="6" fill="white" />}
        <circle cx={plan.depart.x} cy={plan.depart.y} r="4.25" fill="var(--ok)" stroke="#0a0911" strokeWidth="2" />
        <circle cx={plan.depart.x} cy={plan.depart.y} r="5.25" stroke="white" />
      </svg>
      <span>
        {route.loop && !propre ? (tours === 0 ? 'Par tour' : 'Distance') : 'Jusqu’à l’arrivée'}
        <b>{kilometres(longueur)}</b>
      </span>
      {or && (
        <span className="plan-or">
          Objectif or<b>{or}</b>
        </span>
      )}
    </div>
  );
}
