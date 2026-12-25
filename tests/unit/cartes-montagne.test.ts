// Village de montagne (tools/maps/montagne.mjs) : toits vers le ciel, murs dehors, pan relu juste, abords hors de la route ;
// objets et liens posés par l'app (src/drive/scene/alpage.ts).

import { describe, expect, it } from 'vitest';
import { rectangleDe } from '../../tools/maps/bungalows.mjs';
import { GENRES, genreDuPied } from '../../tools/maps/genres.mjs';
import { Assembleur } from '../../tools/maps/maillage.mjs';
import { clocher, codePan, COUVERTURES, epurerVoies, maisonDePays, marquerRives, PANS, poserAbords } from '../../tools/maps/montagne.mjs';
import { relier } from '../../src/drive/scene/alpage.ts';

const RECT = [[0, 0], [12, 0], [12, 8], [0, 8]];
const EQUERRE = [[0, 0], [16, 0], [16, 7], [7, 7], [7, 14], [0, 14]];
type V3 = [number, number, number];
const faces = (m: Assembleur) =>
  Array.from({ length: m.idx.length / 3 }, (_, t) => {
    const [a, b, c] = [0, 1, 2].map((k) => (m.idx[t * 3 + k] ?? 0) * 3).map((i) => [m.pos[i], m.pos[i + 1], m.pos[i + 2]] as V3) as [V3, V3, V3];
    const [u, v] = [b.map((x, k) => x - (a[k] ?? 0)), c.map((x, k) => x - (a[k] ?? 0))] as [V3, V3];
    const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    return { n, centre: [0, 1, 2].map((k) => ((a[k] ?? 0) + (b[k] ?? 0) + (c[k] ?? 0)) / 3) as V3 };
  });
const batir = (an: number[][], o: Partial<Parameters<typeof maisonDePays>[3]> = {}) => {
  const m = { mur: new Assembleur(), toit: new Assembleur() };
  maisonDePays(m, an, rectangleDe(an), { plancher: 1, bas: 0, egout: 6, pente: 0.9, genre: GENRES.ordinaire, lot: 0.3, couverture: COUVERTURES.ardoise, pan: () => PANS.maison, vu: () => true, pres: false, ...o });
  return m;
};

describe('codePan', () => {
  it('se relit exactement en flottant simple', () => {
    const c = Math.fround(codePan(PANS.cote, 51.1, 6.3, 0.999));
    expect([c >> 21, ((c >> 12) & 511) / 10, ((c >> 6) & 63) / 10, (c & 63) / 64]).toEqual([PANS.cote, 51.1, 6.3, 63 / 64]);
  });
});

