// Vieille ville du sud : retouches du relevé, murs percés d'arches, coupoles et ruines, fond de ville inventé,
// pins, terrasses, et chaussée de pavés (tools/maps/{retouches,voutes,coupoles,ilots}.mjs, pinsTerrasses.ts).
import { describe, expect, it } from 'vitest';
import { createNightUniforms, createRoleMaterials } from '../../src/drive/scene/materiaux.ts';
import { cypresGeometry, fontaineGeometry, pinGeometry, terrasseGeometry } from '../../src/drive/scene/pinsTerrasses.ts';
import { eglise, ruine } from '../../tools/maps/eglises.mjs';
import { dansPolygone } from '../../tools/maps/geom2d.mjs';
import { comblerIlots } from '../../tools/maps/ilots.mjs';
import { detourner, lisserGrille, modeler } from '../../tools/maps/retouches.mjs';
import { Volumes } from '../../tools/maps/volumes.mjs';
import { percer } from '../../tools/maps/voutes.mjs';

const plan = (lon: number, lat: number) => [lon, lat];

describe('retouches du relevé', () => {
  const axe = { points: [0, 0, 0, 10, 1, 0, 20, 2, 0, 30, 3, 0, 40, 4, 0], rang: [0, 0, 0, 0, 0], troncons: [{ sol: 'sol', nom: 'a' }] };

  it('remplace un bout de l’axe, garde le reste, et peut changer la nature d’un tronçon sans toucher l’original', () => {
    const d = detourner(axe, [{ de: 10, a: 30, par: [[15, 5], [25, 5]] }], plan);
    expect(d.points.filter((_, i) => i % 3 !== 1)).toEqual([0, 0, 15, 5, 25, 5, 40, 0]);
    const p = detourner(axe, [{ de: 10, a: 20, sol: 'pont' }], plan);
    expect(p.points).toEqual(axe.points);
    expect(p.rang.map((r) => p.troncons[r].sol)).toEqual(['sol', 'pont', 'pont', 'sol', 'sol']);
    expect(axe.troncons).toHaveLength(1);
    expect(() => detourner(axe, [{ de: 90, a: 95 }], plan)).toThrow('hors de l');
  });

  it('lisse les bosses, garde la pente, saute les trous', () => {
    const noeuds = Array.from({ length: 441 }, (_, k) => ({ i: k % 21, j: Math.floor(k / 21), v: (k % 21) * 2 + (k % 2 ? 6 : -6) })).filter((n) => n.i !== 3 || n.j !== 3);
    const v = lisserGrille(noeuds, 3);
    const au = (i: number, j: number) => v[noeuds.findIndex((n) => n.i === i && n.j === j)] ?? NaN;
    expect(Math.abs(au(10, 10) - 20)).toBeLessThan(0.6);
    expect(au(14, 10) - au(7, 10)).toBeCloseTo(14, 0);
  });

  it('creuse à droite du segment seulement, et s’efface à ses bouts', () => {
    const h = modeler([{ a: [0, 0], b: [200, 0], profil: [[10, 0], [20, -6], [60, -6], [70, 0]], bouts: 30 }], plan);
    expect(h(100, 40)).toBeCloseTo(-6);
    expect(h(100, 15)).toBeCloseTo(-3);
    expect(h(100, -40)).toBe(0);
    expect(h(-5, 40)).toBe(0);
    expect(h(15, 40)).toBeCloseTo(-3);
  });
});

