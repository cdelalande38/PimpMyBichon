import { describe, expect, it } from 'vitest';
import { maillagesTroncon } from '../../tools/maps/check.mjs';
import { Assembleur, ecrireGlb } from '../../tools/maps/maillage.mjs';
import { peindreGrille } from '../../tools/maps/marquage.mjs';
import { GABARIT, Pinceau } from '../../tools/maps/neons.mjs';
import { ouvrirEpingle, rayonCercle } from '../../tools/maps/trace.mjs';
import { poserCircuit } from '../../tools/maps/tribunes.mjs';
import { abordsDePiste, VIBREUR, viragesDePiste } from '../../tools/maps/vibreurs.mjs';

/** 200 m tout droit vers x, un quart de tour de rayon `r` vers z (à droite), puis 200 m tout droit ; un point par mètre. */
function equerre(r: number): number[][] {
  const out = Array.from({ length: 200 }, (_, i) => [i, 0, 0]);
  const arc = Math.round((r * Math.PI) / 2);
  for (let i = 0; i < arc; i += 1) out.push([200 + r * Math.sin(i / r), 0, r - r * Math.cos(i / r)]);
  for (let i = 0; i < 200; i += 1) out.push([200 + r, 0, r + i]);
  return out;
}

describe('piste fermée', () => {
  const rail = equerre(60);
  const stations = rail.map((_, i) => i).filter((i) => i % 2 === 0);
  const longueur = (stations.length - 1) * 2;
  const abords = abordsDePiste({ accotement: 3.4, virage: 6.8 }, { rail, step: 1, stations, demi: rail.map(() => 6), boucle: false, longueur });
  const k = (s: number) => Math.round(s / 2);

  it('trouve le virage, sa corde à droite et son rayon', () => {
    const v = viragesDePiste(rail, 1, false);
    expect(v).toHaveLength(1);
    expect(v[0]?.cote).toBe(1);
    expect(v[0]?.rayon).toBeGreaterThan(55);
    expect(v[0]?.rayon).toBeLessThan(65);
  });

  it('pose le vibreur à la corde et à la sortie, les graviers au dehors, l’herbe en ligne droite', () => {
    const [gauche = [], droite = []] = abords.teintes;
    expect(droite[k(247)]).toEqual([255, 0, 0, 255]);
    expect(gauche[k(247)]).toEqual([0, 255, 0, 255]);
    expect(gauche[k(310)]).toEqual([255, 255, 0, 255]);
    expect(gauche[k(80)]).toEqual([0, 0, 0, 255]);
    expect([abords.bordure[k(247)], abords.bordure[k(80)]]).toEqual([VIBREUR, 0]);
  });

  it('élargit le dégagement au virage, sans marche le long de la piste', () => {
    expect(abords.sw[k(80)]).toBeCloseTo(3.4);
    expect(Math.max(...abords.sw)).toBeCloseTo(6.8);
    for (let i = 1; i < abords.sw.length; i += 1) expect(Math.abs((abords.sw[i] ?? 0) - (abords.sw[i - 1] ?? 0))).toBeLessThan(0.3);
  });

  it('garde la place roulable devant pneus et glissières, et la passerelle au-dessus du gabarit', () => {
    const maille = new Assembleur();
    const { place, emprises } = poserCircuit({
      conf: { tribunes: [{ s: 80, cote: 'gauche', longueur: 44, rangs: 8, ecart: 7, toit: true }], passerelles: [150], campements: [{ s: 420, cote: 'droite', ecart: 12, tentes: 6 }] },
      virages: abords.virages, sw: abords.sw, longueur, boucle: false, pas: 2,
      rail: (s: number) => {
        const i = Math.max(1, Math.min(rail.length - 2, Math.round(s)));
        const [a = [], p = [], b = []] = [rail[i - 1], rail[i], rail[i + 1]];
        const l = Math.hypot((b[0] ?? 0) - (a[0] ?? 0), (b[2] ?? 0) - (a[2] ?? 0));
        return { i, s, c: 0, x: p[0] ?? 0, y: 0, z: p[2] ?? 0, tx: ((b[0] ?? 0) - (a[0] ?? 0)) / l, tz: ((b[2] ?? 0) - (a[2] ?? 0)) / l, e: 6 + (abords.sw[k(i)] ?? 0), ye: 0 };
      },
      maille: () => maille, sol: () => 0, libre: () => true, lampe: () => {}, foule: () => {}, lueur: () => {},
    });
    place.forEach((l) => l.forEach((v, i) => expect(v).toBeLessThan(abords.sw[i] ?? 0)));
    expect(place[0]?.[k(247)]).toBeLessThan(place[1]?.[k(247)] ?? 0);
    expect(emprises.length).toBeGreaterThan(0);
    // Rien sous le gabarit au-dessus de la chaussée de la ligne droite (demi-largeur 6 m).
    let dessus = 0;
    for (let i = 0; i < maille.idx.length; i += 3) {
      const s = [0, 1, 2].map((j) => maille.pos.slice((maille.idx[i + j] ?? 0) * 3, (maille.idx[i + j] ?? 0) * 3 + 3));
      const [zs, ys] = [s.map((q) => q[2] ?? 0), s.map((q) => q[1] ?? 0)];
      if (s.some((q) => (q[0] ?? 0) > 190) || Math.min(...zs) > 5.9 || Math.max(...zs) < -5.9) continue;
      dessus += 1;
      expect(Math.min(...ys)).toBeGreaterThan(GABARIT);
    }
    expect(dessus).toBeGreaterThan(0);
  });

  it('en ville, ne pose rien de dur sur le trottoir : pneus et grillage derrière la glissière, vibreur peint au bord', () => {
    const maille = new Assembleur();
    const sw = stations.map(() => 2.2);
    poserCircuit({
      conf: { tribunes: [{ s: 80, cote: 'gauche', longueur: 44, rangs: 8, ecart: 2 }], passerelles: [150] },
      virages: [{ de: 200, a: 290, cote: 1, rayon: 50 }], sw, rue: true, hors: (i: number) => i * 2 > 320, longueur, boucle: false, pas: 2,
      rail: (s: number) => {
        const i = Math.max(1, Math.min(rail.length - 2, Math.round(s)));
        const [a = [], p = [], b = []] = [rail[i - 1], rail[i], rail[i + 1]];
        const l = Math.hypot((b[0] ?? 0) - (a[0] ?? 0), (b[2] ?? 0) - (a[2] ?? 0));
        return { i, s, c: 0, x: p[0] ?? 0, y: 0, z: p[2] ?? 0, tx: ((b[0] ?? 0) - (a[0] ?? 0)) / l, tz: ((b[2] ?? 0) - (a[2] ?? 0)) / l, e: 6.7, ye: 0.14 };
      },
      maille: () => maille, sol: () => 0, libre: () => true, lampe: () => { throw new Error('mât'); }, foule: () => {}, lueur: () => {},
    });
    let vibreurs = 0;
    for (let i = 0; i < maille.pos.length; i += 3) {
      const [x = 0, y = 0, z = 0] = maille.pos.slice(i, i + 3);
      const ecart = Math.min(...rail.map((p) => Math.hypot((p[0] ?? 0) - x, (p[2] ?? 0) - z)));
      if (ecart > 6.4 || y > GABARIT) continue;
      // Sur le trottoir (de 4,5 à 6,4 m de l'axe) : la seule bande peinte, trop basse pour arrêter une roue.
      expect(ecart).toBeGreaterThan(4.45);
      expect(y).toBeLessThan(0.14 + VIBREUR + 0.001);
      vibreurs += 1;
    }
    expect(vibreurs).toBeGreaterThan(20);
    // Station dans un tunnel (« hors ») : aucun grillage ni pneu.
    expect(Math.max(...maille.pos.filter((_, i) => i % 3 === 2))).toBeLessThan(150);
  });

  it('peint les places de la grille d’un côté puis de l’autre, dans la chaussée', () => {
    const places = [1, 2].map((rang) => {
      const us: number[] = [];
      peindreGrille({ demi: 6, quad: (q: number[][]) => us.push(...q.map((p) => p[0] ?? 0)) } as never, rang);
      expect(Math.max(...us.map(Math.abs))).toBeLessThan(6);
      return us.reduce((a, b) => a + b, 0) / us.length;
    });
    expect((places[0] ?? 0) * (places[1] ?? 0)).toBeLessThan(0);
  });
});

