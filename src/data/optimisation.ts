// Optimisation des pièces du moteur (Mécanique · Moteur, vague U, retour du 18 novembre 2026 : « il
// faudra pouvoir optimiser les pièces moteur aussi »). Le catalogue des moteurs dit ce que chaque pièce
// optimise (`optimisation`). Ce
// fichier donne, par genre, les niveaux au-dessus de l'origine : un nom d'atelier inventé, une ligne qui
// dit ce que ça fait, un prix, un gain de puissance ou de masse.
//
// Les gains de puissance s’additionnent sur le moteur et le total
// multiplie la puissance préparée de Mécanique · Préparation (src/data/enginePrep.ts, computePrep) :
// la conduite le lit là (src/drive/pilote.ts, performanceDe). Des chiffres d'atelier pour le plaisir,
// pas une simulation. Les temps de référence des médailles restent ceux du véhicule d'origine.
//
// Dans le build, sans champ nouveau : parts.moteur_<pièce>_niveau (l'identifiant du niveau) ; l'origine
// n'est pas écrite, une valeur inconnue ou un niveau que le genre n'a pas retombent sur l'origine. Un
// niveau s'achète une fois (src/data/articles/moteur.ts) et vaut pour la même sorte de pièce sur tous
// les moteurs. Aucun véhicule ni aucune famille n'est nommé ici.

import { cleMoteur, familleById, type GenreOptimisation, type MoteurFamille, type MoteurPiece } from './moteurs.ts';
import type { Build, EngineSpec } from './vehicleTypes.ts';

export type { GenreOptimisation } from './moteurs.ts';

export type NiveauId = 'sport' | 'course' | 'leger';

export interface NiveauOptimisation {
  id: NiveauId;
  /** Nom d'atelier du niveau (inventé : aucune marque). */
  label: string;
  /** Le nom avec son article, pour les phrases : « les grosses soupapes ». */
  phrase: string;
  /** Ce que ça fait, en une ligne. */
  effet: string;
  /** Prix de l'article, en dollars (60 à 400 $). */
  prix: number;
  /** Gain de puissance, en pour cent de la puissance du moteur. */
  puissance: number;
  /** Masse retirée en kg, appliquée dans performanceDe indépendamment des chevaux. */
  allege?: number;
}

export interface GenreSpec {
  id: GenreOptimisation;
  /** Ce qu'on travaille, pour la boutique : « Culasses ». */
  label: string;
  /** Niveaux au-dessus de l'origine, du plus doux au plus poussé. */
  niveaux: readonly NiveauOptimisation[];
}

/** L'origine : libre, jamais écrite. */
export const ORIGINE_NIVEAU = Object.freeze({ label: 'Origine', effet: 'Comme sorti d’usine' });

