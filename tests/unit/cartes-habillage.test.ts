// Habillage d'une carte (tools/maps/habillage.mjs, src/data/climats.ts, mobilier.ts) : devantures de bois,
// épingles à miroir, semis, climats ; et la règle qui les tient : aucun nom de carte dans le code de l'app.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLIMATS, lookDuClimat } from '../../src/data/climats.ts';
import { validateRoute } from '../../src/data/maps.ts';
import { LOOKS } from '../../src/data/moments.ts';
import { facadeAttribute, genreDuPied } from '../../src/drive/scene/abri.ts';
import { shopSignCell, SIGN_ITEMS } from '../../src/drive/scene/enseignes.ts';
import { cactusGeometry, cedreGeometry, distributeurGeometry, lanterneDePierreGeometry, miroirGeometry, rocherGeometry, yuccaGeometry } from '../../src/drive/scene/mobilier.ts';
import { GENRES } from '../../tools/maps/genres.mjs';
import { devanture, epingles, rangerDevantures, semerBande } from '../../tools/maps/habillage.mjs';
import { INSTANCES } from '../../tools/maps/check.mjs';
import { Assembleur } from '../../tools/maps/maillage.mjs';

const CARTES = 'assets-src/maps';

describe('devantures de bois', () => {
  it('chaque triangle porte le genre du bois à son pied, relu par l’app', () => {
    const mur = new Assembleur();
    devanture(mur, { x: 12.4, z: -7.1, y: 104.21, bas: 103.7, tx: 0.6, tz: 0.8, nx: -0.8, nz: 0.6, largeur: 8, profondeur: 9, graine: 0.4 });
    const { pos: positions, idx: indices } = mur;
    expect(indices.length).toBeGreaterThan(60);
    const vus = new Set<number>();
    for (let t = 0; t < indices.length; t += 3) vus.add(genreDuPied(Math.min(...[0, 1, 2].map((k) => positions[(indices[t + k] ?? 0) * 3 + 1] ?? 0))));
    expect([...vus].sort()).toEqual([GENRES.bois, GENRES.planche]);
    const f = facadeAttribute(indices.flatMap((i) => positions.slice(i * 3, i * 3 + 3)), [0, 0, 0]);
    expect(new Set(Array.from(f).filter((_, k) => k % 3 === 2).map(Math.floor))).toEqual(new Set([11, 12]));
  });

  it('range les façades des deux côtés sans chevauchement ni dépassement, toujours pareil', () => {
    const r = rangerDevantures([{ debut: 10, fin: 90 }]);
    expect(rangerDevantures([{ debut: 10, fin: 90 }])).toEqual(r);
    for (const cote of [-1, 1]) {
      const rang = r.filter((v) => v.cote === cote);
      expect(rang.length).toBeGreaterThan(4);
      rang.forEach((v, k) => {
        expect(v.s - v.largeur / 2).toBeGreaterThanOrEqual(10);
        expect(v.s + v.largeur / 2).toBeLessThanOrEqual(90);
        const avant = rang[k - 1];
        if (avant) expect(v.s - v.largeur / 2).toBeGreaterThan(avant.s + avant.largeur / 2);
      });
    }
  });
});

