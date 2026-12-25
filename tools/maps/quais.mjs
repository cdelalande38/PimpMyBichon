// @ts-check
// Quais d'un fleuve en ville : mur bas au ras de l'eau, berge pavée, mur haut et parapet, le long des
// contours de l'eau. Le relief des données (10 m) étale le mur haut sur une pente de 10 à 20 m : la
// largeur de la berge et le niveau du quai sont relus en travers de la rive, puis le terrain est coupé
// net au pied du parapet. Fonctions pures, sans fournisseur ; rien n'est propre à une ville.

import { aire, boite, dansPolygone, indexPolyligne } from './geom2d.mjs';
import { mur } from './volumes.mjs';

/** Pas des points de rive, m. */
const PAS = 8;
/** Berge plus étroite : le mur haut tombe dans l'eau. */
const BERGE_MIN = 4;
/** Recherche du mur haut en travers de la rive, m depuis l'eau. */
const PORTEE_MUR = 44;
/** Rayon d'influence d'une rive sur le terrain, m. */
const INFLUENCE = 72;

/** @param {number} a @param {number} b @param {number} t */
const mix = (a, b, t) => a + (b - a) * t;
/** @param {number[]} v */
const mediane = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0;

/**
 * @typedef {{ x: number, z: number, nx: number, nz: number, w: number, haut: number, a: number }} Rive
 * Point de rive : bord de l'eau, normale vers la terre, largeur de la berge basse (0 : sans berge),
 * niveau du quai haut, abscisse le long de la rive.
 */

/** Fenêtre glissante sur une chaîne (fermée ou non). @param {Rive[]} c @param {boolean} ferme @param {number} r @param {(v: Rive[]) => number} f */
const glisser = (c, ferme, r, f) =>
  c.map((_, i) => {
    const v = [];
    for (let k = i - r; k <= i + r; k += 1) {
      const j = ferme ? (k + c.length * 4) % c.length : Math.max(0, Math.min(c.length - 1, k));
      v.push(/** @type {Rive} */ (c[j]));
    }
    return f(v);
  });

/**
 * @param {Array<{ y: number, anneaux: number[][][] }>} fleuve plans d'eau du fleuve (contour, puis îles)
 * @param {(x: number, z: number) => number} terrainNu
 * @param {{ berge?: number, parapet?: number, mur?: { teinte: string, lumiere: number }, recul?: number, libre?: (x: number, z: number) => number }} [o] berge : hauteur de la berge
 *   basse au-dessus de l'eau ; parapet : sa hauteur ; mur : mur haut de brique sur un pied de pierre, et sa lumière (0 à 7) ; recul : le niveau du quai se lit à cette distance de l'eau, m (PORTEE_MUR d'office) ; libre : distance à l'emprise de la route (négative dedans)
 */
