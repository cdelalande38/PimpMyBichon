// Garde au sol des caméras de la sortie (src/drive/cameras.ts, guardShot) et sonde de terrain
// (src/drive/scene/relief.ts) : sur un relief d'essai, puis sur chaque carte fabriquée (npm run
// maps:build) de bout en bout, tronçons réels compris : aucune des six caméras ne passe sous le
// terrain ni dans un bâtiment, aucun talus ne cache le véhicule et aucune chaussée n'est recouverte
// (hors tunnels déclarés, où la garde se tait). Strict sur toutes les cartes.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { CAMERA_GUARD, cameraShot, createShot, guardShot, type GroundSampler } from '../../src/drive/cameras.ts';
import { CAMERA_IDS, type DriveMotion, type VehicleFrame } from '../../src/drive/contrat.ts';
import { createPose, createRail } from '../../src/drive/rail.ts';
import { addRoleMesh, createChunkRelief, HeightGrid, LAYER_GAP, Relief, RELIEF_CELL } from '../../src/drive/scene/relief.ts';


const ORBIT = { yaw: 0.6, pitch: 0.28, distance: 7.5 };

function motionAt(s: number): DriveMotion {
  return { s, speed: 22, accel: 0, offset: 0, roll: 0, dive: 0, braking: false, finished: false };
}

describe('grille de hauteurs', () => {
  it('ne trame la mer qu’aux endroits sondés et retrouve le niveau bas sous un pont déjà chargé', () => {
    const g = new HeightGrid(2);
    g.put(-1, -1, 8);
    expect(g.at(-1, -1, true)).toBe(8);
    g.triangle(-800, -3, -800, 1600, -3, -800, -800, -3, 1600);
    expect(g.tileCount).toBe(4);
    expect(g.at(-1, -1)).toBe(8);
    expect(g.at(-1, -1, true)).toBe(-3);
    expect(g.sample(64, 64)).toBe(-3);
    expect(g.sample(800, 800)).toBeNaN();
    expect(g.tileCount).toBe(8);
    // Un second maillage peut arriver après la première lecture de la tuile.
    g.triangle(-800, 1, -800, 1600, 1, -800, -800, 1, 1600);
    expect(g.at(32, 32)).toBe(1);
    expect(g.at(32, 32, true)).toBe(-3);
  });

  it('conserve les deux niveaux en passant les limites de tuiles des deux côtés de zéro', () => {
    const g = new HeightGrid();
    const cases = [-33, -32, -1, 0, 31, 32];
    for (const x of cases) for (const z of cases) {
      expect(g.at(x, z)).toBeNaN();
      const y = x * 100 + z;
      g.put(x, z, y);
      g.put(x, z, y - 6);
      g.put(x, z, y + 3);
    }
    expect(g.tileCount).toBe(16);
    for (const z of cases) for (const x of cases) {
      expect(g.at(x, z)).toBe(x * 100 + z + 3);
      expect(g.at(x, z, true)).toBe(x * 100 + z - 6);
    }
    expect(g.at(1, -2, true)).toBeNaN();
  });

  it('trame un triangle : cases couvertes à la bonne hauteur, NaN ailleurs', () => {
    const g = new HeightGrid(2);
    // Plan incliné y = x / 10 sur un grand triangle.
    g.triangle(0, 0, 0, 40, 4, 0, 0, 0, 40);
    expect(g.sample(10, 10)).toBeCloseTo(1, 1);
    expect(g.sample(30, 2)).toBeCloseTo(3, 1);
    expect(Number.isNaN(g.sample(-30, -30))).toBe(true);
    // Une case garde le point le plus haut.
    g.triangle(0, 9, 0, 6, 9, 0, 0, 9, 6);
    expect(g.sample(1.5, 1.5)).toBeGreaterThan(8.5);
  });

  it('un maillage indexé décalé de son origine', () => {
    const g = new HeightGrid(2);
    g.mesh([0, 1, 0, 20, 1, 0, 0, 1, 20], [0, 1, 2], 100, 10, 100);
    expect(g.sample(104, 104)).toBeCloseTo(11, 5);
    expect(g.tileCount).toBe(1);
  });
});

