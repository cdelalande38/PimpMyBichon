// Fiche de préparation du moteur (§ 5.4) : des postes et leurs options, proposés selon le moteur
// d'origine du manifeste. Des chiffres d'atelier pour le plaisir : aucune simulation mécanique,
// aucun passage au banc. Rien n'est écrit par véhicule : tout se déduit de `EngineSpec`.
// Les choix vivent dans le build, poste par poste (`Build.parts`), sous les identifiants ci-dessous.

import { CIBLE, partBoost, versCible } from './boost.ts';
import { familleById } from './moteurs.ts';
import { coefficientPieces, optimisationMoteur } from './optimisation.ts';
import type { Build, EngineSpec, VehicleManifest } from './vehicleTypes.ts';

export type Boost = EngineSpec['boost'];
export type VehicleKind = VehicleManifest['kind'];

export interface PrepOption {
  /** Identifiant rangé dans le build. */
  id: string;
  /** Texte de la puce. */
  label: string;
  /** Une ligne d'atelier sous la puce. */
  hint: string;
  /** Prix de l'article, en dollars : un seul achat vaut pour tous les véhicules (src/data/articles/moteur.ts). */
  prix: number;
  /**
   * Postes à multiplicateur : coefficient appliqué à la puissance d'origine, selon la
   * suralimentation d'origine (reprogrammation) ou le même pour tous (carburation).
   */
  ratio?: number | Readonly<Record<Boost, number>>;
  /** Poste nitro : chevaux ajoutés bouteille ouverte, selon qu'on prépare une voiture ou une moto. */
  shot?: Readonly<Record<VehicleKind, number>>;
}

export interface PrepSlot {
  /** Identifiant du poste dans le build. */
  id: string;
  label: string;
  /** Une ligne qui dit ce que fait le poste. */
  hint: string;
  /** Alimentations d'origine qui ouvrent le poste ; absent : tous les moteurs. */
  feeds?: readonly EngineSpec['feed'][];
  /** 'ratio' : multiplie la puissance ; 'shot' : chevaux ajoutés à part (nitro). */
  effect: 'ratio' | 'shot';
  /** Titre du chiffre préparé sur la fiche quand ce poste est proposé : « Reprogrammé ». */
  resultLabel?: string;
  /** Options montables, sans l'origine (l'origine, c'est le poste vide). */
  options: readonly PrepOption[];
}

/** Article de la boutique d'une option de la fiche (convention `piece-<poste>-<option>` de src/data/boutique.ts). */
export const articlePrep = (slot: string, option: string): string => `piece-${slot}-${option}`;

/** Libellé de la puce qui rend un poste à son origine. */
export const ORIGIN_LABEL = 'Origine';

