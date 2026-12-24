// Import d'un modèle téléchargé (tools/vehicles/origine.mjs) : axes du projet, coques et teintes séparées, roues ôtées.

import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BoxGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { writeGlb } from '../../tools/vehicles/glb-writer.mjs';
import { convertir, coque, lireOrigine } from '../../tools/vehicles/origine.mjs';

/** Une boîte à un endroit, dans une matière, comme l'écrit un logiciel de modelage. */
function boite(material: number, taille: [number, number, number], centre: [number, number, number]) {
  const g = new BoxGeometry(...taille).translate(...centre);
  return { material, positions: g.getAttribute('position').array as Float32Array, normals: g.getAttribute('normal').array as Float32Array, indices: Uint32Array.from(g.index!.array) };
}

// Avant vers +Z, gauche vers +X (glTF) : une caisse rouge, un phare jaune détaché devant à gauche, quatre roues.
const source = writeGlb({
  nodes: [
    { name: 'essai', children: [1, 2, 3, 4, 5] },
    { name: 'essai_body', mesh: 0 },
    { name: 'essai_wheel_fl', mesh: 1, translation: [0.7, 0.3, 1.5] },
    { name: 'essai_wheel_fr', mesh: 1, translation: [-0.7, 0.3, 1.5] },
    { name: 'essai_wheel_rl', mesh: 1, translation: [0.7, 0.3, -0.5] },
    { name: 'essai_wheel_rr', mesh: 1, translation: [-0.7, 0.3, -0.5] },
  ],
  meshes: [
    { name: 'caisse', primitives: [boite(0, [1, 0.5, 2], [0, 0.6, 0.5]), boite(1, [0.1, 0.1, 0.1], [0.4, 0.6, 1.7])] },
    { name: 'roue', primitives: [boite(2, [0.2, 0.6, 0.6], [0, 0, 0])] },
  ],
  materials: [
    { name: 'peinture', color: '#d02020', metallic: 0, roughness: 0.4 },
    { name: 'phare', color: '#f0d060', metallic: 0, roughness: 0.2 },
    { name: 'pneu', color: '#202020', metallic: 0, roughness: 0.9 },
  ],
});

describe('import d’un modèle téléchargé', () => {
  it('tourne le modèle vers les axes du projet, centre l’empattement et sépare les coques', async () => {
    const { coques, roues, empattement } = await convertir(source, 'essai');
    expect(coques.map((c) => [c.nom, c.triangles])).toEqual([['body_01', 12], ['body_02', 12]]);
    expect(coques[0]).toMatchObject({ min: [-1, 0.35, -0.5], max: [1, 0.85, 0.5] });
    // Le phare avant gauche : devant (+X), à gauche (−Z).
    expect(coques[1]).toMatchObject({ min: [1.15, 0.55, -0.45], max: [1.25, 0.65, -0.35] });
    expect(empattement).toBeCloseTo(2, 5);
    expect(roues.map((r) => r.nom)).toEqual(['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']);
    expect(roues[0]!.centre.map((x) => Number(x.toFixed(3)))).toEqual([1, 0.3, -0.7]);
    expect(roues[0]!.diametre).toBeCloseTo(0.6, 5);
  });

  it('se relit, et refuse une coque absente ou une teinte sans rôle', async () => {
    const { bytes, coques } = await convertir(source, 'essai');
    const fichier = join(mkdtempSync(join(tmpdir(), 'origine-')), 'origine.glb');
    writeFileSync(fichier, bytes);
    const origine = lireOrigine(fichier);
    const teinte = Object.keys(coques[0]!.teintes)[0]!;
    const pieces = coque(origine, 'body_01', { [teinte]: 'paint_carrosserie' });
    expect(pieces.map((p) => p.material)).toEqual(['paint_carrosserie']);
    expect(pieces[0]!.geometry.index!.count).toBe(36);
    expect(coque(origine, 'body_02', 'lamp')[0]!.material).toBe('lamp');
    expect(() => coque(origine, 'body_09', 'lamp')).toThrow(/absente/);
    expect(() => coque(origine, 'body_01', { t_000000: 'black' })).toThrow(/sans rôle/);
  });
});
