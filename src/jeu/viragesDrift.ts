// Les virages notés du format « Drift » (25 décembre 2026) : les zones payées (src/jeu/drift.ts) deviennent des virages
// numérotés dans l'ordre du parcours, et chacun reçoit une note à sa sortie. La note juge le geste, jamais les points : la
// part du virage passée en glisse payée, et l'angle tenu pendant ce temps (seuils : `NOTES_DRIFT`, src/data/drift.ts).
// Un cœur pur, sans allocation, avancé juste après le score par le suivi de la course (src/drive/course.ts) : il lit le
// score sans jamais y écrire. Tout se compte en mètres depuis la ligne de départ : une boucle n'a pas de couture.

import { NOTES_DRIFT, POINTS_DRIFT } from '../data/drift.ts';
import type { Rail } from '../drive/contrat.ts';
import { createPose } from '../drive/rail.ts';
import type { BilanVirage, ManqueVirage, NoteVirage } from './contrat.ts';
import type { EtatDrift, ZonesDrift } from './drift.ts';

export interface VirageDrift {
  /** Entrée et sortie, en mètres depuis la ligne de départ. */
  readonly debut: number;
  readonly fin: number;
  /** Ses mètres qui paient : moins que de l'entrée à la sortie quand il réunit deux zones. */
  readonly longueur: number;
  /** +1 à gauche, −1 à droite. */
  readonly sens: 1 | -1;
  /** Sa note, une fois passé. */
  note: NoteVirage | null;
  /** Mètres passés en glisse payée, et leur somme pondérée par l'angle de la caisse (rad·m). */
  paye: number;
  angle: number;
  /** Où la glisse payée a commencé et fini (m depuis la ligne). */
  premier: number;
  dernier: number;
  /** Mètres en travers du bon côté qui n'ont rien payé, les pneus cuits. */
  cuit: number;
  /** Un drift y a été perdu contre le bord. */
  perdu: boolean;
}

/** Ce que le véhicule sait tenir : une moto, ou une voiture selon ses roues motrices. */
export type FamilleDrift = keyof typeof NOTES_DRIFT.familles;

export interface ViragesDrift {
  readonly liste: readonly VirageDrift[];
  readonly famille: FamilleDrift;
  /** Le virage où l'on est, ou le prochain ; la longueur de la liste une fois le dernier passé. */
  ici: number;
  /** Dernière distance vue (m depuis la ligne). */
  avant: number;
}

/**
 * Les virages à drifter d'un parcours qui part de l'abscisse `at` et court `longueur` m : une zone payée par virage, coupée
 * là où la courbe change de sens (les deux sens d'un S font deux virages) ; deux zones du même côté que moins de
 * `NOTES_DRIFT.trou` m séparent n'en font qu'un, c'est la même courbe pour qui conduit. Une fois, au départ.
 */
export function trouverViragesDrift(rail: Rail, zones: ZonesDrift, at: number, longueur: number, famille: FamilleDrift): ViragesDrift {
  const { pas, marge, rayonMax } = POINTS_DRIFT.zone;
  const pose = createPose();
  const n = zones.length;
  const sensEn = (s: number) => {
    const k = rail.poseAt(rail.loop ? (s + rail.length) % rail.length : s, pose).curvature;
    return Math.abs(k) * rayonMax >= 1 ? Math.sign(k) : 0;
  };
  // Là où les deux côtés paient, la courbe la plus proche décide.
  const coteDe = (i: number): number => {
    const z = zones[i]!;
    if (z !== 3) return z === 2 ? -1 : z;
    for (let d = 0; d <= marge; d += 1) {
      const proche = sensEn((i + 0.5) * pas + d) || sensEn((i + 0.5) * pas - d);
      if (proche) return proche;
    }
    return 0;
  };
  const liste: VirageDrift[] = [];
  /** La zone en cours : elle attend de savoir si la suivante la prolonge. */
  let zone = { debut: 0, fin: 0, longueur: 0, sens: 0 };
  const ranger = () => {
    // Un reste de virage trop court ne se juge pas.
    if (zone.longueur < NOTES_DRIFT.longueurMin) return;
    liste.push({ ...zone, sens: zone.sens > 0 ? 1 : -1, note: null, paye: 0, angle: 0, premier: 0, dernier: 0, cuit: 0, perdu: false });
  };
  const fermer = (de: number, fin: number, sens: number) => {
    // Lancé de la ligne, on ne glisse pas tout de suite.
    const debut = Math.max(de, NOTES_DRIFT.elan);
    if (sens === 0 || fin <= debut) return;
    if (sens === zone.sens && debut - zone.fin <= NOTES_DRIFT.trou) {
      zone.longueur += fin - debut;
      zone.fin = fin;
      return;
    }
    ranger();
    zone = { debut, fin, longueur: fin - debut, sens };
  };
  let debut = 0;
  let sens = 0;
  for (let d = 0; d < longueur; ) {
    const s = at + d;
    const i = Math.floor((rail.loop ? s % rail.length : s) / pas);
    const cote = i < n ? coteDe(i) : 0;
    if (cote !== sens) {
      fermer(debut, d, sens);
      debut = d;
      sens = cote;
    }
    // Au bord de la case suivante (la dernière d'une boucle est plus courte).
    const ici = rail.loop ? s % rail.length : s;
    d += Math.max(0.01, Math.min((i + 1) * pas, rail.loop ? rail.length : Infinity) - ici);
  }
  fermer(debut, longueur, sens);
  ranger();
  return { liste, famille, ici: 0, avant: 0 };
}