export const ENGINE_SLOTS: readonly PrepSlot[] = Object.freeze([
  {
    id: 'reprog',
    label: 'Reprogrammation',
    hint: 'On réécrit la carto du calculateur. Ça pousse fort sur un turbo, beaucoup moins sur un atmo.',
    feeds: ['injection'],
    effect: 'ratio',
    resultLabel: 'Reprogrammé',
    options: [
      {
        id: 'stage1',
        label: 'Stage 1',
        hint: 'Carto seule',
        prix: 120,
        ratio: { atmo: 1.05, compresseur: 1.15, turbo: 1.3 },
      },
      {
        id: 'stage2',
        label: 'Stage 2',
        hint: 'Carto, admission, ligne',
        prix: 220,
        ratio: { atmo: 1.08, compresseur: 1.25, turbo: 1.5 },
      },
      {
        id: 'stage3',
        label: 'Stage 3',
        hint: 'Gros échangeur, tout y passe',
        prix: 350,
        ratio: { atmo: 1.12, compresseur: 1.35, turbo: 1.72 },
      },
    ],
  },
  {
    id: 'carbu',
    label: 'Carburation',
    hint: 'Pas de calculateur ici : ça se règle au tournevis et aux gicleurs.',
    feeds: ['carburateur'],
    effect: 'ratio',
    resultLabel: 'Préparé',
    options: [
      { id: 'gicleurs', label: 'Gicleurs et filtre', hint: 'Filtre libre, gicleurs revus', prix: 80, ratio: 1.06 },
      { id: 'gros-carbu', label: 'Gros carbu', hint: 'Un corps plus gros', prix: 160, ratio: 1.12 },
      { id: 'double-carbu', label: 'Double carbu', hint: 'Un carbu par côté', prix: 260, ratio: 1.2 },
    ],
  },
  {
    id: 'nitro',
    label: 'Nitro',
    hint: 'Des chevaux en plus, bouteille ouverte seulement. Comptés à part.',
    effect: 'shot',
    options: [
      { id: 'nitro-petit', label: 'Petit kit', hint: 'Pour goûter', prix: 100, shot: { car: 50, bike: 15 } },
      { id: 'nitro-moyen', label: 'Kit moyen', hint: 'Ça décolle', prix: 200, shot: { car: 100, bike: 25 } },
      { id: 'nitro-gros', label: 'Gros kit', hint: 'Accroche-toi', prix: 320, shot: { car: 150, bike: 40 } },
    ],
  },
] satisfies PrepSlot[]);

/** Postes proposés pour ce moteur, dans l'ordre d'affichage. Aucun moteur : aucun poste. */
export function slotsFor(engine: EngineSpec | undefined): PrepSlot[] {
  if (!engine) return [];
  return ENGINE_SLOTS.filter((slot) => !slot.feeds || slot.feeds.includes(engine.feed));
}

/** Titre du chiffre préparé : celui du premier poste qui en donne un, sinon « Préparé ». */
export function resultLabelFor(engine: EngineSpec | undefined): string {
  return slotsFor(engine).find((slot) => slot.resultLabel)?.resultLabel ?? 'Préparé';
}

/**
 * Option montée sur un poste, lue de façon tolérante : un poste qui ne s'applique pas à ce moteur
 * ou une option inconnue (sauvegarde d'une autre version) valent l'origine.
 */
export function chosenOption(
  engine: EngineSpec | undefined,
  build: Pick<Build, 'parts'> | undefined,
  slotId: string,
): PrepOption | undefined {
  const slot = slotsFor(engine).find((item) => item.id === slotId);
  const id = build?.parts?.[slotId];
  if (!slot || id === undefined) return undefined;
  return slot.options.find((option) => option.id === id);
}

function ratioOf(option: PrepOption, boost: Boost): number {
  const { ratio } = option;
  if (typeof ratio === 'number') return ratio;
  return ratio?.[boost] ?? 1;
}

export interface EnginePrep {
  /** Puissance d'origine, en chevaux. */
  origin: number;
  /** Chevaux gagnés par la préparation, hors nitro. */
  gain: number;
  /** Puissance préparée, hors nitro, arrondie au cheval. */
  prepared: number;
  /** Chevaux ajoutés bouteille ouverte ; 0 sans kit. */
  nitro: number;
  /** Puissance bouteille ouverte. */
  withNitro: number;
}

/** Coefficient et nitro des postes de la fiche (sans les pièces optimisées de l'établi). */
function prepOf(engine: EngineSpec, kind: VehicleKind, build: Pick<Build, 'parts'> | undefined): { ratio: number; nitro: number } {
  let ratio = 1;
  let nitro = 0;
  for (const slot of slotsFor(engine)) {
    const option = chosenOption(engine, build, slot.id);
    if (!option) continue;
    if (slot.effect === 'ratio') ratio *= ratioOf(option, engine.boost);
    else nitro += option.shot?.[kind] ?? 0;
  }
  return { ratio, nitro };
}

type Moteur = Pick<VehicleManifest, 'engine' | 'kind'> & Partial<Pick<VehicleManifest, 'performance'>>;

