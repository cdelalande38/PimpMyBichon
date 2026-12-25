// @ts-check
// Rues à tramway et parois de lumière (carte.json, « tramway » et « paroisLumineuses ») : câbles au-dessus des voies,
// rame arrêtée au bord, bandes de couleur le long d'un tunnel. Un seul rôle de maillage (« neon »), teinte et style portés
// par les sommets (tools/maps/neons.mjs, Pinceau). Les rails eux-mêmes sont dessinés dans la chaussée
// (src/drive/scene/rails.ts) : rien n'y dépasse. Rien n'est propre à une ville.

import { GABARIT, Pinceau, STYLES } from './neons.mjs';

/** @typedef {{ i: number, s: number, c: number, x: number, y: number, z: number, tx: number, tz: number, e: number, ye: number }} Point point du rail : tronçon, position, tangente, demi-emprise, sol au bord */
/** @typedef {{ s: number, cote: 'gauche' | 'droite', ecart: number, longueur?: number }} Rame abscisse du milieu, écart du bord de l'emprise au flanc (m) */
/** @typedef {{ rails: Array<[number, number]>, rames?: Rame[], cables?: boolean }} Tramway */

/** Axe des voies depuis celui de la chaussée, m (VOIE.axe de src/drive/scene/rails.ts). */
export const AXE_VOIE = 1.9;
/** Hauteur du fil de contact au-dessus de la chaussée, m. */
export const FIL = 5.7;
const SOMBRE = [34, 35, 38];
const PLAT = [0, 0, 0, 0];

/** Caisse vue de dessus : flancs droits, bouts effilés. @param {number} L @param {number} l @returns {number[][]} [le long, en travers] dans le sens trigonométrique vu du ciel (x est, z sud) */
export const caisse = (L, l) => [[-L / 2, l * 0.27], [-L / 2 + 1.7, l / 2], [L / 2 - 1.7, l / 2], [L / 2, l * 0.27], [L / 2, -l * 0.27], [L / 2 - 1.7, -l / 2], [-L / 2 + 1.7, -l / 2], [-L / 2, -l * 0.27]];

/**
 * Rame ancienne à caisse courte, jaune et crème, vitres éclairées ; ni numéro, ni nom, ni direction.
 * @param {Pinceau} p @param {number} x @param {number} z @param {number} y sol @param {number} tx @param {number} tz @param {number} L
 */
