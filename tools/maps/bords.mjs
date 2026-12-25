// @ts-check
// Bords de route (MapRoute.bords, src/data/mapTypes.ts) : jusqu'où une voiture mord le trottoir ou l'accotement avant le
// premier obstacle réel, mesuré sur les maillages et les objets posés (pas sur l'intention). Même fonction à la
// fabrication (tools/maps/build.mjs, maillages en mémoire) et au contrôle (tools/maps/check.mjs, tronçons écrits).

import { indexPolyligne } from './geom2d.mjs';

/** Largeur du trottoir (agglomération) et de l'accotement (campagne), m. */
export const TROTTOIR = 2.2;
export const ACCOTEMENT = 1;
export const BORDS = Object.freeze({
  /** Ce qu'on mord au plus au-delà du bord de la chaussée, m. */
  mordre: 1.5,
  /** Garde entre le flanc et l’obstacle (rétroviseur compris : le pilote n’en ajoute pas), ou le bord extérieur du trottoir, m. */
  garde: 0.17,
  /** Variation la plus forte le long de la route, m par m : on glisse le long d'un poteau. */
  pente: 0.1,
  /** Demi-longueur du véhicule : l'obstacle compte dès que le pare-chocs l'atteint, m. */
  demiLongueur: 2.4,
  /** Hauteurs au-dessus du rail où un décor arrête la caisse, m. */
  bas: 0.24,
  haut: 2.2,
  /** Obstacles cherchés jusqu'à cette distance du bord de la chaussée, m. */
  portee: 3,
});
/** Ce qui arrête la caisse ; le terrain et les autres passes ne couvrent jamais le trottoir (tools/maps/couverture.mjs). */
const DURS = new Set(['mur', 'ouvrage', 'glissiere', 'pierre', 'treillis']);
/** Rayon au sol des objets posés en instances (src/drive/scene/decor.ts, quais.ts), à l'échelle 1, m. */
const RAYONS = Object.freeze({ arbre: 0.3, lampadaire: 0.1, balise: 0.08, feu: 0.1, palmier: 0.25, massif: 1.4, cactus: 0.3, rocher: 1.2, miroir: 0.06, distributeur: 0.85, lanterne: 0.35, lampion: 0.3, poteau: 0.17, foule: 0.85, hetre: 0.3, pin: 0.4, cypres: 0.3, terrasse: 2, fontaine: 2.6 });
const RAYON_LANTERNE = 0.24;
/** Étal posé sur un parapet : demi-longueur (x) et demi-profondeur (z), m. */
const ETAL = { long: 4.3, large: 0.4 };
/** Portique au-dessus de la route (src/drive/scene/cotier.ts) : face des socles côté chaussée (x) et leur demi-longueur le long de la route (z), m. */
const PORTIQUE = { face: 6.5, long: 1.5 };

/** @typedef {{ role: string, positions: ArrayLike<number>, index: ArrayLike<number> | null }} Maillage */

/**
 * Distance du rail au premier obstacle, par segment du rail et par côté (Infinity : rien à moins de `portee` du bord).
 * @param {any} route MapRoute
 * @param {Maillage[]} maillages repère de la carte, décor permanent compris
 * @returns {{ gauche: Float64Array, droite: Float64Array, natures: Map<string, number> }} `natures` : segments bordés, par nature
 */
