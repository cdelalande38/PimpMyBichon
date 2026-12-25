// Le son du moteur suit la préparation du véhicule à l'écran, ligne d'échappement et pièces montées
// (src/data/voixMoteur.ts, src/audio/engine/echappement.ts) : au chargement de l'app, puis à chaque
// changement de véhicule, de pièce ou de sauvegarde relue. Branché une fois, par le panneau Échappement
// (chargé avec le dock) et par les flammes de la sortie.

import { choisirSonEchappement } from '../../audio/engine/echappement.ts';
import { ligneDe } from '../../data/echappement.ts';
import { resolveVehicle } from '../../data/vehicles.ts';
import { voixMoteur } from '../../data/voixMoteur.ts';
import { useBuilds } from '../../state/builds.ts';

/** Donne au moteur la voix du véhicule à l'écran. */
function suivre(): void {
  const state = useBuilds.getState();
  const vehicle = resolveVehicle(state.current);
  const build = state.builds[vehicle.id];
  choisirSonEchappement(ligneDe(build).id, voixMoteur(vehicle.engine, build));
}

let branche = false;

/** Branche le suivi (une seule fois). */
export function suivreLigneEchappement(): void {
  if (branche) return;
  branche = true;
  suivre();
  useBuilds.subscribe((state, previous) => {
    if (state.current !== previous.current || state.builds !== previous.builds) suivre();
  });
}

suivreLigneEchappement();
