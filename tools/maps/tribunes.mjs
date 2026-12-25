// @ts-check
// Ce qui entoure une piste fermée (carte.json, « piste ») : tribunes et leur foule, stands et tour de contrôle, portique
// de départ, passerelles, murs de pneus, grillages, bandes de motifs (jamais un mot ni un logo), panneaux de distance,
// postes de surveillance, éclairage et campements. Tout va dans le rôle « neon » (teinte et style par sommet), dessiné
// par src/drive/scene/circuit.ts : un appel de dessin par tronçon. Déterministe.

import { hasard } from './geom2d.mjs';
import { Pinceau, STYLES } from './neons.mjs';
import { VIBREUR } from './vibreurs.mjs';

/**
 * @typedef {{ s: number, cote: string, longueur: number, rangs: number, ecart: number, toit?: boolean }} Tribune milieu, longueur le long de la piste, écart après la glissière (m)
 * @typedef {{ de: number, a: number, cote: string, ecart: number }} Stands
 * @typedef {{ s: number, cote: string, ecart: number, tentes: number }} Campement
 * @typedef {{ tribunes?: Tribune[], stands?: Stands, depart?: number, passerelles?: number[], campements?: Campement[], eclaires?: number[][], foret?: number[][] }} Decor `foret` : abscisses [de, a] bordées d'une lisière au second plan
 * @typedef {{ x: number, z: number, ux: number, uz: number, ox: number, oz: number, c: number, y: number, s: number, demi: number }} Repere point au bord de la glissière, marche (u), dehors (o), sol de la piste, `demi` : distance à l'axe
 * @typedef {{ conf: Decor, virages: import('./vibreurs.mjs').Virage[], sw: number[], longueur: number, boucle: boolean, pas: number,
 *   rue?: boolean, hors?: (k: number) => boolean, rail: (s: number) => import('./neons.mjs').PointRail, maille: (c: number) => import('./maillage.mjs').Assembleur, sol: (x: number, z: number) => number, libre: (x: number, z: number, marge: number) => boolean,
 *   lampe: (c: number, x: number, y: number, z: number, echelle: number, cap: number) => void, foule: (c: number, x: number, y: number, z: number, cap: number) => void,
 *   lueur: (c: number, x: number, y: number, z: number, teinte: number[]) => void }} Chantier `rue` : circuit en ville (carte.json, « course ») : tout reste derrière la glissière du trottoir, sans mât ni poste ; `hors` : station sans décor (tunnel)
 */

const BETON = [150, 150, 148];
const ACIER = [92, 98, 104];
const TEINTES = [[214, 40, 44], [28, 96, 196], [244, 190, 30], [22, 134, 92], [236, 116, 28], [120, 62, 170]];
const SIEGES = [[190, 40, 44], [226, 178, 44], [40, 92, 168], [220, 220, 214]];
/** Épaisseur du mur de pneus devant la glissière et recul de la glissière dans l'accotement (tools/maps/build.mjs), m. */
const PNEUS = 0.75;
const GLISSIERE = 0.3;
/** Longueur d'un module de tribune ou de stands : chacun suit la pente à sa hauteur, m. */
const MODULE = 22;

/** Façade tournée vers `n`, coins dans un ordre quelconque de rotation. @param {Pinceau} p @param {number[][]} coins @param {number[]} n @param {number[]} uv @param {number[]} teinte @param {number} style @param {number} [variante] */
export function face(p, coins, n, uv, teinte, style, variante) {
  const [a = [], b = [], c = [], d = []] = coins;
  const U = [0, 1, 2].map((k) => (b[k] ?? 0) - (a[k] ?? 0));
  const V = [0, 1, 2].map((k) => (d[k] ?? 0) - (a[k] ?? 0));
  const [ux = 0, uy = 0, uz = 0] = U;
  const [vx = 0, vy = 0, vz = 0] = V;
  const dot = (uy * vz - uz * vy) * (n[0] ?? 0) + (uz * vx - ux * vz) * (n[1] ?? 0) + (ux * vy - uy * vx) * (n[2] ?? 0);
  const [u0 = 0, v0 = 0, u1 = 0, v1 = 0] = uv;
  if (dot >= 0) p.quad([a, b, c, d], uv, teinte, style, variante);
  else p.quad([b, a, d, c], [u1, v0, u0, v1], teinte, style, variante);
}

const RIEN = [0, 0, 0, 0];

