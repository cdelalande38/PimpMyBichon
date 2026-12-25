// @ts-check
// Ce qui se voit hors de la caisse : longerons, essieu avant tubulaire et ses bras, pont arrière,
// calandre en écusson à lamelles et son radiateur, phares sur potences, échappements.
// Le moteur n'est pas ici : l'app pose celui du joueur (manifeste, engine.pose.apparent), son vilebrequin en MOTEUR.

import { projecteur } from '../finitions.mjs';

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number]} P2 */
/** @typedef {[number, number, number]} P3 */

export const ROUES = /** @type {const} */ ({ avant: { x: 1.375, r: 0.3105, z: 0.7 }, arriere: { x: -1.375, r: 0.38, z: 0.72 } });
/** Axe du vilebrequin, milieu du bloc : assez haut pour que le collecteur se voie par le pare-brise. */
export const MOTEUR = /** @type {const} */ ({ x: 0.862, y: 0.54 });
/** Bouche d'échappement, côté droit. */
export const SORTIE = /** @type {const} */ ({ position: /** @type {P3} */ ([-0.888, 0.262, 0.815]), direction: /** @type {P3} */ ([-0.3, 0.1, 0.95]), r: 0.032 });

const C = 'paint_chassis';

/** Ligne brisée aux coudes arrondis. @param {P3[]} pts @param {number} r @returns {P3[]} */
export function cintrer(pts, r) {
  const mel = (/** @type {P3} */ a, /** @type {P3} */ b, /** @type {number} */ t) => /** @type {P3} */ (a.map((v, i) => v + (/** @type {number} */ (b[i]) - v) * t));
  return pts.flatMap((b, i) => {
    const [a, c] = [pts[i - 1], pts[i + 1]];
    if (!a || !c) return [b];
    const vers = (/** @type {P3} */ q) => {
      const l = Math.hypot(q[0] - b[0], q[1] - b[1], q[2] - b[2]);
      return mel(b, q, Math.min(r, l * 0.48) / l);
    };
    const [p, q] = [vers(a), vers(c)];
    return Array.from({ length: 7 }, (_, s) => mel(mel(p, b, s / 6), mel(b, q, s / 6), s / 6));
  });
}

