// @ts-check
// Village de montagne (carte.json, « bati »: « montagne ») : chaque emprise de la donnée devient une maison de pays à deux
// pans raides, faîtage dans le sens de la longueur, débord de toit, cheminée et parfois pignon en escalier ; une grange a sa
// grande porte, une église son clocher. Les pans que la route ne peut pas voir ne sont pas écrits. Le dessin des murs et
// des toits est dans src/drive/scene/montagne.ts, qui relit `codePan`. Testé par tests/unit/cartes-montagne.test.ts.

import { ShapeUtils, Vector2 } from 'three';
import { GENRES, piedCode } from './genres.mjs';
import { dansPolygone } from './geom2d.mjs';

/** Pans : ce que le nuanceur y dessine. */
export const PANS = /** @type {const} */ ({ nu: 0, maison: 1, grange: 2, pignon: 3, clocher: 4, commerce: 5, cote: 6 });
/** Couvertures. */
export const COUVERTURES = /** @type {const} */ ({ ardoise: 0, tuile: 1, tole: 2 });

/**
 * Un pan décrit par un entier exact en flottant simple : nature, longueur (dm), pied sous le plancher (dm), graine.
 * @param {number} type @param {number} longueur m @param {number} sous m @param {number} lot 0 à 1
 */
export const codePan = (type, longueur, sous, lot) =>
  type * 2 ** 21 + Math.min(511, Math.max(0, Math.round(longueur * 10))) * 4096 + Math.min(63, Math.max(0, Math.round(sous * 10))) * 64 + Math.min(63, Math.floor(lot * 64));

/** @typedef {{ mur: import('./maillage.mjs').Assembleur, toit: import('./maillage.mjs').Assembleur }} Mailles */
/** @typedef {(x: number, y: number, z: number, nx: number, ny: number, nz: number) => boolean} Vu un pan en ce point, de cette normale, se voit-il de la route ? */

/** Tous les tournants dans le même sens. @param {number[][]} l */
const convexe = (l) => l.every((b, i) => {
  const [a = [], c = []] = [l[(i + l.length - 1) % l.length], l[(i + 1) % l.length]];
  return ((b[0] ?? 0) - (a[0] ?? 0)) * ((c[1] ?? 0) - (b[1] ?? 0)) - ((b[1] ?? 0) - (a[1] ?? 0)) * ((c[0] ?? 0) - (b[0] ?? 0)) > -1e-6;
});

/** Polygone convexe rogné du côté `c`·v ≥ 0. @param {number[][]} poly @param {(q: number[]) => number} v @param {number} c */
function moitie(poly, v, c) {
  const out = [];
  for (let i = 0; i < poly.length; i += 1) {
    const [a = [], b = []] = [poly[i], poly[(i + 1) % poly.length]];
    const [va, vb] = [c * v(a), c * v(b)];
    if (va >= 0) out.push(a);
    if (va > 1e-6 !== vb > 1e-6 && Math.abs(va - vb) > 1e-6 && va * vb < 0) out.push(a.map((q, k) => q + ((b[k] ?? 0) - q) * (va / (va - vb))));
  }
  return out;
}

/** Contour agrandi de `d` mètres, angles compris. @param {number[][]} an trigonométrique (aire positive) @param {number} d */
function agrandi(an, d) {
  const n = an.map((a, i) => {
    const b = an[(i + 1) % an.length] ?? a;
    const L = Math.hypot((b[0] ?? 0) - (a[0] ?? 0), (b[1] ?? 0) - (a[1] ?? 0)) || 1;
    return [((b[1] ?? 0) - (a[1] ?? 0)) / L, -((b[0] ?? 0) - (a[0] ?? 0)) / L];
  });
  return an.map((a, i) => {
    const [p = [], q = []] = [n[(i + an.length - 1) % an.length], n[i]];
    const k = d / Math.max(0.4, 1 + (p[0] ?? 0) * (q[0] ?? 0) + (p[1] ?? 0) * (q[1] ?? 0));
    return [(a[0] ?? 0) + ((p[0] ?? 0) + (q[0] ?? 0)) * k, (a[1] ?? 0) + ((p[1] ?? 0) + (q[1] ?? 0)) * k];
  });
}

