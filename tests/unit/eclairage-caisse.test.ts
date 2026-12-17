import { MeshStandardMaterial, ShaderLib, type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import { createNightUniforms, createRoleMaterials } from '../../src/drive/scene/materiaux.ts';
import { eclairerCaisse } from '../../src/drive/scene/eclairageCaisse.ts';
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
