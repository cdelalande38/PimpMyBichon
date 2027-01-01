import { describe, expect, it } from 'vitest';
import type { DataTexture, WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three';
import { DecorKit } from '../../src/drive/scene/decor.ts';
import { createNightUniforms } from '../../src/drive/scene/materiaux.ts';

describe('brume au sol', () => {
  it('le relief lointain reçoit la même brume que le décor, avec tous ses réglages', () => {
    const uniforms = createNightUniforms();
    const kit = new DecorKit(uniforms, 600);
    const shader = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <opaque_fragment>' } as unknown as WebGLProgramParametersWithUniforms;
    kit.farMaterial.onBeforeCompile(shader, {} as WebGLRenderer);
    expect(shader.fragmentShader).toContain('vec4 nappe = pmbBrume(');
    // Un réglage déclaré mais pas fourni vaudrait 0 sans rien dire.
    const declares = [...shader.fragmentShader.matchAll(/uniform \w+ (pmb\w+);/g)].map((m) => m[1]!);
    expect(declares).toContain('pmbMistBase');
    for (const nom of declares) expect(shader.uniforms[nom], nom).toBe(uniforms[nom as keyof typeof uniforms]);
    kit.dispose();
  });

  it('les bancs se raccordent bord à bord et ne sont pas un aplat', () => {
    const { data, width: n } = (createNightUniforms().pmbBancs.value as DataTexture).image as { data: Uint8Array; width: number };
    for (let k = 0; k < n; k += 1) {
      expect(Math.abs(data[k * n]! - data[k * n + n - 1]!)).toBeLessThan(20);
      expect(Math.abs(data[k]! - data[(n - 1) * n + k]!)).toBeLessThan(20);
    }
    expect(Math.max(...data) - Math.min(...data)).toBeGreaterThan(120);
  });
});