/** Les genres et leurs niveaux. Repères de prix : une course d'un tour rapporte 40 $ à 125 $. */
export const OPTIMISATIONS: Readonly<Record<GenreOptimisation, GenreSpec>> = Object.freeze({
  cylindree: {
    id: 'cylindree',
    label: 'Bloc et cylindres',
    niveaux: [
      { id: 'sport', label: 'Pistons forgés', phrase: 'les pistons forgés', effet: 'Le taux de compression augmente.', prix: 170, puissance: 2 },
      { id: 'course', label: 'Gros alésage', phrase: 'le kit gros alésage', effet: 'Des pistons plus larges augmentent la cylindrée.', prix: 340, puissance: 4 },
    ],
  },
  carter: {
    id: 'carter',
    label: 'Carters',
    niveaux: [
      { id: 'leger', label: 'Alliage léger', phrase: 'le carter en alliage léger', effet: 'Un carter allégé réduit le poids à accélérer.', prix: 110, puissance: 0, allege: 3 },
      { id: 'course', label: 'Magnésium', phrase: 'le carter en magnésium', effet: 'Des parois nervurées plus fines allègent le bas moteur.', prix: 190, puissance: 0, allege: 5 },
    ],
  },
  couvercle: {
    id: 'couvercle',
    label: 'Capots et tôles',
    niveaux: [{ id: 'leger', label: 'Paroi fine', phrase: 'la version à paroi fine', effet: 'Une coque plus légère réduit la masse du véhicule.', prix: 60, puissance: 0, allege: 1 }],
  },
  rotation: {
    id: 'rotation',
    label: 'Accessoires',
    niveaux: [{ id: 'leger', label: 'Kit allégé', phrase: 'le kit de rotation allégé', effet: 'Moins de masse sur les accessoires entraînés par la courroie.', prix: 80, puissance: 0, allege: 1 }],
  },
  lubrification: {
    id: 'lubrification',
    label: 'Circuit d’huile',
    niveaux: [{ id: 'sport', label: 'Débit optimisé', phrase: 'le kit de lubrification', effet: 'Filtre et pompe à huile réduisent les pertes par frottement.', prix: 115, puissance: 2 }],
  },
  faisceau: {
    id: 'faisceau',
    label: 'Faisceau',
    niveaux: [{ id: 'sport', label: 'Haute tension', phrase: 'le faisceau haute tension', effet: 'Fils et bougies assurent un allumage plus régulier à haut régime.', prix: 95, puissance: 2 }],
  },
  filtre: {
    id: 'filtre',
    label: 'Filtre à air',
    niveaux: [{ id: 'sport', label: 'Haut débit', phrase: 'l’élément haut débit', effet: 'Un élément en coton huilé : l’air passe sans forcer.', prix: 70, puissance: 2 }],
  },
  admission: {
    id: 'admission',
    label: 'Admission',
    niveaux: [
      { id: 'sport', label: 'Conduits polis', phrase: 'les conduits polis', effet: 'Passages ébavurés et polis : l’air entre sans traîner.', prix: 110, puissance: 2 },
      { id: 'course', label: 'Gros diamètre', phrase: 'le gros diamètre', effet: 'Tout est agrandi et accordé pour les hauts régimes.', prix: 220, puissance: 3 },
    ],
  },
  carburation: {
    id: 'carburation',
    label: 'Carburateur',
    niveaux: [
      { id: 'sport', label: 'Réglage fin', phrase: 'le réglage fin', effet: 'Cuve, aiguille et richesse réglées aux petits oignons.', prix: 120, puissance: 2 },
      { id: 'course', label: 'Venturi alésé', phrase: 'le venturi alésé', effet: 'Le carbu alésé et regiclé : il avale plus d’air.', prix: 240, puissance: 4 },
    ],
  },
  culasses: {
    id: 'culasses',
    label: 'Culasses',
    niveaux: [
      { id: 'sport', label: 'Sièges repris', phrase: 'les sièges repris', effet: 'Conduits polis, sièges de soupape retaillés.', prix: 150, puissance: 2 },
      { id: 'course', label: 'Grosses soupapes', phrase: 'les grosses soupapes', effet: 'Soupapes plus grandes, ressorts renforcés : ça respire en haut.', prix: 300, puissance: 4 },
    ],
  },
  echappement: {
    id: 'echappement',
    label: 'Collecteurs d’échappement',
    niveaux: [
      { id: 'sport', label: 'Brides lissées', phrase: 'les brides lissées', effet: 'Raccords alignés et lissés : les gaz sortent mieux.', prix: 130, puissance: 2 },
      { id: 'course', label: 'Tubes accordés', phrase: 'les tubes accordés', effet: 'Des tubes de même longueur : chaque cylindre se vide mieux.', prix: 260, puissance: 3 },
    ],
  },
  allumage: {
    id: 'allumage',
    label: 'Allumage',
    niveaux: [{ id: 'sport', label: 'Étincelle chaude', phrase: 'l’étincelle chaude', effet: 'Bobine renforcée, fils neufs : l’étincelle claque plus fort.', prix: 90, puissance: 2 }],
  },
  injection: {
    id: 'injection',
    label: 'Injection',
    niveaux: [{ id: 'sport', label: 'Gros débit', phrase: 'l’injection gros débit', effet: 'Pompe et injecteurs renforcés : le gazole arrive plus vite et plus fin.', prix: 130, puissance: 2 }],
  },
  suralimentation: {
    id: 'suralimentation',
    label: 'Turbo et échangeur',
    niveaux: [{ id: 'sport', label: 'Gros volume', phrase: 'la version gros volume', effet: 'Plus d’air poussé, et de l’air plus frais, dans les cylindres.', prix: 140, puissance: 2 }],
  },
});

/** Clé du build : parts.moteur_<pièce>_niveau. */
export const cleNiveau = (piece: string): string => `${cleMoteur(piece)}_niveau`;

/** Article de la boutique d'un niveau : un seul pour cette sorte de pièce, sur tous les moteurs. */
export const articleNiveau = (genre: GenreOptimisation, niveau: NiveauId): string => `piece-moteur-optimisation-${genre}-${niveau}`;

/** Niveaux d'une pièce au-dessus de l'origine ; vide : elle ne s'optimise pas. */
export function niveauxDe(piece: Pick<MoteurPiece, 'optimisation'>): readonly NiveauOptimisation[] {
  return piece.optimisation ? (OPTIMISATIONS[piece.optimisation]?.niveaux ?? []) : [];
}

/** Niveau posé sur une pièce ; `null` : l'origine (rien d'écrit, valeur inconnue, ou pièce qui ne s'optimise pas). */
export function resolveNiveau(piece: Pick<MoteurPiece, 'id' | 'optimisation'>, build: Pick<Build, 'parts'> | undefined): NiveauOptimisation | null {
  const wanted = build?.parts?.[cleNiveau(piece.id)];
  if (wanted === undefined) return null;
  return niveauxDe(piece).find((niveau) => niveau.id === wanted) ?? null;
}

/** Ce que le build gagne sur ce moteur, en pour cent, et le plus qu'il pourrait gagner. */
export function optimisationMoteur(famille: Pick<MoteurFamille, 'pieces'>, build: Pick<Build, 'parts'> | undefined): { pourcent: number; max: number; allege: number } {
  let allege = 0;
  let pourcent = 0;
  let max = 0;
  for (const piece of famille.pieces) {
    const niveau = resolveNiveau(piece, build);
    pourcent += niveau?.puissance ?? 0;
    allege += niveau?.allege ?? 0;
    max += Math.max(0, ...niveauxDe(piece).map((niveau) => niveau.puissance));
  }
  return { pourcent, max, allege };
}

/**
 * Coefficient de puissance des pièces optimisées du moteur de ce véhicule (1 : rien d'optimisé, ou un
 * moteur sans modèle sur l'établi). Lu par computePrep, multiplié à celui de la préparation.
 */
export function coefficientPieces(engine: Pick<EngineSpec, 'model'> | undefined, build: Pick<Build, 'parts'> | undefined): number {
  const famille = engine?.model ? familleById(engine.model) : undefined;
  if (!famille || !build?.parts) return 1;
  return 1 + optimisationMoteur(famille, build).pourcent / 100;
}
