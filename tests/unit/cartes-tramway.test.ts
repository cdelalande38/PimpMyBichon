// Ville à tramways (tools/maps/tramway.mjs, src/drive/scene/rails.ts et tours.ts) : câbles et rames posés par des données,
// chaussée dallée, façades à balcons, peu de chevrons.

import { describe, expect, it } from 'vitest';
import { batirImmeubles } from '../../tools/maps/immeubles.mjs';
import { Assembleur } from '../../tools/maps/maillage.mjs';
import { GABARIT } from '../../tools/maps/neons.mjs';
import { tourRempart } from '../../tools/maps/remparts.mjs';
import { AXE_VOIE, eclairerParois, FIL, poserTramway } from '../../tools/maps/tramway.mjs';
import { STYLES, Volumes } from '../../tools/maps/volumes.mjs';
import { validateRoute } from '../../src/data/maps.ts';
import { createNightUniforms, createRoleMaterials } from '../../src/drive/scene/materiaux.ts';
import { VOIE } from '../../src/drive/scene/rails.ts';
import { STYLES_TOURS } from '../../src/drive/scene/tours.ts';

/** Rue droite vers l'est : demi-emprise 8 m, trottoir à 0,15 m, tronçons de 250 m. */
const rail = (s: number) => ({ i: s, s, c: Math.floor(s / 250), x: s, y: 0, z: 0, tx: 1, tz: 0, e: 8, ye: 0.15 });
const monter = () => {
  const mailles = new Map<number, Assembleur>();
  const lueurs: number[][] = [];
  const maille = (c: number) => {
    const m = mailles.get(c) ?? new Assembleur();
    mailles.set(c, m);
    return m;
  };
  return { mailles, lueurs, o: { rail, maille, lueur: (...v: unknown[]) => void lueurs.push(v.slice(0, 4) as number[]) } };
};
const sommets = (m: Iterable<Assembleur>) => [...m].flatMap((a) => Array.from({ length: a.pos.length / 3 }, (_, i) => a.pos.slice(3 * i, 3 * i + 3) as [number, number, number]));

describe('tramway', () => {
  it('l’outil et la chaussée placent les voies au même endroit', () => expect(AXE_VOIE).toBe(VOIE.axe));

  it('tend ses câbles au-dessus du gabarit, dans le tronçon de chaque portée', () => {
    const { mailles, o } = monter();
    poserTramway({ ...o, conf: { rails: [[100, 400]] } });
    expect([...mailles.keys()].sort()).toEqual([0, 1]);
    expect(Math.min(...sommets(mailles.values()).map((p) => p[1]))).toBeGreaterThanOrEqual(FIL);
    expect(FIL).toBeGreaterThan(GABARIT);
  });

  it.each(['gauche', 'droite'] as const)('range la rame à %s, hors de la chaussée, posée au sol', (cote) => {
    const { mailles, lueurs, o } = monter();
    poserTramway({ ...o, conf: { rails: [], rames: [{ s: 125, cote, ecart: 3 }] } });
    const p = sommets(mailles.values());
    const k = cote === 'droite' ? 1 : -1;
    // Quai compris, rien à moins de 2 m du bord de l'emprise.
    expect(Math.min(...p.map(([, , z]) => z * k))).toBeGreaterThan(8 + 2);
    expect(Math.min(...p.map(([, y]) => y))).toBeLessThan(0);
    expect(Math.max(...p.map(([, y]) => y))).toBeLessThan(5);
    expect(lueurs).toHaveLength(1);
  });

  it('éclaire les deux parois d’un tunnel, sans rien au-dessus de la chaussée', () => {
    const { mailles, lueurs, o } = monter();
    const conf = { de: 20, a: 120, teintes: [[255, 0, 0], [0, 0, 255]] };
    eclairerParois(conf, { ...o, parois: [[0, 10], [32, 108]] });
    // Rien au-delà de la paroi dessinée.
    const x = sommets(mailles.values()).map((p) => p[0]);
    expect([Math.min(...x), Math.max(...x)]).toEqual([32, 108]);
    expect(() => eclairerParois(conf, { ...o, parois: [[200, 300]] })).toThrow(/aucun tunnel/);
    const z = sommets(mailles.values()).map((p) => p[2]);
    expect(Math.min(...z.map(Math.abs))).toBeGreaterThan(8);
    expect(Math.min(...z)).toBeLessThan(0);
    expect(Math.max(...z)).toBeGreaterThan(0);
    expect(lueurs.length).toBeGreaterThan(4);
  });
});

describe('chaussée dallée et façades', () => {
  const cle = (lieu: Parameters<typeof createRoleMaterials>[3]) => new Map([...createRoleMaterials(createNightUniforms(), false, false, lieu)].map(([role, m]) => [role, m.customProgramCacheKey()]));

  it('seule la chaussée change, et le dallage seul n’a pas de rails', () => {
    const [sans, dalles, rails] = [cle({}), cle({ dallage: [[0, 200]] }), cle({ rails: [[300, 400]] })];
    expect([...sans].filter(([r, k]) => dalles.get(r) !== k).map(([r]) => r)).toEqual(['chaussee']);
    expect(dalles.get('chaussee')).not.toContain('PMB_RAILS');
    expect(rails.get('chaussee')).toContain('PMB_RAILS');
    expect(rails.get('chaussee')).toContain('PMB_DALLAGE');
  });

  it('refuse une liste de portions qui n’en est pas une', () => {
    for (const cle of ['dallage', 'rails']) expect(() => validateRoute({ [cle]: [['0); discard', 2]] }, { id: 'essai' })).toThrow(cle);
  });

  it('les styles de tour ont le même numéro dans l’outil', () => {
    for (const [nom, n] of Object.entries(STYLES_TOURS)) expect(STYLES[nom as keyof typeof STYLES]).toBe(n);
  });

  it('les façades à balcons portent leur propre code, une dalle et des stores', () => {
    const an = [[0, 0], [30, 0], [30, 12], [0, 12]];
    const tri = (facades: 'ocre' | 'balcons') => {
      const m = new Volumes();
      batirImmeubles([{ an, y: 0, bas: -1, h: 20, graine: 0.3, devant: true, boutique: true, annexe: false }], () => m, [[15, -40, 3], [15, 60, 3]], facades);
      return m;
    };
    const [ocre, balcons] = [tri('ocre'), tri('balcons')];
    expect(balcons.triangles).toBeGreaterThan(ocre.triangles);
    const bleus = new Set((balcons.couleur ?? []).filter((_, i) => i % 4 === 2));
    expect([56, 199].some((v) => bleus.has(v))).toBe(true);
  });

  it('une tour à toit nul s’arrête à ses créneaux', () => {
    const haut = (tente: number) => {
      const m = new Volumes();
      tourRempart(m, { tour: [0, 0], cote: 20, corps: 28, tente } as unknown as Parameters<typeof tourRempart>[1], { P: (u: number, v: number) => [u, v], sol: () => 0, axe: 0, emprises: [] } as unknown as Parameters<typeof tourRempart>[2]);
      return Math.max(...m.pos.filter((_, i) => i % 3 === 1));
    };
    expect(haut(0)).toBeLessThan(33);
    expect(haut(12)).toBeGreaterThan(haut(0) + 5);
  });
});
