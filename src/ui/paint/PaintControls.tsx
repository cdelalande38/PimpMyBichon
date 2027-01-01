// Entrée « Peinture » du menu (§ 5.2), sur un seul écran : la zone (puces, toujours en haut), puis ses couleurs ou ses
// finitions (deux onglets), et le cadenas au bout des onglets. Changer de zone garde l'onglet ouvert. Seul le nuancier
// prend toute la place ; « Retour » le referme.
// Cadenas fermé : la zone suit la carrosserie, ses choix sont grisés et ne changent rien ; un appui dit pourquoi et
// propose de l'ouvrir. Tout part des données : zones du manifeste, src/data/paintColors.ts, src/data/finishes.ts.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { finish as findFinish, FINISHES } from '../../data/finishes.ts';
import { PAINT_COLORS } from '../../data/paintColors.ts';
import { resolveVehicle } from '../../data/vehicles.ts';
import type { Hex, Paint, VehicleManifest } from '../../data/vehicleTypes.ts';
import { FLAKE_RANGE, isLinked, resolvePaints, useBuilds } from '../../state/builds.ts';
import { useDock, type PaintStep, type PickerTarget } from '../../state/dock.ts';
import { useRevealPressed } from '../scroll.ts';
import { ColorPicker } from './ColorPicker.tsx';
import { Padlock } from './Padlock.tsx';
import {
  color2Value,
  flakeValue,
  formatMillimeters,
  hasColor2,
  hasFlake,
  LOCK_MESSAGE_MS,
  lockLabel,
  lockMessage,
  lockReminder,
  lockState,
  masterPhrase,
  orderedZones,
  paintTarget,
  pickableColors,
  relockLoses,
  relockQuestion,
} from './paintLogic.ts';
import { PictoFinition } from '../pictos/Pictos.tsx';
import './paint.css';

type Step = PaintStep;

const STEPS: ReadonlyArray<{ id: Step; label: string }> = [
  { id: 'couleur', label: 'Couleur' },
  { id: 'finition', label: 'Finition' },
];

/**
 * Message d'un appui sur une peinture verrouillée : posé au-dessus du dock (il n'ajoute aucune
 * hauteur au menu), non bloquant, lu par les lecteurs d'écran. Il s'efface seul, ou au choix suivant.
 * `token` : 0, rien ; toute autre valeur, un nouvel appui (le compte à rebours repart).
 */
