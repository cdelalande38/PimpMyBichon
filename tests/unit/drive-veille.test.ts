// Veille du téléphone pendant une sortie (src/ui/drive/veille.ts) : la course revient en pause, l'aperçu repart
// seul, et l'écran reste allumé jusqu'à la sortie.
import { describe, expect, it, vi } from 'vitest';
import { IDLE_TELEMETRY, useDrive } from '../../src/state/drive.ts';
import { brancherPauseCachee, garderEcranAllume } from '../../src/ui/drive/veille.ts';

function page() {
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const voir = (hidden: boolean) => {
    doc.hidden = hidden;
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  return { doc: doc as unknown as Document, voir };
}

describe('page cachée en sortie', () => {
  it('la course reste en pause au retour ; l’aperçu repart seul', () => {
    const { doc, voir } = page();
    const debrancher = brancherPauseCachee(doc);
    for (const [apercu, enPause] of [[false, true], [true, false]] as const) {
      useDrive.setState({ apercu, paused: false, fin: null, telemetry: { ...IDLE_TELEMETRY, ready: true } });
      voir(true);
      expect(useDrive.getState().paused).toBe(true);
      voir(false);
      expect(useDrive.getState().paused, `aperçu ${apercu}`).toBe(enPause);
    }
    debrancher();
  });

  it('demande l’écran allumé, le redemande au retour, le rend à la sortie ; sans la fonction, rien', async () => {
    const { doc, voir } = page();
    const release = vi.fn(async () => {});
    const request = vi.fn(async () => ({ release }));
    const lacher = garderEcranAllume(doc, { wakeLock: { request } } as unknown as Navigator);
    voir(true);
    voir(false);
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(2);
    lacher();
    expect(release).toHaveBeenCalledTimes(1);
    voir(false);
    expect(request).toHaveBeenCalledTimes(2);
    expect(() => garderEcranAllume(doc, {} as Navigator)()).not.toThrow();
  });
});
