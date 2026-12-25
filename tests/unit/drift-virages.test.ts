// Les virages notés du format « Drift » (src/jeu/viragesDrift.ts) : où ils commencent et finissent, leur note, ce qui a
// manqué ; les notes ne changent rien au score ; les bandes peintes sur la chaussée et la rangée de l'écran de fin.

import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NOTES_DRIFT, POINTS_DRIFT } from '../../src/data/drift.ts';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { VEHICLES } from '../../src/data/vehicles.ts';
import type { Rail } from '../../src/drive/contrat.ts';
import { courseFinie, SuiviCourse, viragesEnDirect } from '../../src/drive/course.ts';
import { armerDepart, createDepart, distanceArrivee, pasDepart } from '../../src/drive/depart.ts';
import { performanceRoute } from '../../src/drive/pilote.ts';
import { createRail } from '../../src/drive/rail.ts';
import { BandesDrift } from '../../src/drive/scene/bandesDrift.ts';
import { createNightUniforms } from '../../src/drive/scene/materiaux.ts';
import { piloteDeSimulation } from '../../src/drive/simulationCourse.ts';
import { simulerDrift, viragesPayes } from '../../src/drive/simulationDrift.ts';
import { liveVirages, trouverVirages, type Virages } from '../../src/drive/virages.ts';
import type { BilanVirage } from '../../src/jeu/contrat.ts';
import { createEtatDrift, zonesDrift } from '../../src/jeu/drift.ts';
import { bilanVirages, pasVirages, trouverViragesDrift, type ViragesDrift } from '../../src/jeu/viragesDrift.ts';
import { phraseVirages, ViragesFin } from '../../src/ui/drive/ViragesFin.tsx';

const K = 1 / 40;
type Courbe = { de: number; a: number; k: number };

/** Les virages d'une route d'essai : toute droite, sauf ces courbes. */
function virages(courbes: Courbe[], { at = 0, longueur = 1000, loop = false } = {}): ViragesDrift {
  const rail = {
    length: 1000,
    loop,
    poseAt: (s, pose) => {
      pose.curvature = courbes.find((c) => s >= c.de && s <= c.a)?.k ?? 0;
      return pose;
    },
  } as Rail;
  const liste = courbes.map((c) => ({ debut: c.de, fin: c.a, sens: Math.sign(c.k) }));
  return trouverViragesDrift(rail, zonesDrift(rail, { liste } as unknown as Virages), at, longueur, 'propulsion');
}
const bornes = (n: ViragesDrift) => n.liste.map((v) => [v.debut, v.fin, v.sens]);

describe('les virages à drifter', () => {
  it('une zone par virage ; les deux sens d’un S en font deux, coupés au milieu ; deux zones du même côté qui se touchent, un seul', () => {
    const { marge } = POINTS_DRIFT.zone;
    expect(bornes(virages([{ de: 200, a: 300, k: K }]))).toEqual([[200 - marge, 300 + marge + 5, 1]]);
    const s = virages([{ de: 200, a: 300, k: K }, { de: 320, a: 400, k: -K }]);
    expect(s.liste.map((v) => v.sens)).toEqual([1, -1]);
    expect(s.liste[0]!.fin).toBe(s.liste[1]!.debut);
    expect(Math.abs(s.liste[0]!.fin - 310)).toBeLessThanOrEqual(5);
    expect(virages([{ de: 200, a: 300, k: K }, { de: 330, a: 400, k: K }]).liste).toHaveLength(1);
    // Dix mètres sans rien entre deux zones du même côté : la même courbe, et ces mètres ne comptent pas. Vingt : deux virages.
    const [troue, ...reste] = virages([{ de: 200, a: 300, k: K }, { de: 365, a: 440, k: K }]).liste;
    expect(reste).toHaveLength(0);
    expect(troue!.fin - troue!.debut - troue!.longueur).toBe(10);
    expect(virages([{ de: 200, a: 300, k: K }, { de: 375, a: 450, k: K }]).liste).toHaveLength(2);
  });

  it('comptés depuis la ligne, au-delà de la couture d’une boucle ; rien sur l’élan, ni un bout trop court', () => {
    const boucle = virages([{ de: 0, a: 60, k: K }, { de: 960, a: 1000, k: K }], { at: 900, loop: true });
    expect(boucle.liste).toHaveLength(1);
    expect(boucle.liste[0]!.debut).toBe(35);
    expect(boucle.liste[0]!.fin).toBeGreaterThan(180);
    expect(virages([{ de: 0, a: 100, k: K }]).liste[0]!.debut).toBe(NOTES_DRIFT.elan);
    expect(virages([{ de: 0, a: 15, k: K }]).liste).toHaveLength(0);
    // L'arrivée coupe le dernier.
    expect(virages([{ de: 200, a: 300, k: K }], { longueur: 260 }).liste[0]!.fin).toBe(260);
  });

  it('les mêmes que ceux qui décident si un départ se drifte', () => {
    const r = JSON.parse(readFileSync('public/assets/maps/monaco-ville/route.json', 'utf8')) as MapRoute;
    const rail = createRail(r);
    const start = r.starts.find((s) => s.id === 'fontvieille')!;
    const n = trouverViragesDrift(rail, zonesDrift(rail, trouverVirages(rail)), start.at, rail.length - start.at, 'propulsion');
    // Moins les bouts trop courts pour être jugés.
    expect(viragesPayes(rail, start) - n.liste.length).toBeLessThanOrEqual(4);
    expect(n.liste.length).toBeGreaterThan(20);
    n.liste.forEach((v, i) => expect(v.debut).toBeGreaterThanOrEqual(n.liste[i - 1]?.fin ?? 0));
  });
});