function LockNotice({ token, message, onOpen, onDone }: { token: number; message: string; onOpen: () => void; onDone: () => void }) {
  const [bottom, setBottom] = useState<number | null>(null);
  useEffect(() => {
    if (!token) return;
    const timer = window.setTimeout(onDone, LOCK_MESSAGE_MS);
    return () => window.clearTimeout(timer);
  }, [token, onDone]);
  // Bord haut du dock, relevé à l'apparition : le message se pose juste au-dessus, sur la scène.
  const anchor = (element: HTMLDivElement | null) => {
    const dock = element?.closest('footer');
    if (!dock) return;
    const next = Math.round(window.innerHeight - dock.getBoundingClientRect().top + 8);
    if (next !== bottom) setBottom(next);
  };
  return (
    <div ref={anchor} className="paint-notice-live" role="status" aria-live="polite">
      {token > 0 && (
        <div key={token} className="paint-notice" style={bottom === null ? undefined : { bottom }}>
          <Padlock open={false} />
          <p>{message}</p>
          <button type="button" className="btn paint-notice-open" onClick={onOpen}>
            Ouvrir le cadenas
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Avant de refermer un cadenas qui ferait perdre une peinture à part : la question, dans le menu,
 * et deux boutons de 48 px. « Garder » est le choix par défaut (il prend le focus) ; Échap vaut
 * « garder ». Rien ne change avant « Refermer ».
 */
function RelockConfirm({ question, onKeep, onConfirm }: { question: string; onKeep: () => void; onConfirm: () => void }) {
  useEffect(() => {
    // Phase de capture : Échap répond ici avant de faire remonter le dock d'un niveau.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      onKeep();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onKeep]);
  return (
    <div className="paint-confirm" role="alertdialog" aria-modal="false" aria-labelledby="paint-confirm-q">
      <p id="paint-confirm-q">
        <Padlock open={false} />
        {question}
      </p>
      <div className="paint-confirm-acts">
        <button type="button" className="btn cta paint-confirm-keep" autoFocus onClick={onKeep}>
          Garder sa peinture
        </button>
        <button type="button" className="btn paint-confirm-ok" onClick={onConfirm}>
          Refermer le cadenas
        </button>
      </div>
    </div>
  );
}

function PaintEditor({ manifest }: { manifest: VehicleManifest }) {
  const vehicle = manifest.id;
  const build = useBuilds((state) => state.builds[vehicle]);
  const recents = useBuilds((state) => state.recents);
  const setPaint = useBuilds((state) => state.setPaint);
  const setLinked = useBuilds((state) => state.setLinked);
  const rememberColor = useBuilds((state) => state.rememberColor);
  const zones = useMemo(() => orderedZones(manifest), [manifest]);
  // Zone maîtresse dans une phrase : « la carrosserie », « le réservoir » (manifeste).
  const phrase = masterPhrase(manifest);
  // La zone choisie est un niveau du dock (src/state/dock.ts) ; sans lui, la dernière peinte, sinon la première.
  const levels = useDock((state) => state.levels);
  const lastZone = useDock((state) => state.zone);
  const setLevels = useDock((state) => state.setLevels);
  const back = useDock((state) => state.back);
  const first = levels[0];
  // Changement de véhicule : la zone de la pile peut ne plus exister.
  const zoneLevel = first?.kind === 'zone' && zones.some((zone) => zone.id === first.zone) ? first : null;
  const second = levels[1];
  const zoneId = zoneLevel?.zone ?? (zones.some((zone) => zone.id === lastZone) ? lastZone : null) ?? zones[0]?.id ?? '';
  const step: Step = zoneLevel?.step ?? 'couleur';
  const setZone = (id: string, next: Step) => setLevels([{ kind: 'zone', zone: id, step: next }]);

  const paints = useMemo(() => resolvePaints(manifest, build), [manifest, build]);
  const paint: Paint | undefined = paints[zoneId];
  const zone = manifest.zones.find((item) => item.id === zoneId);
  const lock = lockState(manifest, build, zoneId);
  const locked = lock === 'ferme';
  const target = paintTarget(manifest, build, zoneId);
  const finish = paint ? findFinish(paint.finish) : undefined;
  // Une zone verrouillée n'ouvre pas le nuancier (il n'y reste pas si elle se referme).
  const picker: PickerTarget | null = zoneLevel && second?.kind === 'nuancier' && !locked ? second.target : null;
  const setPicker = (target: PickerTarget | null) => {
    if (target) setLevels([{ kind: 'zone', zone: zoneId, step }, { kind: 'nuancier', target }]);
    else if (picker) back();
  };

  // Message du cadenas : un compteur, pour qu'un nouvel appui relance son compte à rebours.
  const [notice, setNotice] = useState(0);
  const [noticeZone, setNoticeZone] = useState(zoneId);
  if (noticeZone !== zoneId) {
    // Autre zone : le message de la précédente n'a plus lieu d'être.
    setNoticeZone(zoneId);
    setNotice(0);
  }
  const hideNotice = useCallback(() => setNotice(0), []);

  const zoneRow = useRevealPressed<HTMLDivElement>(`${vehicle}-${zoneId}`);
  const choiceRow = useRevealPressed<HTMLDivElement>(`${step}-${paint?.color}-${paint?.finish}`);

  // Dernières couleurs : l'ordre affiché est figé tant que la zone est ouverte. Le store range la
  // couleur choisie en tête ; la rangée, elle, ne bouge pas sous le doigt. Une couleur nouvelle
  // (nuancier, palette) s'ajoute au bout ; celles qui sortent du store restent jusqu'à la sortie.
  const freezeKey = `${zoneId}|${picker ?? ''}`;
  const [frozen, setFrozen] = useState({ key: freezeKey, list: recents });
  if (frozen.key !== freezeKey) setFrozen({ key: freezeKey, list: recents });
  const shownRecents = frozen.key === freezeKey ? [...frozen.list, ...recents.filter((hex) => !frozen.list.includes(hex))] : recents;

  // Refermer un cadenas qui ferait perdre une peinture à part : une question d'abord (zone en attente).
  const [relock, setRelock] = useState<string | null>(null);
  // La question partie, le focus revient sur le cadenas qui l'a posée (sinon il retombe sur la page).
  const relockFrom = useRef<string | null>(null);
  const keepPaint = useCallback(() => setRelock(null), []);
  useEffect(() => {
    if (relock !== null || relockFrom.current === null) return;
    const selector = relockFrom.current;
    relockFrom.current = null;
    document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  }, [relock]);

  if (!zone || !paint || !finish) {
    return <p className="paint-note">Ce véhicule n’a pas de zone à peindre.</p>;
  }

  /** Geste sur une peinture : verrouillée, le message ; sinon le choix, et le message s'efface. */
  const choose = (apply: () => void) => () => {
    if (locked) {
      setNotice((count) => count + 1);
      return;
    }
    setNotice(0);
    apply();
  };
  const putColor = (hex: Hex, field: PickerTarget = 'color') => setPaint(vehicle, target, { [field]: hex });
  const chooseColor = (hex: Hex) =>
    choose(() => {
      putColor(hex);
      rememberColor(hex);
    });
  // Ouvrir garde l'image telle quelle : la peinture du moment (celle de la carrosserie) devient
  // celle de la zone. Refermer rend la zone à la carrosserie.
  const toggleLock = () => {
    setNotice(0);
    if (!isLinked(manifest, build, zoneId) && relockLoses(manifest, build, zoneId)) {
      relockFrom.current = 'footer.dock .paint-lockbtn';
      setRelock(zoneId);
      return;
    }
    setLinked(vehicle, zoneId, !isLinked(manifest, build, zoneId), paint);
  };
  const disabled = locked ? { 'aria-disabled': true as const } : {};

  const pickerValue = picker === 'color2' ? color2Value(paint.color, paint.finish, paint.color2) : paint.color;
  const pickerTitle = picker === 'color2' ? `Seconde teinte · ${zone.label}` : zone.label;

  if (picker) {
    return (
      <div className="paint">
        <ColorPicker
          value={pickerValue}
          title={pickerTitle}
          pickables={pickableColors(manifest, build, zoneId)}
          onLive={(hex) => putColor(hex, picker)}
          onCommit={(hex) => {
            putColor(hex, picker);
            rememberColor(hex);
          }}
          onClose={() => setPicker(null)}
        />
      </div>
    );
  }

  const zonesBar = (
    <div ref={zoneRow} className="chips paint-zones" role="group" aria-label="Zones">
      {zones.map((item) => {
        const itemPaint = paints[item.id];
        return (
          <button key={item.id} type="button" className="chip chip-swatch paint-zone" aria-pressed={item.id === zoneId} onClick={() => setZone(item.id, step)}>
            {itemPaint && <span className="swatch" aria-hidden="true" style={{ background: itemPaint.color }} />}
            <b>{item.label}</b>
          </button>
        );
      })}
    </div>
  );

  // Le cadenas au bout de la ligne des onglets. Fermé, « Ouvrir » ; ouvert, « Refermer ».
  const lockButton = lock !== 'aucun' && (
    <button type="button" className="paint-lockbtn" data-cadenas={lock} aria-label={lockLabel(zone.label, lock, phrase)} onClick={toggleLock}>
      <Padlock open={!locked} />
      <span aria-hidden="true">{locked ? 'Ouvrir' : 'Refermer'}</span>
    </button>
  );
  // Rappel sous les choix, dans les deux états : la hauteur du dock ne saute pas au cadenas.
  const reminder = lock !== 'aucun' && (
    <p className="paint-reminder" data-cadenas={lock}>
      <Padlock open={!locked} />
      {lockReminder(lock, phrase)}
    </p>
  );

  const colorRow = (
    <div ref={choiceRow} className="chips paint-colors" role="group" aria-label="Couleurs">
      <button type="button" className="paint-dot paint-other" {...disabled} onClick={choose(() => setPicker('color'))}>
        <span className="paint-dot-disc paint-rainbow" aria-hidden="true" />
        <span className="paint-dot-label">Autre couleur</span>
      </button>
      {PAINT_COLORS.map((color) => (
        <button
          key={color.id}
          type="button"
          className="paint-dot"
          aria-label={color.label}
          title={color.label}
          aria-pressed={paint.color === color.hex}
          {...disabled}
          onClick={chooseColor(color.hex)}
        >
          <span className="paint-dot-disc" aria-hidden="true" style={{ background: color.hex }} />
        </button>
      ))}
      {shownRecents.length > 0 && (
        <span className="paint-sep" aria-hidden="true">
          Dernières
        </span>
      )}
      {shownRecents.map((hex) => (
        <button
          key={hex}
          type="button"
          className="paint-dot"
          aria-label={`Récente ${hex}`}
          title={hex}
          aria-pressed={paint.color === hex && !PAINT_COLORS.some((color) => color.hex === hex)}
          {...disabled}
          onClick={chooseColor(hex)}
        >
          <span className="paint-dot-disc" aria-hidden="true" style={{ background: hex }} />
        </button>
      ))}
    </div>
  );

  const finishRow = (
    <div ref={choiceRow} className="chips paint-finishes" role="group" aria-label="Finitions">
      {FINISHES.map((item) => (
        <button
          key={item.id}
          type="button"
          className="chip chip-picto"
          aria-pressed={paint.finish === item.id}
          {...disabled}
          // Nouvelle finition : sa taille de paillette d'origine revient ; la seconde teinte reste.
          onClick={choose(() => setPaint(vehicle, target, { finish: item.id, flake: undefined }))}
        >
          {/* Une sphère peinte de la teinte de la zone, avec le reflet de la finition. */}
          <PictoFinition finish={item} color={paint.color} />
          <span className="chip-text">
            <b>{item.label}</b>
            <small>{item.hint}</small>
          </span>
        </button>
      ))}
    </div>
  );

  const extraRow = (hasFlake(finish) || hasColor2(finish)) && (
    <div className="paint-extra">
      {hasFlake(finish) && (
        <label className="paint-flake">
          <span>Paillette</span>
          <input
            type="range"
            min={FLAKE_RANGE.min}
            max={FLAKE_RANGE.max}
            step={0.1}
            value={flakeValue(paint.finish, paint.flake)}
            aria-valuetext={formatMillimeters(flakeValue(paint.finish, paint.flake))}
            {...disabled}
            // Verrouillé : le curseur reste où il est (valeur contrôlée), le message s'affiche.
            onPointerDown={locked ? () => setNotice((count) => count + 1) : undefined}
            onChange={(event) => {
              const value = Number(event.target.value);
              choose(() => setPaint(vehicle, target, { flake: value }))();
            }}
          />
          <output>{formatMillimeters(flakeValue(paint.finish, paint.flake))}</output>
        </label>
      )}
      {hasColor2(finish) && (
        <button type="button" className="btn paint-color2" {...disabled} onClick={choose(() => setPicker('color2'))}>
          <span className="swatch" aria-hidden="true" style={{ background: color2Value(paint.color, paint.finish, paint.color2) }} />
          Seconde teinte
        </button>
      )}
    </div>
  );

  const noticeEl = <LockNotice token={locked ? notice : 0} message={lockMessage(phrase)} onOpen={toggleLock} onDone={hideNotice} />;
  const rootClass = ['paint', locked && 'paint-locked'].filter(Boolean).join(' ');

  const relockZone = relock !== null && lockState(manifest, build, relock) === 'ouvert' ? manifest.zones.find((item) => item.id === relock) : undefined;
  if (relockZone) {
    return (
      <div className="paint">
        <RelockConfirm
          question={relockQuestion(relockZone.label, phrase)}
          onKeep={keepPaint}
          onConfirm={() => {
            setRelock(null);
            setLinked(vehicle, relockZone.id, true);
          }}
        />
      </div>
    );
  }

  // Sous les choix, une ligne : la paillette et la seconde teinte quand la finition en a, sinon le rappel du cadenas ou la
  // finition en cours.
  const foot =
    step === 'finition' && extraRow ? (
      extraRow
    ) : lock !== 'aucun' ? (
      reminder
    ) : (
      <p className="paint-now">
        {step === 'couleur' ? `Finition : ${finish.label}` : 'Pas de paillette sur cette finition'}
      </p>
    );
  return (
    <div className={rootClass}>
      {zonesBar}
      <div className="paint-frame">
        <div className="paint-bar paint-bar-steps">
          <nav className="tabs paint-steps" aria-label="Peinture">
            {STEPS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={step === item.id ? 'true' : undefined}
                onClick={() => setZone(zoneId, item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
          {lockButton}
        </div>
        {step === 'couleur' ? colorRow : finishRow}
        <div className="paint-foot">{foot}</div>
      </div>
      {noticeEl}
    </div>
  );
}

export function PaintControls() {
  const current = useBuilds((state) => state.current);
  const manifest = resolveVehicle(current);
  if (!manifest) return <p className="paint-note">Aucun véhicule au garage pour l’instant.</p>;
  return <PaintEditor key={manifest.id} manifest={manifest} />;
}
