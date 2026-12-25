// @ts-check
// Coque à montants arrondis, commune à la cabine et à la couchette : un contour en plan (nez en V, coins ronds) monté le long
// d'un profil (flanc droit, léger resserrement au-dessus de la ceinture, arrondi de toit). Un point est repéré par `s`, l'abscisse
// le long du contour depuis le milieu de la face avant (les plans se prolongent au-delà des bouts : la normale y reste juste), et `v`, la hauteur (au-dessus de l'épaule : la course sur l'arrondi).
// La moitié droite seule ; `symmetric` fait l'autre.

import { ecarter, entre, grille, ouverture, peau, plein } from '../hot-rod/surfaces.mjs';

/** @typedef {import('./cotes.mjs').Kit} Kit */
/** @typedef {import('./cotes.mjs').Parts} Parts */
/** @typedef {import('./cotes.mjs').P2} P2 */
/** @typedef {import('./cotes.mjs').P3} P3 */
/** @typedef {{ s: P2, v: P2, r: number, bord: { s: P2, v: P2 }, jonc?: string, epais?: number, verre?: boolean }} Trou */

const CEINTURE = 1.5;
/** Rampe douce : nulle sous `y0`, de pente `m` au-dessus. @param {number} y @param {number} y0 @param {number} m */
const rampe = (y, y0, m) => (y < y0 - 0.05 ? 0 : y > y0 + 0.05 ? m * (y - y0) : (m * (y - y0 + 0.05) ** 2) / 0.2);

/**
 * @param {Kit} k
 * @param {{ x0: number, x1: number, z: number, bas: number, epaule: number, r: number, pointe: number }} c
 * @param {{ coin: number, dos: number, resserre: number, incline: number, incline0: number, arriere: boolean }} o coins avant et arrière, resserrement
 *   par mètre au-dessus de la ceinture, inclinaison de la face avant à partir de `incline0` ; `arriere` : le dos se resserre et s'arrondit aussi
 */
