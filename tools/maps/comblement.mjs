// @ts-check
// Trous du terrain comblés (carte.json, « fabrication.combler ») : entre deux branches très rapprochées du parcours,
// les bandes de terrain qui s'arrêtent à mi-chemin laissent des jours. Le terrain écrit est relevé sur une grille ;
// chaque case qu'aucun triangle ne couvre reçoit un carré, ses voisines aussi, un peu sous le reste.

/** Côté d'une case, m. */
const PAS = 2;

/** Triangles d'un terrain sans ceux qui sont retournés. @param {{ pos: number[], idx: number[] }} t @returns {number[]} */
function plis(t) {
  /** @type {number[]} */
  const out = [];
  for (let k = 0; k < t.idx.length; k += 3) {
    const [a = 0, b = 0, c = 0] = t.idx.slice(k, k + 3);
    const d = (/** @type {number} */ i, /** @type {number} */ e) => (t.pos[i * 3 + e] ?? 0) - (t.pos[a * 3 + e] ?? 0);
    const n = [d(b, 1) * d(c, 2) - d(b, 2) * d(c, 1), d(b, 2) * d(c, 0) - d(b, 0) * d(c, 2), d(b, 0) * d(c, 1) - d(b, 1) * d(c, 0)];
    if ((n[1] ?? 0) >= -0.3 * Math.hypot(...n)) out.push(a, b, c);
  }
  return out;
}

/**
 * @template {{ pos: number[], idx: number[], sommet: (x: number, y: number, z: number) => number, quad: (a: number, b: number, c: number, d: number) => void }} T
 * @param {T[]} terrains
 * @param {Array<[number, number]>} zone points autour desquels chercher
 * @param {number} rayon
 * @param {(x: number, z: number) => T | null} vers terrain qui reçoit la case ; null : rien à combler là (route, eau)
 * @param {(x: number, z: number) => number} sol
 * @returns {number} cases posées
 */
export function comblerTrous(terrains, zone, rayon, vers, sol) {
  /** @type {Map<string, 0 | 1>} 1 : couverte */
  const cases = new Map();
  const r = Math.ceil(rayon / PAS);
  for (const [x, z] of zone) {
    const [ci, cj] = [Math.floor(x / PAS), Math.floor(z / PAS)];
    for (let i = ci - r; i <= ci + r; i += 1) for (let j = cj - r; j <= cj + r; j += 1) if ((i - ci) ** 2 + (j - cj) ** 2 <= r * r) cases.set(`${i}|${j}`, 0);
  }
  // Un triangle à plat vu de dessous est un pli de la bande : il montre son dos, noir. On l'ôte, la grille le remplace.
  for (const t of terrains) t.idx = plis(t);
  for (const t of terrains)
    for (let k = 0; k < t.idx.length; k += 3) {
      const [a, b, c] = [0, 1, 2].map((d) => {
        const v = (t.idx[k + d] ?? 0) * 3;
        return [(t.pos[v] ?? 0) / PAS - 0.5, (t.pos[v + 2] ?? 0) / PAS - 0.5];
      });
      const [[ax = 0, az = 0], [bx = 0, bz = 0], [cx = 0, cz = 0]] = /** @type {[number[], number[], number[]]} */ ([a, b, c]);
      const s = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      if (Math.abs(s) < 1e-9) continue;
      for (let i = Math.ceil(Math.min(ax, bx, cx)); i <= Math.max(ax, bx, cx); i += 1)
        for (let j = Math.ceil(Math.min(az, bz, cz)); j <= Math.max(az, bz, cz); j += 1) {
          const u = ((i - ax) * (cz - az) - (j - az) * (cx - ax)) / s;
          const v = ((bx - ax) * (j - az) - (bz - az) * (i - ax)) / s;
          if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 && cases.has(`${i}|${j}`)) cases.set(`${i}|${j}`, 1);
        }
    }
  /** @type {Map<string, T>} */
  const poser = new Map();
  for (const [cle, couvert] of cases) {
    if (couvert) continue;
    const [i = 0, j = 0] = cle.split('|').map(Number);
    const t = vers((i + 0.5) * PAS, (j + 0.5) * PAS);
    if (t) for (let u = -1; u <= 1; u += 1) for (let v = -1; v <= 1; v += 1) if (!poser.has(`${i + u}|${j + v}`) && cases.get(`${i + u}|${j + v}`) !== undefined) poser.set(`${i + u}|${j + v}`, t);
  }
  /** Coins partagés entre cases d'un même terrain. @type {Map<T, Map<string, number>>} */
  const coins = new Map();
  for (const [cle, t] of poser) {
    const [i = 0, j = 0] = cle.split('|').map(Number);
    const m = coins.get(t) ?? new Map();
    coins.set(t, m);
    const S = (/** @type {number} */ a, /** @type {number} */ b) => {
      const k = `${a}|${b}`;
      const v = m.get(k) ?? t.sommet(a * PAS, sol(a * PAS, b * PAS) - 0.06, b * PAS);
      m.set(k, v);
      return v;
    };
    // Vu d'en haut (Y vers le haut, X est, Z sud).
    t.quad(S(i, j), S(i, j + 1), S(i + 1, j + 1), S(i + 1, j));
  }
  return poser.size;
}
