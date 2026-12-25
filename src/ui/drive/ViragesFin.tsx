// Les virages d'une course de drift, sur l'écran de fin (src/ui/drive/FinCourseVue.tsx) : une pastille numérotée par virage,
// à la teinte et à la lettre de sa note, la légende, puis une phrase : le meilleur, et celui où il reste le plus à prendre,
// avec ce qui lui a vraiment manqué (src/jeu/viragesDrift.ts).

import { useEffect, useRef, type CSSProperties } from 'react';
import { MANQUES_VIRAGE, NOTES_VIRAGE } from '../../data/drift.ts';
import type { BilanVirage, NoteVirage } from '../../jeu/contrat.ts';
import './viragesFin.css';

const NOTES = Object.keys(NOTES_VIRAGE) as readonly NoteVirage[];
const reussi = (v: BilanVirage) => v.note === 'propre' || v.note === 'enorme';
const teinte = (note: NoteVirage) => ({ '--note': NOTES_VIRAGE[note].couleur }) as CSSProperties;

/** Le meilleur virage, et celui à travailler. */
export function phraseVirages(virages: readonly BilanVirage[]): string {
  const aRevoir = virages.filter((v) => !reussi(v));
  if (aRevoir.length === 0) return 'Rien à redire\u00a0: tous tes virages sont propres.';
  // Un raté d'abord : c'est la pastille qui saute aux yeux.
  const rates = aRevoir.filter((v) => v.note === 'rate');
  const cible = (rates.length > 0 ? rates : aRevoir).reduce((a, b) => (b.reste > a.reste ? b : a));
  const meilleur = virages.reduce((a, b) => (b.qualite > a.qualite ? b : a));
  const suite = `Le ${virages.indexOf(cible) + 1} t’attend\u00a0: ${MANQUES_VIRAGE[cible.manque]}.`;
  if (meilleur === cible || meilleur.note === 'rate') return suite;
  return `Ton meilleur virage\u00a0: le ${virages.indexOf(meilleur) + 1}, ${NOTES_VIRAGE[meilleur.note].label.toLowerCase()}. ${suite}`;
}

export function ViragesFin({ virages }: { virages: readonly BilanVirage[] }) {
  const phrase = phraseVirages(virages);
  const vocal = useRef<HTMLParagraphElement>(null);
  // Une région vocale ne lit que ce qui change après son premier rendu.
  useEffect(() => {
    if (vocal.current) vocal.current.textContent = phrase;
  }, [phrase]);
  return (
    <div className="virages-fin">
      <ol aria-label="Tes virages">
        {virages.map((v, i) => (
          <li key={i} data-note={v.note} style={teinte(v.note)}>
            <b>{i + 1}</b>
            <span aria-hidden="true">{NOTES_VIRAGE[v.note].lettre}</span>
            <span className="notif-vocal">{NOTES_VIRAGE[v.note].label}</span>
          </li>
        ))}
      </ol>
      <p className="virages-fin-legende">
        {NOTES.filter((note) => virages.some((v) => v.note === note)).map((note) => (
          <span key={note} style={teinte(note)}>
            <i aria-hidden="true">{NOTES_VIRAGE[note].lettre}</i> {NOTES_VIRAGE[note].label} ×{virages.filter((v) => v.note === note).length}
          </span>
        ))}
      </p>
      <p className="virages-fin-phrase">{phrase}</p>
      <p ref={vocal} className="notif-vocal" role="status" />
    </div>
  );
}
