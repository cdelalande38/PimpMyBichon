// @ts-check
// Enceinte médiévale (carte.json, « murailles ») : les hauts murs de la donnée deviennent des murs de pierre épais à
// merlons droits, flanqués de tours carrées, ouverts là où passe la route. Rien n'est propre à une ville.

import { jalonner } from './enrichissement.mjs';
import { contour, dalle, extruder, Volumes } from './volumes.mjs';

/** Merlon : pas, largeur, hauteur, épaisseur, m. */
const MERLON = { pas: 3.9, l: 2.2, h: 1.3, e: 0.55 };

/**
 * Merlons droits le long de p → q, la face dehors en (uz, −ux). Sans dessus : la route passe dix mètres plus bas.
 * @param {Volumes} m @param {number[]} p @param {number[]} q @param {number} yp @param {number} yq pied des merlons à chaque bout @param {import('./volumes.mjs').Face} f
 */
export function merlons(m, p, q, yp, yq, f) {
  const [x0 = 0, z0 = 0] = p;
  const L = Math.hypot((q[0] ?? 0) - x0, (q[1] ?? 0) - z0);
  const [ux, uz] = [((q[0] ?? 0) - x0) / L, ((q[1] ?? 0) - z0) / L];
  const n = Math.max(1, Math.round(L / MERLON.pas));
  m.peindre(f.teinte ?? '#cdbb98', f.style ?? 'pierre');
  /** @param {number} t @param {number} e vers le dedans @param {number} h */
  const S = (t, e, h) => m.s(x0 + ux * t - uz * e, yp + ((yq - yp) * t) / L + h, z0 + uz * t + ux * e, t, 8 + h + e);
  for (let k = 0; k < n; k += 1) {
    const c = ((k + 0.5) * L) / n;
    const l = Math.min(MERLON.l, (L / n) * 0.6) / 2;
    const [a, b, h, e] = [c - l, c + l, MERLON.h, MERLON.e];
    m.quad(S(a, 0, 0), S(a, 0, h), S(b, 0, h), S(b, 0, 0));
    m.quad(S(b, e, 0), S(b, e, h), S(a, e, h), S(a, e, 0));
    m.quad(S(a, e, 0), S(a, e, h), S(a, 0, h), S(a, 0, 0));
    m.quad(S(b, 0, 0), S(b, 0, h), S(b, e, h), S(b, e, 0));
  }
}

/** Couronne de merlons sur un contour trigonométrique. @param {Volumes} m @param {number[][]} an @param {number} y @param {import('./volumes.mjs').Face} f */
export const couronner = (m, an, y, f) => an.forEach((p, i) => merlons(m, p, /** @type {number[]} */ (an[(i + 1) % an.length]), y, y, f));

/**
 * @param {Array<{ t: number, h: number, p: number[] }>} barrieres murs de la donnée
 * @param {{ min: number, epaisseur?: number, teinte?: string, tours?: { pas: number, cote: number, h: number }, portee?: number, lumiere?: number }} o
 *   min : hauteur à partir de laquelle un mur en fait partie, m ; tours : une à chaque angle vif et tous les `pas` mètres
 * @param {{ sol: (x: number, z: number) => number, emprise: (x: number, z: number) => number, distance: (x: number, z: number) => number }} c
 *   emprise : distance au trottoir du parcours, m
 */