export function preparerQuais(fleuve, terrainNu, o = {}) {
  const libre = o.libre ?? (() => Infinity);
  // Un seul niveau : celui du plus grand bief (les données en découpent le cours en plusieurs plans).
  const plans = fleuve.map((l) => ({ ...l, b: boite(l.anneaux), s: Math.abs(aire(l.anneaux[0] ?? [])) })).sort((a, b) => b.s - a.s);
  const niveau = plans[0]?.y ?? 0;
  const berge = niveau + (o.berge ?? 2.3);
  /** @param {number} x @param {number} z @param {number} [sauf] */
  const eau = (x, z, sauf = -1) => plans.some((l, k) => k !== sauf && x >= l.b[0] && x <= l.b[2] && z >= l.b[1] && z <= l.b[3] && dansPolygone(x, z, l.anneaux));

  /** Rives ; ile : bord d'une île. @type {Array<{ pts: Rive[], ferme: boolean, ile: boolean }>} */
  const chaines = [];
  plans.forEach((l, k) =>
    l.anneaux.forEach((an, trou) => {
      const net = an.filter((p, i) => {
        const q = /** @type {number[]} */ (an[(i + 1) % an.length]);
        return Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)) > 0.05;
      });
      // Normale extérieure (uz, −ux) d'un anneau trigonométrique ; la terre est dehors, dedans pour une île.
      const sens = (aire(net) > 0 ? 1 : -1) * (trou ? -1 : 1);
      /** @type {Rive[]} */
      let cours = [];
      let coupe = false;
      const finir = () => {
        if (cours.length > 1) chaines.push({ pts: cours, ferme: false, ile: trou > 0 });
        cours = [];
      };
      for (let i = 0; i < net.length; i += 1) {
        const p = /** @type {number[]} */ (net[i]);
        const q = /** @type {number[]} */ (net[(i + 1) % net.length]);
        const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0));
        const nx = (((q[1] ?? 0) - (p[1] ?? 0)) / L) * sens;
        const nz = (-((q[0] ?? 0) - (p[0] ?? 0)) / L) * sens;
        // Limite entre deux biefs : l'eau continue derrière, pas de rive.
        if (eau(mix(p[0] ?? 0, q[0] ?? 0, 0.5) + nx * 1.5, mix(p[1] ?? 0, q[1] ?? 0, 0.5) + nz * 1.5, k)) {
          if (cours.length) cours.push({ x: p[0] ?? 0, z: p[1] ?? 0, nx, nz, w: 0, haut: 0, a: 0 });
          finir();
          coupe = true;
          continue;
        }
        const n = Math.max(1, Math.ceil(L / PAS));
        for (let j = 0; j < n; j += 1) cours.push({ x: mix(p[0] ?? 0, q[0] ?? 0, j / n), z: mix(p[1] ?? 0, q[1] ?? 0, j / n), nx, nz, w: 0, haut: 0, a: 0 });
      }
      if (!coupe) chaines.push({ pts: cours, ferme: true, ile: trou > 0 });
      else {
        const p = /** @type {number[]} */ (net[0]);
        const d = cours[cours.length - 1];
        if (d) cours.push({ ...d, x: p[0] ?? 0, z: p[1] ?? 0 });
        finir();
      }
    }),
  );

  for (const { pts, ferme } of chaines) {
    // Normales adoucies sur ± 3 points : l'intérieur d'un coude ne replie pas la berge.
    const nx = glisser(pts, ferme, 3, (v) => v.reduce((s, r) => s + r.nx, 0));
    const nz = glisser(pts, ferme, 3, (v) => v.reduce((s, r) => s + r.nz, 0));
    let a = 0;
    pts.forEach((r, i) => {
      const L = Math.hypot(nx[i] ?? 0, nz[i] ?? 0) || 1;
      r.nx = (nx[i] ?? 0) / L;
      r.nz = (nz[i] ?? 0) / L;
      const q = pts[i - 1];
      if (q) a += Math.hypot(r.x - q.x, r.z - q.z);
      r.a = a;
    });
    for (const r of pts) {
      /** @param {number} d */
      const h = (d) => terrainNu(r.x + r.nx * d, r.z + r.nz * d);
      // Terre étroite (pointe d'une île) : pas plus de deux cinquièmes de sa largeur pour chaque berge.
      const portee = o.recul ?? PORTEE_MUR;
      let fond = portee + 12;
      for (let d = 4; d < fond; d += 2) if (eau(r.x + r.nx * d, r.z + r.nz * d)) fond = d;
      const loin = Math.min(portee, fond * 0.5);
      r.haut = Math.max(berge, mediane([0.7, 0.8, 0.9, 1].map((k) => h(loin * k))));
      if (r.haut - berge < 1.6) continue;
      const seuil = mix(berge, r.haut, 0.55);
      let w = 2;
      while (w < loin && h(w) < seuil) w += 1;
      while (w > 0 && libre(r.x + r.nx * w, r.z + r.nz * w) < 1.2) w -= 1;
      r.w = Math.min(w, fond * 0.4);
    }
    glisser(pts, ferme, 2, (v) => mediane(v.map((r) => r.w))).forEach((w, i) => (/** @type {Rive} */ (pts[i]).w = w));
    glisser(pts, ferme, 2, (v) => v.reduce((s, r) => s + r.w, 0) / v.length).forEach((w, i) => (/** @type {Rive} */ (pts[i]).w = w < BERGE_MIN ? 0 : w));
    // Quai haut lu sur une centaine de mètres : la pointe basse d'une île ou une rampe ne le creuse pas.
    glisser(pts, ferme, 6, (v) => mediane(v.map((r) => r.haut))).forEach((h, i) => (/** @type {Rive} */ (pts[i]).haut = h));
    glisser(pts, ferme, 5, (v) => v.reduce((s, r) => s + r.haut, 0) / v.length).forEach((h, i) => (/** @type {Rive} */ (pts[i]).haut = h));
  }
  const index = chaines.map(({ pts, ferme }) => {
    const l = pts.map((r) => [r.x, r.z]);
    if (ferme) l.push(/** @type {number[]} */ (l[0]));
    return { i: indexPolyligne(l, { cellule: 40 }), b: boite([l]) };
  });

  /**
   * Rive la plus proche de (x, z), à moins de INFLUENCE : d négatif dans l'eau, f négatif dans l'eau et
   * sur la berge basse (le terrain y est ôté), niveau du quai haut à cet endroit.
   * @param {number} x @param {number} z
   */
  const en = (x, z) => {
    let best = { d: Infinity, c: -1, i: 0, t: 0 };
    index.forEach(({ i, b }, c) => {
      if (x < b[0] - INFLUENCE || x > b[2] + INFLUENCE || z < b[1] - INFLUENCE || z > b[3] + INFLUENCE) return;
      const q = i.proche(x, z, INFLUENCE);
      if (q.i >= 0 && q.d < best.d) best = { d: q.d, c, i: q.i, t: q.t };
    });
    const mouille = eau(x, z);
    if (best.c < 0) return mouille ? { d: -INFLUENCE, f: -INFLUENCE, w: 0, haut: berge } : null;
    const { pts } = /** @type {typeof chaines[0]} */ (chaines[best.c]);
    const p = /** @type {Rive} */ (pts[best.i]);
    const q = /** @type {Rive} */ (pts[(best.i + 1) % pts.length]);
    const w = mix(p.w, q.w, best.t);
    const d = mouille ? -best.d : best.d;
    return { d, f: d - w, w, haut: mix(p.haut, q.haut, best.t) };
  };
  /** Terre ferme au ras du mur haut : niveau du quai, rendu au relief en 14 m. @param {number} f @param {number} haut @param {number} nu */
  const terre = (f, haut, nu) => {
    const t = Math.max(0, Math.min(1, (f - 8) / 14));
    return mix(haut, nu, t * t * (3 - 2 * t));
  };
  return {
    niveau,
    berge,
    parapet: o.parapet ?? 0.95,
    mur: o.mur,
    chaines,
    eau,
    en,
    /** Sol aménagé : fond de l'eau, berge basse, quai haut. @param {number} x @param {number} z */
    hauteur(x, z) {
      const nu = terrainNu(x, z);
      const q = en(x, z);
      if (!q) return nu;
      return q.d < 0 ? niveau - 1.5 : q.f < 0 ? berge : terre(q.f, q.haut, nu);
    },
    /** Quai haut, y compris au droit du mur et de la berge. @param {number} x @param {number} z */
    hauteurHaute(x, z) {
      const nu = terrainNu(x, z);
      const q = en(x, z);
      return q ? terre(Math.max(0, q.f), q.haut, nu) : nu;
    },
  };
}

