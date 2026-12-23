import { describe, expect, it } from 'vitest';
import { traceDepart } from '../../src/ui/drive/entree/trace.ts';

const route = {
  step: 10,
  loop: false,
  rail: [0, 0, 0, 0, 3, 10, 0, 5, 20, 0, 4, 30],
  starts: [
    { id: 'bas', label: 'Bas', at: 0 },
    { id: 'haut', label: 'Haut', at: 20 },
  ],
};

describe('Plan au choix du départ', () => {
  it('lit la route du départ vers la droite et grise le tronçon déjà passé', () => {
    const complet = traceDepart(route, 0)!;
    const court = traceDepart(route, 20)!;
    expect(complet.course).toBe(complet.entier);
    expect(complet.entier).toBe(court.entier);
    expect(court.course).toBe(complet.entier.split(' ').slice(2).join(' '));
    expect(court.depart.x).toBeGreaterThan(complet.depart.x);
    expect(court.arrivee!.x).toBeGreaterThan(court.depart.x);
    expect(court.autres).toEqual([{ id: 'bas', ...complet.depart }]);
  });

  it('sur un circuit fermé, déplace le repère et garde tout le tour', () => {
    const boucle = { ...route, loop: true, rail: [...route.rail, 10, 0, 5, 0, 0, 0] };
    const plan = traceDepart(boucle, 20)!;
    expect(plan.depart).not.toEqual(traceDepart(boucle, 0)!.depart);
    expect(plan.course).toEqual(plan.entier);
    expect(plan.arrivee).toBeNull();
  });

  it('arrivée propre au départ : le trajet s’arrête à elle ; sur une boucle, il passe la fermeture', () => {
    const complet = traceDepart(route, 0)!;
    const court = traceDepart(route, 0, 20)!;
    expect(court.entier).toBe(complet.entier);
    expect(court.course).toBe(complet.entier.split(' ').slice(0, 3).join(' '));
    expect(court.arrivee).toEqual(traceDepart(route, 20)!.depart);
    const boucle = { ...route, loop: true, rail: [...route.rail, 10, 0, 5, 0, 0, 0] };
    const [p0, p1, , p3, p4, p5] = traceDepart(boucle, 0)!.entier.split(' ');
    const plan = traceDepart(boucle, 30, 10)!;
    expect(plan.course).toBe([p3, p4, p5, p0, p1].join(' '));
    expect(`${plan.arrivee!.x},${plan.arrivee!.y}`).toBe(p1);
  });

  it('préserve un départ entre deux échantillons et borne la taille du dessin', () => {
    const longue = { ...route, rail: Array.from({ length: 25000 }, (_, i) => [i, 0, Math.sin(i)]).flat() };
    const plan = traceDepart(longue, 20)!;
    expect(plan.course.startsWith(plan.depart.x + ',' + plan.depart.y + ' ')).toBe(true);
    expect(plan.entier.split(' ').length).toBeLessThan(210);
    expect(traceDepart({ ...route, rail: [] }, 0)).toBeNull();
  });
});
