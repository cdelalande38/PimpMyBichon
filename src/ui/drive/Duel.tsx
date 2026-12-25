// Le duel à l'écran (§ 5.5, jeu) : au menu de la sortie, le format « Duel » à côté des courses puis deux
// rangées, l'adversaire (celui à ta mesure marqué, les autres « plus vif » ou « moins vif » que ton véhicule)
// et la difficulté ; en course, la position (1er ou 2e) et l'écart en secondes ; à l'arrivée, le verdict et
// « Revanche » à la place de « Rejouer ». Les règles sont dans src/drive/adversaire/.
//
// La position vit hors de React, comme le chrono : relue à chaque image (`useBoucleImage`), le texte n'est
// réécrit que s'il change. « Moins de mouvement » : rien n'y bouge, aucune animation.

import { useRef } from 'react';
import { ADVERSAIRES, adversaireParId, NIVEAUX_DUEL, niveauDuel } from '../../data/adversaires.ts';
import { resolveVehicle, vehicleById } from '../../data/vehicles.ts';
import { useDuel } from '../../drive/adversaire/choix.ts';
import { verdictDuelDe } from '../../drive/adversaire/cloture.ts';
import { adversaireAMesure, duelChoisi, liveDuel, trempe } from '../../drive/adversaire/course.ts';
import { mesureDuRodeo } from '../../drive/adversaire/rodeo.ts';
import { tempsRodeo } from '../../data/courses.ts';
import type { MapStart } from '../../data/mapTypes.ts';
import { PHRASES_DROITE, secondesRodeo } from '../../data/rodeo.ts';
import { enCourse } from '../../drive/depart.ts';
import { verdictDe } from '../../jeu/carriereCloture.ts';
import type { Bilan, MeteoCourse } from '../../jeu/contrat.ts';
import { useBuilds } from '../../state/builds.ts';
import { liveDepart, useDrive } from '../../state/drive.ts';
import { useBoucleImage } from './CompteTours.tsx';
import type { BoutonFin } from './FinCourseVue.tsx';
import './duel.css';

/** La petite ligne du format au menu, et ce que redit « Jouer ». */
export const AIDE_DUEL = 'Un tour contre un adversaire, dollars en plus';

/** « 1,2 s » au dixième. */
export function ecartDixieme(s: number): string {
  return `${Math.max(0, s).toFixed(1).replace('.', ',')} s`;
}

/** Le duel est-il choisi au menu (et possible : des adversaires, pas en carrière) ? */
export function useDuelChoisi(): boolean {
  const actif = useDuel((state) => state.actif);
  const carriere = useDrive((state) => state.rendezVous !== null);
  return actif && !carriere && ADVERSAIRES.length > 0;
}

/** La puce « Duel » de la rangée des formats ; un appui choisit le duel en un tour. */
export function PuceDuel() {
  const choisi = useDuelChoisi();
  const setFormat = useDrive((state) => state.setFormat);
  if (ADVERSAIRES.length === 0) return null;
  return (
    <button
      type="button"
      className="chip"
      data-format="duel"
      aria-pressed={choisi}
      onClick={() => {
        setFormat('tour1');
        useDuel.getState().setActif(true);
      }}
    >
      <b>Duel</b>
      <small>{AIDE_DUEL}</small>
    </button>
  );
}

/** Écart de trempe sous lequel deux véhicules se valent (part). */
const MEME_TREMPE = 0.03;

/** Ce que le menu dit d'un adversaire face au véhicule du joueur. */
function repere(ta: number | null, tj: number | null, aMesure: boolean): string {
  if (aMesure) return 'à ta mesure';
  if (ta === null || tj === null || Math.abs(ta - tj) <= MEME_TREMPE * tj) return 'aussi vif';
  return ta < tj ? 'plus vif' : 'moins vif';
}

/** Une fois « Duel » choisi : deux rangées, l'adversaire (son nom, son véhicule, face au tien) puis la difficulté. `droite` : en rodéo, celle qu'on court. */
export function ChoixAdversaire({ droite }: { droite?: { carte: string; depart: MapStart } | undefined }) {
  const duel = useDuelChoisi();
  const choisi = duel || droite !== undefined;
  const adversaire = useDuel((state) => state.adversaire);
  const choisir = useDuel((state) => state.choisir);
  const vehicle = resolveVehicle(useBuilds((state) => state.current));
  const build = useBuilds((state) => state.builds[vehicle.id]);
  const meteo = useDrive((state) => state.weather);
  if (!choisi) return null;
  const surDroite = droite && mesureDuRodeo(vehicle, build, droite.carte, droite.depart, meteo);
  const mesure = surDroite ? surDroite.adversaire : adversaireAMesure(vehicle.id);
  const tj = surDroite ? surDroite.temps : trempe(vehicle.id);
  const tempsDe = (id: string) => (droite ? tempsRodeo(droite.carte, droite.depart.id, id, meteo) : trempe(id));
  const actuel = adversaireParId(adversaire) ?? mesure;
  return (
    <>
      <div className="chips duel-adversaires" role="group" aria-label="Adversaire">
        {ADVERSAIRES.map((a) => (
          <button key={a.id} type="button" className="chip duel-adversaire" data-adversaire={a.id} aria-pressed={a.id === actuel?.id} onClick={() => choisir(a.id)}>
            <b>
              <i aria-hidden="true" style={{ background: a.couleur }} />
              {a.nom}
            </b>
            <small>
              {vehicleById(a.vehicule)?.name ?? a.vehicule} · {repere(tempsDe(a.vehicule), tj, a.id === mesure?.id)}
            </small>
          </button>
        ))}
      </div>
      <ChoixNiveau phrases={droite && PHRASES_DROITE} />
    </>
  );
}

