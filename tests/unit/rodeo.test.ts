import { describe, expect, it } from 'vitest';
import { ADVERSAIRES, NIVEAUX_DUEL } from '../../src/data/adversaires.ts';
import { BOITE_PAR_DEFAUT, BOITES, BOITES_NOMMEES } from '../../src/data/boites.ts';
import { slotsFor } from '../../src/data/enginePrep.ts';
import { familleOf } from '../../src/data/moteurs.ts';
import { cleNiveau, niveauxDe } from '../../src/data/optimisation.ts';
import { CONDUITE_PARFAITE, NIVEAUX_DROITE, PASSAGE_MAIN, type ConduiteDroite } from '../../src/data/rodeo.ts';
import { VEHICLES } from '../../src/data/vehicles.ts';
import { adversaireDeDroite, createPiloteDroite, pasDroite, remettreDroite, tempsDroite } from '../../src/drive/adversaire/droite.ts';
import { piste } from '../../src/drive/banc.ts';
import { fenetreDepart, fenetreNos, fenetrePassage, passageDuRapport } from '../../src/drive/boite.ts';
import { armerDepart, createDepart, DEPART, pasDepart, tenuSurLaLigne } from '../../src/drive/depart.ts';
import type { DriveInput, Weather } from '../../src/drive/contrat.ts';
import { createPilot, performanceDe } from '../../src/drive/pilote.ts';
import { createRail } from '../../src/drive/rail.ts';
import { useDrive } from '../../src/state/drive.ts';
import miami from '../../public/assets/maps/miami-beach/route.json';
import type { MapRoute } from '../../src/data/mapTypes.ts';

const DT = 1 / 60;
const TOUTES = Object.entries({ ...BOITES, ...BOITES_NOMMEES, defaut: BOITE_PAR_DEFAUT });
const conduite = (auVert: number, passages: number, nos: number[] = [], moment = -0.8): ConduiteDroite => ({
  auVert: { biais: auVert, hasard: 0 },
  passages: { biais: passages, hasard: 0 },
  nos: { a: nos, biais: moment, hasard: 0 },
});
const GAZ: DriveInput = { auto: false, throttle: 1, brake: 0, lane: 0, assist: true, voie: 0, manuelle: true, rapport: 0 };
const pilote = (id = 'cox', parts: Record<string, string> = {}) => createPilot(piste, performanceDe(VEHICLES.find((v) => v.id === id)!, { parts }));

