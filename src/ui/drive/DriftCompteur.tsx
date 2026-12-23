// Le drift en cours, à l'écran (format « Drift », vague V ; demande du 18 novembre 2026 : « Les drift donnent
// des points ») : pendant la glisse, les points du drift en cours et le multiplicateur, en gros ; à côté, l'angle de
// la caisse sur sa jauge (vert : la bonne plage ; rouge : elle va partir en tête-à-queue) ; dessous, une ligne qui dit
// quoi faire (plein tarif dans le virage, enchaîner, redresser) et sa barre (le prochain cran, ou le temps qui
// reste) ; puis le score et ce qui manque pour la prochaine médaille (src/ui/drive/driftSignes.ts). Le drift fini
// s'affiche « + 1 240 » un instant ; perdu (bord, tête-à-queue), « Perdu » ; sous
// `POINTS_DRIFT.affichage` points, rien (un drift de 2 points clignotait). Compté, monté d'un cran ou perdu, il
// s'entend et se sent (`RETOURS_DRIFT`). Pendant les feux et les `AIDE_S` secondes qui suivent, une
// ligne dit le geste (`AIDE_DRIFT`), puis la vue est dégagée (demande du 23 décembre 2026). Au milieu,
// sous le compte-tours en portrait et sous le chrono en paysage : la route et le véhicule restent dégagés.
// Écrit à chaque image par la boucle commune (aucun rendu React par image), d'après le score que tient le
// suivi de la course (src/drive/course.ts, `driftEnDirect`). « Moins de mouvement » : rien ne bouge que les chiffres,
// l'angle et la barre.

import { useEffect, useRef } from 'react';
import { jouerSonInterface, sonsInterface } from '../../audio/sfx/interface.ts';
import { driftEnDirect } from '../../drive/course.ts';
import { RETOURS_DRIFT } from '../../data/bruitages.ts';
import { AIDE_DRIFT, paliersDrift, POINTS_DRIFT, scoreReference } from '../../data/drift.ts';
import { resolveMap, resolveStart } from '../../data/maps.ts';
import { resolveVehicle } from '../../data/vehicles.ts';
import { pointsEnCours } from '../../jeu/drift.ts';
import { useBuilds } from '../../state/builds.ts';
import { liveDepart, useDrive } from '../../state/drive.ts';
import { useBoucleImage } from './CompteTours.tsx';
import { barreDrift, JAUGES, retourDrift, signeDrift, versMedaille, zoneAngle, type SigneDrift, type ZoneAngle } from './driftSignes.ts';
import { useDeparts } from './entree/useDeparts.ts';
import { vibrer } from './vibration.ts';
import './drift.css';

/** Durée de l'annonce d'un drift fini ou perdu (ms) ; « Perdu » se lit au moins `PERDU_MS`, même si un drift repart. */
const ANNONCE_MS = 1400;
const PERDU_MS = 700;
/** L'aide s'efface ce temps après le vert (s de sortie). */
const AIDE_S = 3;

const SIGNES: Readonly<Record<SigneDrift, string>> = { '': '', redresse: 'Redresse !', plein: 'Plein tarif', enchaine: 'Enchaîne !', hors: 'Hors virage' };

const nombre = (n: number) => Math.round(n).toLocaleString('fr-FR');

/** Bout de la jauge à l'écran (°) : l'angle vrai d'une voiture ; la courte glisse d'une moto y est agrandie. */
const BOUT = (JAUGES.car.bout * 180) / Math.PI;

/** Un arc de la jauge, des deux côtés, de `a` à `b` (°, depuis l'axe de la marche). */
function arcs(a: number, b: number): string {
  const point = (deg: number) => `${(25 * Math.sin((deg * Math.PI) / 180)).toFixed(2)} ${(-25 * Math.cos((deg * Math.PI) / 180)).toFixed(2)}`;
  return `M${point(a)}A25 25 0 0 1 ${point(b)}M${point(-a)}A25 25 0 0 0 ${point(-b)}`;
}

