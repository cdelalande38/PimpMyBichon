// Climats des cartes (route.json, « climat ») : ce qu'un pays sec ou une montagne brumeuse change aux moments
// de src/data/moments.ts. Une carte choisit un climat par son nom, aucune n'est citée ici ; sans climat, rien ne
// change. Par temps couvert, le ciel reste celui du moment : seules les matières et la brume suivent le climat.

import type { Weather } from '../drive/contrat.ts';
import type { Look, Moment } from './moments.ts';

export type ClimatId = 'aride' | 'brumeux' | 'encaisse' | 'forestier' | 'cretes' | 'hivernal' | 'austral' | 'tropical' | 'montagnard' | 'port';

type Bloc = 'ciel' | 'astre' | 'ambiance' | 'reflet' | 'brouillard' | 'brume' | 'lointain' | 'matieres';
type Retouche = { [K in Bloc]?: Partial<Look[K]> };

export interface Climat {
  /** Sol nu : sable, roche rouge et plantes grises au lieu d'herbe (définition PMB_ARIDE des nuanceurs). */
  aride?: true;
  /** Forêt d'automne : feuillages d'or, d'orange et de rouge entre les pins (définition PMB_AUTOMNE des nuanceurs). */
  automne?: true;
  /** Arbres sans feuilles, blancs quand il neige (définition PMB_HIVER des nuanceurs). */
  hiver?: true;
  /** Côte de grès : falaises ocre en bancs, sable doré au ras de la mer, herbe rase et sèche (définition PMB_GRES des nuanceurs). */
  gres?: true;
  /** Plateau de montagne : prés fauchés, grèves, falaises et neige des crêtes, eau des lacs en miroir (définition PMB_MONTAGNE des nuanceurs). */
  montagne?: true;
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
  // Plateau de moyenne montagne entre des sommets de plus de 2 000 m : air clair, prés d'un vert franc ou fauchés, nappe
  // blanche dans les creux au lever du jour, neige bleutée sur les crêtes la nuit.
  montagnard: {
    montagne: true,
    creux: 9,
    retouches: {
      nuit: {
        ciel: { zenith: '#050b20', milieu: '#101f45', horizon: '#2e4474', lueur: '#3a4a72' },
        astre: { couleur: '#bccdf4', intensite: 1.7 },
        ambiance: { ciel: '#7a93cc', sol: '#3b4038' },
        reflet: { horizon: '#2a4270', zenith: '#091430' },
        brouillard: { couleur: '#152038' },
        brume: { couleur: '#3f5174', densite: 0.02 },
        lointain: { voile: '#31456f' },
        matieres: { arbre: '#1f3328', terrain: '#27321f', lointain: '#0d1626' },
      },
      jour: {
        ciel: { zenith: '#2a63b4', milieu: '#7db4e2', horizon: '#dde9f0', nuages: 0.4 },
        astre: { couleur: '#fff0d8' },
        brouillard: { couleur: '#a9bccb', densite: 0.62 },
        brume: { couleur: '#dbe5ea', densite: 0.0022 },
        lointain: { voile: '#9db8d2', voileForce: 0.85, voileMin: 0.3 },
        matieres: { arbre: '#35502c', terrain: '#66783a', accotement: '#77725c', lointain: '#3a5236' },
      },
      aurore: {
        brume: { couleur: '#ffd2b4', densite: 0.034 },
        matieres: { arbre: '#35502c', terrain: '#5e6e37', accotement: '#77725c', lointain: '#3f5338' },
      },
    },
  },
  // Côte du grand sud : l'astre au-dessus de l'océan, une mer bleu-vert, des collines d'eucalyptus gris-vert ; le soir, tout est orange.
  austral: {
    gres: true,
    creux: 14,
    retouches: {
      nuit: {
        ciel: { milieu: '#0c1a38', horizon: '#33507f' },
        astre: { direction: [-0.42, 0.34, 0.84], couleur: '#b9cdf2', intensite: 1.8 },
        ambiance: { ciel: '#7c9bd4', sol: '#4a4a60', intensite: 1.75 },
        reflet: { horizon: '#2c4a78', zenith: '#0a1730' },
        brouillard: { couleur: '#15233f' },
        brume: { couleur: '#3f5578', densite: 0.007 },
        lointain: { voile: '#35507f', voileForce: 0.5, voileMin: 0.12 },
        matieres: { terrain: '#34362a', accotement: '#33312a', arbre: '#42524c', chaussee: '#3b3b3d', lointain: '#111a24', eau: '#02070c' },
      },
      jour: {
        ciel: { zenith: '#1c5fae', milieu: '#4fa3df', horizon: '#dfeaf0', lueur: '#ffe2b8', lueurDirection: [-0.4, 0, 0.9], nuages: 0.4 },
        astre: { direction: [-0.42, 0.56, 0.71], couleur: '#ffe9c8', intensite: 4.7 },
        ambiance: { ciel: '#a9cdf5', sol: '#9a8568', intensite: 1.65 },
        reflet: { horizon: '#a9cfe2', zenith: '#2f7fbe' },
        brouillard: { couleur: '#a9c4d6' },
        brume: { couleur: '#dfe9ec', densite: 0.0014 },
        lointain: { voile: '#a3c1d6', voileForce: 0.88, voileMin: 0.3 },
        matieres: { terrain: '#74745a', accotement: '#8f8064', arbre: '#869a80', chaussee: '#74726f', lointain: '#62704e', eau: '#0a3f55' },
      },
      aurore: {
        ciel: { zenith: '#2b3f84', milieu: '#c2697c', horizon: '#ff9a4a', lueur: '#ff7a2e', lueurDirection: [-0.72, 0, 0.69], nuages: 0.55, teinteNuages: '#ffb27a' },
        astre: { direction: [-0.71, 0.17, 0.68], couleur: '#ff9d55', intensite: 4.6, teinteCiel: '#ffb066' },
        ambiance: { ciel: '#a48fc4', sol: '#b07a55', intensite: 1.55 },
        reflet: { horizon: '#f08c50', zenith: '#5a5c9a' },
        brouillard: { couleur: '#cf9384' },
        brume: { couleur: '#ffb488', densite: 0.0022 },
        lointain: { voile: '#b9849a', voileForce: 0.85, voileMin: 0.3 },
        matieres: { terrain: '#736a52', accotement: '#8f7c60', arbre: '#7c8568', chaussee: '#726d69', lointain: '#5f6246', eau: '#0b3038' },
      },
    },
  },
  // Île barrière des tropiques : soleil haut et blanc, eau turquoise ; la nuit, un air humide et un ciel magenta au couchant.
  tropical: {
    creux: 3,
    retouches: {
      nuit: {
        ciel: { zenith: '#0a0628', milieu: '#2b0f56', horizon: '#8a2f8c', lueur: '#ff3f8e', lueurDirection: [-0.92, 0, -0.39] },
        astre: { couleur: '#c6b2f2', intensite: 1, teinteCiel: '#ffe3ee' },
        ambiance: { ciel: '#8a7cd8', sol: '#5c3560', intensite: 1.4 },
        reflet: { horizon: '#7a3488', zenith: '#120a34' },
        brouillard: { couleur: '#2f1748' },
        brume: { couleur: '#6a3a72', densite: 0.009 },
        lointain: { voile: '#74357c', voileForce: 0.55, voileMin: 0.16 },
        matieres: { terrain: '#3a3b2c', accotement: '#44434c', arbre: '#34503c', chaussee: '#33323a', eau: '#06222e' },
      },
      jour: {
        ciel: { zenith: '#1466bd', milieu: '#4bb1ea', horizon: '#d9f2f4', lueur: '#fff0d2', lueurDirection: [0.83, 0, 0.56], nuages: 0.42 },
        astre: { direction: [0.56, 0.69, 0.46], couleur: '#fff0d6', intensite: 4.9, teinteCiel: '#fff3d8' },
        ambiance: { ciel: '#b4dcff', sol: '#b7a18c', intensite: 2.1 },
        reflet: { horizon: '#c5ecf2', zenith: '#2f8fd2' },
        brouillard: { couleur: '#b5dbe8' },
        brume: { couleur: '#e6f4f2', densite: 0.0012 },
        lointain: { voile: '#a9d6e6', voileForce: 0.88, voileMin: 0.3 },
        matieres: { terrain: '#64783f', accotement: '#96836c', arbre: '#3f7036', chaussee: '#6b6a6d', eau: '#0b7486' },
      },
      aurore: {
        ciel: { zenith: '#2c3d92', milieu: '#c46aa8', horizon: '#ff9a6a', lueur: '#ff7f4a' },
        ambiance: { ciel: '#b79ae0', sol: '#c08072', intensite: 1.6 },
        brouillard: { couleur: '#dd9a98' },
        lointain: { voile: '#c98aa0' },
        matieres: { terrain: '#64703f', accotement: '#96836c', chaussee: '#6b6769', eau: '#0a4a58' },
      },
    },
  },
  // Port de commerce : la nuit, le sodium et les projecteurs teintent une brume légère au ras de l'eau ; le jour, un ciel lavé et une mer verte.
  port: {
    creux: 5,
    retouches: {
      nuit: {
        ciel: { zenith: '#030818', milieu: '#09182f', horizon: '#263c4a', lueur: '#6b4a10' },
        ambiance: { ciel: '#7f8fc0', sol: '#6a5648', intensite: 1.25 },
        reflet: { horizon: '#453d3c', zenith: '#081024' },
        brouillard: { couleur: '#1c2430' },
        brume: { couleur: '#6b5a48', densite: 0.007 },
        lointain: { voile: '#333c49', voileForce: 0.55, voileMin: 0.1 },
        matieres: { eau: '#02060b', lointain: '#12131c' },
      },
      jour: {
        ciel: { zenith: '#2163ae', milieu: '#62a8dc', horizon: '#e4edf2', nuages: 0.35 },
        astre: { couleur: '#ffeccf', intensite: 4.5 },
        ambiance: { ciel: '#b4d0f2', sol: '#a39c90', intensite: 1.7 },
        brouillard: { couleur: '#b3c7d4' },
        brume: { couleur: '#e2eaee', densite: 0.0012 },
        lointain: { voile: '#aec6d6', voileForce: 0.85, voileMin: 0.25 },
        matieres: { eau: '#0c3a44', lointain: '#6c7672' },
      },
      aurore: {
        brume: { couleur: '#ffbf9a', densite: 0.003 },
        matieres: { eau: '#0e2f3a', lointain: '#6c6a68' },
      },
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
