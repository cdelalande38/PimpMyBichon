// Quelqu'un de la bande parle : son portrait (la vue de son véhicule, dans sa couleur), son nom, son texte. Le narrateur
// n'a pas de portrait, son texte est en italique ; « inconnue » reste une silhouette noire tant qu'on ne sait pas qui c'est.

import { type CSSProperties } from 'react';
import { adversaireParId } from '../../data/adversaires.ts';
import { CARRIERE, type RendezVous } from '../../data/carriere.ts';
import { HISTOIRE, neonDe, type Replique } from '../../data/histoire.ts';
import { indexCourant } from '../../jeu/carriere.ts';
import { verdictDe } from '../../jeu/carriereCloture.ts';
import type { Bilan } from '../../jeu/contrat.ts';
import { motDeFin } from '../../jeu/histoire.ts';
import { useJeu } from '../../state/jeu.ts';
import { Apercu } from '../catalogue/Apercu.tsx';
import { LettreNeon } from './Enseigne.tsx';
import './histoire.css';

export function Bulle({ replique }: { replique: Replique }) {
  const qui = adversaireParId(replique.qui);
  if (replique.qui === null) return <p className="bulle bulle-narrateur">{replique.texte}</p>;
  return (
    <figure className="bulle" style={{ '--qui': qui?.couleur } as CSSProperties}>
      <span className="bulle-portrait" data-inconnue={!qui || undefined} aria-hidden="true">
        {qui ? (
          <Apercu type="garage" id={qui.vehicule} />
        ) : (
          <svg viewBox="0 0 48 48" focusable="false">
            <path d="M24 9c6 0 10 4.4 10 10.5 0 4.3-1.9 7.7-4.7 9.5v2.4c7 1.3 11.7 5.4 12.7 16.6H6c1-11.2 5.7-15.3 12.7-16.6V29c-2.8-1.8-4.7-5.2-4.7-9.5C14 13.4 18 9 24 9z" />
          </svg>
        )}
      </span>
      <figcaption className="bulle-nom">{qui?.nom ?? '???'}</figcaption>
      <blockquote className="bulle-texte">{replique.texte}</blockquote>
    </figure>
  );
}

/** Sur la fiche d'un rendez-vous ouvert : ce qu'on lui dit avant de partir. Un rendez-vous plus loin garde sa surprise. */
export function BulleAvant({ rdv }: { rdv: RendezVous }) {
  const ouvert = useJeu((state) => CARRIERE.findIndex((r) => r.id === rdv.id) <= indexCourant(state.carriere, CARRIERE));
  const replique = HISTOIRE.rendezVous[rdv.id]?.avant;
  return ouvert && replique ? <Bulle replique={replique} /> : null;
}

/** Sur l'écran de fin, entre ce qui défile et les boutons : le mot de la bande et, au premier passage réussi, la lettre gagnée. */
export function MotDeFin({ bilan }: { bilan: Bilan }) {
  const verdict = verdictDe(bilan);
  const mot = motDeFin(verdict, bilan.resultat.temps);
  if (!mot) return null;
  return (
    <div className="fin-histoire" style={{ '--neon': neonDe(verdict?.saison.id) } as CSSProperties} data-lettre={mot.lettre ?? undefined}>
      {mot.replique && <Bulle replique={mot.replique} />}
      {mot.lettre && (
        <span className="fin-histoire-lettre" role="img" aria-label={`Lettre gagnée : ${mot.lettre}`}>
          <LettreNeon lettre={mot.lettre} />
        </span>
      )}
    </div>
  );
}
