// Le 4x4 : manifeste et modèle repris d'une base libre par assets-src/vehicles/quatre-quatre/model.mjs. Les règles
// communes (gabarit des roues, places, vitrages, néons, pièces, budgets) sont dans les tests qui listent les véhicules.

import { readFileSync } from 'node:fs';
import { type BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { couper } from '../../assets-src/vehicles/quatre-quatre/tole.mjs';
import * as kit from '../../tools/vehicles/kit.mjs';
import { validateManifest } from '../../src/data/vehicles.ts';

const manifest = validateManifest(JSON.parse(readFileSync(new URL('../../public/assets/vehicles/quatre-quatre/vehicle.json', import.meta.url), 'utf8')), 'quatre-quatre');

describe('le 4x4', () => {
  /** Chaque maillage du modèle, nommé « nœud/matière ». */
  const pieces: Mesh[] = [];
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = new Vector3(-Infinity, -Infinity, -Infinity);

  beforeAll(async () => {
    const url = new URL('../../assets-src/vehicles/quatre-quatre/model.mjs', import.meta.url).href;
    const { default: quatreQuatre } = (await import(url)) as { default: (k: typeof kit) => { nodes: Map<string, { position?: [number, number, number]; parts: { material: string; geometry: BufferGeometry }[] }> } };
    for (const [name, node] of quatreQuatre(kit).nodes) {
      if (name === 'capot_moteur_vitre') continue; // à la place du capot, jamais avec lui
      for (const part of node.parts) {
        const mesh = new Mesh(part.geometry, new MeshBasicMaterial({ side: DoubleSide }));
        mesh.name = `${name}/${part.material}`;
        part.geometry.translate(...(node.position ?? [0, 0, 0]));
        part.geometry.computeBoundingBox();
        min.min(part.geometry.boundingBox!.min);
        max.max(part.geometry.boundingBox!.max);
        pieces.push(mesh);
      }
    }
  }, 60_000);

  it('passe après le van, en diesel turbo et quatre roues motrices, sur ses pneus tout-terrain', () => {
    expect(manifest.order).toBeGreaterThan(20);
    expect(manifest.placeholder).toBeUndefined();
    expect(manifest.engine).toMatchObject({ fuel: 'diesel', boost: 'turbo', sound: 'diesel-turbo' });
    expect(manifest.performance).toMatchObject({ transmission: 'integrale' });
    expect(manifest.wheels?.fit?.tire).toBe('tout_terrain');
  });

  it('tient dans 4,5 × 1,95 × 2,35 m, galerie comprise, centré à 5 mm près (les cotes du manifeste tombent juste)', () => {
    expect(max.x - min.x).toBeLessThan(4.5);
    expect(max.z - min.z).toBeLessThan(1.95);
    expect(max.y).toBeLessThan(2.35);
    expect(Math.abs(max.x + min.x) / 2).toBeLessThan(0.005);
    expect(Math.abs(max.z + min.z) / 2).toBeLessThan(0.005);
  });

  it('chaque zone peint une matière du modèle, et chaque peinture du modèle a sa zone', () => {
    const peintes = new Set(pieces.map((mesh) => mesh.name.split('/')[1]!).filter((name) => name.startsWith('paint_')));
    expect([...peintes].sort()).toEqual(manifest.zones.flatMap((zone) => zone.materials).sort());
  });

  it('la rampe de toit se règle avec les phares, sans porter les faisceaux', () => {
    const hauteur = (mesh: Mesh) => mesh.geometry.boundingBox!.max.y;
    const optiques = pieces.filter((mesh) => mesh.name.endsWith('/lamp'));
    expect(manifest.lights).toMatchObject({ interior: ['habitacle'], accessory: ['rampe_de_toit'] });
    expect(optiques.some((mesh) => mesh.name.startsWith('rampe_de_toit/') && hauteur(mesh) > 2)).toBe(true);
    for (const mesh of optiques.filter((item) => !item.name.startsWith('rampe_de_toit/'))) expect(hauteur(mesh), mesh.name).toBeLessThan(1.2);
  });

  it('le joint arrière de la porte suit le montant entre les deux vitres, d’un trait', () => {
    const rayon = new Raycaster();
    const vu = (x: number, y: number, cote: number) => {
      rayon.set(new Vector3(x, y, 2 * cote), new Vector3(0, 0, -cote));
      return rayon.intersectObjects(pieces)[0]?.object.name.split('/')[1];
    };
    for (const cote of [1, -1]) {
      const joint = Array.from({ length: 60 }, (_, i) => -0.47 + i * 0.002).filter((x) => vu(x, 1.45, cote) === 'black');
      expect(joint.length).toBeGreaterThan(0);
      for (let y = 0.56; y < 1.76; y += 0.04) expect(joint.some((x) => vu(x, y, cote) === 'black'), `y = ${y.toFixed(2)}`).toBe(true);
      expect([vu(-0.52, 1.45, cote), vu(-0.32, 1.45, cote)]).toEqual(['glass', 'glass']);
    }
  }, 60_000);

  it('le compartiment moteur reste sous le capot fermé, d’un bord à l’autre', () => {
    const rayon = new Raycaster();
    for (let x = 0.5; x < 1.79; x += 0.03) {
      for (let z = -0.69; z < 0.7; z += 0.03) {
        rayon.set(new Vector3(x, 1.4, z), new Vector3(0, -1, 0));
        expect(rayon.intersectObjects(pieces)[0]?.object.name, `${x.toFixed(2)}, ${z.toFixed(2)}`).toBe('capot_moteur/paint_capot');
      }
    }
  });

  it('de l’intérieur, aucune peinture de caisse : la garniture cache la tôle, du plancher au pavillon', () => {
    const rayon = new Raycaster();
    const vus = new Map<string, number>();
    let total = 0;
    for (const oeil of [new Vector3(-0.44, 1.5, -0.38), new Vector3(-0.8, 1.45, 0)]) {
      for (let i = 0; i < 48; i += 1) {
        for (let j = -7; j <= 9; j += 1) {
          const [a, h] = [(i / 48) * 2 * Math.PI, (j / 20) * Math.PI];
          rayon.set(oeil, new Vector3(Math.cos(h) * Math.cos(a), Math.sin(h), Math.cos(h) * Math.sin(a)));
          const touche = rayon.intersectObjects(pieces)[0]?.object.name ?? '';
          total += 1;
          if (/paint_(carrosserie|toit|capot)$/.test(touche)) vus.set(touche, (vus.get(touche) ?? 0) + 1);
        }
      }
    }
    expect(total).toBe(2 * 48 * 17);
    expect([...vus]).toEqual([]);
  }, 60_000);

  it('la découpe d’une tôle garde sa surface et tombe juste sur le plan', () => {
    const coin = (x: number, y: number) => ({ p: [x, y, 0], n: [0, 0, 1] });
    const morceaux = couper([[coin(0, 0), coin(2, 0), coin(0, 2)]], [[1, 0, 0, 0.5]]);
    const aire = (t: (typeof morceaux)[number]) => Math.abs((t[1].p[0]! - t[0].p[0]!) * (t[2].p[1]! - t[0].p[1]!) - (t[2].p[0]! - t[0].p[0]!) * (t[1].p[1]! - t[0].p[1]!)) / 2;
    expect(morceaux.reduce((somme, t) => somme + aire(t), 0)).toBeCloseTo(2, 9);
    for (const t of morceaux) expect(t.every(({ p }) => p[0]! >= 0.5 - 1e-9) || t.every(({ p }) => p[0]! <= 0.5 + 1e-9)).toBe(true);
  });
});