/**
 * Une maison, une grange ou une nef sur un contour quelconque.
 * @param {Mailles} m
 * @param {number[][]} an contour trigonométrique (aire positive)
 * @param {ReturnType<typeof import('./bungalows.mjs').rectangleDe>} r son rectangle : le faîtage suit le grand côté
 * @param {{ plancher: number, niveau?: (a: number[], b: number[]) => number, bas: number, egout: number, pente: number, genre: number, lot: number, couverture: number, pan: (i: number, longueur: number) => number, vu: Vu, pres: boolean, cheminee?: boolean, redents?: boolean }} o
 *   `niveau` : plancher du mur a → b, `plancher` par défaut ; `egout` : haut des murs sous le toit ; `pres` : débords, rives et cheminée dessinés ; `pan` : nature du mur i
 */
export function maisonDePays({ mur, toit }, an, r, { plancher, niveau = () => plancher, bas, egout, pente, genre, lot, couverture, pan, vu, pres, cheminee, redents }) {
  /** Écart au faîtage. @param {number[]} q */
  const V = (q) => -((q[0] ?? 0) - r.x) * r.uz + ((q[1] ?? 0) - r.z) * r.ux;
  const haut = (/** @type {number[]} */ q) => egout + pente * (r.p - Math.abs(V(q)));
  const faite = egout + pente * r.p;
  const pied = piedCode(bas, genre);
  const piedPignon = piedCode(egout - 0.2, genre);
  /** Face d'un mur. @param {number[][]} l [x, y, z, u] vue de dehors, du pied gauche vers le haut @param {number} code */
  const face = (l, code) => {
    const s = l.map(([x = 0, y = 0, z = 0, u = 0]) => mur.sommetUV(x, y, z, u, code));
    for (let k = 1; k + 1 < s.length; k += 1) mur.tri(s[0] ?? 0, s[k] ?? 0, s[k + 1] ?? 0);
  };
  /** Le point du bord a → b qui passe sous le faîtage, ou null. @param {number[]} a @param {number[]} b */
  const milieu = (a, b) => {
    const [va, vb] = [V(a), V(b)];
    return va * vb < -0.01 ? a.map((q, k) => q + ((b[k] ?? 0) - q) * (va / (va - vb))) : null;
  };
  an.forEach((a, i) => {
    const b = an[(i + 1) % an.length] ?? a;
    const [ax = 0, az = 0] = a;
    const [bx = 0, bz = 0] = b;
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 0.05) return;
    const [nx, nz] = [(bz - az) / L, -(bx - ax) / L];
    if (!vu((ax + bx) / 2, egout, (az + bz) / 2, nx, 0, nz)) return;
    face([[ax, pied, az, 0], [ax, egout, az, 0], [bx, egout, bz, L], [bx, pied, bz, L]], codePan(pan(i, L), L, niveau(a, b) - pied, lot));
    const c = milieu(a, b);
    const [ha, hb] = [haut(a), haut(b)];
    if (Math.max(ha, hb, c ? faite : 0) < egout + 0.1) return;
    const lc = c ? Math.hypot((c[0] ?? 0) - ax, (c[1] ?? 0) - az) : 0;
    face([[ax, piedPignon, az, 0], ...(ha > egout + 0.02 ? [[ax, ha, az, 0]] : []), ...(c ? [[c[0] ?? 0, faite, c[1] ?? 0, lc]] : []), ...(hb > egout + 0.02 ? [[bx, hb, bz, L]] : []), [bx, piedPignon, bz, L]], codePan(c ? PANS.pignon : PANS.nu, L, 0, lot));
    if (!redents || !c || L < 4) return;
    // Pignon en escalier : trois marches de pierre de chaque côté, plus hautes que le toit.
    const nu = codePan(PANS.nu, L, 0, lot);
    const marches = 3;
    for (const [q, h] of /** @type {Array<[number[], number]>} */ ([[a, ha], [b, hb]])) {
      const sens = q === a ? 1 : -1;
      for (let k = 0; k < marches; k += 1) {
        const P = (/** @type {number} */ t, /** @type {number} */ d) => [(q[0] ?? 0) + ((c[0] ?? 0) - (q[0] ?? 0)) * t + nx * d, (q[1] ?? 0) + ((c[1] ?? 0) - (q[1] ?? 0)) * t + nz * d];
        const [t0, t1] = [k / marches, (k + 1) / marches];
        const y0 = piedCode(h + (faite - h) * t0 - 0.5, genre);
        const y1 = h + (faite - h) * t1 + 0.35;
        const [e0 = [], e1 = [], i0 = [], i1 = []] = [P(t0, 0.06), P(t1, 0.06), P(t0, -0.36), P(t1, -0.36)];
        const q4 = [[e0, e1], [i1, i0], [i0, e0]].map(([g = [], d = []]) => [[g[0] ?? 0, y0, g[1] ?? 0], [g[0] ?? 0, y1, g[1] ?? 0], [d[0] ?? 0, y1, d[1] ?? 0], [d[0] ?? 0, y0, d[1] ?? 0]]);
        q4.push([[e0[0] ?? 0, y1, e0[1] ?? 0], [i0[0] ?? 0, y1, i0[1] ?? 0], [i1[0] ?? 0, y1, i1[1] ?? 0], [e1[0] ?? 0, y1, e1[1] ?? 0]]);
        for (const f of q4) face(sens > 0 ? f : f.reverse(), nu);
      }
    }
  });
  // Toit : le contour débordant, coupé au faîtage ; chaque moitié est plane.
  const bord = agrandi(an, redents ? 0.12 : 0.55);
  const style = codePan(couverture, 0, 0, lot);
  /** @param {number[][]} l [x, y, z] vu de dehors */
  const couvrir = (l) => {
    const s = l.map(([x = 0, y = 0, z = 0]) => toit.sommetUV(x, y, z, 0, style));
    for (let k = 1; k + 1 < s.length; k += 1) toit.tri(s[0] ?? 0, s[k] ?? 0, s[k + 1] ?? 0);
  };
  const morceaux = convexe(bord) ? [bord] : ShapeUtils.triangulateShape(bord.map((q) => new Vector2(q[0], q[1])), []).map((t) => t.map((k) => bord[k ?? 0] ?? []));
  for (const c of [-1, 1]) {
    const n = Math.hypot(1, pente);
    const N = [(-r.uz * c * pente) / n, 1 / n, (r.ux * c * pente) / n];
    if (!vu(r.x, faite, r.z, N[0] ?? 0, N[1] ?? 0, N[2] ?? 0)) continue;
    for (const t of morceaux) {
      const h = moitie(t, V, c);
      if (h.length < 3) continue;
      let s = 0;
      h.forEach((q, i) => { const w = h[(i + 1) % h.length] ?? q; s += (q[0] ?? 0) * (w[1] ?? 0) - (w[0] ?? 0) * (q[1] ?? 0); });
      if (Math.abs(s) < 0.02) continue;
      // Vu d'en haut (X à droite, Z vers le bas), la face visible du dessus tourne à l'envers de l'aire.
      couvrir((s > 0 ? [...h].reverse() : h).map((q) => [q[0] ?? 0, haut(q), q[1] ?? 0]));
    }
  }
  if (!pres) return;
  // Rive de toit et dessous du débord, vus d'en bas.
  an.forEach((a, i) => {
    const j = (i + 1) % an.length;
    const [b = a, A = a, B = a] = [an[j], bord[i], bord[j]];
    const L = Math.hypot((b[0] ?? 0) - (a[0] ?? 0), (b[1] ?? 0) - (a[1] ?? 0));
    if (L < 0.8 || !vu(((a[0] ?? 0) + (b[0] ?? 0)) / 2, egout, ((a[1] ?? 0) + (b[1] ?? 0)) / 2, ((b[1] ?? 0) - (a[1] ?? 0)) / L, 0, -((b[0] ?? 0) - (a[0] ?? 0)) / L)) return;
    const [c, C] = [milieu(a, b), milieu(A, B)];
    for (const [p, q, P, Q] of c && C ? [[a, c, A, C], [c, b, C, B]] : [[a, b, A, B]]) {
      if (!p || !q || !P || !Q) continue;
      const E = (/** @type {number[]} */ w, /** @type {number} */ d) => [w[0] ?? 0, haut(w) - d, w[1] ?? 0];
      couvrir([E(P, 0.2), E(P, 0), E(Q, 0), E(Q, 0.2)]);
      if (!redents) couvrir([E(p, 0.2), E(P, 0.2), E(Q, 0.2), E(q, 0.2)]);
    }
  });
  if (!cheminee) return;
  const cote = lot < 0.5 ? 1 : -1;
  const [u, v] = [r.l * 0.5 * cote, r.p * 0.28];
  const P = (/** @type {number} */ du, /** @type {number} */ dv) => [r.x + r.ux * (u + du) - r.uz * (v + dv), r.z + r.uz * (u + du) + r.ux * (v + dv)];
  const [y0, y1] = [piedCode(haut(P(0, 0.3)) - 0.3, genre), faite + 0.75];
  const coins = [P(-0.42, -0.3), P(0.42, -0.3), P(0.42, 0.3), P(-0.42, 0.3)];
  const nu = codePan(PANS.nu, 0.8, 0, lot);
  coins.forEach((g, i) => { const d = coins[(i + 1) % 4] ?? g; face([[g[0] ?? 0, y0, g[1] ?? 0], [g[0] ?? 0, y1, g[1] ?? 0], [d[0] ?? 0, y1, d[1] ?? 0], [d[0] ?? 0, y0, d[1] ?? 0]], nu); });
  face([...coins].reverse().map((q) => [q[0] ?? 0, y1, q[1] ?? 0]), nu);
}