describe('arches, coupoles et ruines', () => {
  it('perce le mur de part en part : aucune face dans la baie, le haut reste plein', () => {
    const m = new Volumes();
    const an = percer(m, (u, v) => [u, v], 0, { arche: [-10, 0, 10, 2], a: 12, baies: [[0, 6, 8]] }, {});
    expect(an).toEqual([[-10, 0], [10, 0], [10, 2], [-10, 2]]);
    let [vide, plein] = [0, 0];
    let endroit = true;
    for (let t = 0; t < m.idx.length; t += 3) {
      const s = [0, 1, 2].map((k) => m.pos.slice((m.idx[t + k] ?? 0) * 3, (m.idx[t + k] ?? 0) * 3 + 3));
      if (s.some((p) => Math.abs(p[2] ?? 0) > 1e-6)) continue;
      const [p = [], q = [], r = []] = s;
      // Face avant (z = 0) : normale vers −z, c'est-à-dire dehors.
      endroit &&= ((q[0] ?? 0) - (p[0] ?? 0)) * ((r[1] ?? 0) - (p[1] ?? 0)) - ((q[1] ?? 0) - (p[1] ?? 0)) * ((r[0] ?? 0) - (p[0] ?? 0)) < 0;
      const contour = [s.map((p) => [p[0] ?? 0, p[1] ?? 0])];
      if (dansPolygone(0.1, 4, contour)) vide += 1;
      if (dansPolygone(0.1, 10, contour)) plein += 1;
    }
    expect([vide, plein, endroit]).toEqual([0, 1, true]);
  });

  it('une église porte sa coupole, une ruine reste sans toit et sous sa hauteur', () => {
    const rect = [[0, 0], [40, 0], [40, 18], [0, 18]];
    const b = { y: 5, bas: 3, graine: 0.6 };
    const sommet = (m: InstanceType<typeof Volumes>) => m.pos.reduce((s, v, i) => (i % 3 === 1 ? Math.max(s, v) : s), -Infinity);
    const e = new Volumes();
    eglise(e, rect, b);
    expect(sommet(e)).toBeGreaterThan(40);
    const r = new Volumes();
    ruine(r, rect, b);
    expect(sommet(r)).toBeGreaterThan(8);
    expect(sommet(r)).toBeLessThan(5 + 16);
    expect(r.pos.every(Number.isFinite)).toBe(true);
  });
});

describe('fond de ville', () => {
  it('ne pose rien près de la route, sur un bâtiment connu, ni dans un lieu laissé libre', () => {
    const rail = Array.from({ length: 101 }, (_, i) => [i * 10, 0, 0]);
    const connu = [[300, 150], [360, 150], [360, 210], [300, 210]];
    const o = { conf: { de: 100, a: 400, etages: [4, 6] as [number, number], libres: [[600, -500, 1000, 500]] }, rail, distance: (x: number, z: number) => Math.hypot(Math.max(0, -x, x - 1000), z), batis: [connu], occupe: (_x: number, z: number) => z < -250 };
    const l = comblerIlots(o);
    expect(l.length).toBeGreaterThan(40);
    expect(comblerIlots(o)).toEqual(l);
    for (const { an, h } of l) {
      const [x = 0, z = 0] = [0, 1].map((k) => an.reduce((s, p) => s + (p[k] ?? 0), 0) / 4);
      expect(o.distance(x, z)).toBeGreaterThanOrEqual(100);
      expect(z).toBeGreaterThan(-250);
      expect(x > 600 && x < 1000).toBe(false);
      expect(dansPolygone(x, z, [connu])).toBe(false);
      expect(h).toBeGreaterThan(12);
      expect(h).toBeLessThan(21);
    }
  });
});

describe('pins, terrasses et pavés', () => {
  it('géométries légères, posées au sol', () => {
    for (const [nom, g, max] of [['pin', pinGeometry(), 140], ['cyprès', cypresGeometry(), 70], ['terrasse', terrasseGeometry(), 900], ['fontaine', fontaineGeometry(), 420]] as const) {
      expect((g.index?.count ?? g.getAttribute('position').count) / 3, nom).toBeLessThanOrEqual(max);
      g.computeBoundingBox();
      expect(g.boundingBox?.min.y, nom).toBeLessThanOrEqual(0.05);
      expect(g.boundingBox?.min.y, nom).toBeGreaterThan(-0.9);
      g.dispose();
    }
  });

  it('le bois du pin et du cyprès garde son écorce rousse la nuit (entre 0,8 et 0,9 dans le nuanceur, pas celle du platane)', () => {
    for (const g of [pinGeometry(), cypresGeometry()]) {
      expect([...new Set(g.getAttribute('pmbTrunk').array)].sort()).toEqual([0, Math.fround(0.85)]);
      g.dispose();
    }
  });

  it('seule la chaussée d’une carte à « paves » change de programme', () => {
    const cles = (lieu: Parameters<typeof createRoleMaterials>[3]) => [...createRoleMaterials(createNightUniforms(), false, false, lieu)].map(([role, m]) => [role, m.customProgramCacheKey()] as const);
    const sans = cles({});
    const avec = cles({ paves: [[0, 1200], [1500, 1800]] });
    expect(sans.filter(([, k], i) => k !== avec[i]?.[1]).map(([role]) => role)).toEqual(['chaussee']);
    expect(avec.find(([role]) => role === 'chaussee')?.[1]).toContain('s > 1500.0');
  });
});
