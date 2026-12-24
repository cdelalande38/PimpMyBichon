// Ville pavée au bord d'un fleuve : pavé hors des parcs (tools/maps/pave.mjs), toits de l'horizon
// (fetch.mjs), accès des ponts et leurs matières (permanent.mjs, arches.mjs), décor permanent en parts, traînées des
// lumières sur l'eau et enseignes sur pied (src/drive/scene/).
import { BoxGeometry, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Raycaster, ShaderMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { distanceBoite, fichiersFixes } from '../../src/drive/scene/decor.ts';
import { ECART_PIEDS, placeSigns, SIGN_SIZE, type SignSpot } from '../../src/drive/scene/enseignes.ts';
import { createReflets } from '../../src/drive/scene/reflets.ts';
import { tracerArches } from '../../tools/maps/arches.mjs';
import { batimentsHorizon } from '../../tools/maps/fetch.mjs';
import { Assembleur } from '../../tools/maps/maillage.mjs';
import { distanceParcs, paver } from '../../tools/maps/pave.mjs';
import { bandeRoute, longueursAcces } from '../../tools/maps/permanent.mjs';
import { STYLES, Volumes } from '../../tools/maps/volumes.mjs';

describe('sol pavé', () => {
  it('coupe le terrain sur le contour du parc, sans trou ni recouvrement', () => {
    const parc = distanceParcs([[-5, -5, 5, -5, 5, 5, -5, 5]]);
    expect(parc(0, 0)).toBeCloseTo(-5);
    expect(parc(7, 0)).toBeCloseTo(2);
    expect(parc(500, 0)).toBe(8);
    const te = new Assembleur();
    for (let i = 0; i <= 10; i += 1) for (let j = 0; j <= 10; j += 1) te.sommet(i * 3 - 15, 1, j * 3 - 15);
    for (let i = 0; i < 10; i += 1) for (let j = 0; j < 10; j += 1) te.quad(i * 11 + j, i * 11 + j + 1, i * 11 + j + 12, i * 11 + j + 11);
    paver(te, parc);
    let pave = 0;
    let herbe = 0;
    for (let k = 0; k < te.idx.length; k += 3) {
      const t = te.idx.slice(k, k + 3);
      const [ax, az, bx, bz, cx, cz] = t.flatMap((i) => [te.pos[i * 3]!, te.pos[i * 3 + 2]!]) as [number, number, number, number, number, number];
      const aire = Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) / 2;
      const u = t.map((i) => te.uv![i * 2]!);
      // Un triangle est d'un seul côté du contour.
      expect(Math.min(...u) >= 0.5 - 1e-9 || Math.max(...u) <= 0.5 + 1e-9).toBe(true);
      if (Math.max(...u) > 0.5) pave += aire;
      else herbe += aire;
    }
    expect(pave + herbe).toBeCloseTo(900);
    // Les coins du parc sont rognés par le pas du maillage.
    expect(herbe).toBeGreaterThan(90);
    expect(herbe).toBeLessThan(100.5);
  });
});

describe('toits de l’horizon', () => {
  it('garde les bâtiments entre les deux distances, dans un ordre qui ne dépend pas des réponses', () => {
    const carre = (x: number, h: number | null, c = 12) => ({ anneau: [[x, 0], [x + c, 0], [x + c, c], [x, c], [x, 0]], hauteur: h, zSol: 30 });
    const l = [carre(400, 18), carre(200, 15), carre(50, 15), carre(900, 15), carre(300, null), carre(320, 15, 4)];
    const f = (b: typeof l) => batimentsHorizon(b, (p: number[]) => [p[0]!, p[1]!], (x: number) => x, [120, 700], 10);
    expect(f(l).map((b) => [b.a[0], b.h, b.z])).toEqual([[200, 15, 20], [400, 18, 20]]);
    expect(f([...l].reverse())).toEqual(f(l));
  });
});

