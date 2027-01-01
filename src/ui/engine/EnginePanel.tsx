// Entrée « Booster » : quatre volets, un seul à la fois. « Niveau » (Booster.tsx) : la montée en cinq paliers, ce qu'on voit
// en premier ; « Réglages » : les postes de la fiche (reprogrammation, carburation) et les trois chiffres du moteur ;
// « Nitro » ; « Essai » : le départ arrêté et le son. Les postes et les gains sont des données
// (src/data/enginePrep.ts) ; les choix vont dans le build. Chaque option au-dessus de l'origine est un article de la boutique,
// valable pour tous les véhicules : non acquise, elle porte un cadenas et son prix, et un appui ouvre le bloc d'achat partagé
// (src/ui/jeu/Achat.tsx) ; payée, elle se monte. Une option déjà montée sans l'article (une sauvegarde
// d'avant) reste montée et continue d'agir : rien n'est retiré (src/ui/nonAcquis.tsx).

import { useId, useState } from 'react';
import { NIVEAUX_BOOST } from '../../data/boost.ts';
import {
  BOOST_LABEL,
  FEED_LABEL,
  FUEL_LABEL,
  ORIGIN_LABEL,
  articlePrep,
  chosenOption,
  computePrep,
  gainPieces,
  resultLabelFor,
  slotsFor,
  type PrepOption,
  type PrepSlot,
} from '../../data/enginePrep.ts';
import { articleParId } from '../../data/boutique.ts';
import type { Build, VehicleId } from '../../data/vehicleTypes.ts';
import { PLUS_RAPIDE, resolveVehicle } from '../../data/vehicles.ts';
import { possedeDans } from '../../jeu/achats.ts';
import { useBuilds } from '../../state/builds.ts';
import { useJeu } from '../../state/jeu.ts';
import { Achat } from '../jeu/Achat.tsx';
import { dollars } from '../jeu/libelles.ts';
import { nomNonAcquis, NoteNonAcquise } from '../nonAcquis.tsx';
import { Padlock } from '../paint/Padlock.tsx';
import { Banc } from './Banc.tsx';
import { Booster } from './Booster.tsx';
import { EngineSoundControls } from './EngineSoundControls.tsx';
import './engine.css';

const NBSP = ' ';

function hp(value: number): string {
  return `${value}${NBSP}ch`;
}

const VOLETS = [
  { id: 'niveau', label: 'Niveau' },
  { id: 'reglages', label: 'Réglages' },
  { id: 'nitro', label: 'Nitro' },
  { id: 'essai', label: 'Essai' },
] as const;

/** Option dont le bloc d'achat est ouvert : poste et option. */
interface EnAchat {
  vehicle: VehicleId;
  slot: string;
  option: string;
}

