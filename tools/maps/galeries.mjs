// @ts-check
// Galeries de colonnettes sous arcs, à jour : loges d'une tour ronde, étages d'une façade romane, tour d'un baptistère.
// Un rang est droit ou refermé en anneau ; chaque travée a son fût, son arc et son plafond. Rien n'est propre à un lieu.

/** Pans d'un demi-cercle, côtés d'un fût. */
const PANS = 6;
const COTES = 5;

/**
 * @param {import('./volumes.mjs').Volumes} m
 * @param {(u: number, v: number) => number[]} P plan local → carte @param {number} y0 sol
 * @param {{ galerie?: number[], anneau?: number[], de?: number, a: number, r?: number, fond?: number, plein?: number }} o
 *   galerie : [u0, v0, u1, v1, travées], le dehors à droite de la marche dans le plan (u, v) ; anneau : [u, v, rayon, travées] ;
 *   de, a : pied des fûts et dessus du rang, m ; r : rayon d'un fût ; fond : profondeur du plafond, m ; plein : mur au-dessus des clefs, m
 * @param {import('./volumes.mjs').Face} f
 */
export function rangDeColonnes(m, P, y0, o, f) {
  const n = (o.anneau ? o.anneau[3] : o.galerie?.[4]) ?? 1;
  /** Bord des travées : [u, v], dehors [nu, nv]. @type {number[][]} */
  const bords = Array.from({ length: n + 1 }, (_, k) => {
    if (o.anneau) {
      const [u = 0, v = 0, r = 1] = o.anneau;
      const a = (2 * Math.PI * (k % n)) / n;
      return [u + r * Math.cos(a), v + r * Math.sin(a), Math.cos(a), Math.sin(a)];
    }
    const [u0 = 0, v0 = 0, u1 = 0, v1 = 0] = o.galerie ?? [];
    const L = Math.hypot(u1 - u0, v1 - v0);
    return [u0 + ((u1 - u0) * k) / n, v0 + ((v1 - v0) * k) / n, (v1 - v0) / L, -(u1 - u0) / L];
  });
  const bas = y0 + (o.de ?? 0);
  const haut = y0 + o.a;
  const r = o.r ?? 0.2;
  const fond = o.fond ?? 1;
  m.peindre(f.teinte ?? '#ece6da', f.style ?? 'marbre');
  /** Sommets d'une même nappe (mur, voussure, fût) : partagés d'une face à la suivante. @type {Map<string, number>} */
  const nappe = new Map();
  /** Face tournée vers (du, dv, dy) du plan local. @param {number[][]} q [u, v, y, s, t] @param {number[]} vers */
  const face = (q, [du = 0, dv = 0, dy = 0]) => {
    const pts = q.map(([u = 0, v = 0, y = 0, s = 0, t = 0]) => [.../** @type {[number, number]} */ (P(u, v)), y, s, t]);
    const [a, b, c] = /** @type {[number[], number[], number[]]} */ (pts);
    const [e, g] = [b, c].map((p) => [0, 2, 1].map((k) => (p[k] ?? 0) - (a[k] ?? 0)));
    const N = [0, 1, 2].map((k) => (e?.[(k + 1) % 3] ?? 0) * (g?.[(k + 2) % 3] ?? 0) - (e?.[(k + 2) % 3] ?? 0) * (g?.[(k + 1) % 3] ?? 0));
    const [[x0 = 0, z0 = 0], [x1 = 0, z1 = 0]] = /** @type {[number[], number[]]} */ ([P(0, 0), P(du, dv)]);
    if ((N[0] ?? 0) * (x1 - x0) + (N[1] ?? 0) * dy + (N[2] ?? 0) * (z1 - z0) < 0) pts.reverse();
    const id = pts.map(([x = 0, z = 0, y = 0, s = 0, t = 0]) => {
      const cle = [x, y, z, s, t].map((w) => w.toFixed(3)).join();
      const i = nappe.get(cle) ?? m.s(x, y, z, s, t);
      nappe.set(cle, i);
      return i;
    });
    for (let k = 2; k < id.length; k += 1) m.tri(/** @type {number} */ (id[0]), /** @type {number} */ (id[k - 1]), /** @type {number} */ (id[k]));
  };
  for (let k = 0; k < n; k += 1) {
    const [[ua = 0, va = 0], [ub = 0, vb = 0]] = /** @type {[number[], number[]]} */ ([bords[k], bords[k + 1]]);
    const L = Math.hypot(ub - ua, vb - va);
    const [tu, tv] = [(ub - ua) / L, (vb - va) / L];
    const [nu, nv] = o.anneau ? [tv, -tu] : (bords[k] ?? []).slice(2);
    const dehors = [nu ?? 0, nv ?? 0, 0];
    /** @param {number} t @param {number} e vers le dedans @param {number} y */
    const Q = (t, e, y) => [ua + tu * t - (nu ?? 0) * e, va + tv * t - (nv ?? 0) * e, y];
    const demi = L / 2 - r * 1.15;
    const clef = haut - (o.plein ?? 0.35);
    const nais = Math.max(bas + 0.3, clef - demi);
    const arc = Array.from({ length: PANS + 1 }, (_, i) => [L / 2 - demi * Math.cos((Math.PI * i) / PANS), nais + (clef - nais) * Math.sin((Math.PI * i) / PANS)]);
    // Écoinçons : du haut du mur à l'arc, par bandes ; puis l'épaisseur de l'arc et le plafond.
    const pts = [[0, nais], ...arc, [L, nais]];
    /** Bord bas de chaque bande. @param {(a: number[], b: number[], i: number) => void} f */
    const bandes = (f) => {
      nappe.clear();
      for (let i = 1; i < pts.length; i += 1) f(/** @type {number[]} */ (pts[i - 1]), /** @type {number[]} */ (pts[i]), i);
      nappe.clear();
    };
    bandes(([t0 = 0, h0 = 0], [t1 = 0, h1 = 0]) => face([[...Q(t0, 0, h0), t0, h0 - bas], [...Q(t1, 0, h1), t1, h1 - bas], [...Q(t1, 0, haut), t1, haut - bas], [...Q(t0, 0, haut), t0, haut - bas]], dehors));
    bandes(([t0 = 0, h0 = 0], [t1 = 0, h1 = 0], i) => {
      if (i > 1 && i < pts.length - 1) face([[...Q(t0, 0, h0), t0, h0 - bas], [...Q(t1, 0, h1), t1, h1 - bas], [...Q(t1, r * 2, h1), t1, h1 - bas], [...Q(t0, r * 2, h0), t0, h0 - bas]], [0, 0, -1]);
    });
    face([[...Q(0, 0, haut), 0, 2], [...Q(L, 0, haut), L, 2], [...Q(L, fond, haut), L, 2], [...Q(0, fond, haut), 0, 2]], [0, 0, -1]);
  }
  // Fûts, un peu en retrait du nu de l'arc ; le tailloir au-dessus les raccorde.
  for (const [u = 0, v = 0, nu = 0, nv = 0] of o.anneau ? bords.slice(0, n) : bords) {
    const [cu, cv] = [u - nu * r, v - nv * r];
    const c = Array.from({ length: COTES }, (_, i) => [cu + r * Math.cos((2 * Math.PI * i) / COTES), cv + r * Math.sin((2 * Math.PI * i) / COTES)]);
    const L = 2 * r * Math.sin(Math.PI / COTES);
    nappe.clear();
    c.forEach(([a = 0, b = 0], i) => {
      const [p = 0, q = 0] = /** @type {number[]} */ (c[(i + 1) % COTES]);
      face([[a, b, bas, L * i, 0], [p, q, bas, L * (i + 1), 0], [p, q, haut - 0.3, L * (i + 1), haut - bas], [a, b, haut - 0.3, L * i, haut - bas]], [(a + p) / 2 - cu, (b + q) / 2 - cv, 0]);
    });
  }
}

/**
 * Penche un ouvrage déjà bâti autour de son pied, d'un seul bloc. @param {import('./volumes.mjs').Volumes} m
 * @param {number[]} pied [x, y, z] @param {number} degres @param {number} cap côté où il penche, degrés depuis le nord
 */
export function pencher(m, [x0 = 0, y0 = 0, z0 = 0], degres, cap) {
  const [c, s] = [Math.cos((degres * Math.PI) / 180), Math.sin((degres * Math.PI) / 180)];
  const [dx, dz] = [Math.sin((cap * Math.PI) / 180), -Math.cos((cap * Math.PI) / 180)];
  for (let i = 0; i < m.pos.length; i += 3) {
    const [x, y, z] = [(m.pos[i] ?? 0) - x0, (m.pos[i + 1] ?? 0) - y0, (m.pos[i + 2] ?? 0) - z0];
    const t = x * dx + z * dz;
    const k = t * c + y * s - t;
    m.pos[i] = x0 + x + dx * k;
    m.pos[i + 1] = y0 + y * c - t * s;
    m.pos[i + 2] = z0 + z + dz * k;
  }
}
