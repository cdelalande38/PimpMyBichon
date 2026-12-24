// La sortie et la veille du téléphone : page cachée (appel, écran éteint), la course revient en pause ; et
// l'écran ne s'éteint pas tant qu'on est en sortie (Screen Wake Lock), là où le navigateur le propose.

import { useDrive } from '../../state/drive.ts';

/**
 * Page cachée, la sortie s'arrête. Une course en cours reste en pause au retour, le joueur la reprend ;
 * ailleurs (aperçu, arrivée, chargement), rien ne propose « Reprendre » : elle repart seule.
 */
export function brancherPauseCachee(doc: Document = document): () => void {
  let reprendre = false;
  const change = () => {
    const drive = useDrive.getState();
    if (doc.hidden && !drive.paused) {
      const { ready, failed, finished } = drive.telemetry;
      reprendre = drive.apercu || drive.fin !== null || !ready || failed || !!finished;
      drive.setPaused(true);
    } else if (!doc.hidden && reprendre) {
      reprendre = false;
      drive.setPaused(false);
    }
  };
  doc.addEventListener('visibilitychange', change);
  return () => doc.removeEventListener('visibilitychange', change);
}

/** Tient l'écran allumé jusqu'à l'appel rendu. Le navigateur lâche le verrou page cachée : on le redemande au retour. */
export function garderEcranAllume(doc: Document = document, nav: Navigator = navigator): () => void {
  let verrou: WakeLockSentinel | null = null;
  let fini = false;
  const lacher = (v: WakeLockSentinel | null) => void v?.release().catch(() => {});
  const tenir = () => {
    if (doc.hidden) return;
    // Refusé (batterie faible) ou inconnu du navigateur : l'écran suit ses réglages, sans erreur.
    void nav.wakeLock?.request('screen').then(
      (v) => {
        if (fini) lacher(v);
        else verrou = v;
      },
      () => {},
    );
  };
  doc.addEventListener('visibilitychange', tenir);
  tenir();
  return () => {
    fini = true;
    doc.removeEventListener('visibilitychange', tenir);
    lacher(verrou);
  };
}
