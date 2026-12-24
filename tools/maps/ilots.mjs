// @ts-check
// Fond de ville inventé (carte.json, « ilots ») : là où la donnée s'arrête, au bord du couloir ou sur la rive
// d'en face, des rangs d'immeubles bouchent la vue. Aucun n'est au bord de la route : ce sont des silhouettes,
// posées loin des bâtiments connus, des rues, de l'eau et des lieux déclarés libres.

import { boite, dansPolygone, hasard } from './geom2d.mjs';

/**
 * @param {object} c
 * @param {{ de: number, a: number, etages: [number, number], libres?: number[][] }} c.conf de, a : distances à la route (m) ;
 *   libres : rectangles laissés vides [x0, z0, x1, z1], dans le plan de la carte
 * @param {number[][]} c.rail points de la route [x, y, z]
 * @param {(x: number, z: number) => number} c.distance à la route, m
 * @param {number[][][]} c.batis contours connus @param {(x: number, z: number) => boolean} c.occupe rue, parc, eau ou monument à cet endroit
 * @param {Array<{ pts: Array<{ x: number, z: number, nx: number, nz: number, w: number, a: number }>, ile: boolean }>} [c.rives]
 * @returns {Array<{ an: number[][], h: number }>}
 */
export function comblerIlots({ conf, rail, distance, batis, occupe, rives = [] }) {
  const C = 40;
  /** @type {Map<string, number[][][]>} */
  const grille = new Map();
  const cases = (/** @type {number[][]} */ an, /** @type {(k: string) => void} */ f) => {
    const b = boite([an]);
    for (let i = Math.floor(b[0] / C); i <= Math.floor(b[2] / C); i += 1) for (let j = Math.floor(b[1] / C); j <= Math.floor(b[3] / C); j += 1) f(`${i}|${j}`);
  };
  const ranger = (/** @type {number[][]} */ an) => cases(an, (k) => {
    const l = grille.get(k);
    if (l) l.push(an);
    else grille.set(k, [an]);
  });
  batis.forEach(ranger);
  /** @type {Array<{ an: number[][], h: number }>} */
  const out = [];
  /** @param {number} x milieu @param {number} z @param {number} ux direction de la façade @param {number} uz @param {number} l @param {number} p profondeur */
  const poser = (x, z, ux, uz, l, p) => {
    const d = distance(x, z);
    if (d < conf.de || d > conf.a || (conf.libres ?? []).some(([x0 = 0, z0 = 0, x1 = 0, z1 = 0]) => x > x0 && x < x1 && z > z0 && z < z1)) return;
    const an = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a = 0, b = 0]) => [x + (ux * a * l - uz * b * p) / 2, z + (uz * a * l + ux * b * p) / 2]);
    const points = [[x, z], ...an, ...an.map(([a = 0, b = 0], i) => [(a + (an[(i + 1) % 4]?.[0] ?? 0)) / 2, (b + (an[(i + 1) % 4]?.[1] ?? 0)) / 2])];
    if (points.some(([a = 0, b = 0]) => occupe(a, b))) return;
    let pris = false;
    cases(an, (k) => {
      for (const v of grille.get(k) ?? []) if (!pris && (points.some(([a = 0, b = 0]) => dansPolygone(a, b, [v])) || v.some(([a = 0, b = 0]) => dansPolygone(a, b, [an])))) pris = true;
    });
    if (pris) return;
    ranger(an);
    const [e0, e1] = conf.etages;
    out.push({ an, h: 4.2 + 3.2 * Math.round(e0 - 1 + (e1 - e0) * hasard(Math.round(x * 3), Math.round(z * 3))) });
  };
  // Rang continu derrière le quai d'en face : trottoir et chaussée, puis la façade tournée vers l'eau.
  for (const { pts, ile } of rives) {
    if (ile) continue;
    let suivant = 0;
    for (const r of pts) {
      if (r.a < suivant) continue;
      const l = 15 + 12 * hasard(Math.round(r.x), Math.round(r.z));
      suivant = r.a + l;
      const recul = r.w + 27;
      poser(r.x + r.nx * recul, r.z + r.nz * recul, r.nz, -r.nx, l, 15);
    }
  }
  // Pâtés de maisons plus loin : quatre immeubles autour d'une cour, l'orientation change tous les 300 m.
  const pas = 58;
  const xs = rail.map((p) => p[0] ?? 0);
  const zs = rail.map((p) => p[2] ?? 0);
  const [x0, x1, z0, z1] = [xs.reduce((a, b) => Math.min(a, b)) - conf.a, xs.reduce((a, b) => Math.max(a, b)) + conf.a, zs.reduce((a, b) => Math.min(a, b)) - conf.a, zs.reduce((a, b) => Math.max(a, b)) + conf.a];
  for (let gx = x0; gx < x1; gx += pas)
    for (let gz = z0; gz < z1; gz += pas) {
      const g = hasard(Math.floor(gx / 300) + 11, Math.floor(gz / 300) + 7) * 1.4;
      const [c, s] = [Math.cos(g), Math.sin(g)];
      for (const [a, b, l, p] of [[0, -17, 46, 13], [0, 17, 46, 13], [-17, 0, 13, 20], [17, 0, 13, 20]]) poser(gx + c * (a ?? 0) - s * (b ?? 0), gz + s * (a ?? 0) + c * (b ?? 0), c, s, l ?? 0, p ?? 0);
    }
  return out;
}
