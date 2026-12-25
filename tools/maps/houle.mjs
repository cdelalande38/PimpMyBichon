// @ts-check
// Océan à houle (carte.json, « mer »: { « houle » }) : la mer découpée en cases, fines au rivage et larges au
// large, chaque sommet portant sa distance au rivage (l'app y dessine les rouleaux, l'écume et les hauts-fonds) ;
// le large, au-delà des données ; la falaise, arrondie jusqu'à l'eau. Fonctions pures, testées par
// tests/unit/cartes-houle.test.ts.

/** Distance au rivage au-delà de laquelle la mer est partout la même, m. */
export const LARGE = 400;

/**
 * Quadrille la mer : une case se divise tant que son côté dépasse `fin` et la distance au rivage de son centre, moins
 * sa demi-diagonale. Les cases du bord sont entières et passent sous la terre : aucun jour entre l'eau et la roche.
 * @param {[number, number, number, number]} boite minX, minZ, maxX, maxZ
 * @param {(x: number, z: number) => number} rive distance au trait de côte, m, positive en mer
 * @param {{ fin: number, max: number, garder?: (x: number, z: number, rayon: number) => boolean }} o côtés des cases, m (`max` : `fin` fois une puissance de deux) ; `garder` : la case de ce centre sert
 * @returns {number[][]} triangles [x, z, d] à la suite, tournés vers le haut, d de 0 à LARGE
 */
export function quadriller([minX, minZ, maxX, maxZ], rive, { fin, max, garder = () => true }) {
  /** @type {Map<string, number>} */
  const connus = new Map();
  const d = (/** @type {number} */ x, /** @type {number} */ z) => {
    const cle = `${x}|${z}`;
    let v = connus.get(cle);
    if (v === undefined) connus.set(cle, (v = rive(x, z)));
    return v;
  };
  /** @type {number[][]} */
  const out = [];
  /** @param {number} x @param {number} z @param {number} cote */
  const couper = (x, z, cote) => {
    const m = cote / 2;
    const rayon = m * Math.SQRT2;
    const centre = d(x + m, z + m);
    if (centre < -rayon || !garder(x + m, z + m, rayon)) return;
    if (cote > fin && cote > Math.abs(centre) - rayon) {
      for (const [i = 0, j = 0] of [[0, 0], [m, 0], [0, m], [m, m]]) couper(x + i, z + j, m);
      return;
    }
    const p = (/** @type {number} */ i, /** @type {number} */ j) => [x + i, z + j, Math.max(0, Math.min(LARGE, d(x + i, z + j)))];
    out.push([...p(0, 0), ...p(0, cote), ...p(cote, cote)], [...p(0, 0), ...p(cote, cote), ...p(cote, 0)]);
  };
  for (let x = Math.floor(minX / max) * max; x < maxX; x += max) for (let z = Math.floor(minZ / max) * max; z < maxZ; z += max) couper(x, z, max);
  return out;
}

/**
 * Bords de l'emprise que la mer longe (ouest, nord, est, sud) : une extrémité du contour n'en est un que si la mer s'y
 * étend sur plus de 50 m ; la pointe d'un cap n'en est pas un.
 * @param {number[][]} anneau @returns {Array<{ v: number, a: number, b: number } | null>} place du bord, étendue en mer
 */
function bordsEnMer(anneau) {
  const [xs, zs] = [anneau.map((p) => p[0] ?? 0), anneau.map((p) => p[1] ?? 0)];
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)].map((v, k) => {
    const sur = anneau.filter((p) => Math.abs((p[k % 2] ?? 0) - v) < 0.5).map((p) => p[1 - (k % 2)] ?? 0);
    return sur.length > 1 && Math.max(...sur) - Math.min(...sur) > 50 ? { v, a: Math.min(...sur), b: Math.max(...sur) } : null;
  });
}

/**
 * Le large, au-delà de l'emprise : chaque bord de l'emprise qui est en mer est tiré de `portee` mètres vers le dehors,
 * et le coin entre deux bords en mer est rempli.
 * @param {number[][]} anneau contour de la mer, bords de l'emprise compris @param {number} portee
 * @returns {Array<[number, number, number, number]>} rectangles minX, minZ, maxX, maxZ
 */
