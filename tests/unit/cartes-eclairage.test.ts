import { describe, expect, it } from 'vitest';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Mesh } from 'three';
import { Assembleur, ecrireGlb } from '../../tools/maps/maillage.mjs';
import { raccorderNormales, eclairerAbords } from '../../tools/maps/eclairage.mjs';
import { lumiereMarquises } from '../../src/drive/scene/oceanDrive.ts';
import { createNightUniforms, createRoleMaterials } from '../../src/drive/scene/materiaux.ts';
import type { Promenade } from '../../src/data/mapTypes.ts';

function pan(pente: number, y = 0) {
  const m = new Assembleur();
  m.tri(m.sommet(0,y,0), m.sommet(0,y,1), m.sommet(1,y+pente,0));
  return m;
}

describe('éclairage aux raccords de carte', () => {
  it('partage la normale à la fermeture de la boucle, sans toucher au tablier supérieur ni aux positions', () => {
    const a = pan(0), b = pan(0.5), pont = pan(0,6);
    const avant = b.pos.slice();
    raccorderNormales([a,pont,b].map(m => new Map([['chaussee',m]])), true);
    expect(a.normales().slice(0,6)).toEqual(b.normales().slice(0,6));
    expect(a.normales()[0]).toBeLessThan(0);
    expect(Math.hypot(...a.normales().slice(0,3))).toBeCloseTo(1);
    expect(pont.normales()[0]).toBe(0);
    expect(b.pos).toEqual(avant);
  });

  it('la face retournée du talus ne noircit plus la face visible', () => {
    const a = pan(0.3);
    a.tri(0,2,1);
    raccorderNormales([new Map([['terrain',a]])],false);
    expect(a.normales()[0]).toBeCloseTo(pan(0.3).normales()[0]!);
    expect(a.normales()[1]).toBeGreaterThan(0);
  });

  it('éclaire le trottoir du tronçon voisin sans traverser un tunnel, jusque dans le GLB lu par le jeu', async () => {
    const mur = new Assembleur();
    mur.quad(mur.sommet(0,-0.4,-3),mur.sommet(0,-0.4,3),mur.sommet(0,10,3),mur.sommet(0,10,-3));
    const a = pan(0), b = pan(0);
    b.sommet(8,0,1);
    b.sommet(0,-5,1);
    const lots: Parameters<typeof eclairerAbords>[0] = [
      new Map([['mur',mur],['accotement',a]]),
      new Map([['terrain',b]]),
    ];
    eclairerAbords(lots,[0,0]);
    expect(a.rebond).toEqual(b.rebond!.slice(0,12));
    expect(a.rebond![3]).toBe(255);
    expect(a.rebond![11]).toBeLessThan(a.rebond![3]!);
    expect(a.rebond!.slice(0,3).some(c => c>100)).toBe(true);
    expect(b.rebond!.slice(12)).toEqual(new Uint8Array(8));
    const glb = ecrireGlb('essai',lots[1]!,[2,0,1]);
    const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(glb.bytes).buffer,'');
    const mesh = gltf.scene.getObjectByName('fusion_terrain');
    if (!(mesh instanceof Mesh)) throw Error('Terrain absent');
    const attribut = mesh.geometry.getAttribute('_pmbrebond');
    expect(attribut.normalized).toBe(true);
    expect(attribut.getW(0)).toBe(1);
    expect(attribut.array).toEqual(b.rebond);
    mesh.geometry.dispose();
    mesh.material.dispose();
  });

  it('réserve la lecture des couleurs aux deux matières qui les portent', () => {
    for (const active of [false,true]) {
      const roles = createRoleMaterials(createNightUniforms(),active);
      for (const [role,m] of roles) {
        expect('PMB_REBOND' in (m.defines ?? {})).toBe(active && ['accotement','terrain'].includes(role));
        m.dispose();
      }
    }
  });

  it('conserve position et couleur des néons si une limite passe au milieu des hôtels', () => {
    const parc: Promenade = {debut:0,fin:100,repere:10,origine:[1,3,7],direction:[0,-1],hotels:[[10,-10,15],[30,-10,16]]};
    const a = lumiereMarquises(parc,0,30);
    const b = lumiereMarquises(parc,30,100);
    expect([...a,...b]).toEqual(lumiereMarquises(parc,0,100));
    expect(a).toHaveLength(6);
    expect(b).toHaveLength(6);
    expect(a[0]).toBeCloseTo(-6.05);
    expect(a[2]).toBe(7);
    expect(b[2]).toBe(-13);
    expect(a[4]).toBeGreaterThan(a[3]!);
    expect(b[3]).toBeGreaterThan(b[4]!);
  });
});