/** Puissance du véhicule à son niveau (src/data/boost.ts), sans la fiche ni l'établi, en chevaux. */
export function puissanceBoostee(vehicle: Moteur, build: Pick<Build, 'parts'> | undefined): number {
  const { engine, performance } = vehicle;
  const serie = engine?.power ?? 0;
  return performance?.mass ? versCible(serie, CIBLE.chParKg * performance.mass, partBoost(build)) : serie;
}

/**
 * Ce que la fiche et l'établi multiplient. Un turbo y gagne deux fois plus qu'un atmosphérique : à mesure
 * que le niveau monte, toutes les préparations complètes en viennent à valoir autant (`CIBLE.preparation`).
 */
function gainPreparation(engine: EngineSpec, ratio: number, build: Pick<Build, 'parts'> | undefined): number {
  const part = partBoost(build);
  if (part === 0 || ratio === 1) return ratio;
  const famille = engine.model ? familleById(engine.model) : undefined;
  const max = slotsFor(engine).reduce((total, slot) => (slot.effect === 'ratio' ? total * ratioOf(slot.options.at(-1)!, engine.boost) : total), 1) * (1 + (famille ? optimisationMoteur(famille, undefined).max : 0) / 100);
  return ratio ** (1 + part * (Math.log(CIBLE.preparation) / Math.log(max) - 1));
}

/**
 * Chiffres de la fiche : puissance d'origine, gain, puissance préparée (arrondis au cheval) et,
 * à part, le nitro. `null` : pas de moteur déclaré. Le niveau du véhicule (src/data/boost.ts), la fiche et les
 * pièces optimisées sur l'établi (Moteur, src/data/optimisation.ts) se multiplient : gain et total les comprennent.
 */
export function computePrep(vehicle: Moteur, build: Pick<Build, 'parts'> | undefined): EnginePrep | null {
  const { engine, kind } = vehicle;
  if (!engine || !Number.isFinite(engine.power) || engine.power <= 0) return null;
  const origin = Math.round(engine.power);
  const { ratio, nitro } = prepOf(engine, kind, build);
  const prepared = Math.round(puissanceBoostee(vehicle, build) * gainPreparation(engine, ratio * coefficientPieces(engine, build), build));
  return { origin, gain: prepared - origin, prepared, nitro, withNitro: prepared + nitro };
}

/**
 * Part des pièces optimisées de l'établi dans la puissance : leur gain en pour cent, la puissance sur
 * laquelle il s'applique (niveau et fiche compris, en chevaux, non arrondie) et les chevaux qu'il apporte.
 * `null` : pas de moteur déclaré.
 */
export function gainPieces(vehicle: Moteur, build: Pick<Build, 'parts'> | undefined): { pourcent: number; base: number; chevaux: number } | null {
  const { engine, kind } = vehicle;
  if (!engine || !Number.isFinite(engine.power) || engine.power <= 0) return null;
  const { ratio } = prepOf(engine, kind, build);
  const boostee = puissanceBoostee(vehicle, build);
  const base = boostee * gainPreparation(engine, ratio, build);
  const total = boostee * gainPreparation(engine, ratio * coefficientPieces(engine, build), build);
  return { pourcent: Math.round((total / base - 1) * 100), base, chevaux: Math.round(total) - Math.round(base) };
}

/** Libellés courts du moteur, pour la ligne d'en-tête de la fiche. */
export const FUEL_LABEL: Readonly<Record<EngineSpec['fuel'], string>> = { essence: 'essence', diesel: 'diesel' };
export const FEED_LABEL: Readonly<Record<EngineSpec['feed'], string>> = {
  carburateur: 'carburateur',
  injection: 'injection',
};
export const BOOST_LABEL: Readonly<Record<Boost, string>> = {
  atmo: 'atmosphérique',
  turbo: 'turbo',
  compresseur: 'compresseur',
};