/** Traverse le virage 175 – 330 m, en glisse payée là où `paye(part)` le dit, à cet angle ; `perdu` : le drift y casse au bord. */
function traverser(paye: (part: number) => boolean, angle = 0.5, { cote = 1, perdu = -1, chauffe = 0 } = {}): BilanVirage & { ici: number } {
  const n = virages([{ de: 200, a: 300, k: K }]);
  const v = n.liste[0]!;
  const e = createEtatDrift();
  for (let d = 0; d < 400; d += 0.5) {
    const part = (d - v.debut) / (v.fin - v.debut);
    e.virage = paye(part);
    e.cote = e.virage || chauffe ? cote : 0;
    e.chauffe = chauffe;
    pasVirages(n, e, angle, d, perdu >= 0 && Math.abs(part - perdu) < 0.002);
  }
  expect(v.note).not.toBeNull();
  return { ...bilanVirages(n)[0]!, ici: n.ici };
}

describe('la note', () => {
  it('la part du virage en glisse payée et l’angle tenu ; un drift perdu contre le bord, ou du mauvais côté, est raté', () => {
    expect(traverser(() => true, 0.6)).toMatchObject({ note: 'enorme', ici: 1 });
    expect(traverser(() => true, 0.5).note).toBe('propre');
    expect(traverser(() => true, 0.3)).toMatchObject({ note: 'correct', manque: 'angle' });
    expect(traverser((p) => p > 0.1 && p < 0.95).note).toBe('propre');
    expect(traverser((p) => p > 0.1 && p < 0.7).note).toBe('correct');
    expect(traverser((p) => p > 0.8)).toMatchObject({ note: 'rate', manque: 'tard' });
    expect(traverser(() => true, 0.6, { perdu: 0.5 })).toMatchObject({ note: 'rate', manque: 'bord' });
    expect(traverser(() => true, 0.6, { cote: -1 })).toMatchObject({ note: 'rate', manque: 'absent', qualite: 0 });
  });

  it('dit ce qui a vraiment manqué', () => {
    expect(traverser((p) => p > 0.3).manque).toBe('tard');
    expect(traverser((p) => p < 0.6).manque).toBe('tot');
    expect(traverser((p) => p < 0.3 || p > 0.6).manque).toBe('coupe');
    expect(traverser((p) => p > 0.6, 0.5, { chauffe: 3 }).manque).toBe('cuit');
    expect(traverser((p) => p < 0.5).reste).toBeGreaterThan(traverser((p) => p < 0.8).reste);
  });

  it('une marche arrière ne refait pas la note, et ne compte pas deux fois les mêmes mètres', () => {
    const n = virages([{ de: 200, a: 300, k: K }]);
    const e = { ...createEtatDrift(), cote: 1, virage: true };
    for (let d = 0; d < 340; d += 0.5) pasVirages(n, e, 0.6, d, false);
    expect(n.liste[0]!.note).toBe('enorme');
    for (let d = 340; d > 100; d -= 0.5) pasVirages(n, e, 0.6, d, false);
    for (let d = 100; d < 400; d += 0.5) pasVirages(n, { ...e, virage: false }, 0, d, true);
    expect(n.liste[0]!.note).toBe('enorme');
  });
});

