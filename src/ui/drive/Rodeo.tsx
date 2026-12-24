// Le mode « Rodéo » à l'écran (src/data/rodeo.ts, src/drive/adversaire/rodeo.ts). En course, rien que ce qui sert à
// passer ses rapports : le compte-tours et ses zones au milieu (./CompteTours.tsx), la place et l'écart à gauche, la
// distance qui reste à droite, le verdict du dernier geste dessous ; GAZ sous le pouce gauche, RAPPORT et NOS sous le
// droit. À l'arrivée, le détail des passages. Écrit par référence à chaque image, sans rendu React.

import { useRef, type ReactNode } from 'react';
import { liveDuel } from '../../drive/adversaire/course.ts';
import { RodeoEnCourse } from '../../drive/adversaire/rodeo.ts';
import { passageDuRapport } from '../../drive/boite.ts';
import { DEPART } from '../../drive/depart.ts';
import type { StatsRodeo } from '../../jeu/contrat.ts';
import { liveDepart, useDrive } from '../../state/drive.ts';
import { useBoucleImage } from './CompteTours.tsx';
import { usePave } from './Manche.tsx';
import './rodeo.css';

const CONSEIL = 'Appuie sur Gaz au deuxième feu rouge, et ne lâche plus';

/** La place et l'écart, la distance qui reste, et la ligne du verdict. */
export function TableauRodeo() {
  const place = useRef<HTMLElement>(null);
  const ecart = useRef<HTMLElement>(null);
  const reste = useRef<HTMLElement>(null);
  const annonce = useRef<HTMLParagraphElement>(null);
  const vu = useRef({ place: '', ecart: '', reste: '', texte: '', note: '' });
  useBoucleImage(() => {
    const depart = liveDepart.current;
    const rodeo = liveDuel.current instanceof RodeoEnCourse ? liveDuel.current : null;
    if (!depart) return;
    const v = vu.current;
    const ecrire = (el: HTMLElement | null, cle: 'place' | 'ecart' | 'reste' | 'texte', texte: string) => {
      if (el && v[cle] !== texte) el.textContent = v[cle] = texte;
    };
    const roule = depart.phase === 'parti';
    // Sur les premiers mètres, l'écart au point de passage ne veut encore rien dire.
    const lance = roule && depart.parcouru > 15;
    const premier = rodeo?.duel.position !== 2;
    ecrire(place.current, 'place', lance && rodeo ? (premier ? '1er' : '2e') : '');
    ecrire(ecart.current, 'ecart', lance && rodeo ? `${rodeo.duel.ecart.toFixed(1).replace('.', ',')} s ${premier ? 'devant' : 'derrière'}` : '');
    // De dix en dix : assez pour choisir son moment, sans chiffres qui dansent.
    ecrire(reste.current, 'reste', String(Math.max(0, Math.ceil((depart.aCourir - (roule ? depart.parcouru : 0)) / 10) * 10)));
    const dit = rodeo?.annonce ?? null;
    ecrire(annonce.current, 'texte', dit ? dit.texte : roule || depart.phase === 'arrive' ? '' : CONSEIL);
    const note = dit?.note ?? 'conseil';
    if (note !== v.note && annonce.current) annonce.current.dataset.note = v.note = note;
  });
  return (
    <>
      <p className="rodeo-ecart" aria-label="Écart avec l’adversaire">
        <b ref={place} />
        <span ref={ecart} />
      </p>
      <p className="rodeo-reste" aria-label="Distance restante">
        <span>
          <b ref={reste} /> m
        </span>
      </p>
      <p ref={annonce} className="rodeo-annonce" role="status" />
    </>
  );
}

/** GAZ à gauche, NOS et RAPPORT à droite, au contact du doigt (`usePave`) ; `children` : GAZ et NOS, ceux de la sortie. */
export function PaveRodeo({ children }: { children: ReactNode }) {
  const pave = usePave(true);
  const bouton = useRef<HTMLDivElement>(null);
  const vu = useRef({ passe: '', nos: '', gaz: '' });
  useBoucleImage((pilot) => {
    const el = bouton.current;
    const train = pilot?.train;
    if (!el || !train?.main) return;
    const { nos } = train.main;
    const depart = liveDepart.current;
    // Le bouton du moment s'allume : GAZ au deuxième feu rouge, RAPPORT dans la zone verte, NOS dans la bleue.
    const gaz = depart && depart.phase !== 'arrive' && depart.rouges >= DEPART.rouges ? 'oui' : 'non';
    const passe = !train.shifting && train.gear < train.gears && train.rpm >= passageDuRapport(train.main, train.gear).parfait[0] && depart?.phase === 'parti' ? 'oui' : 'non';
    const envoi = !train.shifting && !train.nos && train.gear > 1 && train.rpm >= nos.parfait[0] && train.rpm <= nos.parfait[1] && train.nosReserve >= 0.12 ? 'oui' : 'non';
    if (vu.current.gaz !== gaz) el.dataset.gaz = vu.current.gaz = gaz;
    if (vu.current.passe !== passe) el.dataset.passe = vu.current.passe = passe;
    if (vu.current.nos !== envoi) el.dataset.envoi = vu.current.nos = envoi;
  });
  return (
    <div ref={bouton} className="rodeo-pave" {...pave}>
      {children}
      <button
        type="button"
        className="rodeo-rapport"
        aria-label="Rapport suivant"
        data-pouce="rapport"
        onKeyDown={(event) => {
          if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
            event.preventDefault();
            useDrive.getState().fireRapport();
          }
        }}
      >
        <svg viewBox="0 0 28 20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 17V4M7 10l7-7 7 7" />
        </svg>
        Rapport
        <small>touche E</small>
      </button>
    </div>
  );
}

const NOTES: Readonly<Record<StatsRodeo['auVert'], string>> = { parfait: 'parfait', correct: 'correct', rate: 'raté' };
const compte = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** À l'écran de fin : la vitesse à la ligne, le départ, et les passages un à un. */
export function DetailRodeo({ stats, nos }: { stats: StatsRodeo; nos: number }) {
  const { parfaits, corrects, rates } = stats;
  const passages = [corrects > 0 && compte(corrects, 'correct'), rates > 0 && compte(rates, 'raté')].filter(Boolean);
  return (
    <p className="fin-course-stats rodeo-detail" data-parfaits={parfaits}>
      <b>{Math.round(stats.vitesseLigne)} km/h</b> sur la ligne · Départ {NOTES[stats.auVert]}
      {stats.fauxDepart && ', parti trop tôt'} · Passages : <b>{compte(parfaits, 'parfait')}</b>
      {passages.map((p) => `, ${p}`)} · NOS ×{nos}
    </p>
  );
}

