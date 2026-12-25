// Lecteur par cycles (§ 9) : le moteur se rejoue explosion par explosion. Une banque de vraies prises
// (montées en charge, levers de pied) est découpée en cycles moteur (deux tours de vilebrequin) ; à
// chaque cycle, on lit celui qui a été enregistré au plus près du régime voulu, et l'on saute dans la
// prise dès qu'il s'en écarte. Aucune boucle courte, aucune source synthétique : la même phase de cycle
// partout, donc deux couches (charge et retenue) qui se fondent sans battement.
// Logique pure, sans allocation au rendu : elle tourne dans cycles.worklet.ts, testée par
// tests/unit/sons-cycles.test.ts.

/** Un morceau de prise d'un seul tenant. `marques` : débuts de cycle, en échantillons dans `son`. */
export interface SegmentCycles {
  /** « on » : moteur en charge ; « off » : lever de pied. */
  couche: 'on' | 'off';
  marques: ArrayLike<number>;
}

export interface BanqueCycles {
  son: Float32Array;
  segments: readonly SegmentCycles[];
  /** Claquements d'échappement : début et longueur de chacun, en échantillons dans `son`. */
  petards?: readonly (readonly [number, number])[];
}

/** Débuts de cycle, en échantillons à `fs`, d'après le manifeste (premier début à 48 kHz, puis le régime de chaque cycle). */
export function marquesCycles(depart: number, regimes: readonly number[], fs: number): Float32Array {
  const marques = new Float32Array(regimes.length + 1);
  let m = (depart * fs) / 48000;
  regimes.forEach((regime, i) => {
    marques[i] = m;
    m += (120 * fs) / regime;
  });
  marques[regimes.length] = m;
  return marques;
}

/** Écart de régime (en logarithme, ≈ 4,5 %) au-delà duquel on saute à un autre cycle. */
const TOLERANCE = 0.045;
/** Fenêtres de recherche d'un cycle, de la plus fine à la plus large (en logarithme). */
const FENETRES = [0.02, 0.035, 0.06, 0.1, 0.2, 0.5, 1, 3];
/** Assez de cycles différents dans une fenêtre pour ne pas s'entendre se répéter. */
const CANDIDATS = 5;
/** Fondu d'un saut : au plus 0,6 cycle et 30 ms. */
const FONDU_CYCLE = 0.6;
const FONDU_S = 0.03;
/** Niveau de la couche de retenue par rapport à la charge. */
const RETENUE = 0.5;
/** Coupure du rupteur : 50 ms d'allumage, 35 ms sans. */
const RUPTEUR_PERIODE = 0.085;
const RUPTEUR_ALLUME = 0.05;
const RECENTS = 14;
/** Lever de pied : claquements par seconde au plus fort, et temps (s) sur lequel ils s'espacent. */
const PETARDS_PAR_S = 13;
const PETARDS_DUREE = 0.65;
/** Il faut avoir poussé au-dessus de cette part du régime maximal. */
const PETARDS_TOURS = 0.42;

/** Loi de fondu entre deux cycles : à mi-chemin entre l'égalité d'amplitude et l'égalité de puissance. */
const LOI = Float32Array.from({ length: 130 }, (_, i) => Math.sin((Math.min(1, i / 128) * Math.PI) / 2) ** 1.5);

/** Une couche : ses cycles triés par régime, et la voix en cours (plus celle qui s'efface). */
class Couche {
  private readonly regimes: Float32Array;
  private readonly segment: Int32Array;
  private readonly cycle: Int32Array;
  private readonly monte: Int8Array;
  private readonly marques: readonly Float32Array[];
  private readonly hasard: () => number;
  private readonly recents = new Int32Array(RECENTS * 2).fill(-99);
  private recent = 0;
  private seg = -1;
  private i = 0;
  debut = 0;
  longueur = 0;
  /** Voix qui s'efface après un saut ; `longueurAvant` nulle : pas de fondu en cours. */
  debutAvant = 0;
  longueurAvant = 0;

  constructor(segments: readonly SegmentCycles[], fs: number, hasard: () => number) {
    this.hasard = hasard;
    this.marques = segments.map((s) => Float32Array.from(s.marques));
    const table: [number, number, number, number][] = [];
    this.marques.forEach((m, seg) => {
      // Une marge à chaque bout : le fondu lit encore un cycle après le saut.
      for (let i = 1; i < m.length - 3; i += 1) {
        const tour = (k: number) => (120 * fs) / (m[k + 1]! - m[k]!);
        table.push([tour(i), seg, i, Math.sign(tour(i + 1) - tour(i - 1))]);
      }
    });
    table.sort((a, b) => a[0] - b[0]);
    this.regimes = Float32Array.from(table, (t) => t[0]);
    this.segment = Int32Array.from(table, (t) => t[1]);
    this.cycle = Int32Array.from(table, (t) => t[2]);
    this.monte = Int8Array.from(table, (t) => t[3]);
  }

