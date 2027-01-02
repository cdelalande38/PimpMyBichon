// Ce que l'écran « Jouer » sait de la course en préparation, une fois la carte choisie : ses sections (lues dans la route),
// celle qui est retenue, le format qu'on y courra et les étapes qui restent. Lu une fois par SortieEntree et passé aux
// étapes : la route ne se relit pas à chaque écran.

import { formatCouru } from '../../../data/courses.ts';
import { driftPropose } from '../../../data/drift.ts';
import { mapById } from '../../../data/maps.ts';
import type { MapStart } from '../../../data/mapTypes.ts';
import { modeDe } from '../../../data/modes.ts';
import { departsRodeo } from '../../../data/rodeo.ts';
import { useDrive } from '../../../state/drive.ts';
import { useDuelChoisi } from '../Duel.tsx';
import { usePelotonChoisi } from '../Peloton.tsx';
import { etapesCourse, LIBELLE_DEBUT } from './etapes.ts';
import { useDeparts } from './useDeparts.ts';

export function useSortie(carteChoisie: boolean) {
  const map = mapById(useDrive((state) => (carteChoisie ? state.choice.map : null)));
  const chosen = useDrive((state) => state.choice.start);
  const format = useDrive((state) => state.format);
  const duel = useDuelChoisi();
  const peloton = usePelotonChoisi();
  const lus = useDeparts(map);
  if (!map || !lus) return null;
  // En rodéo, les sections sont les lignes droites de la carte (`MapManifest.droites`), pas les départs de la route.
  const starts = format === 'rodeo' ? { ...lus, list: departsRodeo(map) } : lus;
  const propose = (item: MapStart) => format !== 'drift' || driftPropose(map.id, item.id);
  // En drift : les départs que la carte réserve à la glisse d'abord (route.json), le premier conseillé.
  const glisse = format === 'drift' ? starts.list.filter((item) => (item.drift ?? item.id === 'drift') && propose(item)) : [];
  const conseil = glisse[0];
  const start = starts.list.find((item) => item.id === chosen && propose(item)) ?? conseil ?? starts.list.find(propose);
  // Une section qui a sa propre arrivée se court en un passage, même sur un circuit.
  const enBoucle = (item: MapStart | undefined) => starts.loop && item?.arrivee === undefined;
  const boucle = enBoucle(start);
  const couru = formatCouru(format, boucle);
  const mode = modeDe(couru, duel, peloton);
  return {
    map,
    starts,
    sections: [...glisse, ...starts.list.filter((item) => !glisse.includes(item))],
    propose,
    conseil,
    start,
    libelle: start?.label ?? (starts.status === 'chargement' ? null : LIBELLE_DEBUT),
    enBoucle,
    boucle,
    couru,
    mode,
    etapes: etapesCourse(map, mode, boucle),
    // Tant que la route se lit, les choix attendent : ils arrivent ensemble, rien ne bouge sous le doigt.
    attente: starts.status === 'chargement',
  };
}

export type Sortie = NonNullable<ReturnType<typeof useSortie>>;