/** La difficulté, commune au duel, au rodéo et à la course à plusieurs. `phrases` : ce que chacune veut dire ici. */
export function ChoixNiveau({ phrases }: { phrases?: Readonly<Record<string, string>> | undefined }) {
  const n = niveauDuel(useDuel((state) => state.niveau));
  const choisirNiveau = useDuel((state) => state.choisirNiveau);
  return (
    <div className="chips duel-niveaux" role="group" aria-label="Difficulté">
      {NIVEAUX_DUEL.map((x) => (
        <button key={x.id} type="button" className="chip duel-niveau" data-niveau={x.id} aria-pressed={x.id === n?.id} onClick={() => choisirNiveau(x.id)}>
          <b>{x.label}</b>
          <small>{phrases?.[x.id] ?? x.phrase}</small>
        </button>
      ))}
    </div>
  );
}

/** Ce que « Jouer » redit en duel : l'adversaire et le niveau. */
export function reditDuel(): string | null {
  const choix = useDuel.getState();
  const c = duelChoisi(choix, adversaireAMesure(resolveVehicle(useBuilds.getState().current).id));
  return choix.actif && c ? `Duel contre ${c.adversaire.nom}, ${c.niveau.label.toLowerCase()} : un tour, dollars en plus` : null;
}

/** Pareil en rodéo, sur cette ligne droite. */
export function reditRodeo(carte: string, depart: MapStart, meteo: MeteoCourse): string | null {
  const { current, builds } = useBuilds.getState();
  const vehicle = resolveVehicle(current);
  const c = duelChoisi(useDuel.getState(), mesureDuRodeo(vehicle, builds[vehicle.id], carte, depart, meteo).adversaire);
  return c && `Rodéo contre ${c.adversaire.nom}, ${c.niveau.label.toLowerCase()} : ${((depart.arrivee ?? depart.at) - depart.at).toLocaleString('fr-FR')} m, boîte à la main`;
}

/** En course : la position et l'écart, sous le chrono. */
export function PositionDuel() {
  const root = useRef<HTMLDivElement>(null);
  const place = useRef<HTMLElement>(null);
  const ecart = useRef<HTMLSpanElement>(null);
  const vu = useRef({ visible: '', position: 0, ecart: '' });
  useBoucleImage(() => {
    const el = root.current;
    const duel = liveDuel.current;
    const depart = liveDepart.current;
    if (!el) return;
    const montre = duel !== null && duel.enPiste && depart !== null && enCourse(depart) && (depart.phase === 'parti' || depart.phase === 'arrive') && duel.duel.lance;
    const visible = montre ? 'oui' : 'non';
    if (vu.current.visible !== visible) {
      vu.current.visible = visible;
      el.dataset.visible = visible;
    }
    if (!montre || !duel) return;
    const d = duel.duel;
    if (d.position !== vu.current.position && place.current) {
      vu.current.position = d.position;
      place.current.textContent = d.position === 1 ? '1er' : '2e';
      el.dataset.position = String(d.position);
    }
    const texte = `${ecartDixieme(d.ecart)} ${d.position === 1 ? 'd’avance' : 'de retard'}`;
    if (texte !== vu.current.ecart && ecart.current) {
      vu.current.ecart = texte;
      ecart.current.textContent = texte;
    }
  });
  const a = liveDuel.current?.adversaire;
  const niveauCouru = liveDuel.current?.niveau;
  return (
    <div className="drive-feux-place duel-place">
      <div ref={root} className="duel-position" data-visible="non" role="status" aria-live="off" aria-label="Position dans le duel">
        <b ref={place}>1er</b>
        <span ref={ecart} />
        {a && (
          <small>
            contre {a.nom} · {niveauCouru?.label}
          </small>
        )}
      </div>
    </div>
  );
}

/** À l'écran de fin d'un duel : gagné ou perdu, de combien, contre qui. */
export function VerdictDuelFin({ bilan }: { bilan: Bilan }) {
  const v = verdictDuelDe(bilan);
  if (!v) return null;
  // Au centième en rodéo : ça se joue souvent à moins d'un dixième.
  const rodeo = bilan.resultat.format === 'rodeo';
  const ecartTexte = rodeo ? secondesRodeo : ecartDixieme;
  const texte = v.gagne ? `Tu bats ${v.adversaire.nom} de ${ecartTexte(v.ecart)}.` : `${v.adversaire.nom} passe la ligne ${ecartTexte(v.ecart)} avant toi.`;
  return (
    <p className="duel-verdict" data-duel={v.gagne ? 'gagne' : 'perdu'} role="status">
      <b>{`${rodeo ? 'Rodéo' : 'Duel'} ${v.gagne ? 'gagné' : 'perdu'}`}</b>
      <span>{texte}</span>
    </p>
  );
}

/** Les boutons de fin d'un duel ou d'une course à plusieurs : « Revanche » à la place de « Rejouer », toujours en principal. En carrière, ceux du rendez-vous restent. */
export function boutonsDuel(boutons: BoutonFin[], bilan: Bilan): BoutonFin[] {
  if ((!verdictDuelDe(bilan) && !bilan.resultat.peloton) || verdictDe(bilan)) return boutons;
  const autres = boutons.filter((b) => b.acte !== 'rejouer' && b.acte !== 'retenter' && b.acte !== 'suivante');
  return [{ acte: 'rejouer', label: 'Revanche', principal: true }, ...autres.map((b) => ({ ...b, principal: false }))];
}
