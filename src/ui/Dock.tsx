// Dock : la personnalisation, en bas de l'écran (§ 2). En tête, une ligne de repère de 48 px : « Retour » (dans une
// entrée), où l'on est, « Jouer » et « Fermer le menu » ; dessous, la grille de tuiles ou le contenu d'une entrée
// (src/data/dockMenu.ts). Fermé, le dock se réduit à une pastille « Personnaliser ». La radio, la photo et l'atelier
// vivent dans la colonne de boutons ronds du haut de l'écran (src/ui/Hud.tsx). Dans une entrée, le dock prend la
// hauteur de son contenu (60 % de l'écran au plus), les rangées passent à la ligne et la scène recadre le véhicule
// au-dessus. « Jouer », lui, prend tout l'écran (`data-plein`). Échap ramène à la grille, puis ferme le menu.

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { usePaysage } from '../app/paysage.ts';
import { useSettling } from '../app/useRoute.ts';
import { resolveVehicle } from '../data/vehicles.ts';
import type { VehicleManifest } from '../data/vehicleTypes.ts';
import { usePwa } from '../pwa/pwaStore.ts';
import { applyUpdate } from '../pwa/register.ts';
import { useBuilds } from '../state/builds.ts';
import { useDock } from '../state/dock.ts';
import { entreeDe, tuiles, type DockEntry } from '../data/dockMenu.ts';
import { BenchControls } from './BenchControls.tsx';
import { titreEtape } from './drive/entree/etapes.ts';

interface DockProps {
  /** La scène 3D n'a pas démarré : le dock propose de relancer. */
  sceneFailed: boolean;
  /** Un panneau est ouvert par-dessus : le dock est hors d'atteinte (clavier, lecteurs d'écran). */
  covered?: boolean;
}

/** L'entrée à l'écran ; `undefined` : l'accueil du menu (ou une entrée que ce véhicule n'a pas). */
export function useEntreeOuverte(): DockEntry | undefined {
  const hasEngine = resolveVehicle(useBuilds((state) => state.current)).engine !== undefined;
  const id = useDock((state) => (state.menu === 'contenu' ? state.entry : null));
  return id === null ? undefined : entreeDe(id, hasEngine);
}

/** Le menu est ouvert et nomme déjà le véhicule : l'étiquette du haut de l'écran (src/app/App.tsx) se tait. */
export function useMenuNommeLeVehicule(): boolean {
  const closed = useDock((state) => state.closed);
  const entry = useEntreeOuverte();
  return !closed && (!entry || entry.id === 'vehicule');
}

/** « Jouer » est à l'écran : il couvre tout, le garage passe derrière (src/app/App.tsx). */
export function useJouerOuvert(): boolean {
  const closed = useDock((state) => state.closed);
  return useEntreeOuverte()?.id === 'sortie' && !closed;
}

/**
 * « Jouer » : ouvre l'écran des modes (src/ui/drive/SortieEntree.tsx), à toute profondeur du menu comme fermé
 * (vague X, 21 novembre 2026 : « Jouer » disparaissait dès qu'on entrait dans une section). Il avait pris la
 * place du raccourci rond « Sortie » (retour du 18 novembre 2026 : « au même niveau que le bouton
 * configuration. Désormais c'est [un] élément important de l'application »).
 */
function BoutonJouer({ className }: { className: string }) {
  return (
    <button type="button" className={className} title="Jouer : choisir un mode" onClick={() => useDock.getState().openEntry('sortie')}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path className="dock-jouer-picto" d="M8 5.5v13l10.5-6.5z" />
      </svg>
      <span className="dock-jouer-label">Jouer</span>
    </button>
  );
}

/**
 * L'étape déborde-t-elle de sa boîte ? Mesure fine : la largeur du texte posé (même coupé par l'ellipse,
 * il garde sa place) contre celle de la boîte. scrollWidth et clientWidth sont arrondis au pixel : un
 * débord de quelques dixièmes leur échappait, et l'ellipse mangeait pourtant deux lettres.
 */
