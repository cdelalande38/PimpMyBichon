// Sonde de terrain de la sortie : la hauteur du sol (chaussée, terrain, eau, ouvrages ; deux niveaux
// sous un pont ou une voûte) et celle du bâti (toits) autour du véhicule, d'après la géométrie des tronçons chargés. Chaque tronçon est
// tramé dans une grille clairsemée (tuiles de 32 × 32 cases de 2 m). Pour les grands triangles de mer,
// seules les tuiles interrogées sont tramées. La grille part avec le tronçon. La garde des caméras
// (src/drive/cameras.ts, guardShot) l'interroge à chaque image : quelques lectures de tableau.
// Module pur, sans three : testé avec les vrais tronçons de la carte (tests/unit/drive-camera-sol.test.ts).

import type { GroundSampler } from '../cameras.ts';

/** Côté d'une case, en mètres. */
export const RELIEF_CELL = 2;
const TILE_BITS = 5;
const TILE = 1 << TILE_BITS;
const MASK = TILE - 1;
const AREA = TILE * TILE;
/** Écart entre deux niveaux d'une case au-delà duquel ce sont deux sols (pont, voûte). */
export const LAYER_GAP = 2.5;

/** Rôles de tronçon qui portent le sol (la caméra reste au-dessus) et le bâti (elle n'y entre pas). */
export const GROUND_ROLES: ReadonlySet<string> = new Set(['chaussee', 'voie', 'marquage', 'accotement', 'terrain', 'eau', 'ouvrage']);
export const BUILT_ROLES: ReadonlySet<string> = new Set(['toit']);

/** Le sol pour qui est à la hauteur `y`, entre le niveau haut `hi` et le niveau bas `lo` d'un point. */
function pickLayer(hi: number, lo: number, y: number): number {
  if (!(y < hi - 0.3)) return hi;
  return hi - lo > LAYER_GAP ? lo : hi;
}

/**
 * Grille de hauteurs clairsemée : le plus haut et le plus bas point posés dans chaque case. Deux
 * niveaux écartés de plus de `LAYER_GAP` m (pont au-dessus d'une route, voûte, terrain au-dessus d'une
 * tranchée couverte) : sous le niveau haut, c'est le niveau bas qui porte.
 */
export class HeightGrid {
  readonly cell: number;
  // Les deux niveaux se remplissent ensemble. Les sommets voisins retombent presque
  // toujours dans la même tuile, notamment pendant le balayage d'un grand triangle.
  private readonly tiles = new Map<number, Float32Array>();
  private lastKey = NaN;
  private lastTile?: Float32Array;
  private pending?: Map<number, Array<(x: number, z: number) => void>>;

  constructor(cell = RELIEF_CELL) {
    this.cell = cell;
  }

  /** Nombre de tuiles créées (mémoire : 8 Kio chacune, niveaux haut et bas). */
  get tileCount(): number {
    return this.tiles.size;
  }

  private tile(ix: number, iz: number, create: boolean): Float32Array | undefined {
    // Décalage signé = division entière vers le bas, même à gauche de l'origine.
    const key = (ix >> TILE_BITS) * 65536 + (iz >> TILE_BITS);
    // Une tuile peut déjà contenir la chaussée mais attendre encore la mer sous le pont.
    // Les écritures de la trame passent ici avec create=true et ne lancent aucun autre calcul.
    if (!create && this.pending?.size) {
      const tasks = this.pending.get(key);
      if (tasks) {
        this.pending.delete(key);
        for (const draw of tasks) draw(ix & ~MASK, iz & ~MASK);
      }
    }
    if (key === this.lastKey) return this.lastTile;
    let t = this.tiles.get(key);
    if (!t && create) {
      t = new Float32Array(2 * AREA).fill(Number.NaN);
      this.tiles.set(key, t);
    }
    if (t) {
      this.lastKey = key;
      this.lastTile = t;
    }
    return t;
  }

  private slot(ix: number, iz: number): number {
    return (iz & MASK) * TILE + (ix & MASK);
  }

  /** Hauteur de la case (ix, iz) : son niveau haut, ou son niveau bas si `low` ; NaN si rien n'y est posé. */
  at(ix: number, iz: number, low = false): number {
    const t = this.tile(ix, iz, false);
    return t ? (t[this.slot(ix, iz) + (low ? AREA : 0)] as number) : Number.NaN;
  }