export function coque(k, c, { coin, dos, resserre, incline, incline0, arriere }) {
  const alpha = Math.atan2(c.pointe, c.z - coin);
  const cx = c.x1 - coin;
  const front = (c.z - coin + coin * Math.sin(alpha)) / Math.cos(alpha);
  const arc = coin * (Math.PI / 2 - alpha);
  const s1 = front + arc;
  const s2 = s1 + (cx - (c.x0 + dos));
  const s3 = s2 + (dos * Math.PI) / 2;
  const fin = s3 + c.z - dos;
  /** Contour : point et normale [x, z, nx, nz]. @param {number} s */
  const plan = (s) => {
    if (s <= front) {
      const x = cx + coin * Math.cos(alpha) + (front - s) * Math.sin(alpha);
      return [x, s * Math.cos(alpha), Math.cos(alpha), Math.sin(alpha)];
    }
    if (s <= s1) {
      const t = alpha + (s - front) / coin;
      return [cx + coin * Math.cos(t), c.z - coin + coin * Math.sin(t), Math.cos(t), Math.sin(t)];
    }
    if (s <= s2) return [cx - (s - s1), c.z, 0, 1];
    if (s <= s3) {
      const t = Math.PI / 2 + (s - s2) / dos;
      return [c.x0 + dos + dos * Math.cos(t), c.z - dos + dos * Math.sin(t), Math.cos(t), Math.sin(t)];
    }
    return [c.x0, fin - s, -1, 0];
  };
  const haut = c.epaule + (c.r * Math.PI) / 2;
  /** @type {(s: number, v: number) => P3} */
  const f = (s, v) => {
    const [px, pz] = /** @type {[number, number, number, number]} */ (plan(s));
    const b = Math.max(0, v - c.epaule) / c.r;
    const y = v <= c.epaule ? v : c.epaule + c.r * Math.sin(b);
    const penche = rampe(Math.min(y, c.epaule), CEINTURE, resserre);
    const rond = v <= c.epaule ? 0 : c.r * (1 - Math.cos(b));
    // Le contour se rétrécit en gardant ses proportions : un retrait le long de la normale retournerait les coins.
    const w = (px - c.x0) / (c.x1 - c.x0);
    const devant = rampe(y, incline0, incline) + rond;
    return [px - devant * w + (arriere ? penche + rond : 0) * (1 - w), y, pz * (1 - (penche + rond) / c.z)];
  };
  /** Abscisse du flanc à la cote `x` (sous la ceinture). @param {number} x */
  const flanc = (x) => s1 + cx - x;
  const yToit = c.epaule + c.r;
  const bombe = 0.02;
  // Bords avant et arrière de la dalle : le bombé y meurt, sinon un jour s'ouvre au-dessus du pare-brise.
  const [av0, av1, ar] = [f(0, haut), f(front, haut), f(fin, haut)[0]];
  const pente = (av1[0] - av0[0]) / av1[2];
  const doux = (/** @type {number} */ t) => { const u = Math.min(1, Math.max(0, t / 0.2)); return u * u * (3 - 2 * u); };
  /** Dessus du toit. @type {(x: number, z: number) => P3} */
  const toit = (x, z) => [x, yToit + bombe * (1 - Math.min(1, (z / (c.z - 0.1)) ** 2)) ** 2 * doux(av0[0] + pente * Math.abs(z) - x) * doux(x - ar), z];

  /**
   * Peau de `sb[0]` à `sb[n]` et de `vb[0]` à `vb[n]`, percée des ouvertures ; `matiere(s, v)` au milieu de chaque case.
   * @param {number[]} sb @param {number[]} vb @param {Trou[]} trous @param {(s: number, v: number) => string | null} matiere
   * @param {{ ecart?: number, dedans?: boolean }} [o]
   */
  const peaux = (sb, vb, trous, matiere, { ecart = 0, dedans = false } = {}) => {
    const g = ecart ? ecarter(f, ecart, -1) : f;
    const sens = dedans ? 1 : -1;
    const S = [...new Set([...sb, ...[front, s1, s2, s3].filter((s) => s > (sb[0] ?? 0) && s < (sb.at(-1) ?? 0)), ...trous.flatMap((t) => t.bord.s)])].sort((p, q) => p - q);
    const V = [...new Set([...vb, ...trous.flatMap((t) => t.bord.v)])].sort((p, q) => p - q);
    /** @type {Parts} */
    const p = [];
    for (const t of trous) {
      const m = matiere((t.bord.s[0] + t.bord.s[1]) / 2, (t.bord.v[0] + t.bord.v[1]) / 2);
      const o = ouverture({ u: t.s, v: t.v, r: t.r }, { u: t.bord.s, v: t.bord.v }, 0.05, 12);
      if (m) p.push(...peau(g, entre(o.dehors, o.dedans, 2), m, { sens, ferme: true }));
    }
    for (let i = 0; i < S.length - 1; i += 1)
      for (let j = 0; j < V.length - 1; j += 1) {
        const [u0, u1, v0, v1] = [k.at(S, i), k.at(S, i + 1), k.at(V, j), k.at(V, j + 1)];
        const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2];
        const m = matiere(u, v);
        if (!m || u1 - u0 < 1e-6 || v1 - v0 < 1e-6 || trous.some((t) => u > t.bord.s[0] && u < t.bord.s[1] && v > t.bord.v[0] && v < t.bord.v[1])) continue;
        const courbe = (u > front && u < s1) || (u > s2 && u < s3);
        p.push(...peau(g, grille([u0, v0], [u1, v1], Math.max(1, Math.ceil((u1 - u0) / (courbe ? 0.02 : 0.2))), Math.max(1, Math.ceil((v1 - v0) / (v > c.epaule ? 0.024 : v > CEINTURE - 0.05 && v < CEINTURE + 0.05 ? 0.025 : 0.2)))), m, { sens }));
      }
    return p;
  };
  /** Dalle de toit, de l'arrondi à l'axe. @param {string} m @param {{ ecart?: number, dedans?: boolean }} [o] */
  const dalle = (m, { ecart = 0, dedans = false } = {}) => {
    const S = [...k.segment([0, 0], [front, 0], 6), ...k.segment([front, 0], [s1, 0], 6).slice(1), ...k.segment([s1, 0], [s2, 0], 10).slice(1), ...k.segment([s2, 0], [s3, 0], 5).slice(1), ...k.segment([s3, 0], [fin, 0], 6).slice(1)].map((q) => q[0]);
    const bord = S.map((s) => { const q = f(s, haut); return /** @type {P2} */ ([q[0], q[2]]); });
    const n = dedans ? 4 : 8;
    const rangs = Array.from({ length: n + 1 }, (_, i) => bord.map(([x, z]) => /** @type {P2} */ ([x, (z * (n - i)) / n])));
    return peau((x, z) => { const q = toit(x, z); return [q[0], q[1] + ecart, q[2]]; }, rangs, m, { sens: dedans ? 1 : -1 });
  };
  /** Vitres, joints et joncs des ouvertures. @param {Trou[]} trous */
  const vitres = (trous) =>
    trous.flatMap((t) => {
      const { dedans } = ouverture({ u: t.s, v: t.v, r: t.r }, { u: t.bord.s, v: t.bord.v }, 0.05, 12);
      const ligne = dedans.map(([u, v]) => ecarter(f, 0.002, -1)(u, v));
      const n = Math.min(72, dedans.length + 8);
      return [
        ...(t.verre === false ? [] : peau(ecarter(f, -0.012, -1), plein(dedans, 3), 'glass', { sens: -1, ferme: true })),
        ...k.tube(ligne, { material: t.jonc ?? 'rubber', radius: t.epais ?? 0.011, closed: true, segments: n, radial: 6 }),
      ];
    });
  return { f, plan, flanc, toit, peaux, dalle, vitres, s: { front, s1, s2, s3, fin }, haut, yToit, ecarter };
}
