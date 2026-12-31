// Exposition courte sur les côtés de la vue de poursuite. Les prélèvements
// suivent les lignes de fuite, sans déplacer ni le centre ni l'horizon.
// Pendant le NOS (src/data/nos.ts), l'objectif force : flou plus long tout autour, couleurs qui se
// séparent vers les bords, et fins traits de lumière qui filent du point de fuite. Le véhicule reste net.
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { Uniform, Vector2 } from 'three';

/** Ouverture progressive entre 65 et 200 km/h, saturée au-delà ; traînées allongées de la moitié de la part du cadran que la route ne montre pas (`chase.manque`). */
export function intensiteDefilement(speed: number, manque = 0): number {
  const x = Math.max(0, Math.min(1, (speed - 18) / 38));
  return x * x * (3 - 2 * x) * (1 + 0.5 * manque);
}

const shader = /* glsl */ `
uniform float vitesse;
uniform vec2 nos;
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
  if (nos.x > 0.01) {
    // Distance au point de fuite : 1 aux bords de l'image. Bas de l'image : les flancs seulement.
    float loinDuCentre = length(rayon / vec2(0.5, 0.58));
    float flancs = smoothstep(marge * 0.8, 0.5, abs(rayon.x));
    float bord = smoothstep(0.55, 1.3 - 0.35 * nos.y, loinDuCentre) * mix(1.0, flancs, bas);
    float force = nos.x * bord;
    if (force > 0.01) {
      float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + time * 7.13);
      vec2 pas = rayon * force * (1.0 + 1.2 * nos.y) * min(0.012, 8.0 * texelSize.x) * (0.8 + 0.4 * grain);
      vec3 dehors = texture2D(inputBuffer, uv + pas).rgb + texture2D(inputBuffer, uv + 2.0 * pas).rgb + texture2D(inputBuffer, uv + 3.0 * pas).rgb;
      vec3 dedans = texture2D(inputBuffer, uv - pas).rgb + texture2D(inputBuffer, uv - 2.0 * pas).rgb + texture2D(inputBuffer, uv - 3.0 * pas).rgb;
      vec3 file = vec3(dedans.r * 0.72 + dehors.r * 0.28, dedans.g + dehors.g, dedans.b * 0.28 + dehors.b * 0.72) * vec3(1.0, 0.5, 1.0) / 3.0;
      outputColor.rgb = mix(outputColor.rgb, file, 0.75 * force);
      // Un secteur sur quatre porte un trait, d'épaisseur, d'allure et de départ différents.
      float angle = atan(rayon.y, rayon.x * max(1.0, aspect)) * 15.0;
      float rang = floor(angle);
      float sort = fract(sin(rang * 12.99) * 43758.5);
      float travers = 1.0 - smoothstep(0.0, 0.08 + 0.16 * fract(sort * 7.7), abs(fract(angle) - 0.5));
      float course = fract(loinDuCentre * 0.8 - time * (1.7 + sort) + sort * 9.0);
      outputColor.rgb += vec3(0.42, 0.7, 1.15) * 0.34 * step(0.74, fract(sort * 3.3)) * travers * smoothstep(0.0, 0.55, course) * smoothstep(1.0, 0.8, course) * force;
    }
  }
}
`;

export class Defilement extends Effect {
  private readonly vitesse: Uniform<number>;
  private readonly nos: Uniform<Vector2>;

  constructor() {
    const vitesse = new Uniform(0);
    const nos = new Uniform(new Vector2());
    super('Defilement', shader, {
      attributes: EffectAttribute.CONVOLUTION,
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, Uniform>([['vitesse', vitesse], ['nos', nos]]),
    });
    this.vitesse = vitesse;
    this.nos = nos;
  }

  /** `nos` : force de l'effet du NOS ; `coup` : son à-coup à l'envoi (0 à 1). */
  regler(intensite: number, nos: number, coup: number): void {
    this.vitesse.value = intensite;
    this.nos.value.set(nos, coup);
  }
}
