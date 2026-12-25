// Réglages de l'app (§ 5.9). Module pur : types, valeurs d'origine et lecture tolérante.
// Les volumes vivent dans src/state/radio.ts (musique au garage) et src/state/mixage.ts (onglet « Son ») ; le
// pilote automatique et le son du moteur, dans la sortie de nuit (src/state/drive.ts).

export const QUALITY_SETTINGS = ['auto', 'eco', 'standard', 'max'] as const;
export type QualitySetting = (typeof QUALITY_SETTINGS)[number];

export const TEXT_SIZES = ['normal', 'grand', 'tres-grand'] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

export interface Settings {
  /** Qualité graphique : « auto » laisse l'app choisir entre les trois niveaux. */
  quality: QualitySetting;
  /** Rotation lente du véhicule au repos (toujours coupée si le système demande moins de mouvement). */
  autoRotate: boolean;
  /** La radio démarre toute seule (ouverture de l'app, fin d'un import, lien de pack). */
  autoPlay: boolean;
  /** Taille du texte de l'interface. */
  textSize: TextSize;
  /** Le téléphone vibre un coup quand un drift est compté, gagne un cran ou se perd, et quand une roue monte sur un trottoir (là où il sait vibrer). */
  vibrations: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  quality: 'auto',
  autoRotate: true,
  autoPlay: true,
  textSize: 'normal',
  vibrations: true,
});

function oneOf<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

/**
 * Lecture tolérante d'une sauvegarde : toute valeur inconnue ou abîmée retombe sur l'origine.
 * Une sauvegarde d'une version plus récente ou trafiquée ne doit jamais empêcher l'app de s'ouvrir.
 */
export function sanitizeSettings(raw: unknown): Settings {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    quality: oneOf(QUALITY_SETTINGS, source.quality, DEFAULT_SETTINGS.quality),
    autoRotate:
      typeof source.autoRotate === 'boolean' ? source.autoRotate : DEFAULT_SETTINGS.autoRotate,
    autoPlay: typeof source.autoPlay === 'boolean' ? source.autoPlay : DEFAULT_SETTINGS.autoPlay,
    textSize: oneOf(TEXT_SIZES, source.textSize, DEFAULT_SETTINGS.textSize),
    vibrations: typeof source.vibrations === 'boolean' ? source.vibrations : DEFAULT_SETTINGS.vibrations,
  };
}