export function obstacles(route, maillages) {
  /** @type {number[][]} */
  const rail = [];
  for (let i = 0; i + 2 < route.rail.length; i += 3) rail.push([route.rail[i], route.rail[i + 2], route.rail[i + 1]]);
  const n = rail.length - 1;
  const index = indexPolyligne(rail, { cellule: 8 });
  const gauche = new Float64Array(n).fill(Infinity);
  const droite = new Float64Array(n).fill(Infinity);
  /** @type {string[][]} */
  const nature = [Array(n).fill(''), Array(n).fill('')];
  const R = Math.max(...route.sections.map((/** @type {any} */ s) => s.width)) / 2 + BORDS.portee + (route.piste ? Math.max(...route.piste.place.flat()) : 0);
  /** Segments du rail à portée de chaque case de 4 m. @type {Map<number, number[]>} */
  const cases = new Map();
  const cle = (/** @type {number} */ x, /** @type {number} */ z) => (Math.floor(x / 4) + 32768) * 65536 + Math.floor(z / 4) + 32768;
  for (let i = 0; i < n; i += 1) {
    const [x = 0, z = 0] = rail[i] ?? [];
    const portee = R + route.step;
    for (let u = x - portee; u < x + portee + 4; u += 4)
      for (let w = z - portee; w < z + portee + 4; w += 4) {
        const k = cle(u, w);
        const l = cases.get(k);
        if (l) l.push(i);
        else cases.set(k, [i]);
      }
  }
  /** Segments du rail à plat : x, z, dx, dz, longueur, altitude, dénivelé. */
  const plat = new Float64Array(n * 7);
  for (let i = 0; i < n; i += 1) {
    const [ax = 0, az = 0, ay = 0] = rail[i] ?? [];
    const [bx = 0, bz = 0, by = 0] = rail[i + 1] ?? [];
    plat.set([ax, az, bx - ax, bz - az, Math.hypot(bx - ax, bz - az) || 1, ay, by - ay], i * 7);
  }
  let caseLue = NaN;
  /** @type {number[]} */
  let segments = [];
  /** @param {number} x @param {number} y @param {number} z @param {string} quoi @param {boolean} [partout] sans regarder la hauteur */
  const point = (x, y, z, quoi, partout = false) => {
    const c = cle(x, z);
    if (c !== caseLue) [caseLue, segments] = [c, cases.get(c) ?? []];
    for (const i of segments) {
      const o = i * 7;
      const ex = x - /** @type {number} */ (plat[o]);
      const ez = z - /** @type {number} */ (plat[o + 1]);
      const dx = /** @type {number} */ (plat[o + 2]);
      const dz = /** @type {number} */ (plat[o + 3]);
      const L = /** @type {number} */ (plat[o + 4]);
      const t = (ex * dx + ez * dz) / (L * L);
      // Au droit du segment seulement (un peu plus, pour l'extérieur des virages) : le long d'une rampe, ce qui est
      // devant n'est pas à côté.
      if (t < -0.3 || t > 1.3) continue;
      const h = y - (/** @type {number} */ (plat[o + 5]) + /** @type {number} */ (plat[o + 6]) * t);
      if (partout ? Math.abs(h) > 2.5 : h < BORDS.bas || h > BORDS.haut) continue;
      const u = (ex * -dz + ez * dx) / L;
      const cote = u > 0 ? droite : gauche;
      if (Math.abs(u) >= (cote[i] ?? 0) || Math.abs(u) > R) continue;
      cote[i] = Math.abs(u);
      /** @type {string[]} */ (nature[u > 0 ? 1 : 0])[i] = quoi;
    }
  };
  const pres = (/** @type {number[]} */ v) => {
    const [x0, x1, z0, z1] = [Math.min(v[0] ?? 0, v[3] ?? 0, v[6] ?? 0), Math.max(v[0] ?? 0, v[3] ?? 0, v[6] ?? 0), Math.min(v[2] ?? 0, v[5] ?? 0, v[8] ?? 0), Math.max(v[2] ?? 0, v[5] ?? 0, v[8] ?? 0)];
    // Grand triangle : trié en le coupant.
    if (x1 - x0 > 32 || z1 - z0 > 32) return true;
    for (let x = x0; x < x1 + 4; x += 4) for (let z = z0; z < z1 + 4; z += 4) if (cases.has(cle(Math.min(x, x1), Math.min(z, z1)))) return true;
    return false;
  };
  // Un point du rail tous les 30 m environ : le tri des grands triangles.
  const saut = Math.max(1, Math.round(30 / route.step));
  const jalons = rail.filter((_, i) => i % saut === 0 || i === n);
  /**
   * Triangle coupé au milieu de son plus grand côté jusqu'à 40 cm ; loin de la route, écarté.
   * @param {number} ax @param {number} ay @param {number} az @param {number} bx @param {number} by @param {number} bz
   * @param {number} cx @param {number} cy @param {number} cz @param {string} role
   */
  const fendre = (ax, ay, az, bx, by, bz, cx, cy, cz, role) => {
    const ab = Math.hypot(ax - bx, ay - by, az - bz);
    const bc = Math.hypot(bx - cx, by - cy, bz - cz);
    const ca = Math.hypot(cx - ax, cy - ay, cz - az);
    const long = Math.max(ab, bc, ca);
    const [gx, gz] = [(ax + bx + cx) / 3, (az + bz + cz) / 3];
    const rayon = Math.max(Math.hypot(ax - gx, az - gz), Math.hypot(bx - gx, bz - gz), Math.hypot(cx - gx, cz - gz));
    // Les petits morceaux ont déjà un parent près de la route : `point` les trie.
    if (rayon > 16) {
      const portee = R + rayon + 30;
      if (!jalons.some(([x = 0, z = 0]) => Math.abs(x - gx) < portee && Math.abs(z - gz) < portee)) return;
    } else if (rayon > 1) {
      const p = index.proche(gx, gz, R + rayon);
      if (p.i < 0) return;
      const y = rail[p.i]?.[2] ?? 0;
      // Marge en hauteur : la pente du rail (20 % au plus) sur la taille du triangle.
      const marge = 0.2 * (R + rayon) + 0.5;
      if (Math.max(ay, by, cy) < y + BORDS.bas - marge || Math.min(ay, by, cy) > y + BORDS.haut + marge) return;
    }
    if (long <= 0.4) {
      point(ax, ay, az, role);
      point(bx, by, bz, role);
      point(cx, cy, cz, role);
    } else if (ab === long) {
      const [mx, my, mz] = [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2];
      fendre(ax, ay, az, mx, my, mz, cx, cy, cz, role);
      fendre(mx, my, mz, bx, by, bz, cx, cy, cz, role);
    } else if (bc === long) fendre(bx, by, bz, cx, cy, cz, ax, ay, az, role);
    else fendre(cx, cy, cz, ax, ay, az, bx, by, bz, role);
  };
  for (const m of maillages) {
    if (!DURS.has(m.role)) continue;
    const p = m.positions;
    const nb = m.index ? m.index.length : p.length / 3;
    for (let t = 0; t + 2 < nb; t += 3) {
      /** @type {number[]} */
      const v = [];
      for (let k = 0; k < 3; k += 1) {
        const o = (m.index ? (m.index[t + k] ?? 0) : t + k) * 3;
        v.push(p[o] ?? 0, p[o + 1] ?? 0, p[o + 2] ?? 0);
      }
      const [ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0, cx = 0, cy = 0, cz = 0] = v;
      if (pres(v)) fendre(ax, ay, az, bx, by, bz, cx, cy, cz, m.role);
    }
  }
  for (const c of route.chunks) {
    const [ox = 0, oy = 0, oz = 0] = /** @type {number[]} */ (c.origin);
    for (const [genre, l] of Object.entries(/** @type {Record<string, number[]>} */ (c.instances))) {
      for (let k = 0; k + 4 < l.length; k += 5) {
        const [dx = 0, dy = 0, dz = 0, echelle = 1, cap = 0] = l.slice(k, k + 5);
        const [x, y, z] = [ox + dx, oy + dy, oz + dz];
        const [cos, sin] = [Math.cos(cap), Math.sin(cap)];
        if (genre === 'etal') {
          for (let u = -ETAL.long; u <= ETAL.long + 1e-9; u += ETAL.long / 10) for (const w of [-ETAL.large, ETAL.large]) point(x + cos * u + sin * w, y, z - sin * u + cos * w, genre, true);
          continue;
        }
        if (genre === 'portique') {
          for (const u of [-PORTIQUE.face, PORTIQUE.face]) for (const w of [-PORTIQUE.long, 0, PORTIQUE.long]) point(x + cos * u + sin * w, y, z - sin * u + cos * w, genre, true);
          continue;
        }
        const r = (genre === 'lampadaire' && route.modeles?.lampadaire === 'lanterne' ? RAYON_LANTERNE : (/** @type {Record<string, number>} */ (RAYONS)[genre] ?? 0.3)) * echelle;
        for (let a = 0; a < 12; a += 1) point(x + r * Math.cos((a * Math.PI) / 6), y, z + r * Math.sin((a * Math.PI) / 6), genre, true);
      }
    }
  }
  /** @type {Map<string, number>} */
  const natures = new Map();
  for (const l of nature) for (const q of l) if (q) natures.set(q, (natures.get(q) ?? 0) + 1);
  return { gauche, droite, natures };
}