describe('relief des tronçons', () => {
  it('au bord d’un pont, la route du dessous reste plate : pas de rampe entre les deux niveaux', () => {
    const relief = new Relief();
    const troncon = createChunkRelief();
    addRoleMesh(troncon, 'chaussee', [-40, 0, -40, 40, 0, -40, 40, 0, 40, -40, 0, 40], [0, 1, 2, 0, 2, 3], 0, 0, 0);
    addRoleMesh(troncon, 'ouvrage', [0, 7, -40, 10, 7, -40, 10, 7, 40, 0, 7, 40], [0, 1, 2, 0, 2, 3], 0, 0, 0);
    relief.set(0, troncon);
    for (let x = -6; x <= 16; x += 0.25) expect(relief.ground(x, 3, 1.8), `x ${x}`).toBeCloseTo(0, 6);
    // Dessus, on est bien sur le pont ; hors de tout tronçon, rien.
    expect(relief.ground(5, 3, 8)).toBeCloseTo(7, 6);
    expect(relief.ground(5, 3)).toBeCloseTo(7, 6);
    expect(relief.ground(300, 300, 1.8)).toBeNaN();
  });
});

/** Sonde d'essai : sol plat à 0, une butte de 5 m entre x = −12 et x = −7, un toit à 6 m au-delà de z = 20. */
const TEST_GROUND: GroundSampler = {
  ground: (x) => (x > -12 && x < -7 ? 5 : 0),
  built: (_x, z) => (z > 20 ? 6 : Number.NaN),
};

describe('garde d’un plan', () => {
  it('relève une caméra sous le sol', () => {
    const shot = { position: [0, -1, 0] as [number, number, number], target: [5, 0.6, 0] as [number, number, number], fov: 50 };
    guardShot(shot, TEST_GROUND);
    expect(shot.position[1]).toBeGreaterThanOrEqual(CAMERA_GUARD.clearance - 1e-9);
  });

  it('relève une caméra qu’une butte cache, de 3 m au plus, sinon la rapproche', () => {
    const low = { position: [-14, 2, 0] as [number, number, number], target: [0, 0.6, 0] as [number, number, number], fov: 50 };
    guardShot(low, TEST_GROUND);
    // Ligne de visée libre après la garde.
    for (let k = 0.05; k < 1; k += 0.05) {
      const x = low.target[0] + (low.position[0] - low.target[0]) * k;
      const y = low.target[1] + (low.position[1] - low.target[1]) * k;
      expect(y).toBeGreaterThanOrEqual(TEST_GROUND.ground(x, 0) - 1e-6);
    }
  });

  it('sort une caméra d’un bâtiment en la rapprochant du point visé', () => {
    const shot = { position: [0, 2, 30] as [number, number, number], target: [0, 0.6, 0] as [number, number, number], fov: 50 };
    guardShot(shot, TEST_GROUND);
    expect(shot.position[2]).toBeLessThanOrEqual(20);
  });

  it('une sonde muette laisse le plan tel quel', () => {
    const mute: GroundSampler = { ground: () => Number.NaN, built: () => Number.NaN };
    const shot = { position: [1, 2, 3] as [number, number, number], target: [0, 0, 0] as [number, number, number], fov: 50 };
    guardShot(shot, mute);
    expect(shot.position).toEqual([1, 2, 3]);
  });
});

// ——— Les cartes fabriquées, tronçons réels ———