  get vide(): boolean {
    return this.regimes.length === 0;
  }

  get maximum(): number {
    return this.regimes[this.regimes.length - 1] ?? 0;
  }

  private rang(regime: number): number {
    let a = 0;
    let b = this.regimes.length;
    while (a < b) {
      const c = (a + b) >> 1;
      if (this.regimes[c]! < regime) a = c + 1;
      else b = c;
    }
    return a;
  }

  private dejaJoue(seg: number, cycle: number): boolean {
    for (let k = 0; k < RECENTS; k += 1) if (this.recents[k * 2] === seg && Math.abs(this.recents[k * 2 + 1]! - cycle) < 4) return true;
    return false;
  }

  /** Un cycle au hasard parmi les plus proches du régime, de préférence dans le même sens et pas déjà joué. */
  private choisir(regime: number, sens: number): void {
    let bas = 0;
    let haut = this.regimes.length;
    for (const f of FENETRES) {
      bas = this.rang(regime * Math.exp(-f));
      haut = this.rang(regime * Math.exp(f));
      if (haut - bas >= CANDIDATS) break;
    }
    if (haut <= bas) {
      // Régime hors de la banque : ses cycles les plus proches.
      bas = regime > this.maximum ? Math.max(0, this.regimes.length - CANDIDATS) : 0;
      haut = Math.min(this.regimes.length, bas + CANDIDATS);
    }
    let total = 0;
    let choix = bas;
    for (let j = bas; j < haut; j += 1) {
      const poids = (this.monte[j] === sens ? 2.5 : 1) * (this.dejaJoue(this.segment[j]!, this.cycle[j]!) ? 0.08 : 1);
      total += poids;
      if (this.hasard() * total < poids) choix = j;
    }
    this.seg = this.segment[choix]!;
    this.i = this.cycle[choix]!;
    this.recents[this.recent * 2] = this.seg;
    this.recents[this.recent * 2 + 1] = this.i;
    this.recent = (this.recent + 1) % RECENTS;
  }

  /** Début d'un nouveau cycle moteur : la voix avance d'un cycle, ou saute si elle s'éloigne du régime. */
  avancer(regime: number, sens: number, fs: number): void {
    let m = this.marques[this.seg];
    this.longueurAvant = 0;
    if (m) {
      this.i += 1;
      this.debut = m[this.i]!;
      this.longueur = m[this.i + 1]! - this.debut;
      const ecart = Math.log((120 * fs) / this.longueur / Math.min(regime, this.maximum));
      if (this.i < m.length - 3 && Math.abs(ecart) < TOLERANCE) return;
      this.debutAvant = this.debut;
      this.longueurAvant = this.longueur;
    }
    this.choisir(regime, sens);
    m = this.marques[this.seg]!;
    this.debut = m[this.i]!;
    this.longueur = m[this.i + 1]! - this.debut;
  }
}

export class LecteurCycles {
  private readonly son: Float32Array;
  private readonly fs: number;
  private readonly hasard: () => number;
  private readonly charge: Couche;
  private readonly retenue: Couche;
  /** Place dans le cycle moteur, de 0 à 1 : commune aux deux couches. */
  private place = 1;
  private regime = 0;
  private regimeCycle = 0;
  private gaz = 0;
  private temps = 0;
  private allumage = 1;
  private readonly petards: readonly (readonly [number, number])[];
  /** Quatre claquements à la fois : position, fin, pas de lecture, gain. */
  private readonly tirs = Array.from({ length: 4 }, () => ({ p: 0, fin: 0, pas: 1, gain: 0 }));
  private tir = 0;
  /** Temps depuis le lever de pied (s) et part du régime maximal tenue juste avant. */
  private leve = Infinity;
  private chauffe = 0;

  constructor(banque: BanqueCycles, fs: number, hasard: () => number = Math.random) {
    this.fs = fs;
    this.hasard = hasard;
    this.son = banque.son;
    this.petards = banque.petards ?? [];
    this.charge = new Couche(banque.segments.filter((s) => s.couche === 'on'), fs, hasard);
    this.retenue = new Couche(banque.segments.filter((s) => s.couche === 'off'), fs, hasard);
  }

