// @ts-check
// Mobilier d'une avenue de bord de mer (carte.json, « bati »: « deco ») : palmiers en rangs, feux suspendus à un câble,
// bouches à incendie, bancs, bornes aux passages et voitures garées dans les rues de côté. Tout est posé au-delà du
// trottoir : la place où mordre (« bords ») ne change pas. Aucun modèle réel, aucun lieu nommé.

import { caisse, repere } from './deco.mjs';
import { hasard } from './geom2d.mjs';
import { cercle, volume } from './volumes.mjs';

/** Dessous d'un feu suspendu : au-dessus de tout ce qui roule (GABARIT de couverture.mjs), m. */
export const DESSOUS_FEU = 5.3;
const TOLES = ['#8fd3c8', '#f2a7b0', '#f4e3b8', '#7fb6dd', '#f7f3ea', '#e2574c', '#2f7f8c', '#e8b04a'];

/** @typedef {import('./volumes.mjs').Volumes} Volumes */
/** @typedef {{ s: number, c: number, x: number, z: number, tx: number, tz: number, e: number, ye: number }} PointRail */
/**
 * @typedef {object} Avenue
 * @property {number} longueur m
 * @property {(s: number) => PointRail} rail
 * @property {(c: number) => Volumes} maille
 * @property {(x: number, z: number) => number} murs distance au mur le plus proche, m
 * @property {(x: number, z: number, marge: number) => boolean} libre rien de bâti, ni rue de côté, à moins de `marge`
 * @property {(x: number, z: number, ech: number) => boolean} planter un palmier, si la place est libre
 * @property {(x: number, z: number, r: number) => { d: number, e: number, c: number } | null} proche
 * @property {(x: number, z: number) => number} sol
 * @property {(s: number) => boolean} terrasses la promenade est en face : moins de palmiers devant les façades
 * @property {Array<{ s: number, rouge: boolean }>} feux feux du bord de la route, et leur couleur
 * @property {number[]} passages abscisses des passages piétons, m
 * @property {Array<{ x: number, z: number, dx: number, dz: number, w: number }>} cotes rues de côté : jalons, sens, demi-largeur
 */

/** Voiture garée, sans marque : caisse, cabine vitrée, roues et feux éteints. @param {Volumes} m @param {ReturnType<typeof repere>} P @param {number} y @param {string} tole */
export function voiture(m, P, y, tole) {
  m.peindre(tole, 'uni');
  caisse(m, P, -2.25, 2.25, -0.86, 0.86, y + 0.3, y + 0.82, true);
  // Cabine en tronc de pyramide : vitres sombres, pavillon peint.
  const bas = [[-1.5, -0.8], [1, -0.8], [1, 0.8], [-1.5, 0.8]];
  const haut = [[-1, -0.64], [0.35, -0.64], [0.35, 0.64], [-1, 0.64]];
  m.peindre('#1c2a33', 'uni');
  bas.forEach(([u = 0, v = 0], k) => {
    const [u1 = 0, v1 = 0] = bas[(k + 1) % 4] ?? [];
    const [a = 0, b = 0] = haut[k] ?? [];
    const [a1 = 0, b1 = 0] = haut[(k + 1) % 4] ?? [];
    m.carre([P(u1, v1, y + 0.82), P(a1, b1, y + 1.38), P(a, b, y + 1.38), P(u, v, y + 0.82)]);
  });
  m.peindre(tole, 'uni');
  m.carre([P(-1, 0.64, y + 1.38), P(-1, -0.64, y + 1.38), P(0.35, -0.64, y + 1.38), P(0.35, 0.64, y + 1.38)]);
  m.peindre('#15161a', 'uni');
  for (const u of [-1.4, 1.4]) for (const v of [-0.88, 0.88]) caisse(m, P, u - 0.32, u + 0.32, v - 0.05, v + 0.05, y, y + 0.62, true);
  for (const [u, c] of /** @type {Array<[number, string]>} */ ([[2.25, '#f3efe2'], [-2.28, '#7c1f22']])) {
    m.peindre(c, 'uni');
    for (const v of [-0.62, 0.62]) caisse(m, P, u, u + 0.03, v - 0.18, v + 0.18, y + 0.52, y + 0.7, true);
  }
}

