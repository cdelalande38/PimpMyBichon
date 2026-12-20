// Mode manette de la sortie de nuit (§ 5.5) : plein écran, puis écran verrouillé en paysage, là où le
// navigateur le permet (PWA installée, Chrome sur Android). On en sort de la même façon (verrou levé,
// plein écran quitté), et toujours en rentrant au garage. Là où le verrou n'existe pas, l'entrée n'est
// pas proposée ; la disposition paysage de l'écran s'applique d'elle-même dès que l'écran est en
// paysage (src/ui/drive/drive.css). L'orientation « portrait » du manifeste ne change pas.

import { useSyncExternalStore } from 'react';

type Verrou = ScreenOrientation & { lock?: (orientation: string) => Promise<void>; unlock?: () => void };

function orientation(): Verrou | null {
  return typeof screen !== 'undefined' && screen.orientation ? (screen.orientation as Verrou) : null;
}

/** Le navigateur sait passer en plein écran et verrouiller l'orientation, sur un écran tactile. */
export function manettePossible(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  const o = orientation();
  return (
    typeof o?.lock === 'function' &&
    typeof document.documentElement.requestFullscreen === 'function' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  );
}

// Chrome Android peut déjà afficher le paysage alors que lock() attend toujours.
// La sortie doit pouvoir annuler la demande dès le premier appui, même dans ce cas.
let session: { ouvrePleinEcran: boolean; verrouDemande: boolean } | null = null;
const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((fn) => fn());

function surPleinEcran(): void {
  if (!document.fullscreenElement) void quitterManette();
}

/** L’appui a lancé le mode manette, y compris si le navigateur n’a pas encore confirmé la rotation. */
export function useManette(): boolean {
  return useSyncExternalStore(
    (fn) => {
      abonnes.add(fn);
      return () => abonnes.delete(fn);
    },
    () => session !== null,
    () => false,
  );
}

async function fermerPleinEcran(): Promise<void> {
  try {
    if (document.fullscreenElement === document.documentElement) await document.exitFullscreen();
  } catch {
    // Le navigateur a déjà commencé à sortir du plein écran.
  }
}

/** Faux en cas de refus, sans résultat si le joueur a annulé entre-temps. */
export async function entrerManette(): Promise<boolean | undefined> {
  if (session) return;
  const demande = { ouvrePleinEcran: !document.fullscreenElement, verrouDemande: false };
  session = demande;
  document.addEventListener('fullscreenchange', surPleinEcran);
  prevenir();
  try {
    if (demande.ouvrePleinEcran) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    if (session !== demande) {
      // Retour au garage pendant l'ouverture. Ne pas fermer une nouvelle partie.
      if (!session && demande.ouvrePleinEcran) await fermerPleinEcran();
      return;
    }
    const o = orientation();
    if (typeof o?.lock !== 'function') throw new Error('verrou absent');
    demande.verrouDemande = true;
    await o.lock('landscape');
    if (session === demande) return true;
  } catch {
    // unlock() peut rejeter l'ancienne promesse après le début d'une autre course.
    if (session !== demande) return;
    await quitterManette();
    return false;
  }
}

/** Libère uniquement ce que la session de jeu a demandé. */
export async function quitterManette(): Promise<void> {
  const demande = session;
  if (!demande) return;
  session = null;
  document.removeEventListener('fullscreenchange', surPleinEcran);
  if (demande.verrouDemande) {
    try {
      orientation()?.unlock?.();
    } catch {
      // Même si le verrou n'existe plus, il reste à quitter le plein écran.
    }
  }
  prevenir();
  if (demande.ouvrePleinEcran) await fermerPleinEcran();
}

/** Première manette physique branchée (API Gamepad), ou `null`. Chrome n'en montre une qu'après un appui sur un de ses boutons. */
export function premiereManette(): Gamepad | null {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
  for (const pad of navigator.getGamepads()) if (pad?.connected) return pad;
  return null;
}

/** Une manette physique est-elle branchée ? Suit les événements de connexion de l'API Gamepad. */
export function useManetteBranchee(): boolean {
  return useSyncExternalStore(
    (fn) => {
      window.addEventListener('gamepadconnected', fn);
      window.addEventListener('gamepaddisconnected', fn);
      return () => {
        window.removeEventListener('gamepadconnected', fn);
        window.removeEventListener('gamepaddisconnected', fn);
      };
    },
    () => premiereManette() !== null,
    () => false,
  );
}
