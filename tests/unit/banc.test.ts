import { describe, expect, it } from 'vitest';
import { vitesseMaxBoite } from '../../src/data/boites.ts';
import { slotsFor } from '../../src/data/enginePrep.ts';
import { VEHICLES } from '../../src/data/vehicles.ts';
import { essaiDepart } from '../../src/drive/banc.ts';
import { engineModel, performanceDe } from '../../src/drive/pilote.ts';

for (const vehicle of VEHICLES) {
  describe('Piste sèche · ' + vehicle.id, () => {
    const serie = performanceDe(vehicle);
    for (const slot of slotsFor(vehicle.engine)) {
      it(slot.label + ' : chaque niveau gagne du temps sur le kilomètre', () => {
        const nos = slot.effect === 'shot';
        const reference = essaiDepart(vehicle, undefined, nos)!;
        let precedent = reference;
        for (const option of slot.options) {
          const build = { parts: { [slot.id]: option.id } };
          const chrono = essaiDepart(vehicle, build, nos)!;
          const perf = performanceDe(vehicle, build);
          expect(chrono.kilometre, option.label).toBeLessThan(precedent.kilometre);
          expect(perf.topKmh).toBeLessThanOrEqual(vitesseMaxBoite(perf.gearbox));
          expect(engineModel(perf).resist(30)).toBe(engineModel(serie).resist(30));
          if (nos) {
            expect(chrono.cent).toBe(reference.cent);
            expect(essaiDepart(vehicle, build)).toEqual(essaiDepart(vehicle));
          } else {
            expect(chrono.cent).toBeLessThan(precedent.cent!);
            expect(perf.topKmh).toBeGreaterThan(serie.topKmh);
          }
          precedent = chrono;
        }
      });
    }
  });
}