/**
 * Clocher carré à flèche d'ardoise, au bout de la nef qui regarde la route.
 * @param {Mailles} m @param {ReturnType<typeof import('./bungalows.mjs').rectangleDe>} r nef
 * @param {{ bas: number, plancher: number, egout: number, lot: number, bout: number }} o `bout` : +1 ou −1 le long du faîtage
 */
export function clocher({ mur, toit }, r, { bas, plancher, egout, lot, bout }) {
  const c = Math.min(2.3, Math.max(1.5, r.p * 0.5));
  const P = (/** @type {number} */ du, /** @type {number} */ dv) => [r.x + r.ux * (bout * (r.l - c * 0.35) + du) - r.uz * dv, r.z + r.uz * (bout * (r.l - c * 0.35) + du) + r.ux * dv];
  const haut = egout + Math.max(6.5, r.p * 1.25);
  const pied = piedCode(bas, GENRES.edifice);
  const code = codePan(PANS.clocher, 2 * c, plancher - pied, lot);
  const carre = (/** @type {number} */ d) => [P(-d, -d), P(d, -d), P(d, d), P(-d, d)];
  const [murs, rive] = [carre(c), carre(c + 0.3)];
  const pointe = [...P(0, 0)];
  const ardoise = codePan(COUVERTURES.ardoise, 0, 0, lot);
  for (let i = 0; i < 4; i += 1) {
    const j = (i + 1) % 4;
    const [g = [], d = [], G = [], D = []] = [murs[i], murs[j], rive[i], rive[j]];
    const s = [[g, pied, 0], [g, haut, 0], [d, haut, 2 * c], [d, pied, 2 * c]].map(([q, y, u]) => mur.sommetUV(/** @type {number[]} */ (q)[0] ?? 0, /** @type {number} */ (y), /** @type {number[]} */ (q)[1] ?? 0, /** @type {number} */ (u), code));
    mur.quad(s[0] ?? 0, s[1] ?? 0, s[2] ?? 0, s[3] ?? 0);
    const t = [[G, haut - 0.15], [pointe, haut + c * 3.1], [D, haut - 0.15]].map(([q, y]) => toit.sommetUV(/** @type {number[]} */ (q)[0] ?? 0, /** @type {number} */ (y), /** @type {number[]} */ (q)[1] ?? 0, 0, ardoise));
    toit.tri(t[0] ?? 0, t[1] ?? 0, t[2] ?? 0);
  }
}

