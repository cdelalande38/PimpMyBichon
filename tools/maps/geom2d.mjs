// @ts-check
// Géométrie plane des cartes (repère de la carte, plan X, Z) : distance à une polyligne avec un index
// en grille, point dans un polygone, simplification, découpe d'un polygone par un carré, aire, hachage
// déterministe. Fonctions pures, sans fournisseur ni réseau.

/**
 * Index des segments d'une polyligne plane pour les requêtes de distance.
 * @param {number[][]} pts [x, z] ou [x, ?, z] (indiquer `iz`)
 * @param {{ cellule?: number, ix?: number, iz?: number }} [o]
 */
export function indexPolyligne(pts, o = {}) {
  const cellule = o.cellule ?? 50;
  const ix = o.ix ?? 0;
  const iz = o.iz ?? 1;
  /** @type {Map<number, number[]>} */
  const cases = new Map();
  const cle = (/** @type {number} */ a, /** @type {number} */ b) => (a + 1048576) * 2097152 + b + 1048576;
  const X = pts.map((p) => p[ix] ?? 0);
  const Z = pts.map((p) => p[iz] ?? 0);
  for (let i = 0; i < pts.length - 1; i += 1) {
    const x0 = Math.floor(Math.min(X[i] ?? 0, X[i + 1] ?? 0) / cellule);
    const x1 = Math.floor(Math.max(X[i] ?? 0, X[i + 1] ?? 0) / cellule);
    const z0 = Math.floor(Math.min(Z[i] ?? 0, Z[i + 1] ?? 0) / cellule);
    const z1 = Math.floor(Math.max(Z[i] ?? 0, Z[i + 1] ?? 0) / cellule);
    for (let a = x0; a <= x1; a += 1)
      for (let b = z0; b <= z1; b += 1) {
        const k = cle(a, b);
        const l = cases.get(k);
        if (l) l.push(i);
        else cases.set(k, [i]);
      }
  }
  return {
    /**
     * Segment le plus proche de (x, z) dans un rayon (au-delà : d = Infinity).
     * @param {number} x @param {number} z @param {number} rayon
     * @returns {{ d: number, i: number, t: number, cote: number }} cote > 0 à droite du sens de parcours
     */
    proche(x, z, rayon) {
      const best = { d: Infinity, i: -1, t: 0, cote: 0 };
      const r = Math.ceil(rayon / cellule);
      const cx = Math.floor(x / cellule);
      const cz = Math.floor(z / cellule);
      const [fx, fz] = [x - cx * cellule, z - cz * cellule];
      const bord = Math.min(fx, cellule - fx, fz, cellule - fz) - 1e-6;
      // Cases par anneaux, du plus près au plus loin : on s'arrête quand l'anneau est plus loin que le segment trouvé.
      for (let k = 0; k <= r; k += 1) {
        const loin = k ? bord + (k - 1) * cellule : 0;
        if (loin > best.d || loin > rayon) break;
        for (let a = cx - k; a <= cx + k; a += 1)
          for (let b = cz - k; b <= cz + k; b += k && a > cx - k && a < cx + k ? 2 * k : 1) {
            const l = cases.get(cle(a, b));
            if (l)
              for (const i of l) {
                const ax = X[i] ?? 0;
                const az = Z[i] ?? 0;
                const dx = (X[i + 1] ?? 0) - ax;
                const dz = (Z[i + 1] ?? 0) - az;
                const L2 = dx * dx + dz * dz;
                const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)) : 0;
                const [ex, ez] = [x - (ax + dx * t), z - (az + dz * t)];
                // Tri rapide au carré ; `hypot` seul départage.
                if (ex * ex + ez * ez > best.d * best.d * 1.000001) continue;
                const d = Math.hypot(ex, ez);
                if (d < best.d || (d === best.d && i < best.i)) {
                  best.d = d;
                  best.i = i;
                  best.t = t;
                  // Repère direct X est, Z sud : la droite du sens de marche (dx, dz) est (−dz, dx).
                  best.cote = Math.sign((x - ax) * -dz + (z - az) * dx);
                }
              }
          }
      }
      return best.d <= rayon ? best : { d: Infinity, i: -1, t: 0, cote: 0 };
    },
    /**
     * Tous les segments à moins de `rayon` de (x, z), chacun une fois : f(i, d, qx, qz), (qx, qz)
     * étant le point du segment le plus proche.
     * @param {number} x @param {number} z @param {number} rayon
     * @param {(i: number, d: number, qx: number, qz: number) => void} f
     */
    autour(x, z, rayon, f) {
      const r = Math.ceil(rayon / cellule);
      const cx = Math.floor(x / cellule);
      const cz = Math.floor(z / cellule);
      /** @type {Set<number>} */
      const vus = new Set();
      for (let a = cx - r; a <= cx + r; a += 1)
        for (let b = cz - r; b <= cz + r; b += 1)
          for (const i of cases.get(cle(a, b)) ?? []) {
            if (vus.has(i)) continue;
            vus.add(i);
            const ax = X[i] ?? 0;
            const az = Z[i] ?? 0;
            const dx = (X[i + 1] ?? 0) - ax;
            const dz = (Z[i + 1] ?? 0) - az;
            const L2 = dx * dx + dz * dz;
            const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)) : 0;
            const qx = ax + dx * t;
            const qz = az + dz * t;
            const d = Math.hypot(x - qx, z - qz);
            if (d <= rayon) f(i, d, qx, qz);
          }
    },
  };
}

