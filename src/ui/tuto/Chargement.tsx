// Écran de chargement : la marque et trois étapes (l'atelier, le garage, le véhicule), par-dessus
// tout, le temps que la scène soit prête ; puis il s'efface en fondu. Il ne lit que des faits que la
// scène expose déjà (image dessinée, état du véhicule) : aucune attente ajoutée, aucun rendu forcé.
// Il ne retient jamais l'app : la scène tombe, le véhicule manque ou tout tarde trop, et il cède la
// place à ce que l'app affiche déjà dans ce cas (alerte, étiquette « en route… », texte d'attente).
// Il ne prend aucun appui (pointer-events: none) : rien de ce qu'il couvre n'est bloqué. Seule
// exception, le bouton « Plus tard » de la mise à jour.
//
// C'est aussi lui qui porte la vérification de version du lancement (src/pwa/lancement.ts) : tant
// qu'elle n'a pas décidé (quelques secondes au plus : vérification, téléchargement d'une nouvelle
// version, passage de main), il reste, et dit en une ligne ce qui se passe. La musique d'accueil et
// tout flux qui dure attendent qu'il soit parti (attendreLancement).

import { useEffect, useState } from 'react';
import { useMediaQuery } from '../../app/useMediaQuery.ts';
import { lancementEnCours, pourcentage } from '../../pwa/lancement.ts';
import { envoyer, useLancement } from '../../pwa/lancementStore.ts';
import { useRenderStats } from '../../render/renderStats.ts';
import { useBench } from '../../state/bench.ts';
import { useTutos } from '../../state/tutos.ts';
import './tuto.css';

/** Au-delà, l'écran de chargement s'efface quoi qu'il arrive. */
export const PATIENCE_MS = 10_000;
/** Le garage dessiné, le véhicule a ce temps-là pour arriver ; sinon l'étiquette « en route… » prend le relais. */
export const GRACE_VEHICULE_MS = 3_000;
const FONDU_MS = 450;

/** Fond du lancement : le garage néon, rendu par le jeu lui-même (npm run fonds:build, tools/fonds/). */
export const FOND_GARAGE = {
  paysage: `${import.meta.env.BASE_URL}assets/fonds/garage-paysage.webp`,
  portrait: `${import.meta.env.BASE_URL}assets/fonds/garage-portrait.webp`,
};

/**
 * Fond d'un écran de chargement (lancement, sortie) : une image par orientation, chargée en parallèle,
 * qui arrive en fondu une fois là ; tant qu'elle manque, ou si elle ne vient pas, l'écran garde son
 * fond uni. Un voile de nuit monte du bas sous le texte (tuto.css).
 */
export function FondChargement({ paysage, portrait }: { paysage: string; portrait: string }) {
  // L'orientation choisie ici plutôt que par <picture> : React pose `src` avant d'insérer l'image, qui
  // partirait chercher le paysage avant la source du portrait.
  const debout = useMediaQuery('(orientation: portrait)');
  const src = debout ? portrait : paysage;
  // Une rotation ou un changement de carte repart avec son propre décodage, même
  // si la prise précédente était indisponible hors ligne.
  return <ImageFond key={src} src={src} />;
}

function ImageFond({ src }: { src: string }) {
  const [vu, setVu] = useState(false);
  const [rate, setRate] = useState(false);
  if (rate) return null;
  return (
    <div className="fond-chargement" data-vu={vu || undefined}>
      <img
        src={src}
        alt=""
        // Décodée avant le fondu : sinon le fondu passerait sur une image pas encore peinte.
        onLoad={(event) => void event.currentTarget.decode().then(() => setVu(true), () => setVu(true))}
        onError={() => setRate(true)}
      />
    </div>
  );
}

const ETAPES = [
  { nom: 'L’atelier', enCours: 'L’atelier se prépare' },
  { nom: 'Le garage', enCours: 'Le garage s’allume' },
  { nom: 'Le véhicule', enCours: 'Le véhicule entre au garage' },
] as const;