/** Contour de l'écusson [z, y], rentré de `d` : un dôme en haut, des flancs qui se resserrent, une pointe douce. @param {Kit} k @param {number} d @returns {P2[]} */
function ecusson(k, d) {
  /** @type {P2[]} */
  const demi = [[0, 0.372], [0.05, 0.379], [0.1, 0.41], [0.138, 0.465], [0.162, 0.54], [0.18, 0.63], [0.193, 0.72], [0.199, 0.8], [0.193, 0.87], [0.168, 0.93], [0.122, 0.972], [0.062, 0.993], [0, 1.0]];
  const c = k.subdivideClosed([...demi, ...demi.slice(1, -1).reverse().map(([z, y]) => /** @type {P2} */ ([-z, y]))], 4);
  const n = c.length;
  return c.map((p, i) => {
    const [a, b] = [k.at(c, (i + n - 1) % n), k.at(c, (i + 1) % n)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [p[0] - (d * (b[1] - a[1])) / l, p[1] + (d * (b[0] - a[0])) / l];
  });
}
/** Recul de la calandre avec la hauteur (elle s'incline un peu vers l'arrière). @param {number} x @param {number} y */
const incliner = (x, y) => x - (y - 0.4) * 0.05;

/** @param {Kit} k @returns {Parts} */
export function calandre(k) {
  /** @type {Parts} */
  const p = [];
  // Coquille : du radiateur à la lèvre arrondie, puis l'intérieur de l'ouverture.
  /** @type {P2[]} [x, retrait] */
  const profil = [[1.262, 0.014], [1.266, 0.002], [1.28, 0], [1.33, 0], [1.372, 0.001], [1.39, 0.005], [1.402, 0.013], [1.406, 0.023], [1.402, 0.032], [1.392, 0.037], [1.375, 0.039], [1.32, 0.04]];
  const rings = profil.map(([x, d]) => ecusson(k, d).map(([z, y]) => /** @type {P3} */ ([incliner(x, y), y, z])));
  // L'intérieur de l'ouverture est noir : peint ou chromé, il se lisait entre les lamelles comme une virgule claire.
  p.push(...anneaux(k, rings.slice(0, 10), 'paint_calandre'), ...anneaux(k, rings.slice(9), 'black'));
  // Lamelles verticales en légère étrave, barrette centrale, fond de radiateur. Larges, peu profondes et
  // peintes en satiné : en métal, elles se cassent en tirets blancs à la distance du garage ; profondes, elles se
  // recouvrent de trois quarts.
  const trou = ecusson(k, 0.038);
  const bornes = (/** @type {number} */ z) => {
    /** @type {number[]} */
    const ys = [];
    trou.forEach((a, i) => {
      const b = k.at(trou, (i + 1) % trou.length);
      if ((a[0] - z) * (b[0] - z) <= 0 && a[0] !== b[0]) ys.push(a[1] + ((z - a[0]) / (b[0] - a[0])) * (b[1] - a[1]));
    });
    return [Math.min(...ys), Math.max(...ys)];
  };
  for (let i = -4; i <= 4; i += 1) {
    const z = i * 0.034;
    const [y0 = 0, y1 = 1] = bornes(z);
    const nez = 1.402 - 0.02 * (Math.abs(z) / 0.16) ** 1.5 + (i === 0 ? 0.008 : 0);
    const e = i === 0 ? 0.016 : 0.012;
    const lame = k.roundedExtrude([[nez - 0.009, y0 - 0.004], [nez, y0 + 0.002], [nez, y1 - 0.002], [nez - 0.009, y1 + 0.004]], { material: 'paint_lamelles', depth: e, bevel: 0.0035, bevelSegments: 2 });
    p.push(...k.place(lame, { position: [0, 0, z] }).map((q) => deformer(q, (x, y, zz) => [incliner(x, y), y, zz])));
  }
  p.push(...k.roundedExtrude(ecusson(k, 0.012), { material: 'black', depth: 0.05, bevel: 0.004, bevelSegments: 1, axis: 'x' }).map((q) => deformer(q, (x, y, z) => [incliner(x + 1.312, y), y, z])));
  // Bouchon, et au dos : boîte à eau, sous le filtre à air du moteur.
  p.push(...k.place(k.lathe([[0.03, -0.012], [0.03, 0.004], [0.036, 0.007], [0.036, 0.017], [0.028, 0.023], [0.012, 0.028], [0.009, 0.042], [0.004, 0.047], [0, 0.047]], { material: 'chrome', axis: 'y', segments: 36 }), { position: [1.29, 1.0, 0] }));
  p.push(...k.place(k.roundedExtrude(k.roundedRect(0.034, 0.06, 0.014, 4), { material: 'alu', depth: 0.25, bevel: 0.01, bevelSegments: 2 }), { position: [1.247, 0.79, 0] }));
  for (let i = 0; i < 7; i += 1) p.push(...k.place(k.roundedExtrude(k.roundedRect(0.012, 0.36, 0.004, 1), { material: 'black', depth: 0.004, bevel: 0.001, bevelSegments: 1 }), { position: [1.262, 0.66, -0.12 + i * 0.04] }));
  return p;
}

/** Peau entre des contours fermés successifs. @param {Kit} k @param {P3[][]} rings @param {string} material @returns {Parts} */
function anneaux(k, rings, material) {
  // Un loft couché : les contours sont donnés dans (z, y), l'avancée le long de x varie avec y.
  const n = k.at(rings, 0).length;
  const brut = k.loft({ sections: rings.map((r, i) => ({ x: i, points: r.map(([, y, z]) => /** @type {P2} */ ([z, y])) })), along: 1, material, caps: 'none' });
  // Chaque sommet retrouve sa vraie abscisse, lue sur l'anneau de son rang.
  return brut.map((q) => {
    const a = q.geometry.getAttribute('position');
    for (let i = 0; i < a.count; i += 1) {
      const r = k.at(rings, Math.round(a.getX(i)));
      let [best, d] = [0, Infinity];
      for (let j = 0; j < n; j += 1) {
        const [, y, z] = k.at(r, j);
        const e = (y - a.getY(i)) ** 2 + (z - a.getZ(i)) ** 2;
        if (e < d) [best, d] = [j, e];
      }
      a.setX(i, k.at(k.at(r, best), 0));
    }
    return { material: q.material, geometry: k.smooth(q.geometry, 70) };
  });
}

/** Déplace chaque sommet, puis refait les normales. @param {{ material: string, geometry: import('three').BufferGeometry }} part @param {(x: number, y: number, z: number) => P3} f */
function deformer(part, f) {
  const a = part.geometry.getAttribute('position');
  for (let i = 0; i < a.count; i += 1) a.setXYZ(i, ...f(a.getX(i), a.getY(i), a.getZ(i)));
  part.geometry.computeVertexNormals();
  return part;
}

/** Phares ronds sur potences, clignotants dessous. @param {Kit} k @returns {Parts} */
export function phares(k) {
  const at = /** @type {P3} */ ([1.3, 0.79, 0.385]);
  const vers = /** @type {P3} */ ([1, -0.01, 0.035]);
  /** @type {Parts} */
  const p = [
    ...k.orient(
      [
        // Bol en goutte, cerclage chromé, optique.
        ...k.lathe([[0, -0.165], [0.018, -0.16], [0.042, -0.142], [0.066, -0.108], [0.083, -0.064], [0.0915, -0.02], [0.0915, 0]], { material: 'paint_calandre', segments: 40, crease: 80 }),
        ...k.lathe([[0.0915, -0.004], [0.0965, 0.002], [0.0965, 0.01], [0.092, 0.016], [0.086, 0.013], [0.0835, 0.004]], { material: 'chrome', segments: 40 }),
        ...projecteur(k, 0.086),
      ],
      { position: at, normal: vers, up: [0, 1, 0] },
    ),
    // Potence cintrée depuis le longeron, écrou de réglage.
    ...k.tube(cintrer([[1.2, 0.4, 0.34], [1.2, 0.56, 0.385], [1.235, 0.69, 0.385]], 0.07), { material: 'chrome', radius: 0.0125, segments: 16, radial: 9 }),
    ...k.place(k.lathe([[0.02, -0.02], [0.022, -0.006], [0.016, 0.006], [0.013, 0.014]], { material: 'chrome', axis: 'y', segments: 24 }), { position: [1.237, 0.697, 0.385] }),
    // Clignotant : un petit œil ambré au milieu de la potence.
    ...k.orient([...k.lathe([[0, -0.05], [0.016, -0.044], [0.027, -0.022], [0.03, 0], [0.027, 0.006], [0.024, 0.003]], { material: 'chrome', segments: 28 }), ...k.lamp(k.circle(0, 0, 0.0245, 20), { material: 'signal', bulge: 0.008, depth: 0.006, rings: 3 })], { position: [1.245, 0.575, 0.4], normal: vers, up: [0, 1, 0] }),
  ];
  return k.symmetric(p);
}

/** Longerons, traverses, trains roulants, pare-chocs tubulaires, réservoir. @param {Kit} k @returns {Parts} */
export function chassis(k) {
  /** @type {Parts} */
  const p = [];
  const { avant, arriere } = ROUES;
  // Longerons : de la cloison au bout, effilés vers l'avant, resserrés devant le moteur.
  const long = k.roundedExtrude([[0.452, 0.29], [1.1, 0.29], [1.26, 0.315], [1.42, 0.365], [1.5, 0.375], [1.515, 0.392], [1.5, 0.41], [1.42, 0.415], [1.24, 0.41], [0.452, 0.4]], { material: C, depth: 0.05, bevel: 0.009, bevelSegments: 3 });
  const serre = k.smoothCurve([[0.452, 0.357], [1.05, 0.352], [1.25, 0.325], [1.52, 0.29]]);
  p.push(...k.symmetric(long.map((q) => deformer({ material: q.material, geometry: k.smooth(decouper(q.geometry), 40) }, (x, y, z) => [x, y, z + serre(x)]))));
  // Traverse avant sous la calandre, platines moteur.
  p.push(...k.rod([1.3, 0.35, -0.31], [1.3, 0.35, 0.31], 0.026, { material: C, radial: 18 }));
  p.push(...k.symmetric(k.place(k.roundedExtrude(k.roundedRect(0.09, 0.12, 0.012, 4), { material: C, depth: 0.12, bevel: 0.006, bevelSegments: 2 }), { position: [0.95, 0.44, 0.28] })));
  // Barre de liaison devant les longerons.
  p.push(...k.rod([1.49, 0.393, -0.3], [1.49, 0.393, 0.3], 0.013, { material: 'chrome', radial: 16 }));
  p.push(...k.symmetric(k.place(k.lathe([[0.02, 0], [0.02, 0.012], [0.012, 0.02], [0, 0.022]], { material: 'chrome', segments: 24 }), { position: [1.49, 0.393, 0.317] })));

  // Essieu avant : tube cintré vers le bas entre les pivots, chapes, barres de poussée, ressorts, direction.
  /** @type {P3[]} */
  const essieu = [[avant.x, avant.r, -0.575], [avant.x, avant.r - 0.004, -0.5], [avant.x, 0.232, -0.38], [avant.x, 0.232, 0.38], [avant.x, avant.r - 0.004, 0.5], [avant.x, avant.r, 0.575]];
  p.push(...k.tube(cintrer(essieu, 0.09), { material: 'chrome', radius: 0.026, segments: 44, radial: 12 }));
  /** @type {Parts} */
  const cote = [
    ...k.rod([avant.x, avant.r - 0.07, 0.582], [avant.x, avant.r + 0.07, 0.572], 0.02, { material: C, radial: 16 }),
    ...k.rod([avant.x, avant.r, 0.58], [avant.x, avant.r, 0.66], 0.03, { material: C, radial: 18 }),
    // Deux barres par côté, jumelées à l'essieu, sur une chape du longeron.
    ...k.rod([avant.x - 0.01, 0.3, 0.462], [0.63, 0.392, 0.412], 0.0105, { material: 'chrome', radial: 14 }),
    ...k.rod([avant.x - 0.01, 0.222, 0.452], [0.63, 0.3, 0.412], 0.0105, { material: 'chrome', radial: 14 }),
    ...k.place(k.roundedExtrude([[-0.03, -0.075], [0.03, -0.075], [0.025, 0.075], [-0.025, 0.075]], { material: C, depth: 0.012, bevel: 0.003, bevelSegments: 1 }), { position: [avant.x - 0.012, 0.262, 0.44] }),
    ...k.place(k.roundedExtrude([[-0.03, -0.07], [0.03, -0.07], [0.03, 0.07], [-0.03, 0.07]], { material: C, depth: 0.03, bevel: 0.004, bevelSegments: 1 }), { position: [0.625, 0.345, 0.392] }),
    ...amortisseur(k, [avant.x - 0.03, 0.285, 0.43], [1.27, 0.565, 0.362]),
    ...k.tube(cintrer([[1.27, 0.39, 0.335], [1.27, 0.5, 0.335], [1.27, 0.565, 0.362]], 0.05), { material: C, radius: 0.016, segments: 14, radial: 10 }),
  ];
  for (const [x, y, z] of /** @type {P3[]} */ ([[0.625, 0.392, 0.412], [0.625, 0.3, 0.412], [avant.x - 0.01, 0.3, 0.464], [avant.x - 0.01, 0.222, 0.455]])) cote.push(...k.place(k.lathe([[0.017, -0.012], [0.017, 0.012], [0.009, 0.016], [0.009, 0.022], [0, 0.023]], { material: 'chrome', segments: 14 }), { position: [x, y, z] }));
  // Barre d'accouplement derrière l'essieu, bielle vers le boîtier de direction (à gauche).
  p.push(...k.rod([1.26, 0.262, -0.53], [1.26, 0.262, 0.53], 0.0105, { material: 'chrome', radial: 14 }));
  cote.push(...k.rod([1.26, 0.262, 0.53], [avant.x, 0.268, 0.578], 0.013, { material: C, radial: 12 }));
  p.push(...k.rod([1.28, 0.285, -0.5], [0.66, 0.42, -0.445], 0.009, { material: 'chrome', radial: 12 }), ...k.rod([0.66, 0.42, -0.445], [0.66, 0.46, -0.38], 0.016, { material: C, radial: 14 }));

  // Pont arrière : carter bombé et son couvercle, trompettes, bras, combinés.
  p.push(...k.ellipsoid([arriere.x, arriere.r, 0], [0.13, 0.135, 0.12], { material: C, segments: 24 }));
  p.push(...k.place(k.lathe([[0.115, 0], [0.115, 0.014], [0.09, 0.034], [0.05, 0.045], [0, 0.048]], { material: 'chrome', axis: 'x', segments: 40 }), { position: [arriere.x - 0.09, arriere.r, 0], rotation: [0, Math.PI, 0] }));
  for (let i = 0; i < 10; i += 1) {
    const a = (Math.PI * 2 * i) / 10;
    p.push(...k.rod([arriere.x - 0.1, arriere.r + 0.104 * Math.cos(a), 0.104 * Math.sin(a)], [arriere.x - 0.112, arriere.r + 0.104 * Math.cos(a), 0.104 * Math.sin(a)], 0.007, { material: 'alu', radial: 6 }));
  }
  p.push(...k.rod([arriere.x, arriere.r, -0.66], [arriere.x, arriere.r, 0.66], 0.036, { material: C, radial: 24 }));
  cote.push(...k.rod([-0.86, 0.27, 0.36], [arriere.x, arriere.r - 0.04, 0.42], 0.016, { material: 'chrome', radial: 14 }));
  cote.push(...amortisseur(k, [arriere.x - 0.05, arriere.r - 0.03, 0.4], [arriere.x - 0.12, 0.66, 0.37]));

  // Réservoir cylindrique sous la queue, ses sangles, et le pare-chocs en tube.
  p.push(...k.place(k.lathe([[0, -0.29], [0.06, -0.288], [0.092, -0.276], [0.105, -0.25], [0.105, 0.25], [0.092, 0.276], [0.06, 0.288], [0, 0.29]], { material: 'alu', segments: 36 }), { position: [-1.755, 0.415, 0] }));
  for (const s of [-1, 1]) p.push(...k.place(k.lathe([[0.106, -0.014], [0.109, -0.012], [0.109, 0.012], [0.106, 0.014]], { material: C, segments: 36 }), { position: [-1.755, 0.415, s * 0.17] }));
  p.push(...k.tube(cintrer([[-1.7, 0.44, -0.34], [-1.965, 0.43, -0.34], [-1.985, 0.43, 0], [-1.965, 0.43, 0.34], [-1.7, 0.44, 0.34]], 0.07), { material: 'chrome', radius: 0.019, segments: 44, radial: 11 }));
  p.push(...k.symmetric(k.roundedExtrude([[-1.95, 0.44], [-1.1, 0.44], [-1.1, 0.52], [-1.95, 0.52]], { material: C, depth: 0.045, bevel: 0.006, bevelSegments: 2 }).map((q) => deformer(q, (x, y, z) => [x, y, z + 0.31]))));

  // Tambours de frein, sur les trains : l'ancre de roue reste nue (la boîte de pose compte la roue d'une ancre vide).
  for (const { x, r, z } of [avant, arriere]) {
    const e = z === avant.z ? 0 : 0.03;
    cote.push(...k.place(k.lathe([[0.03, -0.075 - e], [0.115, -0.07 - e], [0.128, -0.056 - e], [0.128, -0.02], [0.115, -0.012], [0.03, -0.01]], { material: C, segments: 30 }), { position: [x, r, z] }));
  }
  p.push(...k.symmetric(cote));
  return p;
}

/** Coupe les longs triangles d'une extrusion en travers de x (pas de 6 cm) : une pièce droite qu'on cintre ensuite. @param {import('three').BufferGeometry} g */
function decouper(g) {
  const src = g.index ? g.toNonIndexed() : g;
  const a = src.getAttribute('position');
  /** @type {P3[][]} */
  let tris = [];
  for (let i = 0; i < a.count; i += 3) tris.push([0, 1, 2].map((j) => /** @type {P3} */ ([a.getX(i + j), a.getY(i + j), a.getZ(i + j)])));
  // Coupe par des plans x constants : reste conforme d'une face à l'autre.
  for (let x = 1.05; x < 1.5; x += 0.06) {
    tris = tris.flatMap((t) => {
      const [av, ap] = [t.filter((q) => q[0] <= x), t.filter((q) => q[0] > x)];
      if (av.length === 0 || ap.length === 0 || t.some((q) => Math.abs(q[0] - x) < 1e-6)) return [t];
      const i = t.findIndex((q) => (av.length === 1 ? q[0] <= x : q[0] > x));
      const [s, b, c] = /** @type {[P3, P3, P3]} */ ([t[i], t[(i + 1) % 3], t[(i + 2) % 3]]);
      const coupe = (/** @type {P3} */ q) => {
        const f = (x - s[0]) / (q[0] - s[0]);
        return /** @type {P3} */ ([x, s[1] + (q[1] - s[1]) * f, s[2] + (q[2] - s[2]) * f]);
      };
      const [sb, sc] = [coupe(b), coupe(c)];
      return [[s, sb, sc], [sb, b, c], [sb, c, sc]];
    });
  }
  const out = src.clone();
  out.deleteAttribute('normal');
  out.deleteAttribute('uv');
  out.setAttribute('position', new /** @type {any} */ (a.constructor)(new Float32Array(tris.flat(2)), 3));
  return out;
}

/** Échappement : quatre tubes par côté sortent de la culasse, passent le longeron et rejoignent un silencieux le long du bas de caisse. @param {Kit} k @returns {Parts} */
export function echappement(k) {
  /** @type {Parts} */
  const p = [];
  const M = 'chrome';
  for (const s of [-1, 1]) {
    /** @type {Parts} */
    const q = [];
    // Orifices de la culasse (tools/vehicles/moteurs.mjs, v8) : la rangée gauche est décalée de 2 cm.
    [-0.165, -0.055, 0.055, 0.165].forEach((d, i) => {
      const x = MOTEUR.x + d + (s < 0 ? 0.02 : 0);
      const y = MOTEUR.y + 0.095;
      const [dy, dz] = /** @type {P2} */ ([[-0.021, -0.021], [-0.021, 0.021], [0.021, -0.021], [0.021, 0.021]][i]);
      q.push(...k.tube(cintrer([[x, y + 0.012, 0.262], [x, y, 0.37 + 0.012 * i], [x - 0.09, y - 0.075, 0.485 + 0.012 * i], [0.62, 0.32 + dy, 0.545 + dz], [0.5, 0.262 + dy, 0.585 + dz]], 0.085), { material: M, radius: 0.0205, segments: 30, radial: 10 }));
      q.push(...k.place(k.lathe([[0.021, -0.006], [0.034, -0.006], [0.034, 0.004], [0.021, 0.004]], { material: M, segments: 18 }), { position: [x, y + 0.004, 0.318] }));
    });
    // Collecteur conique, silencieux à deux cerclages, sortie tournée devant la roue arrière.
    const axe = /** @type {P3} */ ([-1, -0.18, 0.24]);
    q.push(...k.orient(k.lathe([[0, -0.004], [0.05, -0.004], [0.052, 0.01], [0.05, 0.03], [0.036, 0.12], [0.036, 0.16]], { material: M, segments: 32 }), { position: [0.51, 0.264, 0.583], normal: axe }));
    q.push(...k.place(k.lathe([[0.034, 0], [0.044, 0.006], [0.051, 0.02], [0.053, 0.04], [0.053, 1.0], [0.051, 1.02], [0.044, 1.034], [0.034, 1.04]], { material: M, segments: 36 }), { position: [0.375, 0.24, 0.625], rotation: [0, -Math.PI / 2, 0] }));
    for (const x of [0.29, -0.6]) q.push(...k.place(k.lathe([[0.053, -0.011], [0.0565, -0.009], [0.0565, 0.009], [0.053, 0.011]], { material: 'black', segments: 36 }), { position: [x, 0.24, 0.625], rotation: [0, Math.PI / 2, 0] }));
    for (const x of [0.29, -0.6]) q.push(...k.rod([x, 0.285, 0.605], [x, 0.31, 0.55], 0.009, { material: 'black', radial: 10 }));
    const { position, direction, r } = SORTIE;
    q.push(...k.tube(cintrer([[-0.65, 0.24, 0.625], [-0.84, 0.24, 0.632], [position[0] + 0.015, 0.256, position[2] - 0.045]], 0.1), { material: M, radius: r, segments: 16, radial: 16 }));
    q.push(...k.orient([...k.lathe([[r, -0.05], [r + 0.002, -0.01], [r + 0.006, 0], [r + 0.003, 0.004], [r - 0.002, 0]], { material: M, segments: 32 }), ...k.lathe([[r - 0.001, -0.012], [0, -0.012]], { material: 'black', segments: 32 })], { position, normal: direction }));
    p.push(...(s < 0 ? k.symmetric(q).slice(q.length) : q));
  }
  return p;
}

/** Combiné ressort-amortisseur. @param {Kit} k @param {P3} bas @param {P3} haut @returns {Parts} */
function amortisseur(k, bas, haut) {
  const d = /** @type {P3} */ ([haut[0] - bas[0], haut[1] - bas[1], haut[2] - bas[2]]);
  const l = Math.hypot(...d);
  const tours = 6;
  /** @type {P3[]} */
  const spire = Array.from({ length: tours * 12 + 1 }, (_, i) => {
    const a = (i / 12) * 2 * Math.PI;
    return [0.033 * Math.cos(a), 0.033 * Math.sin(a), l * (0.2 + (0.7 * i) / (tours * 12))];
  });
  return k.orient(
    [
      ...k.lathe([[0, 0], [0.021, 0], [0.021, l * 0.55], [0.0095, l * 0.56], [0.0095, l], [0, l]], { material: 'alu', segments: 20 }),
      ...[0.18, 0.92].flatMap((t) => k.place(k.lathe([[0, -0.006], [0.042, -0.006], [0.042, 0.006], [0, 0.006]], { material: 'alu', segments: 26 }), { position: [0, 0, l * t] })),
      ...k.tube(spire, { material: 'chrome', radius: 0.0052, segments: tours * 11, radial: 4 }),
    ],
    { position: bas, normal: d, up: [1, 0, 0] },
  );
}