/** Bouche à incendie. @param {Volumes} m @param {number} x @param {number} z @param {number} y */
function bouche(m, x, z, y) {
  const mur = { teinte: '#f2b632', style: /** @type {const} */ ('uni') };
  volume(m, { an: cercle(x, z, 0.13, 6), y0: y - 0.1, y1: y + 0.62, toit: 'pyramide', ht: 0.16, mur, couvert: { teinte: '#e8e4da', style: 'uni' } });
  const P = repere(x, z, 1, 0);
  m.peindre('#e8e4da', 'uni');
  caisse(m, P, -0.24, 0.24, -0.07, 0.07, y + 0.36, y + 0.5, true, true);
}

/** Banc à dossier, assise tournée vers v positif. @param {Volumes} m @param {ReturnType<typeof repere>} P @param {number} y */
function banc(m, P, y) {
  m.peindre('#5cc2b8', 'uni');
  caisse(m, P, -0.9, 0.9, -0.22, 0.24, y + 0.4, y + 0.47, true, true);
  caisse(m, P, -0.9, 0.9, -0.3, -0.24, y + 0.55, y + 0.95, true, true);
  m.peindre('#f3efe6', 'uni');
  for (const u of [-0.75, 0.75]) caisse(m, P, u - 0.05, u + 0.05, -0.3, 0.2, y - 0.1, y + 0.4, true);
}

/** Feux pendus au milieu de chaque sens, entre deux mâts. @param {Avenue} o @param {PointRail} p @param {boolean} rouge @returns {boolean} */
function suspendre(o, p, rouge) {
  const e = p.e + 0.45;
  const P = repere(p.x, p.z, -p.tz, p.tx); // u vers la droite de la route, v vers l'avant
  const bouts = [-e, e].map((u) => P(u, 0, 0));
  if (bouts.some(([x = 0, , z = 0]) => !o.libre(x, z, 0.5))) return false;
  const m = o.maille(p.c);
  const cime = p.ye + 7;
  m.peindre('#c9ccc8', 'uni');
  for (const u of [-e, e]) caisse(m, P, u - 0.08, u + 0.08, -0.08, 0.08, p.ye - 0.3, cime + 0.1, true);
  // Câble en quatre cordes : la flèche porte les boîtiers.
  const fleche = (/** @type {number} */ u) => cime - 0.5 * (1 - (u / e) ** 2);
  m.peindre('#22242a', 'uni');
  for (let k = 0; k < 4; k += 1) {
    const [a, b] = [-e + (k * e) / 2, -e + ((k + 1) * e) / 2];
    const f = [P(a, 0, fleche(a) - 0.025), P(a, 0, fleche(a) + 0.025), P(b, 0, fleche(b) + 0.025), P(b, 0, fleche(b) - 0.025)];
    m.carre(f);
    m.carre([...f].reverse());
  }
  for (const cote of [1, -1]) {
    const u = cote * (p.e - 2.2) * 0.45;
    const y0 = p.ye + DESSOUS_FEU;
    m.peindre('#e0a92a', 'uni');
    caisse(m, P, u - 0.2, u + 0.2, -0.16, 0.16, y0, y0 + 1.05, true, true);
    m.peindre('#22242a', 'uni');
    caisse(m, P, u - 0.02, u + 0.02, -0.02, 0.02, y0 + 1.05, fleche(u), true);
    // Trois lentilles, tournées vers ceux qui arrivent de ce côté : une seule brille, la même qu'au bord de la route.
    ['#c8140a', '#ffb020', '#19ff8c'].forEach((teinte, k) => {
      const allume = k === (rouge ? 0 : 2);
      m.peindre(allume ? teinte : '#2a2622', allume ? 'lueur' : 'uni');
      const y = y0 + 0.86 - k * 0.33;
      const v = -cote * 0.175;
      const f = [P(u - 0.11, v, y - 0.11), P(u - 0.11, v, y + 0.11), P(u + 0.11, v, y + 0.11), P(u + 0.11, v, y - 0.11)];
      m.carre(cote < 0 ? f : f.reverse());
    });
  }
  return true;
}

