// Écran de la sortie de nuit (§ 5.5), posé sur la scène de la route (src/drive/DriveCanvas.tsx).
// Déroulé (demande du 17 novembre 2026) :
// - l'aperçu : une fois la carte chargée, la route en pilote automatique avec le réalisateur, comme une
//   vitrine. À l'écran, presque rien : le nom de la carte, la radio, la petite icône des réglages dans
//   le coin, et en bas, en léger, « Touche l'écran pour commencer » ;
// - un appui sur la route lance la course : le véhicule revient sur la ligne du départ choisi, les
//   feux (rouge, rouge, vert), la conduite à la main, la caméra de poursuite ; pendant les feux, en
//   portrait, une offre discrète « Mode manette » (plein écran et paysage), effacée au vert ;
// - la course : en haut le nom de la carte et la progression, le compte-tours (régime, rapport, vitesse ;
//   src/ui/drive/CompteTours.tsx), les feux puis le chrono, à droite les réglages, la radio et la
//   pause ; sous le nom de la carte, un carré de 130 px réservé à la mini-carte ; au milieu, la zone
//   des gestes : le manche virtuel par défaut (src/ui/drive/Manche.tsx : le pouce se pose n'importe
//   où, la base apparaît sous lui ; haut le gaz, bas le frein, côtés la direction (libre : on braque ;
//   assistée : on se place), tous progressifs ; une amorce dit où poser le pouce tant qu'on ne roule
//   pas), ou les deux pédales (au choix dans les réglages, gardé) ; le NOS en bas à droite. Chaque
//   doigt a le sien : le manche sous un pouce, le NOS ou la pause sous un autre ;
// - en paysage (téléphone couché, ou « Manette (paysage) » : plein écran et orientation verrouillée,
//   src/ui/drive/manette.ts), le manche sous le pouce gauche. Le pouce droit glisse de Gaz vers
//   Frein, Drift ou NOS sans se lever. Le bandeau du haut laisse la route visible ;
// - les réglages (src/ui/drive/Reglages.tsx) rangent tout le reste : caméra, réalisateur, ralenti,
//   météo, commande, direction, manette, son, pilote automatique, « Repartir », « Rentrer au garage ».
//   « Pilote automatique » rend le volant au pilote sans rien perdre du parcours (position, chrono) ;
//   l'écran redevient épuré, et un appui sur la route reprend la main. Dans l'aperçu et sous le pilote,
//   un appui long met le ralenti, et, sur la caméra d'orbite, un glissé tourne autour du véhicule.
// Tant que la route n'est pas prête, un écran de chargement plein et opaque (même air que celui du
// lancement de l'app) nomme la carte et coche ses étapes ; il s'efface en fondu à la première image de la
// route. Plus de bouton « Rentrer au garage » (retour du 18 novembre 2026 : il prenait de la place et cachait
// les titres en paysage) : Précédent (le téléphone) et Échap (le clavier) y ramènent au garage, sans question
// (src/app/gardeSortie.ts). L'erreur garde son message, « Réessayer » et « Rentrer au garage ».
// Le son du moteur est branché sur la sortie tant que l'écran est monté (src/drive/son.ts).

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useQuitter } from '../../app/gardeSortie.ts';
import { closeSheet } from '../../app/useRoute.ts';
import { useMediaQuery } from '../../app/useMediaQuery.ts';
import { creditLine, mapById, mapFileUrl } from '../../data/maps.ts';
import { SECOUSSE_TROTTOIR } from '../../data/bruitages.ts';
import { resolveVehicle } from '../../data/vehicles.ts';
import { DRIVE_STAGE_CLASS } from '../../drive/contrat.ts';
import { brancherSonSortie } from '../../drive/son.ts';
import { useBuilds } from '../../state/builds.ts';
import { directionDe, livePilot, useDrive } from '../../state/drive.ts';
import { RadioButton } from '../radio/RadioButton.tsx';
import { FondChargement } from '../tuto/Chargement.tsx';
import '../tuto/tuto.css';
import { CompteTours, useBoucleImage } from './CompteTours.tsx';
import { MiniCarte } from './MiniCarte.tsx';
import { AnnonceBalade } from './Balade.tsx';
import { DriftCompteur } from './DriftCompteur.tsx';
import { EtiquetteRendezVous } from '../carriere/EnSortie.tsx';
import { ArriveePanneau, ChronoSortie, FeuxDepart } from './Depart.tsx';
import { NosEffet } from './NosEffet.tsx';
import { FinCourse } from './FinCourse.tsx';
import { DriveIcon } from './icones.tsx';
import { SonEtat } from './Mixage.tsx';
import { vibrer } from './vibration.ts';
import {
  Amorce,
  appliquerManuel,
  bougerManche,
  usePave,
  lacherManuel,
  leverManche,
  MANUEL,
  MancheDessin,
  poserManche,
  toucheAilleurs,
  useAppui,
  useBoutonManette,
  useClavier,
  useManettePhysique, usePauseManette,
  useToucheLancement,
  type MancheTenu,
} from './Manche.tsx';
import { TOUCHES_PAUSE } from './clavier.ts';
import { axeManche, baseSuivie, directionSouris, ecartManche, MANCHE, REPOSE } from './manche.ts';
import { entrerManette, quitterManette, useManette, useManetteBranchee } from './manette.ts';
import { ReglagesPanneau, useReglages } from './Reglages.tsx';
import './drive.css';
import { brancherPauseCachee, garderEcranAllume } from './veille.ts';
import { PositionDuel } from './Duel.tsx';
import { GrilleDepart, PositionPeloton, usePelotonEnSortie } from './Peloton.tsx';
import { PaveRodeo, TableauRodeo } from './Rodeo.tsx';
import { OffreMiseAJour } from './QuitterSortie.tsx';