describe('boîte à la main', () => {
  it.each(TOUTES)('%s : les fenêtres s’emboîtent, entre le ralenti et le rupteur', (_, boite) => {
    for (const f of [fenetrePassage(boite), fenetrePassage(boite, PASSAGE_MAIN.premier), fenetreDepart(boite), fenetreNos(boite)]) {
      const ordre = [boite.ralenti, f.correct[0], f.parfait[0], f.cible, f.parfait[1], f.correct[1], boite.rupteur];
      expect(ordre).toEqual([...ordre].sort((a, b) => a - b));
      expect(new Set(ordre).size).toBe(ordre.length);
    }
  });

  it('sans la demander, les appuis ne font rien : la même course, au bit près', () => {
    for (const { id, kind } of VEHICLES) {
      const [a, b] = [pilote(id), pilote(id)];
      const auto: DriveInput = { auto: false, throttle: 1, brake: 0, lane: 0, assist: true, voie: 0 };
      for (let i = 0; i < 1200; i += 1) {
        a.step(DT, auto, kind);
        b.step(DT, { ...auto, manuelle: false, rapport: i >> 3 }, kind);
      }
      expect(b.motion).toEqual(a.motion);
      expect(b.train).toEqual(a.train);
      expect(a.train.gear).toBeGreaterThan(1);
      expect(a.train.main.numero).toBe(0);
    }
  });

  it('un appui, un rapport ; pendant un passage, à l’arrêt ou au dernier rapport, rien', () => {
    const p = pilote();
    p.setHold(true);
    p.step(DT, { ...GAZ, rapport: 3 }, 'car');
    p.setHold(false);
    for (let i = 0; i < 60; i += 1) p.step(DT, { ...GAZ, rapport: 3 }, 'car');
    expect(p.train.gear).toBe(1);
    p.step(DT, { ...GAZ, rapport: 4 }, 'car');
    expect([p.train.gear, p.train.shifting]).toEqual([2, true]);
    p.step(DT, { ...GAZ, rapport: 5 }, 'car');
    expect(p.train.gear).toBe(2);
    expect(p.train.main.numero).toBe(2);
    let appuis = 6;
    for (let i = 0; i < 1500 && p.train.gear < p.train.gears; i += 1) p.step(DT, { ...GAZ, rapport: i % 200 ? appuis : ++appuis }, 'car');
    for (let i = 0; i < 60; i += 1) p.step(DT, { ...GAZ, rapport: appuis }, 'car');
    expect([p.train.gear, p.train.shifting, p.motion.finished]).toEqual([p.train.gears, false, false]);
    const { numero } = p.train.main;
    p.step(DT, { ...GAZ, rapport: appuis + 1 }, 'car');
    expect([p.train.gear, p.train.main.numero]).toEqual([p.train.gears, numero]);
  });

  it('jamais d’appui : le moteur bute sous le rupteur, puis la boîte finit par passer, noté raté', () => {
    const p = pilote();
    let attente = 0;
    while (p.train.gear === 1 && attente < 20) {
      p.step(DT, GAZ, 'car');
      if (p.train.rpm > p.train.main.passage.correct[1]) attente += DT;
      expect(p.train.rpm).toBeLessThanOrEqual(p.train.redline);
    }
    expect(attente).toBeCloseTo(PASSAGE_MAIN.secours, 1);
    expect(p.train.main).toMatchObject({ quoi: 'passage', note: 'rate' });
    expect(p.train.main.ecart).toBeGreaterThan(0);
  });

  it('au vert, la note dit de quel côté ; moteur trop haut, les roues patinent', () => {
    for (const [ecart, note] of [[-2.5, 'rate'], [-1.5, 'correct'], [0, 'parfait'], [1.5, 'correct'], [2.5, 'rate']] as const) {
      const p = createPiloteDroite(pilote('van'), conduite(ecart, 0));
      remettreDroite(p, 0, 0, 400, 0);
      for (let i = 0; i < 300; i += 1) pasDroite(p, DT, true);
      let patinage = 0;
      for (let i = 0; i < 30; i += 1) patinage = Math.max(patinage, pasDroite(p, DT, false).spin ?? 0);
      const { main } = p.pilot.train;
      expect([main.numero, main.quoi, main.note, Math.sign(main.ecart)]).toEqual([1, 'depart', note, Math.sign(ecart) || Math.sign(main.ecart)]);
      if (ecart > 2) expect(patinage).toBeGreaterThan(0.5);
      if (ecart <= 0) expect(patinage).toBeLessThan(0.1);
    }
  });
});

/**
 * Une course au pouce, image par image comme la scène : Gaz `gaz` s après l'allumage du deuxième rouge (le vert est à 1 s),
 * puis RAPPORT `pouce` s après qu'il s'allume. Les notes du départ et du premier passage, le temps, et si la boîte a redescendu.
 */
function auPouce(id: string, gaz: number, { pouce = 0.4, meteo = 'sec' as Weather, parts = {} as Record<string, string> } = {}) {
  const p = pilote(id, parts);
  p.setWeather(meteo);
  const { train } = p;
  const depart = armerDepart(createDepart(), 0, false, false, 1, 400);
  const input: DriveInput = { ...GAZ, throttle: 0, rapport: 0 };
  const notes: { note: string; ecart: number }[] = [];
  let allume = 0;
  let haut = 1;
  let redescend = false;
  for (let i = 0; i < 40 / DT && depart.phase !== 'arrive'; i += 1) {
    if (i * DT >= DEPART.avant + DEPART.feu + gaz) input.throttle = 1;
    const lampe = depart.phase === 'parti' && !train.shifting && train.gear < train.gears && train.rpm >= passageDuRapport(train.main, train.gear).parfait[0];
    allume = lampe ? allume + DT : 0;
    if (allume > pouce) input.rapport! += 1;
    p.setHold(tenuSurLaLigne(depart));
    p.step(DT, input, VEHICLES.find((v) => v.id === id)!.kind);
    if (train.main.numero > notes.length) notes.push({ note: train.main.note, ecart: train.main.ecart });
    redescend ||= train.gear < haut;
    haut = train.gear;
    pasDepart(depart, DT, true, p.motion.s, piste, p.motion.finished);
  }
  return { auVert: notes[0]!, premier: notes[1]!, temps: depart.arrivee / 1000, redescend };
}

