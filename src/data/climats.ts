// Climats des cartes (route.json, « climat ») : ce qu'un pays sec ou une montagne brumeuse change aux moments
// de src/data/moments.ts. Une carte choisit un climat par son nom, aucune n'est citée ici ; sans climat, rien ne
// change. Par temps couvert, le ciel reste celui du moment : seules les matières et la brume suivent le climat.

import type { Weather } from '../drive/contrat.ts';
import type { Look, Moment } from './moments.ts';

export type ClimatId = 'aride' | 'brumeux';

type Bloc = 'ciel' | 'astre' | 'ambiance' | 'reflet' | 'brouillard' | 'brume' | 'lointain' | 'matieres';
type Retouche = { [K in Bloc]?: Partial<Look[K]> };

export interface Climat {
  /** Sol nu : sable, roche rouge et plantes grises au lieu d'herbe (définition PMB_ARIDE des nuanceurs). */
  aride?: true;
  /** Profondeur sous la route où se couche la brume, en mètres (6 par défaut). */
  creux?: number;
  retouches: Partial<Record<Moment, Retouche>>;
}

const SABLE: Look['matieres'] = { terrain: '#a48868', accotement: '#9a8064', arbre: '#6f7048', lointain: '#a88163', chaussee: '#67635f', voie: '#8a7257' };

export const CLIMATS: Readonly<Record<ClimatId, Climat>> = {
  aride: {
    aride: true,
    retouches: {
      nuit: {
        ciel: { zenith: '#0a0524', milieu: '#2a1450', horizon: '#7d3f78', lueur: '#a04a3c' },
        astre: { couleur: '#c9b4f0', teinteCiel: '#ffe6d0' },
        ambiance: { ciel: '#8f7ccc', sol: '#5b3a44', intensite: 1.3 },
        reflet: { horizon: '#6a3d78', zenith: '#10082c' },
        brouillard: { couleur: '#2b1a40' },
        brume: { couleur: '#4d3458', densite: 0.004 },
        lointain: { voile: '#6b3a72', voileForce: 0.5, voileMin: 0.14 },
        matieres: { terrain: '#5c4433', accotement: '#54402f', arbre: '#3a3b28', lointain: '#1a0f22' },
      },
      jour: {
        ciel: { zenith: '#1a55a8', milieu: '#5aa2dc', horizon: '#ffdcae', nuages: 0.25 },
        astre: { couleur: '#ffd49a', intensite: 4.9 },
        ambiance: { ciel: '#a9c4ee', sol: '#b98a63', intensite: 1.5 },
        reflet: { horizon: '#ffdfb5' },
        brouillard: { couleur: '#dcbd9c' },
        brume: { couleur: '#ffd8a6', densite: 0.0012 },
        lointain: { voile: '#d3b6a4', voileForce: 0.9, voileMin: 0.24 },
        matieres: SABLE,
      },
      aurore: {
        ciel: { zenith: '#33367e', milieu: '#a5609a', horizon: '#ff8f55' },
        ambiance: { sol: '#c07a60' },
        brouillard: { couleur: '#d99a80' },
        lointain: { voile: '#c08088' },
        matieres: SABLE,
      },
    },
  },
  brumeux: {
    creux: 4.5,
    retouches: {
      nuit: { brouillard: { couleur: '#18233f' }, brume: { couleur: '#4b5b80', densite: 0.05 }, matieres: { arbre: '#1f3430', terrain: '#1d2a20' } },
      jour: { brume: { couleur: '#d5dde4', densite: 0.03 }, lointain: { voile: '#cfd9e2', voileForce: 0.95, voileMin: 0.42 }, matieres: { arbre: '#27452f', terrain: '#4a5c38', lointain: '#46654c' } },
      aurore: { brume: { couleur: '#ffc3a2', densite: 0.035 }, matieres: { arbre: '#27452f', terrain: '#4a5c38', lointain: '#46654c' } },
    },
  },
};

/** Le moment `look` sous un climat ; le même objet sans climat. */
export function lookDuClimat(look: Look, moment: Moment, meteo: Weather, climat: ClimatId | undefined): Look {
  const r = climat ? CLIMATS[climat].retouches[moment] : undefined;
  if (!r) return look;
  const degage = moment === 'nuit' || meteo === 'sec';
  const pose = <K extends Bloc>(k: K): Look[K] => ((degage || k === 'matieres' || k === 'brume') && r[k] ? { ...look[k], ...r[k] } : look[k]);
  return {
    ...look, ciel: pose('ciel'), astre: pose('astre'), ambiance: pose('ambiance'), reflet: pose('reflet'),
    brouillard: pose('brouillard'), brume: pose('brume'), lointain: pose('lointain'), matieres: pose('matieres'),
  };
}