/** Écran plus large que haut, à hauteur de téléphone couché : la disposition manette (drive.css). */
const PAYSAGE = '(orientation: landscape) and (max-height: 540px)';
/** Appui long qui déclenche le ralenti, en millisecondes. */
const LONG_PRESS_MS = 450;
/** Course horizontale du pouce sur les pédales, de l’appui à la butée (px). */
const PEDAL_STEER_PX = 90;
/** Orbite au doigt : radians par pixel. */
const ORBIT_YAW_PER_PX = 0.009;
const ORBIT_PITCH_PER_PX = 0.006;
/** Pédales dessinées : estompées après ce temps à rouler (s, au-dessus de `HINT_MOVING_KMH`), revenues sous `HINT_STOP_KMH`. */
const HINT_FADE_S = 4;
const HINT_MOVING_KMH = 10;
const HINT_STOP_KMH = 3;

/** Échap et P : pause pendant la course, et reprise. Un panneau ouvert (réglages, tutos, quitter) garde Échap. */
function usePauseClavier(actif: boolean): void {
  useEffect(() => {
    if (!actif) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented || !TOUCHES_PAUSE.includes(event.code)) return;
      if (toucheAilleurs(event) || document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      const drive = useDrive.getState();
      drive.setPaused(!drive.paused);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actif]);
}

/** Le téléphone tape un petit coup quand une roue monte sur un trottoir. */
function useSecousseTrottoir(): void {
  const vu = useRef(0);
  useBoucleImage((pilot) => {
    const montees = pilot?.motion.montees ?? 0;
    if (montees > vu.current) vibrer(SECOUSSE_TROTTOIR);
    vu.current = montees;
  });
}