export function auLarge(anneau, portee) {
  const [o, n, e, s] = bordsEnMer(anneau);
  /** @type {Array<[number, number, number, number]>} */
  const out = [];
  if (o) out.push([o.v - portee, o.a, o.v, o.b]);
  if (n) out.push([n.a, n.v - portee, n.b, n.v]);
  if (e) out.push([e.v, e.a, e.v + portee, e.b]);
  if (s) out.push([s.a, s.v, s.b, s.v + portee]);
  if (o && s) out.push([o.v - portee, s.v, o.v, s.v + portee]);
  if (e && s) out.push([e.v, s.v, e.v + portee, s.v + portee]);
  if (o && n) out.push([o.v - portee, n.v - portee, o.v, n.v]);
  if (e && n) out.push([e.v, n.v - portee, e.v + portee, n.v]);
  return out;
}

/** Découpure du trait de côte, m : criques et pointes que le tracé de la donnée, droit sur 30 m et plus, ne porte pas. @param {number} x @param {number} z */
export const decoupure = (x, z) => 3.4 * Math.sin(x / 14.3 + 1.3 * Math.sin(z / 21)) + 2.6 * Math.sin(z / 9.7 + x / 26) + 1.3 * Math.sin((x - z) / 5.3);

/**
 * Terrain au bord de l'océan : le relevé couché jusqu'à l'eau en `large` mètres, sans marche, puis un fond qui descend.
 * @param {number} h altitude relevée @param {number} d distance au trait de côte, positive à terre @param {number} mer altitude de l'eau @param {number} large @param {number} [plage] largeur de sable en pente douce avant que le sol monte, m
 */
export function falaise(h, d, mer, large, plage = 0) {
  if (d <= 0) return mer - Math.min(3, 0.4 - d * 0.18);
  const t = Math.max(0, Math.min(1, (d - plage) / (large - plage)));
  const pied = mer + 0.12 * d - 0.4;
  return pied + (Math.max(h, pied) - pied) * t * t * (3 - 2 * t);
}

/**
 * Grève d'une côte plate : le sable descend sous l'eau en pente très douce, qu'une caméra basse voit d'un bout à l'autre.
 * @param {number} h altitude relevée @param {number} d distance au rivage, positive à terre @param {number} mer altitude de l'eau
 */
export const greve = (h, d, mer) => Math.min(h, d > 0 ? mer + 0.028 * d - 0.05 : mer - Math.min(3, 0.05 - 0.08 * d));

/**
 * Rivage ramené devant une promenade droite (carte.json, « mer.rive ») : à `distance` mètres de l'axe jusqu'à
 * l'abscisse `fin`, puis en biais vers la côte de la donnée.
 * @param {{ direction: number[], origine: number[], repere: number, distance: number, fin: number }} o
 * @returns {(x: number, z: number) => number} distance à ce rivage, positive à terre
 */
export function avancerMer({ direction: [tx = 0, tz = 0], origine: [ox = 0, , oz = 0], repere, distance, fin }) {
  return (x, z) => {
    const [dx, dz] = [x - ox, z - oz];
    return distance + 0.6 * Math.max(0, repere + dx * tx + dz * tz - fin) - (dz * tx - dx * tz);
  };
}

/**
 * Trait de côte d'une mer refermée sur l'emprise : les bords de l'emprise sont repoussés à 100 km, la côte continue tout
 * droit vers le dehors ; la distance à cette ligne est la distance au rivage.
 * @param {number[][]} anneau
 */
export function traitDeCote(anneau) {
  const bords = bordsEnMer(anneau);
  const sur = (/** @type {number[]} */ p, /** @type {number} */ k) => bords[k] != null && Math.abs((p[k % 2] ?? 0) - (bords[k]?.v ?? 0)) < 0.5;
  const auBord = (/** @type {number[]} */ p) => [0, 1, 2, 3].some((k) => sur(p, k));
  const loin = (/** @type {number[]} */ p) => [0, 1].map((k) => (p[k] ?? 0) + (sur(p, k) ? -1e5 : sur(p, k + 2) ? 1e5 : 0));
  const n = anneau.length;
  const out = anneau.flatMap((p, i) => {
    if (!auBord(p)) return [p];
    const [avant, apres] = [!auBord(anneau[(i + n - 1) % n] ?? p), !auBord(anneau[(i + 1) % n] ?? p)];
    return [...(avant ? [p] : []), loin(p), ...(apres ? [p] : [])];
  });
  return [...out, out[0] ?? []];
}
