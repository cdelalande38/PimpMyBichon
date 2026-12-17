import { ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import { AMBIANCES } from '../../src/data/ambiances.ts';
import { GARAGE } from '../../src/data/garage.ts';
import { patchGarageShader } from '../../src/render/floor.ts';
import { eclairageMur } from '../../src/scene/garage/eclairage.ts';

type Mur = ReturnType<typeof eclairageMur>;

function pixel(mur: Mur, x: number, y: number, largeur = GARAGE.room.width) {
  const { width, height, data } = mur.texture.image;
  const i = Math.floor((x / largeur + 0.5) * width);
  const j = Math.floor(y / GARAGE.room.height * height);
  const k = (j * width + i) * 4;
  const pixels = data as Uint8Array;
  return { r: pixels[k]!, b: pixels[k + 2]!, a: pixels[k + 3]! };
}

describe('Éclairage des murs de l’atelier', () => {
  it('place les spots du fond et ceux du rail dans le repère du mur correspondant', () => {
    const fond = eclairageMur('+z', GARAGE, []);
    const droite = eclairageMur('-x', GARAGE, []);
    for (const mur of [fond, droite]) mur.update(AMBIANCES[0]);
    const bleu = pixel(fond, -1.9, 2.15);
    const rouge = pixel(fond, 0.7, 2.15);
    expect(bleu.b).toBeGreaterThan(bleu.r);
    expect(rouge.r).toBeGreaterThan(rouge.b);
    const rail = (z: number) => pixel(droite, z, GARAGE.room.height - 0.18, GARAGE.room.depth);
    expect(rail(-1.6).r).toBeGreaterThan(rail(-0.9).r);
    expect(fond.texture.image.data!.byteLength + droite.texture.image.data!.byteLength).toBeLessThan(768 * 1024);
    fond.texture.dispose();
    droite.texture.dispose();
  });

  it('limite les ombres aux contacts et conserve le relief quand la palette change', () => {
    const mur = eclairageMur('+z', GARAGE, [
      { min: [-0.8, 0, -3], max: [-0.4, 1, -2.5] },
      { min: [0.4, 0, -1], max: [0.8, 1, -0.5] },
    ]);
    mur.update(AMBIANCES[0]);
    expect(pixel(mur, -0.6, 0.8).a).toBeLessThan(pixel(mur, 0.6, 0.8).a * 0.5);
    const avant = pixel(mur, -1.9, 2.15);
    const version = mur.texture.version;
    mur.update(AMBIANCES[0]);
    expect(mur.texture.version).toBe(version);
    mur.update(AMBIANCES[1]);
    expect(mur.texture.version).toBe(version + 1);
    const neon = pixel(mur, -1.9, 2.15);
    expect(neon.a).toBe(avant.a);
    expect(neon.r).not.toBe(avant.r);
    mur.update(AMBIANCES[0]);
    expect(pixel(mur, -1.9, 2.15)).toEqual(avant);
    mur.texture.dispose();
  });

  it('lit la carte une seule fois et réserve son alpha aux ombres', () => {
    const shader = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
    patchGarageShader(shader, { standard: true, surface: false, wall: true, additive: false });
    expect(shader.fragmentShader).not.toContain('#include <map_fragment>');
    expect(shader.fragmentShader.match(/texture2D\(map, vMapUv\)/g)).toHaveLength(1);
    expect(shader.fragmentShader).toContain('diffuseColor.rgb *= pmbWall.a');
  });
});