/** Angle moyen tenu en glisse payée (rad). */
const angleMoyen = (v: VirageDrift) => (v.paye > 0 ? v.angle / v.paye : 0);
const partPayee = (v: VirageDrift) => v.paye / v.longueur;

function noter(v: VirageDrift, famille: FamilleDrift): NoteVirage {
  const attendu = NOTES_DRIFT.familles[famille];
  const part = partPayee(v);
  const angle = angleMoyen(v);
  if (v.perdu || part < NOTES_DRIFT.correct) return 'rate';
  if (part >= NOTES_DRIFT.enorme && angle >= attendu.enorme) return 'enorme';
  return part >= attendu.part && angle >= attendu.propre ? 'propre' : 'correct';
}

/**
 * Après un pas du score `e` (caisse à `angle` rad) : le véhicule est à `parcouru` m de la ligne ; `perdu` : ce pas a perdu un
 * drift contre le bord. Un virage passé garde sa note, même refait après une marche arrière. Rien d'alloué.
 */
export function pasVirages(n: ViragesDrift, e: Readonly<EtatDrift>, angle: number, parcouru: number, perdu: boolean): void {
  let v = n.liste[n.ici];
  while (v && parcouru >= v.fin) {
    v.note = noter(v, n.famille);
    n.ici += 1;
    v = n.liste[n.ici];
  }
  const avance = parcouru - n.avant;
  n.avant = parcouru;
  if (!v || parcouru < v.debut) return;
  if (perdu) v.perdu = true;
  if (!(avance > 0) || e.cote !== v.sens) return;
  const metres = Math.min(avance, parcouru - v.debut);
  if (!e.virage) {
    if (e.chauffe > POINTS_DRIFT.pneus.cuits) v.cuit += metres;
    return;
  }
  if (v.paye === 0) v.premier = parcouru - metres;
  v.paye += metres;
  v.angle += Math.abs(angle) * metres;
  v.dernier = parcouru;
}

/** Ce qui a le plus manqué à un virage pour être propre. */
function manqueDe(v: VirageDrift, famille: FamilleDrift): ManqueVirage {
  if (v.perdu) return 'bord';
  if (v.cuit > (v.longueur - v.paye) / 2) return 'cuit';
  if (v.paye === 0) return 'absent';
  if (partPayee(v) >= NOTES_DRIFT.familles[famille].part) return 'angle';
  const tard = v.premier - v.debut;
  const tot = v.fin - v.dernier;
  // Le trou entre deux zones réunies ne se paie pas : ce n'est pas une glisse coupée.
  const coupe = v.dernier - v.premier - v.paye - (v.fin - v.debut - v.longueur);
  const angle = v.paye * Math.max(0, 1 - angleMoyen(v) / NOTES_DRIFT.familles[famille].propre);
  const max = Math.max(tard, tot, coupe, angle);
  return max === tot ? 'tot' : max === tard ? 'tard' : max === angle ? 'angle' : 'coupe';
}

/** À l'arrivée : chaque virage, sa note et ce qui lui a manqué (celui où finit la course est noté là). */
export function bilanVirages(n: ViragesDrift): BilanVirage[] {
  const { enorme } = NOTES_DRIFT.familles[n.famille];
  return n.liste.map((v) => {
    const qualite = Math.min(1, partPayee(v)) * Math.min(1, angleMoyen(v) / enorme);
    return { note: v.note ?? noter(v, n.famille), manque: manqueDe(v, n.famille), qualite, reste: v.longueur * (1 - qualite) };
  });
}
