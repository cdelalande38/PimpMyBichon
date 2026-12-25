// La course à plusieurs à l'écran (§ 5.5, jeu) : au menu, le nombre au départ puis la difficulté ; pendant les feux, la
// grille à la place de la mini-carte ; en course, la place (« 4e / 6 ») et l'écart, là où le duel met la sienne ; à
// l'arrivée, la place en grand et le classement. Les règles sont dans src/drive/adversaire/pelotonEnCourse.ts.
//
// La place vit hors de React, comme le chrono : le texte n'est réécrit que s'il change. Les lecteurs d'écran l'entendent
// quand elle change et tient une seconde, pas à chaque image.

import { useRef } from 'react';
import { ADVERSAIRES, COULEUR_JOUEUR, niveauDuel, PARTANTS, PHRASES_PELOTON } from '../../data/adversaires.ts';
import { placesPodium, rendezVousParId } from '../../data/carriere.ts';
import { partantsParDefaut, useDuel } from '../../drive/adversaire/choix.ts';
import { livePeloton } from '../../drive/adversaire/pelotonEnCourse.ts';
import { enCourse, formatChrono } from '../../drive/depart.ts';
import type { FormatCourse, PlaceCourse } from '../../jeu/contrat.ts';
import { liveDepart, useDrive } from '../../state/drive.ts';
import { useSettings } from '../../state/store.ts';
import { useBoucleImage } from './CompteTours.tsx';
import { ChoixNiveau, ecartDixieme } from './Duel.tsx';
import './peloton.css';

/** « 1er », « 4e ». */
export function rangEnClair(place: number): string {
  return place === 1 ? '1er' : `${place}e`;
}

/** La course à plusieurs est-elle choisie au menu (et possible : des adversaires, pas en carrière) ? */
export function usePelotonChoisi(): boolean {
  const peloton = useDuel((state) => state.peloton);
  const carriere = useDrive((state) => state.rendezVous !== null);
  return peloton && !carriere && ADVERSAIRES.length > 0;
}

/** La sortie en cours est-elle une course à plusieurs (le choix du menu, ou le rendez-vous de la carrière) ? */
export function usePelotonEnSortie(): boolean {
  const libre = useDuel((state) => state.peloton);
  const rdv = useDrive((state) => state.rendezVous?.id);
  return rdv === undefined ? libre : rendezVousParId(rdv)?.partants !== undefined;
}

function usePartants() {
  const choisis = useDuel((state) => state.partants);
  const quality = useSettings((state) => state.quality);
  return choisis ?? partantsParDefaut(quality);
}

/** Au menu : 3 ou 6 au départ, puis la difficulté. */
export function ChoixPeloton() {
  const partants = usePartants();
  const choisir = useDuel((state) => state.choisirPartants);
  return (
    <>
      <div className="chips peloton-partants" role="group" aria-label="Au départ">
        {PARTANTS.map((n) => (
          <button key={n} type="button" className="chip" data-partants={n} aria-pressed={n === partants} onClick={() => choisir(n)}>
            <b>{n} au départ</b>
          </button>
        ))}
      </div>
      <ChoixNiveau phrases={PHRASES_PELOTON} />
    </>
  );
}

/** Ce que « Jouer » redit : « Course à 6, normal : 3 tours, podium récompensé ». */
export function useReditPeloton(format: FormatCourse): string {
  const partants = usePartants();
  const niveau = niveauDuel(useDuel((state) => state.niveau));
  return `Course à ${partants}, ${(niveau?.label ?? '').toLowerCase()} : ${format === 'tours3' ? '3 tours, ' : ''}podium récompensé`;
}

/** Durée (s) pendant laquelle une place doit tenir avant d'être dite. */
const DIRE = 1;