/** Point dans un polygone à trous (règle pair-impair). @param {number} x @param {number} z @param {number[][][]} anneaux */
export function dansPolygone(x, z, anneaux) {
  let dedans = false;
  for (const a of anneaux) {
    for (let i = 0, j = a.length - 1; i < a.length; j = i, i += 1) {
      const xi = a[i]?.[0] ?? 0;
      const zi = a[i]?.[1] ?? 0;
      const xj = a[j]?.[0] ?? 0;
      const zj = a[j]?.[1] ?? 0;
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) dedans = !dedans;
    }
  }
  return dedans;
}

/**
 * Distance au trait de côte le plus proche, positive en mer. Les traits sont ceux d'OpenStreetMap, dans leur sens :
 * la terre à gauche, la mer à droite (Z vers le sud).
 * @param {number} x @param {number} z @param {number[][][]} cotes @returns {number} −Infinity sans aucun trait
 */
export function distanceEnMer(x, z, cotes) {
  let proche = Infinity;
  let ecart = 0;
  for (const c of cotes)
    for (let i = 1; i < c.length; i += 1) {
      const [ax = 0, az = 0] = c[i - 1] ?? [];
      const [bx = 0, bz = 0] = c[i] ?? [];
      const dx = bx - ax;
      const dz = bz - az;
      const L = Math.hypot(dx, dz);
      if (!L) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (L * L)));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      const e = (dx * (z - az) - dz * (x - ax)) / L;
      // Au sommet de deux segments, à égalité de distance, celui dont la droite est la plus loin dit le bon côté.
      if (d < proche - 1e-6 || (d < proche + 1e-6 && Math.abs(e) > Math.abs(ecart))) {
        proche = d;
        ecart = e;
      }
    }
  return ecart > 0 ? proche : -proche;
}

/** Boîte d'anneaux : [minX, minZ, maxX, maxZ]. @param {number[][][]} anneaux */
export function boite(anneaux) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const a of anneaux)
    for (const p of a) {
      b[0] = Math.min(b[0] ?? 0, p[0] ?? 0);
      b[1] = Math.min(b[1] ?? 0, p[1] ?? 0);
      b[2] = Math.max(b[2] ?? 0, p[0] ?? 0);
      b[3] = Math.max(b[3] ?? 0, p[1] ?? 0);
    }
  return /** @type {[number, number, number, number]} */ (b);
}

/** Aire signée d'un anneau (positive dans le sens trigonométrique du plan X, Z). @param {number[][]} a */
export function aire(a) {
  let s = 0;
  for (let i = 0, j = a.length - 1; i < a.length; j = i, i += 1) s += ((a[j]?.[0] ?? 0) - (a[i]?.[0] ?? 0)) * ((a[j]?.[1] ?? 0) + (a[i]?.[1] ?? 0));
  return s / 2;
}

/** Simplification de Douglas-Peucker (tolérance en mètres), anneau ou ligne. @param {number[][]} pts @param {number} tol */
export function simplifier(pts, tol) {
  if (pts.length <= 3) return pts;
  const garde = new Uint8Array(pts.length);
  garde[0] = 1;
  garde[pts.length - 1] = 1;
  /** @type {Array<[number, number]>} */
  const pile = [[0, pts.length - 1]];
  while (pile.length) {
    const [a, b] = /** @type {[number, number]} */ (pile.pop());
    const pa = /** @type {number[]} */ (pts[a]);
    const pb = /** @type {number[]} */ (pts[b]);
    const dx = (pb[0] ?? 0) - (pa[0] ?? 0);
    const dz = (pb[1] ?? 0) - (pa[1] ?? 0);
    const L = Math.hypot(dx, dz);
    let dm = -1;
    let im = -1;
    for (let i = a + 1; i < b; i += 1) {
      const p = /** @type {number[]} */ (pts[i]);
      const d = L > 0 ? Math.abs(((p[0] ?? 0) - (pa[0] ?? 0)) * dz - ((p[1] ?? 0) - (pa[1] ?? 0)) * dx) / L : Math.hypot((p[0] ?? 0) - (pa[0] ?? 0), (p[1] ?? 0) - (pa[1] ?? 0));
      if (d > dm) [dm, im] = [d, i];
    }
    if (dm > tol && im > 0) {
      garde[im] = 1;
      pile.push([a, im], [im, b]);
    }
  }
  return pts.filter((_, i) => garde[i]);
}

