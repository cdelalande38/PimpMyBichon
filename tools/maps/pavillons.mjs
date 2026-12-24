// @ts-check
// Pavillon à toit de tuiles retroussé : une salle à colonnes, un avant-toit qui remonte aux quatre coins, un
// faîtage. Posé au sommet d'une tour de guet (crete.mjs) ou seul sur une crête (carte.json, « reperes »,
// volume « pavillon »).

/** @typedef {import('./volumes.mjs').Volumes} Volumes */
/** @typedef {(a: number, b: number, y: number) => number[]} Repere point local (a le long, b en travers, y) → carte */

/**
 * Quadrilatère vu du côté de `vers` : l'ordre des sommets est retourné s'il le faut.
 * @param {Volumes} m @param {number[][]} q quatre [x, y, z, u, v] @param {number[]} vers
 */
export function pan(m, q, vers) {
  const [a = [], b = [], c = [], d = []] = q;
  // Diagonales : justes même quand deux sommets se confondent (croupe d'un toit).
  const s = [0, 1, 2].map((k) => (c[k] ?? 0) - (a[k] ?? 0));
  const t = [0, 1, 2].map((k) => (d[k] ?? 0) - (b[k] ?? 0));
  const n = [0, 1, 2].map((k) => (s[(k + 1) % 3] ?? 0) * (t[(k + 2) % 3] ?? 0) - (s[(k + 2) % 3] ?? 0) * (t[(k + 1) % 3] ?? 0));
  m.carre(n.reduce((r, v, k) => r + v * (vers[k] ?? 0), 0) >= 0 ? [a, b, c, d] : [d, c, b, a]);
}

/**
 * @param {Volumes} m @param {Repere} P
 * @param {{ y: number, a: number, b: number, h: number, tuiles?: string, murs?: string }} o y : plancher ; a, b : demi-côtés ; h : hauteur des murs
 */
export function pavillon(m, P, o) {
  const { y, a, b, h } = o;
  /** Direction locale → carte. @param {number} u @param {number} v @param {number} w */
  const dir = (u, v, w) => {
    const [p = [], q = []] = [P(0, 0, 0), P(u, v, w)];
    return q.map((x, k) => x - (p[k] ?? 0));
  };
  const cotes = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  /** Point d'une face : t de −1 à 1 le long, r : demi-côtés. @param {number[]} c @param {number} t @param {number[]} r @param {number} yy */
  const sur = ([cu = 0, cv = 0], t, [ra = 0, rb = 0], yy) => P(cu * ra - cv * t * ra, cv * rb + cu * t * rb, yy);
  const long = (/** @type {number[]} */ [cu = 0], /** @type {number[]} */ [ra = 0, rb = 0]) => (cu ? rb : ra);
  m.peindre(o.murs ?? '#8a2f22', 'arcades');
  for (const c of cotes) {
    const n = Math.max(1, Math.round((2 * long(c, [a, b])) / 2.4));
    pan(m, [[...sur(c, -1, [a, b], y), 0, 0], [...sur(c, 1, [a, b], y), n, 0], [...sur(c, 1, [a, b], y + h), n, 1], [...sur(c, -1, [a, b], y + h), 0, 1]], dir(c[0] ?? 0, c[1] ?? 0, 0));
  }
  const petit = Math.min(a, b);
  const bord = [a + 0.42 * petit, b + 0.42 * petit];
  const milieu = [a * 0.72, b * 0.72];
  const faite = [Math.max(0, a - petit), Math.max(0, b - petit)];
  const [y0, y1, y2] = [y + h - 0.25, y + h + 0.3 * petit, y + h + 0.95 * petit];
  // Avant-toit : plus bas au milieu qu'aux coins, qui se retroussent.
  m.peindre(o.tuiles ?? '#6d6a4e', 'tuile');
  for (const c of cotes) {
    const vers = dir((c[0] ?? 0) * 0.4, (c[1] ?? 0) * 0.4, 1);
    const [L, M, H] = [long(c, bord), long(c, milieu), long(c, faite)];
    const coin = y0 + 0.24 * petit;
    for (const s of [-1, 1]) {
      pan(m, [[...sur(c, s, bord, coin), s * L, 0], [...sur(c, s * 0.55, bord, y0), s * L * 0.55, 0], [...sur(c, s * 0.55, milieu, y1), s * M * 0.55, 1.6], [...sur(c, s, milieu, y1), s * M, 1.6]], vers);
      pan(m, [[...sur(c, s * 0.55, bord, y0), s * L * 0.55, 0], [...sur(c, 0, bord, y0), 0, 0], [...sur(c, 0, milieu, y1), 0, 1.6], [...sur(c, s * 0.55, milieu, y1), s * M * 0.55, 1.6]], vers);
    }
    pan(m, [[...sur(c, -1, milieu, y1), -M, 1.6], [...sur(c, 1, milieu, y1), M, 1.6], [...sur(c, 1, faite, y2), H, 4], [...sur(c, -1, faite, y2), -H, 4]], vers);
  }
  // Dessous de l'avant-toit, dans l'ombre et rougi par les lanternes.
  m.peindre('#6a2a1c', 'uni');
  pan(m, [[...P(-(bord[0] ?? 0), -(bord[1] ?? 0), y0), 0, 0], [...P(bord[0] ?? 0, -(bord[1] ?? 0), y0), 0, 0], [...P(bord[0] ?? 0, bord[1] ?? 0, y0), 0, 0], [...P(-(bord[0] ?? 0), bord[1] ?? 0, y0), 0, 0]], [0, -1, 0]);
}