function filDeborde(element: HTMLElement): boolean {
  if (element.scrollWidth > element.clientWidth + 1) return true;
  const range = document.createRange();
  range.selectNodeContents(element);
  const texte = range.getBoundingClientRect().width;
  range.detach();
  return texte > element.getBoundingClientRect().width + 0.25;
}

const FIL_SERRE = [undefined, 'serre', 'jouer-rond', 'deux-lignes'] as const;

/**
 * Le fil tient-il sur sa ligne ? Mesuré pour toute entrée, quel que soit son nom : 0, tout tient ; 1,
 * « Retour » se réduit à sa flèche (son nom reste lu) ; 2, « Jouer » aussi, en rond (vague X : il est là à
 * toute profondeur) ; 3, l'étape passe sur deux lignes, sans le chemin. Aux sections et au choix du véhicule,
 * le nom du véhicule tient lieu d'étape, « Au garage » de chemin. Remesuré
 * quand le texte du fil, la largeur de la ligne, la taille du texte ou la police changent ; jamais
 * sur ce que le resserrement lui-même déplace (pas d'aller-retour).
 */
function useFilSerre(head: RefObject<HTMLDivElement | null>, here: RefObject<HTMLElement | null>, texte: string): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const element = head.current;
    if (!element) return undefined;
    let width = element.clientWidth;
    const bump = () => setVersion((value) => value + 1);
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      bump();
    });
    observer.observe(element);
    // Taille du texte (Atelier › Réglages › Texte) : posée sur la racine.
    const racine = new MutationObserver(bump);
    racine.observe(document.documentElement, { attributes: true, attributeFilter: ['data-text', 'style'] });
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live) bump();
    });
    return () => {
      live = false;
      observer.disconnect();
      racine.disconnect();
    };
  }, [head]);
  const cle = `${texte}|${version}`;
  const [etat, setEtat] = useState({ cle: '', niveau: 0 });
  const niveau = etat.cle === cle ? etat.niveau : 0;
  // Mesuré avant l'affichage : un cran de plus tant que l'étape déborde (trois au plus).
  useLayoutEffect(() => {
    const mesurer = () => {
      if (niveau >= FIL_SERRE.length - 1) return;
      const element = here.current;
      const deborde = element !== null && filDeborde(element);
      if (etat.cle !== cle) setEtat({ cle, niveau: deborde ? 1 : 0 });
      else if (deborde) setEtat({ cle, niveau: niveau + 1 });
    };
    mesurer();
  }, [cle, etat, niveau, here]);
  return niveau;
}

