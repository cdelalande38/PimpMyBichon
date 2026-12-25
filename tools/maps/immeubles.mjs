// @ts-check
// Immeubles de pierre d'une ville à toits de zinc : hauteurs calées sur un nombre entier d'étages,
// mitoyens sans mur, comble à la mansarde, souches de cheminées, corniche et balcons filants en relief
// au premier rang. Fenêtres, volets et devantures sont dessinés par la matière
// (src/drive/scene/pierre.ts) ; rien n'est propre à une ville. Un mur que la route ne voit jamais
// (cours, rangs cachés) n'est pas écrit : c'est plus de la moitié du bâti d'une ville dense.

import { aire, boite, dansPolygone, hasard } from './geom2d.mjs';
import { centre, contour, dalle, extruder, mansarde, volume } from './volumes.mjs';

/** Rez-de-chaussée et étage courant, m (mêmes nombres dans pierre.ts). */
export const REZ = 4.2;
export const ETAGE = 3.2;
const TRAVEE = 2.9;
/** Hauteur, m, à partir de laquelle un immeuble `riviera` est une tour à balcons filants. */
const TOUR = 25;
/** Mur commun : écart toléré entre deux contours voisins, m. */
const JOINT = 0.7;

/** Rayons par œil, et leur portée, m. */
const RAYONS = 1440;
const PORTEE = 900;
/** Ce qui dépasse l'égout (comble, cheminées), m : compté pour être vu, pas pour cacher. */
const DEPASSE = 5;
/** Au-delà de cette distance, m, un mur ne compte que s'il dépasse d'au moins cette pente : deux pixels au téléphone. */
const LOIN = 300;
const PENTE_LOIN = 0.007;

/**
 * Côtés vus depuis la route. De chaque œil partent des rayons ; un mur tourné vers l'œil est vu si son
 * sommet dépasse, en pente, tout ce qui le précède sur le rayon.
 * @param {Array<{ an: number[][], egout: number }>} batis contours trigonométriques, altitude de l'égout
 * @param {number[][]} yeux [x, z, altitude]
 * @returns {Uint8Array[]} par bâtiment, 1 par côté vu
 */