  put(ix: number, iz: number, y: number): void {
    const k = this.slot(ix, iz);
    const t = this.tile(ix, iz, true) as Float32Array;
    const old = t[k] as number;
    if (!(old >= y)) t[k] = y;
    const oldLow = t[k + AREA] as number;
    if (!(oldLow <= y)) t[k + AREA] = y;
  }

  /** Pose un triangle : chaque case dont le centre tombe dedans, et les cases de ses trois sommets. */
  triangle(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number): void {
    const c = this.cell;
    this.put(Math.floor(ax / c), Math.floor(az / c), ay);
    this.put(Math.floor(bx / c), Math.floor(bz / c), by);
    this.put(Math.floor(cx / c), Math.floor(cz / c), cy);
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(det) < 1e-6) return;
    const x0 = Math.floor(Math.min(ax, bx, cx) / c);
    const x1 = Math.floor(Math.max(ax, bx, cx) / c);
    const z0 = Math.floor(Math.min(az, bz, cz) / c);
    const z1 = Math.floor(Math.max(az, bz, cz) / c);
    // Certains tronçons répètent la mer entière, soit plusieurs millions de cases.
    // Garder les sommets ci-dessus, puis différer uniquement le remplissage des grandes surfaces.
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 4 * AREA) {
      const pending = this.pending ??= new Map();
      const draw = (x: number, z: number) => this.raster(ax, ay, az, bx, by, bz, cx, cy, cz, det,
        Math.max(x, x0), Math.min(x + MASK, x1), Math.max(z, z0), Math.min(z + MASK, z1));
      for (let x = x0 >> TILE_BITS; x <= x1 >> TILE_BITS; x++) {
        for (let z = z0 >> TILE_BITS; z <= z1 >> TILE_BITS; z++) {
          const key = x * 65536 + z;
          const tasks = pending.get(key);
          if (tasks) tasks.push(draw);
          else pending.set(key, [draw]);
        }
      }
      return;
    }
    this.raster(ax, ay, az, bx, by, bz, cx, cy, cz, det, x0, x1, z0, z1);
  }

  private raster(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number,
    det: number, x0: number, x1: number, z0: number, z1: number): void {
    const c = this.cell;
    const eps = -1e-4;
    for (let iz = z0; iz <= z1; iz += 1) {
      const pz = (iz + 0.5) * c;
      for (let ix = x0; ix <= x1; ix += 1) {
        const px = (ix + 0.5) * c;
        const l1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / det;
        const l2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / det;
        const l3 = 1 - l1 - l2;
        if (l1 < eps || l2 < eps || l3 < eps) continue;
        this.put(ix, iz, l1 * ay + l2 * by + l3 * cy);
      }
    }
  }

  /**
   * Pose un maillage : positions (x, y, z par sommet), indices (ou triangles à la suite), décalés de
   * (ox, oy, oz) dans le repère de la carte.
   */
  mesh(positions: ArrayLike<number>, index: ArrayLike<number> | null, ox: number, oy: number, oz: number): void {
    const n = index ? index.length : positions.length / 3;
    const p = positions;
    for (let i = 0; i + 2 < n; i += 3) {
      const a = (index ? (index[i] as number) : i) * 3;
      const b = (index ? (index[i + 1] as number) : i + 1) * 3;
      const d = (index ? (index[i + 2] as number) : i + 2) * 3;
      this.triangle(
        (p[a] as number) + ox, (p[a + 1] as number) + oy, (p[a + 2] as number) + oz,
        (p[b] as number) + ox, (p[b + 1] as number) + oy, (p[b + 2] as number) + oz,
        (p[d] as number) + ox, (p[d + 1] as number) + oy, (p[d + 2] as number) + oz,
      );
    }
  }

  /**
   * Hauteur du sol au point (x, z) pour qui s'y trouve à la hauteur `y` : le niveau haut, sauf s'il y a
   * deux niveaux et que `y` est sous le haut (sous un pont, on roule sur le bas). Sans `y` : le haut.
   */
  sample(x: number, z: number, y = Infinity): number {
    const hi = this.level(x, z, false);
    return y < hi - 0.3 ? pickLayer(hi, this.level(x, z, true), y) : hi;
  }

  /**
   * Un niveau au point (x, z) : interpolé entre les quatre cases voisines si toutes sont connues, sinon
   * le plus haut de celles qui le sont (prudent pour une caméra) ; NaN si aucune.
   */
  level(x: number, z: number, low: boolean): number {
    const fx = x / this.cell - 0.5;
    const fz = z / this.cell - 0.5;
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const h00 = this.at(ix, iz, low);
    const h10 = this.at(ix + 1, iz, low);
    const h01 = this.at(ix, iz + 1, low);
    const h11 = this.at(ix + 1, iz + 1, low);
    if (h00 === h00 && h10 === h10 && h01 === h01 && h11 === h11) {
      return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
    }
    // Cas courant hors de ce tronçon. Aucune allocation par sonde.
    let best = h00;
    if (h10 === h10 && !(best >= h10)) best = h10;
    if (h01 === h01 && !(best >= h01)) best = h01;
    if (h11 === h11 && !(best >= h11)) best = h11;
    return best;
  }
}