export function batirMurailles(barrieres, o, c) {
  const lignes = barrieres.filter((b) => b.t === 1 && b.h >= o.min).map((b) => ({ h: b.h, pts: jalonner(b.p, 6).map((q) => [q.x, q.z]) }));
  const tous = lignes.flatMap((l) => l.pts);
  // Le dehors tourne le dos au milieu de l'enceinte.
  const [mx, mz] = [0, 1].map((k) => tous.reduce((s, p) => s + (p[k] ?? 0), 0) / Math.max(1, tous.length));
  const f = { style: /** @type {const} */ ('pierre'), teinte: o.teinte ?? '#cdbb98' };
  const E = (o.epaisseur ?? 2.2) / 2;
  /** @type {Array<{ nom: string, role: 'pierre', maille: Volumes, portee: number }>} */
  const objets = [];
  /** @type {number[][][]} */
  const emprises = [];
  lignes.forEach(({ h, pts }, rang) => {
    const m = new Volumes();
    m.lumiere = o.lumiere ?? 3;
    const [a0, a1] = /** @type {[number[], number[]]} */ ([pts[0], pts[pts.length - 1]]);
    const cote = ((a1[1] ?? 0) - (a0[1] ?? 0)) * ((a0[0] ?? 0) - (mx ?? 0)) - ((a1[0] ?? 0) - (a0[0] ?? 0)) * ((a0[1] ?? 0) - (mz ?? 0)) < 0;
    const l = cote ? [...pts].reverse() : pts;
    // Normales moyennées : les pans se raccordent aux coudes, la face dehors en (uz, −ux).
    const nor = l.map((_, i) => {
      const [p, q] = /** @type {[number[], number[]]} */ ([l[Math.max(0, i - 1)], l[Math.min(l.length - 1, i + 1)]]);
      const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)) || 1;
      return [((q[1] ?? 0) - (p[1] ?? 0)) / L, -((q[0] ?? 0) - (p[0] ?? 0)) / L];
    });
    /** @param {number} i @param {number} e vers le dehors */
    const B = (i, e) => [(l[i]?.[0] ?? 0) + (nor[i]?.[0] ?? 0) * e, (l[i]?.[1] ?? 0) + (nor[i]?.[1] ?? 0) * e];
    const y = l.map((p) => c.sol(p[0] ?? 0, p[1] ?? 0));
    const ouvert = l.map((_, i) => c.emprise(...(/** @type {[number, number]} */ (B(i, 0)))) < E + 0.3 || c.distance(...(/** @type {[number, number]} */ (B(i, 0)))) > (o.portee ?? 320));
    /** Pan continu d'un bout à l'autre du mur : sommets partagés d'un pas au suivant. @type {Map<string, number>} */
    const sommets = new Map();
    /** @param {number} k rang du pan @param {number[][]} q */
    const nappe = (k, q) => {
      const [a = 0, b = 0, c2 = 0, d = 0] = q.map(([x = 0, yy = 0, z = 0, u = 0, v = 0]) => {
        const cle = [k, x, yy, z, u].map((w) => w.toFixed(2)).join();
        const id = sommets.get(cle) ?? m.s(x, yy, z, u, v);
        sommets.set(cle, id);
        return id;
      });
      m.quad(a, b, c2, d);
    };
    let s = 0;
    for (let i = 1; i < l.length; i += 1) {
      const L = Math.hypot((l[i]?.[0] ?? 0) - (l[i - 1]?.[0] ?? 0), (l[i]?.[1] ?? 0) - (l[i - 1]?.[1] ?? 0));
      const s0 = s;
      s += L;
      if (ouvert[i - 1] || ouvert[i] || L < 0.05) continue;
      const [y0 = 0, y1 = 0] = [y[i - 1], y[i]];
      const [p0, p1, q0, q1] = [B(i - 1, E * 1.25), B(i, E * 1.25), B(i - 1, E), B(i, E)];
      const [r0, r1] = [B(i - 1, -E), B(i, -E)];
      /** @param {number[]} p @param {number} yy @param {number} u @param {number} v */
      const V = (p, yy, u, v) => [p[0] ?? 0, yy, p[1] ?? 0, u, v];
      m.peindre(f.teinte, f.style);
      nappe(0, [V(p0, y0 - 1.5, s0, -1.5), V(q0, y0 + h, s0, h), V(q1, y1 + h, s, h), V(p1, y1 - 1.5, s, -1.5)]);
      nappe(1, [V(r1, y1 - 1.5, s, -1.5), V(r1, y1 + h - 1, s, h - 1), V(r0, y0 + h - 1, s0, h - 1), V(r0, y0 - 1.5, s0, -1.5)]);
      // Dos du parapet ; ni chemin de ronde ni dessus, qu'on ne voit pas d'en bas.
      const [d0, d1] = [B(i - 1, E - MERLON.e), B(i, E - MERLON.e)];
      nappe(2, [V(d1, y1 + h - 1, s, h - 1), V(d1, y1 + h, s, h), V(d0, y0 + h, s0, h), V(d0, y0 + h - 1, s0, h - 1)]);
      merlons(m, q0, q1, y0 + h, y1 + h, f);
      emprises.push(contour([p0, p1, r1, r0]));
    }
    const t = o.tours;
    if (t) {
      let suivante = 0;
      s = 0;
      for (let i = 0; i < l.length; i += 1) {
        const [p, q] = [l[Math.max(0, i - 1)] ?? [], l[i] ?? []];
        s += Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0));
        const [n0, n1] = [nor[Math.max(0, i - 1)] ?? [], nor[Math.min(l.length - 1, i + 1)] ?? []];
        const vif = (n0[0] ?? 0) * (n1[0] ?? 0) + (n0[1] ?? 0) * (n1[1] ?? 0) < 0.8;
        if (!vif && s < suivante && i < l.length - 1) continue;
        const [nx = 0, nz = 0] = nor[i] ?? [];
        const R = t.cote / 2;
        const [x = 0, z = 0] = B(i, R * 0.35);
        if (c.emprise(x, z) < R * 1.5 || c.distance(x, z) > (o.portee ?? 320)) continue;
        suivante = s + t.pas;
        const an = contour([[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a = 0, b = 0]) => [x + (nx * a - nz * b) * R, z + (nz * a + nx * b) * R]));
        const y0 = c.sol(x, z);
        extruder(m, an, y0 - 2, y0 + t.h, f);
        dalle(m, an, y0 + t.h, f);
        couronner(m, an, y0 + t.h, f);
        emprises.push(an);
      }
    }
    if (m.triangles) objets.push({ nom: `repere_muraille_${rang}`, role: 'pierre', maille: m, portee: 900 });
  });
  return { objets, emprises };
}
