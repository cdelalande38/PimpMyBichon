import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { VEHICLES } from '../../src/data/vehicles.ts';
import { rendezVousParId } from '../../src/data/carriere.ts';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { createPilot, performanceDe } from '../../src/drive/pilote.ts';
import { createRail } from '../../src/drive/rail.ts';
import { echecEnCourse } from '../../src/jeu/carriere.ts';

const mission = rendezVousParId('tunnel-sans-egratignure')!;
const fichier = new URL('../../public/assets/maps/monaco-circuit/route.json', import.meta.url);

describe('Tunnel sans une égratignure', () => {
  it.skipIf(!existsSync(fichier)).each(VEHICLES)('$id démarre au centre et passe le premier virage sans contact', (vehicule) => {
    const route = JSON.parse(readFileSync(fichier, 'utf8')) as MapRoute;
    const grille = route.starts.find(s => s.id === mission.depart)!.at;
    const pilote = createPilot(createRail(route), performanceDe(vehicule));
    pilote.setWeather(mission.meteo);
    pilote.reset(grille, 'sans-choc');
    expect(pilote.motion.offset).toBe(0);
    for (let i = 0; i < 1200 && pilote.motion.s < grille + 120; i++) {
      pilote.step(1 / 60, { auto: false, assist: true, throttle: 1, brake: 0, steer: 0, lane: 0 }, vehicule.kind);
      expect(pilote.contact).toBe(0);
      expect(pilote.motion.braking).toBe(false);
    }
    expect(pilote.motion.s).toBeGreaterThanOrEqual(grille + 120);
  });
  it.skipIf(!existsSync(fichier))('dose les gaz au premier virage, relance et respecte les commandes au redémarrage', () => {
    const route = JSON.parse(readFileSync(fichier, 'utf8')) as MapRoute;
    const grille = route.starts.find(s => s.id === mission.depart)!.at;
    const pilote = createPilot(createRail(route), performanceDe(VEHICLES.find(v => v.id === 'concept')!));
    pilote.setWeather(mission.meteo);
    const commande = { auto: false, assist: true, throttle: 1, brake: 0, steer: 0, lane: 0 as const };
    for (const [hz, throttle] of [[30, 0.43], [120, 1]] as const) {
      pilote.reset(grille, 'sans-choc');
      const gaz = { ...commande, throttle };
      let vitesseCorde = 0;
      for (let i = 0; i < hz * 18 && pilote.motion.s < grille + 120; i++) {
        const m = pilote.step(1 / hz, gaz, 'car');
        if (m.s < grille + 42) vitesseCorde = m.speed * 3.6;
        expect(pilote.contact).toBe(0);
      }
      expect(vitesseCorde).toBeGreaterThan(38);
      expect(vitesseCorde).toBeLessThan(56); // sans dosage, il y passe à 74 km/h et touche
      expect(pilote.motion.speed * 3.6).toBeGreaterThan(75);
    }
    // Hors de l'épreuve, le même geste à fond touche encore réellement le bord.
    pilote.reset(grille, 'centre');
    for (let i = 0; i < 360 && !pilote.contact; i++) pilote.step(1 / 60, commande, 'car');
    expect(pilote.contact).not.toBe(0);
    // Aucune modification de la physique en direction libre.
    const libre = { ...commande, assist: false };
    const trace = (depart: 'centre' | 'sans-choc') => {
      pilote.reset(grille, depart);
      return Array.from({ length: 240 }, () => pilote.step(1 / 60, libre, 'car').speed);
    };
    expect(trace('sans-choc')).toEqual(trace('centre'));
  });

  it('signale la première faute et respecte la limite exacte de la médaille', () => {
    const propre = { chocs: 0, nos: 0 };
    expect(echecEnCourse(mission, propre, 60000, 60)).toBeNull();
    expect(echecEnCourse(mission, propre, 60001, 60)).toBe('temps');
    expect(echecEnCourse(mission, { ...propre, chocs: 1 }, 12, 60)).toBe('bord');
    const finir = { objectif: 'finir', format: 'tour1', contraintes: ['sans-nos'] } as const;
    expect(echecEnCourse(finir, { ...propre, chocs: 1 }, 80000, null)).toBeNull();
    expect(echecEnCourse(finir, { ...propre, nos: 1 }, 100, null)).toBe('nos');
  });
});