describe.each(VEHICLES.map((v) => v.id))('le départ d’un seul appui : %s', (id) => {
  it('au deuxième feu rouge, un pouce pile dessus, ou qui réagit en 0,55 s au plus, part parfait ; la fenêtre dure au moins 0,55 s', () => {
    for (const r of [0, 0.15, 0.25, 0.35, 0.45, 0.55]) expect(auPouce(id, r).auVert.note, `${r} s`).toBe('parfait');
    let images = 0;
    for (let r = -0.3; r < 1; r += DT) if (auPouce(id, r).auVert.note === 'parfait') images += 1;
    expect(images * DT).toBeGreaterThanOrEqual(0.55);
  });

  it('tenu dès le premier feu, ou bien avant : bon départ, jamais « Ça patine »', () => {
    for (const r of [-1.8, -1, -0.7, -0.4]) {
      const { note, ecart } = auPouce(id, r).auVert;
      expect(note, `${r} s`).toBe('correct');
      expect(ecart).toBeGreaterThan(0);
    }
  });

  it('Gaz oublié au vert : moteur étouffé, mais la course se rattrape', () => {
    const oubli = auPouce(id, 1.3);
    expect(oubli.auVert.note).toBe('rate');
    expect(oubli.auVert.ecart).toBeLessThan(0);
    expect(oubli.temps - auPouce(id, 0.35).temps).toBeLessThan(0.75);
  });

  it.each(['sec', 'pluie'] as const)('%s : RAPPORT touché 0,4 s après qu’il s’allume, la première est bien passée', (meteo) => {
    for (const pouce of [0, 0.2, 0.4]) expect(auPouce(id, 0.35, { pouce, meteo }).premier.note, `${pouce} s`).not.toBe('rate');
  });

  it('moteur préparé, jusqu’au plus poussé : la première laisse le même temps au pouce, sans faire redescendre la boîte', () => {
    const vehicule = VEHICLES.find((v) => v.id === id)!;
    const postes = slotsFor(vehicule.engine).filter((slot) => slot.effect === 'ratio');
    const pieces = (familleOf(vehicule)?.pieces ?? []).flatMap((piece) => niveauxDe(piece).slice(-1).map((n) => [cleNiveau(piece.id), n.id]));
    const tout = Object.fromEntries([...postes.map((slot) => [slot.id, slot.options.at(-1)!.id]), ...pieces]);
    for (const parts of [...postes.flatMap((slot) => slot.options.map((o) => ({ [slot.id]: o.id }))), tout]) {
      for (const pouce of [0, 0.2, 0.4]) {
        const { premier, redescend } = auPouce(id, 0.35, { pouce, parts });
        expect([premier.note === 'rate', redescend], `${JSON.stringify(parts)} ${pouce} s`).toEqual([false, false]);
      }
    }
  });
});

