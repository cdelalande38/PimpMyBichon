// @ts-check
// Le 4x4 : un franchisseur carré à trois portes, tiré d'un modèle CC0 (origine.glb, voir CREDITS.md) ramené aux neuf
// dixièmes (4,36 m hors tout, 1,93 m de large, 2,26 m de haut, galerie comprise).
// - La tôle (caisse, cabine, toit, porte arrière, pare-chocs) garde les formes d'origine : normales recalculées, puis
//   découpe au plan (tole.mjs) pour les joints de portes et de capot, la lunette et les ouvertures de l'habitacle.
// - Les tubes, optiques, jerricans et la roue de secours, trop facettés dans la source, sont refaits à la même place.
// - L'habitacle (interieur.mjs) descend au plancher : celui de la source s'arrêtait à la ceinture de caisse.
// - Le capot est un nœud à part, charnière côté pare-brise (capot.mjs : sa variante vitrée et le compartiment moteur).
// Le modèle est centré sur ses extrémités (treuil devant, roue de secours derrière) : l'app centre sur la boîte, le
// repère du manifeste est donc celui d'ici.

import { coque, lireOrigine } from '../../../tools/vehicles/origine.mjs';
import { buildRim, buildTire, readCatalogue } from '../../../tools/vehicles/roues.mjs';
import { projecteur } from '../finitions.mjs';
import compartimentMoteur from './capot.mjs';
import interieur, { ancres } from './interieur.mjs';
import { couper, ranger, triangles } from './tole.mjs';

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Face} Face */
/** @typedef {[number, number, number]} P3 */
/** @typedef {import('./tole.mjs').Plan} Plan */

const S = 0.9;
/** Roues : demi-empattement, rayon, demi-voie. */
const ESSIEU = 1.197;
const RAYON = 0.36;
const VOIE = 0.738;
/** Passages de roue : hauteur du centre, rayon de la tôle, paroi intérieure devant et derrière. */
const ARCHE = /** @type {const} */ ({ y: 0.39, r: 0.4335, dedans: [0.42, 0.5] });
const FLANC = 0.828; // demi-largeur de la caisse
const NEZ = 1.881; // face avant
const DOS = -1.881; // face arrière
const BOUT = 2.18; // treuil devant, roue de secours derrière
const JOINT = 0.0035; // demi-largeur d'un joint
const PORTE = /** @type {const} */ ({ x0: -0.422, x1: 0.285, bas: 0.535, haut: 1.765 }); // x0 : milieu du montant entre les deux vitres
const CAPOT = /** @type {const} */ ({ x0: 0.472, x1: 1.8, z: 0.714 });
const LUNETTE = /** @type {const} */ ({ y0: 1.33, y1: 1.65, z: 0.45 });

/** Les deux bords d'un joint, perpendiculaire à un axe. @param {0 | 1 | 2} axe @param {number} d @returns {Plan[]} */
const joint = (axe, d) => [-JOINT, JOINT].map((e) => /** @type {Plan} */ ([axe === 0 ? 1 : 0, axe === 1 ? 1 : 0, axe === 2 ? 1 : 0, d + e]));
const pres = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b) < JOINT;