/** Outils d'un repère : point (u le long, w dehors, y), parois et boîtes. @param {Pinceau} p @param {Repere} r */
export function atelier(p, r) {
  const P = (/** @type {number} */ u, /** @type {number} */ w, /** @type {number} */ y) => [r.x + r.ux * u + r.ox * w, y, r.z + r.uz * u + r.oz * w];
  const vers = [-r.ox, 0, -r.oz];
  const dos = [r.ox, 0, r.oz];
  const cotes = [[-r.ux, 0, -r.uz], [r.ux, 0, r.uz]];
  /** Paroi parallèle à la piste ; `sens` 1 : vers la piste. */
  const paroi = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ w, /** @type {number} */ y0, /** @type {number} */ y1, /** @type {number[]} */ teinte, /** @type {number} */ style = STYLES.mat, /** @type {number} */ variante = 0, sens = 1, /** @type {number[]} */ uv = [u0, 0, u1, y1 - y0]) =>
    face(p, [P(u0, w, y0), P(u1, w, y0), P(u1, w, y1), P(u0, w, y1)], sens > 0 ? vers : dos, uv, teinte, style, variante);
  /** Dalle de w0 (hauteur ya) à w1 (hauteur yb) ; `haut` : vue de dessus. */
  const dalle = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ w0, /** @type {number} */ w1, /** @type {number} */ ya, /** @type {number} */ yb, /** @type {boolean} */ haut, /** @type {number[]} */ teinte, /** @type {number} */ style = STYLES.mat, /** @type {number} */ variante = 0) =>
    face(p, [P(u0, w0, ya), P(u1, w0, ya), P(u1, w1, yb), P(u0, w1, yb)], [0, haut ? 1 : -1, 0], [u0, 0, u1, w1 - w0], teinte, style, variante);
  const boite = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ w0, /** @type {number} */ w1, /** @type {number} */ y0, /** @type {number} */ y1, /** @type {number[]} */ teinte, /** @type {number} */ style = STYLES.mat, /** @type {number} */ variante = 0) => {
    paroi(u0, u1, w0, y0, y1, teinte, style, variante);
    paroi(u0, u1, w1, y0, y1, teinte, style, variante, -1);
    [u0, u1].forEach((u, k) => face(p, [P(u, w0, y0), P(u, w1, y0), P(u, w1, y1), P(u, w0, y1)], cotes[k] ?? [], [0, 0, w1 - w0, y1 - y0], teinte, style, variante));
    dalle(u0, u1, w0, w1, y1, y1, true, teinte);
  };
  return { P, paroi, dalle, boite, cotes };
}

/** Module d'une tribune : gradins, foule, dossier, toit. @param {Chantier} ch @param {Repere} r @param {Tribune} t @param {number} graine */
function gradins(ch, r, t, graine) {
  const p = new Pinceau(ch.maille(r.c));
  const { P, paroi, dalle, cotes } = atelier(p, r);
  const L = MODULE / 2 - 0.4;
  const [w0, prof, marche] = [t.ecart, 0.86, 0.46];
  const w1 = w0 + t.rangs * prof;
  const sols = [-L, 0, L].flatMap((u) => [w0, (w0 + w1) / 2].map((w) => { const [x = 0, , z = 0] = P(u, w, 0); return ch.sol(x, z); }));
  // Le premier rang voit par-dessus la glissière, et le terrain ne déborde jamais sur les gradins.
  const base = Math.max(r.y + 1.5, ...sols) + 0.3;
  const pied = Math.min(r.y, ...sols) - 2.5;
  const haut = base + t.rangs * marche;
  const siege = SIEGES[Math.floor(hasard(graine, 3) * SIEGES.length)] ?? BETON;
  paroi(-L, L, w0 - 0.1, pied, base + 0.55, TEINTES[graine % TEINTES.length] ?? BETON, STYLES.bande, graine % 4, 1, [0, 0, 2 * L, 1.2]);
  for (let k = 0; k < t.rangs; k += 1) {
    const [w, y] = [w0 + 0.5 + k * prof, base + k * marche];
    paroi(-L, L, w, y - marche, y + 1.34, siege, STYLES.foule, 0, 1, [k * 23, -marche, k * 23 + 2 * L, 1.34]);
  }
  paroi(-L, L, w1 + 0.5, base, haut + 1.6, [70, 74, 80], STYLES.mat);
  paroi(-L, L, w1 + 0.7, pied, haut - 0.8, [104, 110, 116], STYLES.mat, 1, -1);
  paroi(-L, L, w1 + 0.7, haut - 0.8, haut + 1.6, TEINTES[(t.s + 1) % TEINTES.length] ?? BETON, STYLES.bande, graine % 4, -1, [0, 0, 2 * L, 1.7]);
  [-L, L].forEach((u, k) => face(p, [P(u, w0 - 0.1, pied), P(u, w1 + 0.7, pied), P(u, w1 + 0.7, haut + 1.6), P(u, w0 - 0.1, base + 0.55)], cotes[k] ?? [], RIEN, [118, 122, 126], STYLES.mat, 1));
  if (!t.toit) return;
  const [ya, yb] = [haut + 5.2, haut + 3.4];
  dalle(-L - 0.3, L + 0.3, w0 - 1, w1 + 1.2, ya, yb, true, [214, 218, 222]);
  dalle(-L - 0.3, L + 0.3, w0 - 1, w1 + 1.2, ya - 0.25, yb - 0.25, false, [150, 156, 162]);
  paroi(-L - 0.3, L + 0.3, w0 - 1, ya - 0.55, ya + 0.25, TEINTES[t.s % TEINTES.length] ?? BETON, STYLES.mat);
  // Rampes sous le toit : elles éclairent la foule et la piste.
  for (const f of [0.12, 0.5]) dalle(-L + 1, L - 1, w0 + (w1 - w0) * f, w0 + (w1 - w0) * f + 0.35, ya - 0.3 - (ya - yb) * f, ya - 0.3 - (ya - yb) * f, false, [255, 244, 222], STYLES.lumiere, 1);
  for (const u of [-L + 0.5, 0, L - 0.5]) paroi(u - 0.14, u + 0.14, w1 + 0.4, haut, yb, ACIER, STYLES.mat);
  const [x = 0, , z = 0] = P(0, w0 - 2, 0);
  ch.lueur(r.c, x, ya - 1, z, [1, 0.86, 0.66]);
}

