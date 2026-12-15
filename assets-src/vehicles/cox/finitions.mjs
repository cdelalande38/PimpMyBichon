// @ts-check
// Les accessoires sont regroupés par matière à l'écriture du GLB. Les
// dimensions sont en mètres, l'axe +Z sort du plan de chaque optique.
/** @typedef {typeof import('../../../tools/vehicles/kit.mjs')} Kit */
/** @typedef {import('../../../tools/vehicles/kit.mjs').Parts} Parts */
/** @typedef {[number, number]} P2 */
/** @typedef {[number, number, number]} P3 */

/** @param {Kit} k @param {P2[]} contour @returns {Parts} */
export function lanterne(k,contour) {
  const cadre = k.roundedRect(0.082,0.166,0.038,5);
  /** @type {Parts} */
  const pieces = [
    ...k.lamp(contour,{material:'tail',bulge:0.014,depth:0.004,rings:4}).filter(p=>p.material==='glass'),
    ...k.roundedExtrude(contour,{material:'black',depth:0.004,bevel:0}),
    ...k.tube(cadre.map(([x,y])=>/** @type {P3} */([x,y,0.005])),{material:'tail',radius:0.006,closed:true,segments:34,radial:5}),
  ];
  for (const y of [-0.047,-0.024,0,0.024,0.047]) {
    const x = Math.abs(y)>0.04 ? 0.016 : 0.022;
    pieces.push(...k.rod([-x,y,0.008],[x,y,0.008],0.0065,{material:'tail',radial:6}));
  }
  return pieces;
}

// Plaque décorative fictive « PMB 76 », traits emboutis sur un fond noir.
// Toutes les faces partagent le matériau aluminium de la bordure.
/** @param {Kit} k @param {number} w @param {number} h @returns {Parts} */
export function plaque(k, w, h) {
  // Un volume fermé par caractère avec ses contreformes percées. Les
  // arrondis sont coupés à 45° comme sur une plaque emboutie.
  /** @type {P2[]} */
  const haut = [
    [1.45, 5.55],
    [4, 5.55],
    [4.5, 6.1],
    [4.5, 8],
    [4, 8.55],
    [1.45, 8.55],
  ];
  /** @type {P2[]} */
  const bas = haut.map(([x, y]) => [x, 10 - y]);
  /** @type {P2[][][]} */
  const lettres = [
    [
      [
        [0, 0],
        [0, 10],
        [4.8, 10],
        [6, 8.8],
        [6, 5.4],
        [4.8, 4.2],
        [1.45, 4.2],
        [1.45, 0],
      ],
      haut,
    ],
    [
      [
        [0, 0],
        [0, 10],
        [1.45, 10],
        [3.4, 5.6],
        [5.35, 10],
        [6.8, 10],
        [6.8, 0],
        [5.35, 0],
        [5.35, 6.2],
        [3.4, 2.2],
        [1.45, 6.2],
        [1.45, 0],
      ],
    ],
    [
      [
        [0, 0],
        [0, 10],
        [4.8, 10],
        [6, 8.8],
        [6, 5.8],
        [5.2, 5],
        [6, 4.2],
        [6, 1.2],
        [4.8, 0],
      ],
      haut,
      bas,
    ],
    [
      [
        [0, 10],
        [6, 10],
        [6, 8.65],
        [2.5, 0],
        [0.8, 0],
        [4.4, 8.55],
        [0, 8.55],
      ],
    ],
    [
      [
        [6, 10],
        [1.3, 10],
        [0, 8.7],
        [0, 1.2],
        [1.2, 0],
        [4.8, 0],
        [6, 1.2],
        [6, 4.6],
        [4.8, 5.8],
        [1.45, 5.8],
        [1.45, 8],
        [2, 8.55],
        [6, 8.55],
      ],
      bas,
    ],
  ];
  const stock = k.place(k.roundedExtrude(k.roundedRect(w - 0.012, h - 0.012, 0.004, 3), { material: 'black', depth: 0.0028, bevel: 0 }), { position: [0, 0, 0.003] });
  const sx = (w - 0.078) / 44,
    sy = h * 0.061;
  for (const [i, lettre] of lettres.entries()) {
    const offset = -22 + 9 * i + (i >= 3 ? 2 : 0);
    const [contour, ...holes] = lettre.map((ligne) => ligne.map(([x, y]) => /** @type {P2} */ ([(x + offset) * sx, (y - 5) * sy])));
    if (contour) stock.push(...k.place(k.roundedExtrude(contour, { holes, material: 'alu', depth: 0.002, bevel: 0 }), { position: [0, 0, 0.0048] }));
  }
  for (const cote of [-1, 1]) {
    const x = cote * (w * 0.5 - 0.018);
    stock.push(...k.rod([x, 0, 0.004], [x, 0, 0.007], 0.0045, { material: 'alu', radial: 8 }));
  }
  return stock;
}