/**
 * Routes voisines d'un versant : le ruban plat de la donnée y coupe le terrain dessiné et n'en laisse que des éclats d'enrobé.
 * Un pas est gardé s'il tient à plat (dévers et pente sous 30 %) sur ce terrain, dans une suite d'au moins `suite` pas.
 * @param {import('./maillage.mjs').Assembleur | undefined} vo quadrilatères successifs de « voie » @param {(x: number, z: number) => number} sol terrain dessiné, non fini hors de lui
 */
export function epurerVoies(vo, sol, suite = 5) {
  if (!vo) return;
  const P = (/** @type {number} */ k) => [0, 1, 2].map((q) => vo.pos[k * 3 + q] ?? 0);
  /** Pas gardés, par suites qui se touchent. @type {number[][][]} */
  const suites = [[]];
  for (let t = 0, fin = -1; t < vo.idx.length; t += 6) {
    const [a = 0, b = 0, c = 0, , , d = 0] = vo.idx.slice(t, t + 6);
    const q = [a, b, c, d].map(P);
    const pente = (/** @type {number[]} */ [x = 0, y = 0, z = 0] = [], /** @type {number[]} */ [X = 0, Y = 0, Z = 0] = []) => Math.abs(Y - y) / (Math.hypot(X - x, Z - z) || 1);
    const [m, n] = [[q[0], q[1]], [q[3], q[2]]].map(([u = [], v = []]) => u.map((x, i) => (x + (v[i] ?? 0)) / 2));
    const tient = pente(q[0], q[1]) < 0.3 && pente(q[3], q[2]) < 0.3 && pente(m, n) < 0.3
      && [...q, m ?? [], n ?? [], (m ?? []).map((x, i) => (x + (n?.[i] ?? 0)) / 2)].every(([x = 0, y = 0, z = 0]) => Math.abs(y - 0.12 - sol(x, z)) < 0.45);
    if (tient && a === fin) suites.at(-1)?.push([a, b, c, d]);
    else suites.push(tient ? [[a, b, c, d]] : []);
    fin = tient ? d : -1;
  }
  const [pos, idx] = [vo.pos, vo.idx];
  vo.pos = [];
  vo.idx = [];
  for (const l of suites) {
    if (l.length < suite) continue;
    // Le ruban repose sur le terrain dessiné, qui ne le perce plus.
    const pose = (/** @type {number} */ k) => { const [x = 0, y = 0, z = 0] = [0, 1, 2].map((q) => pos[k * 3 + q] ?? 0); return vo.sommet(x, Math.max(y, sol(x, z) + 0.12), z); };
    let [g, h] = [pose(l[0]?.[0] ?? 0), pose(l[0]?.[1] ?? 0)];
    for (const [, , c = 0, d = 0] of l) { const [C, D] = [pose(c), pose(d)]; vo.quad(g, h, C, D); [g, h] = [D, C]; }
  }
  return { avant: idx.length / 6, apres: vo.idx.length / 6 };
}

