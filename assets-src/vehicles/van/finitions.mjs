// @ts-check

/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number, number]} P3 */

/** Pièces en coordonnées locales de la face, +Z vers le spectateur.
 * @param {Kit} k @param {number} avant @param {number} arriere @param {number} bordFeu
 * @returns {Parts} */
export function finitions(k, avant, arriere, bordFeu) {
  /** @param {string} material @param {P3} taille @param {P3} position @param {number} [rayon] */
  const moulure = (material, [w, h, d], position, rayon = 0.005) =>
    k.place(
      k.roundedExtrude(k.roundedRect(w, h, rayon, 2), {
        material,
        depth: d,
        bevel: Math.min(d * 0.4, rayon * 0.5),
        bevelSegments: 1,
      }),
      { position },
    );

  // Plaques vierges de série, cadre satiné, quatre têtes de vis en relief.
  const vis = k.lathe([[0.006,0],[0.006,0.002],[0.0045,0.004],[0,0.004]],{material:'alu',segments:8});
  /** @param {number} y */
  const platine = (y) => [
    ...moulure('black', [0.55, 0.143, 0.014], [0, y, 0.005], 0.014),
    ...moulure('alu', [0.512, 0.114, 0.005], [0, y, 0.013]),
    ...moulure('black', [0.496, 0.098, 0.004], [0, y, 0.016]),
    ...[-0.23, 0.23].flatMap(x => [
      ...k.place(vis, { position: [x, y + 0.033, 0.017] }),
      ...k.place(vis, { position: [x, y - 0.033, 0.017] }),
    ]),
  ];

  const nez = [
    // Le socle avance la plaque de 14 mm. Avec les vis elle dépasse
    // le bouclier de 35 mm, soit 4 mm de plus que la marche arrière.
    ...moulure('black', [0.567, 0.152, 0.018], [0, 0.612, 0.007], 0.017),
    ...k.place(platine(0.612), { position: [0, 0, 0.014] }),
    ...moulure('black', [0.984, 0.032, 0.015], [0, 0.275, 0.005]),
    ...moulure('alu', [0.933, 0.009, 0.006], [0, 0.286, 0.013], 0.003),
    ...moulure('black', [0.99, 0.027, 0.014], [0, 0.482, 0.005]),
  ];
  for (const x of [-0.32, -0.16, 0, 0.16, 0.32]) {
    nez.push(...moulure('black', [0.014, 0.167, 0.012], [x, 0.379, 0.004], 0.002));
  }

  // Les logements noirs couvrent les aplats du hayon, le retour coloré
  // sur le flanc reste visible. Une glace bombée tient devant les nervures.
  const centre = bordFeu + 0.057;
  // La tôle tourne sur un quart de cercle de 6 cm. Chaque nervure
  // revient sur le flanc et finit sous la tôle pour éviter un bout ouvert.
  /** @param {number} y @param {string} material @param {number} radius */
  const retour = (y, material, radius) =>
    k.tube(
      [
        [arriere + 0.002, y, bordFeu + 0.106],
        [arriere + 0.006, y, 0.912],
        [arriere + 0.022, y, 0.936],
        [arriere + 0.044, y, 0.947],
        [arriere + 0.049, y, 0.947 - radius - 0.007],
      ],
      { material, radius, radial: 6, segments: 7, caps: false },
    );
  const angles = retour(0.91, 'signal', 0.016);
  const colonne = [
    ...moulure('black', [0.133, 0.462, 0.024], [centre, 0.93, 0.009], 0.021),
    ...moulure('signal', [0.108, 0.045, 0.009], [centre, 0.91, 0.024]),
    ...moulure('alu', [0.103, 0.012, 0.01], [centre, 0.875, 0.024]),
    ...moulure('alu', [0.103, 0.012, 0.01], [centre, 0.945, 0.024]),
    ...k.place(
      k.lamp(k.roundedRect(0.124, 0.45, 0.017, 3), { material: 'tail', depth: 0.003, bulge: 0.012, rings: 3 }).filter((p) => p.material === 'glass'),
      { position: [centre, 0.93, 0.03] },
    ),
  ];
  for (const [y, n] of [
    [0.732, 5],
    [0.969, 6],
  ]) {
    for (let i = 0; i < n; i++) {
      angles.push(...retour(y + i * 0.03, 'tail', 0.009));
      colonne.push(...moulure('tail', [0.105, 0.019, 0.011], [centre, y + i * 0.03, 0.024]));
    }
  }

  const hayon = [
    ...platine(0.812),
    ...moulure('black', [0.562, 0.06, 0.036], [0, 0.962, 0.016], 0.019),
    ...moulure('alu', [0.531, 0.012, 0.012], [0, 0.981, 0.033]),
    ...moulure('black', [1.406, 0.045, 0.046], [0, 0.492, 0.02], 0.013),
    ...moulure('alu', [1.32, 0.009, 0.011], [0, 0.492, 0.043], 0.003),
    // Essuie-glace avec pivot, bras articulé et lame contre la lunette.
    ...k.place(
      k.lathe(
        [
          [0.031, -0.003],
          [0.031, 0.032],
          [0.025, 0.038],
          [0, 0.038],
        ],
        { material: 'black', segments: 16 },
      ),
      { position: [0, 1.161, 0] },
    ),
    ...k.rod([0, 1.161, 0.03], [0.148, 1.236, 0.032], 0.015, { material: 'black', radial: 6 }),
    ...k.rod([0.148, 1.236, 0.032], [0.346, 1.25, 0.019], 0.012, { material: 'black', radial: 6 }),
    ...moulure('black', [0.49, 0.018, 0.016], [0.346, 1.25, 0.009]),
  ];
  // Les deux colonnes sont symétriques autour de l'axe vertical local.
  for (const signe of [-1, 1]) {
    hayon.push(
      ...k.place(colonne, { position: [(signe - 1) * centre, 0, 0] }),
      ...moulure('black', [0.192, 0.048, 0.012], [signe * 0.74, 0.416, 0.005], 0.013),
      ...moulure('tail', [0.166, 0.024, 0.008], [signe * 0.74, 0.416, 0.013], 0.01),
    );
  }

  // Les protections de portes s'arrêtent aux joints et avant les arches.
  /** @param {number} debut @param {number} fin */
  const protection = (debut, fin) => {
    const w = fin - debut,
      x = (debut + fin) / 2;
    return [...moulure('black', [w, 0.087, 0.027], [x, 0.582, 0.958], 0.015), ...moulure('alu', [w - 0.032, 0.014, 0.007], [x, 0.606, 0.973])];
  };
  // Le jeu centre le modèle sur ses extrémités, accessoires compris.
  // Garder le centre de série à x = −43 mm pour les rails et néons.
  const dos = k.place(hayon, { scale: [1, 1, 0.031 / 0.0485] });
  return [
    ...k.orient(nez, { normal: [1, 0, 0], position: [avant, 0, 0] }),
    ...k.orient(dos, { normal: [-1, 0, 0], position: [arriere, 0, 0] }),
    ...k.symmetric([...angles, ...protection(-1.122, 0.054), ...protection(0.133, 1.122)]),
    ...moulure('black', [1.262, 0.033, 0.015], [-1.764, 1.09, 0.952]),
    ...moulure('alu', [1.236, 0.009, 0.006], [-1.764, 1.095, 0.961], 0.003),
  ];
}