const MAPS_DIR = new URL('../../public/assets/maps/', import.meta.url);
const BUILT = existsSync(MAPS_DIR) ? readdirSync(MAPS_DIR).filter((id) => existsSync(new URL(`${id}/route.json`, MAPS_DIR))) : [];
/** Lecteur GLB minimal : positions et indices de chaque maillage nommé fusion_<rôle>. */
function readChunk(file: URL): Array<{ role: string; positions: Float32Array; index: Uint32Array | Uint16Array | null }> {
  const buf = readFileSync(file);
  const jsonLength = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLength).toString('utf8')) as {
    meshes: Array<{ name: string; primitives: Array<{ attributes: { POSITION: number }; indices?: number }> }>;
    accessors: Array<{ bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }>;
    bufferViews: Array<{ byteOffset?: number; byteLength: number }>;
  };
  const binStart = 20 + jsonLength + 8;
  const view = (accessor: number) => {
    const a = json.accessors[accessor]!;
    const bv = json.bufferViews[a.bufferView]!;
    const offset = binStart + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const size = a.type === 'VEC3' ? 3 : 1;
    const bytes = buf.buffer.slice(buf.byteOffset + offset, buf.byteOffset + offset + a.count * size * (a.componentType === 5123 ? 2 : 4));
    if (a.componentType === 5126) return new Float32Array(bytes);
    if (a.componentType === 5123) return new Uint16Array(bytes);
    return new Uint32Array(bytes);
  };
  return json.meshes.flatMap((m) =>
    m.primitives.map((p) => ({
      role: m.name.replace(/^fusion_/, ''),
      positions: view(p.attributes.POSITION) as Float32Array,
      index: p.indices === undefined ? null : (view(p.indices) as Uint32Array | Uint16Array),
    })),
  );
}

