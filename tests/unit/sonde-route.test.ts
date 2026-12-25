import { Object3D, Scene, Vector3, WebGLCoordinateSystem, type Camera, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { MovingProbe } from '../../src/drive/scene/sonde.ts';

function banc() {
  const sonde = new MovingProbe(256, 2500);
  const scene = new Scene();
  const origine = new Vector3(3, 5, 7);
  const faces: number[] = [];
  let face = -1;
  const gl = {
    coordinateSystem: WebGLCoordinateSystem,
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: (_cible: unknown, numero: number) => { face = numero; },
    render: (_scene: Scene, camera: Camera) => {
      faces.push(face);
      const axe = new Vector3().setComponent(Math.floor(face / 2), face % 2 ? -1 : 1);
      expect(camera.getWorldDirection(new Vector3()).distanceTo(axe)).toBeLessThan(1e-6);
      expect(camera.getWorldPosition(new Vector3())).toEqual(origine);
    },
  } as unknown as WebGLRenderer;
  const pas = (periode = 1, complet = false, masques: Object3D[] = []) => sonde.step(gl, scene, origine, masques, periode, complet);
  return { sonde, pas, faces };
}

describe('Répartition du travail de réflexion', () => {
  it('masque le temps du rendu, puis rend à chacun la visibilité qu’il avait', () => {
    const { pas } = banc();
    const vu = new Object3D();
    const masque = new Object3D();
    masque.visible = false;
    for (const complet of [false, true]) {
      pas(1, complet, [vu, masque]);
      expect([vu.visible, masque.visible]).toEqual([true, false]);
    }
  });
  it.each([2, 3] as const)('conserve un miroir toutes les %i images en dehors du filtrage de la sonde', (periode) => {
    const { sonde, pas, faces } = banc();
    // L’amorçage peut survenir à n’importe quel point du premier cycle.
    for (let avant = 0; avant < 6; avant++) {
      for (let i = 0; i < avant; i++) pas();
      pas(1, true);
      expect(new Set(faces.slice(-6)).size).toBe(6);
      const version = sonde.target.texture.pmremVersion;
      const miroirs = [];
      for (let i = 1; i <= 12; i++) {
        pas();
        if (sonde.miroirDu(periode)) miroirs.push(i);
        expect(sonde.target.texture.pmremVersion).toBe(version + Math.floor(i / 6));
        if (i % 6 === 0) {
          expect(sonde.miroirDu(periode)).toBe(false);
          expect(new Set(faces.slice(-6)).size).toBe(6);
          expect(faces.at(-1)).toBe(2);
        }
      }
      expect(miroirs).toEqual(periode === 2 ? [1, 3, 5, 7, 9, 11] : [1, 4, 7, 10]);
    }
    sonde.dispose();
  });

  it('respecte le profil économique avec un cube entier toutes les 18 images', () => {
    const { sonde, pas, faces } = banc();
    for (let i = 1; i <= 36; i++) {
      pas(3);
      expect(faces.length).toBe(Math.floor(i / 3));
      expect(sonde.target.texture.pmremVersion).toBe(Math.floor(i / 18));
    }
    sonde.dispose();
  });
});
