// Commandes au doigt de la sortie de nuit (§ 5.5), à la main : le manche virtuel et les boutons tenus
// de la manette en paysage. Chaque doigt a son identifiant (événements pointeur) : le manche sous un
// pouce, un bouton sous l'autre, et un doigt levé ne relâche que ce qu'il tenait.
//
// - `MANUEL` mêle ce que tiennent les doigts (manche, GAZ, FREIN, DRIFT) et l'écrit d'un coup dans le store
//   (`setManual`) : gaz et frein, le plus fort des deux sources ; placement, celui du manche ; DRIFT tenu
//   vaut plein gaz.
// - `MancheDessin` : la base apparaît sous le pouce posé, le bouton suit le doigt dans le rayon ; repères
//   « GAZ » en haut, « FREIN » en bas ; il s'efface quand le doigt se lève. Au format Drift en portrait, le
//   pouce poussé plus haut que Gaz tient DRIFT, sans lâcher ni le gaz ni la direction. Mis à jour par
//   référence à chaque mouvement, sans rendu React.
// - `Amorce` : tant qu'on ne roule pas, dit où poser le pouce.
// - `usePave` : glissés du pouce droit entre les pédales, le drift et le NOS.
// - `useAppui` : un bouton qui répond aussi sous un second doigt (le navigateur n'envoie de « click »
//   qu'au premier doigt posé).
// - `useManettePhysique` : une manette branchée (API Gamepad) est lue à chaque image, à la main, dans
//   la même boucle que le compte-tours : gâchettes gaz et frein, manche gauche la direction, NOS, DRIFT, rapport ; Start met en pause (`usePauseManette`).
// - `useClavier`, `useToucheLancement` : sur un ordinateur, les flèches ou le pavé Z Q S D conduisent,
//   Espace ou Maj tire le NOS, Entrée lance la course (./clavier.ts ; demande du 19 novembre 2026).

import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { livePilot, useDrive } from '../../state/drive.ts';
import { appuyer, avancerClavier, etatClavierVide, relacher, tient, TOUCHES_LANCEMENT, toutRelacher } from './clavier.ts';
import { useBoucleImage } from './CompteTours.tsx';
import { BOUTON_PAUSE, boutonDeLancement, boutonManche, directionSouris, driftAuManche, SOURIS, lireManche, lireManettePhysique, MANCHE, type LectureManche } from './manche.ts';
import { premiereManette } from './manette.ts';

/** Ce que tiennent les doigts, à la main. */
export const MANUEL: { stick: LectureManche & { drift: boolean }; pad: LectureManche & { nos: boolean; rapport: boolean; drift: boolean }; clavier: LectureManche & { drift: boolean; tenu: boolean }; gaz: boolean; frein: boolean; drift: boolean } = {
  stick: { throttle: 0, brake: 0, steer: 0, drift: false },
  pad: { throttle: 0, brake: 0, steer: 0, nos: false, rapport: false, drift: false },
  clavier: { throttle: 0, brake: 0, steer: 0, drift: false, tenu: false },
  gaz: false,
  frein: false,
  drift: false,
};

/** Les pédales et le manche partagent la même direction analogique. */
export function appliquerManuel(): void {
  const m = MANUEL;
  const steer = m.stick.steer !== 0 ? m.stick.steer : m.pad.steer !== 0 ? m.pad.steer : m.clavier.steer;
  const drift = m.drift || m.stick.drift || m.pad.drift || m.clavier.drift;
  useDrive.getState().setManual({
    throttle: Math.max(m.stick.throttle, m.pad.throttle, m.clavier.throttle, m.gaz || drift ? 1 : 0),
    brake: Math.max(m.stick.brake, m.pad.brake, m.clavier.brake, m.frein ? 1 : 0),
    reverse: m.frein || m.pad.brake > 0.1 || m.clavier.brake > 0 || undefined,
    drift: drift || undefined,
    steer,
  });
}