/** Module des stands : quatre garages, salons vitrés, terrasse et auvent. @param {Chantier} ch @param {Repere} r @param {Stands} t @param {number} graine */
function garages(ch, r, t, graine) {
  const p = new Pinceau(ch.maille(r.c));
  const { P, paroi, dalle, cotes } = atelier(p, r);
  const L = MODULE / 2;
  const [w0, w1] = [t.ecart, t.ecart + 14];
  const y = r.y + 0.05;
  const pied = Math.min(...[-L, L].flatMap((u) => [w0, w1].map((w) => { const [x = 0, , z = 0] = P(u, w, 0); return ch.sol(x, z); })), r.y) - 3;
  paroi(-L, L, w0, y, y + 4.2, TEINTES[graine % TEINTES.length] ?? BETON, STYLES.stands, 0, 1, [graine * MODULE, 0, (graine + 1) * MODULE, 4.2]);
  paroi(-L, L, w0, pied, y, BETON);
  paroi(-L, L, w0 - 0.6, y + 4.2, y + 7.9, [206, 212, 216], STYLES.stands, 1, 1, [graine * MODULE, 0, (graine + 1) * MODULE, 3.7]);
  dalle(-L, L, w0 - 0.6, w0, y + 4.2, y + 4.2, false, [180, 184, 186]);
  dalle(-L, L, w0 - 0.6, w1, y + 7.9, y + 7.9, true, BETON);
  // Terrasse : deux rangs de spectateurs, puis l'auvent.
  for (const k of [0, 1]) paroi(-L, L, w0 + 0.3 + k, y + 7.5 + 0.35 * k, y + 9.2 + 0.35 * k, [80, 84, 92], STYLES.foule, 0, 1, [graine * 31 + k * 23, -0.4, graine * 31 + k * 23 + MODULE, 1.3]);
  dalle(-L, L, w0 - 2.4, w1, y + 11.6, y + 11, true, [222, 226, 230]);
  dalle(-L, L, w0 - 2.4, w1, y + 11.35, y + 10.75, false, [168, 174, 180]);
  paroi(-L, L, w0 - 2.4, y + 11.2, y + 11.8, [236, 238, 240]);
  dalle(-L + 0.6, L - 0.6, w0 - 1.6, w0 - 1.2, y + 11.2, y + 11.2, false, [255, 246, 228], STYLES.lumiere, 1);
  // Façade arrière, vue depuis l'autre côté de la boucle : garages, salons, puis le bandeau de la terrasse.
  paroi(-L, L, w1, pied, y, BETON, STYLES.mat, 0, -1);
  paroi(-L, L, w1, y, y + 4.2, TEINTES[(graine + 2) % TEINTES.length] ?? BETON, STYLES.stands, 0, -1, [graine * MODULE, 0, (graine + 1) * MODULE, 4.2]);
  paroi(-L, L, w1, y + 4.2, y + 7.9, [206, 212, 216], STYLES.stands, 1, -1, [graine * MODULE, 0, (graine + 1) * MODULE, 3.7]);
  paroi(-L, L, w1, y + 7.9, y + 11, TEINTES[Math.floor(graine / 3) % TEINTES.length] ?? BETON, STYLES.bande, Math.floor(graine / 3) % 4, -1, [0, -0.7, MODULE, 2.4]);
  [-L, L].forEach((u, k) => face(p, [P(u, w0, pied), P(u, w1, pied), P(u, w1, y + 7.9), P(u, w0, y + 7.9)], cotes[k] ?? [], RIEN, [170, 174, 176], STYLES.mat, 1));
  // Muret de la voie des stands et ses pupitres abrités.
  boiteMuret(ch, r, -L, L, graine);
  const [x = 0, , z = 0] = P(0, w0 - 3, 0);
  ch.lueur(r.c, x, y + 5, z, [1, 0.9, 0.74]);
}

/** @param {Chantier} ch @param {Repere} r @param {number} u0 @param {number} u1 @param {number} graine */
function boiteMuret(ch, r, u0, u1, graine) {
  const { boite, paroi, dalle } = atelier(new Pinceau(ch.maille(r.c)), r);
  boite(u0, u1, 1.6, 1.95, r.y - 1.2, r.y + 1.15, [226, 226, 222]);
  if (graine % 2) return;
  dalle(-2.6, 2.6, 1.3, 4, r.y + 3, r.y + 2.7, true, TEINTES[(graine / 2) % TEINTES.length] ?? BETON);
  dalle(-2.6, 2.6, 1.3, 4, r.y + 2.9, r.y + 2.6, false, [60, 62, 66]);
  paroi(-2.4, 2.4, 3.9, r.y + 0.9, r.y + 2.6, [40, 44, 52]);
  paroi(-2.1, 2.1, 3.85, r.y + 1.5, r.y + 2.2, [90, 190, 255], STYLES.lumiere, 0);
}

