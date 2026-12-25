// Lecteur par cycles (src/audio/engine/cycles.ts) : le régime demandé est tenu à l'explosion près, la
// charge et la retenue ne se mélangent qu'à mi-gaz, le rupteur coupe l'allumage, les pétarades attendent
// un lever de pied dans les tours, et une banque vide reste muette.

import { describe, expect, it } from 'vitest';
import { LecteurCycles, marquesCycles, type BanqueCycles } from '../../src/audio/engine/cycles.ts';

const FS = 24000;
const REGIMES = Array.from({ length: 160 }, (_, i) => 1000 + i * 35);

/** Banque d'essai : une impulsion au début de chaque cycle, positive en charge, négative en retenue ; un claquement plat. */
function banque(): BanqueCycles {
  const segments = [
    { couche: 'on' as const, marques: marquesCycles(4800, REGIMES, FS) },
    { couche: 'off' as const, marques: marquesCycles(0, [...REGIMES].reverse(), FS) },
  ];
  const [charge, retenue] = segments;
  const decalage = charge!.marques.at(-1)! + 4000;
  retenue!.marques = retenue!.marques.map((m) => m + decalage);
  const fin = Math.ceil(retenue!.marques.at(-1)!) + 4000;
  const son = new Float32Array(fin + 1000);
  segments.forEach(({ marques }, i) => {
    for (const m of marques) for (let k = -20; k <= 20; k += 1) son[Math.round(m) + k]! += (i ? -1 : 1) * Math.exp(-((k / 6) ** 2));
  });
  son.fill(0.5, fin, fin + 1000);
  return { son, segments, petards: [[fin, 1000]] };
}

/** Tirage reproductible. */
function tirage(graine = 7): () => number {
  let s = graine;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

type Reglages = { grosseur?: number; coupe?: boolean; petarades?: number };
function jouer(lecteur: LecteurCycles, duree: number, regime: (t: number) => number, gaz: number, { grosseur = 1, coupe = false, petarades = 0 }: Reglages = {}) {
  const moteur = new Float32Array(Math.round((duree * FS) / 128) * 128);
  const claquements = new Float32Array(moteur.length);
  for (let i = 0; i < moteur.length; i += 128) lecteur.rendre(moteur.subarray(i, i + 128), regime(i / FS), gaz, grosseur, coupe, claquements.subarray(i, i + 128), petarades);
  return { moteur, claquements };
}

/** Instants (s) des explosions : sommets au-dessus du seuil, au signe demandé. */
function explosions(son: Float32Array, signe = 1, seuil = 0.25): number[] {
  const t: number[] = [];
  for (let i = 1; i < son.length - 1; i += 1) {
    const v = son[i]! * signe;
    if (v > seuil && v >= son[i - 1]! * signe && v > son[i + 1]! * signe && i / FS - (t.at(-1) ?? -1) > 0.004) t.push(i / FS);
  }
  return t;
}
const nul = (son: Float32Array) => son.every((v) => Math.abs(v) < 1e-6);

describe('lecteur par cycles', () => {
  it('tient le régime demandé : une explosion tous les deux tours, sans trou ni doublon, à chaque saut', () => {
    for (const regime of [1500, 3000, 5200]) {
      const t = explosions(jouer(new LecteurCycles(banque(), FS, tirage()), 3, () => regime, 1).moteur);
      const pas = t.slice(1).map((v, i) => v - t[i]!);
      expect(t.length, `${regime} tr/min`).toBeGreaterThan((3 * regime) / 120 - 3);
      for (const p of pas) expect(Math.abs(p / (120 / regime) - 1), `${regime} tr/min`).toBeLessThan(0.03);
    }
  });

  it('suit une montée de régime sans marche', () => {
    const regime = (t: number) => 1500 + 1500 * t;
    const t = explosions(jouer(new LecteurCycles(banque(), FS, tirage()), 2.4, regime, 1).moteur);
    t.slice(1).forEach((v, i) => expect(Math.abs((v - t[i]!) / (120 / regime((v + t[i]!) / 2)) - 1)).toBeLessThan(0.04));
  });

  it('plein gaz : la charge seule ; lever de pied : la retenue seule', () => {
    const plein = jouer(new LecteurCycles(banque(), FS, tirage()), 1, () => 3000, 1).moteur;
    const leve = jouer(new LecteurCycles(banque(), FS, tirage()), 1, () => 3000, 0).moteur;
    expect(explosions(plein).length).toBeGreaterThan(20);
    expect(explosions(plein, -1, 0.02)).toEqual([]);
    expect(explosions(leve, -1).length).toBeGreaterThan(20);
    expect(explosions(leve, 1, 0.02)).toEqual([]);
  });

  it('un moteur plus gros garde le même nombre d’explosions', () => {
    const compte = (grosseur: number) => explosions(jouer(new LecteurCycles(banque(), FS, tirage()), 2, () => 3000, 1, { grosseur }).moteur).length;
    expect(Math.abs(compte(1.2) - compte(1))).toBeLessThanOrEqual(1);
  });

  it('au rupteur, l’allumage saute : la charge disparaît par à-coups', () => {
    const coupe = jouer(new LecteurCycles(banque(), FS, tirage()), 2, () => 5000, 1, { coupe: true }).moteur;
    const attendu = (2 * 5000) / 120;
    expect(explosions(coupe).length).toBeLessThan(attendu * 0.8);
    expect(explosions(coupe).length).toBeGreaterThan(attendu * 0.4);
  });

  it('pétarades : au lever de pied dans les tours, et là seulement ; elles s’éteignent', () => {
    const lecteur = new LecteurCycles(banque(), FS, tirage());
    expect(nul(jouer(lecteur, 1, () => 5800, 1, { petarades: 1 }).claquements)).toBe(true);
    expect(nul(jouer(lecteur, 1, (t) => 5800 - 2000 * t, 0, { petarades: 1 }).claquements)).toBe(false);
    jouer(lecteur, 4, () => 2500, 0, { petarades: 1 });
    expect(nul(jouer(lecteur, 2, () => 2500, 0, { petarades: 1 }).claquements)).toBe(true);
    const calme = new LecteurCycles(banque(), FS, tirage());
    jouer(calme, 1, () => 1800, 1, { petarades: 1 });
    expect(nul(jouer(calme, 1, () => 1700, 0, { petarades: 1 }).claquements)).toBe(true);
    const origine = new LecteurCycles(banque(), FS, tirage());
    jouer(origine, 1, () => 5800, 1);
    expect(nul(jouer(origine, 1, () => 5000, 0).claquements)).toBe(true);
  });

  it('banque vide : silence', () => {
    const { moteur, claquements } = jouer(new LecteurCycles({ son: new Float32Array(10), segments: [] }, FS, tirage()), 0.5, () => 3000, 1, { petarades: 1 });
    expect(nul(moteur) && nul(claquements)).toBe(true);
  });
});