/** Portée de la grève autour d'un lac, m. */
const GREVE = 14;

/**
 * Hauteur de chaque sommet du terrain au-dessus du lac qu'il borde (uv.y) : 1 à 3 m sous l'eau, 0,5 au ras, 0 à 3 m au-dessus
 * ou à plus de GREVE mètres du bord ; maillage.mjs l'écrit au 1/64. Rien n'est écrit loin des lacs.
 * @param {import('./maillage.mjs').Assembleur | undefined} te @param {Array<{ y: number, anneaux: number[][][], b: number[] }>} lacs
 */
export function marquerRives(te, lacs) {
  if (!te) return;
  const n = te.pos.length / 3;
  for (let i = 0; i < n; i += 1) {
    const [x, z] = [te.pos[i * 3] ?? 0, te.pos[i * 3 + 2] ?? 0];
    let d = GREVE;
    let eau = 0;
    for (const l of lacs) {
      const [x0 = 0, z0 = 0, x1 = 0, z1 = 0] = l.b;
      if (x < x0 - GREVE || x > x1 + GREVE || z < z0 - GREVE || z > z1 + GREVE) continue;
      const avant = d;
      if (dansPolygone(x, z, l.anneaux)) d = 0;
      else
        for (const an of l.anneaux)
          an.forEach(([ax = 0, az = 0], k) => {
            const [bx = 0, bz = 0] = an[(k + 1) % an.length] ?? [];
            const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
            d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)));
          });
      if (d < avant) eau = l.y;
    }
    if (d >= GREVE) continue;
    te.uv ??= Array(n * 2).fill(0);
    te.uv[i * 2 + 1] = Math.max(0, Math.min(1, (3 - (te.pos[i * 3 + 1] ?? 0) + eau) / 6));
  }
}

/**
 * Abords d'une route de montagne (carte.json, « abords ») : ligne électrique sur poteaux de bois, clôtures des prés, bornes,
 * panneaux avant les virages serrés, murs de soutènement au pied des versants, et la rive des lacs (roseaux, rochers,
 * ponton, barques). Tout se pose sur le terrain dessiné, au-delà de l'accotement ; une place prise n'est pas remplie.
 * @param {{ poteaux?: { pas: number, ecart: number }, clotures?: { ecart: number, part: number }, bornes?: { pas: number }, virages?: { rayon: number }, soutenements?: number[][], rives?: { portee: number, pontons: number } }} conf
 * @param {{
 *   longueur: number,
 *   profil: (s: number) => { p: number[], n: number[], hw: number, e: number, y: number, ye: number, urban: boolean, ground: string, rayon: number, sens: number },
 *   hauteur: (x: number, z: number) => number,
 *   libre: (x: number, z: number, r: number) => boolean,
 *   lacs: Array<{ y: number, anneaux: number[][][] }>,
 *   distance: (x: number, z: number, portee: number) => { d: number, s: number },
 *   poser: (nature: string, s: number, x: number, y: number, z: number, echelle: number, cap: number) => void,
 *   mur: (s: number) => import('./maillage.mjs').Assembleur,
 *   memeTroncon: (s: number, t: number) => boolean,
 *   hasard: (a: number, b: number) => number,
 *   voit: (s: number, x: number, y: number, z: number) => number,
 * }} o `voit` : de combien de places de la poursuite, avant l'abscisse s, ce point se voit-il ? `hauteur` : terrain dessiné seul, NaN sous une route, un toit ou hors du terrain ; `sens` : +1, le virage tourne à droite
 */