describe('maisonDePays', () => {
  for (const [nom, an] of [['rectangle', RECT], ['équerre', EQUERRE]] as const)
    it(`${nom} : toit vers le ciel et qui couvre l'emprise, murs tournés dehors`, () => {
      const { mur, toit } = batir(an as number[][]);
      const t = faces(toit);
      expect(t.every((f) => f.n[1] > 0)).toBe(true);
      const aire = Math.abs(an.reduce((s, a, i) => { const b = an[(i + 1) % an.length] ?? a; return s + ((a[0] ?? 0) * (b[1] ?? 0) - (b[0] ?? 0) * (a[1] ?? 0)) / 2; }, 0));
      expect(t.reduce((s, f) => s + f.n[1] / 2, 0)).toBeGreaterThan(aire);
      // Un pas dehors depuis le centre d'un mur sort de l'emprise.
      const dedans = (x: number, z: number) => an.reduce((d, a, i) => { const b = an[(i + 1) % an.length] ?? a; const [ax = 0, az = 0] = a; const [bx = 0, bz = 0] = b; return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !d : d; }, false);
      for (const f of faces(mur)) {
        const L = Math.hypot(...f.n);
        expect(dedans(f.centre[0] + (f.n[0] / L) * 0.3, f.centre[2] + (f.n[2] / L) * 0.3)).toBe(false);
      }
      expect(genreDuPied(Math.min(...mur.pos.filter((_, i) => i % 3 === 1)))).toBe(GENRES.ordinaire);
    });

  it("n'écrit pas ce que la route ne voit pas ; débords, cheminée et escalier seulement de près", () => {
    const tout = batir(RECT);
    const devant = batir(RECT, { vu: (_x, _y, _z, _nx, ny, nz) => nz < 0 || ny > 0.99 });
    expect(devant.mur.triangles).toBeLessThan(tout.mur.triangles / 2);
    const pres = batir(RECT, { pres: true, cheminee: true, redents: true });
    expect(pres.toit.triangles).toBeGreaterThan(tout.toit.triangles);
    // La souche et les marches dépassent le faîtage.
    expect(Math.max(...pres.mur.pos.filter((_, i) => i % 3 === 1))).toBeGreaterThan(6 + 0.9 * 4 + 0.3);
  });

  it('côté bas, le rez-de-chaussée descend au sol : le pan le dit au dessin', () => {
    const sous = (m: Assembleur) => new Set((m.uv ?? []).filter((_, i) => i % 2).map((c) => ((c >> 6) & 63) / 10));
    expect(sous(batir(RECT, { plancher: 4 }).mur)).not.toContain(0.9);
    expect(sous(batir(RECT, { plancher: 4, niveau: (a, b) => (a[1] === 0 && b[1] === 0 ? 1 : 4) }).mur)).toContain(0.9);
  });

  it('clocher : quatre murs dehors, une flèche au-dessus de la nef', () => {
    const m = { mur: new Assembleur(), toit: new Assembleur() };
    const r = rectangleDe(RECT);
    clocher(m, r, { bas: 0, plancher: 1, egout: 6, lot: 0.2, bout: 1 });
    expect(m.mur.triangles).toBe(8);
    expect(faces(m.toit).every((f) => f.n[1] > 0)).toBe(true);
    expect(Math.max(...m.toit.pos.filter((_, i) => i % 3 === 1))).toBeGreaterThan(16);
  });
});

describe('poserAbords', () => {
  it('pose tout hors de l’accotement, sur le sol, et le ponton du côté de l’eau', () => {
    // Route droite vers +X ; un versant à gauche (z < 0), un lac à droite au-delà de z = 24.
    const poses: Array<[string, number, number, number, number]> = [];
    const mur = new Assembleur();
    const sol = (_x: number, z: number) => (z < -4 ? -z * 0.6 - 2.4 : z > 20 ? -Math.min(3, (z - 20) * 0.25) : 0);
    const bilan = poserAbords(
      { poteaux: { pas: 40, ecart: 3 }, clotures: { ecart: 2.6, part: 1 }, bornes: { pas: 500 }, soutenements: [[0, 400]], rives: { portee: 90, pontons: 1 } },
      {
        longueur: 800,
        profil: (s) => ({ p: [s, 0, 0], n: [0, 1], hw: 4, e: 5, y: 0, ye: 0, urban: false, ground: 'sol', rayon: 1e4, sens: 0 }),
        hauteur: sol,
        libre: () => true,
        lacs: [{ y: -1, anneaux: [[[100, 24], [400, 24], [400, 80], [100, 80]]] }],
        distance: (x, z, portee) => (Math.abs(z) < portee && x >= 0 && x <= 800 ? { d: Math.abs(z), s: x } : { d: Infinity, s: 0 }),
        poser: (nature, _s, x, y, z) => poses.push([nature, x, y, z, 0]),
        mur: () => mur,
        memeTroncon: () => true,
        hasard: (a, b) => { const v = Math.sin(a * 12.9 + b * 78.2) * 43758.5; return v - Math.floor(v); },
        // De la route, l'eau ne se voit que vers x = 300.
        voit: (_s, x) => (Math.abs(x - 300) < 40 ? 4 : 0),
      },
    );
    expect(bilan.pontons).toBe(1);
    expect(bilan.roseaux).toBeGreaterThan(20);
    // Le ponton se pose là où il se voit, et les roseaux ne s'avancent au large que là.
    expect(Math.abs((poses.find(([nature]) => nature === 'ponton')?.[1] ?? 0) - 300)).toBeLessThan(40);
    const large = poses.filter(([nature, , , z]) => nature === 'roseau' && z > 27);
    expect(large.length).toBeGreaterThan(3);
    for (const [, x] of large) expect(Math.abs(x - 300)).toBeLessThan(42);
    expect(bilan.soutenements).toBeGreaterThan(300);
    for (const [, , , z] of poses) expect(Math.abs(z)).toBeGreaterThan(5.4);
    for (const [nature, x, y, z] of poses) if (nature === 'poteaubois' || nature === 'cloture' || nature === 'borne') expect(y).toBeCloseTo(sol(x, z));
    // Le mur regarde la route, au-delà de l'accotement.
    expect(Math.max(...mur.pos.filter((_, i) => i % 3 === 2))).toBeLessThan(-5.5);
    expect(faces(mur).filter((f) => Math.abs(f.n[0]) < 0.01 && f.n[2] > 0.1).length).toBeGreaterThan(50);
  });
});