/** Tout lâché (changement de mode, écran démonté). */
export function lacherManuel(): void {
  MANUEL.stick.throttle = 0;
  MANUEL.stick.brake = 0;
  MANUEL.stick.steer = 0;
  MANUEL.stick.drift = false;
  MANUEL.pad.throttle = 0;
  MANUEL.pad.brake = 0;
  MANUEL.pad.steer = 0;
  MANUEL.pad.nos = false;
  MANUEL.pad.rapport = false;
  MANUEL.pad.drift = false;
  MANUEL.clavier.throttle = 0;
  MANUEL.clavier.brake = 0;
  MANUEL.clavier.steer = 0;
  MANUEL.clavier.drift = false;
  MANUEL.clavier.tenu = false;
  MANUEL.gaz = false;
  MANUEL.frein = false;
  MANUEL.drift = false;
}

/**
 * Manette physique (API Gamepad) : lue à chaque image tant qu'une est branchée et qu'on conduit à la
 * main ; rien n'est écrit tant qu'elle ne donne rien. Aucune marque n'est nommée.
 */
export function useManettePhysique(main: boolean): void {
  const etat = useRef({ branchee: false, vide: true, nos: false, rapport: false, drift: false });
  useEffect(() => {
    const suivre = () => {
      const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
      etat.current.branchee = pads.some((pad) => pad?.connected);
      if (!etat.current.branchee && !etat.current.vide) {
        Object.assign(MANUEL.pad, { throttle: 0, brake: 0, steer: 0, nos: false, rapport: false, drift: false });
        etat.current.vide = true;
        appliquerManuel();
      }
    };
    suivre();
    window.addEventListener('gamepadconnected', suivre);
    window.addEventListener('gamepaddisconnected', suivre);
    return () => {
      window.removeEventListener('gamepadconnected', suivre);
      window.removeEventListener('gamepaddisconnected', suivre);
    };
  }, []);
  useBoucleImage(() => {
    const e = etat.current;
    if (!e.branchee) return;
    if (!main) {
      // Pas à la main : le bouton qui rend le volant (ou lance la course) ne tire pas le NOS en passant.
      e.nos = premiereManette()?.buttons[0]?.pressed ?? false;
      e.drift = premiereManette()?.buttons[1]?.pressed ?? false;
      return;
    }
    const pad = premiereManette();
    if (!pad) return;
    const lu = lireManettePhysique(pad, MANUEL.pad);
    const vide = lu.throttle === 0 && lu.brake === 0 && lu.steer === 0 && !lu.drift;
    // Écrit tant qu'elle donne quelque chose, et une fois encore quand elle retombe à zéro.
    if (!vide || !e.vide) appliquerManuel();
    e.vide = vide;
    if (lu.nos && !e.nos) useDrive.getState().fireNos();
    e.nos = lu.nos;
    if (lu.rapport && !e.rapport) useDrive.getState().fireRapport();
    e.rapport = lu.rapport;
    // Comme le bouton à l'écran : l'appui lance la glisse, le bouton tenu la garde (MANUEL.pad.drift).
    if (lu.drift && !e.drift) livePilot.current?.demanderDrift?.();
    e.drift = lu.drift;
  });
}

/**
 * Start d'une manette physique : ouvre et ferme la pause tant que `actif` est vrai. Sa propre boucle, seulement
 * manette branchée : celle de `useBoucleImage` s'arrête en pause. Un Start déjà tenu (celui qui a lancé la
 * course) ne compte pas.
 */
export function usePauseManette(actif: boolean): void {
  const voulu = useRef(actif);
  useEffect(() => {
    voulu.current = actif;
  });
  useEffect(() => {
    let frame = 0;
    let tenu = true;
    let avant = false;
    const boucle = () => {
      const presse = premiereManette()?.buttons[BOUTON_PAUSE]?.pressed ?? false;
      if (presse && !tenu && avant && voulu.current && !document.querySelector('dialog[open], [role="dialog"]')) {
        const drive = useDrive.getState();
        drive.setPaused(!drive.paused);
      }
      tenu = presse;
      avant = voulu.current;
      frame = requestAnimationFrame(boucle);
    };
    const suivre = () => {
      const branchee = premiereManette() !== null;
      if (branchee && frame === 0) frame = requestAnimationFrame(boucle);
      if (!branchee && frame !== 0) {
        cancelAnimationFrame(frame);
        frame = 0;
        tenu = true;
      }
    };
    suivre();
    window.addEventListener('gamepadconnected', suivre);
    window.addEventListener('gamepaddisconnected', suivre);
    return () => {
      window.removeEventListener('gamepadconnected', suivre);
      window.removeEventListener('gamepaddisconnected', suivre);
      cancelAnimationFrame(frame);
    };
  }, []);
}