/**
 * Ôte d'un maillage de terrain ce qui tombe dans l'eau ou sur la berge basse : les triangles à cheval
 * sont coupés au pied du mur haut (bissection de chaque côté), au niveau du quai.
 * @param {import('./maillage.mjs').Assembleur} te
 * @param {(x: number, z: number) => number} f négatif dans la partie ôtée
 * @param {(x: number, z: number) => number} bord altitude du terrain au ras du mur
 */
export function couperTerrain(te, f, bord) {
  const P = te.pos;
  const n0 = P.length / 3;
  const v = Float64Array.from({ length: n0 }, (_, i) => f(P[i * 3] ?? 0, P[i * 3 + 2] ?? 0));
  if (!v.some((x) => x < 0)) return 0;
  /** @type {Map<string, number>} */
  const coupes = new Map();
  /** @param {number} a dehors @param {number} b dedans */
  const couper = (a, b) => {
    const cle = `${a}|${b}`;
    let id = coupes.get(cle);
    if (id === undefined) {
      let t0 = 0;
      let t1 = 1;
      const en = (/** @type {number} */ t) => [mix(P[a * 3] ?? 0, P[b * 3] ?? 0, t), mix(P[a * 3 + 2] ?? 0, P[b * 3 + 2] ?? 0, t)];
      for (let k = 0; k < 7; k += 1) {
        const t = (t0 + t1) / 2;
        const [x = 0, z = 0] = en(t);
        if (f(x, z) < 0) t1 = t;
        else t0 = t;
      }
      const [x = 0, z = 0] = en(t0);
      id = te.sommet(x, bord(x, z), z);
      coupes.set(cle, id);
    }
    return id;
  };
  const idx = te.idx;
  te.idx = [];
  for (let k = 0; k < idx.length; k += 3) {
    const t = /** @type {[number, number, number]} */ ([idx[k], idx[k + 1], idx[k + 2]]);
    const dedans = t.map((i) => (v[i] ?? 0) < 0);
    const n = dedans.filter(Boolean).length;
    if (n === 3) continue;
    if (n === 0) te.tri(...t);
    else {
      // r : le sommet seul de son côté.
      const r = dedans.indexOf(n === 1);
      const [a, b, c] = /** @type {[number, number, number]} */ ([t[r], t[(r + 1) % 3], t[(r + 2) % 3]]);
      if (n === 1) te.quad(couper(b, a), b, c, couper(c, a));
      else te.tri(a, couper(a, b), couper(a, c));
    }
  }
  // Sommets que plus aucun triangle n'emploie : retirés.
  const vu = new Int32Array(P.length / 3).fill(-1);
  /** @type {number[]} */
  const pos = [];
  te.idx = te.idx.map((i) => {
    if (vu[i] === -1) {
      vu[i] = pos.length / 3;
      pos.push(P[i * 3] ?? 0, P[i * 3 + 1] ?? 0, P[i * 3 + 2] ?? 0);
    }
    return vu[i] ?? 0;
  });
  te.pos = pos;
  return coupes.size;
}