/** La rangée de raccourcis reste disponible, notamment pour le deuxième pouce. */
function MenuPause({ ouvrir }: { ouvrir: () => void }) {
  const reprendre = useRef<HTMLButtonElement>(null);
  const map = useDrive((state) => mapById(state.map));
  useEffect(() => {
    const avant = document.activeElement;
    reprendre.current?.focus({ preventScroll: true });
    return () => {
      if (avant instanceof HTMLElement && avant.isConnected) avant.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div className="drive-pause-voile">
      <section className="drive-pause-menu" aria-label="Menu de pause">
        <h2>Pause</h2>
        <p>{map?.name}</p>
        <button ref={reprendre} type="button" className="btn cta" aria-label="Reprendre la sortie" onClick={() => useDrive.getState().setPaused(false)}>
          <DriveIcon name="lecture" /> Reprendre
        </button>
        <button type="button" className="btn" onClick={() => useDrive.getState().commencer()}>
          <DriveIcon name="repartir" /> Recommencer
        </button>
        <button type="button" className="btn" aria-haspopup="dialog" onClick={ouvrir}>
          <DriveIcon name="reglages" /> Réglages
        </button>
        <button type="button" className="btn" onClick={closeSheet}>
          <DriveIcon name="garage" /> Rentrer au garage
        </button>
        <OffreMiseAJour />
      </section>
    </div>
  );
}

function DriveTop({ apercu, reglages, ouvrirReglages }: { apercu: boolean; reglages: boolean; ouvrirReglages: () => void }) {
  const mapId = useDrive((state) => state.map);
  const cible = useDrive((state) => state.telemetry.cibleVirage);
  const relance = useDrive((state) => state.telemetry.relance);
  const progressValue = useDrive((state) => state.telemetry.progress);
  const paused = useDrive((state) => state.paused);
  const setPaused = useDrive((state) => state.setPaused);
  const map = mapById(mapId);
  const progress = Math.round(Math.min(1, Math.max(0, progressValue)) * 100);
  const pause = useAppui(() => setPaused(!useDrive.getState().paused));
  const ouvrir = useAppui(ouvrirReglages);
  const rodeo = useDrive((state) => state.format === 'rodeo') && !apercu;
  const peloton = usePelotonEnSortie();
  const boutonPause = (
    <button type="button" className="drive-round drive-pause" aria-label={paused ? 'Reprendre' : 'Pause'} aria-pressed={paused} {...pause}>
      <DriveIcon name={paused ? 'lecture' : 'pause'} />
    </button>
  );
  // Rodéo : le compte-tours, l'écart, la distance, le verdict, et la pause (elle mène aux réglages). Rien d'autre.
  if (rodeo) {
    return (
      <header className="drive-top" data-rodeo="">
        <CompteTours main />
        <FeuxDepart />
        <TableauRodeo />
        <div className="drive-top-droite">{boutonPause}</div>
      </header>
    );
  }

  return (
    <header className="drive-top" data-apercu={apercu || undefined}>
      <div className="drive-where">
        <span className="drive-map">{map?.name ?? 'Sortie'}</span>
        <EtiquetteRendezVous />
        {!apercu && (
          <span className="drive-progress" role="progressbar" aria-label="Progression" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
            <i style={{ width: `${progress}%` }} />
          </span>
        )}
      </div>
      {!apercu && !paused && (relance || !!cible) && (
        <div className="drive-freinage">
          {relance ? <>Relâche les gaz<strong>puis réaccélère</strong></> : <>Freine <strong>{cible} km/h</strong></>}
        </div>
      )}
      {!apercu && <CompteTours />}
      {!apercu && <FeuxDepart />}
      {!apercu && <ChronoSortie />}
      {!apercu && (peloton ? <PositionPeloton /> : <PositionDuel />)}
      <div className="drive-top-droite">
        <button type="button" className="drive-round drive-reglages-btn" aria-label="Réglages de la sortie" aria-haspopup="dialog" aria-expanded={reglages} {...ouvrir}>
          <DriveIcon name="reglages" />
        </button>
        <RadioButton enSortie />
        {!apercu && boutonPause}
      </div>
      {/* Place de la mini-carte (130 px), en course seulement : la monter ici, dans ce carré. */}
      {!apercu && (
        <div className="drive-minicarte-place" data-place="minicarte">
          <MiniCarte />
          <GrilleDepart />
        </div>
      )}
    </header>
  );
}

interface Touch {
  side: 'gauche' | 'droite';
  x: number;
  y: number;
  steer: number;
  moved: boolean;
  at: number;
}

/** Les pédales dessinées s'estompent après quelques secondes à rouler, et reviennent à l'arrêt. */
function usePedalsFaded(auto: boolean): boolean {
  // L'état vaut pour un mode : en changeant de mode, les pédales reviennent franches.
  const [state, setState] = useState({ auto, faded: false });
  const setFaded = (faded: boolean) => setState((value) => (value.auto === auto && value.faded === faded ? value : { auto, faded }));
  const faded = state.auto === auto && state.faded;
  useEffect(() => {
    let movingSince = -1;
    const check = () => {
      const { telemetry, input } = useDrive.getState();
      if (input.auto) return;
      const now = performance.now();
      if (telemetry.speedKmh <= HINT_STOP_KMH) {
        movingSince = -1;
        setFaded(false);
      } else if (telemetry.speedKmh >= HINT_MOVING_KMH) {
        if (movingSince < 0) movingSince = now;
        else if (now - movingSince >= HINT_FADE_S * 1000) setFaded(true);
      }
    };
    const off = useDrive.subscribe((next, previous) => {
      if (next.telemetry !== previous.telemetry) check();
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setFaded ne change qu'avec `auto`.
  }, [auto]);
  return faded;
}

function DriveGestures({ paysage }: { paysage: boolean }) {
  const auto = useDrive((state) => state.input.auto);
  const sansNos = useDrive((state) => !!state.rendezVous?.sansNos);
  const throttle = useDrive((state) => state.input.throttle);
  const brake = useDrive((state) => state.input.brake);
  const placement = useDrive((state) => Math.sign(state.input.steer ?? 0));
  const commande = useDrive((state) => state.commande);
  // Au format Drift, sa préférence à part (src/state/drive.ts, `directionDe`).
  const libre = useDrive((state) => directionDe(state) === 'libre');
  // En portrait, un seul pouce : le haut du manche tient DRIFT (au format Drift seulement, ailleurs rien ne change).
  const driftAuPouce = useDrive((state) => state.format === 'drift') && !paysage;
  // En rodéo, la voie se tient toute seule : ni manche ni pédales, trois boutons.
  const rodeo = useDrive((state) => state.format === 'rodeo');
  const slow = useDrive((state) => state.slow);
  const finished = useDrive((state) => state.telemetry.finished);
  const zone = useRef<HTMLDivElement>(null);
  const touches = useRef(new Map<number, Touch>());
  const timer = useRef<number | null>(null);
  const slowByPress = useRef(false);
  const faded = usePedalsFaded(auto);
  // Le manche : en portrait s'il est choisi (par défaut), toujours en paysage (manette).
  const manche = !auto && !rodeo && (paysage || commande === 'manche');
  const mancheEl = useRef<HTMLDivElement>(null);
  const stick = useRef<MancheTenu | null>(null);
  /** Le manche qu'on vient de lâcher, le temps de s'y reposer (`REPOSE`). */
  const lache = useRef<(MancheTenu & { jusque: number }) | null>(null);
  const [tenu, setTenu] = useState(false);
  // Une manette branchée se lit aussi, à la main (gâchettes, manche gauche, NOS).
  useManettePhysique(!auto && !finished);
  // Pour les parcours : écart à l'axe (m), cap relatif (°, positif à gauche) et glissement (0 à 1) du
  // véhicule, posés sur la zone des gestes à chaque image quand ils changent (sans rendu React).
  const shown = useRef({ ecart: '', cap: '', glisse: '' });
  useBoucleImage((pilot) => {
    const el = zone.current;
    const m = pilot?.motion;
    if (!el || !m) return;
    const ecart = m.offset.toFixed(1);
    const cap = String(Math.round(((m.yaw ?? 0) * 180) / Math.PI));
    const glisse = (m.slip ?? 0).toFixed(1);
    const seen = shown.current;
    if (ecart !== seen.ecart) el.dataset.ecart = seen.ecart = ecart;
    if (cap !== seen.cap) el.dataset.cap = seen.cap = cap;
    if (glisse !== seen.glisse) el.dataset.glisse = seen.glisse = glisse;
  });

  const pedals = () => {
    let right = false;
    let left = false;
    let steer = 0;
    for (const touch of touches.current.values()) {
      if (touch.side === 'droite') right = true;
      else left = true;
      if (touch.steer !== 0) steer = touch.steer;
    }
    MANUEL.stick.throttle = right ? 1 : 0;
    MANUEL.stick.brake = left ? 1 : 0;
    MANUEL.stick.steer = steer;
    appliquerManuel();
  };

  const stopTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  // Diagnostic lisible sur téléphone (data-coupures, data-reprises sur l'élément du manche) : coupures
  // subies (pointercancel du navigateur : geste système, défilement pris par la page) et captures du
  // pointeur reprises (perdues sans que le doigt se lève).
  const compteurs = useRef({ coupures: 0, reprises: 0 });
  const noter = (cle: 'coupures' | 'reprises') => {
    compteurs.current[cle] += 1;
    if (mancheEl.current) mancheEl.current.dataset[cle] = String(compteurs.current[cle]);
  };
  useEffect(() => {
    const el = mancheEl.current;
    if (!el) return;
    el.dataset.coupures = String(compteurs.current.coupures);
    el.dataset.reprises = String(compteurs.current.reprises);
  }, [manche, finished]);

  // Le manche ne lâche que sur la fin du doigt (levé), ou sur le pointercancel du navigateur, compté.
  // Une capture perdue sans l'un ni l'autre est reprise : le doigt continue de mener le manche.
  const releaseStick = (event: { pointerId: number; type: string }): boolean => {
    if (stick.current?.id !== event.pointerId) return false;
    if (event.type === 'lostpointercapture') {
      try {
        zone.current?.setPointerCapture(event.pointerId);
        noter('reprises');
        return true;
      } catch {
        // Le doigt est déjà levé : on lâche.
      }
    }
    const coupure = event.type === 'pointercancel';
    lache.current = { ...stick.current, jusque: performance.now() + (coupure ? REPOSE.coupure : REPOSE.leve) };
    stick.current = null;
    if (coupure) noter('coupures');
    leverManche(mancheEl.current);
    appliquerManuel();
    setTenu(false);
    return true;
  };

  /** Le doigt du manche a bougé (par la zone, ou par la fenêtre si la capture est perdue). */
  const suivreManche = (event: { pointerId: number; clientX: number; clientY: number }): boolean => {
    const held = stick.current;
    if (!held || held.id !== event.pointerId) return false;
    held.px = event.clientX;
    held.py = event.clientY;
    let dx = event.clientX - held.x;
    if (!held.souris) {
      held.x = baseSuivie(held.x, event.clientX);
      dx = event.clientX - held.x;
      dx = ecartManche(dx, dx < 0 ? held.x - held.bords[0] : held.bords[1] - held.x);
      if (mancheEl.current) mancheEl.current.style.left = `${held.x - held.bords[0]}px`;
    }
    // En paysage, le second pouce contrôle les pédales.
    bougerManche(mancheEl.current, dx, paysage ? 0 : event.clientY - held.y, held.souris, driftAuPouce);
    appliquerManuel();
    return true;
  };

  /**
   * Un doigt prend le manche : celui qui se pose, ou celui qui bouge dans la zone sans tenir rien d'autre (posé pendant le
   * chargement, ou avant de reprendre le volant). Un seul pouce le tient ; un autre doigt ne le lui vole pas, sauf s'il a
   * été perdu en route par le navigateur.
   */
  const prendre = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = zone.current;
    if (!el || !manche) return;
    const box = el.getBoundingClientRect();
    const souris = event.pointerType === 'mouse';
    // En paysage, la moitié droite est aux pédales : un doigt tombé à côté d'elles ne prend pas le manche au pouce gauche.
    if (paysage && !souris && event.clientX - box.left > box.width / 2) return;
    if (stick.current !== null) {
      const seul = event.type === 'pointerdown' && event.isPrimary;
      if (!seul && el.hasPointerCapture(stick.current.id)) return;
      leverManche(mancheEl.current);
    }
    el.setPointerCapture(event.pointerId);
    const { clientX: px, clientY: py } = event;
    // Le pouce qui a décollé un instant et se repose au même endroit retrouve sa base, donc sa direction.
    const avant = lache.current;
    const repose = !souris && avant !== null && performance.now() < avant.jusque && Math.hypot(px - avant.px, py - avant.py) < MANCHE.rayon;
    stick.current = { id: event.pointerId, souris, x: repose ? avant.x : px, y: repose ? avant.y : py, px, py, bords: [box.left, box.right] };
    poserManche(mancheEl.current, stick.current.x - box.left, stick.current.y - box.top);
    suivreManche(event);
    setTenu(true);
  };

  // Filet : si le navigateur ne livre plus les événements du doigt à la zone (capture perdue, doigt passé
  // sur un bouton), la fenêtre les reçoit encore. Les gestionnaires sont idempotents.
  const dernier = useRef({ suivre: suivreManche, lacher: releaseStick });
  useEffect(() => {
    dernier.current = { suivre: suivreManche, lacher: releaseStick };
  });
  useEffect(() => {
    const bouger = (event: PointerEvent) => void dernier.current.suivre(event);
    const finir = (event: PointerEvent) => void dernier.current.lacher(event);
    window.addEventListener('pointermove', bouger);
    window.addEventListener('pointerup', finir);
    window.addEventListener('pointercancel', finir);
    return () => {
      window.removeEventListener('pointermove', bouger);
      window.removeEventListener('pointerup', finir);
      window.removeEventListener('pointercancel', finir);
    };
  }, []);

  const release = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (releaseStick(event)) return;
    const touch = touches.current.get(event.pointerId);
    if (!touch) return;
    touches.current.delete(event.pointerId);
    const short = timer.current !== null;
    stopTimer();
    if (slowByPress.current && touches.current.size === 0) {
      slowByPress.current = false;
      useDrive.getState().setSlow(false);
    }
    const drive = useDrive.getState();
    if (!drive.input.auto) {
      if (!manche) pedals();
    }
    // Aperçu : un appui bref (ni glissé, ni appui long) lance la course ; sous le pilote, il reprend la main.
    else if (short && !touch.moved && event.type === 'pointerup' && !drive.telemetry.finished) {
      if (drive.apercu) drive.commencer();
      else drive.setAuto(false);
    }
  };

  // Le doigt reste posé quand on change de mode, ou l'écran se démonte : on lâche tout.
  useEffect(() => {
    const held = touches.current;
    held.clear();
    stick.current = null;
    lacherManuel();
    leverManche(mancheEl.current);
    if (!useDrive.getState().input.auto) appliquerManuel();
    return () => {
      held.clear();
      stick.current = null;
      lacherManuel();
      if (timer.current !== null) window.clearTimeout(timer.current);
      if (slowByPress.current) useDrive.getState().setSlow(false);
      slowByPress.current = false;
    };
  }, [auto, manche, libre]);

  return (
    <div
      ref={zone}
      className="mid drive-mid"
      data-conduite={auto ? 'auto' : 'main'}
      data-commande={auto ? undefined : rodeo ? 'rodeo' : manche ? 'manche' : 'pedales'}
      onPointerDown={(event) => {
        const box = zone.current?.getBoundingClientRect();
        if (!box) return;
        const drive = useDrive.getState();
        if (!drive.input.auto && rodeo) return;
        if (!drive.input.auto && manche) {
          prendre(event);
          return;
        }
        zone.current?.setPointerCapture?.(event.pointerId);
        const side = event.clientX - box.left > box.width / 2 ? 'droite' : 'gauche';
        touches.current.set(event.pointerId, { side, x: event.clientX, y: event.clientY, steer: 0, moved: false, at: performance.now() });
        if (!drive.input.auto) {
          pedals();
          return;
        }
        stopTimer();
        timer.current = window.setTimeout(() => {
          timer.current = null;
          slowByPress.current = true;
          useDrive.getState().setSlow(true);
        }, LONG_PRESS_MS);
      }}
      onPointerMove={(event) => {
        if (suivreManche(event)) return;
        const touch = touches.current.get(event.pointerId);
        if (!touch) {
          if (event.pointerType === 'touch' && !(event.target as Element).closest('button, .drive-pave, .drive-nos-coin')) prendre(event);
          return;
        }
        const drive = useDrive.getState();
        if (!drive.input.auto) {
          // L'origine reste celle de l'appui. Revenir au point de départ
          // rend la trajectoire, même après plusieurs changements de côté.
          const dx = event.clientX - touch.x;
          const steer = event.pointerType === 'mouse'
            ? directionSouris(dx)
            : axeManche(dx / PEDAL_STEER_PX);
          if (steer !== touch.steer) {
            touch.steer = steer;
            pedals();
          }
          return;
        }
        const dx = event.clientX - touch.x;
        const dy = event.clientY - touch.y;
        if (!touch.moved && Math.hypot(dx, dy) > 10) {
          touch.moved = true;
          stopTimer();
        }
        if (touch.moved && !drive.director && drive.camera === 'orbite') {
          drive.setOrbit({ yaw: drive.orbit.yaw - dx * ORBIT_YAW_PER_PX, pitch: drive.orbit.pitch + dy * ORBIT_PITCH_PER_PX });
        }
        touch.x = event.clientX;
        touch.y = event.clientY;
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(event) => event.preventDefault()}
    >
      {slow && (
        <p className="drive-badge" role="status">
          Ralenti
        </p>
      )}
      {manche && !finished && !tenu && !faded && <Amorce libre={libre} paysage={paysage} sansNos={sansNos} drift={driftAuPouce} />}
      {manche && !finished && <MancheDessin el={mancheEl} drift={driftAuPouce} />}
      {!auto && !manche && !rodeo && !finished && (
        <div className="drive-pedals" aria-hidden="true" data-estompe={faded}>
          <span className="drive-pedal" data-pedale="frein" data-appui={brake > 0}>
            <i className="drive-pedal-plaque" />
            Frein
            <small>maintiens à gauche</small>
          </span>
          <span className="drive-lane">{libre ? '← glisse pour tourner →' : placement === -1 ? '← à gauche' : placement === 1 ? 'à droite →' : 'glisse pour te placer'}</span>
          <span className="drive-pedal" data-pedale="gaz" data-appui={throttle > 0}>
            <i className="drive-pedal-plaque" />
            Gaz
            <small>maintiens à droite</small>
          </span>
        </div>
      )}
      {!auto && !finished && rodeo && (
        <PaveRodeo>
          <Pedale gaz appui={throttle > 0} />
          <NosButton />
        </PaveRodeo>
      )}
      {!auto && !finished && !rodeo && (
        <PaveManette paysage={paysage} sansNos={sansNos} gaz={throttle > 0} frein={brake > 0} />
      )}
    </div>
  );
}

function Pedale({ gaz, appui }: { gaz: boolean; appui: boolean }) {
  const cle = gaz ? 'gaz' : 'frein';
  const tenir = (on: boolean) => {
    MANUEL[cle] = on;
    appliquerManuel();
  };
  return (
    <button
      type="button"
      className={gaz ? 'drive-pave-btn drive-pave-gaz' : 'drive-pave-btn'}
      data-pouce={cle}
      data-appui={appui}
      aria-pressed={appui}
      aria-label={gaz ? 'Gaz' : 'Frein'}
      title={gaz ? 'Glisse vers les autres commandes' : 'Maintiens à l’arrêt pour reculer'}
      onKeyDown={(event) => {
        if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) tenir(true);
      }}
      onKeyUp={(event) => {
        if (event.key === ' ' || event.key === 'Enter') tenir(false);
      }}
    >
      <svg viewBox="0 0 28 20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {gaz ? <path d="M5 10 14 4l9 6M5 17l9-6 9 6" /> : <path d="M4 6h20M4 13h20" />}
      </svg>
      {gaz ? 'Gaz' : 'Frein'}
    </button>
  );
}

/** Même groupe de commandes en portrait, les pédales sont alors intégrées au manche ou à la route. */
function PaveManette({ paysage, sansNos, gaz, frein }: { paysage: boolean; sansNos: boolean; gaz: boolean; frein: boolean }) {
  const pave = usePave();
  return (
    <div className={paysage ? 'drive-pave' : 'drive-nos-coin'} {...pave}>
      <DriftButton />
      {!sansNos && <NosButton />}
      {paysage && <Pedale gaz={false} appui={frein} />}
      {paysage && <Pedale gaz appui={gaz} />}
    </div>
  );
}

/**
 * DRIFT : l'appui lance la glisse du côté du manche, le doigt qui reste dessus la tient, plein gaz (`usePave`).
 * data-drift : `glisse`, `pret` (le pilote dit qu'un appui agirait), `attente` (trop lent, tout droit, au frein, au bord).
 */
function DriftButton() {
  const ref = useRef<HTMLButtonElement>(null);
  useBoucleImage((pilot) => {
    const bouton = ref.current;
    if (!bouton || !pilot) return;
    const angle = Math.abs(pilot.motion.drift ?? 0);
    const etat = angle >= 0.12 ? 'glisse' : pilot.driftPret ? 'pret' : 'attente';
    if (bouton.dataset.drift !== etat) bouton.dataset.drift = etat;
  });
  const drift = () => livePilot.current?.demanderDrift?.();
  return (
    <button ref={ref} type="button" className="drive-drift-btn" aria-label="Drift" title="Braque dès 26 km/h et tiens Drift (ou X)"
      data-pouce="drift"
      onClick={(event) => { if (!event.detail) drift(); }}
      onContextMenu={(event) => event.preventDefault()}>
      <svg viewBox="0 0 32 19" width="32" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M2 17c0-6 13-1 10-7M10 18c1-3 15 0 11-7" />
        <path d="m13 8 1-4 9-2 4 3 2 4-15 3zM16 12l.3 1M27 10l.3 1" />
      </svg>
      Drift
    </button>
  );
}

/**
 * NOS : chaque appui envoie une poussée de quelques secondes si la réserve le permet. La réserve se
 * lit sur l'anneau (mis à jour à chaque image, sans rendu React) ; data-nos : pret, envoye, vide.
 */
function NosButton() {
  const ref = useRef<HTMLButtonElement>(null);
  const shown = useRef({ reserve: -1, state: '' });
  useBoucleImage((pilot) => {
    const el = ref.current;
    const train = pilot?.train;
    if (!el || !train) return;
    const reserve = Math.round(train.nosReserve * 100);
    if (reserve !== shown.current.reserve) {
      shown.current.reserve = reserve;
      el.style.setProperty('--reserve', `${reserve}%`);
      el.dataset.reserve = String(reserve);
    }
    const state = train.nos ? 'envoye' : train.nosReserve >= 0.12 ? 'pret' : 'vide';
    if (state !== shown.current.state) el.dataset.nos = shown.current.state = state;
  });
  const fire = () => useDrive.getState().fireNos();
  return (
    <button
      ref={ref}
      type="button"
      className="drive-nos"
      aria-label="NOS"
      data-nos="pret"
      data-pouce="nos"
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          fire();
        }
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <DriveIcon name="nos" />
      <span>NOS</span>
    </button>
  );
}

// En cas de refus, le conseil reste dans le bouton et disparaît avec lui au feu vert.
function OffreManette() {
  const [refus, setRefus] = useState(false);
  if (useManette()) return null;
  return (
    <button
      type="button"
      className="drive-offre-manette"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={() => {
        setRefus(false);
        void entrerManette().then((ok) => setRefus(ok === false));
      }}
    >
      <DriveIcon name="manette" />
      <span>
        <b>Mode manette</b>
        <small role="status">{refus ? 'Tourne ton téléphone à la main' : 'plein écran, téléphone couché'}</small>
      </span>
    </button>
  );
}

/**
 * Le bas de l'écran, en léger : « Touche l'écran pour commencer » dans l'aperçu, « pour reprendre la
 * main » sous le pilote automatique ; pendant les feux, en portrait, l'offre « Mode manette » ; au bout
 * d'une route sans arrivée, « Repartir ».
 */
function DriveBas({ apercu, paysage }: { apercu: boolean; paysage: boolean }) {
  const auto = useDrive((state) => state.input.auto);
  const ready = useDrive((state) => state.telemetry.ready);
  const failed = useDrive((state) => state.telemetry.failed);
  const finished = useDrive((state) => state.telemetry.finished);
  const phase = useDrive((state) => state.telemetry.depart);
  const paused = useDrive((state) => state.paused);
  const padBranche = useManetteBranchee();
  const rodeo = useDrive((state) => state.format === 'rodeo');
  // Fin de course : l'écran de fin prend tout le bas (src/ui/drive/FinCourse.tsx).
  const fin = useDrive((state) => state.fin !== null);
  if (!ready || failed || fin) return null;
  if (finished && phase !== 'arrive' && !apercu) {
    return (
      <div className="drive-bas">
        <div className="drive-end">
          <p role="status">Bout de la route. On repart, ou on rentre ?</p>
          <button type="button" className="btn" onClick={() => useDrive.getState().commencer()}>
            Repartir
          </button>
        </div>
      </div>
    );
  }
  // Proposée à tout téléphone en portrait : là où le navigateur ne sait pas tourner l'écran, l'appui
  // dit de le coucher (la manette suit l'orientation).
  const offreManette = !apercu && !auto && !paysage && !rodeo && (phase === 'attente' || phase === 'feux');
  return (
    <div className="drive-bas">
      {offreManette && <OffreManette />}
      {auto && !paused && !finished && (
        <p className="drive-invite" role="status" data-manette={padBranche || undefined}>
          {padBranche ? (apercu ? 'Touche l’écran ou un bouton de la manette pour commencer' : 'Touche l’écran ou un bouton de la manette pour reprendre la main') : apercu ? 'Touche l’écran pour commencer' : 'Touche l’écran pour reprendre la main'}
        </p>
      )}
    </div>
  );
}

/** Durée du fondu de l'écran de chargement, en millisecondes. */
const FONDU_MS = 400;

const ETAPES = [
  { nom: 'La carte', enCours: 'La carte se déplie' },
  { nom: 'La route et le décor', enCours: 'La route et le décor se posent' },
  { nom: 'Le véhicule', enCours: 'Le véhicule sort du garage' },
  { nom: 'Le ciel', enCours: 'Le ciel se pose' },
] as const;

/** Dernière étape du chargement : le ciel du moment choisi (nuit, jour ou aurore). */
const ETAPE_CIEL = {
  aurore: { nom: 'Premiers rayons', enCours: 'Le soleil se lève' },
  nuit: { nom: 'La nuit tombe', enCours: 'La nuit tombe' },
  jour: { nom: 'Le jour se lève', enCours: 'Le jour se lève' },
} as const;

/**
 * Étapes faites, d'après ce que la scène publie sur son élément racine (data-sortie, data-troncons)
 * et la télémétrie : la carte lue (la scène tourne), des tronçons chargés, tous ceux d'autour
 * chargés (le compte ne bouge plus), la première image de la route rendue.
 */
function useEtapes(ready: boolean): number {
  const [faites, setFaites] = useState(0);
  useEffect(() => {
    if (ready) return;
    let last = -1;
    let stableSince = 0;
    const t = window.setInterval(() => {
      const stage = document.querySelector<HTMLElement>(`.${DRIVE_STAGE_CLASS}`);
      const troncons = Number(stage?.dataset.troncons ?? Number.NaN);
      let n = 0;
      if (stage?.dataset.sortie) n = 1;
      if (troncons >= 1) n = 2;
      if (troncons >= 1) {
        if (troncons !== last) {
          last = troncons;
          stableSince = performance.now();
        } else if (performance.now() - stableSince > 1200) n = 3;
      }
      setFaites((value) => Math.max(value, n));
    }, 200);
    return () => window.clearInterval(t);
  }, [ready]);
  return ready ? ETAPES.length : faites;
}

/**
 * Chargement plein écran, du même air que celui du lancement (src/ui/tuto/Chargement.tsx). Monté de
 * nouveau à chaque essai (clé), il revient avec « Réessayer », « Repartir » et « Course suivante ». Sans
 * bouton : on en sort par Précédent ou par Échap.
 */
function DriveLoading() {
  const mapId = useDrive((state) => state.map);
  const ready = useDrive((state) => state.telemetry.ready);
  const failed = useDrive((state) => state.telemetry.failed);
  const vehicle = resolveVehicle(useBuilds((state) => state.current));
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const moment = useDrive((state) => state.moment);
  const map = mapById(mapId);
  const faites = useEtapes(ready);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => setGone(true), reduced ? 0 : FONDU_MS);
    return () => window.clearTimeout(t);
  }, [ready, reduced]);

  // Échap, tant que la route charge : retour au garage (Précédent le fait déjà, par la garde de la sortie).
  useEffect(() => {
    if (ready) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      closeSheet();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready]);

  if (!map || failed || gone) return null;
  const etapes: readonly { nom: string; enCours: string }[] = [...ETAPES.slice(0, ETAPES.length - 1), ETAPE_CIEL[moment] ?? ETAPE_CIEL.nuit];
  const courante = etapes[Math.min(faites, etapes.length - 1)] ?? ETAPES[0];
  return (
    <div className="drive-veil drive-chargement" data-etat="chargement" data-fini={ready || undefined} inert={ready}>
      {map.fond && <FondChargement paysage={mapFileUrl(map, map.fond.paysage)} portrait={mapFileUrl(map, map.fond.portrait)} />}
      <div className="tuto-chargement-bas">
        <p className="tuto-marque">
          <span>Sortie</span>
          <b>{map.name}</b>
        </p>
        {map.hint && <p className="drive-chargement-sous">{map.hint}</p>}
        <ol className="tuto-etapes">
          {etapes.map((etape, index) => (
            <li key={etape.nom} data-etat={index < faites ? 'fait' : index === faites ? 'encours' : 'attente'}>
              {etape.nom}
            </li>
          ))}
        </ol>
        <div
          className="tuto-barre"
          role="progressbar"
          aria-label={`Chargement de ${map.name}`}
          aria-valuemin={0}
          aria-valuemax={ETAPES.length}
          aria-valuenow={faites}
          aria-valuetext={faites >= ETAPES.length ? 'Tout est prêt' : `${courante.enCours}, étape ${faites + 1} sur ${ETAPES.length}`}
        >
          <i style={{ transform: `scaleX(${Math.max(0.06, faites / ETAPES.length)})` }} />
        </div>
        <p className="tuto-chargement-texte" role="status">
          {faites >= ETAPES.length ? 'C’est parti' : faites === 2 ? `${vehicle.name} sort du garage…` : `${courante.enCours}…`}
        </p>
        <p className="drive-credits">Données de la carte : {map.credits.map(creditLine).join(' ; ')}.</p>
      </div>
    </div>
  );
}