/** Vrai si la touche s'adresse à un champ, à un bouton (Espace, Entrée) ou à une fenêtre ouverte : le clavier ne conduit pas. */
export function toucheAilleurs(event: KeyboardEvent, enCourse = false): boolean {
  if (event.ctrlKey || event.altKey || event.metaKey) return true;
  if (document.querySelector('dialog[open]')) return true;
  const cible = event.target instanceof HTMLElement ? event.target : null;
  if (!cible) return false;
  if (cible.isContentEditable || cible.closest('input, textarea, select, [role="slider"]')) return true;
  // Espace et Entrée gardent leur rôle sur un bouton qui a le focus ; les flèches et les lettres conduisent.
  // Sauf Espace en pleine course : un bouton cliqué à la souris garde le focus, et Espace doit rester le NOS.
  if (cible.closest('button, a[href], [role="button"]') === null) return false;
  if (event.code === 'Space') return !enCourse;
  return event.code === 'Enter' || event.code === 'NumpadEnter';
}

/**
 * Le clavier, à la main : les flèches ou le pavé de gauche (Z Q S D sur un clavier français) pour le
 * gaz, le frein et la direction, X pour DRIFT, Espace ou Maj pour le NOS, E pour le rapport suivant (./clavier.ts). Le braquage monte et revient
 * dans la boucle d'image ; rien n'est écrit tant que le clavier ne donne rien.
 */
export function useClavier(main: boolean): void {
  const etat = useRef(etatClavierVide());
  const suivi = useRef({ vide: true, avant: 0 });
  const aLaMain = useRef(main);
  useEffect(() => {
    aLaMain.current = main;
  });
  useEffect(() => {
    const e = etat.current;
    const enfoncee = (event: KeyboardEvent) => {
      if (useDrive.getState().paused || toucheAilleurs(event, aLaMain.current)) return;
      const action = appuyer(e, event.code);
      if (action === null) {
        // Répétition d'une touche tenue : elle ne fait pas défiler la page.
        if (e.tenues.has(event.code)) event.preventDefault();
        return;
      }
      event.preventDefault();
      if (action === 'drift' && aLaMain.current && !event.repeat) livePilot.current?.demanderDrift?.();
      if (action === 'nos' && aLaMain.current && !event.repeat) useDrive.getState().fireNos();
      if (action === 'rapport' && aLaMain.current && !event.repeat) useDrive.getState().fireRapport();
    };
    const relachee = (event: KeyboardEvent) => {
      // Une touche de conduite relâchée n'active pas le bouton qui a le focus (Espace, au relâchement).
      if (e.tenues.has(event.code)) event.preventDefault();
      relacher(e, event.code);
    };
    const lacher = () => toutRelacher(e);
    const cachee = () => {
      if (document.hidden) lacher();
    };
    window.addEventListener('keydown', enfoncee);
    window.addEventListener('keyup', relachee);
    window.addEventListener('blur', lacher);
    document.addEventListener('visibilitychange', cachee);
    // La boucle d'image s'arrête en pause : une touche lâchée entre-temps ne resterait pas « tenue ».
    const off = useDrive.subscribe((state, previous) => {
      if (state.paused && !previous.paused) lacher();
    });
    return () => {
      window.removeEventListener('keydown', enfoncee);
      window.removeEventListener('keyup', relachee);
      window.removeEventListener('blur', lacher);
      document.removeEventListener('visibilitychange', cachee);
      off();
      lacher();
      MANUEL.clavier.throttle = 0;
      MANUEL.clavier.brake = 0;
      MANUEL.clavier.steer = 0;
      MANUEL.clavier.drift = false;
      MANUEL.clavier.tenu = false;
    };
  }, []);
  useBoucleImage(() => {
    const s = suivi.current;
    const maintenant = performance.now();
    const dt = s.avant === 0 ? 0 : (maintenant - s.avant) / 1000;
    s.avant = maintenant;
    if (!main) {
      // Pas à la main (aperçu, pilote automatique, arrivée) : le braquage ne s'accumule pas.
      etat.current.steer = 0;
      return;
    }
    MANUEL.clavier.drift = tient(etat.current, 'drift');
    const tenu = avancerClavier(etat.current, dt, MANUEL.clavier) || MANUEL.clavier.drift;
    MANUEL.clavier.tenu = tenu;
    // Écrit tant qu'il donne quelque chose, et une fois encore quand tout est revenu à zéro.
    if (tenu || !s.vide) appliquerManuel();
    s.vide = !tenu;
  });
}