export function cotesVus(batis, yeux) {
  const C = 30;
  /** Côtés : bâtiment, côté, x0, z0, dx, dz. @type {number[]} */
  const cotes = [];
  /** @type {Map<number, number[]>} */
  const grille = new Map();
  const cle = (/** @type {number} */ i, /** @type {number} */ j) => (i + 4096) * 8192 + j + 4096;
  batis.forEach((b, k) =>
    b.an.forEach((p, i) => {
      const q = /** @type {number[]} */ (b.an[(i + 1) % b.an.length]);
      const [x0 = 0, z0 = 0] = p;
      const [x1 = 0, z1 = 0] = q;
      const id = cotes.length;
      cotes.push(k, i, x0, z0, x1 - x0, z1 - z0);
      for (let x = Math.floor(Math.min(x0, x1) / C); x <= Math.floor(Math.max(x0, x1) / C); x += 1)
        for (let z = Math.floor(Math.min(z0, z1) / C); z <= Math.floor(Math.max(z0, z1) / C); z += 1) {
          const c = grille.get(cle(x, z));
          if (c) c.push(id);
          else grille.set(cle(x, z), [id]);
        }
    }),
  );
  const vus = batis.map((b) => new Uint8Array(b.an.length));
  const plafond = Math.max(...batis.map((b) => b.egout)) + DEPASSE;
  // À plat pour aller vite : des millions de cases traversées.
  const plat = Float64Array.from(cotes);
  const vides = new Int32Array(0);
  /** @type {Map<number, Int32Array>} */
  const cases = new Map([...grille].map(([c, l]) => [c, Int32Array.from(l)]));
  /** Impacts d'une case, triés par distance. */
  const plein = Math.max(1, ...Array.from(cases.values(), (l) => l.length));
  const [loin, qui] = [new Float64Array(plein), new Int32Array(plein)];
  for (const [ox = 0, oz = 0, oy = 0] of yeux)
    for (let r = 0; r < RAYONS; r += 1) {
      const a = (2 * Math.PI * (r + 0.5)) / RAYONS;
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      let [i, j] = [Math.floor(ox / C), Math.floor(oz / C)];
      const [si, sj] = [dx > 0 ? 1 : -1, dz > 0 ? 1 : -1];
      let ti = ((i + (dx > 0 ? 1 : 0)) * C - ox) / dx;
      let tj = ((j + (dz > 0 ? 1 : 0)) * C - oz) / dz;
      let t0 = 0;
      let pente = -Infinity;
      while (t0 < PORTEE && pente * Math.max(t0, 1) < plafond - oy) {
        const t1 = Math.min(ti, tj);
        let nb = 0;
        for (const id of cases.get(cle(i, j)) ?? vides) {
          const x0 = /** @type {number} */ (plat[id + 2]);
          const z0 = /** @type {number} */ (plat[id + 3]);
          const ex = /** @type {number} */ (plat[id + 4]);
          const ez = /** @type {number} */ (plat[id + 5]);
          const det = dz * ex - dx * ez;
          if (Math.abs(det) < 1e-9) continue;
          const t = ((z0 - oz) * ex - (x0 - ox) * ez) / det;
          // Un impact ne compte que dans sa case : un côté long passe par plusieurs.
          if (!(t > 0.01 && t >= t0 && t < t1)) continue;
          const s = ((z0 - oz) * dx - (x0 - ox) * dz) / det;
          if (!(s >= 0 && s <= 1)) continue;
          // Rangé à sa place ; à égalité, dans l'ordre des côtés.
          let p = nb;
          for (; p > 0 && /** @type {number} */ (loin[p - 1]) > t; p -= 1) {
            loin[p] = /** @type {number} */ (loin[p - 1]);
            qui[p] = /** @type {number} */ (qui[p - 1]);
          }
          loin[p] = t;
          qui[p] = id;
          nb += 1;
        }
        for (let p = 0; p < nb; p += 1) {
          const t = /** @type {number} */ (loin[p]);
          const id = /** @type {number} */ (qui[p]);
          const k = /** @type {number} */ (plat[id]);
          const { egout } = /** @type {{ egout: number }} */ (batis[k]);
          // Extérieur du côté : (dz, −dx) ; tourné vers l'œil quand le rayon entre.
          const entre = dx * /** @type {number} */ (plat[id + 5]) - dz * /** @type {number} */ (plat[id + 4]) < 0;
          if (entre && (egout + DEPASSE - oy) / t > pente + (t > LOIN ? PENTE_LOIN : 0)) /** @type {Uint8Array} */ (vus[k])[/** @type {number} */ (plat[id + 1])] = 1;
          pente = Math.max(pente, (egout - oy) / t);
        }
        t0 = t1;
        if (ti < tj) {
          i += si;
          ti += C / Math.abs(dx);
        } else {
          j += sj;
          tj += C / Math.abs(dz);
        }
      }
    }
  return vus;
}

/** Hauteur à l'égout calée sur des étages entiers. @param {number} h @param {number} [max] étages au plus @returns {{ h: number, n: number }} n : étages au-dessus du rez-de-chaussée */
export function etager(h, max = 9) {
  const n = Math.max(1, Math.min(max, Math.round((h - REZ) / ETAGE)));
  return { h: REZ + n * ETAGE, n };
}

/**
 * @typedef {object} Immeuble
 * @property {number[][]} an contour trigonométrique
 * @property {number} h hauteur à l'égout donnée
 * @property {number} y sol
 * @property {number} bas pied des murs (sous le sol)
 * @property {number} graine de 0 à 1
 * @property {boolean} devant premier rang : relief de façade et cheminées
 * @property {boolean} [rive] premier rang d'un quai : éclairé d'en bas même loin de la route
 * @property {boolean} boutique devantures au rez-de-chaussée
 * @property {boolean} annexe appentis, garage, kiosque : ni étage ni comble
 */