/** Erreur : par-dessus la scène, avec « Réessayer » et « Rentrer au garage ». */
function DriveVeil() {
  const mapId = useDrive((state) => state.map);
  const failed = useDrive((state) => state.telemetry.failed);
  const retry = useDrive((state) => state.retry);
  const map = mapById(mapId);

  if (map && !failed) return null;
  return (
    <div className="drive-veil" data-etat="erreur">
      <p className="alert" role="alert">
        <b>La route ne veut pas s’ouvrir.</b>{' '}
        {map
          ? 'Si c’est ta première sortie sur cette carte, il faut du réseau pour la charger. Sinon, réessaie.'
          : 'Aucune carte de sortie dans cette version.'}
      </p>
      {map && (
        <button type="button" className="btn" onClick={retry}>
          Réessayer
        </button>
      )}
      <button type="button" className="btn drive-home" onClick={closeSheet}>
        <DriveIcon name="garage" />
        Rentrer au garage
      </button>
    </div>
  );
}

/**
 * Fondu au noir de l'aperçu au bout d'un parcours ouvert : la scène (src/drive/scene/moteur.ts) lève
 * `fondu` en fin de route, attend que l'écran dise qu'il est noir pour remettre le véhicule au départ, puis le
 * baisse. Sous l'interface (nom de la carte, réglages), jamais sur un appui. Sans mouvement, la scène ne
 * le lève pas : coupe franche.
 */
