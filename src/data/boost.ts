// Booster (demande du commanditaire, 1er janvier 2027 : « qu'on puisse booster les véhicules jusqu'à ce qu'ils
// puissent arriver aussi vite que le concept. Ainsi chaque véhicule a sa chance »). Cinq niveaux, le même
// achat pour tous les véhicules. Chaque niveau comble un cinquième de l'écart, en proportion, entre le véhicule de série et la
// cible : rapport poids/puissance, pointe, tenue de route, boîte. Au dernier, il est à hauteur de la cible ;
// ce qu'il fait déjà mieux qu'elle, il le garde. Aucun véhicule n'est nommé : la cible est vérifiée face au
// plus rapide du catalogue par tests/unit/boost.test.ts.

import type { BoiteSpec } from './boites.ts';
import type { Build } from './vehicleTypes.ts';

/** Ce que vaut le véhicule le plus rapide du catalogue, de série. */
export const CIBLE = {
  /** Chevaux par kilo. */
  chParKg: 0.384,
  topKmh: 300,
  grip: 9.5,
  dureePassage: 0.09,
  souplesse: 0.5,
  /** Ce que sa préparation complète (fiche et établi) multiplie : au dernier niveau, celle des autres vaut autant. */
  preparation: 1.32,
} as const;

/** Poste du build : `parts.boost` = « n1 » à « n5 » ; absent, le véhicule de série. */
export const POSTE_BOOST = 'boost';
export const NIVEAUX_BOOST = [
  { id: 'n1', label: 'Niveau 1', nom: 'Réveil', hint: 'Le moteur respire enfin', prix: 100 },
  { id: 'n2', label: 'Niveau 2', nom: 'Sport', hint: 'Moteur gonflé, boîte allongée', prix: 200 },
  { id: 'n3', label: 'Niveau 3', nom: 'Piste', hint: 'Châssis raidi, gros freinage', prix: 350 },
  { id: 'n4', label: 'Niveau 4', nom: 'Course', hint: 'Moteur de course, boîte rapide', prix: 550 },
  { id: 'n5', label: 'Niveau 5', nom: 'Légende', hint: 'À hauteur du plus rapide du garage', prix: 800 },
] as const;

/** Niveau monté, de 0 (série) à 5 ; une valeur inconnue vaut la série. */
export function niveauBoost(build: Pick<Partial<Build>, 'parts'> | undefined): number {
  return NIVEAUX_BOOST.findIndex((niveau) => niveau.id === build?.parts?.[POSTE_BOOST]) + 1;
}

/** Part de l'écart comblée, de 0 à 1. */
export const partBoost = (build: Pick<Partial<Build>, 'parts'> | undefined): number => niveauBoost(build) / NIVEAUX_BOOST.length;

/** Le build réduit à son niveau, sans fiche ni pièces : ce que les rivaux suivent, pour que la course reste une course. */
export const seulBoost = (build: Pick<Partial<Build>, 'parts'> | undefined) => (niveauBoost(build) > 0 ? { parts: { [POSTE_BOOST]: build!.parts![POSTE_BOOST]! } } : undefined);

/** Une valeur menée vers la cible, en proportion ; déjà au-delà, elle ne bouge pas. */
export const versCible = (serie: number, cible: number, part: number): number => (serie >= cible ? serie : serie * (cible / serie) ** part);

/** La boîte allongée de `allonge`, qui passe ses rapports plus vite. */
export function boiteBoostee(boite: BoiteSpec, allonge: number, part: number): BoiteSpec {
  if (part === 0) return boite;
  return {
    ...boite,
    kmhPar1000: boite.kmhPar1000.map((v) => v * allonge),
    dureePassage: boite.dureePassage + (Math.min(boite.dureePassage, CIBLE.dureePassage) - boite.dureePassage) * part,
    souplesse: boite.souplesse + (Math.max(boite.souplesse, CIBLE.souplesse) - boite.souplesse) * part,
  };
}