/**
 * @param {Immeuble[]} liste
 * @param {(x: number, z: number) => import('./volumes.mjs').Volumes} maille
 * @param {number[][]} yeux points de vue de la route [x, z, altitude] : ce qu'aucun ne voit n'est pas écrit
 * @param {'ocre' | 'enduits' | 'balcons' | 'riviera'} [facades] `ocre` : enduits de couleur, persiennes et toits de tuiles à faible pente ; `enduits` : façades de couleur, le reste comme la pierre et le zinc ; `balcons` : comme `ocre`, avec garde-corps de fer et stores aux boutiques ; `riviera` : façades claires à persiennes, et tours à balcons filants dès TOUR mètres
 * @param {{ bandeaux?: number, combles?: 'bornes' }} [o] carte.json, « fabrication » : bandeaux : distance à la route, m, au-delà de laquelle celui du premier étage (22 cm)
 *   n'est plus écrit (donnée, il perd aussi son dessous) ; combles bornes : sans pointe au bout d'un mitoyen (volumes.mjs, retrait)
 */
export function batirImmeubles(liste, maille, yeux, facades, o = {}) {
  const bandeaux = o.bandeaux ?? Infinity;
  const balcons = facades === 'balcons';
  const riviera = facades === 'riviera';
  const ocre = facades === 'ocre' || balcons || riviera;
  /** Troisième octet de la teinte détournée : devanture, et façade de couleur (décalage d'un quart, src/drive/scene/pierre.ts, d'un huitième, brique.ts, ou entre les deux, tours.ts ; bords de l'octet, riviera.ts). @param {boolean} boutique */
  const [plein, vitrine] = riviera ? [12, 243] : balcons ? [56, 199] : ocre ? [64, 191] : facades === 'enduits' ? [32, 223] : [0, 255];
  const code = (/** @type {boolean} */ boutique, tour = false) => (tour ? (boutique ? 250 : 5) : boutique ? vitrine : plein);
  const C = 40;
  /** @type {Map<string, number[]>} */
  const grille = new Map();
  const batis = liste.map((b, i) => {
    const an = contour(b.an, 0.45);
    // Bas et assez grand : un rez-de-chaussée avec ses baies ; l'appentis seul reste de pierre nue.
    const plainpied = !b.annexe && b.h < 5.6 && b.h > 3;
    const e = plainpied ? { h: REZ, n: 0 } : b.annexe || b.h < 5.6 ? { h: Math.max(2.6, b.h), n: 0 } : etager(b.h, riviera ? 40 : 9);
    const bo = boite([an]);
    for (let x = Math.floor((bo[0] - 1) / C); x <= Math.floor((bo[2] + 1) / C); x += 1)
      for (let z = Math.floor((bo[1] - 1) / C); z <= Math.floor((bo[3] + 1) / C); z += 1) {
        const k = `${x}|${z}`;
        const l = grille.get(k);
        if (l) l.push(i);
        else grille.set(k, [i]);
      }
    return { ...b, an, h: e.h, n: e.n, tour: riviera && b.h >= TOUR, plainpied, egout: b.y + e.h, bo };
  });
  /** Bâtiment qui occupe un point, autre que i. @param {number} x @param {number} z @param {number} i */
  const voisin = (x, z, i) => {
    for (const k of grille.get(`${Math.floor(x / C)}|${Math.floor(z / C)}`) ?? []) {
      if (k === i) continue;
      const v = /** @type {typeof batis[0]} */ (batis[k]);
      if (x >= v.bo[0] && x <= v.bo[2] && z >= v.bo[1] && z <= v.bo[3] && dansPolygone(x, z, [v.an])) return v;
    }
    return null;
  };
  const vus = cotesVus(batis, yeux);
  let caches = 0;
  batis.forEach((b, i) => {
    const { an } = b;
    const s = Math.abs(aire(an));
    if (an.length < 3 || s < 6) return;
    const vu = /** @type {Uint8Array} */ (vus[i]);
    if (!vu.includes(1)) {
      caches += 1;
      return;
    }
    // Dessus plat : seulement s'il passe sous un œil proche.
    const dessus = yeux.some(([x = 0, z = 0, y = 0]) => y > b.egout + (b.n ? ETAGE : 0) && Math.hypot(x - (an[0]?.[0] ?? 0), z - (an[0]?.[1] ?? 0)) < 400);
    const [cx = 0, cz = 0] = centre(an);
    const m = maille(cx, cz);
    const g = Math.round(b.graine * 255);
    const pierre = /** @type {const} */ ({ style: 'pierre', teinte: ocre ? '#b98a5e' : '#c3b79e' });
    const tuiles = /** @type {import('./volumes.mjs').Face} */ ({ style: 'tuile', teinte: /** @type {string} */ (['#a5603c', '#b27048', '#95553a'][g % 3]) });
    // Façades d'enduit éclairées par en bas au premier rang, plus ou moins.
    m.lumiere = ocre && (b.devant || b.rive) ? 1 + Math.floor(b.graine * 2.99) : 0;
    if (b.plainpied) {
      an.forEach((p, k) => {
        const q = /** @type {number[]} */ (an[(k + 1) % an.length]);
        if (vu[k]) extruderPan(m, p, q, b, Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)), [g, 0, code(b.boutique)]);
      });
      dalle(m, an, b.egout, ocre ? tuiles : { style: 'zinc', teinte: '#6f7882' });
      return;
    }
    if (!b.n) {
      volume(m, { an, y0: b.bas, y1: b.egout, mur: pierre, couvert: ocre ? tuiles : { style: 'zinc', teinte: '#6f7882' } });
      return;
    }
    /** Retrait du comble par côté : nul sur un mitoyen. @type {number[]} */
    const ecarts = [];
    /** Mitoyen de même hauteur : pas de pignon. @type {boolean[]} */
    const colles = [];
    const enComble = b.h <= 29 && s >= 24;
    an.forEach((p, k) => {
      const q = /** @type {number[]} */ (an[(k + 1) % an.length]);
      const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)) || 1;
      const ux = ((q[0] ?? 0) - (p[0] ?? 0)) / L;
      const uz = ((q[1] ?? 0) - (p[1] ?? 0)) / L;
      const v = [0.2, 0.5, 0.8].map((t) => voisin((p[0] ?? 0) + ux * L * t + uz * JOINT, (p[1] ?? 0) + uz * L * t - ux * JOINT, i));
      const contre = v.filter((x) => x !== null).length >= 2 ? Math.min(...v.map((x) => x?.egout ?? Infinity)) : -Infinity;
      const libre = contre === -Infinity;
      ecarts.push(libre ? 1.35 : 0);
      colles.push(!libre && Math.abs(contre - b.egout) < 0.6);
      if (!vu[k]) return;
      if (libre) {
        // Teinte détournée : graine, étages, devanture (style « immeuble »).
        // Pied d'une tour vue de la route : un socle de deux niveaux, dessiné comme les immeubles, avec ses vitrines.
        const socle = b.tour && b.devant && L > 5 ? b.y + REZ + ETAGE : -Infinity;
        if (socle > b.y) extruderPan(m, p, q, { ...b, egout: socle }, L, [g, 16, code(b.boutique)]);
        extruderPan(m, p, q, { ...b, bas: Math.max(b.bas, socle) }, L, [g, Math.min(255, b.n * 16), code(b.boutique, b.tour)]);
        // Au bord du trottoir, une saillie plus courte : la rue passe parfois à la hauteur des balcons.
        const saillie = riviera && yeux.some(([x = 0, z = 0]) => Math.hypot(x - (p[0] ?? 0) - (ux * L) / 2, z - (p[1] ?? 0) - (uz * L) / 2) < 12 + L / 2) ? 0.35 : 0.75;
        if (b.tour) {
          if (b.devant && L > 5) {
            dalles(m, p, q, b, ux, uz, saillie);
            relief(m, p, q, { ...b, n: 1, egout: socle }, ux, uz, ocre, false, false, true, saillie);
          }
        } else if (b.devant && L > 5) {
          const [mx, mz] = [(p[0] ?? 0) + (ux * L) / 2, (p[1] ?? 0) + (uz * L) / 2];
          relief(m, p, q, b, ux, uz, ocre, yeux.some(([x = 0, z = 0]) => Math.hypot(x - mx, z - mz) < bandeaux + L / 2), bandeaux === Infinity, balcons || riviera, saillie);
        }
      } else {
        if (contre < b.egout - 0.6) {
          // Pignon : un étage dépasse au moins, des fenêtres ; sinon le mur reste nu.
          if (b.egout - contre > ETAGE) extruderPan(m, p, q, { ...b, bas: contre - 0.3 }, L, [g, Math.min(255, b.n * 16), code(false, b.tour)]);
          else {
            m.peindre(ocre ? '#b08258' : '#b4a88f', 'uni');
            m.carre([[p[0] ?? 0, contre - 0.3, p[1] ?? 0], [p[0] ?? 0, b.egout, p[1] ?? 0], [q[0] ?? 0, b.egout, q[1] ?? 0], [q[0] ?? 0, contre - 0.3, q[1] ?? 0]]);
          }
        }
        // Souches de cheminées en crête du mur mitoyen, une fois par mur.
        if (b.devant && L > 7 && hasard(Math.round((p[0] ?? 0) + (q[0] ?? 0)), Math.round((p[1] ?? 0) + (q[1] ?? 0))) > 0.2) {
          for (const t of L > 14 ? [0.32, 0.68] : [0.5]) {
            const l = riviera ? 0.8 : 1.5;
            const [x, z] = [(p[0] ?? 0) + ux * L * t - uz * 0.35, (p[1] ?? 0) + uz * L * t + ux * 0.35];
            const an2 = contour([[-l, -0.3], [l, -0.3], [l, 0.3], [-l, 0.3]].map(([a = 0, c = 0]) => [x + ux * a - uz * c, z + uz * a + ux * c]));
            // Pied au faîte du comble ; sans comble (plus de 29 m de haut), au toit plat.
            const y = b.egout + (ocre ? (s >= 24 ? 1.2 : 0) : enComble ? ETAGE : 0);
            // Riviera : le pied part du haut du mur, sous la terrasse comme sous le comble en retrait.
            extruder(m, an2, riviera ? b.egout - 0.2 : y - 0.2, riviera ? b.egout + 2 : y + 1.7, { style: 'uni', teinte: riviera ? '#c2a078' : '#a8674a' });
          }
        }
      }
    });
    const teinte = /** @type {[number, number, number]} */ ([[104, 114, 126], [116, 124, 133], [92, 101, 113]][g % 3] ?? [104, 114, 126]);
    const couvert = /** @type {import('./volumes.mjs').Face} */ ({ style: 'zinc', teinte });
    // Riviera : toit de tuiles sur les petits immeubles, sinon une terrasse derrière son muret.
    if (riviera && (b.tour || b.n > 5 || b.graine > 0.6)) {
      m.lumiere = 0;
      an.forEach((p, k) => {
        const q = /** @type {number[]} */ (an[(k + 1) % an.length]);
        if (!vu[k] || colles[k]) return;
        m.peindre('#cdbd9c', 'uni');
        m.carre([[p[0] ?? 0, b.egout, p[1] ?? 0], [p[0] ?? 0, b.egout + 1, p[1] ?? 0], [q[0] ?? 0, b.egout + 1, q[1] ?? 0], [q[0] ?? 0, b.egout, q[1] ?? 0]]);
      });
      if (dessus) dalle(m, an, b.egout + 0.3, { style: 'uni', teinte: '#a89880' });
      if (b.devant && s > 120) edicule(m, an, b);
    } else if (ocre) {
      if (s >= 24) mansarde(m, an, b.egout, 1.7, { borne: o.combles === 'bornes', ecarts: ecarts.map((e) => (e ? 4.2 : 0)), sans: colles.map((c, k) => c || !vu[k]), brisis: tuiles, dessus: dessus ? tuiles : null, mitoyen: { style: 'uni', teinte: '#a87a52' } });
    } else if (enComble) mansarde(m, an, b.egout, ETAGE, { ecarts, sans: colles.map((c, k) => c || !vu[k]), brisis: { style: 'comble', teinte, travee: TRAVEE }, dessus: dessus ? couvert : null });
    else if (dessus) dalle(m, an, b.egout, couvert);
  });
  return { caches };
}