/**
 * Le clavier, hors conduite : Entrée, Espace ou la touche des gaz font comme l'appui sur la route
 * pendant que `actif` est vrai (lancer la course depuis l'aperçu, rendre le volant).
 */
export function useToucheLancement(actif: boolean, quandTouche: () => void): void {
  const rappel = useRef(quandTouche);
  useEffect(() => {
    rappel.current = quandTouche;
  });
  useEffect(() => {
    if (!actif) return;
    const enfoncee = (event: KeyboardEvent) => {
      if (event.repeat || !TOUCHES_LANCEMENT.includes(event.code) || toucheAilleurs(event)) return;
      event.preventDefault();
      rappel.current();
    };
    window.addEventListener('keydown', enfoncee);
    return () => window.removeEventListener('keydown', enfoncee);
  }, [actif]);
}

/**
 * Manette physique, hors conduite : un bouton de face ou Start (front montant, lu à chaque image tant
 * qu'une manette est branchée) appelle `quandBouton` pendant que `actif` est vrai : lancer la course depuis
 * l'aperçu, rendre le volant sous le pilote automatique. Un bouton déjà tenu ne compte pas.
 */
export function useBoutonManette(actif: boolean, quandBouton: () => void): void {
  const etat = useRef({ branchee: false, tenu: false, reprise: true });
  const rappel = useRef(quandBouton);
  useEffect(() => {
    rappel.current = quandBouton;
  });
  useEffect(() => {
    const suivre = () => {
      const branchee = premiereManette() !== null;
      // Chrome ne montre une manette qu'après un appui sur l'un de ses boutons : cet appui-là ne lance rien.
      if (branchee && !etat.current.branchee) etat.current.reprise = true;
      etat.current.branchee = branchee;
    };
    // La boucle s'arrête en pause et page cachée : à la reprise, un bouton déjà tenu ne compte pas.
    const arreter = () => {
      etat.current.reprise = true;
    };
    suivre();
    window.addEventListener('gamepadconnected', suivre);
    window.addEventListener('gamepaddisconnected', suivre);
    document.addEventListener('visibilitychange', arreter);
    const off = useDrive.subscribe((state, previous) => {
      if (state.paused !== previous.paused) arreter();
    });
    return () => {
      window.removeEventListener('gamepadconnected', suivre);
      window.removeEventListener('gamepaddisconnected', suivre);
      document.removeEventListener('visibilitychange', arreter);
      off();
    };
  }, []);
  useBoucleImage(() => {
    const e = etat.current;
    if (!e.branchee) return;
    const pad = premiereManette();
    const presse = pad !== null && boutonDeLancement(pad);
    const front = presse && !e.tenu && !e.reprise;
    e.reprise = false;
    e.tenu = presse;
    if (front && actif && !document.querySelector('dialog[open]')) rappel.current();
  });
}

const POS: [number, number] = [0, 0];

/** Le manche tenu par un doigt : base sous le pouce, bouton dans le rayon. */
export interface MancheTenu {
  souris: boolean;
  id: number;
  /** Base (px, dans la page). */
  x: number;
  y: number;
  /** Dernière place du pouce (px, dans la page). */
  px: number;
  py: number;
  /** Bords gauche et droit de la zone des gestes (px, dans la page). */
  bords: readonly [number, number];
}

/** Pose le dessin du manche à sa base (coordonnées dans la zone). */
export function poserManche(el: HTMLElement | null, x: number, y: number): void {
  if (!el) return;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.dataset.actif = 'true';
  bougerManche(el, 0, 0);
}