function Compteur() {
  const vehicule = useBuilds((state) => resolveVehicle(state.current));
  const jauge = JAUGES[vehicule.kind];
  const carte = resolveMap(useDrive((state) => state.choice.map));
  const choisi = useDrive((state) => state.choice.start);
  const route = useDeparts(carte)?.route;
  const meteo = useDrive((state) => state.weather);
  const reference = carte && route ? scoreReference(carte.id, resolveStart(route, choisi).id, meteo, vehicule.id) : null;

  const root = useRef<HTMLDivElement>(null);
  const aiguille = useRef<SVGGElement>(null);
  const points = useRef<HTMLElement>(null);
  const mult = useRef<HTMLElement>(null);
  const barre = useRef<HTMLElement>(null);
  const signe = useRef<HTMLElement>(null);
  const cran = useRef<HTMLElement>(null);
  const total = useRef<HTMLElement>(null);
  const medaille = useRef<HTMLElement>(null);
  const vu = useRef({ etat: '', points: -1, mult: -1, total: -1, reference: null as number | null, fins: -1, crans: 1, depuis: 0, aide: '', changements: 0, zone: 'droit' as ZoneAngle, derive: 0, tourne: 0, image: 0, angle: 0, signe: '', cran: '', barre: -1 });

  // Le premier drift compté s'entend sans attendre le chargement.
  useEffect(() => sonsInterface.precharger(), []);

  useBoucleImage((pilot) => {
    const e = driftEnDirect.current;
    const el = root.current;
    if (!e || !el || !aiguille.current || !points.current || !mult.current || !barre.current || !signe.current || !cran.current || !total.current || !medaille.current) return;
    const v = vu.current;
    const now = performance.now();
    if (v.fins >= 0) {
      const retour = retourDrift(v.fins, v.crans, e);
      if (retour) {
        jouerSonInterface(RETOURS_DRIFT[retour].son);
        vibrer(RETOURS_DRIFT[retour].vibration);
      }
      if (e.fins !== v.fins) v.depuis = now;
    }
    v.fins = e.fins;
    v.crans = e.mult;
    const seuil = POINTS_DRIFT.affichage;
    const annonce = e.fins > 0 && now - v.depuis < ANNONCE_MS && Math.abs(e.dernier) >= seuil;
    const perduLu = annonce && e.dernier < 0 && now - v.depuis < PERDU_MS;
    const etat = e.cote !== 0 && pointsEnCours(e) >= seuil && !perduLu ? 'glisse' : annonce ? (e.dernier < 0 ? 'perdu' : 'compte') : 'non';
    const drive = useDrive.getState();
    const depart = liveDepart.current;
    const parti = depart?.phase === 'parti' && depart.depuisVert >= AIDE_S;
    const aide = e.nombre === 0 && !parti && !drive.input.auto && !drive.telemetry.finished ? 'oui' : 'non';
    if (aide !== v.aide) v.aide = el.dataset.aide = aide;
    const pts = etat === 'glisse' ? pointsEnCours(e) : etat === 'compte' ? e.dernier : 0;
    // Le multiplicateur reste affiché tant que l'enchaînement est possible.
    const m = e.cote !== 0 || e.depuis <= POINTS_DRIFT.enchainement ? e.mult : 1;
    if (etat !== v.etat) {
      v.etat = el.dataset.etat = etat;
      v.points = -1;
      // Pour les parcours : le compteur ne doit pas clignoter.
      el.dataset.changements = String((v.changements += 1));
    }
    if (pts !== v.points) {
      v.points = pts;
      el.dataset.points = String(pts);
      points.current.textContent = etat === 'perdu' ? 'Perdu' : etat === 'compte' ? `+ ${nombre(pts)}` : nombre(pts);
    }
    if (m !== v.mult) {
      v.mult = m;
      mult.current.textContent = m > 1 ? `×${m}` : '';
    }
    const derive = pilot?.motion.drift ?? 0;
    // Vitesse à laquelle l'angle change (rad/s), lissée sur 0,06 s : l'alerte prend de l'avance.
    const dt = Math.max(1, now - v.image) / 1000;
    v.tourne += ((derive - v.derive) / dt - v.tourne) * (1 - Math.exp(-dt / 0.06));
    v.derive = derive;
    v.image = now;
    const zone = zoneAngle(derive, v.tourne, jauge, v.zone);
    if (zone !== v.zone) v.zone = el.dataset.angle = zone;
    // Nez à gauche : dérive positive, aiguille à gauche.
    const angle = Math.round(Math.max(-1, Math.min(1, -derive / jauge.bout)) * BOUT);
    if (angle !== v.angle) {
      v.angle = angle;
      aiguille.current.setAttribute('transform', `rotate(${angle})`);
    }
    const s = signeDrift(e, zone);
    if (s !== v.signe) {
      v.signe = el.dataset.signe = s;
      signe.current.textContent = SIGNES[s];
    }
    const suivant = s !== 'plein' && s !== 'hors' ? '' : e.mult < POINTS_DRIFT.multMax ? `×${e.mult + 1}` : 'max';
    if (suivant !== v.cran) cran.current.textContent = v.cran = suivant;
    const plein = Math.round(barreDrift(e, s) * 50);
    if (plein !== v.barre) {
      v.barre = plein;
      barre.current.style.transform = `scaleX(${plein / 50})`;
    }
    if (e.total !== v.total || reference !== v.reference) {
      v.total = e.total;
      v.reference = reference;
      el.dataset.score = String(e.total);
      total.current.textContent = nombre(e.total);
      medaille.current.textContent = reference === null ? '' : versMedaille(e.total, paliersDrift(reference));
    }
  });

  const fin = Math.min(jauge.bout, jauge.rouge);
  return (
    <div ref={root} className="drive-drift" data-etat="non" data-points="0" data-score="0" data-aide="non" data-changements="0" data-angle="droit" data-signe="" aria-hidden="true">
      <div className="drive-drift-en-cours">
        <svg className="drive-drift-angle" viewBox="-30 -29 60 43">
          <path className="drive-drift-bon" d={arcs((POINTS_DRIFT.angleMin / jauge.bout) * BOUT, (fin / jauge.bout) * BOUT)} />
          {fin < jauge.bout && <path className="drive-drift-rouge" d={arcs((fin / jauge.bout) * BOUT, BOUT)} />}
          <g ref={aiguille}>
            <path d="M0-21V-14M-5-8Q-4.5-12 0-12T5-8V9Q5 12 0 12T-5 9ZM-3-4.5H3M-3 6H3" />
          </g>
        </svg>
        <p className="drive-drift-valeur">
          <b ref={points} className="drive-drift-points" />
          <span ref={mult} className="drive-drift-mult" />
        </p>
        <p className="drive-drift-signe">
          <i ref={barre} />
          <span ref={signe} />
          <b ref={cran} />
        </p>
      </div>
      <p className="drive-drift-score">
        <span>
          Score <b ref={total}>0</b>
        </span>
        <span ref={medaille} />
      </p>
      <p className="drive-drift-aide">{AIDE_DRIFT}</p>
    </div>
  );
}

/** Le compteur, dans le format « Drift » seulement. */
export function DriftCompteur() {
  const drift = useDrive((state) => state.format === 'drift');
  return drift ? <Compteur /> : null;
}