/** @param {Kit} k */
export default function quatreQuatre(k) {
  const source = lireOrigine(new URL('./origine.glb', import.meta.url));
  /** Une coque de la source à sa place, lissée, d'une seule matière. @param {string} nom @param {string} role @param {number} [pli] @returns {Parts} */
  const reprise = (nom, role, pli = 42) => ranger(k, triangles(coque(source, nom, role), S, pli), () => role);
  /** @param {number} l @param {number} h @param {number} r @param {number} p @param {string} material @param {number} [bevel] @param {'x' | 'y' | 'z'} [axis] */
  const bloc = (l, h, r, p, material, bevel = 0.004, axis = 'z') => k.roundedExtrude(k.roundedRect(l, h, r, r < 0.02 ? 2 : 4), { material, depth: p, bevel, bevelSegments: bevel < 0.005 ? 1 : 2, axis });
  const a = (/** @type {Parts} */ p, /** @type {P3} */ position) => k.place(p, { position });
  const devant = (/** @type {Parts} */ p, /** @type {P3} */ position) => k.orient(p, { position, normal: [1, 0, 0] });
  const derriere = (/** @type {Parts} */ p, /** @type {P3} */ position) => k.orient(p, { position, normal: [-1, 0, 0] });

  // --- Tôle ------------------------------------------------------------------------------------
  // Bord avant de la porte au-dessus de la ceinture : incliné comme le montant de pare-brise.
  const montant = (/** @type {number} */ x, /** @type {number} */ y) => 0.9954 * x + 0.0957 * y - 0.3899;
  // Le bord du passage de roue recule sous l'élargisseur, au ras de la voûte : la roue tourne et braque sans toucher la tôle.
  const tole = triangles(coque(source, 'body_01', 'paint_carrosserie'), S, 42);
  for (const { p } of tole.flat()) {
    const [x = 0, y = 0] = p;
    const [dx, dy] = [x - Math.sign(x) * ESSIEU, y - ARCHE.y];
    const r = Math.hypot(dx, dy);
    if (r < ARCHE.r + 0.014) p.splice(0, 2, x + dx * ((ARCHE.r + 0.014) / r - 1), y + dy * ((ARCHE.r + 0.014) / r - 1));
  }
  const basDeCaisse = ranger(
    k,
    couper(tole, [
      ...joint(0, PORTE.x0), ...joint(0, PORTE.x1), ...joint(1, PORTE.bas), ...joint(0, CAPOT.x0), ...joint(0, CAPOT.x1), ...joint(2, CAPOT.z), ...joint(2, -CAPOT.z),
      [1, 0, 0, -1.86], [1, 0, 0, 0.38], [0, 0, 1, 0.793], [0, 0, 1, -0.793],
    ]),
    (f) => {
      const z = Math.abs(f.z);
      if (Math.hypot(Math.abs(f.x) - ESSIEU, f.y - ARCHE.y) < ARCHE.r + 0.02 && Math.abs(f.nz) < 0.5) return null; // refait : passages de roue
      if (f.ny > 0.6 && f.y > 1 && f.x > -1.86 && f.x < 0.38 && z < 0.793) return null; // ouvert sous la cabine
      if (f.ny < -0.9 && f.y < 0.46) return 'black';
      if (f.ny > 0.6 && f.y > 1 && f.x > CAPOT.x0 - JOINT && f.x < CAPOT.x1 + JOINT && z < CAPOT.z + JOINT) return pres(f.x, CAPOT.x0) || pres(f.x, CAPOT.x1) || pres(z, CAPOT.z) ? 'black' : 'paint_capot';
      const flanc = z > 0.77 && f.y > PORTE.bas - JOINT && f.x > PORTE.x0 - JOINT && f.x < PORTE.x1 + JOINT;
      return flanc && (pres(f.x, PORTE.x0) || pres(f.x, PORTE.x1) || pres(f.y, PORTE.bas)) ? 'black' : 'paint_carrosserie';
    },
  );
  /** @type {Plan[]} */
  const lunette = [[0, 1, 0, LUNETTE.y0], [0, 1, 0, LUNETTE.y1], [0, 0, 1, LUNETTE.z], [0, 0, 1, -LUNETTE.z]];
  const dansLunette = (/** @type {Face} */ f) => f.x < -1.7 && Math.abs(f.nx) > 0.5 && f.y > LUNETTE.y0 && f.y < LUNETTE.y1 && Math.abs(f.z) < LUNETTE.z;
  const cabine = coque(source, 'body_02', { t_404050: 'black', reste: 'paint_carrosserie' });
  const cabineDehors = ranger(
    k,
    couper(triangles(cabine.filter((p) => p.material !== 'black'), S, 42), [...lunette, ...joint(0, PORTE.x0), ...joint(1, PORTE.haut), [0.9954, 0.0957, 0, 0.3899 - JOINT], [0.9954, 0.0957, 0, 0.3899 + JOINT]]),
    (f) => {
      if (dansLunette(f) || (f.ny > 0.5 && f.y > 1.8)) return null; // lunette ; dessus caché sous le toit
      const flanc = Math.abs(f.nz) > 0.6 && f.y < PORTE.haut + JOINT && f.x > PORTE.x0 - JOINT && montant(f.x, f.y) < JOINT;
      return flanc && (pres(f.x, PORTE.x0) || pres(f.y, PORTE.haut) || Math.abs(montant(f.x, f.y)) < JOINT) ? 'black' : 'paint_carrosserie';
    },
  );
  /** Coque percée à la lunette. @param {Parts} parts @param {string} role */
  const percee = (parts, role) => ranger(k, couper(triangles(parts, S, 42), lunette), (f) => (dansLunette(f) ? null : role));
  const estCapot = (/** @type {Parts[number]} */ p) => p.material === 'paint_capot';
  /** @type {Parts} */
  const caisse = [
    ...basDeCaisse.filter((p) => !estCapot(p)),
    ...cabineDehors,
    ...a(percee(coque(source, 'body_07', 'black'), 'black'), [-0.006, 0, 0]),
    ...percee(coque(source, 'rear_door_02', 'paint_carrosserie'), 'paint_carrosserie'),
    // Le toit, sans son dessous : le pavillon de la cabine est la seule peau vue de l'intérieur.
    ...ranger(k, couper(triangles(coque(source, 'body_08', 'paint_toit'), S, 42), [[1, 0, 0, -1.82], [1, 0, 0, 0.3], [0, 0, 1, 0.74], [0, 0, 1, -0.74]]), (f) => (f.ny < -0.5 && f.x > -1.82 && f.x < 0.3 && Math.abs(f.z) < 0.74 ? null : 'paint_toit')),
  ];
  // Bombé du capot : un panneau en relief qui suit sa pente.
  const pente = k.smoothCurve([[0.414, 1.1115], [0.774, 1.1079], [1.134, 1.0998], [1.332, 1.0917], [1.575, 1.0791], [1.809, 1.0665]]);
  const bombe = k.loft({
    sectionAt: (x) => {
      const retrait = k.endInset(x, 0.6, 0.04) + k.endInset(x, 1.7, 0.04);
      const y = pente(x);
      return k.mirrorSection(k.roundedHalf({ bottom: y - 0.02, top: y + 0.016, halfWidthBottom: 0.54 - retrait, halfWidthTop: 0.525 - retrait, rBottom: 0.002, rTop: 0.012, n: 3 }));
    },
    xs: k.sampleX(0.6, 1.7, { step: 0.11, endZone: 0.05, endCount: 4 }),
    material: 'paint_capot',
  });
  const capot = compartimentMoteur(k, { tole: basDeCaisse.filter(estCapot), bombe, pente, x0: CAPOT.x0, x1: CAPOT.x1, z: CAPOT.z });
  // Passages de roue : voûte et paroi, vues du dehors comme de l'habitacle ; fond plat entre les parois.
  for (const [signe, dedans] of /** @type {const} */ ([[1, ARCHE.dedans[0]], [-1, ARCHE.dedans[1]]])) {
    const demi = Math.asin((0.45 - ARCHE.y) / ARCHE.r) * (180 / Math.PI);
    const exterieur = k.arc(0, 0, ARCHE.r + 0.014, demi, 180 - demi, 32);
    const voute = [...exterieur, ...k.arc(0, 0, ARCHE.r - 0.001, 180 - demi, demi, 32)];
    const pose = (/** @type {Parts} */ p, /** @type {number} */ z) => a(p, [signe * ESSIEU, ARCHE.y, z]);
    caisse.push(
      ...k.symmetric([
        ...pose(k.roundedExtrude(voute, { material: 'black', depth: 0.832 - dedans }), (0.832 + dedans) / 2),
        ...pose(k.roundedExtrude(exterieur, { material: 'black', depth: 0.012 }), dedans - 0.006),
      ]),
      ...a(bloc(0.9, 2 * dedans, 0.01, 0.01, 'black', 0, 'y'), [signe * ESSIEU, 0.452, 0]),
    );
  }

  // --- Vitres : les panneaux d'origine, et une lunette au-dessus de la roue de secours -------------
  /** @type {Parts} */
  const vitres = ['windows_01', 'windows_02', 'windows_03', 'windows_04', 'windows_05'].flatMap((nom) => reprise(nom, 'glass'));
  const [ly, lh, ll] = [(LUNETTE.y0 + LUNETTE.y1) / 2, LUNETTE.y1 - LUNETTE.y0, 2 * LUNETTE.z];
  vitres.push(
    ...a(k.roundedExtrude(k.roundedRect(ll + 0.03, lh + 0.03, 0.03, 4), { material: 'black', depth: 0.092, bevel: 0.004, bevelSegments: 1, axis: 'x', holes: [k.roundedRect(ll - 0.03, lh - 0.03, 0.03, 4)] }), [-1.868, ly, 0]),
    ...a(k.roundedExtrude(k.roundedRect(ll - 0.03, lh - 0.03, 0.03, 4), { material: 'glass', depth: 0.006, axis: 'x' }), [-1.888, ly, 0]),
  );

  // --- Renforts : pare-chocs d'origine, pare-buffle, marchepieds, élargisseurs ----------------------
  /** @type {Parts} */
  const renforts = [...reprise('body_10', 'paint_renforts'), ...reprise('body_11', 'paint_renforts'), ...reprise('body_23', 'paint_renforts'), ...reprise('body_24', 'paint_renforts')];
  /** @type {P3[]} */
  const cintre = [[1.93, 0.56, 0.522], [1.99, 0.585, 0.522], [2.03, 0.65, 0.522], [2.065, 0.77, 0.522], [2.09, 0.89, 0.518], [2.085, 0.95, 0.495], [2.066, 1.0, 0.44], [2.045, 1.02, 0.35], [2.035, 1.024, 0.2]];
  renforts.push(
    ...k.tube([...cintre, ...cintre.map(([x, y, z]) => /** @type {P3} */ ([x, y, -z])).reverse()], { material: 'paint_renforts', radius: 0.029, segments: 96, radial: 14 }),
    ...k.rod([2.068, 0.79, -0.52], [2.068, 0.79, 0.52], 0.021, { material: 'paint_renforts', radial: 14 }),
  );
  for (const z of [-0.2, 0.2]) renforts.push(...k.tube([[2.068, 0.79, z], [2.058, 0.92, z], [2.036, 1.02, z]], { material: 'paint_renforts', radius: 0.014, segments: 12, radial: 10 }));
  /** @type {Parts} */
  const quincaillerie = [];
  // Marchepieds : bandes striées et pattes vers le châssis.
  for (const x of [-0.5, 0, 0.5]) quincaillerie.push(...k.symmetric(k.rod([x, 0.41, 0.4], [x, 0.435, 0.8], 0.016, { material: 'black', radial: 8 })));
  for (let i = 0; i < 3; i += 1) quincaillerie.push(...k.symmetric(a(bloc(1.26, 0.009, 0.004, 0.006, 'alu', 0.002, 'y'), [0, 0.4695, 0.836 + i * 0.024])));
  /** @type {Parts} */
  const elargisseurs = [];
  for (const signe of [1, -1]) {
    const contour = [...k.arc(0, 0, 0.497, 8, 172, 28), ...k.arc(0, 0, 0.43, 172, 8, 28)];
    elargisseurs.push(...k.symmetric(a(k.roundedExtrude(contour, { material: 'paint_elargisseurs', depth: 0.075, bevel: 0.016, bevelSegments: 3 }), [signe * ESSIEU, ARCHE.y, 0.852])));
    for (let i = 0; i < 9; i += 1) {
      const angle = ((18 + i * 18) * Math.PI) / 180;
      const vis = k.lathe([[0.009, 0], [0.009, 0.003], [0.006, 0.006], [0, 0.006]], { material: 'alu', segments: 6 });
      quincaillerie.push(...k.symmetric(a(vis, [signe * ESSIEU + 0.468 * Math.cos(angle), ARCHE.y + 0.468 * Math.sin(angle), 0.889])));
    }
  }

  // --- Face avant : calandre, phares ronds, clignotants, treuil ----------------------------------
  const cerclage = (/** @type {number} */ r, /** @type {string} */ material) => k.lathe([[r + 0.016, 0], [r + 0.014, 0.012], [r + 0.006, 0.018], [r, 0.014], [r - 0.004, 0.004]], { material, segments: 40, crease: 60 });
  /** @type {Parts} */
  const face = [
    ...a(bloc(0.76, 0.3, 0.035, 0.024, 'black', 0.008, 'x'), [NEZ, 0.84, 0]),
    ...a(k.roundedExtrude(k.roundedRect(0.775, 0.315, 0.04, 6), { material: 'chrome', depth: 0.022, bevel: 0.004, bevelSegments: 2, axis: 'x', holes: [k.roundedRect(0.735, 0.275, 0.03, 6)] }), [NEZ + 0.006, 0.84, 0]),
    ...['body_55', 'body_56', 'body_57'].flatMap((nom) => a(reprise(nom, 'chrome'), [0.012, 0, 0])),
  ];
  for (let i = 0; i < 21; i += 1) face.push(...a(bloc(0.008, 0.268, 0.003, 0.01, 'black', 0.002, 'x'), [NEZ + 0.014, 0.84, (i - 10) * 0.034]));
  face.push(
    ...k.symmetric([
      ...devant(k.lathe([[0.112, 0], [0.112, 0.004], [0.08, 0.004]], { material: 'black', segments: 40 }), [NEZ, 0.876, 0.576]),
      ...devant(cerclage(0.09, 'chrome'), [NEZ + 0.002, 0.876, 0.576]),
      ...devant(projecteur(k, 0.09), [NEZ + 0.006, 0.876, 0.576]),
      ...devant(cerclage(0.034, 'chrome'), [NEZ, 0.7, 0.62]),
      ...devant(k.lamp(k.circle(0, 0, 0.034, 28), { material: 'signal', bulge: 0.012, depth: 0.006 }), [NEZ + 0.004, 0.7, 0.62]),
      ...a(bloc(0.05, 0.02, 0.006, 0.022, 'black', 0.004), [1.5, 1.05, FLANC - 0.028]), // attache de capot
    ]),
  );
  // Treuil : socle, moteur et réducteur, tambour et son câble, guide à rouleaux, crochet.
  const cable = [/** @type {[number, number]} */ ([0, -0.1])];
  for (let i = 0; i <= 24; i += 1) cable.push([i % 2 ? 0.04 : 0.034, -0.1 + i / 120]);
  cable.push([0, 0.1]);
  const [tx, ty] = [2.04, 0.56];
  quincaillerie.push(
    ...a(bloc(0.2, 0.44, 0.02, 0.014, 'black', 0.004, 'y'), [tx - 0.015, 0.488, 0]),
    ...a(k.lathe(cable, { material: 'alu', segments: 18, crease: 80 }), [tx, ty, 0]),
    ...k.symmetric(a(k.lathe([[0, -0.055], [0.052, -0.055], [0.06, -0.048], [0.06, 0.042], [0.046, 0.055], [0, 0.055]], { material: 'black', segments: 32 }), [tx, ty, 0.155])),
    ...k.rod([tx, ty + 0.054, -0.11], [tx, ty + 0.054, 0.11], 0.008, { material: 'black', radial: 8 }),
    ...a(k.roundedExtrude(k.roundedRect(0.26, 0.1, 0.012, 3), { material: 'black', depth: 0.01, bevel: 0.002, bevelSegments: 1, axis: 'x', holes: [k.roundedRect(0.2, 0.05, 0.008, 3)] }), [2.118, 0.545, 0]),
    ...[-1, 1].flatMap((s) => k.rod([2.128, 0.545 + s * 0.026, -0.1], [2.128, 0.545 + s * 0.026, 0.1], 0.009, { material: 'chrome', radial: 14 })),
    ...k.tube([[2.12, 0.545, 0], [2.14, 0.545, 0], [2.156, 0.528, 0], [2.168, 0.5, 0], [2.156, 0.476, 0], [2.136, 0.478, 0], [2.13, 0.496, 0]], { material: 'chrome', radius: 0.0095, segments: 28, radial: 10 }),
  );

  // --- Flancs : prise d'air, rétroviseurs, poignées, charnières, essuie-glaces ---------------------
  /** @type {P3[]} */
  const priseDAir = [[0.84, 0.86, 0.836], [0.79, 0.9, 0.848], [0.745, 0.965, 0.862], [0.69, 1.05, 0.87], [0.6, 1.108, 0.872], [0.49, 1.14, 0.866], [0.415, 1.2, 0.858], [0.382, 1.33, 0.848], [0.36, 1.55, 0.842], [0.325, 1.74, 0.832], [0.312, 1.88, 0.826]];
  quincaillerie.push(
    ...k.tube(priseDAir, { material: 'black', radius: 0.038, segments: 60, radial: 16 }),
    ...a(bloc(0.13, 0.13, 0.03, 0.022, 'black', 0.006), [0.835, 0.865, FLANC + 0.006]),
    ...a(bloc(0.115, 0.115, 0.035, 0.09, 'black', 0.02), [0.326, 1.905, 0.826]),
    ...[0, 1, 2, 3].flatMap((i) => a(bloc(0.006, 0.008, 0.002, 0.076, 'alu', 0.001), [0.385, 1.872 + i * 0.022, 0.826])),
    ...[1.35, 1.66].flatMap((y) => a(bloc(0.03, 0.026, 0.006, 0.05, 'black', 0.004), [y < 1.5 ? 0.376 : 0.338, y, 0.806])),
    ...[-0.66, 0.02].flatMap((z) => [
      ...a(k.lathe([[0.016, 0], [0.016, 0.02], [0.01, 0.028], [0, 0.028]], { material: 'black', axis: 'x', segments: 14 }), [0.384, 1.14, z]),
      ...k.rod([0.405, 1.14, z], [0.388, 1.225, z + 0.27], 0.006, { material: 'black', radial: 8 }),
      ...k.rod([0.382, 1.2, z + 0.03], [0.374, 1.25, z + 0.52], 0.007, { material: 'black', radial: 8 }),
    ]),
    ...reprise('body_18', 'black'),
    ...reprise('body_19', 'black'),
    ...a(reprise('body_38', 'chrome'), [0, 0, -0.007]),
    ...a(reprise('body_39', 'chrome'), [0, 0, 0.007]),
    ...k.symmetric([
      ...k.tube([[0.25, 1.17, 0.79], [0.242, 1.2, 0.835], [0.232, 1.27, 0.87]], { material: 'black', radius: 0.013, segments: 12, radial: 10 }),
      ...a(bloc(0.005, 0.1, 0.014, 0.124, 'chrome', 0.002), [0.1735, 1.314, 0.891]),
      ...a(bloc(0.15, 0.05, 0.014, 0.008, 'black', 0.003), [-0.284, 1.008, FLANC - 0.0025]),
      ...[0.68, 0.92].flatMap((y) => [
        ...k.rod([0.297, y - 0.035, FLANC + 0.006], [0.297, y + 0.035, FLANC + 0.006], 0.011, { material: 'black', radial: 12 }),
        ...a(bloc(0.075, 0.045, 0.008, 0.008, 'black', 0.003), [0.252, y, FLANC + 0.003]),
      ]),
    ]),
  );

  // --- Dos : feux, plaque vierge, charnières et poignée de la porte, bavettes ------------------------
  /** @type {Parts} */
  const dos = k.symmetric([
    ...derriere(bloc(0.108, 0.29, 0.02, 0.03, 'black', 0.007), [DOS - 0.006, 0.8, 0.706]),
    ...derriere(k.lamp(k.roundedRect(0.086, 0.115, 0.012, 4), { material: 'tail', bulge: 0.01, depth: 0.007 }), [DOS - 0.021, 0.87, 0.706]),
    ...derriere(k.lamp(k.roundedRect(0.086, 0.068, 0.01, 4), { material: 'signal', bulge: 0.008, depth: 0.007 }), [DOS - 0.021, 0.773, 0.706]),
    ...derriere(k.lamp(k.roundedRect(0.086, 0.044, 0.008, 4), { material: 'tail', bulge: 0.006, depth: 0.007 }), [DOS - 0.021, 0.71, 0.706]),
    ...a(bloc(0.012, 0.1, 0.012, 0.25, 'black', 0.003), [-1.7, 0.41, 0.735]), // courte : de la poursuite, le pneu se voit toucher la route
  ]);
  dos.push(
    ...derriere(bloc(0.53, 0.13, 0.01, 0.012, 'black', 0.003), [-1.973, 0.522, 0]),
    ...derriere(bloc(0.51, 0.108, 0.006, 0.005, 'alu', 0.001), [-1.981, 0.522, 0]),
    ...[0.72, 1.15, 1.58].flatMap((y) => [
      ...k.rod([-1.915, y - 0.04, 0.578], [-1.915, y + 0.04, 0.578], 0.013, { material: 'black', radial: 12 }),
      ...derriere(bloc(0.11, 0.05, 0.008, 0.01, 'black', 0.003), [-1.908, y, 0.51]),
    ]),
    ...derriere(bloc(0.13, 0.055, 0.014, 0.014, 'black', 0.004), [-1.91, 1.2, -0.47]),
    ...derriere(bloc(0.1, 0.02, 0.008, 0.014, 'chrome', 0.004), [-1.924, 1.2, -0.47]),
  );

  // --- Roue de secours, sur la porte : pneu du catalogue et jante tôle, à la cote des quatre autres -------
  const roues = readCatalogue();
  const ref = roues.reference.car;
  const pneu = roues.tires.find((t) => t.id === 'tout_terrain');
  const jante = roues.rims.find((r) => r.id === 'tole');
  if (!pneu || !jante) throw new Error('roue de secours : pneu tout_terrain ou jante tole absents du catalogue');
  // Tôle de la jante aux normales pesées par la surface : le voile, vu de près en poursuite, reste plat entre ses trous.
  const rim = buildRim(jante, roues);
  const voile = triangles(rim.filter((p) => p.material === 'paint_jantes'), 1, 42);
  const secours = [...ranger(k, voile, () => 'paint_jantes'), ...rim.filter((p) => p.material !== 'paint_jantes'), ...buildTire(pneu, 'car', roues).filter((p) => p.material === 'rubber')];
  const [largeurRef, xSecours, ySecours] = [0.2, -BOUT + 0.138, 0.99];
  /** @type {Parts} */
  const porteRoue = [ // sa platine ferme le fond : les trous de la jante se lisent en noir, pas à la couleur de la porte
    ...derriere(k.lathe([[0.1, 0], [0.1, 0.09], [0.222, 0.09], [0.222, 0.1], [0.06, 0.1], [0.06, 0.13], [0, 0.13]], { material: 'black', segments: 28 }), [-1.9, ySecours, 0]),
  ];

  // --- Toit : galerie, jerricans, rampe de projecteurs --------------------------------------------
  // La galerie s'arrête avant l'arrière du toit : la place d'un aileron.
  const [gx, gl, gz] = [-0.5665, 1.727, 1.44];
  const cadre = (/** @type {number} */ y, /** @type {number} */ r) => k.tube(k.roundedRect(gl, gz, 0.09, 6).map(([x, z]) => /** @type {P3} */ ([gx + x, y, z])), { material: 'paint_galerie', radius: r, closed: true, segments: 92, radial: 8 });
  /** @type {Parts} */
  const galerie = [...cadre(1.985, 0.018), ...cadre(1.905, 0.014)];
  for (const x of [-1.39, -0.978, -0.5665, -0.155, 0.257]) {
    galerie.push(...k.symmetric([...k.rod([x, 1.855, 0.72], [x, 1.985, 0.72], 0.013, { material: 'paint_galerie', radial: 10 }), ...a(bloc(0.07, 0.05, 0.01, 0.012, 'black', 0.003, 'y'), [x, 1.862, 0.72])]));
  }
  for (let i = 0; i < 9; i += 1) galerie.push(...a(bloc(0.045, 1.44, 0.008, 0.014, 'paint_galerie', 0.003, 'y'), [-1.326 + i * 0.19, 1.905, 0]));
  /** @type {Parts} */
  const jerricans = [];
  for (const z of [-0.216, 0.216]) {
    const flanc = [-1, 1].flatMap((s) => [
      ...k.place(bloc(0.33, 0.034, 0.012, 0.012, 'paint_jerricans', 0.005), { position: [0, 0, s * 0.112], rotation: [0, 0, 0.62] }),
      ...k.place(bloc(0.33, 0.034, 0.012, 0.012, 'paint_jerricans', 0.005), { position: [0, 0, s * 0.112], rotation: [0, 0, -0.62] }),
    ]);
    jerricans.push(
      ...a([...bloc(0.375, 0.3, 0.045, 0.225, 'paint_jerricans', 0.026), ...flanc], [-1.2, 2.063, z]),
      ...[-0.055, 0, 0.055].flatMap((dz) => k.tube([[-1.3, 2.205, z + dz], [-1.28, 2.236, z + dz], [-1.2, 2.24, z + dz], [-1.12, 2.236, z + dz], [-1.1, 2.205, z + dz]], { material: 'paint_jerricans', radius: 0.0085, segments: 20, radial: 8 })),
      ...a(k.lathe([[0.03, 0], [0.03, 0.03], [0.024, 0.038], [0, 0.038]], { material: 'black', axis: 'y', segments: 20 }), [-1.052, 2.2, z]),
      ...a(k.roundedExtrude(k.roundedRect(0.382, 0.307, 0.048, 4), { material: 'black', depth: 0.03, axis: 'z', holes: [k.roundedRect(0.374, 0.299, 0.045, 4)] }), [-1.2, 2.063, z]),
    );
  }
  /** @type {Parts} */
  const rampe = [];
  for (const z of [-0.432, -0.144, 0.144, 0.432]) {
    rampe.push(
      ...devant(k.lathe([[0, 0], [0.045, 0.004], [0.07, 0.03], [0.08, 0.07], [0.08, 0.08], [0.072, 0.08], [0.07, 0.07]], { material: 'black', segments: 32 }), [0.268, 2.08, z]),
      ...devant(projecteur(k, 0.073), [0.339, 2.08, z]),
      ...a(k.roundedExtrude([[-0.012, -0.095], [0.012, -0.095], [0.012, -0.06], [-0.012, -0.06]], { material: 'black', depth: 0.05 }), [0.3, 2.08, z]),
    );
  }

  // --- Dessous : longerons, ponts, amortisseurs, échappement ---------------------------------------
  /** @type {Parts} */
  const dessous = [
    ...k.symmetric(a(bloc(3.5, 0.1, 0.012, 0.07, 'black', 0.006), [0, 0.4, 0.33])),
    ...[-1.65, -0.55, 0.35, 1.65].flatMap((x) => a(bloc(0.08, 0.07, 0.01, 0.62, 'black', 0.006), [x, 0.4, 0])),
    ...a(bloc(0.75, 0.14, 0.05, 0.26, 'black', 0.03), [0.2, 0.37, 0]),
    ...k.rod([-1.1, 0.35, 0.06], [1.1, 0.35, 0.06], 0.024, { material: 'alu', radial: 12 }),
  ];
  for (const s of [1, -1]) {
    dessous.push(
      ...k.rod([s * ESSIEU, 0.35, -0.5], [s * ESSIEU, 0.35, 0.5], 0.036, { material: 'black', radial: 16 }),
      ...k.ellipsoid([s * ESSIEU, 0.35, 0.06], [0.12, 0.105, 0.1], { material: 'black', segments: 24 }),
      ...k.symmetric(k.rod([s * ESSIEU - 0.08, 0.36, 0.38], [s * ESSIEU - 0.14, 0.62, 0.36], 0.024, { material: 'paint_renforts', radial: 12 })),
    );
  }
  /** @type {Parts} */
  const echappement = [
    ...k.tube([[0.1, 0.345, 0.2], [-0.5, 0.345, 0.22], [-0.95, 0.37, 0.24], [-1.197, 0.47, 0.26], [-1.45, 0.39, 0.36], [-1.65, 0.355, 0.5], [-1.95, 0.35, 0.52]], { material: 'alu', radius: 0.026, segments: 44, radial: 12, caps: false }),
    ...a(k.roundedExtrude(k.circle(0, 0, 0.075, 28), { material: 'alu', depth: 0.42, bevel: 0.015, axis: 'x' }), [-0.45, 0.345, 0.22]),
    ...a(k.lathe([[0.03, 0.1], [0.03, 0], [0.036, 0], [0.036, 0.1], [0.033, 0.103], [0.03, 0.1]].map(([r = 0, h = 0]) => /** @type {[number, number]} */ ([r, -h])), { material: 'chrome', axis: 'x', segments: 32 }), [-1.9, 0.35, 0.519]),
    ...a(k.lathe([[0, 0], [0.031, 0]].map(([r = 0, h = 0]) => /** @type {[number, number]} */ ([r, h])).reverse(), { material: 'black', axis: 'x', segments: 24 }), [-1.94, 0.35, 0.519]),
  ];

  const m = new k.Model('quatre-quatre');
  m.material('paint_carrosserie', { color: '#7f9b78' })
    .material('paint_toit', { color: '#efe5cf' })
    .material('paint_capot', { color: '#7f9b78' })
    .material('paint_elargisseurs', { color: '#1d1f22', roughness: 0.7 })
    .material('paint_renforts', { color: '#1d1f22', roughness: 0.7 })
    .material('paint_galerie', { color: '#1d1f22', roughness: 0.7 })
    .material('paint_jerricans', { color: '#c8402a', roughness: 0.6 })
    .material('paint_jantes', { color: '#efe5cf' })
    .material('paint_sellerie', { color: '#8a5230', roughness: 0.6 });
  // Le noir de toute la voiture est à la caisse, verres et chromes aux accessoires : un appel de dessin par matière, comme
  // l'app les fond ; la rampe ne garde que ses ampoules, l'échappement que son métal (nœuds que l'app règle à part).
  const noir = (/** @type {Parts[number]} */ p) => p.material === 'black';
  const roueDeSecours = k.place(k.orient(secours, { position: [0, 0, 0], normal: [-1, 0, 0] }), { position: [xSecours, ySecours, 0], scale: [0.251 / largeurRef, RAYON / ref.outer, RAYON / ref.outer] });
  const accessoires = [...roueDeSecours, ...renforts, ...elargisseurs, ...face, ...quincaillerie, ...dos, ...porteRoue, ...galerie, ...jerricans, ...dessous, ...rampe.filter((p) => p.material !== 'lamp'), ...echappement.filter(noir)];
  m.add('carrosserie', [...caisse, ...vitres, ...accessoires.filter(noir)]);
  m.add('accessoires', accessoires.filter((p) => !noir(p)));
  // Capot (pivot sur la charnière, l'app le tourne autour de son Z), variante vitrée et compartiment : manifeste, pieces.capot.
  m.anchor('capot_moteur', { position: capot.charniere }, capot.origine);
  m.anchor('capot_moteur_vitre', { position: capot.charniere }, capot.vitre);
  m.add('compartiment_moteur', capot.compartiment);
  m.add('rampe_de_toit', rampe.filter((p) => p.material === 'lamp'));
  m.add('echappement', echappement.filter((p) => !noir(p)));
  m.add('habitacle', interieur(k, { reprise, percee, cabine: cabine.filter((p) => p.material === 'black'), arche: { x: -ESSIEU, y: ARCHE.y, r: ARCHE.r + 0.014 } }));
  for (const { node, ...pose } of ancres(k)) m.anchor(node, pose);
  for (const [essieu, x] of /** @type {const} */ ([['avant', ESSIEU], ['arriere', -ESSIEU]])) {
    m.anchor(`roue_${essieu}_droite`, { position: [x, RAYON, VOIE] });
    m.anchor(`roue_${essieu}_gauche`, { position: [x, RAYON, -VOIE], rotation: [0, Math.PI, 0] });
  }
  return m;
}
