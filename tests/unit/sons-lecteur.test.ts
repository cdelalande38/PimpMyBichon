// Lecteur des sons de moteur (src/audio/engine/) : passage du ralenti aux cycles, plage jouable, montée et
// chute du régime, turbo ; et contrôle statique : aucune source synthétique dans la chaîne moteur (§ 9).
// Le lecteur par cycles a ses tests : sons-cycles.test.ts.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dbToGain, galop, niveauTours, partCycles, plageMoteur, playbackRateFor, stepRpm, suivreCharge, suivrePression } from '../../src/audio/engine/mix.ts';
import { soundCreditsText } from '../../src/audio/engine/manifeste.ts';
import { findSynthesis } from '../../tools/lib/audio.mjs';

const PLAGE = { min: 1000, max: 6000 };

describe('ralenti et cycles', () => {
  it('borne l’accord du ralenti à ± 25 % autour du régime enregistré', () => {
    expect(playbackRateFor(2200, 2000)).toBeCloseTo(1.1);
    expect(playbackRateFor(9000, 2000)).toBe(1.25);
    expect(playbackRateFor(100, 2000)).toBe(0.75);
    expect(playbackRateFor(Number.NaN, 2000)).toBe(1);
  });

  it('plage jouable : du ralenti au plus haut cycle en charge, à peine dépassé ; sans cycles, le ralenti seul', () => {
    const { min, max } = plageMoteur(850, [{ couche: 'on', regimes: [2000, 6000, 4000] }, { couche: 'off', regimes: [7000] }]);
    expect(min).toBe(850);
    expect(max).toBeGreaterThanOrEqual(6000);
    expect(max).toBeLessThan(6600);
    expect(plageMoteur(850)).toEqual({ min: 850, max: 850 * 1.25 });
  });

  it('au ralenti la boucle seule, dans les tours les cycles seuls, plus fort en haut', () => {
    expect(partCycles(900, 900)).toBe(0);
    expect(partCycles(1400, 900)).toBe(1);
    expect(partCycles(1150, 900)).toBeGreaterThan(0);
    expect(partCycles(1150, 900)).toBeLessThan(1);
    expect(dbToGain(niveauTours(1))).toBe(1);
    expect(niveauTours(0.2)).toBeLessThan(niveauTours(0.8));
  });

  it('galop du ralenti : borné, et jamais régulier', () => {
    const t = Array.from({ length: 400 }, (_, i) => galop(i / 20));
    expect(Math.max(...t.map(Math.abs))).toBeLessThanOrEqual(1);
    expect(Math.max(...t) - Math.min(...t)).toBeGreaterThan(1);
  });
});

describe('régime du garage', () => {
  it('prend ses tours en moins d’une seconde, sans dépasser', () => {
    let rpm = 1000;
    let t = 0;
    for (; rpm < 6000 && t < 3; t += 0.04) rpm = stepRpm(rpm, true, PLAGE, 0.04);
    expect(rpm).toBe(6000);
    expect(t).toBeGreaterThan(0.4);
    expect(t).toBeLessThan(1);
  });

  it('les perd en roue libre : vite d’abord, puis de moins en moins, jusqu’au ralenti', () => {
    const chute = [6000];
    for (let i = 0; i < 80; i += 1) chute.push(stepRpm(chute.at(-1)!, false, PLAGE, 0.04));
    expect(chute[0]! - chute[1]!).toBeGreaterThan(3 * (chute[20]! - chute[21]!));
    expect(chute.at(-1)).toBe(1000);
  });
});

describe('crédits des sons', () => {
  it('cite auteur, source et licence, sans adresse', () => {
    const text = soundCreditsText([{ famille: 'x', nom: 'Le moteur', auteur: 'Quelqu’un', licence: 'CC-BY-4.0', source: 'Freesound 1', emplacements: ['start', 'decharge-1', 'cycles'] }]);
    expect(text).toContain('Le moteur, démarrage et décharge du turbo et moteur dans les tours : prise de Quelqu’un (Freesound 1), CC BY 4.0.');
    expect(text).not.toMatch(/https?:|www\./);
    expect(soundCreditsText([])).toBe('');
  });
});

describe('aucune source synthétique dans src/audio/engine/', () => {
  const dir = join(process.cwd(), 'src', 'audio', 'engine');
  const files = readdirSync(dir).filter((name) => /\.(ts|tsx|js|mjs)$/.test(name));
  // Au-delà des oscillateurs (tools/lib/audio.mjs) : pas de tampon écrit à la main, pas de
  // bruit fabriqué. Le seul traitement échantillon par échantillon relit les vraies prises (cycles.ts).
  const HANDMADE = /createBuffer\s*\(|new\s+AudioBuffer\b|copyToChannel|createScriptProcessor|Math\.random\(\)\s*\*\s*2\s*-\s*1/;
  // Le lecteur par cycles relit une prise décodée dans le fil audio ; personne d'autre n'y touche.
  const RELECTURE = /getChannelData|AudioWorklet/;

  it('a des fichiers à contrôler', () => {
    expect(files).toContain('lecteur.ts');
  });

  for (const name of files) {
    it(`${name} : ni oscillateur, ni onde périodique, ni source constante, ni tampon fabriqué`, () => {
      const text = readFileSync(join(dir, name), 'utf8');
      for (const line of text.split('\n')) {
        expect(findSynthesis(line), line).toEqual([]);
        expect(HANDMADE.test(line), line).toBe(false);
        if (!['lecteur.ts', 'cycles.worklet.ts'].includes(name)) expect(RELECTURE.test(line), line).toBe(false);
      }
    });
  }
});

describe('réponse du moteur aux gaz', () => {
  it('marque la coupure de charge sans étouffer le ralenti ni le plein gaz', () => {
    const relache = suivreCharge(1, 0.1);
    expect(relache).toBeLessThan(0.4);
    expect(suivreCharge(relache, 1)).toBeGreaterThan(relache);
  });

  it('le turbo met du temps à prendre sa pression, et la perd plus vite', () => {
    let pression = 0;
    for (let i = 0; i < 6; i += 1) pression = suivrePression(pression, 1, 0.9);
    expect(pression).toBeLessThan(0.6);
    for (let i = 0; i < 40; i += 1) pression = suivrePression(pression, 1, 0.9);
    expect(pression).toBeGreaterThan(0.95);
    expect(suivrePression(0, 1, 0.9)).toBeLessThan(1 - suivrePression(1, 0, 0.9));
    expect(suivrePression(0, 0, 1)).toBe(0);
  });
});
