import { Group, Mesh, MeshStandardMaterial, ShaderLib, type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import { createNightUniforms, createRoleMaterials } from '../../src/drive/scene/materiaux.ts';
import { eclairerCaisse, ombrerAccessoires } from '../../src/drive/scene/eclairageCaisse.ts';
import { createPaintMaterial } from '../../src/render/paint.ts';
import { gouttes } from '../../src/render/gouttes.ts';

function compiler(m: MeshStandardMaterial, modele = ShaderLib.physical) {
  const shader = { ...modele, uniforms: {} } as WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, undefined as never);
  return shader;
}

describe('éclairage des véhicules en piste', () => {
  it('partage la carte du sol, suit le soleil et conserve peinture, gouttes et lumières ponctuelles', () => {
    const u = createNightUniforms();
    const roles = createRoleMaterials(u);
    const route = compiler(roles.get('chaussee')!, ShaderLib.standard);
    const peinture = createPaintMaterial();
    gouttes(peinture, u.pmbRain);
    eclairerCaisse(peinture, u, false);
    const shader = compiler(peinture);
    for (const nom of ['pmbSunMatrix', 'pmbSunMap', 'pmbSunOn', 'pmbNeons', 'pmbNeonColors', 'pmbNeonW']) {
      expect(shader.uniforms[nom]).toBeDefined();
      expect(shader.uniforms[nom]).toBe(route.uniforms[nom]);
    }
    const code = shader.fragmentShader;
    expect(code).toContain('directLight.color *= pmbSoleilCaisse;');
    expect(code).toContain('getPointLightInfo(');
    expect(code).toContain('pmbCandyColor');
    expect(code).toContain('pmbPerle');
    expect(shader.uniforms.pmbEauCaisse).toBe(u.pmbRain);
    u.pmbSunOn.value = 1;
    expect(shader.uniforms.pmbSunOn?.value).toBe(1);
    expect(compiler(createPaintMaterial()).uniforms.pmbSunMap).toBeUndefined();
    for (const m of roles.values()) m.dispose();
    peinture.dispose();
  });

  it('isole le caoutchouc du garage et du second pilote, puis libère la copie commune aux pneus', () => {
    const pneu = new MeshStandardMaterial();
    pneu.name = 'rubber.001';
    const feu = new MeshStandardMaterial();
    feu.name = 'tail';
    const racine = new Group();
    const a = new Mesh(undefined, pneu), b = new Mesh(undefined, pneu), optique = new Mesh(undefined, feu);
    racine.add(a, b, optique);
    const u = createNightUniforms();
    const enlever = ombrerAccessoires(racine, u);
    expect(a.material).not.toBe(pneu);
    expect(a.material).toBe(b.material);
    expect(optique.material).toBe(feu);
    expect(compiler(a.material, ShaderLib.standard).uniforms.pmbSunMap).toBe(u.pmbSunMap);
    expect(compiler(pneu, ShaderLib.standard).uniforms.pmbSunMap).toBeUndefined();
    const autre = new Mesh(undefined, pneu);
    const liberer = ombrerAccessoires(autre, createNightUniforms());
    expect(autre.material).not.toBe(a.material);
    let libere = 0;
    a.material.addEventListener('dispose', () => libere++);
    enlever();
    expect(libere).toBe(1);
    expect(a.material).toBe(pneu);
    expect(b.material).toBe(pneu);
    liberer();
  });

  it('sépare le profil économique et le verre du programme de peinture', () => {
    const u = createNightUniforms();
    const eco = createPaintMaterial();
    const vitre = new MeshStandardMaterial();
    const standard = createPaintMaterial();
    eclairerCaisse(eco, u, true);
    eclairerCaisse(standard, u, false);
    eclairerCaisse(vitre, u, false);
    expect(eco.customProgramCacheKey()).not.toBe(standard.customProgramCacheKey());
    expect(vitre.customProgramCacheKey()).not.toBe(standard.customProgramCacheKey());
    const simple = compiler(eco);
    expect(simple.fragmentShader).toContain('#define PMB_OMBRE_ECO');
    expect(simple.uniforms.pmbNeons).toBeUndefined();
    expect(simple.uniforms.pmbSunMap).toBe(u.pmbSunMap);
    const verre = compiler(vitre, ShaderLib.standard);
    expect(verre.uniforms.pmbNeons).toBe(u.pmbNeons);
    expect(verre.fragmentShader).toContain('smoothstep(0.08, 0.28, opacity)');
    for (const m of [eco, standard, vitre]) m.dispose();
  });
});
