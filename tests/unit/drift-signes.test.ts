// Le compteur du drift (src/ui/drive/driftSignes.ts, vibration.ts) : la jauge d'angle avertit avant que l'arrière soit
// perdu, la ligne et sa barre disent l'état du moment, une seule annonce par image, la prochaine médaille.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { DRIFT, SURVIRAGE } from '../../src/data/adherence.ts';
import { RETOURS_DRIFT, SONS_INTERFACE } from '../../src/data/bruitages.ts';
import { paliersDrift, POINTS_DRIFT } from '../../src/data/drift.ts';
import { createEtatDrift } from '../../src/jeu/drift.ts';
import { useSettings } from '../../src/state/store.ts';
import { barreDrift, JAUGES, retourDrift, signeDrift, suiteDrift, versMedaille, zoneAngle } from '../../src/ui/drive/driftSignes.ts';
import { vibrer } from '../../src/ui/drive/vibration.ts';

describe('jauge d’angle', () => {
  const { car, bike } = JAUGES;
  it('vert dès que la glisse compte, rouge avant que l’arrière soit perdu', () => {
    expect(zoneAngle(0.05, 0, car, 'droit')).toBe('droit');
    expect(zoneAngle(POINTS_DRIFT.angleMin, 0, car, 'droit')).toBe('bon');
    expect(zoneAngle(-DRIFT.angle, 0, car, 'bon')).toBe('bon');
    expect(zoneAngle(-DRIFT.lache, 0, car, 'bon')).toBe('rouge');
    expect(car.rouge).toBeGreaterThan(DRIFT.angle);
    expect(car.rouge).toBeLessThan(DRIFT.lache);
    expect(car.bout).toBe(SURVIRAGE.teteAQueue);
  });

  it('l’alerte prend de l’avance quand l’angle s’ouvre vite, d’un côté comme de l’autre, et tient un peu', () => {
    for (const cote of [1, -1]) {
      expect(zoneAngle(cote * DRIFT.angle, cote * 2, car, 'bon')).toBe('rouge');
      // Il se referme : plus de danger.
      expect(zoneAngle(cote * DRIFT.angle, cote * -2, car, 'rouge')).toBe('bon');
      expect(zoneAngle(cote * DRIFT.angle, cote * 0.8, car, 'bon')).toBe('bon');
      expect(zoneAngle(cote * DRIFT.angle, cote * 0.8, car, 'rouge')).toBe('rouge');
    }
  });

  it('une moto ne part pas en toupie : jamais de rouge', () => {
    expect(zoneAngle(bike.bout, 5, bike, 'bon')).toBe('bon');
  });
});

describe('ligne et barre', () => {
  const glisse = { ...createEtatDrift(), cote: 1 };
  it('se redresser passe avant tout, puis le plein tarif, l’enchaînement, hors virage', () => {
    expect(signeDrift({ ...glisse, virage: true }, 'rouge')).toBe('redresse');
    expect(signeDrift({ ...glisse, virage: true, mult: 3, depuis: 0 }, 'bon')).toBe('plein');
    expect(signeDrift({ ...glisse, mult: 3, depuis: 0.4 }, 'bon')).toBe('enchaine');
    expect(signeDrift(glisse, 'bon')).toBe('hors');
    expect(signeDrift({ ...glisse, mult: 3, depuis: 0.4, chauffe: POINTS_DRIFT.pneus.cuits + 0.1 }, 'bon')).toBe('cuit');
    expect(signeDrift({ ...glisse, cote: 0, mult: 3, depuis: 0.4 }, 'droit')).toBe('enchaine');
    expect(signeDrift({ ...glisse, cote: 0 }, 'rouge')).toBe('');
  });

  it('la barre : temps qui reste, sinon avancement vers le cran', () => {
    expect(barreDrift({ depuis: 0, progres: 0.2 }, 'enchaine')).toBe(1);
    expect(barreDrift({ depuis: POINTS_DRIFT.enchainement, progres: 0.2 }, 'enchaine')).toBe(0);
    expect(barreDrift({ depuis: Infinity, progres: 0.2 }, 'plein')).toBe(0.2);
  });
});

it('au bout de la ligne : le cran d’après, jamais pris pour celui en cours ; à enchaîner, celui du prochain drift', () => {
  expect(suiteDrift({ mult: 1 }, 'plein')).toBe('puis ×2');
  expect(suiteDrift({ mult: 4 }, 'hors')).toBe('puis ×5');
  expect(suiteDrift({ mult: POINTS_DRIFT.multMax }, 'plein')).toBe('max');
  expect(suiteDrift({ mult: 3 }, 'enchaine')).toBe('×3');
  expect(suiteDrift({ mult: 3 }, 'redresse')).toBe('');
});

describe('retours', () => {
  it('une annonce par image, la plus forte ; rien pour un drift trop petit', () => {
    const e = createEtatDrift();
    expect(retourDrift(0, 1, e)).toBeNull();
    expect(retourDrift(0, 1, { ...e, fins: 1, dernier: 200 })).toBe('compte');
    expect(retourDrift(0, 1, { ...e, fins: 1, dernier: 200, mult: 2 })).toBe('cran');
    expect(retourDrift(0, 3, { ...e, fins: 1, dernier: -200, mult: 1 })).toBe('perdu');
    expect(retourDrift(0, 1, { ...e, fins: 1, dernier: POINTS_DRIFT.affichage - 1 })).toBeNull();
    // Remis à zéro au départ d'une course, chaîne retombée : rien.
    expect(retourDrift(4, 3, e)).toBeNull();
  });

  it('chacun a sa prise du dépôt et sa vibration, à part des autres', () => {
    const retours = Object.values(RETOURS_DRIFT);
    expect(new Set(retours.map((r) => `${SONS_INTERFACE[r.son].emplacement} ${SONS_INTERFACE[r.son].hauteur ?? 1}`)).size).toBe(retours.length);
    for (const r of retours) expect([r.vibration].flat().reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(150);
  });
});

describe('vibration', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    useSettings.getState().reset();
  });

  it('un coup quand le téléphone sait vibrer, rien une fois le réglage coupé ni sur un ordinateur', () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate, maxTouchPoints: 5 });
    vibrer(25);
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(25);
    useSettings.getState().change('vibrations', false);
    vibrer(25);
    useSettings.getState().change('vibrations', true);
    vi.stubGlobal('navigator', { vibrate, maxTouchPoints: 0 });
    vibrer(25);
    vi.stubGlobal('navigator', { maxTouchPoints: 5 });
    vibrer(25);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });
});

it('dit la prochaine médaille et ce qui manque', () => {
  const paliers = paliersDrift(1000);
  expect(versMedaille(0, paliers)).toBe('Encore 300 pour le bronze');
  expect(versMedaille(300, paliers)).toBe('Encore 200 pour l’argent');
  expect(versMedaille(999, paliers)).toBe('Encore 1 pour l’or');
  expect(versMedaille(1000, paliers)).toBe('L’or est à toi !');
});
