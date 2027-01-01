import { describe, expect, it } from 'vitest';
import { DecorKit } from '../../src/drive/scene/decor.ts';
import { plataneFeuilluGeometry } from '../../src/drive/scene/feuillage.ts';
import { createNightUniforms } from '../../src/drive/scene/materiaux.ts';

describe('platane à vraies feuilles', () => {
  it('reste léger, tient dans sa hauteur, et ses rameaux lisent chacun une moitié de la texture', () => {
    const g = plataneFeuilluGeometry(true);
    expect((g.index?.count ?? 0) / 3).toBeLessThanOrEqual(100);
    g.computeBoundingBox();
    expect(g.boundingBox?.max.y).toBeLessThan(14);
    const uv = g.getAttribute('uv');
    const bois = g.getAttribute('pmbTrunk');
    for (let i = 0; i < uv.count; i += 1) {
      if (bois.getX(i) > 0) expect(uv.getX(i)).toBeGreaterThanOrEqual(0);
      else expect([-2, -1.5, -1]).toContain(uv.getX(i));
    }
  });

  it('une ville d’hiver garde ses arbres nus', () => {
    const ete = new DecorKit(createNightUniforms(), 600, false, { arbre: 'platane' });
    const hiver = new DecorKit(createNightUniforms(), 600, false, { arbre: 'platane' }, 'hivernal');
    expect(ete.treeMaterial.defines).toHaveProperty('PMB_BOUQUET');
    expect(hiver.treeMaterial.defines).not.toHaveProperty('PMB_BOUQUET');
    ete.dispose();
    hiver.dispose();
  });
});