describe('ponts', () => {
  it('un accès va jusqu’au trottoir du parcours, ou amorce 5 m', () => {
    expect(longueursAcces([-2, 0, 2], (t, u) => 10 + u - t)).toEqual([8, 10, 12]);
    expect(longueursAcces([0, 1], () => 50)).toEqual([5, 5]);
    expect(longueursAcces([0, 1], (t, u) => (u ? 50 : 12 - t))).toEqual([12, 12]);
  });

  /** Aire vue d'en haut par style, sur un pont droit de 100 m. */
  const aires = (vide?: () => [number, number, number]) => {
    const m = new Volumes();
    tracerArches(m, new Volumes(), { id: 'p', largeur: 35, genre: 'pierre', travees: 5 }, { a: { x: 0, z: 0 }, b: { x: 100, z: 0 }, ya: 8, yb: 8, eau: 0, vide, sol: () => 8, acces: (us) => us.map(() => 10) });
    const out: Record<number, number> = {};
    for (let k = 0; k < m.idx.length; k += 3) {
      const [a, b, c] = m.idx.slice(k, k + 3) as [number, number, number];
      const P = (i: number) => new Vector3(...m.pos.slice(i * 3, i * 3 + 3));
      const n = P(b).sub(P(a)).cross(P(c).sub(P(a)));
      const style = m.couleur![a * 4 + 3]! & 31;
      if (n.y > 0.7 * n.length() && P(a).y > 7) out[style] = (out[style] ?? 0) + n.y / 2;
    }
    return out;
  };
  it('chaussée et trottoirs sur toute la largeur, accès compris', () => {
    const a = aires();
    expect(a[STYLES.asphalte]).toBeCloseTo(120 * 35 * 0.62, -1);
    expect(a[STYLES.pave]).toBeCloseTo(120 * (35 * 0.38 - 0.84), -1);
  });
  it('quand le parcours en prend une part, le reste garde une chaussée', () => {
    const a = aires(() => [-6, 6, 8]);
    // De chaque côté : 11,08 m et 0,3 m sous le trottoir du parcours, dont 4 m de trottoir.
    expect(a[STYLES.asphalte]).toBeCloseTo(120 * 2 * 7.38, -1);
    expect(a[STYLES.pave]).toBeCloseTo(120 * 2 * 4, -1);
  });
  it('le trottoir du parcours pousse le parapet du pont au lieu de l’ôter', () => {
    const parapet = (u: number) => {
      const m = new Volumes();
      tracerArches(m, new Volumes(), { id: 'p', largeur: 35, genre: 'pierre', travees: 5 }, { a: { x: 0, z: 0 }, b: { x: 100, z: 0 }, ya: 8, yb: 8, eau: 0, vide: () => [4, u, 8] });
      // Dessus du parapet de droite, au milieu du pont, hors lanternes.
      return Array.from({ length: m.pos.length / 3 }, (_, i) => m.pos.slice(i * 3, i * 3 + 3)).filter(([, y = 0, z = 0]) => z > 10 && Math.abs(y - 8.95) < 0.01).map(([, , z = 0]) => z);
    };
    expect(Math.min(...parapet(14))).toBeCloseTo(17.08);
    expect(Math.min(...parapet(17.6))).toBeCloseTo(17.45);
    expect(parapet(19)).toHaveLength(0);
  });
  it('la route vire au bout du pont : aucun vide entre son trottoir et le tablier', () => {
    const R = 22;
    const o = { id: 'p', largeur: 35, genre: 'pierre' as const, travees: 5 };
    // Droite jusqu'à t = 80, puis un virage à gauche de 22 m de rayon ; un profil tous les 2 m.
    const profils = Array.from({ length: 56 }, (_, i) => {
      const w = Math.max(0, i * 2 - 80) / R;
      return { p: [Math.min(80, i * 2) + R * Math.sin(w), 8, 8 - R * (1 - Math.cos(w))], n: [Math.sin(w), Math.cos(w)], e: 6, ye: 8.14 };
    });
    const vide = bandeRoute({ o, a: { x: 0, z: 0 }, b: { x: 100, z: 0 }, L: 100, dx: 1, dz: 0 }, profils)!;
    expect(vide(40)!.map((v) => +v.toFixed(2))).toEqual([2, 14, 8.13]);
    const m = new Volumes();
    tracerArches(m, new Volumes(), o, { a: { x: 0, z: 0 }, b: { x: 100, z: 0 }, ya: 8, yb: 8, eau: 0, vide });
    const dessus = new Mesh(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(m.pos, 3)).setIndex(m.idx), new MeshBasicMaterial({ side: DoubleSide }));
    const rayon = new Raycaster();
    let points = 0;
    for (const { p: [x = 0, , z = 0], n: [nx = 0, nz = 0], e } of profils)
      for (let d = 0.02; d < 3; d += 0.2) {
        const [px, pz] = [x - nx * (e + d), z - nz * (e + d)];
        if (px < 0.5 || px > 99.5 || pz < -17) continue;
        rayon.set(new Vector3(px, 8.5, pz), new Vector3(0, -1, 0));
        expect(rayon.intersectObject(dessus)[0]?.point.y ?? -Infinity, `${px.toFixed(1)} ${pz.toFixed(1)}`).toBeGreaterThan(8.14 - 0.5);
        points += 1;
      }
    expect(points).toBeGreaterThan(500);
  });
});

