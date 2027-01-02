// Coque de l'app : la scène 3D en fond, le HUD en haut (marque, état, boutons ronds de la radio, de
// la photo et de l'atelier), le dock en bas (la personnalisation), et un panneau bas piloté par l'adresse.
// Sortie de nuit (« #/sortie », § 5.5) : la scène de la route, chargée à la première sortie, prend la
// place de celle du garage (déchargée pour tenir la mémoire) ; l'atelier s'efface derrière l'écran de
// la sortie. Au retour, le garage se remonte tel qu'on l'avait laissé (tout vit dans les stores).

import { lazy, Suspense, useEffect, useState } from 'react';
import { mapById } from '../data/maps.ts';
import { resolveVehicle } from '../data/vehicles.ts';
import { useBench } from '../state/bench.ts';
import { useBuilds } from '../state/builds.ts';
import { useDock } from '../state/dock.ts';
import { useHistoire } from '../state/histoire.ts';
import { useDrive } from '../state/drive.ts';
import { useSettings } from '../state/store.ts';
import { Dock, useJouerOuvert, useMenuNommeLeVehicule } from '../ui/Dock.tsx';
import { DriveScreen } from '../ui/drive/DriveScreen.tsx';
import { QuitterSortie } from '../ui/drive/QuitterSortie.tsx';
import { Hud } from '../ui/Hud.tsx';
import { SceneOverlay } from '../ui/overlay/SceneOverlay.tsx';
import { PhotoBar } from '../ui/PhotoBar.tsx';
import { Histoire } from '../ui/histoire/Scenes.tsx';
import { AnnoncesJeu } from '../ui/jeu/AnnoncesJeu.tsx';
import { Sheets } from '../ui/Sheets.tsx';
import { Chargement } from '../ui/tuto/Chargement.tsx';
import { Tutos } from '../ui/tuto/Tutos.tsx';
import { isSheetRoute } from './router.ts';
import { SceneBoundary } from './SceneBoundary.tsx';
import { useRoute } from './useRoute.ts';
// Dernière feuille : ses règles de paysage passent après celles des composants (portrait inchangé).
import './paysage.css';

// three.js et la scène arrivent dans un second temps : la coque s'affiche d'abord.
const GarageCanvas = lazy(() => import('../scene/GarageCanvas.tsx'));
// La scène de la route n'est chargée qu'à la première sortie.
const DriveCanvas = lazy(() => import('../drive/DriveCanvas.tsx'));

function SceneFailure() {
  return (
    <p className="alert" role="alert">
      <b>Le garage 3D ne démarre pas.</b> Si c’est ta première visite, vérifie ta connexion. Sinon,
      ton navigateur a peut-être besoin d’une mise à jour (il faut WebGL 2).
    </p>
  );
}