function FonduNoir() {
  const fondu = useDrive((state) => state.fondu);
  return (
    <div
      className="drive-fondu"
      data-noir={fondu !== 'non' || undefined}
      aria-hidden="true"
      // La scène attend cette confirmation : le noir est atteint pour de bon, même quand les images sont rares.
      onTransitionEnd={(event) => {
        if (event.propertyName === 'opacity' && useDrive.getState().fondu === 'sortie') useDrive.getState().setFondu('noir');
      }}
    />
  );
}

export function DriveScreen() {
  const attempt = useDrive((state) => state.attempt);
  const mapId = useDrive((state) => state.map);
  const apercu = useDrive((state) => state.apercu);
  const paysage = useMediaQuery(PAYSAGE);
  const reglages = useReglages();
  const pause = useDrive((state) => state.paused && state.fin === null);
  const quitter = useQuitter((state) => state.ouvert);
  const auto = useDrive((state) => state.input.auto);
  const prete = useDrive((state) => state.telemetry.ready && !state.telemetry.failed && !state.telemetry.finished);
  // Une manette physique fait comme l'appui sur la route : un bouton de face ou Start lance la course
  // depuis l'aperçu, ou rend le volant sous le pilote automatique.
  const reprendre = () => {
    const drive = useDrive.getState();
    if (drive.apercu) drive.commencer();
    else drive.setAuto(false);
  };
  useBoutonManette(auto && prete && !pause && !reglages.ouvert, reprendre);
  // Au clavier : Entrée, Espace ou la touche des gaz.
  useToucheLancement(auto && prete && !pause && !reglages.ouvert, reprendre);
  usePauseClavier(!apercu && prete && !reglages.ouvert && !quitter);
  // Sous pilote automatique, Start rend le volant ; il ne fait que refermer une pause déjà ouverte.
  usePauseManette(!apercu && (!auto || pause) && prete && !reglages.ouvert && !quitter);
  // Une rotation relâche les contacts tactiles, pas les touches encore enfoncées.
  useClavier(!auto && prete);
  useSecousseTrottoir();
  // Le son du moteur suit la sortie tant que l'écran est là ; il se coupe au retour au garage.
  useEffect(() => brancherSonSortie(), []);
  // En rentrant au garage, le mode manette s'arrête : verrou levé, plein écran quitté.
  useEffect(
    () => () => {
      lacherManuel();
      void quitterManette();
    },
    [],
  );

  // Page cachée (appel, écran éteint) : la course revient en pause ; l'écran reste allumé pendant la sortie.
  useEffect(() => brancherPauseCachee(), []);
  useEffect(() => garderEcranAllume(), []);

  return (
    <>
      <DriveTop apercu={apercu} reglages={reglages.ouvert} ouvrirReglages={reglages.ouvrir} />
      {!apercu && <NosEffet />}
      <FonduNoir />
      <DriveGestures key={paysage ? 'paysage' : 'portrait'} paysage={paysage} />
      <DriveBas apercu={apercu} paysage={paysage} />
      <DriveVeil />
      <SonEtat />
      <ArriveePanneau />
      {!apercu && <AnnonceBalade />}
      {!apercu && <DriftCompteur />}
      <FinCourse />
      {pause && prete && !apercu && !reglages.ouvert && !quitter && <MenuPause ouvrir={reglages.ouvrir} />}
      {reglages.ouvert && <ReglagesPanneau paysage={paysage} fermer={reglages.fermer} />}
      <DriveLoading key={`${mapId ?? ''}-${attempt}`} />
    </>
  );
}
