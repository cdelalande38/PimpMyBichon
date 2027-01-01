import { describe, expect, it } from 'vitest';
import { articleParId } from '../../src/data/boutique.ts';
import { CIBLE, NIVEAUX_BOOST, niveauBoost, partBoost, seulBoost } from '../../src/data/boost.ts';
import { boiteDuVehicule } from '../../src/data/boites.ts';
import { seuilsDe } from '../../src/data/courses.ts';
import { articlePrep, computePrep, slotsFor } from '../../src/data/enginePrep.ts';
import { familleOf } from '../../src/data/moteurs.ts';
import { cleNiveau, niveauxDe } from '../../src/data/optimisation.ts';
import type { VehicleManifest } from '../../src/data/vehicleTypes.ts';
import { VEHICLES } from '../../src/data/vehicles.ts';
import { essaiDepart } from '../../src/drive/banc.ts';
import { performanceDe } from '../../src/drive/pilote.ts';

const au = (niveau: number, plus: Record<string, string> = {}) => ({ parts: { ...(niveau ? { boost: `n${niveau}` } : {}), ...plus } });
/** Toute la fiche et tout l'établi, sans le nitro. */
const complete = (v: VehicleManifest) => ({
  ...Object.fromEntries(slotsFor(v.engine).filter((s) => s.effect === 'ratio').map((s) => [s.id, s.options.at(-1)!.id])),
  ...Object.fromEntries((familleOf(v)?.pieces ?? []).flatMap((p) => (niveauxDe(p).at(-1) ? [[cleNiveau(p.id), niveauxDe(p).at(-1)!.id]] : []))),
});
const plusRapide = VEHICLES.reduce((a, b) => (b.performance!.topKmh! > a.performance!.topKmh! ? b : a));
const chParKg = (v: VehicleManifest, build?: ReturnType<typeof au>) => { const p = performanceDe(v, build); return p.power / p.mass; };

describe('booster', () => {
  it('vise le véhicule le plus rapide du catalogue, qui n’y gagne rien', () => {
    const p = performanceDe(plusRapide);
    expect([p.power / p.mass, p.topKmh, p.grip]).toEqual([expect.closeTo(CIBLE.chParKg, 3), CIBLE.topKmh, CIBLE.grip]);
    expect(boiteDuVehicule(plusRapide)).toMatchObject({ dureePassage: CIBLE.dureePassage, souplesse: CIBLE.souplesse });
    expect(chParKg(plusRapide, au(0, complete(plusRapide))) / chParKg(plusRapide)).toBeCloseTo(CIBLE.preparation, 1);
    expect(performanceDe(plusRapide, au(5))).toEqual(p);
  });

  it.each(VEHICLES.map((v) => [v.id, v] as const))('%s : chaque niveau fait mieux, le dernier vaut le plus rapide', (_, v) => {
    const cent = (n: number, plus = {}) => essaiDepart(v, au(n, plus), false)!;
    const temps = [0, 1, 2, 3, 4, 5].map((n) => cent(n).kilometre!);
    for (let n = 1; n <= 5; n += 1) expect(temps[n]!).toBeLessThanOrEqual(temps[n - 1]! + 0.15);
    const reference = essaiDepart(plusRapide, undefined, false)!.kilometre!;
    expect(temps[5]! / reference).toBeLessThan(1.03);
    expect(temps[5]! / reference).toBeGreaterThan(0.9);
    // À préparation égale, l'écart ne se rouvre pas.
    const prepare = cent(5, complete(v)).kilometre! / essaiDepart(plusRapide, au(0, complete(plusRapide)), false)!.kilometre!;
    expect(Math.abs(prepare - 1)).toBeLessThan(0.08);
    expect(performanceDe(v, au(5)).topKmh).toBeGreaterThanOrEqual(CIBLE.topKmh * 0.94);
  });

  it('laisse le véhicule de série intact, et un niveau inconnu aussi', () => {
    for (const v of VEHICLES) {
      expect(performanceDe(v, { parts: { boost: 'n9' } })).toEqual(performanceDe(v));
      expect(computePrep(v, au(0))!.prepared).toBe(computePrep(v, undefined)!.origin);
    }
    expect([niveauBoost(undefined), niveauBoost(au(3)), partBoost(au(5))]).toEqual([0, 3, 1]);
    expect(seulBoost(au(2, { reprog: 'stage1' }))).toEqual(au(2));
    expect(seulBoost(au(0, { reprog: 'stage1' }))).toBeUndefined();
  });

  it('vend chaque niveau une fois pour tous les véhicules, de plus en plus cher', () => {
    const prix = NIVEAUX_BOOST.map((n) => articleParId(articlePrep('boost', n.id))?.prix);
    expect(prix).toEqual(NIVEAUX_BOOST.map((n) => n.prix));
    expect([...prix].sort((a, b) => a! - b!)).toEqual(prix);
  });

  it('resserre les médailles avec le niveau, sans jamais dépasser le meilleur du catalogue', () => {
    const or = (v: string, part: number, format: 'tour1' | 'rodeo', depart: string) => seuilsDe('monaco-ville', depart, format, v, 'sec', part)!.or;
    expect(or('cox', 0.4, 'tour1', 'port')).toBeLessThan(or('cox', 0.2, 'tour1', 'port'));
    expect(or('cox', 1, 'tour1', 'port')).toBeCloseTo(Math.min(...VEHICLES.map((v) => or(v.id, 0, 'tour1', 'port'))), 3);
    expect(or('sportive', 1, 'tour1', 'port')).toBeCloseTo(or('sportive', 0, 'tour1', 'port'), 0);
  });
});
