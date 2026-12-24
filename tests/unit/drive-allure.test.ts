// L'allure réduite (`PILOT.allure`, src/drive/pilote.ts ; retour du 24 décembre 2026 : « réduire la vitesse à laquelle le
// véhicule avance pour mieux gérer les virages tout en gardant une impression de vitesse ») : le cadran, le moteur et les
// rapports vivent comme avant ; la voiture, elle, avance moins vite, donc ses pneus demandent moins en virage.

import { describe, expect, it } from 'vitest';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { VEHICLES, vehicleById } from '../../src/data/vehicles.ts';
import { vitesseLue, type DriveInput } from '../../src/drive/contrat.ts';
import { createPilot, performanceDe, performanceRoute, PILOT, vitesseCadran, vitesseVraie, type PilotWithProfile } from '../../src/drive/pilote.ts';
import { createRail } from '../../src/drive/rail.ts';

const DT = 1 / 60;
const GAZ: DriveInput = { auto: false, throttle: 1, brake: 0, lane: 0, steer: 0 };
const AUTO: DriveInput = { auto: true, throttle: 0, brake: 0, lane: 0 };
const droite = (longueur: number): MapRoute => ({
  format: 'pmb-carte', version: 1, id: 'droite', loop: false, length: longueur, step: 10,
  rail: Array.from({ length: longueur / 10 + 1 }, (_, i) => [i * 10, 0, 0]).flat(),
  sections: [{ from: 0, to: longueur, ground: 'sol', urban: false, lanes: 2, width: 10 }],
  chunks: [], starts: [], far: null,
});
const rail = createRail(droite(12_000));
const lire = (p: PilotWithProfile) => vitesseLue(p.motion) * 3.6;

/** Temps (s) et chemin (m) jusqu'à `kmh` au cadran, plein gaz, et le rapport engagé alors. */
function jusqua(p: PilotWithProfile, kind: 'car' | 'bike', kmh: number) {
  p.reset(0);
  let t = 0;
  while (lire(p) < kmh && t < 90) {
    p.step(DT, GAZ, kind);
    t += DT;
  }
  return { t, chemin: p.motion.s, rapport: p.train.gear };
}

describe('allure réduite', () => {
  it('le cadran et la vitesse vraie se répondent, toujours dans le même ordre ; presque égaux au pas, deux fois moindre à la référence', () => {
    for (const v of [0, 5, 20, 40, 80, 117]) expect(vitesseCadran(vitesseVraie(v, PILOT.allure), PILOT.allure)).toBeCloseTo(v, 6);
    expect(vitesseVraie(PILOT.allure, PILOT.allure)).toBeCloseTo(PILOT.allure / 2, 6);
    expect(vitesseVraie(5, PILOT.allure) / 5).toBeGreaterThan(0.9);
    for (let v = 1; v < 117; v += 1) expect(vitesseVraie(v + 1, PILOT.allure)).toBeGreaterThan(vitesseVraie(v, PILOT.allure));
    // Sans allure (Rodéo, banc) : le cadran dit vrai.
    expect(vitesseVraie(50)).toBe(50);
    expect(vitesseCadran(50)).toBe(50);
  });

  it.each(VEHICLES.map((v) => [v.id, v] as const))('%s : mêmes 0 à 100, mêmes rapports et même pointe au cadran, moins de chemin fait', (_, vehicule) => {
    const vrai = createPilot(rail, performanceDe(vehicule));
    const route = createPilot(rail, performanceRoute(vehicule));
    for (const kmh of [50, 100]) {
      const a = jusqua(vrai, vehicule.kind, kmh);
      const b = jusqua(route, vehicule.kind, kmh);
      expect(b.t / a.t, `${kmh} km/h`).toBeCloseTo(1, 1);
      expect(b.rapport).toBe(a.rapport);
      expect(b.chemin).toBeLessThan(0.95 * a.chemin);
    }
    for (const p of [vrai, route]) for (let t = 0; t < 40; t += DT) p.step(DT, GAZ, vehicule.kind);
    expect(lire(route) / lire(vrai)).toBeCloseTo(1, 1);
    expect(route.motion.speed).toBeCloseTo(vitesseVraie(vitesseLue(route.motion), PILOT.allure), 6);
    expect(vrai.motion.cadran).toBeCloseTo(vrai.motion.speed, 6);
  });

  it('le pilote automatique tient la vitesse des panneaux au cadran', () => {
    const concept = vehicleById('concept')!;
    const p = createPilot(rail, performanceRoute(concept));
    p.reset(0);
    for (let t = 0; t < 40; t += DT) p.step(DT, AUTO, concept.kind);
    const temoin = createPilot(rail, performanceDe(concept));
    temoin.reset(0);
    for (let t = 0; t < 40; t += DT) temoin.step(DT, AUTO, concept.kind);
    expect(lire(p) / lire(temoin)).toBeCloseTo(1, 1);
  });

  it('gaz lâchés, sans frein, la voiture ralentit franchement : 100 à 60 km/h au cadran en moins de 4 s', () => {
    const concept = vehicleById('concept')!;
    const p = createPilot(rail, performanceRoute(concept));
    jusqua(p, concept.kind, 100);
    let t = 0;
    while (lire(p) > 60 && t < 20) {
      p.step(DT, { ...GAZ, throttle: 0 }, concept.kind);
      t += DT;
    }
    expect(t).toBeGreaterThan(1);
    expect(t).toBeLessThan(4);
  });
});
