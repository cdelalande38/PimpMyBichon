// Le cadre d'une scène de l'histoire et ses décors plein écran, communs à l'intro (Intro.tsx) et aux saisons (Scenes.tsx).
// Un <dialog> modal : le reste de l'app est hors d'atteinte, Échap et le geste retour passent la scène. Un appui
// n'importe où, Entrée, Espace ou la flèche droite avancent ; « Passer » est toujours en haut à droite.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { useMediaQuery } from '../../app/useMediaQuery.ts';
import { DECOR_GARAGE } from '../../data/histoire.ts';
import { mapById, mapFileUrl } from '../../data/maps.ts';
import { resolveVehicle } from '../../data/vehicles.ts';
import { useBuilds } from '../../state/builds.ts';
import { Apercu } from '../catalogue/Apercu.tsx';
import { FOND_GARAGE } from '../tuto/Chargement.tsx';
import './scenes.css';

/** Double appui sur le bouton qui a ouvert la scène : il ne doit pas en sauter le début. */
const GARDE_MS = 400;

/** L'image d'un décor pour cette orientation, telle que les écrans de chargement la montrent ; `null` : il n'en a pas. */
function fondDe(id: string, orientation: 'portrait' | 'paysage'): string | null {
  if (id === DECOR_GARAGE) return FOND_GARAGE[orientation];
  const carte = mapById(id);
  return carte?.fond ? mapFileUrl(carte, carte.fond[orientation]) : null;
}

/** Charge et décode d'avance les images des décors ; une image qui manque ne retient rien. */
export function usePrechargement(decors: readonly string[]): void {
  const orientation = useMediaQuery('(orientation: portrait)') ? 'portrait' : 'paysage';
  const cle = decors.join('|');
  useEffect(() => {
    const images = [...new Set(cle.split('|'))].flatMap((id) => {
      const src = fondDe(id, orientation);
      if (!src) return [];
      const image = new Image();
      image.src = src;
      image.decode().catch(() => undefined);
      return image;
    });
    // Gardées tant que la scène dure : le décodage n'est pas à refaire à la coupe.
    return () => void images.splice(0);
  }, [cle, orientation]);
}

/** Un décor plein écran : la petite vue du catalogue tout de suite (elle est toujours là, même hors ligne), la grande dès qu'elle arrive. */
export function Decor({ id }: { id: string }) {
  const orientation = useMediaQuery('(orientation: portrait)') ? 'portrait' : 'paysage';
  const vehicule = resolveVehicle(useBuilds((state) => state.current)).id;
  const [vue, setVue] = useState<string | null>(null);
  const src = fondDe(id, orientation);
  return (
    <div className="decor" data-decor={id} data-vu={vue === src || undefined}>
      <Apercu type={id === DECOR_GARAGE ? 'garage' : 'lieu'} id={id === DECOR_GARAGE ? vehicule : id} />
      {src && <img key={src} className="decor-grand" src={src} alt="" draggable={false} onLoad={() => setVue(src)} />}
    </div>
  );
}

/** Le cadre commun : dialogue modal, « Passer », et les gestes qui avancent. */
export function Cadre({ nom, className, onSuivant, onPasser, children, ...reste }: { nom: string; className: string; onSuivant: () => void; onPasser: () => void; children: ReactNode; style?: CSSProperties }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const ouverture = useRef(0);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    ouverture.current = performance.now();
    element?.focus({ preventScroll: true });
    return () => {
      if (element?.open) element.close();
    };
  }, []);
  // Le focus sur ce qui avance dès qu'il paraît, jamais sur « Passer ».
  useLayoutEffect(() => {
    const element = dialog.current;
    const actif = document.activeElement;
    if (actif === element || !element?.contains(actif)) (element?.querySelector<HTMLElement>('[data-avancer]') ?? element)?.focus({ preventScroll: true });
  });
  const avancer = () => {
    if (performance.now() - ouverture.current > GARDE_MS) onSuivant();
  };
  const surBouton = (event: MouseEvent | KeyboardEvent) => event.target instanceof Element && event.target.closest('button') !== null;
  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className={`scene ${className}`}
      aria-label={nom}
      {...reste}
      onCancel={(event) => {
        event.preventDefault();
        onPasser();
      }}
      // Un second geste retour ferme sans prévenir : la scène est finie.
      onClose={(event) => {
        if (!event.currentTarget.open) onPasser();
      }}
      onClick={(event) => {
        if (!surBouton(event)) avancer();
      }}
      onKeyDown={(event) => {
        const touche = event.key === 'ArrowRight' || ((event.key === 'Enter' || event.key === ' ') && !surBouton(event));
        if (!touche) return;
        event.preventDefault();
        if (!event.repeat) avancer();
      }}
    >
      {children}
      <button type="button" className="btn scene-passer" onClick={onPasser}>
        Passer
      </button>
    </dialog>
  );
}
