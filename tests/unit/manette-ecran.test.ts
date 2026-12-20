import { afterEach, describe, expect, it, vi } from 'vitest';
import { entrerManette, quitterManette } from '../../src/ui/drive/manette.ts';

function telephone() {
  const ecran = Object.assign(new EventTarget(), {
    fullscreenElement: null as object | null,
    documentElement: { requestFullscreen: vi.fn(async () => { ecran.fullscreenElement = ecran.documentElement; }) },
    exitFullscreen: vi.fn(async () => { ecran.fullscreenElement = null; }),
  });
  const rotation = { lock: vi.fn(async () => {}), unlock: vi.fn() };
  vi.stubGlobal('document', ecran);
  vi.stubGlobal('screen', { orientation: rotation });
  return { ecran, rotation };
}

afterEach(async () => {
  await quitterManette();
  vi.unstubAllGlobals();
});

describe('retour au garage après le mode manette', () => {
  it('libère le paysage même si Android ne termine pas la demande de rotation', async () => {
    const { ecran, rotation } = telephone();
    const attente = Promise.withResolvers<void>();
    rotation.lock.mockReturnValueOnce(attente.promise);
    const entree = entrerManette();
    await Promise.resolve();
    expect(rotation.lock).toHaveBeenCalledWith('landscape');
    await quitterManette();
    expect(rotation.unlock).toHaveBeenCalledTimes(1);
    expect(ecran.exitFullscreen).toHaveBeenCalledTimes(1);
    expect(ecran.fullscreenElement).toBeNull();

    // La promesse de la première course est rejetée après la rotation de la seconde.
    expect(await entrerManette()).toBe(true);
    attente.reject(new Error('Rotation annulée'));
    expect(await entree).toBeUndefined();
    expect(ecran.fullscreenElement).toBe(ecran.documentElement);
    expect(rotation.unlock).toHaveBeenCalledTimes(1);
  });

  it('ferme une ouverture tardive sans demander de verrou après le retour', async () => {
    const { ecran, rotation } = telephone();
    const attente = Promise.withResolvers<void>();
    ecran.documentElement.requestFullscreen.mockReturnValueOnce(attente.promise);
    const entree = entrerManette();
    await quitterManette();
    ecran.fullscreenElement = ecran.documentElement;
    attente.resolve();
    expect(await entree).toBeUndefined();
    expect(ecran.exitFullscreen).toHaveBeenCalledTimes(1);
    expect(rotation.lock).not.toHaveBeenCalled();
  });

  it('préserve un plein écran préexistant quand la rotation est refusée', async () => {
    const { ecran, rotation } = telephone();
    ecran.fullscreenElement = ecran.documentElement;
    rotation.lock.mockRejectedValueOnce(new Error('Refus'));
    expect(await entrerManette()).toBe(false);
    expect(ecran.exitFullscreen).not.toHaveBeenCalled();
    expect(ecran.documentElement.requestFullscreen).not.toHaveBeenCalled();
  });

  it('suit un geste Retour du téléphone et ignore ensuite les sorties répétées', async () => {
    const { ecran, rotation } = telephone();
    expect(await entrerManette()).toBe(true);
    ecran.fullscreenElement = null;
    ecran.dispatchEvent(new Event('fullscreenchange'));
    expect(rotation.unlock).toHaveBeenCalledTimes(1);
    await quitterManette();
    expect(rotation.unlock).toHaveBeenCalledTimes(1);
    expect(ecran.exitFullscreen).not.toHaveBeenCalled();
  });
});
