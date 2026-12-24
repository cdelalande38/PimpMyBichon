// Exposition courte sur les côtés de la vue de poursuite. Les prélèvements
// suivent les lignes de fuite, sans déplacer ni le centre ni l'horizon.
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { Uniform } from 'three';

/** Ouverture progressive entre 65 et 200 km/h, saturée au-delà ; traînées allongées de la moitié de la part du cadran que la route ne montre pas (`chase.manque`). */
export function intensiteDefilement(speed: number, manque = 0): number {
  const x = Math.max(0, Math.min(1, (speed - 18) / 38));
  return x * x * (3 - 2 * x) * (1 + 0.5 * manque);
}

const shader = /* glsl */ `
uniform float vitesse;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  outputColor = inputColor;
  // Dégager la silhouette de la voiture en portrait et le ciel en haut.
  float bas = 1.0 - smoothstep(0.35, 0.60, uv.y);
  float marge = 0.20 + bas * clamp(0.13 / aspect, 0.05, 0.21);
  vec2 rayon = uv - vec2(0.5, 0.58);
  float poids = vitesse * smoothstep(marge, 0.5, abs(rayon.x)) * (1.0 - smoothstep(0.73, 1.0, uv.y));
  if (poids > 0.015) {
    // Répartir les prises de part et d'autre du pixel pour éviter
    // de décaler les bords. Limiter l'étalement sur les grands écrans.
    vec2 pas = rayon * poids * min(0.014, 9.0 * texelSize.x);
    vec3 proche = texture2D(inputBuffer, uv + pas).rgb + texture2D(inputBuffer, uv - pas).rgb;
    vec3 loin = texture2D(inputBuffer, uv + 2.0 * pas).rgb + texture2D(inputBuffer, uv - 2.0 * pas).rgb;
    outputColor.rgb = inputColor.rgb * 0.30 + proche * 0.22 + loin * 0.13;
  }
}
`;

export class Defilement extends Effect {
  private readonly vitesse: Uniform<number>;

  constructor() {
    const vitesse = new Uniform(0);
    super('Defilement', shader, {
      attributes: EffectAttribute.CONVOLUTION,
      blendFunction: BlendFunction.SRC,
      uniforms: new Map([['vitesse', vitesse]]),
    });
    this.vitesse = vitesse;
  }

  regler(intensite: number): void {
    this.vitesse.value = intensite;
  }
}