/**
 * Découpe d'un anneau par un rectangle (Sutherland-Hodgman : le rectangle est convexe, l'anneau
 * peut être concave ; les arêtes dégénérées sont sans effet sur la triangulation).
 * @param {number[][]} anneau @param {[number, number, number, number]} r minX, minZ, maxX, maxZ
 */
export function decouperRectangle(anneau, r) {
  /** @type {Array<[(p: number[]) => boolean, (a: number[], b: number[]) => number[]]>} */
  const plans = [
    [(p) => (p[0] ?? 0) >= r[0], (a, b) => inter(a, b, 0, r[0])],
    [(p) => (p[0] ?? 0) <= r[2], (a, b) => inter(a, b, 0, r[2])],
    [(p) => (p[1] ?? 0) >= r[1], (a, b) => inter(a, b, 1, r[1])],
    [(p) => (p[1] ?? 0) <= r[3], (a, b) => inter(a, b, 1, r[3])],
  ];
  let out = anneau;
  for (const [dedans, couper] of plans) {
    if (out.length === 0) break;
    const entree = out;
    out = [];
    for (let i = 0; i < entree.length; i += 1) {
      const a = /** @type {number[]} */ (entree[(i + entree.length - 1) % entree.length]);
      const b = /** @type {number[]} */ (entree[i]);
      if (dedans(b)) {
        if (!dedans(a)) out.push(couper(a, b));
        out.push(b);
      } else if (dedans(a)) out.push(couper(a, b));
    }
  }
  return out;
}
/** @param {number[]} a @param {number[]} b @param {number} k @param {number} v */
function inter(a, b, k, v) {
  const t = (v - (a[k] ?? 0)) / ((b[k] ?? 0) - (a[k] ?? 0));
  return [(a[0] ?? 0) + ((b[0] ?? 0) - (a[0] ?? 0)) * t, (a[1] ?? 0) + ((b[1] ?? 0) - (a[1] ?? 0)) * t];
}

/** Hachage entier déterministe de deux entiers, rendu dans [0, 1). @param {number} a @param {number} b */
export function hasard(a, b) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * Met bout à bout des lignes dont les extrémités se touchent (à `tol` mètres près), dans un sens ou
 * dans l'autre. Rend les lignes raccordées, la plus longue (en sommets) d'abord.
 * @param {number[][][]} lignes @param {number} [tol]
 */
export function raccorder(lignes, tol = 1) {
  const reste = lignes.filter((l) => l.length >= 2).map((l) => [...l]);
  /** @type {number[][][]} */
  const out = [];
  const proche = (/** @type {number[]} */ a, /** @type {number[]} */ b) => Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0)) <= tol;
  while (reste.length) {
    let l = /** @type {number[][]} */ (reste.shift());
    for (let ajout = true; ajout; ) {
      ajout = false;
      for (let i = 0; i < reste.length; i += 1) {
        const m = /** @type {number[][]} */ (reste[i]);
        const d0 = /** @type {number[]} */ (l[0]);
        const d1 = /** @type {number[]} */ (l[l.length - 1]);
        const m0 = /** @type {number[]} */ (m[0]);
        const m1 = /** @type {number[]} */ (m[m.length - 1]);
        if (proche(d1, m0)) l = [...l, ...m.slice(1)];
        else if (proche(d1, m1)) l = [...l, ...[...m].reverse().slice(1)];
        else if (proche(d0, m1)) l = [...m, ...l.slice(1)];
        else if (proche(d0, m0)) l = [...[...m].reverse(), ...l.slice(1)];
        else continue;
        reste.splice(i, 1);
        ajout = true;
        break;
      }
    }
    out.push(l);
  }
  return out.sort((a, b) => b.length - a.length);
}

/**
 * Plus longue portion d'une ligne à l'intérieur d'un rectangle, bouts ramenés sur le bord (toutes les
 * portions, de la plus longue à la plus courte, avec `couperLigneEnMorceaux`).
 * @param {number[][]} ligne @param {[number, number, number, number]} r minX, minZ, maxX, maxZ
 */