describe('décor permanent en parts', () => {
  const f = { file: 'a.glb', triangles: 1, portees: {} };
  it('le premier fichier se voit de partout, les autres depuis leur boîte et leur portée', () => {
    const l = fichiersFixes({ permanent: { ...f, parts: [{ ...f, boite: [100, 0, 200, 50] }, { ...f, boite: [0, 0, 1, 1], portees: { repere: 1500 } }] } }, 820);
    expect(l.map((x) => x.portee)).toEqual([Infinity, 850, 1530]);
    expect(distanceBoite(l[0]!.boite, 9e5, -9e5)).toBe(0);
    expect(distanceBoite(l[1]!.boite, 97, 54)).toBe(5);
    expect(distanceBoite(l[1]!.boite, 150, 20)).toBe(0);
    expect(fichiersFixes({}, 820)).toEqual([]);
    // Une carte d'avant le découpage tient dans son seul fichier.
    expect(fichiersFixes({ permanent: f }, 820)).toHaveLength(1);
  });
});

describe('traînées des lumières sur l’eau', () => {
  it('une instance par lumière, rien sans fleuve', () => {
    const m = createReflets({ fleuve: -6, reflets: [1, 2, 8, 0xff0000, 3, 4, 5, 0x00ff00] }, { value: 0 }, 800)!;
    expect(m.geometry.instanceCount).toBe(2);
    expect([...m.geometry.getAttribute('aFoyer').array]).toEqual([1, 2, 8, 3, 4, 5]);
    expect([...m.geometry.getAttribute('aTeinte').array]).toEqual([1, 0, 0, 0, 1, 0]);
    expect(createReflets({ reflets: [] }, { value: 0 }, 800)).toBeNull();
  });
});

describe('enseignes', () => {
  const material = new ShaderMaterial();
  const spots: SignSpot[] = Array.from({ length: 60 }, (_, i) => ({ s: i * 9, point: new Vector3(i * 9, 0, 0), tangent: new Vector3(1, 0, 0), width: 8, always: true }));
  it('sur pied : écartées, au bord du trottoir, et jamais où la place est refusée', () => {
    const { signs, poles } = placeSigns([], spots, new Vector3(), material);
    expect(poles.length).toBeGreaterThan(5);
    expect(signs!.count).toBe(poles.length);
    const xs = poles.map((p) => p.elements[12]).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i += 1) expect(xs[i]! - xs[i - 1]!).toBeGreaterThan(ECART_PIEDS - 5);
    for (const p of poles) expect(Math.abs(p.elements[14])).toBeCloseTo(6.1);
    const gauche = placeSigns([], spots, new Vector3(), material, (_, side) => side === 1).poles;
    expect(gauche.length).toBeGreaterThan(0);
    for (const p of gauche) expect(p.elements[14]).toBeLessThan(0);
    expect(placeSigns([], spots, new Vector3(), material, () => false).signs).toBeNull();
  });
  it('en façade : deux enseignes ne se touchent pas', () => {
    const mur = new Mesh(new BoxGeometry(600, 40, 1).translate(270, 0, -12), new MeshBasicMaterial());
    mur.updateMatrixWorld();
    const serres = spots.map((s, i) => ({ ...s, s: i, point: new Vector3(i, 0, 0), side: 1 as const }));
    const { signs } = placeSigns([mur], serres, new Vector3(), material);
    const m = signs!.instanceMatrix.array;
    for (let i = 0; i < signs!.count; i += 1) for (let j = 0; j < i; j += 1) expect(Math.abs(m[i * 16 + 12]! - m[j * 16 + 12]!)).toBeGreaterThan(SIGN_SIZE.width);
  });
});