/** Le bouton suit le doigt (dx, dy depuis la base) ; les commandes lues vont dans `MANUEL.stick`. `drift` : le haut du manche tient DRIFT. */
export function bougerManche(el: HTMLElement | null, dx: number, dy: number, souris = false, drift = false): void {
  const rayon = souris ? SOURIS.vertical : MANCHE.rayon;
  lireManche(dx, dy, rayon, MANCHE.morte, MANUEL.stick);
  MANUEL.stick.drift = drift && driftAuManche(dy, MANUEL.stick.drift, rayon);
  if (souris) {
    MANUEL.stick.steer = directionSouris(dx);
    dx = MANCHE.rayon * MANUEL.stick.steer;
    dy = MANCHE.rayon * (MANUEL.stick.brake - MANUEL.stick.throttle);
  }
  if (!el) return;
  const [bx, by] = boutonManche(dx, dy, MANCHE.rayon, POS);
  el.style.setProperty('--bx', `${bx.toFixed(1)}px`);
  el.style.setProperty('--by', `${by.toFixed(1)}px`);
  el.dataset.gaz = MANUEL.stick.throttle.toFixed(2);
  el.dataset.frein = MANUEL.stick.brake.toFixed(2);
  el.dataset.placement = MANUEL.stick.steer.toFixed(2);
  el.dataset.drift = String(MANUEL.stick.drift);
}

/** Le manche levé : il s'efface, les commandes retombent. */
export function leverManche(el: HTMLElement | null): void {
  MANUEL.stick.throttle = 0;
  MANUEL.stick.brake = 0;
  MANUEL.stick.steer = 0;
  MANUEL.stick.drift = false;
  if (!el) return;
  el.dataset.actif = el.dataset.drift = 'false';
  el.dataset.gaz = el.dataset.frein = el.dataset.placement = '0.00';
}

/** Le dessin du manche : anneau, bouton, repères (`drift` : celui de DRIFT, au-dessus de Gaz). */
export function MancheDessin({ el, drift }: { el: RefObject<HTMLDivElement | null>; drift: boolean }) {
  return (
    <div ref={el} className="drive-manche" aria-hidden="true" data-actif="false" data-gaz="0.00" data-frein="0.00" data-placement="0.00" data-coupures="0" data-reprises="0" style={{ ['--rayon' as string]: `${MANCHE.rayon}px` }}>
      {drift && (
        <span className="drive-manche-repere" data-repere="drift">
          Drift
        </span>
      )}
      <span className="drive-manche-repere" data-repere="gaz">
        Gaz
      </span>
      <i className="drive-manche-anneau" />
      <i className="drive-manche-bouton" />
      <span className="drive-manche-repere" data-repere="frein">
        Frein
      </span>
    </div>
  );
}

/** Tant qu'on ne roule pas : où poser le pouce ; les côtés braquent (direction libre) ou placent (assistée). */
export function Amorce({ libre, paysage, sansNos, drift }: { libre: boolean; paysage: boolean; sansNos: boolean; drift: boolean }) {
  const frein = useDrive((state) => state.input.brake > 0);
  const conseil = frein ? 'Garde le frein à l’arrêt pour reculer' : 'Glisse depuis Gaz sans lever le pouce';
  return (
    <div className="drive-amorce" aria-hidden="true">
      <i className="drive-amorce-rond" />
      <b>{paysage ? '← Direction →' : 'Pose ton pouce'}</b>
      <small>{paysage ? conseil : `${drift ? 'Tout en haut · drift / ' : ''}Haut · gaz / Bas · frein / Côtés · ${libre ? 'tourner' : 'placement'}`}</small>
      <small className="drive-amorce-clavier">Flèches ou Z Q S D · X pour drifter{!sansNos && ' · Espace pour le NOS'}</small>
    </div>
  );
}

/**
 * Un bouton qui répond au premier doigt (click, clavier) comme à un second doigt posé pendant que le
 * premier tient le manche (relâché sur le bouton) ; jamais deux fois pour un même appui.
 */
export function useAppui(action: () => void) {
  const held = useRef<number | null>(null);
  const firedAt = useRef(-1e9);
  return {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      event.stopPropagation();
      if (event.pointerType === 'touch' && !event.isPrimary) held.current = event.pointerId;
    },
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => {
      if (held.current !== event.pointerId) return;
      held.current = null;
      firedAt.current = performance.now();
      action();
    },
    onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => {
      if (held.current === event.pointerId) held.current = null;
    },
    onClick: () => {
      if (performance.now() - firedAt.current < 700) return;
      action();
    },
  };
}

