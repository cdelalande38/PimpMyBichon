// @ts-check
// Maisons basses de bord de mer (carte.json, « bati »: « balneaire ») : chaque emprise de la donnée devient une maison
// de bois à deux pans de tôle, débord de toit, soubassement qui rattrape la pente et véranda tournée vers la route.
// Murs, toits et pieds suivent les genres de tools/maps/genres.mjs ; testé par tests/unit/cartes-bungalows.test.ts.

import { aire } from './geom2d.mjs';
import { GENRES, piedCode } from './genres.mjs';

/**
 * Plus petit rectangle orienté selon une arête du contour.
 * @param {number[][]} an @returns {{ x: number, z: number, ux: number, uz: number, l: number, p: number }} centre, axe du grand côté, demi-longueur et demi-profondeur
 */
export function rectangleDe(an) {
  let best = { x: 0, z: 0, ux: 1, uz: 0, l: 0, p: Infinity, s: Infinity };
  for (let i = 0; i < an.length; i += 1) {
    const [a = [], b = []] = [an[i], an[(i + 1) % an.length]];
    const L = Math.hypot((b[0] ?? 0) - (a[0] ?? 0), (b[1] ?? 0) - (a[1] ?? 0));
    if (L < 0.5) continue;
    const [ux, uz] = [((b[0] ?? 0) - (a[0] ?? 0)) / L, ((b[1] ?? 0) - (a[1] ?? 0)) / L];
    const us = an.map((q) => (q[0] ?? 0) * ux + (q[1] ?? 0) * uz);
    const vs = an.map((q) => -(q[0] ?? 0) * uz + (q[1] ?? 0) * ux);
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const s = (u1 - u0) * (v1 - v0);
    if (s >= best.s) continue;
    const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2];
    best = { x: u * ux - v * uz, z: u * uz + v * ux, ux, uz, l: (u1 - u0) / 2, p: (v1 - v0) / 2, s };
  }
  if (best.p > best.l) best = { ...best, ux: -best.uz, uz: best.ux, l: best.p, p: best.l };
  return best;
}

/** Une emprise trop découpée ou trop grande pour une maison à deux pans. @param {number[][]} an */
export function enMaison(an) {
  const r = rectangleDe(an);
  return Number.isFinite(r.p) && r.p > 1.4 && r.p < 9 && r.l < 22 && 4 * r.l * r.p < 1.75 * Math.abs(aire(an));
}

/**
 * Une maison.
 * @param {{ mur: import('./maillage.mjs').Assembleur, toit: import('./maillage.mjs').Assembleur }} m
 * @param {ReturnType<typeof rectangleDe>} r
 * @param {{ plancher: number, bas: number, etages: number, devant: number, veranda: boolean, lot: number }} o `devant` : +1 ou −1, le long côté qui regarde la route ; `lot` : graine des teintes, 0 à 1, écrite dans uv (1 en plus sous le plancher)
 */
