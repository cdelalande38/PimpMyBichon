// La direction à la main, retour du 23 décembre 2026 : « le joystick pour les virages ne permet pas de contrôler la voiture
// efficacement dans les virages, elle tourne pas assez même en braquant à fond ». Une seule courbe de réponse
// (`courbureVolant`), la même du pouce, de la souris, du glissé sur les pédales, du clavier et de la manette ; à fond, un
// rayon plus serré d'un quart au moins, par toutes les météos ; à grande vitesse, un petit geste ne déporte pas plus qu'avant.
import { describe, expect, it } from 'vitest';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { ADHERENCE_METEO, METEOS } from '../../src/data/adherence.ts';
import { vehicleById, VEHICLES } from '../../src/data/vehicles.ts';
import { courbureVolant, createPilot, performanceDe, volantPour } from '../../src/drive/pilote.ts';
import { createRail } from '../../src/drive/rail.ts';
import { appuyer, avancerClavier, etatClavierVide } from '../../src/ui/drive/clavier.ts';
import { axeManche, directionSouris, lireManche, lireManettePhysique, MANCHE, SOURIS } from '../../src/ui/drive/manche.ts';

const DT = 1 / 60;

/** Une plaine : une droite de 4 km sur 120 m de large, pour tourner sans toucher le bord. */
const PLAINE: MapRoute = {
  format: 'pmb-carte',
  version: 1,
  id: 'essai',
  loop: false,
  length: 4000,
  step: 4,
  rail: Array.from({ length: 1001 }, (_, i) => [i * 4, 0, 0]).flat(),
  sections: [{ from: 0, to: 4000, ground: 'sol', urban: true, lanes: 2, width: 120 }],
  chunks: [],
  starts: [],
  far: null,
};

/** Part du braquage obtenue (0 à 1) pour un volant donné, à 72 km/h. */
const part = (volant: number) => courbureVolant(-volant, 20, 9, 'car') / courbureVolant(-1, 20, 9, 'car');

/** Ce que chaque entrée donne au volant pour une part de sa course. */
const ENTREES: Record<string, (course: number) => number> = {
  pouce: (x) => lireManche(x * MANCHE.rayon, 0).steer,
  souris: (x) => directionSouris(x * SOURIS.horizontal),
  'glissé sur les pédales': (x) => axeManche(x),
  manette: (x) => lireManettePhysique({ axes: [x], buttons: [] }, { throttle: 0, brake: 0, steer: 0, nos: false, rapport: false, drift: false }).steer,
};

describe('volant : une seule courbe de réponse', () => {
  it.each(Object.entries(ENTREES))('%s : fin au neutre, franc dès la mi-course, tout au bout', (_, volant) => {
    expect(part(volant(0.1))).toBe(0);
    expect(part(volant(0.25))).toBeLessThan(0.1);
    expect(part(volant(0.5))).toBeGreaterThanOrEqual(0.35);
    expect(part(volant(0.7))).toBeGreaterThanOrEqual(0.55);
    expect(part(volant(1))).toBeCloseTo(1, 9);
    // Jamais de marche : chaque centième de course ajoute un peu de braquage.
    for (let x = 0; x < 1; x += 0.01) expect(part(volant(x + 0.01)) - part(volant(x))).toBeLessThan(0.02);
    // Les autres entrées, à la même course : la même réponse, à deux points près.
    for (const autre of Object.values(ENTREES)) expect(Math.abs(part(volant(0.6)) - part(autre(0.6)))).toBeLessThan(0.02);
  });

  it('clavier : un appui bref corrige, tenu 0,3 s il braque à fond', () => {
    const etat = etatClavierVide();
    const sortie = { throttle: 0, brake: 0, steer: 0 };
    appuyer(etat, 'ArrowLeft');
    const braque: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      avancerClavier(etat, DT, sortie);
      braque.push(part(Math.abs(sortie.steer)));
    }
    expect(braque[2]).toBeLessThan(0.2);
    expect(braque[5]).toBeGreaterThan(0.2);
    expect(braque[17]).toBeCloseTo(1, 6);
  });

  it('`volantPour` est l’inverse de `courbureVolant`, à toute vitesse', () => {
    for (const v of [2, 12, 25, 40, 60]) {
      for (const u of [-1, -0.6, -0.1, 0.05, 0.4, 1]) expect(volantPour(courbureVolant(u, v, 8, 'car'), v, 8, 'car')).toBeCloseTo(u, 6);
    }
    expect(volantPour(0, 20, 8, 'car')).toBeCloseTo(0, 9);
    // Plus serré que le braquage : à fond.
    expect(volantPour(1, 30, 8, 'bike')).toBe(-1);
  });
});

/** Rayon (m) manche à fond, au sec, un tiers de gaz, à 50, 80, 110 et 140 km/h, relevé avant le 24 décembre 2026. */
const AVANT: Record<string, readonly number[]> = {
  concept: [25, 60, 106, 162],
  cox: [35, 88, 163, 265],
  van: [38, 97, 182, 292],
  bobber: [33, 77, 139, 225],
  sportive: [28, 68, 115, 173],
};