/** @param {Avenue} o @returns {{ palmiers: number, feux: number, voitures: number, bancs: number, bouches: number }} */
export function meubler(o) {
  const pose = { palmiers: 0, feux: 0, voitures: 0, bancs: 0, bouches: 0 };
  for (const f of o.feux) if (suspendre(o, o.rail(f.s), f.rouge)) pose.feux += 1;
  /** Du trottoir vers les murs, `u` mètres après son bord. @param {number} s @param {number} cote @param {number} u */
  const bord = (s, cote, u) => {
    const p = o.rail(s);
    const r = cote * (p.e + u);
    const [x, z] = [p.x - p.tz * r, p.z + p.tx * r];
    // Dans une courbe, la route repasse parfois plus près que l'écart demandé.
    const pr = o.proche(x, z, 40);
    return pr && pr.d >= pr.e + u - 0.15 ? { p, x, z, y: o.sol(x, z) } : null;
  };
  // Un palmier royal, haut et dressé, puis un cocotier, de chaque côté.
  const PAS = 11;
  for (let k = 1; k * PAS < o.longueur - 6; k += 1)
    for (const cote of [-1, 1]) {
      const royal = (k + (cote > 0 ? 1 : 0)) % 2 === 0;
      if (cote < 0 && !royal && o.terrasses(k * PAS)) continue;
      const b = bord(k * PAS + cote * 1.3, cote, 1.75);
      if (b && o.libre(b.x, b.z, 1.4) && o.planter(b.x, b.z, royal ? 1.42 + 0.16 * hasard(k, 5) : 0.95 + 0.2 * hasard(k, 9))) pose.palmiers += 1;
    }
  for (const s of o.passages)
    for (const cote of [-1, 1])
      for (const a of [-2.4, 2.4]) {
        const b = bord(s + a, cote, 0.4);
        if (!b || !o.libre(b.x, b.z, 0.5)) continue;
        const m = o.maille(b.p.c);
        const P = repere(b.x, b.z, 1, 0);
        m.peindre('#f3efe6', 'uni');
        caisse(m, P, -0.1, 0.1, -0.1, 0.1, b.y - 0.1, b.y + 0.78, true);
        m.peindre('#ffc98a', 'lueur');
        caisse(m, P, -0.105, 0.105, -0.105, 0.105, b.y + 0.62, b.y + 0.7, true);
      }
  for (let s = 34; s < o.longueur - 10; s += 47) {
    const n = Math.round(s / 47);
    const cote = n % 2 ? 1 : -1;
    const b = bord(s, cote, 0.45);
    if (!b || !o.libre(b.x, b.z, 0.8)) continue;
    const m = o.maille(b.p.c);
    if (n % 3 === 0) {
      bouche(m, b.x, b.z, b.y);
      pose.bouches += 1;
    } else {
      // Dos au jardin, face à la chaussée.
      banc(m, repere(b.x, b.z, b.p.tx * cote, b.p.tz * cote), b.y);
      pose.bancs += 1;
    }
  }
  /** @type {number[][]} */
  const garees = [];
  o.cotes.forEach((q, k) => {
    const t = hasard(Math.round(q.x * 5) + k, Math.round(q.z * 5));
    if (q.w < 2.4 || t > 0.62) return;
    const cote = hasard(k, 77) < 0.5 ? -1 : 1;
    const [x, z] = [q.x - q.dz * cote * (q.w - 1), q.z + q.dx * cote * (q.w - 1)];
    const coins = [-2.3, 2.3].flatMap((a) => [-0.95, 0.95].map((b) => [x + q.dx * a - q.dz * b, z + q.dz * a + q.dx * b]));
    const pr = o.proche(x, z, 60);
    if (!pr || coins.some(([a = 0, b = 0]) => (o.proche(a, b, 70)?.d ?? 0) < pr.e + 3) || garees.some(([a = 0, b = 0]) => Math.hypot(a - x, b - z) < 6)) return;
    if (coins.some(([a = 0, b = 0]) => !(o.murs(a, b) > 0.5))) return;
    garees.push([x, z]);
    const sens = cote > 0 ? 1 : -1;
    voiture(o.maille(pr.c), repere(x, z, q.dx * sens, q.dz * sens), o.sol(x, z) + 0.13, TOLES[Math.floor(hasard(k, 31) * TOLES.length)] ?? '#f7f3ea');
    pose.voitures += 1;
  });
  return pose;
}
