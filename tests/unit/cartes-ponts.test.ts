import { describe, expect, it } from 'vitest';
import { Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Assembleur, ecrireGlb } from '../../tools/maps/maillage.mjs';
import { preparerPonts } from '../../tools/maps/ponts.mjs';

const profils = Array.from({length: 17}, (_, i) => ({
  i: 3*i, p: [0, i*0.05, 6*i], n: [-1,0], e: 6, y: i*0.05, ye: i*0.05+0.14,
  ground: i === 8 ? 'pont' : i === 12 ? 'tunnel' : 'sol',
}));

describe('parapets en bord de voie', () => {
  it('prolonge le mur sur le seul talus exposé, pendant 30 m au plus et sans entrer dans le tunnel', () => {
    const tracer = preparerPonts(profils, 2, (_, c) => c === 1);
    const lot = (i: number) => {
      const m = new Assembleur();
      tracer(m, i);
      return m;
    };
    expect(lot(1).triangles).toBe(0);
    expect(lot(2).triangles).toBeGreaterThan(0);
    expect(lot(6).pos.filter((_,i) => i%3 === 0).every(x => x < -5.9)).toBe(true);
    expect(lot(7).pos.some((x,i) => i%3 === 0 && x > 5.9)).toBe(true);
    expect(lot(10).triangles).toBeGreaterThan(0);
    expect(lot(11).triangles).toBe(0);
    const joints = (m: Assembleur) => m.uv!.filter((_,i) => i%2 === 1 && m.uv![i-1] === 48);
    expect(joints(lot(7))).toEqual(joints(lot(8)));
  });

  it('relit les coordonnées métriques du pont sans texturer les tunnels du même tronçon', async () => {
    const m = new Assembleur();
    m.tri(m.sommet(0,0,0),m.sommet(0,1,0),m.sommet(0,0,1));
    preparerPonts(profils, 2, () => false)(m, 7);
    m.tri(m.sommet(1,0,0),m.sommet(1,1,0),m.sommet(1,0,1));
    const { bytes } = ecrireGlb('pont', new Map([['ouvrage',m]]), [0,0,0]);
    const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
    const mesh = gltf.scene.getObjectByName('fusion_ouvrage');
    if (!(mesh instanceof Mesh)) throw Error('Pont absent');
    const uv = mesh.geometry.getAttribute('uv');
    expect(uv.count).toBe(m.pos.length / 3);
    expect(uv.getY(2)).toBe(0);
    expect(uv.getY(uv.count-1)).toBe(0);
    expect(uv.getX(3)).toBe(42);
    expect(uv.getY(3)).toBe(3);
    expect(mesh.geometry.getAttribute('normal').getX(3)).toBeCloseTo(-1);
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
});
