// Climats des cartes (route.json, « climat ») : ce qu'un pays sec ou une montagne brumeuse change aux moments
// de src/data/moments.ts. Une carte choisit un climat par son nom, aucune n'est citée ici ; sans climat, rien ne
// change. Par temps couvert, le ciel reste celui du moment : seules les matières et la brume suivent le climat.

import type { Weather } from '../drive/contrat.ts';
import type { Look, Moment } from './moments.ts';

export type ClimatId = 'aride' | 'brumeux' | 'encaisse' | 'forestier' | 'cretes' | 'hivernal';

type Bloc = 'ciel' | 'astre' | 'ambiance' | 'reflet' | 'brouillard' | 'brume' | 'lointain' | 'matieres';
type Retouche = { [K in Bloc]?: Partial<Look[K]> };

export interface Climat {
  /** Sol nu : sable, roche rouge et plantes grises au lieu d'herbe (définition PMB_ARIDE des nuanceurs). */
  aride?: true;
  /** Forêt d'automne : feuillages d'or, d'orange et de rouge entre les pins (définition PMB_AUTOMNE des nuanceurs). */
  automne?: true;
  /** Arbres sans feuilles, blancs quand il neige (définition PMB_HIVER des nuanceurs). */
  hiver?: true;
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
  // Rue au pied d'immeubles hauts : presque toujours à l'ombre, de jour elle s'éclaire du ciel et des façades d'en face.
  encaisse: {
    retouches: {
      jour: { ambiance: { ciel: '#ccd6e6', sol: '#a89c8e', intensite: 3 } },
      aurore: { ambiance: { ciel: '#b9b6ea', sol: '#b98b80', intensite: 2 } },
    },
  },
  // Grande forêt de moyenne montagne : sapins sombres, prés gras, un voile bleu-vert et une nappe basse au fond des vallons.
  forestier: {
    creux: 7,
    retouches: {
      nuit: { brouillard: { couleur: '#16203a' }, brume: { couleur: '#47587c', densite: 0.034 }, matieres: { arbre: '#1d322b', terrain: '#1c2a1e', lointain: '#0d1720' } },
      jour: {
        brouillard: { couleur: '#9fb4bf', densite: 0.6 }, brume: { couleur: '#d3dcd8', densite: 0.006 }, lointain: { voile: '#9db6c0', voileForce: 0.85, voileMin: 0.42 },
        matieres: { arbre: '#2a4a2e', terrain: '#4e6334', lointain: '#2c4f3c' },
      },
      aurore: { brume: { couleur: '#ffc3a2', densite: 0.02 }, matieres: { arbre: '#2a4a2e', terrain: '#465a2f', lointain: '#33523a' } },
    },
  },
  // Crêtes en fin d'après-midi d'automne : soleil bas et doré, brume couchée dans les vallées, montagnes en plans bleus.
  cretes: {
    automne: true,
    creux: 16,
    retouches: {
      nuit: {
        ciel: { milieu: '#101a3c', horizon: '#3f4c80' },
        brouillard: { couleur: '#1a2443' },
        brume: { couleur: '#33426a', densite: 0.012 },
        lointain: { voile: '#3d5086', voileForce: 0.6, voileMin: 0.14 },
        matieres: { arbre: '#3a352b', terrain: '#2c2a1f', chaussee: '#3a3835', lointain: '#10162a' },
      },
      jour: {
        ciel: { zenith: '#2a5ea6', milieu: '#86b3d8', horizon: '#ffd9a6', lueur: '#ffb25e', nuages: 0.5 },
        astre: { direction: [0.8, 0.3, 0.52], couleur: '#ffc88a', intensite: 4.7, teinteCiel: '#ffd894' },
        ambiance: { ciel: '#b4c6ea', sol: '#a08c72', intensite: 2.1 },
        brouillard: { couleur: '#8496ae' },
        brume: { couleur: '#e6d2bc', densite: 0.0035 },
        lointain: { voile: '#93add2', voileForce: 0.92, voileMin: 0.5 },
        matieres: { arbre: '#6f6a3c', terrain: '#6b6440', chaussee: '#8d8980', accotement: '#857c6c', lointain: '#75704c' },
      },
      aurore: {
        brume: { couleur: '#e8b094', densite: 0.007 },
        lointain: { voile: '#a98fb4', voileForce: 0.85 },
        matieres: { arbre: '#6f6a3c', terrain: '#6b6440', chaussee: '#8b8478', accotement: '#857c6c', lointain: '#75704c' },
      },
    },
  },
  // Ville du nord en hiver : arbres nus, sol terne, soleil pâle.
  hivernal: {
    hiver: true,
    retouches: {
      nuit: { matieres: { terrain: '#24271f', accotement: '#262a22' } },
      jour: {
        ciel: { zenith: '#3f74b0', milieu: '#8db8dc', horizon: '#e9e6df', nuages: 0.5 },
        astre: { couleur: '#ffe6c4', intensite: 3.9 },
        brume: { couleur: '#dfe5ec' },
        matieres: { terrain: '#6a6647', accotement: '#6c6a50', lointain: '#6f7465' },
      },
      aurore: { matieres: { terrain: '#6a6647', accotement: '#6c6a50', lointain: '#6f7465' } },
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