/** Le sol et le bâti d'un tronçon. */
export interface ChunkRelief {
  ground: HeightGrid;
  built: HeightGrid;
  /** Hauteur moyenne des plans d'eau du tronçon (NaN s'il n'en a pas). */
  water: number;
}

export function createChunkRelief(): ChunkRelief {
  return { ground: new HeightGrid(), built: new HeightGrid(), water: Number.NaN };
}

/** Pose un maillage d'un rôle de tronçon dans le relief (rôles hors sol et bâti : ignorés). */
export function addRoleMesh(relief: ChunkRelief, role: string, positions: ArrayLike<number>, index: ArrayLike<number> | null, ox: number, oy: number, oz: number): void {
  if (GROUND_ROLES.has(role)) relief.ground.mesh(positions, index, ox, oy, oz);
  if (BUILT_ROLES.has(role)) relief.built.mesh(positions, index, ox, oy, oz);
  if (role === 'eau' && positions.length >= 3) {
    let sum = 0;
    const n = positions.length / 3;
    for (let i = 0; i < n; i += 1) sum += positions[i * 3 + 1] as number;
    relief.water = sum / n + oy;
  }
}

/** Le relief de tous les tronçons chargés : ce que la garde des caméras interroge. */
export class Relief implements GroundSampler {
  private readonly chunks = new Map<number, ChunkRelief>();

  set(index: number, relief: ChunkRelief): void {
    this.chunks.set(index, relief);
  }

  delete(index: number): void {
    this.chunks.delete(index);
  }

  get size(): number {
    return this.chunks.size;
  }

  /**
   * Interpolé entre quatre cases, chacune à SON niveau : mélanger d'abord les niveaux hauts dressait, au bord d'un pont,
   * une rampe invisible en travers de la route du dessous (caméra relevée de 0,7 m en une image).
   */
  ground(x: number, z: number, y = Infinity): number {
    const fx = x / RELIEF_CELL - 0.5;
    const fz = z / RELIEF_CELL - 0.5;
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    let sum = 0;
    let best = Number.NaN;
    for (let i = 0; i < 4; i += 1) {
      const dx = i & 1;
      const dz = i >> 1;
      const h = this.caseAt(ix + dx, iz + dz, y);
      sum += h * (dx ? fx - ix : 1 - fx + ix) * (dz ? fz - iz : 1 - fz + iz);
      if (h === h && !(best >= h)) best = h;
    }
    // Une case inconnue : la plus haute des autres (prudent pour une caméra).
    return sum === sum ? sum : best;
  }

  /** Le sol d'une case pour qui est à la hauteur `y`, tous tronçons confondus (ils se chevauchent) ; NaN si rien n'y est posé. */
  private caseAt(ix: number, iz: number, y: number): number {
    let hi = Number.NaN;
    let lo = Number.NaN;
    for (const c of this.chunks.values()) {
      const h = c.ground.at(ix, iz);
      if (h === h && !(hi >= h)) hi = h;
    }
    if (!(y < hi - 0.3)) return hi;
    for (const c of this.chunks.values()) {
      const l = c.ground.at(ix, iz, true);
      if (l === l && !(lo <= l)) lo = l;
    }
    return pickLayer(hi, lo, y);
  }

  built(x: number, z: number): number {
    let best = Number.NaN;
    for (const c of this.chunks.values()) {
      const h = c.built.sample(x, z);
      if (h === h && !(best >= h)) best = h;
    }
    return best;
  }

  /** Plan d'eau le plus proche en hauteur de `y` parmi les tronçons chargés (NaN si aucun). */
  waterNear(y: number): number {
    let best = Number.NaN;
    for (const c of this.chunks.values()) {
      if (c.water === c.water && !(Math.abs(best - y) <= Math.abs(c.water - y))) best = c.water;
    }
    return best;
  }
}