/** Section sous le segment `i` du rail : la plus large quand il en touche deux. @param {any} route @param {number} i */
function sectionsDe(route, i) {
  const [a, b] = [i * route.step, (i + 1) * route.step];
  const l = route.sections.filter((/** @type {any} */ s) => s.to > a + 1e-6 && s.from < b - 1e-6);
  return { demi: Math.max(...l.map((/** @type {any} */ s) => s.width)) / 2, urbain: route.modeles?.trottoirs !== false && l.every((/** @type {any} */ s) => s.urban) };
}

/**
 * Place permise au-delà du bord de la chaussée déclarée (largeur de la section), par segment du rail : jusqu'à
 * l'obstacle, sans dépasser `mordre` ni le trottoir ou l'accotement dessiné.
 * @param {any} route @param {ReturnType<typeof obstacles>} obs @param {(s: number) => number} rive demi-chaussée dessinée
 */
export function placePermise(route, obs, rive) {
  return [obs.gauche, obs.droite].map((d, c) =>
    Array.from(d, (v, i) => {
      if (route.piste) {
        // Piste fermée (tools/maps/vibreurs.mjs) : le dégagement entier, jusqu'à la glissière ou au mur de pneus.
        const l = route.piste.place[c];
        const place = Math.min(...[i, i + 1].map((k) => rive(k * route.step) + (l[Math.min(l.length - 1, Math.round((k / d.length) * (l.length - 1)))] ?? 0)));
        return Math.max(0, Math.min(v, place) - BORDS.garde - sectionsDe(route, i).demi);
      }
      const s = sectionsDe(route, i);
      const dehors = Math.min(rive(i * route.step), rive((i + 1) * route.step)) + (s.urbain ? TROTTOIR : ACCOTEMENT);
      return Math.max(0, Math.min(BORDS.mordre, v - BORDS.garde - s.demi, dehors - BORDS.garde - s.demi));
    }),
  );
}

