// Ce que le NOS montre pendant sa poussée (§ 5.5) : une boule de feu orange à l'envoi, puis une flamme bleue à
// chaque sortie d'échappement et sa lumière sur la chaussée, champ de la caméra qui s'ouvre d'un coup doux,
// caméra qui recule, léger tremblement au début, flou et traits de vitesse dans l'image, bords teintés. La
// poussée elle-même (force, durée, réserve) est au
// pilote (src/drive/pilote.ts, `PILOT.nos`) : rien ici ne la change. Tout part de `motion.boost` (0 à 1,
// monté et descendu par le pilote en 0,25 s) et du temps depuis l'envoi.
// Le moteur de la scène avance `liveNos` une fois par image (src/drive/scene/moteur.ts) ; la caméra
// (src/drive/cameras.ts), les flammes (src/drive/scene/nos.ts), l'image (src/drive/scene/defilement.ts) et
// l'écran (src/ui/drive/NosEffet.tsx) le lisent. « Moins de mouvement » : ni champ, ni recul,
// ni tremblement, ni flou, ni traits ; flammes, lumière et une teinte discrète seulement. Sans allocation.

export const NOS_RENDU = {
  /** Flamme à chaque sortie, au plus fort : longueur et rayon (m), éclat du corps, du cœur blanc, voile sur le fond. */
  flamme: { longueur: 3, largeur: 0.24, eclat: 2.3, coeur: 3.4, voile: 0.9 },
  /** Allumage : la boule de feu orange de l'envoi retombe en `coupTau` s ; `braise` : part orange des pointes en régime ; `extinction` : part orange de la flamme qui s'éteint. */
  allumage: { coupTau: 0.2, extinction: 0.8, braise: 0.2 },
  /** Lumière sur la chaussée sous la flamme : longueur et largeur (m), recul de son centre (m), force. */
  lueur: { longueur: 6, largeur: 3.6, recul: 1.7, force: 3.2 },
  /** Caméra : champ ajouté à l'envoi (°) et sa retombée (s), recul (m), tremblement (m) et sa retombée (s). */
  camera: { coup: 6, coupTau: 0.45, recul: 0.9, tremble: 0.009, trembleTau: 0.35 },
  /** Écran : teinte des bords au plus fort (0 à 1), et en « moins de mouvement ». */
  ecran: { teinte: 0.85, teinteReduite: 0.35 },
} as const;

/** Sous cette poussée, rien n'est dessiné ni calculé. */
export const NOS_SEUIL = 0.005;

export interface EffetNos {
  /** Poussée en cours (le pilote pousse). */
  actif: boolean;
  /** Temps depuis l'envoi (s ; Infinity sans poussée). */
  depuis: number;
  /** Force des flammes et de leur lumière (0 à 1). */
  force: number;
  /** Coup d'allumage (1 à l'envoi, puis il retombe) et part de feu orange de la flamme (0 : gaz bleu), de 0 à 1. */
  coup: number;
  feu: number;
  /** Champ ajouté à la caméra (°), recul (m) et tremblement (m). */
  fov: number;
  recul: number;
  tremble: number;
  /** Teinte des bords à l'écran (NosEffet.tsx), flou et traits de vitesse de l'image (src/drive/scene/defilement.ts), de 0 à 1. */
  teinte: number;
  traits: number;
}

export function effetNosRepos(): EffetNos {
  return { actif: false, depuis: Infinity, force: 0, coup: 0, feu: 0, fov: 0, recul: 0, tremble: 0, teinte: 0, traits: 0 };
}

/** L'effet de la sortie en cours, avancé par le moteur de la scène, lu par la caméra, la scène et l'écran. */
export const liveNos: EffetNos = effetNosRepos();

/**
 * Avance l'effet de `dt` secondes : `pousse` (le pilote pousse), `boost` (0 à 1, `motion.boost`),
 * `reduit` (moins de mouvement). Réécrit `e` sur place.
 */
export function suivreNos(e: EffetNos, pousse: boolean, boost: number, dt: number, reduit: boolean): EffetNos {
  const pas = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  if (pousse && !e.actif) e.depuis = 0;
  else if (pousse) e.depuis += pas;
  e.actif = pousse;
  const b = Number.isFinite(boost) ? Math.min(1, Math.max(0, boost)) : 0;
  if (b < NOS_SEUIL) {
    if (!pousse) e.depuis = Infinity;
    e.force = e.coup = e.feu = e.fov = e.recul = e.tremble = e.teinte = e.traits = 0;
    return e;
  }
  const C = NOS_RENDU.camera;
  const depuis = Number.isFinite(e.depuis) ? e.depuis : Infinity;
  const A = NOS_RENDU.allumage;
  e.coup = pousse ? Math.exp(-depuis / A.coupTau) : 0;
  // La flamme claque à l'envoi, avant que la poussée ne soit montée.
  e.force = Math.max(b, e.coup);
  e.feu = Math.max(A.braise, pousse ? e.coup : A.extinction * (1 - b));
  e.teinte = b * (reduit ? NOS_RENDU.ecran.teinteReduite : NOS_RENDU.ecran.teinte);
  if (reduit) {
    e.fov = e.recul = e.tremble = e.traits = 0;
    return e;
  }
  // Le coup de champ et le tremblement retombent après l'envoi ; le recul tient toute la poussée.
  e.fov = C.coup * b * Math.exp(-depuis / C.coupTau);
  e.tremble = C.tremble * b * Math.exp(-depuis / C.trembleTau);
  e.recul = C.recul * b;
  e.traits = b;
  return e;
}