/** Nez de dalle en saillie à chaque étage d'une tour, et son dessous. @param {import('./volumes.mjs').Volumes} m @param {number[]} p @param {number[]} q @param {{ y: number, n: number }} b @param {number} ux @param {number} uz @param {number} e saillie, m : réduite au bord du trottoir */
function dalles(m, p, q, b, ux, uz, e) {
  const [ax, az, bx, bz] = [p[0] ?? 0, p[1] ?? 0, q[0] ?? 0, q[1] ?? 0];
  const [ox, oz] = [uz * e, -ux * e];
  m.peindre('#d8d0c0', 'uni');
  // Le premier étage est au socle, et sa corniche.
  for (let k = 2; k <= b.n; k += 1) {
    const y = b.y + REZ + k * ETAGE;
    m.carre([[ax + ox, y - 0.04, az + oz], [ax + ox, y + 0.2, az + oz], [bx + ox, y + 0.2, bz + oz], [bx + ox, y - 0.04, bz + oz]]);
    m.carre([[ax, y - 0.04, az], [ax + ox, y - 0.04, az + oz], [bx + ox, y - 0.04, bz + oz], [bx, y - 0.04, bz]]);
  }
}

/** Étage en retrait sur une terrasse : le contour réduit autour de son centre. @param {import('./volumes.mjs').Volumes} m @param {number[][]} an @param {{ egout: number, graine: number }} b */
function edicule(m, an, b) {
  const [cx = 0, cz = 0] = centre(an);
  if (!dansPolygone(cx, cz, [an])) return;
  const k = 0.45 + 0.2 * b.graine;
  const petit = an.map(([x = 0, z = 0]) => [cx + (x - cx) * k, cz + (z - cz) * k]);
  volume(m, { an: petit, y0: b.egout, y1: b.egout + 3, mur: { style: 'uni', teinte: '#c9bca2' }, couvert: { style: 'uni', teinte: '#a89880' } });
}