/**
 * Place permise réduite au passage du véhicule entier, puis adoucie le long de la route : une valeur tous les `pas`.
 * @param {any} route @param {number[]} permis par segment du rail @param {number} n @param {number} pas
 */
export function adoucirPlace(route, permis, n, pas) {
  const m = permis.length;
  const portee = BORDS.demiLongueur + pas;
  const v = Array.from({ length: n }, (_, k) => {
    let mini = Infinity;
    for (let i = Math.floor((k * pas - portee) / route.step); i * route.step < k * pas + portee; i += 1) {
      if (!route.loop && (i < 0 || i >= m)) continue;
      mini = Math.min(mini, permis[((i % m) + m) % m] ?? 0);
    }
    return mini;
  });
  // Pente bornée, dans les deux sens (deux tours en boucle).
  for (const sens of [1, -1])
    for (let q = 1; q < n * 2; q += 1) {
      const k = sens > 0 ? q : 2 * n - 1 - q;
      if (!route.loop && k % n === (sens > 0 ? 0 : n - 1)) continue;
      v[k % n] = Math.min(v[k % n] ?? 0, (v[(k - sens + n) % n] ?? 0) + BORDS.pente * pas);
    }
  return v;
}

/**
 * `MapRoute.bords` : la place permise, réduite au passage du véhicule entier et d'une maille à l'autre (l'interpolation
 * du rail ne dépasse jamais la place réelle), puis adoucie le long de la route.
 * @param {any} route sans `bords`
 * @param {Maillage[]} maillages
 * @param {number} pasProfil écart entre deux profils, m
 * @param {(s: number) => { rive: number, bordure: number }} profil demi-chaussée dessinée et bordure à l'abscisse s
 */
