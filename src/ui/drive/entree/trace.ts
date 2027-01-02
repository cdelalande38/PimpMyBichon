import { MAP_RAIL_STRIDE, type MapRoute } from '../../../data/mapTypes.ts';

// Mini-plan de la route. Sur une route ouverte on lit la course de gauche à droite,
// sans déformer les virages. Une boucle reste orientée comme dans le choix du circuit.
// `arrivee` : celle du départ, s'il a la sienne ; la route qui continue après elle est grisée.
export function traceDepart(route: Pick<MapRoute, 'rail' | 'step' | 'loop' | 'starts'>, at: number, arrivee?: number) {
  const { rail, step, loop, starts } = route;
  const dernier = rail.length / MAP_RAIL_STRIDE - 1;
  if (dernier < 1 || step <= 0) return null;
  const indice = (s: number) => Math.min(dernier, Math.max(0, Math.round(s / step)));
  const debut = indice(at);
  const fin = arrivee === undefined ? dernier : indice(arrivee);
  const x = (i: number) => rail[i * MAP_RAIL_STRIDE] ?? 0;
  const z = (i: number) => rail[i * MAP_RAIL_STRIDE + 2] ?? 0;
  const angle = loop ? 0 : Math.atan2(z(dernier) - z(0), x(dernier) - x(0));
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  // Toujours inclure les départs et l'arrivée, même entre deux points de l'échantillon.
  const indices = new Set([0, debut, fin, dernier, ...starts.map((depart) => indice(depart.at))]);
  const pas = Math.ceil(dernier / 200);
  for (let i = pas; i < dernier; i += pas) indices.add(i);
  const points = [...indices]
    .sort((a, b) => a - b)
    .map((i) => ({
      i,
      x: x(i) * c + z(i) * s,
      y: z(i) * c - x(i) * s,
    }));
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const gauche = Math.min(...xs);
  const haut = Math.min(...ys);
  const largeur = Math.max(...xs) - gauche;
  const hauteur = Math.max(...ys) - haut;
  const echelle = Math.min(110 / Math.max(1, largeur), 44 / Math.max(1, hauteur));
  const projeter = (i: number) => ({
    x: +(62 + (x(i) * c + z(i) * s - gauche - largeur / 2) * echelle).toFixed(1),
    y: +(28 + (z(i) * c - x(i) * s - haut - hauteur / 2) * echelle).toFixed(1),
  });
  const chemin = (a: number, b = dernier) =>
    points
      .filter((p) => p.i >= a && p.i <= b)
      .map(({ i }) => {
        const p = projeter(i);
        return p.x + ',' + p.y;
      })
      .join(' ');
  const l = largeur * echelle;
  return {
    /** Cadre serré sur le tracé : un circuit tout en hauteur remplit sa case. */
    cadre: `${(55 - l / 2).toFixed(1)} 0 ${(l + 14).toFixed(1)} 56`,
    entier: chemin(0),
    // Sur une boucle, l'arrivée peut être après la fermeture : deux bouts, le dernier point du rail est aussi le premier.
    course: arrivee === undefined ? chemin(loop ? 0 : debut) : fin > debut ? chemin(debut, fin) : `${chemin(debut)} ${chemin(0, fin)}`,
    depart: projeter(debut),
    arrivee: loop && arrivee === undefined ? null : projeter(fin),
    autres: starts.filter((d) => indice(d.at) !== debut).map((d) => ({ id: d.id, ...projeter(indice(d.at)) })),
  };
}
