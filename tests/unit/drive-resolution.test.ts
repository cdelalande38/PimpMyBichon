// Netteté de la sortie selon la cadence (src/drive/scene/resolution.ts).

import { describe, expect, it } from 'vitest';
import { RESOLUTION, ResolutionAuto } from '../../src/drive/scene/resolution.ts';

/** Roule `secondes` ; `cadence(dpr)` : ce que le téléphone tient à ce pixel ratio. Rend les pixel ratios pris. */
function rouler(cadence: (dpr: number) => number, secondes: number, depart = 2): number[] {
  const auto = new ResolutionAuto();
  const pris = [depart];
  for (let t = 0; t < secondes; ) {
    const dpr = pris.at(-1)!;
    const delta = 1 / cadence(dpr);
    const suite = auto.suivre(delta, dpr);
    if (suite !== null) pris.push(suite);
    t += delta;
  }
  return pris;
}

describe('netteté de la sortie', () => {
  it('ne touche à rien quand le téléphone tient 60 i/s', () => {
    expect(rouler(() => 60, 60)).toEqual([2]);
    expect(rouler(() => 120, 60)).toEqual([2]);
  });

  it('descend cran par cran et s’arrête dès que la cadence est là', () => {
    // Un téléphone limité par ses pixels : 40 i/s à 2, 55 à 1,7, 76 (bridé à 60) à 1,45.
    expect(rouler((dpr) => Math.min(60, (40 * 4) / (dpr * dpr)), 60)).toEqual([2, 1.7]);
    expect(rouler((dpr) => Math.min(60, (30 * 4) / (dpr * dpr)), 60)).toEqual([2, 1.7, 1.45]);
  });

  it('ne passe jamais sous 1', () => {
    expect(rouler((dpr) => 25 - 4 * dpr, 60).at(-1)).toBeGreaterThanOrEqual(1);
    expect(rouler(() => 40, 60, 1)).toEqual([1]);
  });

  it('rend la netteté quand un cran ne change rien (écran bridé à 30 i/s), et cesse d’essayer', () => {
    expect(rouler(() => 30, 600)).toEqual([2, 1.7, 2, 1.7, 2]);
  });

  it('ne perd rien pour un à-coup de chargement isolé', () => {
    const auto = new ResolutionAuto();
    for (let i = 0; i < 20 * RESOLUTION.releve; i += 1) expect(auto.suivre(i % (2 * RESOLUTION.releve) === 5 ? 0.24 : 1 / 60, 2)).toBeNull();
  });

  it('ne compte pas une pause', () => {
    const auto = new ResolutionAuto();
    for (let i = 0; i < RESOLUTION.releve - 1; i += 1) expect(auto.suivre(1 / 30, 2)).toBeNull();
    expect(auto.suivre(5, 2)).toBeNull();
    for (let i = 0; i < 2 * RESOLUTION.releve - 1; i += 1) expect(auto.suivre(1 / 30, 2)).toBeNull();
    expect(auto.suivre(1 / 30, 2)).toBe(1.7);
  });
});
