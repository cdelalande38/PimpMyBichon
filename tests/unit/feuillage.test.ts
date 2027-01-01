import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { futBouleau } from '../../src/drive/scene/alpage.ts';
import { DecorKit } from '../../src/drive/scene/decor.ts';
import { bouleauFeuilluGeometry, epiceaGeometry, hetreGeometry, pinParasolGeometry, plancheDe, plataneFeuilluGeometry } from '../../src/drive/scene/feuillage.ts';
import { createNightUniforms } from '../../src/drive/scene/materiaux.ts';

const route = (instances: object, reste: object = {}) => ({ chunks: [{ instances }], ...reste }) as unknown as MapRoute;
const UN = [0, 0, 0, 1, 0];

describe('feuillages modélisés', () => {
  it.each<[string, (detail: boolean) => BufferGeometry, number]>([
    ['platane', plataneFeuilluGeometry, 100],
    ['hêtre', hetreGeometry, 100],
    ['bouleau', (d) => bouleauFeuilluGeometry(futBouleau(), d), 50],
    ['épicéa', () => epiceaGeometry(), 16],
    ['pin parasol', pinParasolGeometry, 70],
  ])('%s : léger, à sa hauteur, et ses feuilles restent dans la planche', (_, fabriquer, max) => {
    for (const detail of [true, false]) {
      const g = fabriquer(detail);
      expect((g.index?.count ?? 0) / 3).toBeLessThanOrEqual(max);
      g.computeBoundingBox();
      expect(g.boundingBox?.max.y).toBeLessThan(14);
      const uv = g.getAttribute('uv');
      const bois = g.getAttribute('pmbTrunk');
      for (let i = 0; i < uv.count; i += 1) {
        // Le nuanceur reconnaît un bouquet à ses UV négatifs (u − 2).
        if (bois.getX(i) > 0.5) expect(uv.getX(i)).toBeGreaterThanOrEqual(0);
        else {
          expect(uv.getX(i)).toBeGreaterThanOrEqual(-2);
          expect(uv.getX(i)).toBeLessThanOrEqual(-1);
        }
      }
    }
  });

  it('la planche suit les arbres de la carte', () => {
    expect(plancheDe(route({ arbre: UN }))).toBe('montagne');
    expect(plancheDe(route({ arbre: UN }, { modeles: { arbre: 'platane' } }))).toBe('platane');
    expect(plancheDe(route({ arbre: UN, palmier: UN }, { modeles: { arbre: 'platane' } }))).toBe('riviera');
    // Arbres nus, autre essence, aucun arbre : rien à lire.
    expect(plancheDe(route({ arbre: UN }, { modeles: { arbre: 'platane' }, climat: 'hivernal' }))).toBeNull();
    expect(plancheDe(route({ arbre: UN }, { modeles: { arbre: 'cedre' } }))).toBeNull();
    expect(plancheDe(route({ palmier: UN }))).toBeNull();
  });

  it('la matière ne lit une planche que si la carte en a une', () => {
    const avec = new DecorKit(createNightUniforms(), 600, false, {}, undefined, 'montagne');
    const sans = new DecorKit(createNightUniforms(), 600);
    expect(avec.treeMaterial.defines?.PMB_BOUQUET).toBe('2');
    expect(sans.treeMaterial.defines).not.toHaveProperty('PMB_BOUQUET');
    avec.dispose();
    sans.dispose();
  });
});
