import { describe, expect, it } from 'vitest';
import type { DriveMotion, VehicleFrame } from '../../src/drive/contrat.ts';
import { createPose } from '../../src/drive/rail.ts';
import { bordDur, Etincelles } from '../../src/drive/scene/etincelles.ts';
import { validateRoute } from '../../src/data/maps.ts';
import { ATMOSPHERE_LAYER } from '../../src/render/layers.ts';

const cadre: VehicleFrame = { position: [1, 0, 0], kind: 'car', heading: 0, pitch: 0, roll: 0, halfWidth: 1, halfLength: 2, height: 1.6 };
const m: DriveMotion = { s: 0, speed: 25, offset: 0, accel: 0, roll: 0, dive: 0, braking: false, finished: false };

describe('étincelles au bord de la chaussée', () => {
  it('suit les travées du bon côté, ignore le talus, accepte le trottoir et le tunnel', () => {
    const raw = {
      format: 'pmb-carte',
      version: 1,
      id: 'essai',
      rail: [0, 0, 0, 4, 0, 0, 8, 0, 0, 12, 0, 0],
      step: 4,
      length: 12,
      loop: false,
      sections: [{ from: 0, to: 12, width: 7, lanes: 2, ground: 'sol', urban: false }],
      chunks: [],
      starts: [],
      far: null,
      glissieres: { pas: 4, cotes: [1, 2, 0] },
    };
    const route = validateRoute(raw, raw);
    expect(() => validateRoute({ ...raw, glissieres: { pas: 4, cotes: [1, 4] } }, raw)).toThrow(/glissieres/);
    const pose = createPose();
    for (const [i, cote] of [1, -1, 0].entries()) {
      pose.s = i * 4 + 1;
      expect(bordDur(route, pose, 1)).toBe(cote === 1);
      expect(bordDur(route, pose, -1)).toBe(cote === -1);
    }
    pose.urban = true;
    expect(bordDur(route, pose, 1)).toBe(true);
    pose.urban = false;
    pose.ground = 'tunnel';
    expect(bordDur(route, pose, -1)).toBe(true);
    expect(bordDur(route, pose, 0)).toBe(false);
  });

  for (const leger of [true, false]) {
    it(`gerbe bornée, pause, fin de contact et nouvelle course, mode léger ${leger}`, () => {
      const fx = new Etincelles(leger);
      const { geometry } = fx.mesh;
      expect(geometry.instanceCount).toBe(leger ? 24 : 72);
      expect(fx.mesh.layers.mask).toBe(1 << ATMOSPHERE_LAYER);
      fx.suivre(0.1, 1, { ...m, speed: 0 }, cadre);
      expect(fx.mesh.visible).toBe(false);
      for (const cote of [-1, 1]) {
        fx.suivre(1 / 60, cote, m, cadre);
        expect(fx.mesh.visible).toBe(true);
        const departs = geometry.getAttribute('depart');
        const vitesses = geometry.getAttribute('vitesse');
        expect(departs.getZ(0) * cote).toBeLessThan(-cadre.halfWidth);
        expect(vitesses.getX(0)).toBeLessThan(0);
        const copie = departs.array.slice();
        fx.suivre(0, -cote, m, cadre);
        fx.suivre(0.05, 0, m, cadre);
        expect(fx.mesh.visible).toBe(true);
        expect(departs.array).toEqual(copie);
        for (let i = 0; i < 4; i++) fx.suivre(0.1, 0, m, cadre);
        expect(fx.mesh.visible).toBe(false);
        for (let i = 0; i < 180; i++) fx.suivre(1 / 30, cote, m, cadre);
        expect(geometry.getAttribute('depart')).toBe(departs);
        fx.reset();
        expect(fx.mesh.visible).toBe(false);
        expect(vitesses.array.every((v) => v === 0)).toBe(true);
      }
      fx.dispose();
    });
  }
});