export function bordsDe(route, maillages, pasProfil, profil) {
  const L = route.length;
  // En boucle, un nombre entier de mailles : la dernière rejoint la première.
  const n = route.loop ? Math.round(L / pasProfil) : Math.ceil(L / pasProfil - 1e-6) + 1;
  const pas = route.loop ? L / n : pasProfil;
  const obs = obstacles(route, maillages);
  const cm = (/** @type {number} */ v) => Math.round(v * 100) / 100;
  const profils = Array.from({ length: n }, (_, k) => profil(Math.min(L, k * pas)));
  const rive = profils.map((p) => cm(p.rive));
  const permis = placePermise(route, obs, (s) => lireBord(rive, pas, Math.min(s, L), route.loop));
  const [gauche, droite] = permis.map((p) => adoucirPlace(route, p, n, pas).map((x) => Math.floor(x * 100 + 1e-9) / 100));
  return { bords: { pas, gauche: gauche ?? [], droite: droite ?? [], bordure: profils.map((p) => cm(p.bordure)), rive }, obstacles: obs };
}

/** Valeur d'une liste de `bords` à l'abscisse s, comme le rail la lit (src/drive/rail.ts). @param {number[]} l @param {number} pas @param {number} s @param {boolean} loop */
export function lireBord(l, pas, s, loop) {
  const u = s / pas;
  const i = Math.min(l.length - 1, Math.floor(u));
  const a = l[i] ?? 0;
  return a + ((l[loop ? (i + 1) % l.length : i + 1] ?? a) - a) * (u - i);
}

/**
 * Contrôle des bords d'une route : longueur, valeurs, variation par mètre, et le flanc jamais dans un obstacle.
 * @param {any} route @param {Maillage[]} maillages décor permanent compris
 */
export function verifierBords(route, maillages) {
  /** @type {string[]} */
  const erreurs = [];
  const b = route.bords;
  if (!b) return { erreurs: ['route : bords absents (npm run maps:build)'], resume: '' };
  const n = route.loop ? Math.round(route.length / b.pas) : Math.ceil(route.length / b.pas - 1e-6) + 1;
  for (const nom of ['gauche', 'droite', 'bordure', 'rive']) if (b[nom]?.length !== n) erreurs.push(`bords.${nom} : ${b[nom]?.length} valeurs au lieu de ${n}`);
  if (erreurs.length) return { erreurs, resume: '' };
  const obs = obstacles(route, maillages);
  const permis = placePermise(route, obs, (s) => lireBord(b.rive, b.pas, Math.min(s, route.length), route.loop));
  /** @type {string[]} */
  const parts = [];
  [b.gauche, b.droite].forEach((l, c) => {
    const nom = c ? 'droite' : 'gauche';
    // Place comptée depuis la rive, qui déborde la section d'un demi-mètre au plus là où la piste s'élargit.
    const max = route.piste ? Math.max(...route.piste.place.flat()) + 0.5 : BORDS.mordre;
    if (l.some((/** @type {number} */ v) => !(v >= 0 && v <= max))) erreurs.push(`bords.${nom} : valeur hors de 0 à ${max} m`);
    const raide = l.findIndex((/** @type {number} */ v, /** @type {number} */ k) => (route.loop || k + 1 < l.length) && Math.abs(v - l[(k + 1) % l.length]) > BORDS.pente * b.pas + 0.011);
    if (raide >= 0) erreurs.push(`bords.${nom} : varie de plus de ${BORDS.pente} m par mètre vers ${Math.round(raide * b.pas)} m`);
    const m = permis[c]?.length ?? 0;
    const demi = Math.floor(BORDS.demiLongueur / route.step);
    for (let i = 0; i < m; i += 1) {
      const v = lireBord(l, b.pas, i * route.step, route.loop);
      const faute = Array.from({ length: demi * 2 + 1 }, (_, k) => i + k - demi).find((j) => (route.loop || (j >= 0 && j < m)) && v > (permis[c]?.[((j % m) + m) % m] ?? 0) + 0.02);
      if (faute !== undefined) {
        erreurs.push(`bords.${nom} : à ${Math.round(i * route.step)} m, ${v.toFixed(2)} m de place mais un obstacle ou le bord du trottoir à ${(permis[c]?.[((faute % m) + m) % m] ?? 0).toFixed(2)} m`);
        break;
      }
    }
    parts.push(`${nom} ${[0.5, 1, 1.5].map((q) => `${Math.round((100 * l.filter((/** @type {number} */ v) => v >= q - 0.011).length) / l.length)} % à ${q} m`).join(', ')}`);
  });
  return { erreurs, resume: `place au-delà de la chaussée : ${parts.join(' ; ')}` };
}
