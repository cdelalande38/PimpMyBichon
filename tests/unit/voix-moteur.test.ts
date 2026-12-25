// Voix du moteur (src/data/voixMoteur.ts) : chaque ligne d'échappement et chaque pièce qui fait du bruit
// change le son, dans des bornes, et un moteur sans turbo ne siffle jamais.

import { describe, expect, it } from 'vitest';
import { LIGNES_ECHAPPEMENT } from '../../src/data/echappement.ts';
import { cleMoteur, familleById } from '../../src/data/moteurs.ts';
import { cleNiveau, niveauxDe } from '../../src/data/optimisation.ts';
import { VEHICLES } from '../../src/data/vehicles.ts';
import { VOIX_ORIGINE, voixMoteur, type VoixMoteur } from '../../src/data/voixMoteur.ts';

/** Pièces dont le travail s'entend ; les autres (carter, couvercles, rotation…) ne changent que l'allure ou le poids. */
const SONORES = ['echappement', 'culasses', 'cylindree', 'filtre', 'admission', 'carburation', 'allumage', 'injection'];
const cles = Object.keys(VOIX_ORIGINE) as (keyof VoixMoteur)[];
const total = (voix: VoixMoteur) => cles.reduce((somme, cle) => somme + voix[cle], 0);
const borne = (voix: VoixMoteur) => cles.every((cle) => voix[cle] >= 0 && voix[cle] <= 1.2);

describe('voix du moteur', () => {
  it('sans préparation : la voix d’origine, le turbo d’usine en plus', () => {
    for (const { id, engine } of VEHICLES) {
      const { turbo, ...reste } = voixMoteur(engine, undefined);
      expect({ ...reste, turbo: 0 }, id).toEqual(VOIX_ORIGINE);
      expect(turbo > 0, id).toBe(engine?.boost === 'turbo');
    }
  });

  it('chaque ligne d’échappement a sa voix ; la plus libre pétarade le plus', () => {
    const { engine } = VEHICLES[0]!;
    const voix = LIGNES_ECHAPPEMENT.map(({ id }) => voixMoteur(engine, { parts: { echappement: id } }));
    expect(new Set(voix.map((v) => JSON.stringify(v))).size).toBe(voix.length);
    const [origine, feutree, , libre] = voix;
    expect(feutree!.ouverture).toBeLessThan(origine!.ouverture);
    for (const autre of voix) expect(libre!.petarades).toBeGreaterThanOrEqual(autre.petarades);
  });

  for (const { id, engine } of VEHICLES) {
    const famille = engine?.model ? familleById(engine.model) : undefined;
    if (!engine || !famille) continue;
    it(`${id} : chaque pièce travaillée s’entend, tout monté reste dans les bornes`, () => {
      const usine = total(voixMoteur(engine, undefined));
      const tout: Record<string, string> = { echappement: 'libre', [cleMoteur('filtres')]: 'cornets', reprog: 'stage3', carbu: 'double-carbu' };
      for (const piece of famille.pieces) {
        for (const niveau of niveauxDe(piece)) {
          tout[cleNiveau(piece.id)] = niveau.id;
          if (SONORES.includes(piece.optimisation ?? '')) expect(total(voixMoteur(engine, { parts: { [cleNiveau(piece.id)]: niveau.id } })), `${piece.id} ${niveau.id}`).toBeGreaterThan(usine);
        }
      }
      const voix = voixMoteur(engine, { parts: tout });
      expect(borne(voix)).toBe(true);
      expect(voix.grosseur).toBeGreaterThan(1);
      expect(voix.petarades).toBeGreaterThan(0.7);
      if (engine.boost !== 'turbo') expect(voix.turbo).toBe(0);
    });
  }
});