/** Tour de contrôle : fût, vigie vitrée, toit et mât. @param {Chantier} ch @param {Repere} r @param {number} w */
function tour(ch, r, w) {
  const { P, boite, dalle, paroi } = atelier(new Pinceau(ch.maille(r.c)), r);
  const y = r.y;
  boite(-3, 3, w, w + 6, y - 4, y + 16, [222, 224, 226], STYLES.mat, 1);
  for (let k = 0; k < 4; k += 1) paroi(-0.8, 0.8, w - 0.03, y + 3 + k * 3.2, y + 4.7 + k * 3.2, [255, 214, 150], STYLES.lumiere, 0);
  paroi(-3, 3, w - 0.04, y + 14.6, y + 15.7, TEINTES[0] ?? BETON);
  dalle(-4.6, 4.6, w - 1.8, w + 7.8, y + 16, y + 16, false, [160, 166, 172]);
  boite(-4.6, 4.6, w - 1.8, w + 7.8, y + 16, y + 20.4, [206, 212, 216], STYLES.stands, 2);
  boite(-5.2, 5.2, w - 2.4, w + 8.4, y + 20.4, y + 21, [236, 238, 240]);
  boite(-0.08, 0.08, w + 2.9, w + 3.1, y + 21, y + 27, ACIER);
  boite(-0.2, 0.2, w + 2.8, w + 3.2, y + 27, y + 27.4, [255, 40, 30], STYLES.lumiere, 1);
  const [x = 0, , z = 0] = P(0, w - 4, 0);
  ch.lueur(r.c, x, y + 12, z, [0.7, 0.86, 1]);
}

/**
 * Tablier au-dessus de la piste : passerelle à motifs, ou portique de départ et ses feux.
 * @param {Chantier} ch @param {Repere} d bord droit @param {Repere} g bord gauche @param {number} rang @param {boolean} depart
 */
function passerelle(ch, d, g, rang, depart) {
  const p = new Pinceau(ch.maille(d.c));
  const { P, boite, paroi } = atelier(p, d);
  const [w0, w1] = [-(d.demi + g.demi) - 1.6, 1.6];
  const l = depart ? 0.7 : 1.7;
  // Le tablier est de niveau : son dessous passe le gabarit au plus haut du dévers et de la pente.
  const y = Math.max(d.y, g.y) + (depart ? 6.2 : 5.5);
  const h = depart ? 1.5 : 1.35;
  const teinte = TEINTES[(rang * 2 + (depart ? 0 : 1)) % TEINTES.length] ?? BETON;
  const large = w1 - w0;
  // Deux flancs en travers de la piste, à motifs, le dessous et ses rampes.
  for (const k of [0, 1]) {
    const u = k ? l : -l;
    face(p, [P(u, w0, y), P(u, w1, y), P(u, w1, y + h), P(u, w0, y + h)], [d.ux * (k ? 1 : -1), 0, d.uz * (k ? 1 : -1)], [0, 0, large, h], teinte, STYLES.bande, depart ? 1 : rang % 4);
  }
  face(p, [P(-l, w0, y), P(l, w0, y), P(l, w1, y), P(-l, w1, y)], [0, -1, 0], RIEN, [120, 124, 128], STYLES.mat);
  face(p, [P(-l, w0, y + h), P(l, w0, y + h), P(l, w1, y + h), P(-l, w1, y + h)], [0, 1, 0], RIEN, [120, 124, 128], STYLES.mat);
  for (const k of [-0.7, 0.7]) face(p, [P(l * k - 0.12, w0 + 2, y - 0.03), P(l * k + 0.12, w0 + 2, y - 0.03), P(l * k + 0.12, w1 - 2, y - 0.03), P(l * k - 0.12, w1 - 2, y - 0.03)], [0, -1, 0], RIEN, [255, 240, 214], STYLES.lumiere, 1);
  for (const w of [w0, w1]) {
    const [x = 0, , z = 0] = P(0, w, 0);
    const bas = Math.min(d.y, g.y, ch.sol(x, z)) - 2;
    if (depart) boite(-0.35, 0.35, w - 0.35, w + 0.35, bas, y + h, [210, 214, 218]);
    else {
      // Tour d'escalier, trois volées en biais.
      boite(-l, l, w - (w < 0 ? 2.6 : 0), w + (w < 0 ? 0 : 2.6), bas, y + h + 0.4, [138, 144, 150], STYLES.mat, 1);
      paroi(-l + 0.3, l - 0.3, w < 0 ? w + 0.03 : w - 0.03, y - 2.6, y - 2.2, [255, 226, 180], STYLES.lumiere, 0, w < 0 ? -1 : 1);
    }
  }
  if (depart) {
    // Cinq paires de feux face aux voitures.
    for (let k = -2; k <= 2; k += 1)
      for (const e of [0, 0.62]) {
        const w = (w0 + w1) / 2 + k * 1.3;
        const c = [P(-l - 0.05, w - 0.45, y - 1.5 + e), P(-l - 0.05, w + 0.45, y - 1.5 + e), P(-l - 0.05, w + 0.45, y - 0.95 + e), P(-l - 0.05, w - 0.45, y - 0.95 + e)];
        face(p, c, [-d.ux, 0, -d.uz], RIEN, [20, 20, 22], STYLES.mat);
        const f = [P(-l - 0.08, w - 0.21, y - 1.44 + e), P(-l - 0.08, w + 0.21, y - 1.44 + e), P(-l - 0.08, w + 0.21, y - 1.02 + e), P(-l - 0.08, w - 0.21, y - 1.02 + e)];
        face(p, f, [-d.ux, 0, -d.uz], RIEN, [255, 26, 16], STYLES.lumiere, 1);
      }
  }
  const [x = 0, , z = 0] = P(depart ? -3 : 0, (w0 + w1) / 2, 0);
  ch.lueur(d.c, x, y - 0.6, z, depart ? [1, 0.12, 0.06] : [1, 0.86, 0.62]);
}

