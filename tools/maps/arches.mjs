// @ts-check
// Ponts d'un fleuve, déclarés dans carte.json (« ponts ») : tablier bombé, trottoirs, parapets, arches
// de pierre (piles et becs) ou de fer (arcs et tympans ajourés), un filet de néon sous chaque arc,
// lanternes et pylônes. Tout est tracé dans le repère du pont : t le long, u en travers, y en altitude.

import { cercle, contour, extruder, panneau, rvb, volume } from './volumes.mjs';

/** @typedef {import('./volumes.mjs').Volumes} Volumes */

/** @typedef {{ x: number, z: number }} Plan */
/**
 * @typedef {object} Pont
 * @property {string} id
 * @property {number} largeur
 * @property {'pierre' | 'fer'} genre
 * @property {number | number[]} [travees] nombre d'arches, ou ouvertures relatives
 * @property {string} [teinte] pierre ou peinture
 * @property {string} [neon] filet sous les arcs
 * @property {number} [bombe] relèvement du milieu, m
 * @property {boolean} [bastions] piles montées jusqu'au parapet, en demi-lune
 * @property {number} [chaussee] part de la largeur roulée (0 : passerelle)
 * @property {Array<{ t: number, u: number, h: number, l: number, or?: boolean }>} [pylones] t : mètres depuis le début (négatif : depuis la fin), u : part de la demi-largeur
 */

const PARAPET = 0.95;
const TABLIER = 1.1;

/**
 * @param {Volumes} m pierre, chaussée, lumières @param {Volumes} f fer ajouré
 * @param {Pont} o
 * @param {{ a: Plan, b: Plan, ya: number, yb: number, eau: number, vide?: ((t: number) => [number, number, number] | null) | undefined }} pose
 *   vide : bande déjà occupée par la route du parcours, [u0, u1, altitude du trottoir]
 */
