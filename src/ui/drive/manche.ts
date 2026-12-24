// Le manche virtuel de la sortie de nuit (§ 5.5), en calcul pur : du déplacement du pouce depuis la
// base du manche (pixels CSS, y vers le bas) aux commandes du pilote. Vers le haut, le gaz ; vers le
// bas, le frein ; sur les côtés, la direction (braquage, ou placement en direction assistée) ; chacun progressif de 0 à 1 au-delà d'une zone morte
// centrale, à fond au bord du rayon. Le bouton dessiné suit le doigt sans sortir du rayon. Une
// manette physique (API Gamepad, disposition standard) se lit de la même façon (`lireManettePhysique`).

/** Rayon du manche (px CSS) et zone morte centrale (part du rayon, sur chaque axe). */
export const MANCHE = { rayon: 56, morte: 0.16 } as const;

export interface LectureManche {
  /** Gaz, de 0 à 1. */
  throttle: number;
  /** Frein, de 0 à 1. */
  brake: number;
  /** Direction, de −1 (à gauche) à 1 (à droite) : braquage, ou placement en direction assistée. */
  steer: number;
}

/**
 * Un axe, de −1 à 1, avec sa zone morte : 0 dedans, puis en proportion jusqu'à 1 au bord. La réponse du volant est réglée
 * à un seul endroit, dans le pilote (`courbureVolant`) : la même pour le pouce, la souris, les pédales et la manette.
 */
export function axeManche(value: number, morte: number = MANCHE.morte): number {
  if (!Number.isFinite(value)) return 0;
  const v = Math.max(-1, Math.min(1, value));
  const m = Math.max(0, Math.min(0.9, morte));
  const a = Math.abs(v);
  if (a <= m) return 0;
  return Math.sign(v) * Math.min(1, (a - m) / (1 - m));
}

// Le gain d'un pointeur de bureau dépasse largement celui du pouce.
// Même échelle sur le manche et les pédales, indépendante de la densité de pixels.
export const SOURIS = { horizontal: 240, neutre: 36, vertical: 90 } as const;

export function directionSouris(dx: number): number {
  return axeManche(dx / SOURIS.horizontal, SOURIS.neutre / SOURIS.horizontal);
}

/** Le bouton, ramené dans le rayon : [x, y] en px depuis la base. */
export function boutonManche(dx: number, dy: number, rayon: number = MANCHE.rayon, out: [number, number] = [0, 0]): [number, number] {
  // Une fois les gaz à fond, pousser plus haut ne recentre plus le dessin.
  const x = Number.isFinite(dx) ? Math.max(-rayon,Math.min(rayon,dx)) : 0;
  const y = Number.isFinite(dy) ? Math.max(-rayon,Math.min(rayon,dy)) : 0;
  const d = Math.hypot(x, y);
  const k = d > rayon && d > 0 ? rayon / d : 1;
  out[0] = x * k;
  out[1] = y * k;
  return out;
}

/** Commandes lues sur le manche : déplacement (px, y vers le bas) depuis la base. */
export function lireManche(dx: number, dy: number, rayon: number = MANCHE.rayon, morte: number = MANCHE.morte, out?: LectureManche): LectureManche {
  const r = rayon > 0 ? rayon : MANCHE.rayon;
  // Le cercle limite uniquement le dessin. Une diagonale ne doit ni
  // couper les gaz ni modifier la direction à abscisse constante.
  const vertical = axeManche(-dy / r, morte);
  const result = out ?? { throttle: 0, brake: 0, steer: 0 };
  result.throttle = Math.max(0, vertical);
  result.brake = Math.max(0, -vertical);
  result.steer = axeManche(dx / r, morte);
  return result;
}

/** Format Drift, en portrait : le manche poussé plus haut que Gaz tient DRIFT (parts du rayon, pour le prendre et le garder). */
export const MANCHE_DRIFT = { prend: 1.6, garde: 1.3 } as const;

/** DRIFT tenu au manche : `dy` depuis la base (px, y vers le bas), `tenu` s'il l'était déjà. */
export function driftAuManche(dy: number, tenu: boolean, rayon: number = MANCHE.rayon): boolean {
  return -dy >= rayon * (tenu ? MANCHE_DRIFT.garde : MANCHE_DRIFT.prend);
}

/** Un pouce qui se repose vite au même endroit retrouve sa base, donc sa direction : délai après un doigt levé, après une coupure du système (ms). */
export const REPOSE = { leve: 250, coupure: 1000 } as const;

/** Abscisse de la base, entraînée par un pouce parti bien au-delà du cercle : revenir de l'autre côté répond tout de suite. */
export function baseSuivie(base: number, pouce: number): number {
  const loin = MANCHE.rayon * 1.25;
  return Math.max(pouce - loin, Math.min(pouce + loin, base));
}

/** Écart du pouce à la base, étiré quand un bord d'écran est tout proche (`place`, px de la base à ce bord) : à fond au bord, même posé à côté. */
export function ecartManche(dx: number, place: number): number {
  return (dx * MANCHE.rayon) / Math.max(20, Math.min(MANCHE.rayon, place - 6));
}

/** Ce qu'une manette physique (API Gamepad, disposition standard) donne à lire. */
export interface ManettePhysique {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly value: number; readonly pressed: boolean }[];
}

/** Zone morte du manche gauche d'une manette physique, et des gâchettes. */
export const MANETTE_PHYSIQUE = { morte: 0.15, gachette: 0.05 } as const;

/**
 * Manette physique, disposition standard : manche gauche horizontal (axe 0) le placement, gâchette
 * droite (bouton 7) le gaz, gâchette gauche (bouton 6) le frein, bouton du bas (0) le NOS, bouton de tranche
 * droit (5) le rapport suivant, bouton de droite (1) DRIFT. Start (`BOUTON_PAUSE`) met en pause.
 */
export function lireManettePhysique<T extends LectureManche & { nos: boolean; rapport: boolean; drift: boolean }>(pad: ManettePhysique, out: T): T {
  out.steer = axeManche(pad.axes[0] ?? 0, MANETTE_PHYSIQUE.morte);
  out.throttle = gachette(pad, 7);
  out.brake = gachette(pad, 6);
  out.nos = pad.buttons[0]?.pressed ?? false;
  out.rapport = pad.buttons[5]?.pressed ?? false;
  out.drift = pad.buttons[1]?.pressed ?? false;
  return out;
}

/** Start, disposition standard : ouvre et ferme la pause en course. */
export const BOUTON_PAUSE = 9;

/**
 * Boutons de face (0 à 3) et Start (9) d'une manette physique, disposition standard : n'importe lequel
 * lance la course depuis l'aperçu, ou rend le volant sous le pilote automatique.
 */
export const BOUTONS_LANCEMENT: readonly number[] = [0, 1, 2, 3, 9];

/** Un bouton de face ou Start est-il pressé ? */
export function boutonDeLancement(pad: ManettePhysique): boolean {
  for (let i = 0; i < BOUTONS_LANCEMENT.length; i += 1) {
    if (pad.buttons[BOUTONS_LANCEMENT[i] as number]?.pressed) return true;
  }
  return false;
}

function gachette(pad: ManettePhysique, index: number): number {
  const b = pad.buttons[index];
  const v = b ? (Number.isFinite(b.value) ? b.value : b.pressed ? 1 : 0) : 0;
  return v < MANETTE_PHYSIQUE.gachette ? 0 : Math.min(1, v);
}
