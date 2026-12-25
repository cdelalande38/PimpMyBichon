// @ts-check
// Fleuve élargi jusqu'à la promenade : le contour d'eau d'OpenStreetMap laisse parfois une bande de terre nue
// devant le mur de quai, et la route n'en voit plus l'eau. carte.json, « quais.rive » et « quais.pointes ».
// Et le reflet, dans ce fleuve, des façades qui le bordent.
import { Color } from 'three';
import { aire, dansPolygone, simplifier } from './geom2d.mjs';

const PAS = 6;
const AVANCE = 16;

/**
 * Avance le contour vers la terre jusqu'à `rive` mètres du trottoir, là où la route longe l'eau.
 * @param {number[][]} an contour de l'eau @param {(x: number, z: number) => number} libre distance au trottoir (Infinity : loin de la route)
 * @param {number} rive @param {number[][]} [pointes] [x, z, rayon] où la rive reste celle de la donnée
 */
export function avancerRives(an, libre, rive, pointes = []) {
  /** @type {number[][]} */
  const p = [];
  an.forEach(([x = 0, z = 0], i) => {
    const [u = 0, v = 0] = an[(i + 1) % an.length] ?? [];
    const n = Math.max(1, Math.round(Math.hypot(u - x, v - z) / PAS));
    for (let j = 0; j < n; j += 1) p.push([x + ((u - x) * j) / n, z + ((v - z) * j) / n]);
  });
  const N = p.length;
  const sens = aire(an) > 0 ? 1 : -1;
  const n = p.map((_, i) => {
    const [[ax = 0, az = 0], [bx = 0, bz = 0]] = [p[(i + N - 2) % N] ?? [], p[(i + 2) % N] ?? []];
    const L = Math.hypot(bx - ax, bz - az) || 1;
    return [((bz - az) / L) * sens, (-(bx - ax) / L) * sens];
  });
  const brut = p.map(([x = 0, z = 0], i) => {
    if (libre(x, z) === Infinity || pointes.some(([u = 0, v = 0, r = 0]) => Math.hypot(x - u, z - v) < r)) return 0;
    let t = 0;
    while (t < AVANCE && libre(x + (n[i]?.[0] ?? 0) * (t + 1), z + (n[i]?.[1] ?? 0) * (t + 1)) >= rive) t += 1;
    return t;
  });
  // Jamais plus loin que ses voisins ne le permettent, puis adouci : pas de dent dans le mur.
  const autour = (/** @type {number[]} */ l, /** @type {number} */ i) => [-3, -2, -1, 0, 1, 2, 3].map((k) => l[(i + k + N) % N] ?? 0);
  const min = brut.map((_, i) => Math.min(...autour(brut, i)));
  const l = p.map(([x = 0, z = 0], i) => {
    const t = autour(min, i).reduce((s, v) => s + v, 0) / 7;
    return [x + (n[i]?.[0] ?? 0) * t, z + (n[i]?.[1] ?? 0) * t];
  });
  // Les points d'un bord droit ne servent plus.
  return simplifier(l, 0.15);
}

/** Enduits « ocre », mêmes nombres et même tirage que src/drive/scene/pierre.ts (couleurs linéaires). */
const ENDUITS = [[0.58, 0.32, 0.12], [0.62, 0.3, 0.19], [0.66, 0.44, 0.18], [0.46, 0.18, 0.1], [0.66, 0.38, 0.2], [0.64, 0.5, 0.35]];
/** Une traînée tous les 6 m de façade : leurs bords fondus se rejoignent sur l'eau. */
const PAS_FACADE = 6;
const VERS_EAU = 45;

/**
 * Façades éclairées du bord de l'eau : des traînées de leur couleur, là où rien ne les sépare du fleuve.
 * @param {Array<{ an: number[][], y: number, h: number, graine: number }>} immeubles contours trigonométriques
 * @param {(x: number, z: number) => boolean} eau
 * @param {(x: number, z: number, y: number, teinte: string) => void} reflet
 */
export function refleterFacades(immeubles, eau, reflet) {
  const c = new Color();
  for (const im of immeubles) {
    const [r = 0, v = 0, b = 0] = ENDUITS[Math.floor(((im.graine * 7.3) % 1) * 6)] ?? [];
    // La lumière chaude des projecteurs (pierre.ts, « feu »), plus douce que celle des lanternes.
    const k = 0.8 + 0.35 * im.graine;
    const teinte = `#${c.setRGB(r * k, v * k * 0.72, b * k * 0.46).getHexString()}`;
    im.an.forEach(([x0 = 0, z0 = 0], i) => {
      const [x1 = 0, z1 = 0] = im.an[(i + 1) % im.an.length] ?? [];
      const L = Math.hypot(x1 - x0, z1 - z0);
      if (L < 3) return;
      const n = Math.max(1, Math.round(L / PAS_FACADE));
      for (let j = 0; j < n; j += 1) {
        const t = (j + 0.5) / n;
        const [x, z] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
        for (let d = 1; d < VERS_EAU; d += 2) {
          const [px, pz] = [x + ((z1 - z0) / L) * d, z - ((x1 - x0) / L) * d];
          if (immeubles.some((a) => dansPolygone(px, pz, [a.an]))) break;
          if (!eau(px, pz)) continue;
          reflet(x, z, im.y + im.h * 0.6, teinte);
          break;
        }
      }
    });
  }
}