export function couperLigne(ligne, r) {
  return couperLigneEnMorceaux(ligne, r)[0] ?? [];
}

/**
 * Portions d'une ligne à l'intérieur d'un rectangle, bouts ramenés sur le bord, la plus longue (en
 * sommets) d'abord.
 * @param {number[][]} ligne @param {[number, number, number, number]} r minX, minZ, maxX, maxZ
 * @returns {number[][][]}
 */
export function couperLigneEnMorceaux(ligne, r) {
  const dedans = (/** @type {number[]} */ p) => (p[0] ?? 0) >= r[0] && (p[0] ?? 0) <= r[2] && (p[1] ?? 0) >= r[1] && (p[1] ?? 0) <= r[3];
  /** Point du segment a → b sur le bord (a dedans, b dehors, ou l'inverse). */
  const bord = (/** @type {number[]} */ a, /** @type {number[]} */ b) => {
    let t = 1;
    const dx = (b[0] ?? 0) - (a[0] ?? 0);
    const dz = (b[1] ?? 0) - (a[1] ?? 0);
    for (const [v, d, o] of /** @type {Array<[number, number, number]>} */ ([
      [r[0], dx, a[0] ?? 0],
      [r[2], dx, a[0] ?? 0],
    ]))
      if (d !== 0) {
        const u = (v - o) / d;
        if (u > 0 && u < t) t = u;
      }
    for (const v of [r[1], r[3]])
      if (dz !== 0) {
        const u = (v - (a[1] ?? 0)) / dz;
        if (u > 0 && u < t) t = u;
      }
    return [(a[0] ?? 0) + dx * t, (a[1] ?? 0) + dz * t];
  };
  /** @type {number[][][]} */
  const morceaux = [];
  /** @type {number[][]} */
  let cur = [];
  for (let i = 0; i < ligne.length; i += 1) {
    const p = /** @type {number[]} */ (ligne[i]);
    const q = ligne[i - 1];
    if (dedans(p)) {
      if (cur.length === 0 && q && !dedans(q)) cur.push(bord(p, q));
      cur.push(p);
    } else if (cur.length) {
      cur.push(bord(/** @type {number[]} */ (q), p));
      morceaux.push(cur);
      cur = [];
    }
  }
  if (cur.length) morceaux.push(cur);
  return morceaux.sort((a, b) => b.length - a.length);
}

/**
 * Referme une ligne qui traverse un rectangle (bouts sur le bord) en deux anneaux : l'un longe le
 * bord dans un sens, l'autre dans l'autre. Sert à la mer : le trait de côte et le large.
 * @param {number[][]} ligne @param {[number, number, number, number]} r minX, minZ, maxX, maxZ
 * @returns {[number[][], number[][]]}
 */
export function fermerSurBoite(ligne, r) {
  // Abscisse sur le périmètre, de 0 à 4 : haut (z min) vers l'est, droite, bas vers l'ouest, gauche.
  const t = (/** @type {number[]} */ p) => {
    const x = p[0] ?? 0;
    const z = p[1] ?? 0;
    const e = [Math.abs(z - r[1]), Math.abs(x - r[2]), Math.abs(z - r[3]), Math.abs(x - r[0])];
    const c = e.indexOf(Math.min(...e));
    if (c === 0) return (x - r[0]) / (r[2] - r[0]);
    if (c === 1) return 1 + (z - r[1]) / (r[3] - r[1]);
    if (c === 2) return 2 + (r[2] - x) / (r[2] - r[0]);
    return 3 + (r[3] - z) / (r[3] - r[1]);
  };
  const coins = [
    [r[2], r[1]],
    [r[2], r[3]],
    [r[0], r[3]],
    [r[0], r[1]],
  ];
  const a = /** @type {number[]} */ (ligne[0]);
  const b = /** @type {number[]} */ (ligne[ligne.length - 1]);
  const ta = t(a);
  const tb = t(b);
  /** Coins rencontrés en allant de t0 à t1 dans le sens du périmètre. @param {number} t0 @param {number} t1 */
  const parcours = (t0, t1) => {
    const fin = t1 >= t0 ? t1 : t1 + 4;
    /** @type {number[][]} */
    const out = [];
    for (let k = Math.floor(t0) + 1; k <= fin; k += 1) out.push(/** @type {number[]} */ (coins[(k - 1) % 4]));
    return out;
  };
  const sens = [...ligne, ...parcours(tb, ta)];
  const inverse = [...ligne, ...parcours(ta, tb).reverse()];
  return [sens, inverse];
}