export function poserRame(p, x, z, y, tx, tz, L) {
  const P = (/** @type {number[]} */ [a = 0, b = 0], /** @type {number} */ h) => [x + tx * a - tz * b, y + h, z + tz * a + tx * b];
  const [JAUNE, CREME, TOIT, OCRE] = [[236, 176, 28], [238, 222, 176], [92, 90, 86], [150, 98, 14]];
  const an = caisse(L, 2.35);
  const quai = caisse(L + 7, 3.1);
  /** Bande de paroi, d'une hauteur à l'autre. @param {number[][]} c @param {number} h0 @param {number} h1 @param {number[]} teinte @param {number} [style] @param {number} [variante] @param {number[][]} [haut] contour du haut */
  const ceinture = (c, h0, h1, teinte, style = STYLES.mat, variante = 0, haut = c) => {
    c.forEach((a, k) => {
      const j = (k + 1) % c.length;
      p.quad([P(c[j] ?? a, h0), P(a, h0), P(haut[k] ?? a, h1), P(haut[j] ?? a, h1)].reverse(), PLAT, teinte, style, variante);
    });
  };
  /** Dessus plat, en éventail. @param {number[][]} c @param {number} h @param {number[]} teinte */
  const dessus = (c, h, teinte) => {
    for (let k = 1; k + 2 < c.length; k += 2) p.quad([c[0] ?? [], c[k] ?? [], c[k + 1] ?? [], c[k + 2] ?? []].map((/** @type {number[]} */ a) => P(a, h)), PLAT, teinte, STYLES.mat);
  };
  // Quai bas et ses deux rails.
  ceinture(quai, -0.6, 0.1, [118, 112, 104]);
  dessus(quai, 0.1, [118, 112, 104]);
  ceinture(caisse(L - 1.2, 1.9), 0.1, 0.5, SOMBRE);
  ceinture(an, 0.42, 0.62, SOMBRE);
  ceinture(an, 0.62, 1.42, JAUNE);
  ceinture(an, 1.42, 1.5, OCRE);
  ceinture(an, 2.52, 2.86, CREME);
  const rentre = (/** @type {number} */ e) => an.map(([a = 0, b = 0]) => [a * (1 - (2 * e) / L), b * (1 - (2 * e) / 2.35)]);
  ceinture(an, 2.86, 3.08, TOIT, STYLES.mat, 0, rentre(0.35));
  dessus(rentre(0.35), 3.08, TOIT);
  // Lanterneau, puis la perche couchée vers l'arrière.
  const lant = caisse(L * 0.62, 1.05);
  ceinture(lant, 3.05, 3.32, CREME);
  dessus(lant, 3.32, TOIT);
  for (const b of [-0.03, 0.03]) p.quad([P([L * 0.05, b], 3.3), P([-L * 0.42, b], 4.5), P([-L * 0.42, b], 4.57), P([L * 0.05, b], 3.4)][b < 0 ? 'reverse' : 'slice'](), PLAT, SOMBRE, STYLES.mat);
  // Vitres éclairées du dedans, entre des montants.
  an.forEach((a, k) => {
    const b = an[(k + 1) % an.length] ?? a;
    const l = Math.hypot((b[0] ?? 0) - (a[0] ?? 0), (b[1] ?? 0) - (a[1] ?? 0));
    const n = Math.max(1, Math.round(l / 1.15));
    const T = (/** @type {number} */ t) => [(a[0] ?? 0) + ((b[0] ?? 0) - (a[0] ?? 0)) * t, (a[1] ?? 0) + ((b[1] ?? 0) - (a[1] ?? 0)) * t];
    for (let i = 0; i < n; i += 1) {
      const [t0, t1] = [(i + 0.09) / n, (i + 0.91) / n];
      p.quad([P(T(t1), 1.5), P(T(t0), 1.5), P(T(t0), 2.52), P(T(t1), 2.52)].reverse(), PLAT, [168, 128, 74], STYLES.lumiere, 2);
      p.quad([P(T(t0), 1.5), P(T(i / n), 1.5), P(T(i / n), 2.52), P(T(t0), 2.52)].reverse(), PLAT, JAUNE, STYLES.mat);
      p.quad([P(T((i + 1) / n), 1.5), P(T(t1), 1.5), P(T(t1), 2.52), P(T((i + 1) / n), 2.52)].reverse(), PLAT, JAUNE, STYLES.mat);
    }
  });
  // Un phare rond au milieu de chaque bout.
  for (const s of [-1, 1]) p.panneau(x + tx * s * (L / 2 + 0.03), z + tz * s * (L / 2 + 0.03), tx * s, tz * s, 0.34, y + 0.86, y + 1.2, PLAT, [255, 240, 205], STYLES.lumiere, 1);
}

/** Fil tendu entre deux points, vu de partout : une lame debout et une à plat, deux faces. @param {Pinceau} p @param {number[]} a @param {number[]} b @param {number} l épaisseur, m */
export function fil(p, a, b, l) {
  const [[ax = 0, ay = 0, az = 0], [bx = 0, by = 0, bz = 0]] = [a, b];
  const d = Math.hypot(bx - ax, bz - az) || 1;
  const [nx, nz] = [(-(bz - az) / d) * l, ((bx - ax) / d) * l];
  for (const q of [
    [[ax, ay, az], [bx, by, bz], [bx, by + l * 2, bz], [ax, ay + l * 2, az]],
    [[ax - nx, ay, az - nz], [bx - nx, by, bz - nz], [bx + nx, by, bz + nz], [ax + nx, ay, az + nz]],
  ])
    for (const c of [q, [...q].reverse()]) p.quad(c, PLAT, SOMBRE, STYLES.mat);
}

/**
 * @param {{ conf: Tramway, rail: (s: number) => Point, maille: (c: number) => import('./maillage.mjs').Assembleur, lueur: (c: number, x: number, y: number, z: number, teinte: number[]) => void }} o
 */