describe.each(VEHICLES.map((v) => [v.id, v] as const))('l’enjeu : %s', (_, v) => {
  const temps = (auVert: number, passages: number, distance = 400, nos: number[] = [], moment = -0.8, meteo: Weather = 'sec') => tempsDroite(v, undefined, distance, conduite(auVert, passages, nos, moment), 0, meteo);
  const parfait = temps(0, 0);

  it('aucun régime hors de la fenêtre parfaite ne fait mieux que le bon', () => {
    for (const e of [-2.5, -2, -1.5, -1.1, 1.1, 1.5, 2, 2.5]) expect(temps(0, e)).toBeGreaterThan(parfait);
    for (const e of [-0.5, 0.5, 1]) expect(temps(0, e)).toBeGreaterThan(parfait - 0.1);
  });

  it('parfait, correct, raté : de l’ordre d’une seconde sur 400 m, davantage sur 1 000 m', () => {
    const correct = temps(1.5, -1.5);
    const rate = temps(-2.5, -2.5);
    expect(correct - parfait).toBeGreaterThan(0.2);
    expect(rate - correct).toBeGreaterThan(0.5);
    expect(rate - parfait).toBeGreaterThan(0.9);
    expect(rate - parfait).toBeLessThan(2.5);
    expect(temps(-2.5, -2.5, 1000) - temps(0, 0, 1000)).toBeGreaterThan(rate - parfait);
  });

  it('le départ seul compte, des deux côtés', () => {
    for (const sens of [-1, 1]) {
      expect(temps(1.5 * sens, 0) - parfait).toBeGreaterThan(0.05);
      expect(temps(2.5 * sens, 0) - parfait).toBeGreaterThan(0.25);
      expect(temps(2.5 * sens, 0) - parfait).toBeLessThan(0.6);
    }
  });

  it('une seule erreur ne ruine pas la course', () => {
    for (const faute of [-2.5, 2.5]) {
      const c = conduite(0, 0);
      const p = createPiloteDroite(createPilot(piste, performanceDe(v)), c);
      remettreDroite(p, 0, 0, 400, 0);
      for (let i = 0; i < 300; i += 1) pasDroite(p, DT, true);
      let t = 0;
      for (; p.pilot.motion.s < 400; t += DT) {
        c.passages.biais = p.pilot.train.gear === 2 ? faute : 0;
        pasDroite(p, DT, false);
      }
      expect(t - parfait).toBeGreaterThan(0.1);
      expect(t - parfait).toBeLessThan(1);
    }
  });

  it.each(['pluie', 'neige'] as const)('%s : bien mener son moteur paie comme au sec, au départ comme aux passages', (meteo) => {
    for (const distance of [400, 1000]) {
      const t = (auVert: number, passages: number) => temps(auVert, passages, distance, [], 0, meteo);
      const reference = t(0, 0);
      for (const sens of [-1, 1]) {
        expect(t(1.5 * sens, 0) - reference).toBeGreaterThan(0.05);
        expect(t(2.5 * sens, 0) - t(1.5 * sens, 0)).toBeGreaterThan(0.15);
        expect(t(0, 1.5 * sens)).toBeGreaterThan(reference);
        expect(t(0, 2.5 * sens)).toBeGreaterThan(t(0, 1.5 * sens));
      }
      expect(t(-2.5, -2.5) - t(-1.5, -1.5)).toBeGreaterThan(0.2);
    }
  });

  it('NOS : envoyé au bon régime il vaut mieux que tout de suite, et la note le dit', () => {
    for (const distance of [400, 1000]) {
      const place = temps(0, 0, distance, [0, 0]);
      expect(temps(0, 0, distance, [0, 0], -50) - place).toBeGreaterThan(0.05);
      expect(temps(0, 0, distance) - place).toBeGreaterThan(0.25);
    }
    // Un seul envoi, en deuxième : trop tôt, puis un peu tôt, puis au bon régime. Un poids lourd ne patine pas en première :
    // il entre en deuxième déjà dans la fenêtre « un peu tôt », trop tôt n'existe pas pour lui.
    const lourd = v.performance!.mass! > 3000;
    const seul = (lourd ? [-1.5, 0] : [-50, -1.5, 0]).map((moment) => {
      const p = createPiloteDroite(createPilot(piste, performanceDe(v)), conduite(0, 0, [0], moment));
      remettreDroite(p, 0, 0, 400, 0);
      for (let i = 0; i < 300; i += 1) pasDroite(p, DT, true);
      const { main } = p.pilot.train;
      let note = '';
      let i = 0;
      for (; p.pilot.motion.s < 400; i += 1) {
        pasDroite(p, DT, false);
        if (main.quoi === 'nos') note = `${main.note} ${Math.sign(main.ecart)}`;
      }
      return { note, i };
    });
    expect(seul.map((x) => x.note.replace(/^parfait .*/, 'parfait'))).toEqual([...(lourd ? [] : ['rate -1']), 'correct -1', 'parfait']);
    for (let n = 1; n < seul.length; n += 1) expect(seul[n - 1]!.i).toBeGreaterThan(seul[n]!.i);
  });

  it('NOS : deux poussées, perdues en première, d’autant meilleures qu’elles ne partent pas à la fin', () => {
    const bien = temps(0, 0, 400, [0.05, 0.1]);
    expect(temps(0, 0, 400, [0.7, 0.85]) - bien).toBeGreaterThan(0.25);
    const p = createPilot(piste, performanceDe(v));
    let envois = 0;
    let avant = false;
    for (let i = 0; i < 2400; i += 1) {
      p.step(DT, { ...GAZ, nos: i >> 2 }, v.kind);
      if (p.train.nos && !avant) envois += 1;
      avant = p.train.nos;
    }
    expect(envois).toBe(2);
    // Envoyé sur la ligne : il brûle en première.
    const [sans, avec] = [createPilot(piste, performanceDe(v)), createPilot(piste, performanceDe(v))];
    for (let i = 0; i < 45; i += 1) {
      sans.step(DT, GAZ, v.kind);
      avec.step(DT, { ...GAZ, nos: Math.min(1, i) }, v.kind);
    }
    expect(avec.train.nos).toBe(true);
    expect(avec.train.main).toMatchObject({ quoi: 'nos', note: 'rate' });
    expect(avec.motion.speed).toBeLessThanOrEqual(sans.motion.speed + 1e-9);
  });

  it('adversaire : même graine, même temps ; chaque niveau plus rapide que le précédent, par tous les temps', () => {
    const moyenne = (c: ConduiteDroite, distance: number, meteo: Weather) => {
      let somme = 0;
      for (let g = 1; g <= 12; g += 1) somme += tempsDroite(v, undefined, distance, c, g * 7919, meteo);
      return somme / 12;
    };
    const { facile, normal, difficile } = NIVEAUX_DROITE as Record<string, ConduiteDroite>;
    expect(tempsDroite(v, undefined, 400, normal, 5)).toBe(tempsDroite(v, undefined, 400, normal, 5));
    expect(tempsDroite(v, undefined, 400, normal, 5)).not.toBe(tempsDroite(v, undefined, 400, normal, 6));
    for (const meteo of ['sec', 'pluie', 'neige'] as const) {
      for (const distance of [400, 1000]) {
        const [f, n, d] = [moyenne(facile!, distance, meteo), moyenne(normal!, distance, meteo), moyenne(difficile!, distance, meteo)];
        expect(f - n).toBeGreaterThan(0.15);
        expect(n - d).toBeGreaterThan(0.05);
        if (meteo === 'sec') expect(d).toBeGreaterThan(tempsDroite(v, undefined, distance));
      }
    }
  });
});

