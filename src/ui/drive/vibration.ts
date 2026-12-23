// Vibrations du téléphone (réglage « Vibrations », src/state/settings.ts).

import { useSettings } from '../../state/store.ts';

/** Un ordinateur a la fonction sans avoir de quoi vibrer : il faut aussi un écran tactile. */
export function vibrationPossible(): boolean {
  return typeof navigator.vibrate === 'function' && navigator.maxTouchPoints > 0;
}

export function vibrer(motif: VibratePattern): void {
  if (vibrationPossible() && useSettings.getState().vibrations) navigator.vibrate(motif);
}
