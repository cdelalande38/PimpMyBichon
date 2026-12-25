// @ts-check
// Pelouses éclairées par les projecteurs des monuments voisins : lumière par sommet du terrain, dans l'attribut
// qui porte déjà la lueur des façades (eclairage.mjs). carte.json, « pelouses ».

/** Distance au bord d'un contour, m ; 0 dedans. @param {number} x @param {number} z @param {number[][]} an */
export function distanceContour(x, z, an) {
  let d = Infinity;
  let dans = false;
  for (let i = 0, j = an.length - 1; i < an.length; j = i, i += 1) {
    const [[ax = 0, az = 0], [bx = 0, bz = 0]] = [an[j] ?? [], an[i] ?? []];
    const [ux, uz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1)));
    d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t));
    if (az > z !== bz > z && x < (ux * (z - az)) / uz + ax) dans = !dans;
  }
  return dans ? 0 : d;
}

/**
 * @param {Map<import('./maillage.mjs').Role, import('./maillage.mjs').Assembleur>[]} troncons
 * @param {number[][][]} pelouses contours du plan @param {number[][][]} emprises pieds des monuments
 */
export function eclairerPelouses(troncons, pelouses, emprises) {
  const pieds = emprises.filter((e) => pelouses.some((p) => distanceContour(e[0]?.[0] ?? 0, e[0]?.[1] ?? 0, p) === 0));
  for (const t of troncons) {
    const m = t.get('terrain');
    if (!m) continue;
    const data = m.rebond ?? new Uint8Array((4 * m.pos.length) / 3);
    for (let k = 0, i = 0; k < m.pos.length; k += 3, i += 4) {
      const [x, z] = [m.pos[k] ?? 0, m.pos[k + 2] ?? 0];
      if (!pelouses.some((p) => distanceContour(x, z, p) === 0)) continue;
      const d = Math.min(60, ...pieds.map((e) => distanceContour(x, z, e)));
      const e = 0.2 + 0.8 * Math.exp(-d / 14);
      data.set([Math.round(190 * e), Math.round(255 * e), Math.round(96 * e)], i);
    }
    m.rebond = data;
  }
}