export function tracerArches(m, f, o, pose) {
  const { a, b, ya, yb, eau } = pose;
  const L = Math.hypot(b.x - a.x, b.z - a.z);
  const dx = (b.x - a.x) / L;
  const dz = (b.z - a.z) / L;
  const D = o.largeur / 2;
  const fer = o.genre === 'fer';
  const teinte = o.teinte ?? (fer ? '#5f6f66' : '#cbbd9f');
  const neon = o.neon ?? '#ff9a3c';
  // Droite du sens a → b : (−dz, dx).
  const P = (/** @type {number} */ t, /** @type {number} */ u) => [a.x + dx * t - dz * u, a.z + dz * t + dx * u];
  const haut = (/** @type {number} */ t) => {
    const v = pose.vide?.(t);
    if (v) return v[2];
    const k = Math.max(0, Math.min(1, t / L));
    return ya + (yb - ya) * k + (o.bombe ?? 0.8) * 4 * k * (1 - k);
  };
  /** Quadrilatère par (t, u, y) : ordre trigonométrique vu de la face visible. @param {number[][]} q @param {number[][]} uv */
  const carre = (q, uv) => m.carre(q.map(([t = 0, u = 0, y = 0], i) => [...((p) => [p[0] ?? 0, y, p[1] ?? 0])(P(t, u)), ...(uv[i] ?? [0, 0])]));

  // --- Travées : ouvertures relatives, piles entre elles.
  const parts = Array.isArray(o.travees) ? o.travees : Array.from({ length: o.travees ?? 1 }, () => 1);
  const pile = parts.length > 1 ? Math.max(1.6, Math.min(5, (0.13 * L) / parts.length)) : 0;
  const ouvert = L - pile * (parts.length - 1);
  const somme = parts.reduce((s, v) => s + v, 0);
  /** @type {Array<{ t0: number, t1: number }>} */
  const travees = [];
  let t = 0;
  for (const p of parts) {
    travees.push({ t0: t, t1: t + (ouvert * p) / somme });
    t += (ouvert * p) / somme + pile;
  }

  // --- Tablier : chaussée, trottoirs, parapets, sous-face ; coupes tous les 12 m environ.
  const n = Math.max(2, Math.ceil(L / 12));
  const R = D * (o.chaussee ?? 0.62);
  for (let k = 0; k < n; k += 1) {
    const [t0, t1] = [(L * k) / n, (L * (k + 1)) / n];
    const [y0, y1] = [haut(t0), haut(t1)];
    const v0 = pose.vide?.(t0);
    const v1 = pose.vide?.(t1);
    /** Bande horizontale de u = g à u = d. @param {number} g @param {number} d @param {number} h @param {number} [g1] @param {number} [d1] */
    const bande = (g, d, h, g1 = g, d1 = d) => {
      if (d - g < 0.05 && d1 - g1 < 0.05) return;
      carre([[t0, g, y0 + h], [t0, d, y0 + h], [t1, d1, y1 + h], [t1, g1, y1 + h]], [[g, t0], [d, t0], [d1, t1], [g1, t1]]);
    };
    const bord = D - 0.42;
    m.peindre('#a79f90', 'pave');
    if (v0 && v1) {
      const borne = (/** @type {number} */ u) => Math.max(-bord, Math.min(bord, u));
      bande(-bord, borne(v0[0]), 0, -bord, borne(v1[0]));
      bande(borne(v0[1]), bord, 0, borne(v1[1]), bord);
    } else {
      if (R > 0) {
        bande(-bord, -R, 0);
        bande(R, bord, 0);
        m.peindre('#2c2d31', 'asphalte');
        bande(-R, R, -0.12);
      } else bande(-bord, bord, 0);
    }
    for (const c of [-1, 1]) {
      // Face intérieure, dessus, face extérieure et larmier du parapet ; la passerelle porte un garde-corps ajouré.
      const u0 = c * bord;
      // La route sort du pont en travers de son parapet : il s'ouvre.
      if ([v0, v1].some((v) => v && u0 > v[0] - 0.3 && u0 < v[1] + 0.3)) continue;
      const u1 = c * D;
      const faces = fer
        ? [[u0, 0.12, u0, 0], [u1, 0.12, u0, 0.12], [u1, -TABLIER, u1, 0.12]]
        : [[u0, PARAPET, u0, -0.15], [u1 + c * 0.05, PARAPET, u0, PARAPET], [u1 + c * 0.05, PARAPET - 0.16, u1 + c * 0.05, PARAPET], [u1 + c * 0.22, -0.32, u1 + c * 0.22, -0.02], [u1 + c * 0.22, -0.02, u1, 0.1]];
      m.peindre(fer ? teinte : '#d6cab0', fer ? 'uni' : 'pierre');
      for (const [ua = 0, ha = 0, ub = 0, hb = 0] of faces) {
        const q = [[t0, ua, y0 + ha], [t0, ub, y0 + hb], [t1, ub, y1 + hb], [t1, ua, y1 + ha]];
        const uv = [[t0, ha], [t0, hb], [t1, hb], [t1, ha]];
        if (c > 0) carre(q, uv);
        else carre([...q].reverse(), [...uv].reverse());
      }
      if (fer) {
        const y = [P(t0, u1), P(t1, u1)];
        panneau(f, [[y[0]?.[0] ?? 0, y0 + 0.12, y[0]?.[1] ?? 0], [y[1]?.[0] ?? 0, y1 + 0.12, y[1]?.[1] ?? 0], [y[1]?.[0] ?? 0, y1 + 1.1, y[1]?.[1] ?? 0], [y[0]?.[0] ?? 0, y0 + 1.1, y[0]?.[1] ?? 0]], Math.round((t1 - t0) / 1.2), 1, teinte);
      }
    }
    if (fer) {
      m.peindre(teinte, 'uni');
      carre([[t0, -D, y0 - TABLIER], [t1, -D, y1 - TABLIER], [t1, D, y1 - TABLIER], [t0, D, y0 - TABLIER]], [[0, t0], [0, t1], [o.largeur, t1], [o.largeur, t0]]);
    }
  }

  // --- Arcs : intrados en anse de panier (pierre) ou en arc tendu (fer), tympans, voûte, néon.
  const PAS = 12;
  travees.forEach(({ t0, t1 }, k) => {
    const mi = (t0 + t1) / 2;
    const h = (t1 - t0) / 2;
    const clef = haut(mi) - (fer ? TABLIER : 0.85 + 0.012 * (t1 - t0));
    const fleche = Math.min(clef - eau - (fer ? 1.2 : 0.7), (t1 - t0) * (fer ? 0.075 : 0.34));
    const nais = clef - fleche;
    /** Point k de l'intrados : [t, y]. @param {number} i */
    const arc = (i) => {
      const w = (Math.PI * i) / PAS;
      return fer ? [t0 + ((t1 - t0) * i) / PAS, clef - fleche * (2 * (i / PAS) - 1) ** 2] : [mi - h * Math.cos(w), nais + fleche * Math.sin(w)];
    };
    for (let i = 0; i < PAS; i += 1) {
      const [ta = 0, ia = 0] = arc(i);
      const [tb = 0, ib = 0] = arc(i + 1);
      for (const c of [-1, 1]) {
        const u = c * D;
        const face = (/** @type {number[][]} */ q, /** @type {number[][]} */ uv) => (c > 0 ? carre(q, uv) : carre([...q].reverse(), [...uv].reverse()));
        if (fer) {
          // Rive de l'arc pleine, tympan ajouré entre l'arc et le tablier.
          m.peindre(teinte, 'uni');
          face([[ta, u, ia - 0.9], [ta, u, ia], [tb, u, ib], [tb, u, ib - 0.9]].reverse(), [[tb, 0], [tb, 1], [ta, 1], [ta, 0]]);
          const [ha, hb] = [haut(ta) - TABLIER, haut(tb) - TABLIER];
          if (Math.max(ha - ia, hb - ib) > 0.3) {
            const [A, B] = [P(ta, u), P(tb, u)];
            panneau(f, [[A[0] ?? 0, ia, A[1] ?? 0], [B[0] ?? 0, ib, B[1] ?? 0], [B[0] ?? 0, Math.max(ib, hb), B[1] ?? 0], [A[0] ?? 0, Math.max(ia, ha), A[1] ?? 0]], Math.max(1, Math.round((tb - ta) / 4)), 1, teinte);
          }
        } else {
          m.peindre(teinte, 'pierre');
          face([[tb, u, ib], [tb, u, haut(tb)], [ta, u, haut(ta)], [ta, u, ia]], [[tb, ib - eau], [tb, haut(tb) - eau], [ta, haut(ta) - eau], [ta, ia - eau]]);
        }
        // Filet de néon : sous l'arête de l'arc, 5 cm devant la face.
        m.peindre(neon, 'lueur');
        const v = c * (D + 0.05);
        const e = fer ? -0.9 : 0;
        face([[tb, v, ib + e - 0.02], [tb, v, ib + e + 0.24], [ta, v, ia + e + 0.24], [ta, v, ia + e - 0.02]], [[0, 0], [0, 1], [1, 1], [1, 0]]);
      }
      // Voûte (ou dessous de l'arc de rive), baignée par le néon.
      const w = 0.7;
      const [g, p] = [rvb(neon), rvb(teinte)];
      m.peindre(/** @type {import('./volumes.mjs').Rvb} */ (g.map((x, i2) => Math.round(x * 0.34 + (p[i2] ?? 0) * 0.16))), 'lueur');
      for (const [u0, u1] of fer ? [[-D, -D + w], [D - w, D]] : [[-D, D]]) {
        const e = fer ? -0.9 : 0;
        carre([[ta, u0 ?? 0, ia + e], [tb, u0 ?? 0, ib + e], [tb, u1 ?? 0, ib + e], [ta, u1 ?? 0, ia + e]], [[0, 0], [0, 1], [1, 1], [1, 0]]);
      }
    }
    // Pile à droite de la travée : fût, becs, bastion éventuel.
    const s = travees[k + 1];
    if (!s) return;
    const [p0, p1] = [t1, s.t0];
    const pm = (p0 + p1) / 2;
    const bec = Math.min(3.2, pile * 0.75);
    const plan = (/** @type {number[][]} */ q) => contour(q.map(([tt = 0, u = 0]) => P(tt, u)));
    const pied = plan([[p0, -D], [pm, -D - bec], [p1, -D], [p1, D], [pm, D + bec], [p0, D]]);
    extruder(m, pied, eau - 0.8, nais, { teinte, style: 'pierre' });
    for (const c of [-1, 1]) {
      m.peindre(teinte, 'pierre');
      // Tympan au-dessus de la pile.
      const q = [[p1, c * D, nais], [p1, c * D, haut(p1)], [p0, c * D, haut(p0)], [p0, c * D, nais]];
      const uv = q.map(([tt = 0, , y = 0]) => [tt, y - eau]);
      if (c > 0) carre(q, uv);
      else carre([...q].reverse(), [...uv].reverse());
      if (o.bastions) {
        const an = contour(Array.from({ length: 7 }, (_, i) => P(pm - (pile / 2 + 1) * Math.cos((Math.PI * i) / 6), c * (D - 0.2 + 2.6 * Math.sin((Math.PI * i) / 6)))));
        volume(m, { an, y0: nais - 0.5, y1: haut(pm) + PARAPET, mur: { teinte, style: 'pierre' }, couvert: { teinte: '#d6cab0', style: 'pierre' } });
      } else {
        const an = plan([[p0, c * D], [pm, c * (D + bec)], [p1, c * D]]);
        volume(m, { an, y0: nais, y1: nais + 1.6, toit: 'pyramide', ht: 0.9, mur: { teinte, style: 'pierre' }, couvert: { teinte: '#d6cab0', style: 'pierre' } });
      }
    }
  });

  // --- Lanternes sur les parapets, pylônes aux bouts.
  /** La route du parcours passe-t-elle ici ? @param {number} tt @param {number} u @param {number} marge */
  const surRoute = (tt, u, marge) => {
    const v = pose.vide?.(tt);
    return Boolean(v && u > v[0] - marge && u < v[1] + marge);
  };
  const nl = Math.max(2, Math.round(L / 24));
  for (let k = 0; k <= nl; k += 1)
    for (const c of [-1, 1]) {
      const tt = (L * (k + 0.02)) / (nl + 0.04);
      if (surRoute(tt, c * (D - 0.2), 0.3)) continue;
      const [x = 0, z = 0] = P(tt, c * (D - 0.2));
      const y = haut(tt) + (fer ? 0.12 : PARAPET);
      extruder(m, cercle(x, z, 0.09, 4), y, y + 2.5, { teinte: '#26302c', style: 'uni' });
      volume(m, { an: cercle(x, z, 0.3, 4, Math.PI / 4), y0: y + 2.5, y1: y + 3.3, toit: 'pyramide', ht: 0.25, mur: { teinte: '#ffd08a', style: 'lueur' }, couvert: { teinte: '#ffd08a', style: 'lueur' } });
    }
  for (const p of o.pylones ?? []) {
    const tt = p.t < 0 ? L + p.t : p.t;
    if (surRoute(tt, p.u * D, p.l * 0.64 + 0.3)) continue;
    const carreDe = (/** @type {number} */ r) => contour([[-r, -r], [r, -r], [r, r], [-r, r]].map(([i = 0, j = 0]) => P(tt + i, p.u * D + j)));
    const y = haut(tt) - 0.3;
    volume(m, { an: carreDe(p.l * 0.64), y0: y, y1: y + p.h * 0.16, mur: { teinte: '#d6cab0', style: 'pierre' }, couvert: { teinte: '#d6cab0', style: 'pierre' } });
    volume(m, { an: carreDe(p.l * 0.46), y0: y + p.h * 0.16, y1: y + p.h * 0.9, mur: { teinte: '#d9cdb4', style: 'colonnade', travee: p.l * 0.46 }, couvert: { teinte: '#d6cab0', style: 'pierre' } });
    volume(m, { an: carreDe(p.l * 0.6), y0: y + p.h * 0.9, y1: y + p.h, mur: { teinte: '#d6cab0', style: 'pierre' }, couvert: { teinte: '#d6cab0', style: 'pierre' } });
    if (p.or) {
      const [x = 0, z = 0] = P(tt, p.u * D);
      volume(m, { an: cercle(x, z, p.l * 0.34, 6), y0: y + p.h, y1: y + p.h * 1.3, toit: 'dome', ht: p.h * 0.16, mur: { teinte: '#e8b64a', style: 'or' }, couvert: { teinte: '#e8b64a', style: 'or' } });
    }
  }
}