describe('épingles et semis', () => {
  /** Ligne droite, demi-tour de rayon r, ligne droite ; un point par mètre. */
  const trace = (r: number, angle: number, sens: number) => {
    const T: number[][] = [];
    const n = Math.round(r * angle);
    for (let i = 0; i < 40; i += 1) T.push([1, 0]);
    for (let i = 0; i <= n; i += 1) T.push([Math.cos((sens * i) / r), Math.sin((sens * i) / r)]);
    for (let i = 0; i < 40; i += 1) T.push([Math.cos((sens * n) / r), Math.sin((sens * n) / r)]);
    return T;
  };

  it('trouve le sommet d’une épingle et son dehors, pas un virage large ou court', () => {
    const [e, ...reste] = epingles(trace(12, Math.PI, 1), 1);
    expect(reste).toHaveLength(0);
    expect(Math.abs((e?.i ?? 0) - 59)).toBeLessThanOrEqual(2);
    // X à l'est, Z au sud : tourner vers +Z, c'est tourner à droite ; le dehors est à gauche.
    expect(e?.cote).toBe(-1);
    expect(epingles(trace(12, Math.PI, -1), 1)[0]?.cote).toBe(1);
    expect(epingles(trace(80, Math.PI, 1), 1)).toHaveLength(0);
    expect(epingles(trace(12, 1.2, 1), 1)).toHaveLength(0);
  });

  it('sème la densité demandée dans sa bande, toujours pareil', () => {
    const semis = { espece: 'cactus', parHectare: 50, de: 3, a: 43, taille: [0.5, 1.5] as [number, number] };
    const p = semerBande(semis, 0, 5000);
    expect(semerBande(semis, 0, 5000)).toEqual(p);
    // 5 km × 40 m × 2 côtés : 40 hectares, 2 000 plants demandés.
    expect(p.length).toBeGreaterThan(1500);
    expect(p.length).toBeLessThan(2600);
    for (const g of p) {
      expect(g.ecart).toBeGreaterThanOrEqual(3);
      expect(g.ecart).toBeLessThanOrEqual(43);
      expect(g.taille).toBeGreaterThanOrEqual(0.5);
      expect(g.taille).toBeLessThanOrEqual(1.5);
    }
  });
});

describe('climats', () => {
  it('sans climat, le moment reste le même objet ; couvert, seules matières et brume changent', () => {
    const { jour } = LOOKS;
    expect(lookDuClimat(jour.sec, 'jour', 'sec', undefined)).toBe(jour.sec);
    const sec = lookDuClimat(jour.sec, 'jour', 'sec', 'aride');
    expect(sec.ciel.horizon).not.toBe(jour.sec.ciel.horizon);
    const pluie = lookDuClimat(jour.pluie, 'jour', 'pluie', 'aride');
    expect(pluie.ciel).toEqual(jour.pluie.ciel);
    expect(pluie.matieres.terrain).toBe(sec.matieres.terrain);
  });

  it('un climat inconnu est refusé', () => {
    expect(() => validateRoute({ climat: 'lunaire' }, { id: 'essai' })).toThrow('climat inconnu');
  });
});

describe('mobilier et choix des cartes', () => {
  it('géométries légères, posées au sol', () => {
    for (const [nom, g, max] of [
      ['cèdre', cedreGeometry(), 40], ['yucca', yuccaGeometry(), 120], ['cactus', cactusGeometry(), 200], ['roche', rocherGeometry(), 80],
      ['miroir', miroirGeometry(), 400], ['distributeur', distributeurGeometry(), 90], ['lanterne', lanterneDePierreGeometry(), 140],
    ] as const) {
      const n = (g.index?.count ?? g.getAttribute('position').count) / 3;
      expect(n, nom).toBeLessThanOrEqual(max);
      g.computeBoundingBox();
      expect(g.boundingBox?.min.y, nom).toBeLessThanOrEqual(0.05);
      g.dispose();
    }
  });

  it('chaque carte.json ne choisit que des styles connus, et l’app ne nomme aucune carte', () => {
    const ids = readdirSync(CARTES, { withFileTypes: true }).filter((d) => existsSync(join(CARTES, d.name, 'carte.json'))).map((d) => d.name);
    for (const id of ids) {
      const c = JSON.parse(readFileSync(join(CARTES, id, 'carte.json'), 'utf8')) as {
        climat?: string; semis?: Array<{ espece: string }>; mobilier?: { objets?: Array<{ nature: string }> }; enseignes?: { mots: Record<string, string> };
      };
      if (c.climat) expect(Object.keys(CLIMATS)).toContain(c.climat);
      for (const x of c.semis ?? []) expect(INSTANCES).toContain(x.espece);
      for (const x of c.mobilier?.objets ?? []) expect(INSTANCES).toContain(x.nature);
      for (const [genre, mot] of Object.entries(c.enseignes?.mots ?? {})) expect(SIGN_ITEMS[shopSignCell(genre as 'bar', { [genre]: mot })]).toBe(mot);
    }
    for (const id of ids) expect(existsSync(`src/ui/catalogue/lieu-${id}.webp`), `vignette de ${id}`).toBe(true);
    const nomme = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => { const s = readFileSync(join('src', f), 'utf8'); return ids.some((id) => s.includes(`'${id}'`) || s.includes(`"${id}"`)); });
    expect(nomme).toEqual([]);
  });
});
