// Netteté de la sortie réglée sur la cadence (§ 8 : 60 i/s visées). Entre le plein pixel ratio et
// l'allègement complet (moteur.ts, watchCadence : sous 24 i/s), l'image perd ses pixels cran par cran :
// chaque cran en enlève un quart environ, sans toucher aux reflets, à la peinture ni aux néons.
// Module pur : testé dans tests/unit/drive-resolution.test.ts.

/** Crans du pixel ratio, sous les 2 du plein rendu. */
const CRANS = [1.7, 1.45, 1.2, 1] as const;

export const RESOLUTION = {
  /** Cadence sous laquelle on descend d'un cran (i/s) : 60 visées, moins la marge d'un à-coup. */
  plancher: 54,
  /** Images par relevé : une seconde et demie à 60 i/s. */
  releve: 90,
  /** Un cran qui ne rend pas 5 % de cadence n'aide pas (écran bridé à 30 i/s, processeur à la peine) : il est rendu. */
  gain: 1.05,
  /** Images d'attente après un cran rendu, et nombre de crans rendus avant d'en rester là. */
  attente: 1800,
  essais: 2,
} as const;

export class ResolutionAuto {
  private images = 0;
  private temps = 0;
  private repos = 0;
  private rendus = 0;
  /** Le relevé d'avant était déjà lent : un à-coup de chargement isolé ne coûte pas un cran. */
  private lent = false;
  private avant: { dpr: number; cadence: number } | null = null;

  /** Une image de `delta` secondes, dessinée au pixel ratio `dpr` : le pixel ratio à prendre, ou `null` pour ne rien changer. */
  suivre(delta: number, dpr: number): number | null {
    if (this.rendus >= RESOLUTION.essais) return null;
    if (this.repos > 0) {
      this.repos -= 1;
      return null;
    }
    // Pause, onglet caché, gros chargement : le relevé repart de zéro.
    if (delta <= 0 || delta > 0.25) {
      this.images = this.temps = 0;
      return null;
    }
    this.images += 1;
    this.temps += delta;
    if (this.images < RESOLUTION.releve) return null;
    const cadence = this.images / this.temps;
    this.images = this.temps = 0;
    const avant = this.avant;
    this.avant = null;
    if (avant && cadence < avant.cadence * RESOLUTION.gain) {
      this.rendus += 1;
      this.repos = RESOLUTION.attente;
      return avant.dpr;
    }
    const confirme = this.lent;
    this.lent = cadence < RESOLUTION.plancher;
    if (!this.lent || !confirme) return null;
    const cran = CRANS.find((c) => c < dpr - 0.01);
    if (cran === undefined) return null;
    this.lent = false;
    this.avant = { dpr, cadence };
    return cran;
  }
}
