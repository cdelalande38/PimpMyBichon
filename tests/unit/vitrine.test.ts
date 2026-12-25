// Lot vitrine : reflets de la peinture à leur place dans la pièce, genou des chromes, nappes et panneaux
// de couleur vus de la sonde seule, tache d'appui des pneus.

import { BoxGeometry, Group, Mesh, MeshStandardMaterial, ShaderLib, type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ambiance } from '../../src/data/ambiances.ts';
import { finish } from '../../src/data/finishes.ts';
import { GARAGE } from '../../src/data/garage.ts';
import { patchSurfaceShader } from '../../src/render/floor.ts';
import { CAMERA_LAYERS, PROBE_LAYERS } from '../../src/render/layers.ts';
import { shoulder, softenMetal } from '../../src/render/metal.ts';
import { applyPaint, createPaintMaterial, paintWitnesses, patchPaintShader, setRoom } from '../../src/render/paint.ts';
import { createGarage } from '../../src/scene/garage/build.ts';
import { eclairageMur } from '../../src/scene/garage/eclairage.ts';

const ROOM = { min: [-4, 0, -3], max: [4, 3, 3], probe: [0, 0.7, 0] } as const;

describe('reflets à leur place dans la pièce', () => {
  it('le rayon est corrigé avant chaque lecture de la sonde, au garage seulement', () => {
    const shader = { vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader };
    patchPaintShader(shader);
    const correction = shader.fragmentShader.indexOf('reflectVec = pmbRoomDirection( reflectVec );');
    expect(correction).toBeGreaterThan(shader.fragmentShader.indexOf('vec3 pmbRoomDirection('));
    expect(shader.fragmentShader.indexOf('envMapRotation * reflectVec')).toBeGreaterThan(correction);
    // La couche colorée lit une lumière pâlie, le vernis garde davantage les couleurs du lieu.
    const lu = shader.fragmentShader.indexOf('#include <lights_fragment_maps>');
    expect(shader.fragmentShader.indexOf('radiance = mix( vec3( dot( radiance')).toBeGreaterThan(lu);
    expect(shader.fragmentShader.indexOf('clearcoatRadiance = mix(')).toBeGreaterThan(lu);
    // Un chrome coloré reçoit plus de lumière qu'un chrome nu, un mat non.
    expect(shader.fragmentShader).toContain('float pmbVifNu = pmbVif * metalnessFactor;');
    expect(shader.fragmentShader).toContain('pmbGain = mix( min( pmbGain, 1.2 ), 1.3 * pmbGain, pmbVifNu );');
    // Sans `setRoom` (sortie de nuit), aucune variante de programme : ni define, ni calcul.
    expect(createPaintMaterial().defines).not.toHaveProperty('PMB_ROOM');
  });

  it('setRoom pose les bornes, garde les autres defines, et le témoin prépare la même variante', () => {
    const paint = createPaintMaterial();
    const before = { ...paint.defines };
    setRoom(paint, ROOM, 1.4);
    expect(paint.defines).toEqual({ ...before, PMB_ROOM: '' });
    const uniforms = paint.userData.pmbPaint as Record<string, { value: { toArray: () => number[] } }>;
    expect(uniforms.pmbRoomMin!.value.toArray()).toEqual(ROOM.min);
    expect(uniforms.pmbRoomMax!.value.toArray()).toEqual(ROOM.max);
    expect(uniforms.pmbRoomTall!.value).toBe(1.4);
    // Peindre ensuite n'y touche pas.
    applyPaint(paint, '#ff0000', finish('candy'));
    expect(paint.defines).toHaveProperty('PMB_ROOM');
    const root = new Group().add(new Mesh(new BoxGeometry(), paint));
    const witnesses = paintWitnesses(root, [paint]);
    expect(witnesses.materials.length).toBeGreaterThan(0);
    for (const material of witnesses.materials) expect(material.defines).toHaveProperty('PMB_ROOM');
    witnesses.dispose();
  });
});

