// @ts-check
// Reprise d'une coque du modèle d'origine : normales recalculées et découpe en panneaux, sans en changer la forme.

import { BufferAttribute, BufferGeometry } from 'three';

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Face} Face */
/** @typedef {{ p: number[], n: number[] }} Coin position et normale d'un sommet */
/** @typedef {[Coin, Coin, Coin]} Tri */
/** @typedef {[number, number, number, number]} Plan a·x + b·y + c·z = d */

const v = (/** @type {number[]} */ a, /** @type {number} */ i) => /** @type {number} */ (a[i]);

/**
 * Triangles d'une coque, à l'échelle `s`, normales pondérées par la surface sous l'angle de pli : un grand panneau
 * reste plat jusqu'à son bord, l'arrondi seul porte le dégradé (le modèle léger se lit lisse, sans éventail d'ombres).
 * @param {Parts} parts @param {number} s @param {number} pli degrés @returns {Tri[]}
 */
export function triangles(parts, s, pli) {
  const cosinus = Math.cos((pli * Math.PI) / 180);
  /** @type {{ sommets: number[][], cles: string[], n: number[], aire: number }[]} */
  const faces = [];
  /** @type {Map<string, typeof faces>} */
  const autour = new Map();
  for (const { geometry } of parts) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 3) {
      const sommets = [i, i + 1, i + 2].map((j) => [p.getX(j) * s, p.getY(j) * s, p.getZ(j) * s]);
      const [a, b, c] = /** @type {[number[], number[], number[]]} */ (sommets);
      const [e, f] = [b, c].map((q) => q.map((x, k) => x - v(a, k)));
      const n = [0, 1, 2].map((k) => v(e ?? [], (k + 1) % 3) * v(f ?? [], (k + 2) % 3) - v(e ?? [], (k + 2) % 3) * v(f ?? [], (k + 1) % 3));
      const aire = Math.hypot(...n);
      if (aire < 1e-10) continue;
      const face = { sommets, cles: sommets.map((q) => q.map((x) => Math.round(x * 5e3)).join()), n: n.map((x) => x / aire), aire };
      faces.push(face);
      for (const cle of face.cles) autour.set(cle, [...(autour.get(cle) ?? []), face]);
    }
  }
  return faces.map(
    (face) =>
      /** @type {Tri} */ (
        face.sommets.map((p, i) => {
          const somme = [0, 0, 0];
          for (const f of autour.get(face.cles[i] ?? '') ?? []) {
            if (f.n.reduce((t, x, k) => t + x * v(face.n, k), 0) < cosinus) continue;
            for (const k of [0, 1, 2]) somme[k] = v(somme, k) + v(f.n, k) * f.aire;
          }
          const l = Math.hypot(...somme) || 1;
          return { p, n: somme.map((x) => x / l) };
        })
      ),
  );
}

/** Triangles d'une pièce déjà modelée, normales gardées. @param {Parts} parts @returns {Tri[]} */
export function relire(parts) {
  return parts.flatMap(({ geometry }) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    const coin = (/** @type {number} */ i) => /** @type {Coin} */ ({ p: [p.getX(i), p.getY(i), p.getZ(i)], n: [n.getX(i), n.getY(i), n.getZ(i)] });
    return Array.from({ length: p.count / 3 }, (_, i) => /** @type {Tri} */ ([coin(3 * i), coin(3 * i + 1), coin(3 * i + 2)]));
  });
}

/** Coupe les triangles par des plans : un joint ou un bord de panneau tombe juste, sans marche d'escalier. @param {Tri[]} tris @param {Plan[]} plans @returns {Tri[]} */
export function couper(tris, plans) {
  let reste = tris;
  for (const [a, b, c, d] of plans) {
    /** @type {Tri[]} */
    const suite = [];
    for (const tri of reste) {
      const h = tri.map(({ p }) => a * v(p, 0) + b * v(p, 1) + c * v(p, 2) - d);
      if (h.every((x) => x > -1e-6) || h.every((x) => x < 1e-6)) {
        suite.push(tri);
        continue;
      }
      for (const cote of [1, -1]) {
        /** @type {Coin[]} */
        const poly = [];
        tri.forEach((q, i) => {
          const j = (i + 1) % 3;
          const [hi, hj] = [v(h, i) * cote, v(h, j) * cote];
          if (hi >= 0) poly.push(q);
          if (hi * hj < 0) {
            const t = hi / (hi - hj);
            const r = /** @type {Coin} */ (tri[j]);
            const mix = (/** @type {number[]} */ x, /** @type {number[]} */ y) => x.map((z, k) => z + (v(y, k) - z) * t);
            poly.push({ p: mix(q.p, r.p), n: mix(q.n, r.n) });
          }
        });
        for (let i = 2; i < poly.length; i += 1) suite.push(/** @type {Tri} */ ([poly[0], poly[i - 1], poly[i]]));
      }
    }
    reste = suite;
  }
  return reste;
}

/** Range les triangles par matière ; `choisir` rend un rôle, ou `null` pour ôter le triangle. @param {Kit} k @param {Tri[]} tris @param {(f: Face) => string | null} choisir @returns {Parts} */
export function ranger(k, tris, choisir) {
  const g = new BufferGeometry();
  for (const [nom, cle] of /** @type {const} */ ([['position', 'p'], ['normal', 'n']])) g.setAttribute(nom, new BufferAttribute(Float32Array.from(tris.flatMap((t) => t.flatMap((q) => q[cle]))), 3));
  return k.splitByMaterial(g, (_, f) => choisir(f) ?? 'vide').filter((p) => p.material !== 'vide');
}

/**
 * Fenêtre d'un capot vitré, coins abattus : ses plans de coupe, ce qui est dedans, et son jonc chromé posé à la hauteur `y`.
 * @param {Kit} k @param {{ x0: number, x1: number, z: number, coin: number }} cotes @param {(x: number, z: number) => number} y
 */
export function fenetre(k, { x0, x1, z, coin }, y) {
  const milieu = (x0 + x1) / 2;
  const coupe = Math.SQRT1_2 * ((x1 - x0) / 2 + z - coin);
  /** @type {Plan[]} */
  const plans = [[1, 0, 0, x0], [1, 0, 0, x1], [0, 0, 1, z], [0, 0, 1, -z]];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) plans.push([sx * Math.SQRT1_2, 0, sz * Math.SQRT1_2, coupe + sx * milieu * Math.SQRT1_2]);
  const dedans = (/** @type {Face} */ f) => f.x > x0 && f.x < x1 && Math.abs(f.z) < z && Math.SQRT1_2 * (Math.abs(f.x - milieu) + Math.abs(f.z)) < coupe;
  /** @typedef {[number, number]} P2 */
  /** @type {P2[]} */
  const quart = [[x1, 0], [x1, z - coin - 0.02], [x1 - 0.006, z - coin + 0.006], [x1 - coin + 0.006, z - 0.006], [x1 - coin - 0.02, z], [milieu, z]];
  const demi = [...quart, ...quart.slice(0, -1).reverse().map(([x, w]) => /** @type {P2} */ ([2 * milieu - x, w]))];
  const tour = [...demi, ...demi.slice(1, -1).reverse().map(([x, w]) => /** @type {P2} */ ([x, -w]))];
  const jonc = k.tube(tour.map(([x, w]) => /** @type {[number, number, number]} */ ([x, y(x, w), w])), { material: 'chrome', radius: 0.0055, closed: true, segments: 88, radial: 6 });
  return { plans, dedans, jonc };
}
