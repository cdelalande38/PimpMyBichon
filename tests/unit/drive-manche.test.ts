// Le manche virtuel de la sortie (src/ui/drive/manche.ts) : zone morte, progressif, signes, bornes.
import { describe, expect, it } from 'vitest';
import { axeManche, baseSuivie, boutonManche, directionSouris, driftAuManche, ecartManche, lireManche, lireManettePhysique, MANCHE, MANCHE_DRIFT } from '../../src/ui/drive/manche.ts';

const R = MANCHE.rayon;

describe('manche virtuel', () => {
  it('zone morte au centre : ni gaz, ni frein, ni placement', () => {
    expect(lireManche(0, 0)).toEqual({ throttle: 0, brake: 0, steer: 0 });
    const d = R * MANCHE.morte * 0.9;
    expect(lireManche(d, -d)).toEqual({ throttle: 0, brake: 0, steer: 0 });
  });

  it('vers le haut le gaz, vers le bas le frein, progressifs jusqu’à 1 au bord', () => {
    const half = lireManche(0, -R * 0.6);
    expect(half.throttle).toBeGreaterThan(0.4);
    expect(half.throttle).toBeLessThan(0.6);
    expect(half.brake).toBe(0);
    expect(lireManche(0, -R).throttle).toBe(1);
    expect(lireManche(0, -R * 3).throttle).toBe(1);
    const down = lireManche(0, R);
    expect(down).toEqual({ throttle: 0, brake: 1, steer: 0 });
    // Plus on pousse, plus ça tire : monotone.
    let last = -1;
    for (let k = 0; k <= 1.001; k += 0.05) {
      const t = lireManche(0, -R * k).throttle;
      expect(t).toBeGreaterThanOrEqual(last);
      last = t;
    }
  });

  it('sur les côtés le placement : gauche négatif, droite positif ; en diagonale, les deux', () => {
    expect(lireManche(-R, 0).steer).toBe(-1);
    expect(lireManche(R, 0).steer).toBe(1);
    const diag = lireManche(R * 0.6, -R * 0.6);
    expect(diag.steer).toBeGreaterThan(0.3);
    expect(diag.throttle).toBeGreaterThan(0.3);
    expect(diag.brake).toBe(0);
  });

  it('garde le même braquage et les mêmes gaz quand le pouce sort du cercle en diagonale', () => {
    for (const cote of [-1,1]) {
      const x = 25*cote;
      const horizontal = lireManche(x,0).steer;
      expect(boutonManche(x,-56)).toEqual(boutonManche(x,-140));
      expect(horizontal*cote).toBeGreaterThan(0.25);
      expect(horizontal*cote).toBeLessThan(0.4);
      for (const y of [-56,-85,-140]) {
        expect(lireManche(x,y)).toEqual({throttle:1,brake:0,steer:horizontal});
        expect(lireManche(x,-y)).toEqual({throttle:0,brake:1,steer:horizontal});
      }
      expect(lireManche(56*cote,-56).throttle).toBe(1);
    }
  });

  it('au format Drift en portrait : poussé plus haut que Gaz, il tient DRIFT, plein gaz et direction gardés', () => {
    // Gaz à fond, au bord du cercle et un peu au-delà : pas encore.
    expect(driftAuManche(-R * 1.3, false)).toBe(false);
    const haut = -R * MANCHE_DRIFT.prend;
    expect(driftAuManche(haut, false)).toBe(true);
    expect(lireManche(R * 0.6, haut)).toMatchObject({ throttle: 1, brake: 0, steer: lireManche(R * 0.6, 0).steer });
    // Tenu, il pardonne au pouce qui redescend un peu ; pas plus.
    expect(driftAuManche(-R * 1.4, true)).toBe(true);
    expect(driftAuManche(-R * 1.2, true)).toBe(false);
    expect(driftAuManche(R * 3, true)).toBe(false);
  });

  it('un pouce parti loin entraîne la base : revenir de l’autre côté répond tout de suite', () => {
    expect(baseSuivie(150, 100)).toBe(150);
    const base = baseSuivie(200, 40);
    expect(base).toBeCloseTo(40 + R * 1.25, 6);
    expect(lireManche(40 - base, 0).steer).toBe(-1);
    // 70 px dans l'autre sens : le manche est revenu au centre (il restait à fond à gauche avant le 25 décembre 2026).
    expect(lireManche(110 - base, 0).steer).toBe(0);
  });

  it('posé près du bord de l’écran : à fond au bord ; ailleurs, la course entière', () => {
    expect(ecartManche(-R, 200)).toBe(-R);
    expect(lireManche(ecartManche(-30, 38), 0).steer).toBeLessThan(-0.9);
    expect(lireManche(ecartManche(-20, 22), 0).steer).toBe(-1);
    expect(lireManche(ecartManche(-3, 22), 0).steer).toBe(0);
  });

  it('le bouton reste dans le rayon ; valeurs folles ramenées à zéro', () => {
    const [x, y] = boutonManche(300, 400, R);
    expect(Math.hypot(x, y)).toBeCloseTo(R, 6);
    expect(boutonManche(10, -5, R)).toEqual([10, -5]);
    expect(lireManche(Number.NaN, Number.POSITIVE_INFINITY)).toEqual({ throttle: 0, brake: 0, steer: 0 });
    expect(axeManche(Number.NaN)).toBe(0);
    expect(axeManche(5)).toBe(1);
    expect(axeManche(-5)).toBe(-1);
  });
});

describe('manette physique (disposition standard)', () => {
  const pad = (axes: number[], buttons: Record<number, number>) => ({
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ value: buttons[i] ?? 0, pressed: (buttons[i] ?? 0) > 0.5 })),
  });
  const out = { throttle: 0, brake: 0, steer: 0, nos: false, rapport: false, drift: false };

  it('gâchette droite le gaz, gauche le frein, manche gauche le placement, bouton du bas le NOS', () => {
    expect(lireManettePhysique(pad([0.05, 0], {}), out)).toEqual({ throttle: 0, brake: 0, steer: 0, nos: false, rapport: false, drift: false });
    expect(lireManettePhysique(pad([-1, 0], { 7: 0.6, 0: 1 }), out)).toEqual({ throttle: 0.6, brake: 0, steer: -1, nos: true, rapport: false, drift: false });
    expect(lireManettePhysique(pad([1, 0], { 6: 1 }), out)).toEqual({ throttle: 0, brake: 1, steer: 1, nos: false, rapport: false, drift: false });
    expect(lireManettePhysique(pad([], { 5: 1 }), out)).toMatchObject({ nos: false, rapport: true });
    expect(lireManettePhysique(pad([], { 1: 1 }), out)).toMatchObject({ nos: false, drift: true });
    expect(lireManettePhysique({ axes: [], buttons: [] }, out)).toEqual({ throttle: 0, brake: 0, steer: 0, nos: false, rapport: false, drift: false });
  });
});

it('à la souris, neutre large, sans seuil de changement de file', () => {
  for (const sens of [-1, 1]) {
    expect(directionSouris(36 * sens)).toBe(0);
    expect(directionSouris(44 * sens) * sens).toBeCloseTo(0.039, 3);
    expect(directionSouris(90 * sens) * sens).toBeLessThan(0.27);
    expect(directionSouris(180 * sens) * sens).toBeGreaterThan(0.5);
    expect(directionSouris(240 * sens)).toBe(sens);
  }
});