/** Ligne de repère : Retour, où l'on est, Jouer, Fermer le menu. */
function DockHeader({ vehicle }: { vehicle: VehicleManifest }) {
  const entry = useEntreeOuverte();
  const levels = useDock((state) => state.levels);
  const back = useDock((state) => state.back);
  const setClosed = useDock((state) => state.setClosed);
  const surJouer = entry?.id === 'sortie';
  const dernier = levels.at(-1);
  const titre = surJouer ? titreEtape(levels) : dernier?.kind === 'nuancier' ? (dernier.target === 'color2' ? 'Seconde teinte' : 'Nuancier') : entry?.label;
  // L'accueil du menu, ou le choix du véhicule : le véhicule à l'écran reste lisible.
  const top = !entry || entry.id === 'vehicule';
  // Un nom long (« Échappement » en très grand texte, en paysage) : le fil se resserre plutôt que de le couper.
  const headRef = useRef<HTMLDivElement>(null);
  const hereRef = useRef<HTMLElement>(null);
  const serre = useFilSerre(headRef, hereRef, `${entry?.id}|${top ? vehicle.name : titre}`);

  return (
    <div ref={headRef} className="dock-head" data-fil={FIL_SERRE[serre]}>
      {entry && (
        <button type="button" className="btn dock-back" onClick={() => back()}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M15 6l-6 6 6 6" />
          </svg>
          <span className="dock-back-label">Retour</span>
        </button>
      )}
      <p className="dock-crumbs" aria-live="polite">
        {top ? (
          <span className="eyebrow">
            <span className="dock-garage">Au garage ·</span>{' '}
            <b ref={hereRef} className="dock-vehicle">
              {vehicle.name}
            </b>
          </span>
        ) : (
          <span ref={hereRef} className="dock-crumb dock-crumb-here">
            {titre}
          </span>
        )}
      </p>
      {/* « Jouer » reste à une touche, à tout niveau du menu, sauf sur l'écran « Jouer » lui-même. */}
      {!surJouer && <BoutonJouer className="btn cta dock-jouer-tete" />}
      <button type="button" className="dock-close" aria-label="Fermer le menu" title="Fermer le menu" onClick={() => setClosed(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}

/**
 * Focus au clavier : le bouton touché (« Retour », une section, « Fermer le menu », « Personnaliser »)
 * disparaît avec son niveau. Si le focus était dans le dock et retombe sur la page, il passe au
 * premier bouton du nouveau niveau, ou à « Retour », ou à la pastille « Personnaliser ».
 */
function useKeepFocus(footer: RefObject<HTMLElement | null>, key: string): void {
  const inside = useRef(false);
  useEffect(() => {
    const element = footer.current;
    if (!element) return;
    const onIn = () => {
      inside.current = true;
    };
    const onOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Node | null;
      if (next && !element.contains(next)) inside.current = false;
    };
    const onDown = (event: PointerEvent) => {
      if (!element.contains(event.target as Node)) inside.current = false;
    };
    element.addEventListener('focusin', onIn);
    element.addEventListener('focusout', onOut);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      element.removeEventListener('focusin', onIn);
      element.removeEventListener('focusout', onOut);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [footer]);
  useEffect(() => {
    const element = footer.current;
    if (!element || !inside.current) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    // L'écran « Jouer » (vague X) : le focus va à l'action principale de l'étape (« Continuer », « Jouer »), pour que
    // Entrée lance.
    const target =
      element.querySelector<HTMLElement>('.dock-open') ??
      element.querySelector<HTMLElement>('.dock-tab .drive-go, .dock-tab .carriere-sortir, .dock-tab .jouer-continuer') ??
      element.querySelector<HTMLElement>('.dock-tab button:not([disabled]), .dock-tab input, nav.tabs button:not([disabled])') ??
      element.querySelector<HTMLElement>('.dock-back, .dock-close');
    // Sans défilement : la position rendue au niveau (src/ui/scroll.ts) ne doit pas bouger.
    target?.focus({ preventScroll: true });
  }, [footer, key]);
}

export function Dock({ sceneFailed, covered = false }: DockProps) {
  const updateReady = usePwa((state) => state.updateReady);
  // Double appui sur « Retour à l'atelier » : le second ne doit pas rouvrir un panneau.
  const settling = useSettling();
  const vehicle = resolveVehicle(useBuilds((state) => state.current));
  const closed = useDock((state) => state.closed);
  const setTop = useDock((state) => state.setTop);
  const setClosed = useDock((state) => state.setClosed);
  const entry = useEntreeOuverte();
  const depth = useDock((state) => state.levels.length);
  const paysage = usePaysage();
  const size = closed ? 'ferme' : entry ? 'agrandi' : 'compact';
  const plein = useJouerOuvert();

  // Une entrée ouverte : le bord haut du dock, mesuré à l'écran, sert à la scène pour recadrer le véhicule
  // au-dessus. Il bouge avec le contenu, la taille du texte et celle de l'écran. Fermé ou à l'accueil : le cadrage d'origine.
  const footer = useRef<HTMLElement>(null);
  useKeepFocus(footer, `${size}/${entry?.id}/${depth}`);
  useLayoutEffect(() => {
    const element = footer.current;
    if (size !== 'agrandi' || !element || paysage || plein) {
      setTop(null);
      return;
    }
    const measure = () => setTop(Math.round(element.getBoundingClientRect().top));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [size, setTop, paysage, plein]);

  // Clavier au garage (audit des menus, P1) : Échap remonte d'un niveau, puis ferme le menu ; Entrée lance
  // « Jouer » ; 1 à 9 ouvrent les premières tuiles ; Tab, depuis la page, tombe d'abord sur le menu. Un panneau
  // ouvert garde ses touches ; un bouton qui a le focus garde Entrée.
  useEffect(() => {
    if (sceneFailed) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('dialog[open], [role="dialog"]')) return;
      const state = useDock.getState();
      if (event.key === 'Escape') {
        if (!state.closed && !state.back()) state.setClosed(true);
        return;
      }
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      const cible = event.target instanceof HTMLElement ? event.target : null;
      if (cible?.closest('input, textarea, select, [contenteditable]')) return;
      if (event.key === 'Tab' && !event.shiftKey && (!cible || cible === document.body)) {
        const premier = footer.current?.querySelector<HTMLElement>('button:not([disabled])');
        if (premier) {
          event.preventDefault();
          premier.focus();
        }
        return;
      }
      if (event.key === 'Enter' && cible?.closest('button, a[href], [role="button"]') === null) {
        // Une fois dans Jouer, chaque étape gère Entrée. Rouvrir l'entrée depuis le
        // garage effacerait la fiche courante lorsque le départ exige un choix.
        if (footer.current?.querySelector('.drive-entry')) return;
        event.preventDefault();
        state.openEntry('sortie');
        return;
      }
      const numero = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
      const tuile = numero && tuiles(resolveVehicle(useBuilds.getState().current).engine !== undefined)[Number(numero[1]) - 1];
      if (tuile) {
        event.preventDefault();
        state.openEntry(tuile.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sceneFailed]);

  const banners = (
    <>
      {sceneFailed && (
        <div className="strip strip-alert">
          <span>Le garage 3D est à l’arrêt.</span>
          <button type="button" className="btn" onClick={() => window.location.reload()}>
            Relancer
          </button>
        </div>
      )}

      {updateReady && (
        <div className="strip" role="status">
          <span>Nouvelle version de l’atelier prête.</span>
          <button type="button" className="btn" onClick={() => void applyUpdate()}>
            Recharger
          </button>
        </div>
      )}
    </>
  );

  if (sceneFailed) {
    return (
      <footer ref={footer} className="dock" data-taille="compact" inert={settling || covered} aria-hidden={covered || undefined}>
        <div className="dock-text">
          <p className="eyebrow">
            Au garage · <b className="dock-vehicle">{vehicle.name}</b>
          </p>
        </div>
        {banners}
      </footer>
    );
  }

  if (size === 'ferme') {
    return (
      <footer ref={footer} className="dock" data-taille="ferme" inert={settling || covered} aria-hidden={covered || undefined}>
        {banners}
        {/* Les deux gestes de l'app, au même rang (retour du 18 novembre 2026) : personnaliser, et jouer. */}
        <div className="dock-actions">
          <button type="button" className="dock-open" onClick={() => setClosed(false)}>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M4 17.5h6M14 17.5h6M4 6.5h10M18 6.5h2M10 15v5M14 4v5" />
            </svg>
            Personnaliser
          </button>
          <BoutonJouer className="dock-open dock-jouer" />
        </div>
      </footer>
    );
  }

  return (
    <footer ref={footer} className="dock" data-taille={size} data-plein={plein || undefined} inert={settling || covered} aria-hidden={covered || undefined}>
      <DockHeader vehicle={vehicle} />
      {banners}
      <BenchControls />
    </footer>
  );
}