describe('épingle à ouvrir', () => {
  it('atteint le rayon demandé, garde les branches et le nombre de points', () => {
    const p = equerre(11);
    const [xs, zs] = [p.map((q) => q[0] ?? 0), p.map((q) => q[2] ?? 0)];
    const o = ouvrirEpingle(xs, zs, 208, 18);
    expect(o.xs).toHaveLength(xs.length);
    expect([o.xs[100], o.zs[100], o.xs[p.length - 50], o.zs[p.length - 50]]).toEqual([xs[100], zs[100], xs[p.length - 50], zs[p.length - 50]]);
    let r = Infinity;
    for (let i = 4; i < xs.length - 4; i += 1) r = Math.min(r, rayonCercle(o.xs[i - 4] ?? 0, o.zs[i - 4] ?? 0, o.xs[i] ?? 0, o.zs[i] ?? 0, o.xs[i + 4] ?? 0, o.zs[i + 4] ?? 0));
    expect(r).toBeGreaterThan(17);
  });

  it('rend le tracé tel quel quand les branches sont trop courtes', () => {
    const [xs, zs] = [[0, 1, 2, 3], [0, 0, 1, 2]];
    expect(ouvrirEpingle(xs, zs, 2, 18)).toEqual({ xs, zs });
  });
});

it('le contrôle relit en mètres un maillage quantifié', () => {
  const m = new Assembleur();
  new Pinceau(m).quad([[100, 0, 5], [140, 0, 5], [140, 6, 5], [100, 6, 5]], [0, 0, 1, 1], [200, 0, 0], 0);
  const [lu] = maillagesTroncon(ecrireGlb('t', new Map([['neon', m]]), [100, 0, 0]).bytes, [100, 0, 0]);
  expect(Array.from(lu?.positions ?? [])).toEqual(m.pos);
});