/** Façade d'un immeuble : u en travées, v en mètres depuis le sol. @param {import('./volumes.mjs').Volumes} m @param {number[]} p @param {number[]} q @param {{ bas: number, y: number, egout: number }} b @param {number} L @param {[number, number, number]} donnees */
function extruderPan(m, p, q, b, L, donnees) {
  if (L < 1.8) m.peindre('#cfc3a9', 'uni');
  else m.peindre(donnees, 'immeuble');
  const n = Math.max(1, Math.round(L / TRAVEE));
  m.carre([
    [p[0] ?? 0, b.bas, p[1] ?? 0, 0, b.bas - b.y],
    [p[0] ?? 0, b.egout, p[1] ?? 0, 0, b.egout - b.y],
    [q[0] ?? 0, b.egout, q[1] ?? 0, n, b.egout - b.y],
    [q[0] ?? 0, b.bas, q[1] ?? 0, n, b.bas - b.y],
  ]);
}

/** Corniche et balcons filants en saillie : ce qui se lit d'une façade vue en enfilade. @param {import('./volumes.mjs').Volumes} m @param {number[]} p @param {number[]} q @param {{ y: number, n: number, egout: number, boutique: boolean, graine: number }} b @param {number} ux @param {number} uz @param {boolean} ocre corniche plus saillante, simple bandeau au premier étage @param {boolean} bandeau @param {boolean} dessous le bandeau a un dessous @param {boolean} balcons garde-corps et stores @param {number} saillie du balcon, m */
function relief(m, p, q, b, ux, uz, ocre, bandeau, dessous, balcons, saillie) {
  /** Face et dessous : le dessus ne se voit pas de la route. @param {number} y0 @param {number} y1 @param {number} e saillie @param {string} teinte @param {number} r retrait aux bouts @param {boolean} [plein] avec le dessous */
  const bande = (y0, y1, e, teinte, r, plein = true) => {
    const [ax, az, bx, bz] = [(p[0] ?? 0) + ux * r, (p[1] ?? 0) + uz * r, (q[0] ?? 0) - ux * r, (q[1] ?? 0) - uz * r];
    const [ox, oz] = [uz * e, -ux * e];
    m.peindre(teinte, 'uni');
    m.carre([[ax + ox, y0, az + oz], [ax + ox, y1, az + oz], [bx + ox, y1, bz + oz], [bx + ox, y0, bz + oz]]);
    if (plein) m.carre([[ax, y0, az], [ax + ox, y0, az + oz], [bx + ox, y0, bz + oz], [bx, y0, bz]]);
  };
  if (ocre) {
    bande(b.egout - 0.5, b.egout + 0.1, 0.8, '#c9a878', 0);
    if (bandeau && b.n > 1) bande(b.y + REZ - 0.12, b.y + REZ + 0.14, 0.22, '#c4aa84', 0, dessous);
    if (balcons) garnir(m, p, q, b, ux, uz, bande, saillie);
    return;
  }
  bande(b.egout - 0.45, b.egout + 0.12, 0.55, '#ddd1b7', 0);
  for (const n of b.n >= 4 ? [1, b.n - 1] : b.n > 1 ? [1] : []) bande(b.y + REZ + (n - 1) * ETAGE + 0.02, b.y + REZ + (n - 1) * ETAGE + 0.2, 0.7, '#cdbfa3', 0.4);
}

