import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { facadeAttribute } from '../../src/drive/scene/abri.ts';
import { ajouterCorniches, MAX_BANDEAUX, MAX_TERRASSES } from '../../src/drive/scene/corniches.ts';

function pan(hauteur: number, largeur: number, origine = 20, nb = 1) {
  const mur = new BufferGeometry();
  const a = [0, 0, 0],
    b = [largeur, 0, 0],
    c = [largeur, hauteur, 0],
    d = [0, hauteur, 0];
  const positions = Float32Array.from(Array.from({ length: nb }, () => [...a, ...d, ...c, ...a, ...c, ...b]).flat());
  mur.setAttribute('position', new BufferAttribute(positions, 3));
  mur.setAttribute('pmbFacade', new BufferAttribute(facadeAttribute(positions, [0, origine, 0]), 3));
  mur.computeVertexNormals();
  return mur;
}

describe('relief des façades', () => {
  it('prolonge le mur côté rue sans modifier les sommets du bâtiment ni ajouter de matière', () => {
    const mur = pan(13, 10);
    const initial = mur.getAttribute('position').array;
    expect(ajouterCorniches(mur, 20)).toBe(2);
    const pos = mur.getAttribute('position');
    expect(pos.array.slice(0, initial.length)).toEqual(initial);
    expect(mur.boundingBox?.min.z).toBeCloseTo(-0.82);
    expect(mur.boundingBox?.max.y).toBe(13);
    expect(mur.getAttribute('normal').count).toBe(pos.count);
    expect(mur.getAttribute('pmbFacade').count).toBe(pos.count);
    const lire = (i: number) => new Vector3().fromBufferAttribute(pos, i);
    for (let i = 6; i < pos.count; i += 3) {
      const n = lire(i + 1)
        .sub(lire(i))
        .cross(lire(i + 2).sub(lire(i)))
        .normalize();
      expect(n.dot(new Vector3().fromBufferAttribute(mur.getAttribute('normal'), i))).toBeCloseTo(1);
    }
  });
  it('pose la toile sur les commerces et les balcons aux étages, dans un budget distinct', () => {
    const magasin = pan(4.3, 10);
    expect(ajouterCorniches(magasin, 20, true)).toBe(3);
    expect(magasin.boundingBox?.min.z).toBeCloseTo(-1.48);
    const residence = pan(19, 10);
    expect(ajouterCorniches(residence, 20, true)).toBeGreaterThan(2);
    expect(residence.boundingBox?.min.z).toBeCloseTo(-1.09);
    expect(ajouterCorniches(pan(22, 10, 20, 200), 20, true)).toBe(MAX_BANDEAUX + MAX_TERRASSES);
    for (const mur of [magasin, residence]) {
      const positions = mur.getAttribute('position');
      const normales = mur.getAttribute('normal');
      const lire = (i: number) => new Vector3().fromBufferAttribute(positions, i);
      for (let i = 6; i < positions.count; i += 3) {
        const n = lire(i+1).sub(lire(i)).cross(lire(i+2).sub(lire(i))).normalize();
        expect(n.dot(new Vector3().fromBufferAttribute(normales,i))).toBeCloseTo(1);
      }
    }
  });

  it('respecte les murets, les pans étroits, les annexes et le plafond du tronçon', () => {
    expect(ajouterCorniches(pan(3, 10), 20)).toBe(0);
    expect(ajouterCorniches(pan(18, 2), 20)).toBe(0);
    expect(ajouterCorniches(pan(8, 10, 19.99), 19.99)).toBe(0);
    expect(ajouterCorniches(pan(6, 10), 20)).toBe(1);
    expect(ajouterCorniches(pan(10, 11, 20, 300), 20)).toBe(MAX_BANDEAUX);
  });
});
