// Le ciel étoilé d'un véhicule (src/scene/vehicle/cielEtoile.ts), le même au garage et sur la route : un seul appel de
// dessin, aux couleurs et à la densité du joueur, posé au-dessus de la route seulement vu de l'intérieur.

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { Color, InstancedMesh, type MeshBasicMaterial } from 'three';
import { cabinFor, INTERIOR_CATALOGUE } from '../../src/data/habitacle.ts';
import { VEHICLES } from '../../src/data/vehicles.ts';
import { starLayout } from '../../src/scene/cabin.ts';
import { buildSky, disposeSky } from '../../src/scene/vehicle/cielEtoile.ts';

const avecCiel = VEHICLES.filter((v) => v.cabin?.sky);

describe('ciel étoilé', () => {
  it.each(avecCiel.map((v) => [v.id, v] as const))('%s : absent éteint ; allumé, un maillage au toit, à la couleur et à la densité du joueur', (_, vehicle) => {
    expect(cabinFor(vehicle, { paints: {}, parts: { ciel: 'eteint' } })?.sky).toBeUndefined();
    const nombres = INTERIOR_CATALOGUE.sky.densities.map((_, ciel_densite) => {
      const sky = cabinFor(vehicle, { paints: {}, parts: { ciel: 'allume' }, tune: { ciel_densite }, partPaints: { ciel: { color: '#00ff00', finish: 'brillant' } } })!.sky!;
      const mesh = buildSky(sky);
      expect(mesh).toBeInstanceOf(InstancedMesh);
      const teinte = (mesh.material as MeshBasicMaterial).color;
      expect(teinte.g).toBeGreaterThan(1);
      expect(teinte.clone().multiplyScalar(1 / teinte.g).getHex()).toBe(new Color('#00ff00').getHex());
      expect(Math.abs(mesh.boundingSphere!.center.y - sky.center[1])).toBeLessThan(0.15);
      disposeSky(mesh);
      return mesh.count;
    });
    expect([...nombres].sort((a, b) => a - b)).toEqual(nombres);
    expect(nombres[0]).toBeGreaterThan(20);
  });

  // Van et concept : au volant, l'image ne montre que la glace, aucun plafond où poser des étoiles.
  it.each(['camion', 'cox', 'quatre-quatre'])('%s : des étoiles jusqu’au haut du pare-brise, donc visibles au volant', (id) => {
    const { cabin, interior } = avecCiel.find((v) => v.id === id)!;
    expect(starLayout(cabin!.sky!).filter((star) => star.x > interior!.clearance!.dash[0] - 0.4).length).toBeGreaterThan(8);
  });

  it('libère sa matière avec le véhicule, et garde le disque partagé', () => {
    const mesh = buildSky(avecCiel[0]!.cabin!.sky!);
    const matiere = vi.fn();
    const disque = vi.fn();
    (mesh.material as MeshBasicMaterial).addEventListener('dispose', matiere);
    mesh.geometry.addEventListener('dispose', disque);
    disposeSky(mesh);
    expect(matiere).toHaveBeenCalledOnce();
    expect(disque).not.toHaveBeenCalled();
  });

  it('la sortie le montre à la caméra embarquée seulement, et n’ajoute aucune lampe', () => {
    const source = readFileSync(new URL('../../src/drive/scene/vehicule.tsx', import.meta.url), 'utf8');
    expect(source).toMatch(/dataset\.camera === 'embarquee'/);
    expect(source).not.toMatch(/<(point|spot|directional|rectArea)Light/);
  });
});