export function poserAbords(conf, { longueur, profil, hauteur, libre, lacs, distance, poser, mur, memeTroncon, hasard, voit }) {
  const bilan = { poteaux: 0, clotures: 0, bornes: 0, virages: 0, soutenements: 0, roseaux: 0, roches: 0, pontons: 0 };
  /** @param {ReturnType<typeof profil>} q @param {number} cote @param {number} ecart */
  const point = (q, cote, ecart) => [(q.p[0] ?? 0) + (q.n[0] ?? 0) * cote * (q.e + ecart), (q.p[2] ?? 0) + (q.n[1] ?? 0) * cote * (q.e + ecart)];
  /** Sol dessiné, ou NaN si la place est prise. @param {number} x @param {number} z @param {number} r */
  const pied = (x, z, r) => (libre(x, z, r) ? hauteur(x, z) : NaN);
  /** Cap d'un objet dont l'axe Z suit la route. @param {ReturnType<typeof profil>} q */
  const long = (q) => Math.atan2(q.n[1] ?? 0, -(q.n[0] ?? 0));
  if (conf.poteaux)
    for (let s = 20, avant = -1; s < longueur - 20; s += conf.poteaux.pas) {
      const q = profil(s);
      // La ligne change de côté tous les kilomètres et demi, et s'arrête à l'entrée des bourgs.
      const cote = hasard(Math.floor(s / 1500), 77) < 0.5 ? -1 : 1;
      if (q.ground !== 'sol' || q.urban) continue;
      for (const ecart of [conf.poteaux.ecart, conf.poteaux.ecart + 1.6, conf.poteaux.ecart + 3.4]) {
        const [x = 0, z = 0] = point(q, cote, ecart);
        const y = pied(x, z, 0.8);
        if (!Number.isFinite(y) || Math.abs(y - q.ye) > 4) continue;
        // Le premier poteau d'un tronçon est répété au bout du précédent : la ligne ne s'y coupe pas.
        if (avant >= 0 && !memeTroncon(avant, s)) poser('poteaubois', avant, x, y, z, 1, long(q));
        poser('poteaubois', s, x, y, z, 1, long(q));
        avant = s;
        bilan.poteaux += 1;
        break;
      }
    }
  if (conf.clotures)
    for (const cote of [-1, 1])
      for (let s = 6; s < longueur - 6; s += 3.6) {
        const q = profil(s);
        if (q.ground !== 'sol' || q.urban || hasard(Math.floor(s / 110), 5 + cote) > conf.clotures.part) continue;
        const [x = 0, z = 0] = point(q, cote, conf.clotures.ecart);
        const y = pied(x, z, 0.4);
        const [X = 0, Z = 0] = point(q, cote, conf.clotures.ecart + 7);
        const pre = hauteur(X, Z);
        if (!Number.isFinite(y) || Math.abs(y - q.ye) > 1.7 || !(Math.abs(pre - y) < 2.4) || lacs.some((l) => pre < l.y + 0.3 && pre > l.y - 4)) continue;
        poser('cloture', s, x, y, z, 1, long(q));
        bilan.clotures += 1;
      }
  if (conf.bornes)
    for (let s = conf.bornes.pas; s < longueur; s += conf.bornes.pas) {
      const q = profil(s);
      const [x = 0, z = 0] = point(q, 1, 0.55);
      const y = q.ground === 'sol' ? hauteur(x, z) : NaN;
      if (!Number.isFinite(y)) continue;
      poser('borne', s, x, y, z, 1, Math.atan2(-(q.n[1] ?? 0) * -1, (q.n[0] ?? 0) * -1));
      bilan.bornes += 1;
    }
  if (conf.virages)
    for (let s = 90, dernier = -1e3; s < longueur - 10; s += 4) {
      if (profil(s).rayon > conf.virages.rayon || s - dernier < 260) { if (profil(s).rayon <= conf.virages.rayon) dernier = s; continue; }
      dernier = s;
      const q = profil(s - 85);
      if (q.ground !== 'sol' || q.urban) continue;
      const [x = 0, z = 0] = point(q, 1, 0.75);
      const y = pied(x, z, 0.3);
      if (!Number.isFinite(y)) continue;
      // Face à ceux qui arrivent : +Z contre le sens de la marche.
      poser('virage', s - 85, x, y, z, 1, Math.atan2(-(q.n[1] ?? 0), q.n[0] ?? 0));
      bilan.virages += 1;
    }
  // Murs de soutènement : là où le versant monte de plus de 2 m au ras de la route, sur 18 m au moins.
  for (const [de = 0, a = 0] of conf.soutenements ?? [])
    for (const cote of [-1, 1]) {
      const pas = 6;
      const monte = (/** @type {number} */ s) => {
        const q = profil(s);
        const [x = 0, z = 0] = point(q, cote, 4.6);
        const h = hauteur(x, z) - q.ye;
        return q.ground === 'sol' && !q.urban && h > 1.9 ? Math.min(2.5, 0.4 + 0.45 * h) : 0;
      };
      /** @type {number[]} */
      const h = [];
      for (let s = de; s <= a; s += pas) h.push(monte(s));
      h.forEach((_, i) => {
        const suite = [-2, -1, 0, 1, 2].map((k) => (h[i + k] ?? 0) > 0);
        if (!(h[i] ?? 0) || !(h[i + 1] ?? 0) || !((suite[0] && suite[1]) || suite[4] || (suite[1] && suite[3]))) return;
        const [s0, s1] = [de + i * pas, de + (i + 1) * pas];
        if (!memeTroncon(s0, s1)) return;
        const m = mur(s0);
        const [A, B] = [profil(s0), profil(s1)];
        // Hauteur commune aux deux travées qui se touchent : le faîte est continu. Abscisse en UV : les assises aussi, en courbe.
        const [ya, yb] = [A.ye + (h[i] ?? 0), B.ye + (h[i + 1] ?? 0)];
        const V = (/** @type {typeof A} */ q, /** @type {number} */ ecart, /** @type {number} */ y) => { const [x = 0, z = 0] = point(q, cote, ecart); return m.sommetUV(x, y, z, q === A ? s0 : s1, 0); };
        const f = [V(A, 0.6, piedCode(A.ye - 0.5, GENRES.muret)), V(A, 0.72, ya), V(B, 0.72, yb), V(B, 0.6, piedCode(B.ye - 0.5, GENRES.muret))];
        const g = [V(A, 0.72, ya), V(A, 1.2, ya), V(B, 1.2, yb), V(B, 0.72, yb)];
        for (const l of [f, g]) { if (cote < 0) l.reverse(); m.quad(l[0] ?? 0, l[1] ?? 0, l[2] ?? 0, l[3] ?? 0); }
        // Bout franc quand le mur s'arrête.
        for (const [q, y, fin] of /** @type {Array<[typeof A, number, boolean]>} */ ([[A, ya, !(h[i - 1] ?? 0)], [B, yb, !(h[i + 2] ?? 0)]])) {
          if (!fin) continue;
          const l = [V(q, 0.6, piedCode(q.ye - 0.5, GENRES.muret)), V(q, 1.2, piedCode(q.ye - 0.5, GENRES.muret)), V(q, 1.2, y), V(q, 0.72, y)];
          if ((q === A) !== cote > 0) l.reverse();
          m.quad(l[0] ?? 0, l[1] ?? 0, l[2] ?? 0, l[3] ?? 0);
        }
        bilan.soutenements += pas;
      });
    }
  if (conf.rives)
    for (const l of lacs) {
      const an = l.anneaux[0] ?? [];
      const sens = an.reduce((t, a, i) => { const b = an[(i + 1) % an.length] ?? a; return t + (a[0] ?? 0) * (b[1] ?? 0) - (b[0] ?? 0) * (a[1] ?? 0); }, 0) > 0 ? 1 : -1;
      /** Rivage dessiné : point où le terrain sort de l'eau, sa normale vers la terre. @type {Array<{ x: number, z: number, nx: number, nz: number, d: number, s: number, vue: number, large: number }>} */
      const rivage = [];
      an.forEach((a, i) => {
        const b = an[(i + 1) % an.length] ?? a;
        const L = Math.hypot((b[0] ?? 0) - (a[0] ?? 0), (b[1] ?? 0) - (a[1] ?? 0));
        const [nx, nz] = [(((b[1] ?? 0) - (a[1] ?? 0)) / (L || 1)) * sens, (-((b[0] ?? 0) - (a[0] ?? 0)) / (L || 1)) * sens];
        for (let t = 0.8; t < L; t += 1.6) {
          const [x, z] = [(a[0] ?? 0) + (((b[0] ?? 0) - (a[0] ?? 0)) * t) / L, (a[1] ?? 0) + (((b[1] ?? 0) - (a[1] ?? 0)) * t) / L];
          if (distance(x, z, conf.rives?.portee ?? 90).d === Infinity) continue;
          for (let k = -12; k <= 14; k += 0.5) {
            const h = hauteur(x + nx * k, z + nz * k);
            if (!(h >= l.y)) continue;
            const [X, Z] = [x + nx * k, z + nz * k];
            const q = distance(X, Z, (conf.rives?.portee ?? 90) + 20);
            if (k > -12 && q.d < Infinity) {
              // `large` : à combien de mètres du bord l'eau sort de derrière la glissière et le talus, 0 si jamais.
              const vues = [4, 9, 14, 19].map((w) => voit(q.s, X - nx * w, l.y + 1.2, Z - nz * w));
              rivage.push({ x: X, z: Z, nx, nz, ...q, vue: vues[1] ?? 0, large: [4, 9, 14, 19][vues.findIndex((v) => v > 1)] ?? 0 });
            }
            break;
          }
        }
      });
      // Pontons : là où l'eau se voit le mieux depuis la route, puis au plus près d'elle ; 350 m au moins de l'un à l'autre.
      /** @type {typeof rivage} */
      const pontons = [];
      for (const r of [...rivage].sort((a, b) => b.vue - a.vue || a.d - b.d)) {
        if (pontons.length >= conf.rives.pontons || r.vue < 2) break;
        if (r.d < 9 || r.d > 60 || pontons.some((q) => Math.hypot(q.x - r.x, q.z - r.z) < 350) || !(hauteur(r.x - r.nx * 7, r.z - r.nz * 7) < l.y - 0.2)) continue;
        pontons.push(r);
        const cap = Math.atan2(r.nx, r.nz);
        const P = (/** @type {number} */ u, /** @type {number} */ v) => [r.x + Math.cos(cap) * u + r.nx * v, r.z - Math.sin(cap) * u + r.nz * v];
        poser('ponton', r.s, r.x, l.y, r.z, 1, cap);
        // Deux barques à couple, deux autres au mouillage, plus au large.
        for (const [u, v, c] of [[2, -6.4, 0.06], [-2.1, -8.2, Math.PI - 0.12], [8.5, -11, 0.9], [-9, -17, 2.2]]) {
          const [x = 0, z = 0] = P(u ?? 0, v ?? 0);
          if (hauteur(x, z) < l.y - 0.15 || !Number.isFinite(hauteur(x, z))) poser('barque', r.s, x, l.y, z, 1, cap + (c ?? 0));
        }
        bilan.pontons += 1;
      }
      rivage.forEach((r, i) => {
        if (pontons.some((q) => Math.hypot(q.x - r.x, q.z - r.z) < 6.5)) return;
        // Roselières de 25 m environ, coupées de grève nue ; un rocher de loin en loin. Elles s'avancent jusqu'où la route les
        // voit, un rang tous les 2,4 m, plus clairsemées au large.
        const banc = hasard(Math.floor(i / 16), Math.round(l.y)) < 0.5;
        const dehors = banc && r.large ? Array.from({ length: Math.ceil((r.large + 3) / 2.4) }, (_, k) => 0.6 + 2.4 * k).filter((_, k) => k < 2 || (i + k) % 2) : [0.2 + 1.8 * hasard(i, 31)];
        for (const [k, ecart] of dehors.entries()) {
          const w = ecart + (k ? 2 * hasard(i, 61 + k) : 0);
          const [x, z] = [r.x - r.nx * w, r.z - r.nz * w];
          const y = hauteur(x, z);
          if (!banc || !Number.isFinite(y) || y > l.y + 0.4 || (y < l.y - 0.9 && !r.large)) continue;
          poser('roseau', r.s, x, Math.max(y, l.y - 0.35), z, 0.75 + 0.55 * hasard(i, 9 + k), 6.28 * hasard(i, 3 + k));
          bilan.roseaux += 1;
        }
        if (!banc && hasard(i, 53) < (r.large ? 0.3 : 0.16) && libre(r.x, r.z, 1)) {
          const h = hauteur(r.x, r.z);
          if (Number.isFinite(h)) poser('roche', r.s, r.x, h, r.z, 0.25 + 0.6 * hasard(i, 21) ** 2, 6.28 * hasard(i, 5));
          bilan.roches += 1;
        }
      });
    }
  return bilan;
}