/**
 * Dalle de balcon filante au premier étage, et stores de toile tendus au-dessus des devantures, par groupes de deux travées.
 * @param {import('./volumes.mjs').Volumes} m @param {number[]} p @param {number[]} q @param {{ y: number, n: number, boutique: boolean, graine: number }} b @param {number} ux @param {number} uz
 * @param {(y0: number, y1: number, e: number, teinte: string, r: number) => void} bande @param {number} saillie
 */
function garnir(m, p, q, b, ux, uz, bande, saillie) {
  if (b.n > 2) bande(b.y + REZ + 0.02, b.y + REZ + 0.18, saillie, '#c8bda6', 0.4);
  if (!b.boutique) return;
  const L = Math.hypot((q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0));
  const n = Math.max(1, Math.round(L / TRAVEE));
  const pas = L / n;
  const toile = /** @type {string} */ (['#7a1f22', '#1f4a38', '#c9b486', '#23344f', '#8a6a2c'][Math.floor(b.graine * 47) % 5]);
  const avance = saillie < 0.5 ? 0.55 : 1.3;
  for (let k = 0; k < n; k += 2) {
    if (hasard(Math.round((p[0] ?? 0) + k * 7), Math.round((p[1] ?? 0) + b.graine * 90)) < 0.45) continue;
    const [t0, t1] = [k * pas + 0.15, Math.min(n, k + 2) * pas - 0.15];
    const P = (/** @type {number} */ t, /** @type {number} */ e, /** @type {number} */ y) => [(p[0] ?? 0) + ux * t + uz * e, b.y + y, (p[1] ?? 0) + uz * t - ux * e];
    m.peindre(toile, 'uni');
    // Toile vue du dessus et de dessous, puis son lambrequin.
    const pente = [P(t0, 0.02, 3.25), P(t1, 0.02, 3.25), P(t1, avance, 2.62), P(t0, avance, 2.62)];
    m.carre(pente);
    m.carre([...pente].reverse());
    m.carre([P(t0, avance, 2.36), P(t0, avance, 2.62), P(t1, avance, 2.62), P(t1, avance, 2.36)]);
  }
}