/** En course : la place et l'écart avec celui de devant (de derrière quand on mène), sous le chrono. */
export function PositionPeloton() {
  const root = useRef<HTMLDivElement>(null);
  const place = useRef<HTMLElement>(null);
  const ecart = useRef<HTMLSpanElement>(null);
  const nom = useRef<HTMLElement>(null);
  const annonce = useRef<HTMLSpanElement>(null);
  const vu = useRef({ visible: '', place: 0, ecart: '', nom: '', dite: 0, depuis: 0 });
  useBoucleImage(() => {
    const el = root.current;
    const p = livePeloton.current;
    const depart = liveDepart.current;
    if (!el) return;
    const montre = p !== null && p.enPiste && depart !== null && enCourse(depart) && (depart.phase === 'parti' || depart.phase === 'arrive') && depart.chrono > 0;
    const v = vu.current;
    const visible = montre ? 'oui' : 'non';
    if (v.visible !== visible) el.dataset.visible = v.visible = visible;
    if (!montre) {
      v.dite = 0;
      return;
    }
    const maintenant = performance.now();
    if (p.place !== v.place && place.current) {
      v.place = p.place;
      v.depuis = maintenant;
      place.current.textContent = `${rangEnClair(p.place)} / ${p.partants}`;
      el.dataset.position = String(p.place);
    }
    if (v.dite !== v.place && maintenant - v.depuis > DIRE * 1000 && annonce.current) {
      v.dite = v.place;
      annonce.current.textContent = `${rangEnClair(v.place)} sur ${p.partants}`;
    }
    const texte = p.ecart === null ? (p.place === 1 ? 'devant' : 'derrière') : `${p.place === 1 ? '+' : 'à'} ${ecartDixieme(p.ecart)}`;
    if (texte !== v.ecart && ecart.current) ecart.current.textContent = v.ecart = texte;
    const autre = p.voisin?.adversaire;
    if (autre && autre.nom !== v.nom && nom.current) {
      nom.current.textContent = v.nom = autre.nom;
      el.style.setProperty('--rival', autre.couleur);
    }
  });
  return (
    <div className="drive-feux-place duel-place">
      <div ref={root} className="duel-position peloton-position" data-visible="non">
        <b ref={place} aria-hidden="true" />
        <span aria-hidden="true">
          <span ref={ecart} /> <i /> <small ref={nom} />
        </span>
        <span ref={annonce} className="peloton-annonce" role="status" />
      </div>
    </div>
  );
}

/** Pendant les feux seulement : qui part d'où. */
export function GrilleDepart() {
  const feux = useDrive((state) => state.telemetry.depart === 'feux');
  const p = livePeloton.current;
  if (!feux || !p?.enPiste) return null;
  const rangs = Array.from({ length: p.partants }, (_, k) => p.rivaux.find((r) => r.rang === k));
  return (
    <ol className="peloton-grille" aria-label="Grille de départ">
      {rangs.map((r, k) => (
        <li key={k} data-joueur={r ? undefined : ''}>
          <span>{k + 1}</span>
          <i aria-hidden="true" style={{ background: r?.adversaire.couleur ?? COULEUR_JOUEUR }} />
          <b>{r?.adversaire.nom ?? 'Toi'}</b>
        </li>
      ))}
    </ol>
  );
}

/** À l'arrivée : la place en grand, puis tout le classement. */
export function ClassementFin({ peloton, tempsDuTour }: { peloton: PlaceCourse; tempsDuTour: string }) {
  const { place, partants, classement } = peloton;
  const premier = classement[0]?.temps ?? 0;
  return (
    <>
      <p className="peloton-place" data-podium={place <= placesPodium(partants) || undefined} role="status" aria-label={`${rangEnClair(place)} sur ${partants}, en ${tempsDuTour}`}>
        <b>{rangEnClair(place)}</b>
        <span>/ {partants}</span>
        <small>{niveauDuel(peloton.niveau)?.label}</small>
      </p>
      <ol className="peloton-classement" aria-label="Classement">
        {classement.map((l, k) => (
          <li key={k} data-joueur={l.joueur ? '' : undefined}>
            <span>{k + 1}</span>
            <i aria-hidden="true" style={{ background: l.couleur }} />
            <span className="peloton-qui">
              <b>{l.joueur ? 'Toi' : l.nom}</b>
              <small>{l.vehicule}</small>
            </span>
            <em>{k === 0 ? formatChrono(l.temps * 1000) : `+ ${ecartDixieme(l.temps - premier)}`}</em>
          </li>
        ))}
      </ol>
    </>
  );
}
