// La voix du moteur (§ 9) : ce que sa préparation change au son. Chaque pièce montée apporte sa part
// (données ci-dessous) ; le lecteur (src/audio/engine/lecteur.ts) les applique aux vraies prises du
// moteur : rien n'est synthétisé. Aucun véhicule n'est nommé : tout se lit dans le build et la fiche
// du moteur.

import { ligneDe } from './echappement.ts';
import { cleMoteur, familleById } from './moteurs.ts';
import { resolveNiveau } from './optimisation.ts';
import type { Build, EngineSpec } from './vehicleTypes.ts';

export interface VoixMoteur {
  /** Ce que l'échappement laisse passer, de 0 (étouffé) à 1 (sans silencieux). */
  ouverture: number;
  /** Rauque : saturation ajoutée à celle de la ligne, de 0 à 1,2. */
  grain: number;
  /** Taille du moteur entendue : 1 d'origine ; au-dessus, mêmes tours, résonances plus graves (1,2 au plus). */
  grosseur: number;
  /** Ralenti qui galope (soupapes et arbre à cames travaillés), de 0 à 1. */
  cames: number;
  /** Grondement d'admission à l'accélération, de 0 à 1. */
  souffle: number;
  /** Turbo : sifflement, et décharge au lever de pied quand il est poussé, de 0 à 1 ; nul sans turbo. */
  turbo: number;
  /** Pétarades au lever de pied et aux passages de rapport, de 0 à 1. */
  petarades: number;
}

/** Moteur d'usine, ligne d'origine. */
export const VOIX_ORIGINE: Readonly<VoixMoteur> = Object.freeze({ ouverture: 0.3, grain: 0.25, grosseur: 1, cames: 0, souffle: 0, turbo: 0, petarades: 0 });

const MAXIMUM: Readonly<VoixMoteur> = { ouverture: 1, grain: 1.2, grosseur: 1.2, cames: 1, souffle: 1, turbo: 1, petarades: 1 };

type Apport = Partial<VoixMoteur>;

/** Apport de la ligne d'échappement (le reste de son caractère : src/data/echappement.ts). */
const LIGNES: Readonly<Record<string, Apport>> = {
  feutree: { ouverture: -0.18, grain: -0.2 },
  sport: { ouverture: 0.3, grosseur: 0.03, petarades: 0.3 },
  libre: { ouverture: 0.65, grosseur: 0.06, petarades: 0.8 },
};

/** Apport des pièces optimisées, par genre et niveau (src/data/optimisation.ts). */
const PIECES: Readonly<Record<string, Readonly<Record<string, Apport>>>> = {
  echappement: { sport: { ouverture: 0.05, grain: 0.1 }, course: { ouverture: 0.12, grain: 0.25, petarades: 0.15 } },
  culasses: { sport: { cames: 0.45, grain: 0.05 }, course: { cames: 1, grain: 0.15, ouverture: 0.04 } },
  cylindree: { sport: { grosseur: 0.03, grain: 0.1 }, course: { grosseur: 0.08, grain: 0.15 } },
  filtre: { sport: { souffle: 0.3 } },
  admission: { sport: { souffle: 0.15 }, course: { souffle: 0.35 } },
  carburation: { sport: { souffle: 0.1 }, course: { souffle: 0.3, petarades: 0.1 } },
  allumage: { sport: { grain: 0.08 } },
  injection: { sport: { grain: 0.1, turbo: 0.05 } },
  suralimentation: { sport: { turbo: 0.4 } },
};

/** Apport des postes de la fiche de préparation et des filtres (`Build.parts`), par option. */
const POSTES: Readonly<Record<string, Readonly<Record<string, Apport>>>> = {
  reprog: { stage1: { turbo: 0.15, petarades: 0.15 }, stage2: { turbo: 0.3, petarades: 0.35, grain: 0.1 }, stage3: { turbo: 0.5, petarades: 0.55, grain: 0.2 } },
  carbu: { gicleurs: { souffle: 0.1 }, 'gros-carbu': { souffle: 0.25, petarades: 0.1 }, 'double-carbu': { souffle: 0.4, petarades: 0.2, cames: 0.25 } },
  [cleMoteur('filtres')]: { coniques: { souffle: 0.3 }, cornets: { souffle: 0.55 } },
};

/** Turbo d'usine : on l'entend à peine. */
const TURBO_ORIGINE = 0.2;

/** Voix du moteur de ce véhicule, tel qu'il est préparé. */
export function voixMoteur(engine: Pick<EngineSpec, 'model' | 'boost'> | undefined, build: Pick<Build, 'parts'> | undefined): VoixMoteur {
  const voix: VoixMoteur = { ...VOIX_ORIGINE };
  const ajouter = (apport: Apport | undefined) => {
    for (const cle of Object.keys(apport ?? {}) as (keyof VoixMoteur)[]) voix[cle] += apport![cle] ?? 0;
  };
  ajouter(LIGNES[ligneDe(build).id]);
  for (const [poste, options] of Object.entries(POSTES)) ajouter(options[String(build?.parts?.[poste])]);
  for (const piece of (engine?.model ? familleById(engine.model) : undefined)?.pieces ?? []) {
    ajouter(PIECES[piece.optimisation ?? '']?.[resolveNiveau(piece, build)?.id ?? '']);
  }
  voix.turbo = engine?.boost === 'turbo' ? voix.turbo + TURBO_ORIGINE : 0;
  for (const cle of Object.keys(voix) as (keyof VoixMoteur)[]) voix[cle] = Math.min(MAXIMUM[cle], Math.max(cle === 'grosseur' ? 1 : 0, voix[cle]));
  return voix;
}