describe('genou des chromes', () => {
  /** La courbe du nuanceur, relue en nombre : le canal le plus fort en entrée et en sortie. */
  const curve = (from: number, room: number, peak: number) => {
    const over = Math.max(0, peak - from);
    return peak - over + over / (1 + over / room);
  };

  it('inchangé sous le seuil, croissant, borné : une rampe reste blanche sans noyer la pièce', () => {
    expect(shoulder(0.6, 1.1)).toContain('pmbPeak - pmbOver + pmbOver / ( 1.0 + pmbOver / 1.10 )');
    expect(curve(0.6, 1.1, 0.5)).toBe(0.5);
    expect(curve(0.6, 1.1, 2)).toBeGreaterThan(curve(0.6, 1.1, 1.2));
    expect(curve(0.6, 1.1, 30)).toBeLessThan(1.7);
  });

  it('se pose sur le nuanceur de three installé', () => {
    const material = new MeshStandardMaterial();
    softenMetal(material);
    const shader = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
    material.onBeforeCompile(shader as WebGLProgramParametersWithUniforms, null as never);
    expect(shader.fragmentShader.indexOf('pmbOver')).toBeLessThan(shader.fragmentShader.indexOf('#include <opaque_fragment>'));
    expect(shader.fragmentShader).toMatch(/#include <lights_fragment_maps>\s*#if defined\( RE_IndirectSpecular \)\s*radiance = mix\(/);
    expect(material.customProgramCacheKey()).toBe('pmb-metal-2');
  });
});

describe('carrelage', () => {
  it('chaque carreau dévie et dose son reflet, et le point des lampes ponctuelles est retiré', () => {
    const shader = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
    patchSurfaceShader(shader);
    const at = (text: string) => shader.fragmentShader.indexOf(text);
    expect(at('pmbUv += ( pmbCarreau.xy')).toBeGreaterThan(at('#ifdef PMB_REFLECTION'));
    expect(at('texture2D( pmbReflection,')).toBeGreaterThan(at('pmbUv += ( pmbCarreau.xy'));
    // Au sol seulement : le plafond partage ce nuanceur et garde ses lueurs.
    expect(at('if ( vPmbWorld.y < 1.0 ) outgoingLight -= reflectedLight.directSpecular;')).toBeGreaterThan(at('vec3 outgoingLight ='));
  });
});

describe('ce que la caisse reflète', () => {
  it('nappes et panneaux de couleur : vus de la sonde, jamais de la caméra', () => {
    // Les textures du garage se dessinent au canvas : sans DOM, elles restent vides.
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => null }) });
    const garage = createGarage(GARAGE);
    garage.update(ambiance('bichon'));
    for (const name of ['garage_halos_sonde', 'garage_rampes']) {
      const mesh = garage.root.getObjectByName(name) as Mesh;
      expect(mesh, name).toBeDefined();
      expect(PROBE_LAYERS.some((layer) => mesh.layers.isEnabled(layer)), name).toBe(true);
      expect([0, ...CAMERA_LAYERS].some((layer) => mesh.layers.isEnabled(layer)), name).toBe(false);
    }
    garage.dispose();
    vi.unstubAllGlobals();
  });

  it('un halo de sonde n’éclaire pas le mur peint où il est posé', () => {
    const lumiere = (halos: typeof GARAGE.halos) => {
      const mur = eclairageMur('-x', { ...GARAGE, halos }, []);
      mur.update(ambiance('bichon'));
      return mur.texture.image.data;
    };
    expect(GARAGE.halos.some((halo) => halo.probeOnly && halo.facing === '-x')).toBe(true);
    expect(lumiere(GARAGE.halos)).toEqual(lumiere(GARAGE.halos.filter((halo) => !halo.probeOnly)));
  });

  it('la signature du lieu : bleu-violet vers le nez, rouge vers la poupe', () => {
    for (const side of GARAGE.halos.filter((halo) => halo.probeOnly)) {
      if (side.color === 'left') expect(side.at[0]).toBeLessThan(0);
      if (side.color === 'right') expect(side.at[0]).toBeGreaterThan(0);
    }
  });
});