/** Épaisseur du parapet, m. */
const EPAISSEUR = 0.45;
/** Pied de pierre d'un mur de brique (carte.json, « quais.mur »), m : 0,8 sous l'eau. */
const SOCLE = 1.9;

/**
 * Murs des quais : mur bas et sa margelle, berge pavée, mur haut à cordon, parapet.
 * @param {ReturnType<typeof preparerQuais>} quais
 * @param {{
 *   maille: (x: number, z: number) => import('./volumes.mjs').Volumes,
 *   sol: (x: number, z: number) => number,
 *   utile: (x: number, z: number) => boolean,
 *   ouvert: (x: number, z: number) => boolean,
 * }} o sol : quai haut au pied du parapet ; utile : assez près du parcours ; ouvert : un pont passe, sans parapet
 */
export function tracerQuais(quais, o) {
  let longueur = 0;
  /** Tracé du parapet, pour y poser des objets : pied au bord de l'eau, dessus. @type {Array<{ x: number, z: number, nx: number, nz: number, y: number, a: number, plein: boolean }[]>} */
  const parapets = [];
  for (const { pts, ferme } of quais.chaines) {
    const n = pts.length;
    const lire = (/** @type {number} */ i, /** @type {number} */ t) => {
      const p = /** @type {Rive} */ (pts[i % n]);
      const q = /** @type {Rive} */ (pts[(i + 1) % n]);
      const w = mix(p.w, q.w, t);
      const nx = mix(p.nx, q.nx, t);
      const nz = mix(p.nz, q.nz, t);
      const x = mix(p.x, q.x, t);
      const z = mix(p.z, q.z, t);
      const [bx, bz] = [x + nx * w, z + nz * w];
      return { x, z, nx, nz, w, bx, bz, a: p.a + Math.hypot(q.x - p.x, q.z - p.z) * t, y: o.sol(bx + nx * 0.7, bz + nz * 0.7), plein: !o.ouvert(bx, bz) };
    };
    /** @type {ReturnType<typeof lire>[]} */
    const st = [];
    for (let i = 0; i < (ferme ? n : n - 1); i += 1) {
      const a = lire(i, 0);
      const b = lire(i, 1);
      st.push(a);
      if (a.plein === b.plein) continue;
      // Parapet coupé net au bord du pont.
      let [t0, t1] = [0, 1];
      for (let k = 0; k < 8; k += 1) {
        const t = (t0 + t1) / 2;
        if (lire(i, t).plein === a.plein) t0 = t;
        else t1 = t;
      }
      st.push(lire(i, t0), lire(i, t1));
    }
    st.push(ferme ? { .../** @type {any} */ (st[0]), a: (st[st.length - 1]?.a ?? 0) + PAS } : lire(n - 2, 1));
    parapets.push(st.map((s) => ({ x: s.bx, z: s.bz, nx: s.nx, nz: s.nz, y: s.y + quais.parapet, a: s.a, plein: s.plein })));
    let i = 0;
    while (i < st.length - 1) {
      const p = /** @type {ReturnType<typeof lire>} */ (st[i]);
      // Plus long pan droit à 12 cm près.
      let j = i + 1;
      while (j + 1 < st.length) {
        const q = /** @type {ReturnType<typeof lire>} */ (st[j + 1]);
        if (q.plein !== p.plein || q.a - p.a > 40 || st.slice(i + 1, j + 1).some((r) => {
          const t = (r.a - p.a) / (q.a - p.a || 1);
          return r.plein !== p.plein || Math.hypot(mix(p.x, q.x, t) - r.x, mix(p.z, q.z, t) - r.z) > 0.12 || Math.hypot(mix(p.bx, q.bx, t) - r.bx, mix(p.bz, q.bz, t) - r.bz) > 0.12 || Math.abs(mix(p.y, q.y, t) - r.y) > 0.08;
        })) break;
        j += 1;
      }
      const q = /** @type {ReturnType<typeof lire>} */ (st[j]);
      i = j;
      const [mx, mz] = [(p.bx + q.bx) / 2, (p.bz + q.bz) / 2];
      if (!o.utile(mx, mz)) continue;
      const m = o.maille(mx, mz);
      longueur += q.a - p.a;
      // Faces tournées vers l'eau : le sens de marche met l'eau à l'extérieur, (uz, −ux).
      const droit = (q.bz - p.bz) * p.nx - (q.bx - p.bx) * p.nz < 0;
      const [A, B] = droit ? [p, q] : [q, p];
      /** @param {typeof p} s @param {number} e écart depuis l'eau */
      const E = (s, e) => [s.x + s.nx * e, s.z + s.nz * e];
      /** Dessus horizontal entre deux écarts. @param {number} ya @param {number} yb @param {(s: typeof p) => number} e0 @param {(s: typeof p) => number} e1 @param {string} teinte @param {import('./volumes.mjs').Style} style */
      const plat = (ya, yb, e0, e1, teinte, style) => {
        const [a0, a1, b0, b1] = [E(A, e0(A)), E(A, e1(A)), E(B, e0(B)), E(B, e1(B))];
        const L = Math.hypot(B.x - A.x, B.z - A.z);
        m.peindre(teinte, style);
        m.carre([
          [a0[0] ?? 0, ya, a0[1] ?? 0, 0, e0(A)],
          [a1[0] ?? 0, ya, a1[1] ?? 0, 0, e1(A)],
          [b1[0] ?? 0, yb, b1[1] ?? 0, L, e1(B)],
          [b0[0] ?? 0, yb, b0[1] ?? 0, L, e0(B)],
        ]);
      };
      const pied = quais.niveau - 0.8;
      const sansBerge = p.w < 1 && q.w < 1;
      if (!sansBerge) {
        mur(m, E(A, 0), E(B, 0), pied, quais.berge, quais.berge, { style: 'pierre', teinte: '#a89d88' });
        plat(quais.berge, quais.berge, () => 0, () => 0.55, '#cfc4ab', 'uni');
        plat(quais.berge, quais.berge, () => 0.55, (s) => Math.max(0.55, s.w), '#7d776c', 'pave');
      }
      // Sous un pont, le mur s'arrête au-dessous du tablier : rien ne dépasse sur la chaussée.
      const haut = p.plein ? quais.parapet : -0.4;
      const bas = sansBerge ? pied : quais.berge - 0.1;
      if (quais.mur) {
        m.lumiere = quais.mur.lumiere;
        mur(m, E(A, A.w), E(B, B.w), bas, bas + SOCLE, bas + SOCLE, { style: 'pierre', teinte: '#c4b99f' });
        mur(m, E(A, A.w), E(B, B.w), bas + SOCLE, A.y + haut, B.y + haut, { style: 'brique', teinte: quais.mur.teinte });
        m.lumiere = 0;
      } else mur(m, E(A, A.w), E(B, B.w), bas, A.y + haut, B.y + haut, { style: 'pierre', teinte: '#b9ae97' });
      if (!p.plein) continue;
      // Cordon au niveau du quai : l'arête claire qui file le long du mur.
      const c0 = E(A, A.w - 0.14);
      const c1 = E(B, B.w - 0.14);
      m.peindre('#d6cbb2', 'uni');
      m.carre([[c0[0] ?? 0, A.y - 0.18, c0[1] ?? 0], [c0[0] ?? 0, A.y + 0.12, c0[1] ?? 0], [c1[0] ?? 0, B.y + 0.12, c1[1] ?? 0], [c1[0] ?? 0, B.y - 0.18, c1[1] ?? 0]]);
      plat(A.y + 0.12, B.y + 0.12, (s) => s.w - 0.14, (s) => s.w, '#d6cbb2', 'uni');
      plat(A.y + haut, B.y + haut, (s) => s.w - 0.05, (s) => s.w + EPAISSEUR, '#d2c7ae', 'uni');
      mur(m, E(B, B.w + EPAISSEUR), E(A, A.w + EPAISSEUR), Math.min(A.y, B.y) - 0.45, B.y + haut, A.y + haut, { style: 'pierre', teinte: '#c4b99f' });
    }
  }
  return { longueur, parapets };
}
