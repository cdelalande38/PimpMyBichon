// Réglages du lecteur des sons de moteur (§ 9) : logique pure, testée par
// tests/unit/sons-lecteur.test.ts. Le lecteur (lecteur.ts) applique ces valeurs aux gains, aux filtres
// et aux paramètres du lecteur par cycles (cycles.ts), qui relisent des enregistrements réels.

const unite = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** Décibels vers gain linéaire. */
export function dbToGain(db: number): number {
  return Number.isFinite(db) ? 10 ** (db / 20) : 1;
}

/** Accord de la boucle de ralenti, borné à ± 25 % autour du régime enregistré (§ 9). */
export function playbackRateFor(rpm: number, loopRpm: number): number {
  if (!(loopRpm > 0) || !Number.isFinite(rpm)) return 1;
  return Math.min(1.25, Math.max(0.75, rpm / loopRpm));
}

/** Au-dessus de la plus haute prise, on la joue un peu plus vite. */
const DEPASSEMENT = 1.08;

/** Plage de régime jouable : du ralenti au plus haut cycle pris en charge (sans cycles, le ralenti seul). */
export function plageMoteur(ralenti: number, segments: readonly { couche: 'on' | 'off'; regimes: readonly number[] }[] = []): { min: number; max: number } {
  let haut = 0;
  for (const { couche, regimes } of segments) if (couche === 'on') for (const regime of regimes) haut = Math.max(haut, regime);
  return { min: ralenti, max: haut > 0 ? haut * DEPASSEMENT : ralenti * 1.25 };
}

/**
 * Coup de gaz du garage, moteur au point mort : il prend ses tours d'un coup (toute la plage en 0,7 s, plus
 * dur en haut), et les perd en roue libre, vite d'abord, puis de moins en moins.
 */
export function stepRpm(current: number, gaz: boolean, plage: { min: number; max: number }, dt: number): number {
  if (!(dt > 0)) return current;
  const etendue = plage.max - plage.min;
  if (gaz) return Math.min(plage.max, current + ((etendue * dt) / 0.7) * (1.25 - (0.5 * (current - plage.min)) / etendue));
  return Math.max(plage.min, current - (current - plage.min * 0.8) * (1 - Math.exp(-dt / 0.6)));
}

/** Part des cycles dans le son, contre la boucle de ralenti : 0 au ralenti, 1 dès une fois et demie ce régime. */
export function partCycles(rpm: number, ralenti: number): number {
  const t = unite((rpm / ralenti - 1.08) / 0.42);
  return t * t * (3 - 2 * t);
}

/** Niveau du moteur dans les tours, en dB : +8 dB du bas au haut de la plage. */
export function niveauTours(tours: number): number {
  return -8 + 8 * unite(tours);
}

/**
 * Passe-bas du moteur, en Hz : le papillon fermé étouffe les harmoniques hautes, elles reviennent en charge
 * et dans les tours. `ouverture` : ce que l'échappement laisse passer (src/data/voixMoteur.ts).
 */
export function ouvertureAdmission(charge: number, tours: number, ouverture = 0.3): number {
  const o = unite(ouverture);
  return Math.min(16000, (700 + 1500 * o) * (1 + 1.2 * unite(tours)) * (1 + unite(charge) * (0.8 + 3.2 * o)));
}

/** Toutes les 40 ms, la charge tombe plus vite qu’elle ne remonte. La brève
 * coupure de transmission reste audible, sans marche dans le gain Web Audio. */
export function suivreCharge(actuelle: number, cible: number): number {
  const gaz = unite(cible);
  return actuelle + (gaz - actuelle) * (gaz < actuelle ? 0.72 : 0.46);
}

/** Pression du turbo (0 à 1), relue toutes les 40 ms : elle s'installe en une demi-seconde, retombe plus vite. */
export function suivrePression(actuelle: number, charge: number, tours: number): number {
  const cible = unite(charge) * unite(tours * 1.5);
  return actuelle + (cible - actuelle) * (cible > actuelle ? 0.09 : 0.18);
}

/**
 * Ralenti qui galope (soupapes travaillées) : écart de régime et de niveau, de −1 à 1, à l'instant `t` (s).
 * Trois battements sans rapport simple entre eux : jamais deux fois le même.
 */
export function galop(t: number): number {
  return 0.55 * Math.sin(2 * Math.PI * 1.9 * t) + 0.3 * Math.sin(2 * Math.PI * 3.07 * t + 1) + 0.15 * Math.sin(2 * Math.PI * 0.73 * t + 2);
}