describe('à conduite égale', () => {
  it('le score est le même au point près, notes ou pas ; la course finie porte ses virages', () => {
    const r = JSON.parse(readFileSync('public/assets/maps/plateau-matheysin/route.json', 'utf8')) as MapRoute;
    const start = r.starts.find((s) => s.id === 'drift')!;
    for (const id of ['concept', 'bobber', 'sportive']) {
      const pilot = piloteDeSimulation(r, performanceRoute(VEHICLES.find((v) => v.id === id)!));
      const { rail } = pilot;
      liveVirages.current = { rail, virages: trouverVirages(rail) };
      const longueur = distanceArrivee(rail, start) || rail.length - start.at;
      const suivi = new SuiviCourse();
      suivi.remettre({ at: start.at, longueur, famille: id === 'concept' ? 'propulsion' : 'moto' });
      const etat = armerDepart(createDepart(), start.at, false, false, 1, distanceArrivee(rail, start));
      etat.phase = 'parti';
      const pas = pilot.step.bind(pilot);
      pilot.step = (dt, input, kind) => {
        const m = pas(dt, input, kind);
        suivi.pas(etat, dt, { auto: false }, m, pilot.contact, false);
        pasDepart(etat, dt, true, m.s, rail, m.finished);
        return m;
      };
      const sim = simulerDrift(pilot, r, { ...start, meteo: 'sec' });
      const finie = courseFinie(etat, suivi.mesures, { carte: r.id, depart: start.id, vehicule: id, format: 'drift', meteo: 'sec', moment: 'nuit' }, suivi.drift);
      expect(sim.score).toBeGreaterThan(1000);
      const { virages: notes, ...stats } = finie!.drift!;
      expect(stats).toEqual({ score: sim.score, meilleur: sim.meilleur, plusLong: sim.plusLong, nombre: sim.nombre, multMax: sim.multMax });
      expect(notes).toHaveLength(5);
      expect(notes!.filter((v) => v.note === 'propre' || v.note === 'enorme').length).toBeGreaterThanOrEqual(3);
      // Un autre format n'a pas de virages.
      suivi.remettre();
      expect(viragesEnDirect.current).toBeNull();
      // Le pilote automatique ne court pas : plus de virages à noter non plus.
      suivi.remettre({ at: start.at, longueur, famille: 'moto' });
      expect(viragesEnDirect.current).not.toBeNull();
      etat.phase = 'parti';
      etat.toursCourse = 1;
      suivi.pas(etat, 0.1, { auto: true }, pilot.motion, 0, false);
      expect(viragesEnDirect.current).toBeNull();
    }
    liveVirages.current = null;
  });
});

describe('peints sur la chaussée', () => {
  it('l’entrée et la sortie des virages proches, dans la chaussée, tournées vers le ciel ; rien hors du drift', () => {
    const points: number[] = [];
    for (let x = 0; x <= 1000; x += 2) points.push(x, 0, 0);
    const rail = createRail({ loop: false, length: 1000, step: 2, rail: points, sections: [{ from: 0, to: 1000, ground: 'sol', urban: false, lanes: 2, width: 8 }] } as unknown as MapRoute);
    const n = virages([{ de: 200, a: 300, k: K }, { de: 500, a: 560, k: -K }]);
    const bandes = new BandesDrift(createNightUniforms());
    bandes.poser(rail, null, 0, 1000);
    expect(bandes.mesh.visible).toBe(false);
    bandes.poser(rail, n, 0, 1000);
    expect(bandes.mesh.visible).toBe(true);
    bandes.update(null);
    const pos = bandes.mesh.geometry.getAttribute('position').array;
    const index = bandes.mesh.geometry.index!.array;
    const vus = new Set<number>();
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t]! * 3, index[t + 1]! * 3, index[t + 2]! * 3];
      const ny = (pos[b + 2]! - pos[a + 2]!) * (pos[c]! - pos[a]!) - (pos[b]! - pos[a]!) * (pos[c + 2]! - pos[a + 2]!);
      expect(ny).toBeGreaterThanOrEqual(0);
      if (ny === 0) continue;
      expect(Math.abs(pos[a + 2]!)).toBeLessThan(4);
      vus.add(Math.round(pos[a]! / 50) * 50);
    }
    // 175 à 330 m, puis 475 à 590 m.
    expect([...vus].sort((x, y) => x - y)).toEqual([200, 300, 350, 500, 600]);
    bandes.dispose();
  });
});

describe('à l’arrivée', () => {
  const v = (note: BilanVirage['note'], reste: number, manque: BilanVirage['manque'] = 'tot', qualite = 0.5): BilanVirage => ({ note, reste, manque, qualite });

  it('la phrase : le meilleur, et celui où il reste le plus à prendre', () => {
    expect(phraseVirages([v('correct', 30), v('enorme', 0, 'tot', 1), v('propre', 90), v('correct', 60)])).toBe('Ton meilleur virage\u00a0: le 2, énorme. Le 4 t’attend\u00a0: tu lâches trop tôt.');
    expect(phraseVirages([v('rate', 30, 'bord'), v('rate', 20)])).toBe('Le 1 t’attend\u00a0: drift perdu contre le bord.');
    // Un raté passe avant, même plus court.
    expect(phraseVirages([v('correct', 90), v('rate', 20, 'bord')])).toBe('Ton meilleur virage\u00a0: le 1, correct. Le 2 t’attend\u00a0: drift perdu contre le bord.');
    expect(phraseVirages([v('propre', 30), v('enorme', 0)])).toBe('Rien à redire\u00a0: tous tes virages sont propres.');
  });

  it('une pastille par virage, numérotée, avec sa lettre et son nom ; la légende compte', () => {
    const t = renderToStaticMarkup(createElement(ViragesFin, { virages: Array.from({ length: 30 }, (_, i) => v(i % 3 ? 'propre' : 'rate', i)) }));
    expect(t.match(/<li /g)).toHaveLength(30);
    expect(t).toContain('<b>30</b><span aria-hidden="true">P</span><span class="notif-vocal">Propre</span>');
    expect(t).toContain('Raté ×10');
    expect(t).toContain('Propre ×20');
    expect(t).not.toContain('Énorme');
  });
});