export function poserTramway({ conf, rail, maille, lueur }) {
  const pas = 14;
  if (conf.cables !== false)
    for (const [de, a] of conf.rails) {
      const n = Math.max(1, Math.round((a - de) / pas));
      for (let k = 0; k < n; k += 1) {
        const [A, B] = [rail(de + ((a - de) * k) / n), rail(de + ((a - de) * (k + 1)) / n)];
        const p = new Pinceau(maille(A.c));
        for (const u of [-AXE_VOIE, AXE_VOIE]) fil(p, [A.x - A.tz * u, A.y + FIL, A.z + A.tx * u], [B.x - B.tz * u, B.y + FIL, B.z + B.tx * u], 0.022);
        // Un fil porteur en travers sur deux, d'une façade à l'autre.
        if (k % 2 === 0) fil(p, [A.x + A.tz * (A.e + 4), A.y + FIL + 1.1, A.z - A.tx * (A.e + 4)], [A.x - A.tz * (A.e + 4), A.y + FIL + 1.1, A.z + A.tx * (A.e + 4)], 0.016);
      }
    }
  for (const r of conf.rames ?? []) {
    const o = rail(r.s);
    const k = r.cote === 'droite' ? 1 : -1;
    const u = k * (o.e + r.ecart + 1.2);
    const [x, z] = [o.x - o.tz * u, o.z + o.tx * u];
    poserRame(new Pinceau(maille(o.c)), x, z, o.ye, o.tx, o.tz, r.longueur ?? 13.5);
    lueur(o.c, x + o.tz * k * 3, o.ye + 1.4, z - o.tx * k * 3, [16, 11, 6]);
  }
}

/**
 * Parois de lumière d'un tunnel : trois filets continus et une côte lumineuse tous les 8 m, la teinte glisse d'une couleur à
 * l'autre le long du tunnel. `parois` : abscisses des parois dessinées, aucun filet n'en dépasse.
 * @param {{ de: number, a: number, teintes: number[][] }} conf
 * @param {{ parois: number[][], rail: (s: number) => Point, maille: (c: number) => import('./maillage.mjs').Assembleur, lueur: (c: number, x: number, y: number, z: number, teinte: number[]) => void }} o
 */
export function eclairerParois(conf, { parois, rail, maille, lueur }) {
  const [p0 = 0, p1 = 0] = parois.find(([a = 0, b = 0]) => a < conf.a && b > conf.de) ?? [];
  const [de, a] = [Math.max(conf.de, p0), Math.min(conf.a, p1)];
  if (!(a > de)) throw new Error(`« paroisLumineuses » : aucun tunnel entre ${conf.de} et ${conf.a} m`);
  const n = Math.max(1, Math.round((a - de) / 4));
  const teinteEn = (/** @type {number} */ t) => {
    const f = t * (conf.teintes.length - 1);
    const i = Math.min(conf.teintes.length - 2, Math.floor(f));
    const [a = [], b = []] = [conf.teintes[i], conf.teintes[i + 1]];
    return [0, 1, 2].map((k) => Math.round((a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * (f - i)));
  };
  for (let k = 0; k < n; k += 1) {
    const [A, B] = [rail(de + ((a - de) * k) / n), rail(de + ((a - de) * (k + 1)) / n)];
    const p = new Pinceau(maille(A.c));
    const teinte = teinteEn(k / Math.max(1, n - 1));
    for (const cote of [-1, 1]) {
      // Paroi à e + 0,3 (tools/maps/build.mjs) : les lampes juste devant.
      const M = (/** @type {Point} */ q, /** @type {number} */ h, /** @type {number} */ t = 0) => [q.x - q.tz * cote * (q.e + 0.22) + (B.x - A.x) * t, q.ye + h, q.z + q.tx * cote * (q.e + 0.22) + (B.z - A.z) * t];
      const bande = (/** @type {number[][]} */ c, /** @type {number} */ v) => p.quad(cote < 0 ? c : [...c].reverse(), PLAT, teinte, STYLES.lumiere, v);
      for (const [h0 = 0, h1 = 0, v = 0] of [[0.35, 0.47, 2], [2.3, 2.5, 1], [4.1, 4.22, 2]]) bande([M(A, h0), M(B, h0), M(B, h1), M(A, h1)], v);
      if (k % 2 === 0) bande([M(A, 0.47), M(A, 0.47, 0.05), M(A, 4.1, 0.05), M(A, 4.1)], 1);
      if (k % 4 === 0) lueur(A.c, A.x - A.tz * cote * (A.e - 0.6), A.ye + 2.4, A.z + A.tx * cote * (A.e - 0.6), teinte.map((v) => Math.round(v * 0.06)));
    }
  }
}

if (FIL < GABARIT) throw new Error('fil de tramway sous le gabarit');