describe('epurerVoies', () => {
  /** Ruban de 4 m de large le long de X, un pas tous les 4 m, posé à 12 cm du sol comme build.mjs. */
  const ruban = (pas: number, sol: (x: number, z: number) => number) => {
    const m = new Assembleur();
    let prev: number[] = [];
    for (let i = 0; i <= pas; i += 1) {
      const cur = [-2, 2].map((z) => m.sommet(i * 4, sol(i * 4, z) + 0.12, z));
      if (i) m.quad(prev[0] ?? 0, prev[1] ?? 0, cur[1] ?? 0, cur[0] ?? 0);
      prev = cur;
    }
    return m;
  };
  it('garde une route à plat, entière', () => {
    const m = ruban(8, (x) => x * 0.05);
    const avant = faces(m).map((f) => f.centre);
    expect(epurerVoies(m, (x) => x * 0.05)).toEqual({ avant: 8, apres: 8 });
    faces(m).forEach((f, i) => f.centre.forEach((v, k) => expect(v).toBeCloseTo(avant[i]?.[k] ?? NaN)));
  });
  it("retire l'enrobé en travers d'un versant, hors du sol dessiné, et les éclats isolés", () => {
    const versant = (_x: number, z: number) => z * 0.6;
    expect(epurerVoies(ruban(8, versant), versant)?.apres).toBe(0);
    expect(epurerVoies(ruban(8, () => 0), () => -Infinity)?.apres).toBe(0);
    // Plat sauf entre x = 12 et 60 : ni les trois pas du début, ni ceux du milieu ; la suite de six pas reste.
    const mixte = (x: number, z: number) => (x > 12 && x < 60 ? z * 0.6 : 0);
    expect(epurerVoies(ruban(21, mixte), mixte)?.apres).toBe(6);
  });
});

describe('marquerRives', () => {
  it("marque le bord de l'eau, et rien au loin", () => {
    const te = new Assembleur();
    for (const [x, y] of [[5, 0.5], [-7, 3.5], [-40, 2]]) te.sommet(x ?? 0, y ?? 0, 5);
    marquerRives(te, [{ y: 2, anneaux: [[[0, 0], [10, 0], [10, 10], [0, 10]]], b: [0, 0, 10, 10] }]);
    expect(te.uv).toEqual([0, 0.75, 0, 0.25, 0, 0]);
    const loin = new Assembleur();
    loin.sommet(500, 0, 0);
    marquerRives(loin, [{ y: 0, anneaux: [[[0, 0], [10, 0], [10, 10]]], b: [0, 0, 10, 10] }]);
    expect(loin.uv).toBeUndefined();
  });
});

describe('relier', () => {
  it('ne relie que des poteaux voisins', () => {
    const ligne = (pas: number) => [0, 1, 2].flatMap((k) => [k * pas, 0, 0, 1, 0]);
    expect(relier(ligne(40), 'poteaubois')?.getAttribute('position').count).toBe(2 * 3 * 6 * 6);
    expect(relier(ligne(80), 'poteaubois')).toBeNull();
    // Une clôture garde ses piquets même quand rien ne les relie.
    expect(relier(ligne(20), 'cloture')?.getAttribute('position').count).toBe(3 * 36);
    expect(relier(ligne(3), 'cloture')?.getAttribute('position').count).toBe(3 * 36 + 2 * 2 * 3 * 6);
  });
});