describe.skipIf(BUILT.length === 0)('les cartes fabriquées : aucune caméra sous le terrain', () => {
  it.each(BUILT)('%s : six caméras, voiture et moto, tous les 4 m du rail', (id) => {
    const DIR = new URL(`${id}/`, MAPS_DIR);
    const route = JSON.parse(readFileSync(new URL('route.json', DIR), 'utf8')) as MapRoute;
    const rail = createRail(route);
    const relief = new Relief();
    route.chunks.forEach((chunk, i) => {
      const r = createChunkRelief();
      for (const m of readChunk(new URL(chunk.file, DIR))) addRoleMesh(r, m.role, m.positions, m.index, ...chunk.origin);
      relief.set(i, r);
    });
    const pose = createPose();
    const shot = createShot();
    /**
     * La caméra est-elle dans le tube d'un tunnel déclaré (point du rail le plus proche, à ±40 m de
     * l'abscisse du véhicule, en section tunnel, à moins de la demi-largeur + 3 m de l'axe) ? Là, comme
     * le moteur quand le véhicule y roule, la sonde est faussée par le relief au-dessus de la voûte.
     */
    const cameraEnTunnel = (x: number, z: number, s: number): boolean => {
      const r = route.rail;
      let best = Infinity;
      let bi = -1;
      const i0 = Math.max(0, Math.floor((s - 40) / route.step));
      const i1 = Math.min(r.length / 3 - 1, Math.ceil((s + 40) / route.step));
      for (let i = i0; i <= i1; i += 1) {
        const d = Math.hypot((r[i * 3] ?? 0) - x, (r[i * 3 + 2] ?? 0) - z);
        if (d < best) [best, bi] = [d, i];
      }
      const se = route.sections.find((q) => bi * route.step >= q.from && bi * route.step <= q.to);
      return se?.ground === 'tunnel' && best < se.width / 2 + 3;
    };
    let inTunnel = 0;
    const vehicles: VehicleFrame[] = [
      { kind: 'car', position: [0, 0, 0], heading: 0, pitch: 0, roll: 0, halfLength: 2.1, halfWidth: 0.95, height: 1.3 },
      { kind: 'bike', position: [0, 0, 0], heading: 0, pitch: 0, roll: 0, halfLength: 1.1, halfWidth: 0.45, height: 1.2 },
    ];
    let before = 0;
    const dessus = createPose();
    const sousLeParcours = () => {
      for (let s = 0; s < rail.length; s += 2) {
        rail.poseAt(s, dessus);
        const [dx, dy, dz] = [0, 1, 2].map((i) => dessus.position[i]! - pose.position[i]!) as [number, number, number];
        if (dessus.ground === 'pont' && dy > 4.5 && Math.hypot(dx, dz) < dessus.width / 2 + 2 + RELIEF_CELL) return true;
      }
      return false;
    };
    let covered = 0;
    let checked = 0;
    const failures: string[] = [];
    for (const frame of vehicles) {
      for (let s = 0; s <= rail.length; s += 4) {
        rail.poseAt(s, pose);
        if (pose.ground === 'tunnel') continue;
        // Chaussée recouverte (terrain ou ouvrage à plus de LAYER_GAP au-dessus, hors tunnel déclaré) :
        // un défaut de la carte, où aucune caméra ne voit le véhicule de dehors. Aucun toléré.
        // Sauf le viaduc du parcours lui-même, 4,5 m plus haut au moins (Moscou) : les caméras y sont contrôlées comme ailleurs.
        if (relief.ground(pose.position[0], pose.position[2]) > pose.position[1] + LAYER_GAP && !sousLeParcours()) {
          covered += 1;
          failures.push(`${frame.kind} s=${s} : chaussée recouverte`);
          continue;
        }
        frame.position = [pose.position[0], pose.position[1], pose.position[2]];
        frame.heading = pose.heading;
        frame.pitch = pose.pitch;
        const motion = motionAt(s);
        for (const id of CAMERA_IDS) {
          cameraShot(id, frame, motion, rail, s / 22, ORBIT, shot);
          const [x0, y0, z0] = shot.position;
          const g0 = relief.ground(x0, z0, y0);
          if (g0 === g0 && y0 < g0) before += 1;
          guardShot(shot, relief);
          checked += 1;
          const [x, y, z] = shot.position;
          const g = relief.ground(x, z, y);
          if (g === g && y < g + CAMERA_GUARD.clearance - 1e-3) failures.push(`${frame.kind} ${id} s=${s} : ${(y - g).toFixed(2)} m au-dessus du sol`);
          const b = relief.built(x, z);
          if (b === b && y < b) failures.push(`${frame.kind} ${id} s=${s} : dans un bâtiment`);
          // Ligne de visée : pas de terrain entre la caméra et le point visé (sauf caméra dans un tunnel).
          if (cameraEnTunnel(x, z, s)) {
            inTunnel += 1;
            continue;
          }
          for (let k = 1; k < CAMERA_GUARD.steps; k += 1) {
            const f = k / CAMERA_GUARD.steps;
            const px = shot.target[0] + (x - shot.target[0]) * f;
            const py = shot.target[1] + (y - shot.target[1]) * f;
            const pz = shot.target[2] + (z - shot.target[2]) * f;
            // Sous la caisse du véhicule (à moins d'une demi-longueur de son centre, et d'une case de la
            // sonde, qui ne distingue pas la chaussée sous les roues de la bordure du trottoir voisin),
            // ce n'est pas un talus qui le cache : la chaussée recouverte y est contrôlée à part
            // (ci-dessus, et à la fabrication par tools/maps/couverture.mjs, au centimètre près).
            // La sonde garde le point le plus haut de chaque case de 2 m : une case dont le centre est à moins d'une
            // demi-longueur et d'une case du véhicule peut prendre le haut du talus d'une rue étroite et pentue.
            if (Math.hypot(px - frame.position[0], pz - frame.position[2]) < frame.halfLength + RELIEF_CELL) continue;
            const h = relief.ground(px, pz, py);
            if (h === h && py < h - 0.05) {
              failures.push(`${frame.kind} ${id} s=${s} : talus dans la ligne de visée`);
              break;
            }
          }
        }
      }
    }
    const under = failures.filter((f) => f.includes('au-dessus du sol')).length;
    console.info(`${id} : garde des caméras sur ${checked} plans, ${before} sous le terrain sans elle, ${under} avec elle ; ${failures.length} défauts en tout ; ${covered} positions sous une chaussée recouverte ; ${inTunnel} plans pris d'un tunnel`);
    expect(checked).toBeGreaterThan((route.length / 4) * 10);
    expect(covered).toBe(0);
    expect(failures.slice(0, 12)).toEqual([]);
    // Le plateau (20 km, tous les 4 m) prend près d'une minute seul : marge pour la suite entière.
  }, 120_000);
});