describe('adversaire de ligne droite', () => {
  it('un réglage par niveau du duel', () => {
    expect(Object.keys(NIVEAUX_DROITE)).toEqual(NIVEAUX_DUEL.map((n) => n.id));
  });

  it('à ta mesure : ton véhicule de série, ou le plus proche en départ arrêté', () => {
    for (const v of VEHICLES) for (const meteo of ['sec', 'neige'] as const) expect(adversaireDeDroite(v, undefined, 400, ADVERSAIRES, meteo)?.vehicule).toBe(v.id);
    const cox = VEHICLES.find((v) => v.id === 'cox')!;
    const sansCox = ADVERSAIRES.filter((a) => a.vehicule !== 'cox');
    expect(adversaireDeDroite(cox, undefined, 400, sansCox)?.vehicule).toBe('van');
  });

  it('sur une vraie ligne droite, chacun garde sa voie d’un bout à l’autre', () => {
    const rail = createRail(miami as unknown as MapRoute);
    for (const v of VEHICLES) {
      for (const voie of [-2, 2]) {
        const p = createPiloteDroite(createPilot(rail, performanceDe(v)), CONDUITE_PARFAITE);
        remettreDroite(p, 1290, voie, 1000, 1);
        for (let i = 0; i < 60; i += 1) pasDroite(p, DT, true);
        for (let i = 0; i < 6000 && p.parcouru < 1000; i += 1) {
          expect(Math.abs(pasDroite(p, DT, false).offset - voie)).toBeLessThan(0.3);
          expect(p.pilot.contact).toBe(0);
        }
        expect(p.parcouru).toBeGreaterThanOrEqual(1000);
      }
    }
  });
});

it('« rapport suivant » ne compte que boîte à la main', () => {
  useDrive.setState({ input: { ...GAZ, manuelle: false } });
  useDrive.getState().fireRapport();
  expect(useDrive.getState().input.rapport).toBe(0);
  useDrive.setState({ input: GAZ });
  useDrive.getState().fireRapport();
  expect(useDrive.getState().input.rapport).toBe(1);
});