export function App() {
  const route = useRoute();
  const textSize = useSettings((state) => state.textSize);
  const [sceneFailed, setSceneFailed] = useState(false);
  const benchStatus = useBench((state) => state.status);
  const setBenchStatus = useBench((state) => state.setStatus);
  const vehicle = resolveVehicle(useBuilds((state) => state.current));
  const photo = route.name === 'photo' && !sceneFailed;
  const sortie = route.name === 'sortie';
  const driveHydrated = useDrive((state) => state.hydrated);
  const driveMap = mapById(useDrive((state) => state.map));
  const driveAttempt = useDrive((state) => state.attempt);
  const menuNommeLeVehicule = useMenuNommeLeVehicule();
  // Un panneau, ou « Jouer » qui prend tout l'écran : le garage passe derrière.
  const jouer = useJouerOuvert();
  const couvert = isSheetRoute(route) || jouer;
  const scene = useHistoire((state) => state.scene !== null);

  // L'adresse décide : « #/sortie » entre en sortie (carte et départ choisis dans le menu, sinon la
  // première carte), toute autre adresse rentre au garage (bouton, geste retour d'Android).
  useEffect(() => {
    // L’entrée initialise le pilotage avec le format et la direction relus depuis IndexedDB.
    if (!driveHydrated) return;
    if (sortie) {
      useDrive.getState().enter();
      // « Rentrer au garage » montre le garage, pas l'écran « Jouer » resté ouvert par-dessus.
      useDock.setState({ menu: 'accueil', levels: [] });
    } else useDrive.getState().leave();
  }, [sortie, driveHydrated]);

  // La taille du texte s'applique à la racine : toute l'interface est dimensionnée en rem.
  useEffect(() => {
    document.documentElement.dataset.text = textSize;
  }, [textSize]);

  return (
    <>
      <div className="app">
        {sortie ? (
          <SceneBoundary key={`sortie-${driveAttempt}`} onFail={() => useDrive.getState().fail()}>
            <Suspense fallback={null}>
              {driveMap && <DriveCanvas key={`${driveMap.id}-${driveAttempt}`} map={driveMap} vehicle={vehicle} />}
            </Suspense>
          </SceneBoundary>
        ) : (
          <SceneBoundary onFail={() => setSceneFailed(true)}>
            <Suspense fallback={<p className="stage-wait">Ouverture du garage…</p>}>
              <GarageCanvas paused={couvert && !scene} photo={photo} />
            </Suspense>
          </SceneBoundary>
        )}

        {sortie ? (
          // Sortie de nuit : l'atelier s'efface, la route prend l'écran. « Retour » y demande d'abord
          // confirmation (src/app/gardeSortie.ts).
          <>
            <DriveScreen />
            <QuitterSortie />
          </>
        ) : photo ? (
          // Mode photo : l'interface s'efface, la scène prend l'écran.
          <>
            <div className="mid" />
            <PhotoBar />
          </>
        ) : (
          <>
            {/* Panneau ouvert : le haut de l'écran et le dock passent derrière, hors d'atteinte. */}
            <Hud sceneFailed={sceneFailed} covered={couvert} />
            {/* Ce qui se pose sur l'image sans toucher à ce fichier (pastilles de la pièce). */}
            {!sceneFailed && <SceneOverlay covered={couvert || benchStatus === 'erreur'} />}

            <div className="mid">
              {/* Où l'on est et le véhicule à l'écran, puis son chargement. Le mot « substitut » n'y est
                  plus (retour du 16 novembre 2026 : il ne se comprenait pas) : une maquette est annoncée
                  dans le choix du véhicule et dans Atelier › Sous le capot. */}
              {/* Le menu ouvert dit déjà « Au garage · <véhicule> » (audit des menus, A4) : l'étiquette ne
                  revient que pour un état à dire (chargement, modèle absent) ou menu fermé ou descendu. */}
              {!sceneFailed && (!menuNommeLeVehicule || benchStatus !== 'pret') && (
                <p className="tag" role="status">
                  {benchStatus === 'erreur' ? (
                    <><strong>{vehicle.name} introuvable</strong> Vérifie ta connexion.</>
                  ) : `Garage · ${vehicle.name}`}
                  {benchStatus === 'chargement' && ' · en route…'}
                  {benchStatus === 'absent' && ' · modèle absent de cette version'}
                </p>
              )}
              {/* Le nouvel essai conserve le véhicule choisi (src/scene/GarageCanvas.tsx). */}
              {!sceneFailed && benchStatus === 'erreur' && (
                <button type="button" className="btn mid-retry" onClick={() => setBenchStatus('chargement')}>
                  Réessayer
                </button>
              )}
              {sceneFailed && <SceneFailure />}
            </div>

            <Dock sceneFailed={sceneFailed} covered={isSheetRoute(route)} />
          </>
        )}
        <Sheets route={route} />
      </div>
      {/* Accueil d'un nouvel utilisateur, hors de la coque : écran de chargement, tutos et bouton « ? ». */}
      {/* En sortie, le garage n'est pas monté : l'écran d'ouverture du garage cède la place à celui de la route. */}
      <Chargement sceneFailed={sceneFailed || sortie} />
      <Tutos />
      {/* L'histoire de la carrière : l'intro, l'ouverture et la fin des saisons, plein écran. */}
      <Histoire />
      {/* Les hauts faits gagnés hors course (le premier achat) : une pile de cartes avec leur son. */}
      <AnnoncesJeu />
    </>
  );
}