  /** Échantillon à la position `p` (fractionnaire), interpolation cubique. */
  private lire(p: number): number {
    const i = Math.floor(p);
    const u = p - i;
    const son = this.son;
    const a = son[i - 1] ?? 0;
    const b = son[i] ?? 0;
    const c = son[i + 1] ?? 0;
    const d = son[i + 2] ?? 0;
    return (((0.5 * (d - a) + 1.5 * (b - c)) * u + (a - 2.5 * b + 2 * c - 0.5 * d)) * u + 0.5 * (c - a)) * u + b;
  }

  private voix(couche: Couche, fondu: number): number {
    const p = this.place;
    let y = this.lire(couche.debut + couche.longueur * p);
    if (couche.longueurAvant > 0 && p < fondu) {
      const t = (p / fondu) * 128;
      y = y * LOI[t | 0]! + this.lire(couche.debutAvant + couche.longueurAvant * p) * LOI[128 - (t | 0)]!;
    }
    return y;
  }

  /** Au lever de pied dans les tours, l'essence qui reste finit de brûler dans la ligne : ça claque. */
  private claquer(force: number): void {
    const duree = 120 / this.regime;
    if (this.gaz > 0.3) {
      this.leve = 0;
      this.chauffe = this.regime / this.charge.maximum;
      return;
    }
    this.leve += duree;
    const elan = Math.min(1, Math.max(0, (this.chauffe - PETARDS_TOURS) / 0.35)) * force;
    if (this.petards.length === 0 || this.hasard() > PETARDS_PAR_S * elan * duree * Math.exp(-this.leve / PETARDS_DUREE)) return;
    const [debut, longueur] = this.petards[Math.floor(this.hasard() * this.petards.length)]!;
    const t = this.tirs[this.tir]!;
    this.tir = (this.tir + 1) % this.tirs.length;
    t.p = debut;
    t.fin = debut + longueur;
    t.pas = 0.72 + 0.3 * this.hasard();
    t.gain = 0.55 * force * 10 ** ((-1 - 12 * this.hasard() ** 1.2 - 5 * this.leve) / 20);
  }

  /**
   * Écrit un bloc. `regime` (tr/min) et `gaz` (0 : lever de pied, 1 : plein gaz) : valeurs visées à la
   * fin du bloc, rejointes sans marche. `grosseur` : on lit des cycles pris à ce multiple du régime,
   * donc ralentis : même nombre d'explosions, résonances plus graves (un moteur plus gros). `coupe` :
   * au rupteur, l'allumage saute. `claquements` : sortie à part des pétarades, de force `petarades`.
   */
  rendre(sortie: Float32Array, regime: number, gaz: number, grosseur = 1, coupe = false, claquements?: Float32Array, petarades = 0): void {
    const { charge, retenue, fs } = this;
    const n = sortie.length;
    const vise = Math.max(60, regime);
    if (this.regime === 0) {
      this.regime = vise;
      this.regimeCycle = vise;
      this.gaz = gaz;
    }
    const pasRegime = (vise - this.regime) / n;
    const pasGaz = (Math.min(1, Math.max(0, gaz)) - this.gaz) / n;
    const lissage = 1 - Math.exp(-1 / (0.0015 * fs));
    for (let k = 0; k < n; k += 1) {
      this.regime += pasRegime;
      this.gaz += pasGaz;
      if (this.place >= 1) {
        this.place %= 1;
        const sens = Math.sign(this.regime - this.regimeCycle);
        this.regimeCycle = this.regime;
        if (!charge.vide) charge.avancer(this.regime * grosseur, sens, fs);
        if (!retenue.vide) retenue.avancer(this.regime * grosseur, sens, fs);
        if (petarades > 0) this.claquer(petarades);
      }
      this.temps = (this.temps + 1 / fs) % RUPTEUR_PERIODE;
      this.allumage += ((coupe && this.temps > RUPTEUR_ALLUME ? 0 : 1) - this.allumage) * lissage;
      const fondu = Math.min(FONDU_CYCLE, (FONDU_S * this.regime) / 120);
      const g = this.gaz * this.allumage;
      const on = charge.vide ? 0 : this.voix(charge, fondu);
      const off = retenue.vide ? on * 0.6 : this.voix(retenue, fondu);
      sortie[k] = on * Math.sin((g * Math.PI) / 2) + off * RETENUE * Math.cos((g * Math.PI) / 2);
      this.place += this.regime / 120 / fs;
      if (claquements) {
        let y = 0;
        for (const t of this.tirs) {
          if (t.p >= t.fin) continue;
          y += this.lire(t.p) * t.gain;
          t.p += t.pas;
        }
        claquements[k] = y;
      }
    }
  }
}