/** Campement : tentes, guirlandes entre des mâts, groupes de spectateurs. @param {Chantier} ch @param {Campement} t @param {(s: number, cote: number) => Repere} bord @param {number} rang @param {(x: number, z: number, marge: number) => boolean} libre */
function campement(ch, t, bord, rang, libre) {
  const cote = t.cote === 'gauche' ? -1 : 1;
  /** @type {number[][]} */
  const mats = [];
  let posees = 0;
  for (let k = 0; k < t.tentes * 3 && posees < t.tentes; k += 1) {
    const h = (/** @type {number} */ q) => hasard(rang * 97 + k, q);
    const r = bord(t.s + (k % 7) * 9 - 27 + 5 * h(1), cote);
    const w = t.ecart + Math.floor(k / 7) * 9 + 5 * h(2);
    const [x, z] = [r.x + r.ox * w, r.z + r.oz * w];
    if (!libre(x, z, 5)) continue;
    const y = ch.sol(x, z);
    const p = new Pinceau(ch.maille(r.c));
    const a = h(3) * Math.PI;
    const [ux, uz] = [Math.cos(a), Math.sin(a)];
    const [L, l, haut] = [1.5 + h(4), 1.1 + 0.6 * h(5), 1.5 + 0.7 * h(6)];
    const P = (/** @type {number} */ u, /** @type {number} */ v, /** @type {number} */ q) => [x + ux * u - uz * v, y + q, z + uz * u + ux * v];
    const c = TEINTES[Math.floor(h(7) * TEINTES.length)] ?? BETON;
    for (const e of [-1, 1]) {
      face(p, [P(-L, l * e, -0.4), P(L, l * e, -0.4), P(L * 0.8, 0, haut), P(-L * 0.8, 0, haut)], [-uz * e, 0.5, ux * e], [0, 0, 1, 1], c, STYLES.stands, 3);
      face(p, [P(L * e, -l, -0.4), P(L * e, l, -0.4), P(L * 0.8 * e, 0.02, haut), P(L * 0.8 * e, -0.02, haut)], [ux * e, 0.2, uz * e], [0, 0, 1, 1], c.map((q) => q * 0.8), STYLES.stands, 3);
    }
    if (posees % 3 === 0) {
      const [mx, mz] = [x + ux * 4, z + uz * 4];
      if (libre(mx, mz, 1)) mats.push([mx, ch.sol(mx, mz), mz, r.c]);
      ch.foule(r.c, x + ux * 3.4, ch.sol(x + ux * 3.4, z + uz * 3.4), z + uz * 3.4, Math.atan2(-r.ox, -r.oz) + h(8) - 0.5);
    }
    if (posees % 5 === 0) ch.lueur(r.c, x, y + 2.4, z, [1, 0.6, 0.24]);
    posees += 1;
  }
  // Guirlandes : bandes d'ampoules tendues d'un mât au suivant, vues des deux faces.
  mats.forEach(([x = 0, y = 0, z = 0, c = 0], k) => {
    const p = new Pinceau(ch.maille(c));
    p.poteau(x, z, 1, 0, 0.09, 0.09, y - 0.3, y + 3.6, [96, 84, 70]);
    const s = mats[k + 1];
    if (!s) return;
    const [x1 = 0, y1 = 0, z1 = 0] = s;
    const D = Math.hypot(x1 - x, z1 - z);
    if (D > 40 || D < 2) return;
    const n = 5;
    const A = (/** @type {number} */ f) => [x + (x1 - x) * f, y + (y1 - y) * f + 3.5 - 4 * f * (1 - f) * Math.min(1, D / 16), z + (z1 - z) * f];
    for (let i = 0; i < n; i += 1) {
      const [a = [], b = []] = [A(i / n), A((i + 1) / n)];
      const monte = (/** @type {number[]} */ q) => [q[0] ?? 0, (q[1] ?? 0) + 0.24, q[2] ?? 0];
      const uv = [(D * i) / n, 0, (D * (i + 1)) / n, 1];
      for (const e of [-1, 1]) face(p, [a, b, monte(b), monte(a)], [(-(z1 - z) * e) / D, 0, ((x1 - x) * e) / D], uv, [255, 196, 110], STYLES.guirlande);
    }
  });
  return posees;
}

/**
 * Pose tout le décor de la piste.
 * @param {Chantier} ch
 * @returns {{ place: number[][], emprises: number[][][], bilan: string }} place : de la chaussée à la glissière ou aux pneus, par côté et par station ; emprises : contours au sol des bâtis
 */