function SlotRow({
  slot,
  vehicle,
  build,
  engine,
  achat,
  setAchat,
  setMessage,
}: {
  slot: PrepSlot;
  vehicle: VehicleId;
  build: Build | undefined;
  engine: Parameters<typeof chosenOption>[0];
  achat: EnAchat | null;
  setAchat: (achat: EnAchat | null) => void;
  setMessage: (text: string | null) => void;
}) {
  const setPart = useBuilds((state) => state.setPart);
  // Ce qui est acheté (src/state/jeu.ts) : la fiche suit un achat sans qu'on ait à la rouvrir.
  const acquis = useJeu((state) => state.articles);
  const titleId = useId();
  const modele = resolveVehicle(vehicle);
  const chosen = chosenOption(engine, build, slot.id);
  const article = (option: PrepOption) => articleParId(articlePrep(slot.id, option.id));
  const locked = (option: PrepOption) => {
    const item = article(option);
    return item !== undefined && !possedeDans({ articles: acquis }, item.id);
  };
  const enAchat = achat?.vehicle === vehicle && achat.slot === slot.id ? slot.options.find((option) => option.id === achat.option && locked(option)) : undefined;
  const enAchatArticle = enAchat ? article(enAchat) : undefined;
  return (
    <section className="engine-slot" aria-labelledby={titleId}>
      <h3 id={titleId}>{slot.label}</h3>
      <p className="engine-hint">{slot.hint}</p>
      <div className="chips engine-chips" role="group" aria-labelledby={titleId}>
        <button
          type="button"
          className="chip"
          aria-pressed={chosen === undefined}
          onClick={() => {
            setAchat(null);
            setMessage(null);
            setPart(vehicle, slot.id, null);
          }}
        >
          {ORIGIN_LABEL}
          <small>Comme sorti d’usine</small>
        </button>
        {slot.options.map((option) => {
          const shut = locked(option);
          const essai = computePrep(modele, { parts: { ...build?.parts, [slot.id]: option.id } });
          return (
            <button
              key={option.id}
              type="button"
              className="chip"
              data-option={option.id}
              data-verrou={shut ? 'ferme' : undefined}
              aria-pressed={chosen?.id === option.id}
              aria-expanded={shut ? enAchat?.id === option.id : undefined}
              aria-label={shut ? (chosen?.id === option.id ? nomNonAcquis(option.label, option.prix) : `${option.label}, verrouillé : ${option.prix} dollars`) : undefined}
              onClick={() => {
                setMessage(null);
                if (shut) {
                  setAchat(enAchat?.id === option.id ? null : { vehicle, slot: slot.id, option: option.id });
                  return;
                }
                setAchat(null);
                setPart(vehicle, slot.id, option.id);
              }}
            >
              {option.label}
              <small>{option.hint}</small>
              <span className="engine-offre">
                {essai && <b>{slot.effect === 'shot' ? '+' + hp(essai.nitro) : hp(essai.prepared)}</b>}
                {shut && (
                  <small className="engine-prix">
                    <Padlock open={false} className="engine-lock" />
                    {dollars(option.prix)}
                  </small>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {/* Une option montée sans être acquise reste en place : la fiche le dit (src/ui/nonAcquis.tsx). */}
      {chosen && locked(chosen) && <NoteNonAcquise label={chosen.label} prix={chosen.prix} />}
      {enAchat && enAchatArticle && (
        <>
          <Banc vehicle={modele} build={build} option={{ slot: slot.id, id: enAchat.id, label: enAchat.label }} />
          <Achat
            key={`${slot.id}-${enAchat.id}`}
            article={enAchatArticle}
            fait={`Payé, c’est monté sur ce véhicule. ${enAchatArticle.label} est disponible pour les autres.`}
            onClose={() => setAchat(null)}
            onDone={(text) => {
              setAchat(null);
              setMessage(text);
              setPart(vehicle, slot.id, enAchat.id);
            }}
          />
        </>
      )}
    </section>
  );
}

export function EnginePanel() {
  const current = useBuilds((state) => state.current);
  const builds = useBuilds((state) => state.builds);
  const setPart = useBuilds((state) => state.setPart);
  const vehicle = resolveVehicle(current);
  const engine = vehicle?.engine;
  const prep = vehicle ? computePrep(vehicle, builds[vehicle.id]) : null;
  const pieces = vehicle ? gainPieces(vehicle, builds[vehicle.id]) : null;
  // La référence du garage n'a pas de niveau à monter : sa fiche s'ouvre sur les réglages.
  const reference = vehicle?.id === PLUS_RAPIDE.id;
  const [choisi, setVolet] = useState<(typeof VOLETS)[number]['id']>('niveau');
  const volet = reference && choisi === 'niveau' ? 'reglages' : choisi;
  const [achat, setAchat] = useState<EnAchat | null>(null);
  const [message, setMessage] = useState<{ vehicle: VehicleId; text: string } | null>(null);

  if (!vehicle || !engine || !prep) {
    return (
      <div className="engine">
        <EngineSoundControls />
        <p className="engine-empty">
          {vehicle ? `${vehicle.name} n’a pas encore de moteur déclaré` : 'Aucun véhicule à l’écran'}
          &nbsp;: pas de fiche de préparation pour l’instant.
        </p>
      </div>
    );
  }

  const build = builds[vehicle.id];
  const slots = slotsFor(engine);
  const touched = slots.some((slot) => chosenOption(engine, build, slot.id) !== undefined);

  const poste = (slot: PrepSlot) => (
    <SlotRow key={slot.id} slot={slot} vehicle={vehicle.id} build={build} engine={engine} achat={achat} setAchat={setAchat} setMessage={(text) => setMessage(text === null ? null : { vehicle: vehicle.id, text })} />
  );

  return (
    <div className="engine" data-volet={volet}>
      <nav className="tabs engine-volets" aria-label="Booster">
        {VOLETS.filter((item) => !reference || item.id !== 'niveau').map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={volet === item.id ? 'true' : undefined}
            onClick={() => {
              setAchat(null);
              setMessage(null);
              setVolet(item.id);
            }}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {volet === 'niveau' && <Booster key={vehicle.id} vehicle={vehicle} build={build} />}

      {volet === 'reglages' && (
        <>
          <dl className="engine-figures" aria-live="polite">
            <div>
              <dt>Origine</dt>
              <dd data-testid="moteur-origine">{hp(prep.origin)}</dd>
            </div>
            <div className="engine-gain">
              <dt>Gain</dt>
              <dd data-testid="moteur-gain">{`+${NBSP}${hp(prep.gain)}`}</dd>
            </div>
            <div className="engine-result">
              <dt>{resultLabelFor(engine)}</dt>
              <dd data-testid="moteur-prepare">{hp(prep.prepared)}</dd>
            </div>
          </dl>
          {slots.filter((slot) => slot.effect === 'ratio').map(poste)}
          {reference && (
            <p className="engine-note">
              {vehicle.name} est la référence du garage&nbsp;: les autres le rattrapent au niveau {NIVEAUX_BOOST.length}. Ici, tu creuses l’écart.
            </p>
          )}
          {/* Pièces optimisées sur l'établi (Moteur) : comprises dans le gain et le total. */}
          {pieces && pieces.pourcent > 0 && (
            <p className="engine-note engine-pieces" data-testid="moteur-pieces">
              Dont pièces du moteur&nbsp;: <strong>{`+${NBSP}${pieces.pourcent}${NBSP}%`}</strong>, soit {`+${NBSP}${hp(pieces.chevaux)}`}, réglées dans Moteur.
            </p>
          )}
          <p className="engine-spec">
            <strong>{engine.label}</strong>
            <span>{[FUEL_LABEL[engine.fuel], FEED_LABEL[engine.feed], BOOST_LABEL[engine.boost]].join(' · ')}</span>
          </p>
          <button
            type="button"
            className="btn engine-reset"
            disabled={!touched}
            onClick={() => {
              setAchat(null);
              setMessage(null);
              for (const slot of slots) setPart(vehicle.id, slot.id, null);
            }}
          >
            Tout remettre d’origine
          </button>
        </>
      )}

      {volet === 'nitro' && (
        <>
          {slots.filter((slot) => slot.effect === 'shot').map(poste)}
          {prep.nitro > 0 && (
            <p className="engine-nitro" data-testid="moteur-nitro">
              Bouteille ouverte&nbsp;: <strong>{`+${NBSP}${hp(prep.nitro)}`}</strong>, soit {hp(prep.withNitro)}{' '}
              le temps de la poussée.
            </p>
          )}
        </>
      )}

      {volet === 'essai' && (
        <>
          <Banc vehicle={vehicle} build={build} />
          <EngineSoundControls />
          <p className="engine-note">Temps simulés avec la conduite du jeu sur piste sèche, pas un passage au banc réel.</p>
        </>
      )}

      {message?.vehicle === vehicle.id && (
        <p className="engine-message" role="status">
          {message.text}
        </p>
      )}
    </div>
  );
}
