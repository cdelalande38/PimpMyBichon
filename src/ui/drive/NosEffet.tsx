// NOS à l'écran (src/data/nos.ts) : pendant la poussée, les bords de l'image se teintent de bleu et
// s'assombrissent un peu ; le flou et les traits de vitesse sont dans l'image elle-même
// (src/drive/scene/defilement.ts). Rien n'est dessiné hors poussée (`hidden`). Lu à chaque image sur `liveNos`,
// sans rendu React ; réécrit seulement quand la valeur change d'un cran.
// L'élément publie `data-nos-effet` (« oui » tant que l'effet est posé) pour les parcours.

import { useRef } from 'react';
import { liveNos, NOS_SEUIL } from '../../data/nos.ts';
import { useBoucleImage } from './CompteTours.tsx';

/** Crans de réécriture : 1/40 de la teinte. */
const CRAN = 40;

export function NosEffet() {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef({ teinte: -1, pose: false });
  useBoucleImage(() => {
    const el = ref.current;
    if (!el) return;
    const s = shown.current;
    const pose = liveNos.teinte > NOS_SEUIL;
    if (pose !== s.pose) {
      s.pose = pose;
      el.hidden = !pose;
      el.dataset.nosEffet = pose ? 'oui' : 'non';
    }
    if (!pose) return;
    const teinte = Math.round(liveNos.teinte * CRAN);
    if (teinte !== s.teinte) el.style.setProperty('--nos-teinte', String((s.teinte = teinte) / CRAN));
  });
  return <div ref={ref} className="drive-nos-effet" aria-hidden="true" data-nos-effet="non" hidden />;
}
