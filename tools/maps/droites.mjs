// @ts-check
// Lignes droites du mode Rodéo (`droites` de map.json) relues sur la route construite : un relevé à la main se trompe,
// et une carte reconstruite peut bouger. Appelé par `npm run maps:check` et par tests/unit/rodeo-mode.test.ts.

export const REGLES_DROITE = Object.freeze({
  /** Rayon le plus serré sur la course, puis sur le dégagement (m). */
  rayon: 400,
  rayonApres: 150,
  /** De quoi ralentir après la ligne (m). */
  degagement: 100,
  /** Chaussée la plus étroite (m) : deux voies à 2,1 m de l'axe, et la garde de chaque caisse. */
  largeur: 6.4,
});

/** Base de mesure du cap (m) : le rail est au centimètre, plus court mesurerait l'arrondi. */
const BASE = 16;

/**
 * Ce qui ne va pas, une phrase par problème.
 * @param {{ droites?: { id: string, at: number, longueur: number }[] }} manifeste
 * @param {{ rail: number[], step: number, length: number, loop: boolean, sections: { from: number, to: number, width: number }[] }} route
 * @returns {string[]}
 */
export function verifierDroites(manifeste, route) {
  const R = REGLES_DROITE;
  const n = route.rail.length / 3;
  /** @param {number} s @returns {[number, number]} */
  const point = (s) => {
    const i = Math.min(n - 1, Math.max(0, Math.round(s / route.step)));
    return [route.rail[i * 3] ?? 0, route.rail[i * 3 + 2] ?? 0];
  };
  /** @param {number} s */
  const cap = (s) => {
    const [x0, z0] = point(s - BASE);
    const [x1, z1] = point(s + BASE);
    return Math.atan2(z1 - z0, x1 - x0);
  };
  /** @param {number} de @param {number} a */
  const plusSerre = (de, a) => {
    let courbe = 0;
    for (let s = de; s <= a; s += route.step) {
      const d = cap(s + BASE) - cap(s - BASE);
      courbe = Math.max(courbe, Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) / (2 * BASE));
    }
    return courbe > 0 ? 1 / courbe : Infinity;
  };
  /** @type {string[]} */
  const problemes = [];
  for (const d of manifeste.droites ?? []) {
    const fin = d.at + d.longueur;
    const ici = `map.json : ligne droite « ${d.id} »`;
    if (fin + R.degagement > route.length) {
      problemes.push(`${ici} : il faut ${R.degagement} m de route après ses ${d.longueur} m`);
      continue;
    }
    // Les premiers mètres se font au pas, et leur mesure lit la route d'avant la ligne.
    const rayon = plusSerre(d.at + 2 * BASE, fin);
    if (rayon < R.rayon) problemes.push(`${ici} : un virage de ${Math.round(rayon)} m de rayon (${R.rayon} m au moins)`);
    const apres = plusSerre(fin, fin + R.degagement);
    if (apres < R.rayonApres) problemes.push(`${ici} : un virage de ${Math.round(apres)} m de rayon juste après l'arrivée (${R.rayonApres} m au moins)`);
    const largeur = Math.min(...route.sections.filter((x) => x.to > d.at && x.from < fin + R.degagement).map((x) => x.width));
    if (largeur < R.largeur) problemes.push(`${ici} : chaussée de ${largeur} m (${R.largeur} m au moins)`);
  }
  return problemes;
}