describe('volant : à fond', () => {
  it.each(Object.entries(AVANT))('%s : un rayon plus serré d’un quart au moins ; la pluie et la neige gardent leur écart avec le sec', (id, avant) => {
    const vehicule = vehicleById(id)!;
    const pilot = createPilot(createRail(PLAINE), performanceDe(vehicule));
    [50, 80, 110, 140].forEach((kmh, n) => {
      const v = kmh / 3.6;
      const laterale = METEOS.map((meteo) => {
        pilot.setWeather(meteo);
        pilot.reset(200);
        let somme = 0;
        for (let i = 0; i < 48; i += 1) {
          pilot.motion.speed = v;
          pilot.step(DT, { auto: false, throttle: 0.3, brake: 0, lane: 0, steer: 1 }, vehicule.kind);
          if (i >= 36) somme += Math.abs(pilot.lateral) / 12;
        }
        return somme;
      });
      expect((v * v) / laterale[0]!, `${kmh} km/h`).toBeLessThanOrEqual(0.75 * avant[n]!);
      METEOS.forEach((meteo, i) => expect(Math.abs(laterale[i]! / laterale[0]! - ADHERENCE_METEO[meteo].adherence), `${meteo}, ${kmh} km/h`).toBeLessThan(0.05));
    });
  });

  // Retour du 24 décembre 2026 : « j'ai encore pour moi le véhicule qui tourne pas assez ». Gaz ou frein enfoncés (tout ou rien à
  // l'écran), une propulsion puissante perdait un quart de sa tenue et prenait 75 m de rayon à 100 km/h.
  it.each(VEHICLES.map((v) => v.id))('%s : gaz ou frein à fond, la voiture tourne presque autant que pédales lâchées', (id) => {
    const vehicule = vehicleById(id)!;
    const pilot = createPilot(createRail(PLAINE), performanceDe(vehicule));
    for (const kmh of [50, 100]) {
      const v = kmh / 3.6;
      const [libre, gaz, frein] = [[0, 0], [1, 0], [0, 1]].map(([throttle, brake]) => {
        pilot.reset(200);
        let somme = 0;
        for (let i = 0; i < 60; i += 1) {
          pilot.motion.speed = v;
          pilot.step(DT, { auto: false, throttle: throttle!, brake: brake!, lane: 0, steer: 1 }, vehicule.kind);
          if (i >= 30) somme += Math.abs(pilot.lateral) / 30;
        }
        return somme;
      });
      expect(gaz!, `gaz, ${kmh} km/h`).toBeGreaterThan(0.85 * libre!);
      expect(frein!, `frein, ${kmh} km/h`).toBeGreaterThan(0.9 * libre!);
      if (id === 'concept' && kmh === 100) expect((v * v) / gaz!).toBeLessThan(50);
    }
  });

  it('les pneus au-delà de leur limite ralentissent un peu, sans freiner à la place du joueur', () => {
    for (const vehicule of VEHICLES) {
      const pilot = createPilot(createRail(PLAINE), performanceDe(vehicule));
      const perdu = [0, 1].map((steer) => {
        pilot.reset(200);
        pilot.motion.speed = 80 / 3.6;
        // Gaz lâché, une seconde : le frein moteur, puis ce que le braquage ajoute.
        for (let i = 0; i < 60; i += 1) pilot.step(DT, { auto: false, throttle: 0, brake: 0, lane: 0, steer }, vehicule.kind);
        expect(pilot.motion.braking).toBe(false);
        return (80 / 3.6 - pilot.motion.speed) * 3.6;
      });
      expect(perdu[1]! - perdu[0]!, vehicule.id).toBeGreaterThan(1);
      expect(perdu[1]! - perdu[0]!, vehicule.id).toBeLessThan(12);
    }
  });

  it('gaz à fond, un pouce trop braqué une seconde et demie ne met pas la propulsion la plus puissante en travers', () => {
    const vehicule = vehicleById('concept')!;
    const pilot = createPilot(createRail(PLAINE), performanceDe(vehicule));
    const steer = lireManche(0.8 * MANCHE.rayon, 0).steer;
    for (const kmh of [50, 80, 100]) {
      pilot.reset(200);
      pilot.motion.speed = kmh / 3.6;
      let derive = 0;
      // Puis le pouce revient au neutre, gaz tenu : la caisse se remet droite toute seule.
      for (let i = 0; i < 270; i += 1) derive = Math.max(derive, Math.abs(pilot.step(DT, { auto: false, throttle: 1, brake: 0, lane: 0, steer: i < 90 ? steer : 0 }, vehicule.kind).drift ?? 0));
      expect(derive, `${kmh} km/h`).toBeLessThan(0.45);
      expect(Math.abs(pilot.motion.drift ?? 0), `${kmh} km/h`).toBeLessThan(0.05);
    }
  });

  it('à 180 km/h, un petit geste ne déporte pas plus qu’avant', () => {
    const vehicule = VEHICLES.reduce((a, b) => ((performanceDe(b).topKmh ?? 0) > (performanceDe(a).topKmh ?? 0) ? b : a));
    const pilot = createPilot(createRail(PLAINE), performanceDe(vehicule));
    // Pouce poussé 0,3 s puis relâché ; déport une seconde après le début du geste : 8, 13 et 20 cm avant le 24 décembre 2026.
    for (const [course, avant] of [[0.3, 0.08], [0.35, 0.13], [0.4, 0.2]] as const) {
      pilot.reset(200);
      pilot.motion.speed = 50;
      pilot.step(DT, { auto: false, throttle: 0.6, brake: 0, lane: 0, steer: 0 }, vehicule.kind);
      const depart = pilot.motion.offset;
      const steer = lireManche(course * MANCHE.rayon, 0).steer;
      for (let i = 0; i < 60; i += 1) pilot.step(DT, { auto: false, throttle: 0.6, brake: 0, lane: 0, steer: i < 18 ? steer : 0 }, vehicule.kind);
      expect(Math.abs(pilot.motion.offset - depart)).toBeLessThanOrEqual(avant);
    }
  });
});