export function maison({ mur, toit }, r, { plancher, bas, etages, devant, veranda, lot }) {
  let dessous = 0;
  /** @param {number} u @param {number} v le long du grand côté, vers la route */
  const P = (u, v) => [r.x + r.ux * u - r.uz * v * devant, r.z + r.uz * u + r.ux * v * devant];
  // Vu d'en haut, l'ordre des coins suit `devant` : chaque face est retournée au besoin.
  /** @param {import('./maillage.mjs').Assembleur} m @param {number[][]} q [u, y, v] */
  const face = (m, q) => {
    const s = q.map(([u = 0, y = 0, v = 0]) => { const [x = 0, z = 0] = P(u, v); return m.sommetUV(x, y, z, lot, dessous); });
    if (devant < 0) s.reverse();
    if (s.length === 3) m.tri(s[0] ?? 0, s[1] ?? 0, s[2] ?? 0);
    else m.quad(s[0] ?? 0, s[1] ?? 0, s[2] ?? 0, s[3] ?? 0);
  };
  const seuil = plancher - 0.55;
  const haut = plancher + 2.75 * etages;
  const facade = piedCode(seuil, GENRES.bois);
  const planche = piedCode(seuil, GENRES.planche);
  const { l, p } = r;
  /** Pan de mur vertical d'un point à l'autre. @param {number[]} a @param {number[]} b @param {number} y0 @param {number} y1 */
  const pan = (a, b, y0, y1) => face(mur, [[a[0] ?? 0, y0, a[1] ?? 0], [b[0] ?? 0, y0, b[1] ?? 0], [b[0] ?? 0, y1, b[1] ?? 0], [a[0] ?? 0, y1, a[1] ?? 0]]);
  pan([-l, p], [l, p], facade, haut);
  pan([l, -p], [-l, -p], facade, haut);
  const cotes = p > 2.4 ? facade : planche;
  pan([l, p], [l, -p], cotes, haut);
  pan([-l, -p], [-l, p], cotes, haut);
  dessous = 1;
  if (bas < seuil - 0.1) {
    const pied = piedCode(bas, GENRES.planche);
    const [a, b] = [l - 0.12, p - 0.12];
    pan([-a, b], [a, b], pied, planche + 0.2);
    pan([a, -b], [-a, -b], pied, planche + 0.2);
    pan([a, b], [a, -b], pied, planche + 0.2);
    pan([-a, -b], [-a, b], pied, planche + 0.2);
  }
  dessous = 0;
  // Deux pans : le faîtage suit le grand côté.
  const monte = Math.min(2.4, p * 0.48);
  const [dl, dp] = [0.55, 0.6];
  const rive = haut - (dp * monte) / p;
  const pignon = piedCode(haut - 0.12, GENRES.planche);
  for (const c of [-1, 1]) {
    face(mur, c > 0 ? [[l, pignon, p], [l, pignon, -p], [l, haut + monte, 0]] : [[-l, pignon, -p], [-l, pignon, p], [-l, haut + monte, 0]]);
    const pente = [[-l - dl, rive, c * (p + dp)], [l + dl, rive, c * (p + dp)], [l + dl, haut + monte, 0], [-l - dl, haut + monte, 0]];
    face(toit, c > 0 ? pente : [...pente].reverse());
    // Dessous du débord, vu depuis la route en contrebas.
    const sous = pente.map(([u = 0, y = 0, v = 0]) => [u, y - 0.1, v]);
    face(mur, c > 0 ? sous.reverse() : sous);
  }
  if (!veranda) return;
  // Véranda : plancher, auvent plus plat que le toit, poteaux et garde-corps.
  const large = 2.3;
  const [y0, y1] = [plancher + 2.62, plancher + 2.2];
  const bord = p + large;
  dessous = 1;
  face(mur, [[-l, plancher, bord], [l, plancher, bord], [l, plancher, p], [-l, plancher, p]]);
  pan([-l, bord], [l, bord], piedCode(Math.min(bas, seuil), GENRES.planche), plancher);
  pan([l, bord], [l, p], piedCode(Math.min(bas, seuil), GENRES.planche), plancher);
  pan([-l, p], [-l, bord], piedCode(Math.min(bas, seuil), GENRES.planche), plancher);
  dessous = 0;
  face(toit, [[-l - 0.25, y1, bord + 0.35], [l + 0.25, y1, bord + 0.35], [l + 0.25, y0, p], [-l - 0.25, y0, p]]);
  face(mur, [[-l - 0.25, y0 - 0.08, p], [l + 0.25, y0 - 0.08, p], [l + 0.25, y1 - 0.08, bord + 0.35], [-l - 0.25, y1 - 0.08, bord + 0.35]]);
  const n = Math.max(1, Math.round((2 * l) / 2.6));
  for (let k = 0; k <= n; k += 1) {
    const u = -l + 0.08 + ((2 * l - 0.16) * k) / n;
    for (const [a, b] of [[[u - 0.07, bord - 0.03], [u + 0.07, bord - 0.03]], [[u + 0.07, bord - 0.03], [u + 0.07, bord - 0.17]], [[u - 0.07, bord - 0.17], [u - 0.07, bord - 0.03]]]) pan(a ?? [], b ?? [], piedCode(plancher - 0.1, GENRES.planche), y1 + 0.02);
  }
  for (const y of [0.45, 0.92]) pan([-l, bord - 0.06], [l, bord - 0.06], piedCode(plancher + y - 0.11, GENRES.planche), plancher + y + 0.06);
}