export function poserCircuit(ch) {
  const { conf, virages, sw, longueur, pas } = ch;
  const tour0 = (/** @type {number} */ s) => (ch.boucle ? ((s % longueur) + longueur) % longueur : Math.max(0, Math.min(longueur, s)));
  const sens = (/** @type {string} */ c) => (c === 'gauche' ? -1 : 1);
  /** @returns {Repere} */
  const bord = (/** @type {number} */ s, /** @type {number} */ cote) => {
    const q = ch.rail(tour0(s));
    const [ox, oz] = [-q.tz * cote, q.tx * cote];
    return { x: q.x + ox * q.e, z: q.z + oz * q.e, ux: q.tx, uz: q.tz, ox, oz, c: q.c, y: q.ye, s: q.s, demi: q.e };
  };
  const NS = sw.length;
  const nulle = () => [-1, 1].map(() => new Uint8Array(NS));
  const [pneus = [], grille = []] = [nulle(), nulle()];
  const marquer = (/** @type {Uint8Array[]} */ m, /** @type {number} */ cote, /** @type {number} */ de, /** @type {number} */ a) => {
    for (let s = de; s <= a; s += pas) /** @type {Uint8Array} */ (m[cote > 0 ? 1 : 0])[Math.min(NS - 1, Math.round(tour0(s) / pas))] = 1;
  };
  const rue = ch.rue === true;
  for (const v of virages) {
    if (v.rayon >= (rue ? 60 : 130)) continue;
    marquer(pneus, -v.cote, v.de - 4, v.a + 34);
    marquer(grille, -v.cote, v.de - 24, v.a + 54);
  }
  for (const t of conf.tribunes ?? []) marquer(grille, sens(t.cote), t.s - t.longueur / 2 - 12, t.s + t.longueur / 2 + 12);
  for (const s of conf.passerelles ?? []) for (const c of [-1, 1]) marquer(grille, c, s - 16, s + 16);
  // --- Le long de la piste : pneus, grillages et bandes de motifs.
  const place = [0, 1].map((c) => sw.map((w, k) => w - GLISSIERE - (pneus[c]?.[k] ? PNEUS : 0)));
  const dansStands = (/** @type {number} */ s, /** @type {number} */ cote) => Boolean(conf.stands && sens(conf.stands.cote) === cote && s > conf.stands.de - 30 && s < conf.stands.a + 30);
  const saut = rue ? 1 : 3;
  // En rue, la glissière borde le trottoir : grillage, pneus et bandes sont derrière elle.
  const [wPneus, wGrille, wBande, wDos] = rue ? [-0.12, 0.09, 0.02, 0.08] : [-GLISSIERE - PNEUS, 0.3, 0.12, 0.2];
  for (const cote of [-1, 1])
    for (let k = 0; k + saut < NS; k += saut) {
      if (ch.hors?.(k) || ch.hors?.(k + saut)) continue;
      const [a, b] = [bord(k * pas, cote), bord((k + saut) * pas, cote)];
      // Corde d'une épingle : le bord se replie sur lui-même, rien n'y tient.
      if (rue && Math.hypot(b.x - a.x, b.z - a.z) < 1.2) continue;
      const p = new Pinceau(ch.maille(a.c));
      const c = cote > 0 ? 1 : 0;
      const plein = (/** @type {Uint8Array[]} */ m) => Boolean(m[c]?.[k] && m[c]?.[k + saut]);
      const L = saut * pas;
      const u0 = (k * pas) % 432;
      const A = (/** @type {Repere} */ r, /** @type {number} */ w, /** @type {number} */ y) => [r.x + r.ox * w, r.y + y, r.z + r.oz * w];
      const mur = (/** @type {number} */ w, /** @type {number} */ y0, /** @type {number} */ y1, /** @type {number[]} */ teinte, /** @type {number} */ style, variante = 0, envers = false) =>
        face(p, [A(a, w, y0), A(b, w, y0), A(b, w, y1), A(a, w, y1)], envers ? [a.ox, 0, a.oz] : [-a.ox, 0, -a.oz], [u0, 0, u0 + L, y1 - y0], teinte, style, variante);
      if (plein(pneus)) {
        const w = wPneus;
        mur(w, -0.05, 1.02, [206, 32, 34], STYLES.pneus);
        face(p, [A(a, w, 1.02), A(b, w, 1.02), A(b, w + PNEUS, 1.02), A(a, w + PNEUS, 1.02)], [0, 1, 0], [u0, 0, u0 + L, PNEUS], [206, 32, 34], STYLES.pneus, 1);
      }
      if (plein(grille) && !dansStands(k * pas, cote)) {
        mur(wGrille, 0, 3.4, [150, 156, 162], STYLES.grillage);
        mur(wGrille, 0, 3.4, [150, 156, 162], STYLES.grillage, 0, true);
      }
      // Bandes : un pan de 48 m sur deux environ, une couleur et un motif par pan.
      const pan = Math.floor((k * pas) / 48);
      if (hasard(pan, 7 * cote) < (plein(grille) ? (rue ? 0.5 : 0.85) : rue ? 0 : 0.3) && !dansStands(k * pas, cote)) {
        const teinte = TEINTES[Math.floor(hasard(pan, 11 * cote) * TEINTES.length)] ?? BETON;
        mur(wBande, 0.05, 1.62, teinte, STYLES.bande, Math.floor(hasard(pan, 13 * cote) * 4));
        mur(wDos, 0, 1.62, [92, 96, 98], STYLES.mat, 1, true);
      }
    }
  // --- Vibreurs d'un circuit en ville : une bande rouge et blanche peinte au bord du trottoir, à la corde puis à la sortie.
  if (rue)
    for (const v of virages) {
      if (v.rayon >= 90) continue;
      for (const [cote, de, a] of [[v.cote, v.de - 4, v.a + 4], [-v.cote, v.a - 6, v.a + 22]])
        // Travée par travée du trottoir : la bande en suit exactement le dessus. Deux couleurs, un bloc de 1,3 m environ.
        for (let k = Math.floor((de ?? 0) / pas); k * pas < (a ?? 0); k += 1) {
          const [r, t] = [bord(k * pas, cote ?? 1), bord((k + 1) * pas, cote ?? 1)];
          const [i, j] = [k, k + 1].map((q) => Math.min(NS - 1, Math.round(tour0(q * pas) / pas)));
          if (ch.hors?.(i ?? 0) || ch.hors?.(j ?? 0)) continue;
          const V = (/** @type {number} */ f, /** @type {number} */ e, /** @type {number} */ y) => {
            const [A, B] = [[r, i], [t, j]].map(([q, n]) => {
              const b = /** @type {Repere} */ (q);
              const w = e - (sw[Number(n)] ?? 2.2);
              return [b.x + b.ox * w, b.y + y, b.z + b.oz * w];
            });
            return [0, 1, 2].map((c) => (A?.[c] ?? 0) * (1 - f) + (B?.[c] ?? 0) * f);
          };
          const n = Math.max(1, Math.round(pas / 1.3));
          for (let m = 0; m < n; m += 1) {
            const [f, g] = [m / n, (m + 1) / n];
            face(new Pinceau(ch.maille(r.c)), [V(f, 0.03, 0.02), V(g, 0.03, 0.02), V(g, 0.6, VIBREUR), V(f, 0.6, VIBREUR)], [0, 1, 0], RIEN, (k * n + m) % 2 ? [226, 224, 216] : [196, 26, 28], STYLES.mat);
          }
        }
    }
  // --- Panneaux de distance avant les gros freinages : trois barres, deux, une.
  let panneaux = 0;
  virages.forEach((v, k) => {
    const avant = virages[k - 1] ?? virages[virages.length - 1];
    const droit = avant && avant !== v ? tour0(v.de - avant.a) : longueur;
    if (rue || v.rayon > 80 || droit < 110) return;
    for (const n of [3, 2, 1]) {
      if (n * 50 > droit - 10) continue;
      for (const cote of [-1, 1]) {
        const r = bord(v.de - n * 50, cote);
        const p = new Pinceau(ch.maille(r.c));
        const [x, z] = [r.x + r.ox * 0.75, r.z + r.oz * 0.75];
        p.panneau(x, z, -r.ux, -r.uz, 1.15, r.y + 1.2, r.y + 2.9, [0, 0, 1, 1], [244, 244, 240], STYLES.bande, 3 + n);
        p.panneau(x + r.ux * 0.05, z + r.uz * 0.05, r.ux, r.uz, 1.15, r.y + 1.2, r.y + 2.9, RIEN, [90, 92, 94], STYLES.mat);
        p.poteau(x + r.ux * 0.02, z + r.uz * 0.02, r.ux, r.uz, 0.06, 0.12, r.y - 0.6, r.y + 1.2, ACIER);
        panneaux += 1;
      }
    }
  });
  // --- Éclairage : mâts au dehors des virages, puis des deux côtés des zones éclairées.
  /** @type {Array<[number, number]>} */
  const mats = [];
  if (!rue) for (const v of virages) if (v.rayon < 200) for (let s = v.de - 26; s < v.a + 34; s += 34) mats.push([s, -v.cote]);
  for (const [de = 0, a = 0] of conf.eclaires ?? []) for (let s = de, k = 0; s <= a; s += 30, k += 1) mats.push([s, k % 2 ? 1 : -1]);
  /** @type {number[][]} */
  const poses = [];
  for (const [s, cote] of mats) {
    const r = bord(s, cote);
    const [x, z] = [r.x + r.ox * 1.15, r.z + r.oz * 1.15];
    if (poses.some(([a = 0, b = 0]) => Math.hypot(a - x, b - z) < 17)) continue;
    poses.push([x, z]);
    ch.lampe(r.c, x, Math.min(ch.sol(x, z), r.y), z, 1.5, Math.atan2(-r.ox, -r.oz));
  }
  // --- Postes de surveillance à l'entrée des virages : cabine et panneau lumineux.
  if (!rue) virages.forEach((v, k) => {
    const r = bord(v.de - 16, -v.cote);
    const p = new Pinceau(ch.maille(r.c));
    const { boite, dalle } = atelier(p, r);
    const y = Math.max(r.y, ch.sol(r.x + r.ox * 3, r.z + r.oz * 3));
    boite(-1, 1, 2, 3.8, y - 1.5, y + 1, [226, 104, 26]);
    boite(-1, 1, 2, 3.8, y + 1, y + 2.3, [70, 78, 84]);
    dalle(-1.3, 1.3, 1.4, 4.1, y + 2.55, y + 2.35, true, [236, 236, 232]);
    const [x, z] = [r.x - r.ux * 1.6 + r.ox * 1.4, r.z - r.uz * 1.6 + r.oz * 1.4];
    p.poteau(x + r.ux * 0.06, z + r.uz * 0.06, r.ux, r.uz, 0.08, 0.12, y - 1, y + 2.2, ACIER);
    p.panneau(x + r.ux * 0.04, z + r.uz * 0.04, r.ux, r.uz, 1.1, y + 2.2, y + 3.1, RIEN, [24, 26, 28], STYLES.mat);
    p.panneau(x, z, -r.ux, -r.uz, 1, y + 2.25, y + 3.05, RIEN, k % 5 === 2 ? [255, 190, 20] : [30, 230, 110], STYLES.lumiere, 1);
  });
  // --- Grands ouvrages, et leur emprise au sol.
  /** @type {number[][][]} */
  const emprises = [];
  const contour = (/** @type {Repere} */ r, /** @type {number} */ u, /** @type {number} */ w0, /** @type {number} */ w1) =>
    emprises.push([[-u, w0], [u, w0], [u, w1], [-u, w1]].map(([a = 0, w = 0]) => [r.x + r.ux * a + r.ox * w, r.z + r.uz * a + r.oz * w]));
  let modules = 0;
  for (const t of conf.tribunes ?? []) {
    const n = Math.max(1, Math.round(t.longueur / MODULE));
    for (let k = 0; k < n; k += 1) {
      const r = bord(t.s + (k - (n - 1) / 2) * MODULE, sens(t.cote));
      gradins(ch, r, t, Math.round(t.s) + k);
      contour(r, MODULE / 2 + 1, -1, t.ecart + t.rangs * 0.86 + 4);
      modules += 1;
    }
  }
  const st = conf.stands;
  if (st) {
    const n = Math.max(1, Math.round((st.a - st.de) / MODULE));
    for (let k = 0; k < n; k += 1) {
      const r = bord(st.de + (k + 0.5) * MODULE, sens(st.cote));
      garages(ch, r, st, k);
      contour(r, MODULE / 2, 0, st.ecart + 16);
    }
    const r = bord(st.de - 9, sens(st.cote));
    tour(ch, r, st.ecart + 2);
    contour(r, 9, 0, st.ecart + 14);
  }
  (conf.passerelles ?? []).forEach((s, k) => {
    passerelle(ch, bord(s, 1), bord(s, -1), k, false);
    for (const c of [-1, 1]) contour(bord(s, c), 4, -1, 6);
  });
  if (conf.depart !== undefined) passerelle(ch, bord(conf.depart, 1), bord(conf.depart, -1), 0, true);
  const dansBatis = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ m) =>
    emprises.some((e) => {
      const [cx, cz] = [0, 1].map((q) => e.reduce((t, v) => t + (v[q] ?? 0), 0) / e.length);
      const [a = [], b = []] = e;
      const R = Math.hypot((a[0] ?? 0) - (cx ?? 0), (a[1] ?? 0) - (cz ?? 0));
      return Boolean(b) && Math.hypot(x - (cx ?? 0), z - (cz ?? 0)) < R + m;
    });
  let tentes = 0;
  (conf.campements ?? []).forEach((t, k) => {
    tentes += campement(ch, t, bord, k, (x, z, m) => ch.libre(x, z, m + 2) && !dansBatis(x, z, m));
    const r = bord(t.s, sens(t.cote));
    contour(r, 40, t.ecart - 5, t.ecart + Math.ceil(t.tentes / 7) * 9 + 9);
  });
  // --- Lisière : deux parois de forêt en retrait, dessinées, derrière les arbres plantés.
  let lisiere = 0;
  for (const [de = 0, a = 0] of conf.foret ?? [])
    for (const cote of [-1, 1])
      for (const [w, h] of [[25, 15], [43, 17]])
        for (let s = de; s < a; s += 9) {
          const [r, t] = [bord(s, cote), bord(s + 9, cote)];
          const [A, B] = [r, t].map((q) => [q.x + q.ox * (w ?? 0), q.z + q.oz * (w ?? 0)]);
          const [ax = 0, az = 0] = A ?? [];
          const [bx = 0, bz = 0] = B ?? [];
          if (Math.hypot(bx - ax, bz - az) < 3 || [[ax, az], [bx, bz]].some(([x = 0, z = 0]) => !ch.libre(x, z, (w ?? 0) * 0.8) || dansBatis(x, z, 3))) continue;
          const [ya, yb] = [ch.sol(ax, az) - 1.2, ch.sol(bx, bz) - 1.2];
          face(new Pinceau(ch.maille(r.c)), [[ax, ya, az], [bx, yb, bz], [bx, yb + (h ?? 0), bz], [ax, ya + (h ?? 0), az]], [-r.ox, 0, -r.oz], [s % 900 - 450, 0, s % 900 - 441, h ?? 0], [62, 92, 60], STYLES.lisiere);
          lisiere += 9;
        }
  return { place, emprises, bilan: `${virages.length} virages, ${modules} modules de tribune, ${panneaux} panneaux de distance, ${poses.length} mâts, ${tentes} tentes, ${lisiere} m de lisière` };
}