export function Chargement({ sceneFailed }: { sceneFailed: boolean }) {
  const [atelier, setAtelier] = useState(false);
  const [lasse, setLasse] = useState(false);
  const [fonduFini, setFonduFini] = useState(false);
  // Première image dessinée par la scène (src/scene/SceneProbe.tsx).
  const garage = useRenderStats((state) => state.frame !== null);
  const bench = useBench((state) => state.status);
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const setPret = useTutos((state) => state.setPret);

  useEffect(() => {
    let vivant = true;
    // Le module de la scène, déjà demandé par App.tsx : on apprend seulement qu'il est arrivé.
    import('../../scene/GarageCanvas.tsx').then(
      () => vivant && setAtelier(true),
      () => undefined,
    );
    const timer = window.setTimeout(() => setLasse(true), PATIENCE_MS);
    return () => {
      vivant = false;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!garage) return;
    const timer = window.setTimeout(() => setLasse(true), GRACE_VEHICULE_MS);
    return () => window.clearTimeout(timer);
  }, [garage]);

  // Mise à jour du lancement : l'écran reste tant qu'elle n'a pas décidé (ses délais la bornent).
  const lancement = useLancement();
  const majEnCours = lancementEnCours(lancement);

  const faites = !atelier ? 0 : !garage ? 1 : bench === 'chargement' ? 2 : 3;
  // Une fois fini, il le reste : « Réessayer » ou un autre véhicule remettent le banc en chargement,
  // l'écran de chargement ne revient pas pour autant.
  const [dejaFini, setDejaFini] = useState(false);
  const fini = dejaFini || (!majEnCours && (sceneFailed || lasse || bench === 'absent' || bench === 'erreur' || faites === 3));
  if (fini && !dejaFini) setDejaFini(true);

  // Fondu quand tout est prêt, sauf en mouvement réduit. S'il cède la place (échec, attente trop
  // longue), il part d'un coup : ce qu'il couvrait doit se voir tout de suite.
  const fondu = faites === 3 && !reduced;
  // Parti, il ne revient plus (même si le fondu en cours perd sa raison d'être).
  const [dejaParti, setDejaParti] = useState(false);
  const parti = dejaParti || (fini && (!fondu || fonduFini));
  if (parti && !dejaParti) setDejaParti(true);
  useEffect(() => {
    if (!fini || !fondu) return;
    const timer = window.setTimeout(() => setFonduFini(true), FONDU_MS);
    return () => window.clearTimeout(timer);
  }, [fini, fondu]);

  useEffect(() => {
    if (parti) setPret();
  }, [parti, setPret]);

  if (parti) return null;
  const courante = ETAPES[Math.min(faites, ETAPES.length - 1)] ?? ETAPES[0];
  const telechargement = lancement.phase === 'telechargement';
  const pct = pourcentage(lancement);
  const texte = !majEnCours
    ? faites >= ETAPES.length
      ? 'Tout est prêt'
      : `${courante.enCours}…`
    : lancement.phase === 'verification'
      ? 'On vérifie la version…'
      : telechargement
        ? `Nouvelle version : téléchargement${lancement.total > 0 ? ` ${pct} %` : '…'}`
        : 'Nouvelle version prête : on l’allume…';

  return (
    <div
      className="tuto-chargement"
      data-fini={fini || undefined}
      role="progressbar"
      aria-label="Ouverture du garage"
      aria-valuemin={0}
      aria-valuemax={ETAPES.length}
      aria-valuenow={faites}
      aria-valuetext={faites >= ETAPES.length ? 'Tout est prêt' : `${courante.enCours}, étape ${faites + 1} sur ${ETAPES.length}`}
      aria-hidden={fini || undefined}
    >
      <FondChargement {...FOND_GARAGE} />
      <div className="tuto-chargement-bas">
        <p className="tuto-marque">
          <span>Pimp my</span>
          <b>Bichon</b>
        </p>
        <ol className="tuto-etapes">
          {ETAPES.map((etape, index) => (
            <li key={etape.nom} data-etat={index < faites ? 'fait' : index === faites ? 'encours' : 'attente'}>
              {etape.nom}
            </li>
          ))}
        </ol>
        <div className="tuto-barre">
          <i
            style={{
              transform: `scaleX(${Math.max(0.06, telechargement && lancement.total > 0 ? pct / 100 : faites / ETAPES.length)})`,
            }}
          />
        </div>
        <p className="tuto-chargement-texte" data-maj={majEnCours ? lancement.phase : undefined}>
          {texte}
        </p>
        {telechargement && (
          // La version s'appliquera au prochain lancement : on entre tout de suite sur celle-ci.
          <button type="button" className="tuto-plus-tard" onClick={() => envoyer({ type: 'plus-tard' })}>
            Plus tard
          </button>
        )}
      </div>
    </div>
  );
}