type CommandePouce = 'gaz' | 'frein' | 'drift' | 'nos' | 'rapport';
/** Celles qui partent à l'appui. */
const IMPULSIONS: readonly (CommandePouce | undefined)[] = ['drift', 'nos', 'rapport'];
/** Sans `zone` : le pouce est sorti du pavé, toujours posé. */
type AppuiPouce = { zone?: CommandePouce; gaz: boolean };

function commandeSousLePouce(cible: Element | null): CommandePouce | undefined {
  const zone = cible?.closest('button')?.dataset.pouce;
  if (zone === 'gaz' || zone === 'frein' || zone === 'drift' || zone === 'nos' || zone === 'rapport') return zone;
}

function appliquerPedales(doigts: Map<number, AppuiPouce>) {
  let gaz = false;
  let frein = false;
  let drift = false;
  for (const appui of doigts.values()) {
    gaz ||= appui.gaz;
    frein ||= appui.zone === 'frein';
    drift ||= appui.zone === 'drift';
  }
  MANUEL.gaz = gaz;
  MANUEL.frein = frein;
  MANUEL.drift = drift;
  appliquerManuel();
}

/** Les pédales suivent le pouce. Un détour vers Drift ou NOS conserve les gaz, sans répéter
 * l'impulsion tant qu'on reste sur la touche ; Drift se tient, plein gaz, même appuyé d'emblée. Le manche
 * gauche est capturé indépendamment. `retenu` (rodéo, des boutons ronds loin l'un de l'autre) : un pouce qui déborde
 * du bouton le tient encore, jusqu'à se lever. */
export function usePave(retenu = false) {
  const touches = useRef(new Map<number, AppuiPouce>());
  useEffect(() => {
    const doigts = touches.current;
    const vider = () => {
      if (!doigts.size) return;
      doigts.clear();
      appliquerPedales(doigts);
    };
    const off = useDrive.subscribe((etat, avant) => {
      if (etat.paused !== avant.paused || etat.direction !== avant.direction || etat.input.auto !== avant.input.auto) vider();
    });
    window.addEventListener('blur', vider);
    return () => {
      off();
      window.removeEventListener('blur', vider);
      vider();
    };
  }, []);

  const choisir = (id: number, zone: CommandePouce) => {
    const avant = touches.current.get(id);
    if (avant?.zone === zone) return;
    // Pour basculer du Drift au NOS (ou l'inverse), repasser par une pédale.
    // Effleurer le bouton voisin en retirant le pouce ne doit pas consommer la réserve.
    if (IMPULSIONS.includes(avant?.zone) && IMPULSIONS.includes(zone)) return;
    const gaz = zone === 'gaz' || (zone !== 'frein' && !!avant?.gaz);
    touches.current.set(id, { zone, gaz });
    appliquerPedales(touches.current);
    if (zone === 'drift') livePilot.current?.demanderDrift?.();
    if (zone === 'nos') useDrive.getState().fireNos();
    if (zone === 'rapport') useDrive.getState().fireRapport();
  };
  const lever = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (touches.current.delete(event.pointerId)) appliquerPedales(touches.current);
  };

  return {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
      event.stopPropagation();
      const zone = commandeSousLePouce(event.target as Element);
      if (!zone || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      choisir(event.pointerId, zone);
    },
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!touches.current.has(event.pointerId)) return;
      // Sous capture, event.target reste le pavé. La cible réelle suit les contours CSS des boutons.
      const cible = document.elementFromPoint(event.clientX, event.clientY);
      if (!event.currentTarget.contains(cible)) {
        if (!retenu) {
          touches.current.set(event.pointerId, { gaz: false });
          appliquerPedales(touches.current);
        }
        return;
      }
      const zone = commandeSousLePouce(cible);
      // Conserver l'appui pendant la traversée de l'espace entre deux boutons. Revenu sur le pavé, le pouce reprend une
      // pédale sans se relever ; jamais Drift ni NOS, qu'il ne ferait qu'effleurer.
      if (zone && (touches.current.get(event.pointerId)?.zone || !IMPULSIONS.includes(zone))) choisir(event.pointerId, zone);
    },
    onPointerUp: lever,
    onPointerCancel: lever,
    onLostPointerCapture: lever,
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
  };
}
