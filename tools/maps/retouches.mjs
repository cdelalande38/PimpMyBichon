// @ts-check
// Retouches d'un relevé, déclarées dans carte.json : tracé repris là où la donnée ne se roule pas
// (« fabrication.detours »), relief lissé là où la source mesure les toits (« fabrication.lisserRelief »),
// talus et creux trop étroits pour elle (« modelages »). Fonctions pures, aucun lieu n'est nommé ici.

/**
 * Axe retouché : entre les abscisses `de` et `a` (m, sur l'axe des données), les points sont remplacés par `par`
 * (longitude, latitude), ou gardés s'il manque ; `sol` corrige la nature du tronçon (un pont que la donnée dit au sol).
 * @param {{ points: number[], rang: number[], troncons: any[] }} axe
 * @param {Array<{ de: number, a: number, par?: number[][], sol?: string }>} detours
 * @param {(lon: number, lat: number) => number[]} versCarte
 */
export function detourner(axe, detours, versCarte) {
  const troncons = [...axe.troncons];
  let s = 0;
  let pts = axe.rang.map((rang, i) => {
    const [x = 0, y = 0, z = 0] = axe.points.slice(i * 3, i * 3 + 3);
    if (i) s += Math.hypot(x - (axe.points[i * 3 - 3] ?? 0), z - (axe.points[i * 3 - 1] ?? 0));
    return { s, x, y, z, rang };
  });
  for (const d of detours) {
    const i0 = pts.findIndex((p) => p.s >= d.de);
    const i1 = pts.findLastIndex((p) => p.s <= d.a);
    if (i0 < 0 || i1 < i0) throw new Error(`détour de ${d.de} à ${d.a} m : hors de l'axe`);
    const vus = pts.slice(i0, i1 + 1);
    const [p, q] = /** @type {[typeof pts[0], typeof pts[0]]} */ ([vus[0], vus[vus.length - 1]]);
    /** @type {Map<number, number>} */
    const copies = new Map();
    const rang = (/** @type {number} */ r) => {
      if (!d.sol) return r;
      if (!copies.has(r)) copies.set(r, troncons.push({ ...troncons[r], sol: d.sol }) - 1);
      return /** @type {number} */ (copies.get(r));
    };
    const n = d.par?.length ?? 0;
    const neufs = d.par
      ? d.par.map(([lon = 0, lat = 0], k) => {
          const t = (k + 1) / (n + 1);
          const [x = 0, z = 0] = versCarte(lon, lat);
          return { s: p.s + (q.s - p.s) * t, x, y: p.y + (q.y - p.y) * t, z, rang: rang(p.rang) };
        })
      : vus.map((v) => ({ ...v, rang: rang(v.rang) }));
    pts = [...pts.slice(0, i0), ...neufs, ...pts.slice(i1 + 1)];
  }
  return { ...axe, points: pts.flatMap((p) => [p.x, p.y, p.z]), rang: pts.map((p) => p.rang), troncons };
}

/**
 * Moyenne glissante d'une grille à trous, deux passes par direction, sur ± r nœuds : un relevé du haut des toits
 * n'y garde que la pente du terrain.
 * @param {Array<{ i: number, j: number, v: number }>} noeuds @param {number} r @returns {number[]} une valeur par nœud
 */
export function lisserGrille(noeuds, r) {
  const cle = (/** @type {number} */ i, /** @type {number} */ j) => (i + 32768) * 65536 + j + 32768;
  const rang = new Map(noeuds.map((n, k) => [cle(n.i, n.j), k]));
  let v = noeuds.map((n) => n.v);
  for (let passe = 0; passe < 4; passe += 1) {
    const [di, dj] = passe % 2 ? [0, 1] : [1, 0];
    v = noeuds.map((n) => {
      let [somme, compte] = [0, 0];
      for (let k = -r; k <= r; k += 1) {
        const q = rang.get(cle(n.i + k * di, n.j + k * dj));
        if (q === undefined) continue;
        somme += v[q] ?? 0;
        compte += 1;
      }
      return somme / compte;
    });
  }
  return v;
}

/**
 * Hauteur ajoutée au terrain par des talus et des creux déclarés : le long du segment a-b, un profil en travers
 * [[écart à droite de a vers b (m), hauteur (m)], …], effacé sur `bouts` mètres à chaque extrémité (30).
 * @param {Array<{ a: number[], b: number[], profil: number[][], bouts?: number }>} liste
 * @param {(lon: number, lat: number) => number[]} versCarte
 */
export function modeler(liste, versCarte) {
  const l = liste.map((m) => {
    const [ax = 0, az = 0] = versCarte(m.a[0] ?? 0, m.a[1] ?? 0);
    const [bx = 0, bz = 0] = versCarte(m.b[0] ?? 0, m.b[1] ?? 0);
    const L = Math.hypot(bx - ax, bz - az);
    return { ax, az, dx: (bx - ax) / L, dz: (bz - az) / L, L, profil: m.profil, bouts: m.bouts ?? 30 };
  });
  return (/** @type {number} */ x, /** @type {number} */ z) => {
    let h = 0;
    for (const { ax, az, dx, dz, L, profil, bouts } of l) {
      const t = (x - ax) * dx + (z - az) * dz;
      const u = -(x - ax) * dz + (z - az) * dx;
      const bord = Math.min(t, L - t) / bouts;
      if (bord <= 0) continue;
      const i = profil.findIndex(([v = 0]) => v > u);
      if (i <= 0) continue;
      const [[u0 = 0, h0 = 0], [u1 = 0, h1 = 0]] = /** @type {[number[], number[]]} */ ([profil[i - 1], profil[i]]);
      const f = Math.min(1, bord);
      h += (h0 + ((h1 - h0) * (u - u0)) / (u1 - u0)) * f * f * (3 - 2 * f);
    }
    return h;
  };
}
