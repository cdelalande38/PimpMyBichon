// Le peloton de la course à plusieurs (§ 5.5, jeu) : qui prend quel couloir, qui freine derrière qui, et le contact
// entre toutes les caisses. Un cœur pur, sans three.js ni pilote : la course (./pelotonEnCourse.ts) lui donne où chacun
// est et où son pilote le mène, il rend où chacun est vraiment. Le joueur est le coureur 0.
//
// - Le couloir (`choisirCouloir`) : chaque rival essaie sa trajectoire et les deux flancs de chacun de ses voisins,
//   écarte ce qui sort de la chaussée ou traverse quelqu'un à sa hauteur, et prend le moins cher : pas derrière
//   quelqu'un, près de sa trajectoire, sans changer d'avis pour rien, sans couper la route de celui qui arrive.
// - Le suivi (`vitesseDerriere`) : sans place à côté, il freine à temps derrière celui qui l'en empêche. Deux rivaux
//   côte à côte trop longtemps : celui de derrière se range, la route n'est jamais bouchée pour de bon.
// - Le contact (`resoudreContacts`) : quelques passes sur toutes les paires. Séparés dans la longueur à l'image d'avant,
//   celui de derrière est retenu ; séparés en largeur, chacun est repoussé de son côté. Personne n'est déplacé de plus
//   que ce qu'il vient de parcourir : ni traversée, ni saut.
//
// Jamais d'élastique : rien ici ne règle l'allure d'un rival sur la place du joueur. Aucune allocation par image.

import type { ReglageContact } from '../../data/adversaires.ts';
import { devant } from './contact.ts';

export interface Coureur {
  /** Abscisse (m), écart montré à l'axe (m, positif à gauche), vitesse (m/s). */
  s: number;
  offset: number;
  vitesse: number;
  demiLargeur: number;
  demiLongueur: number;
  /** Écarts permis ici, et sur les mètres qui viennent. */
  lo: number;
  hi: number;
  loVu: number;
  hiVu: number;
  /** Écart où son pilote le mène, seul sur la route. */
  ligne: number;
  /** Dans le jeu : faux une fois au bout de la route. */
  present: boolean;
  /** La ligne passée : il ne retient plus personne. */
  arrive: boolean;
  /** Couloir choisi (m), depuis quand (s), et vitesse de côté (m/s, positive à gauche). */
  couloir: number;
  depuis: number;
  cote: number;
  /** Temps passé à la hauteur d'un autre rival, et temps qui reste à se ranger derrière lui. */
  coteACote: number;
  range: number;
  /** Il freine pour quelqu'un : ses feux s'allument. */
  freine: boolean;
  /** Depuis combien de temps (s) quelqu'un le retient : plus il attend, plus il est prêt à faire un écart pour passer. */
  attend: number;
  /** Place à l'image d'avant (sans recouvrement). */
  s0: number;
  offset0: number;
  /** Flanc contre flanc avec le joueur à ce pas. */
  frotte: boolean;
}

export function createCoureur(): Coureur {
  return { s: 0, offset: 0, vitesse: 0, demiLargeur: 0.95, demiLongueur: 2.2, lo: -3, hi: 3, loVu: -3, hiVu: 3, ligne: 0, present: true, arrive: false, couloir: 0, depuis: 0, cote: 0, coteACote: 0, range: 0, freine: false, attend: 0, s0: 0, offset0: 0, frotte: false };
}

/** Réglages du peloton, communs à toutes les courses. Distances en mètres, de pare-chocs à pare-chocs. */
export const PELOTON = {
  /** Portée du regard : temps de route (s), bornes (m). */
  regard: 1.7,
  regardMin: 14,
  regardMax: 90,
  /** Quelqu'un arrive derrière à moins de cette distance : on lui laisse un côté. */
  derriere: 12,
  /** Durée minimale d'un couloir (s), sauf s'il se ferme. */
  tenue: 0.8,
  /** Changement de couloir : vitesse la plus forte (m/s), plancher quand on repart de l'arrêt, accélération (m/s²). */
  cote: 3,
  coteMin: 0.9,
  coteParVitesse: 0.2,
  coteAccel: 9,
  /** Suivi : freinage (m/s²) et distance gardée. */
  frein: 7,
  freinFort: 11,
  ecart: 1.2,
  /** Côte à côte sans se dépasser : temps (s) avant que celui de derrière se range ; bien moins si quelqu'un attend. */
  coteACote: 4,
  coteACotePresse: 1,
  range: 2.5,
  /** Contact du joueur dans un pare-chocs : il perd de la vitesse vite, mais pas d'un coup (m/s²) ; il pousse un peu. */
  choc: 30,
  poussee: 10,
  /** Derrière un arrêté : attente (s) avant de se glisser au plus juste, largeur (m) qu'il peut gagner en le poussant, à cette vitesse (m/s). */
  patience: 1.5,
  force: 1,
  forceVitesse: 0.8,
  /** Passes du contact. */
  passes: 6,
} as const;

const borne = (x: number, lo: number, hi: number): number => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, x)));

/** Écart de flanc à flanc voulu entre deux coureurs, de centre à centre (m). */
const largeurs = (a: Coureur, b: Coureur): number => a.demiLargeur + b.demiLargeur;
const longueurs = (a: Coureur, b: Coureur): number => a.demiLongueur + b.demiLongueur;

/** Ce que coûte au rival `i` de rouler à l'écart `c` ; Infinity : impossible. */
function cout(coureurs: readonly Coureur[], i: number, c: number, garde: number, longueur: number, boucle: boolean): number {
  const moi = coureurs[i]!;
  if (c < moi.loVu - 0.02 || c > moi.hiVu + 0.02) return Infinity;
  const vue = Math.max(PELOTON.regardMin, Math.min(PELOTON.regardMax, moi.vitesse * PELOTON.regard));
  let prix = 0.3 * Math.abs(c - moi.ligne) + 0.35 * Math.abs(c - moi.offset) + (Math.abs(c - moi.couloir) > 0.6 ? 0.5 : 0);
  for (let j = 0; j < coureurs.length; j += 1) {
    const lui = coureurs[j]!;
    if (j === i || !lui.present) continue;
    const d = devant(moi.s, lui.s, longueur, boucle);
    const jour = Math.abs(d) - longueurs(moi, lui);
    if (jour > vue) continue;
    const w = largeurs(moi, lui);
    const pris = Math.abs(c - lui.offset) < w + garde - 0.02;
    // À sa hauteur (ou presque) : on ne lui passe pas à travers, on ne se serre pas contre lui.
    // Presque arrêté dans son pare-chocs, il peut encore se décaler : sinon il y resterait.
    if (jour < (d > 0 && moi.vitesse < 2 ? -0.3 : 0.5)) {
      if ((c - lui.offset) * (moi.offset - lui.offset) < 0) return Infinity;
      if (pris) prix += 8 * (w + garde - Math.abs(c - lui.offset));
      continue;
    }
    if (d > 0) {
      // Derrière lui : plus il est près, plus ça coûte ; plus lent, bien davantage.
      // Un passage juste, sans la garde entière, reste un passage : il coûte à la mesure de ce qui manque.
      if (pris) prix += Math.min(1 + Math.min(1, moi.attend / 2), (w + garde - Math.abs(c - lui.offset)) / garde) * (2.2 + 0.5 * Math.max(0, moi.vitesse - lui.vitesse) + Math.min(6, 2 * moi.attend)) * (1 - jour / vue);
      // Passer d'un côté à l'autre dans son dos demande un peu de champ.
      else if ((c - lui.offset) * (moi.offset - lui.offset) < 0 && jour < 2.5 && Math.abs(moi.offset - lui.offset) >= w) prix += 6;
    } else if (jour < PELOTON.derriere) {
      const chevauche = Math.abs(moi.offset - lui.offset) < w;
      // Ne pas couper la route de celui qui arrive…
      if (pris && !chevauche) prix += 3 * (1 - jour / PELOTON.derriere);
      // … et lui laisser la place d'un côté.
      if (Math.max(lui.hi - (c + w + garde), c - w - garde - lui.lo) < 0) prix += 2.5;
    }
  }
  return prix;
}

/** Le couloir du rival `i` (écart visé, m), tenu un moment. Réécrit `couloir` et `depuis`. */
export function choisirCouloir(coureurs: readonly Coureur[], i: number, garde: number, dt: number, longueur: number, boucle: boolean): void {
  const moi = coureurs[i]!;
  moi.depuis += dt;
  let mieux = borne(moi.couloir, moi.loVu, moi.hiVu);
  let prix = cout(coureurs, i, mieux, garde, longueur, boucle);
  const ferme = prix === Infinity;
  // Sa trajectoire, puis les deux flancs de chaque voisin.
  for (let k = -1; k < coureurs.length * 2; k += 1) {
    let c = moi.ligne;
    if (k >= 0) {
      const lui = coureurs[k >> 1]!;
      if (lui === moi || !lui.present || Math.abs(devant(moi.s, lui.s, longueur, boucle)) > PELOTON.regardMax) continue;
      const w = largeurs(moi, lui) + garde + 0.1;
      c = lui.offset + (k % 2 === 0 ? w : -w);
    }
    c = borne(c, moi.loVu, moi.hiVu);
    const p = cout(coureurs, i, c, garde, longueur, boucle);
    // Un vrai changement de couloir doit valoir la peine ; un ajustement, non.
    if (p < prix - (Math.abs(c - moi.couloir) > 0.6 ? 0.15 : 0)) {
      prix = p;
      mieux = c;
    }
  }
  if (Math.abs(mieux - moi.couloir) > 0.6) {
    if (moi.depuis < PELOTON.tenue && !ferme) return;
    moi.depuis = 0;
  }
  moi.couloir = mieux;
}

/** Vrai si la route devant `moi` se resserre trop pour rester à côté de `lui` ; le joueur (`j` 0) garde sa place, s'il roule. */
function etroitAvec(moi: Coureur, lui: Coureur, j: number): boolean {
  const place = j > 0 ? moi.hiVu - moi.loVu : moi.offset > lui.offset ? moi.hiVu - lui.offset : lui.offset - moi.loVu;
  return place < largeurs(moi, lui) + 0.05 && (j > 0 || lui.vitesse > 5);
}

/** Vitesse (m/s) à laquelle le rival `i` peut rouler derrière ceux qui sont dans son couloir ; Infinity : la voie est libre. */
export function vitesseDerriere(coureurs: readonly Coureur[], i: number, longueur: number, boucle: boolean): number {
  const moi = coureurs[i]!;
  let limite = Infinity;
  for (let j = 0; j < coureurs.length; j += 1) {
    const lui = coureurs[j]!;
    if (j === i || !lui.present) continue;
    const d = devant(moi.s, lui.s, longueur, boucle);
    if (d <= 0) continue;
    const jour = d - longueurs(moi, lui);
    if (jour > 130) continue;
    if (jour < 0) {
      // À sa hauteur, un peu derrière, et il faut se ranger : on le laisse filer.
      if (moi.range > 0 && (j > 0 || etroitAvec(moi, lui, j))) limite = Math.min(limite, Math.max(0, lui.vitesse - 2.5));
      continue;
    }
    // Derrière un véhicule arrêté depuis un moment, il se glisse au plus juste, quitte à le pousser de côté.
    const w = largeurs(moi, lui) + (moi.attend > PELOTON.patience && lui.vitesse < 2 ? -PELOTON.force : 0.12);
    // Dans son dos maintenant, ou sur le chemin du couloir visé.
    const lo = Math.min(moi.offset, moi.couloir) - w;
    const hi = Math.max(moi.offset, moi.couloir) + w;
    if (lui.offset <= lo || lui.offset >= hi) continue;
    const enTravers = Math.abs(lui.offset - moi.offset) < w;
    // Il finit de se dégager : il peut avancer au pas jusqu'à l'effleurer.
    const place = Math.max(0, jour - (enTravers ? PELOTON.ecart : 0.3));
    limite = Math.min(limite, Math.sqrt(lui.vitesse * lui.vitesse + 2 * PELOTON.frein * place));
  }
  return limite;
}

/** Deux rivaux côte à côte depuis trop longtemps : celui de derrière se range un moment. `i` : le rival relu. */
export function seRanger(coureurs: readonly Coureur[], i: number, dt: number, longueur: number, boucle: boolean): void {
  const moi = coureurs[i]!;
  moi.range = Math.max(0, moi.range - dt);
  let voisin = false;
  let presse = false;
  let etroit = false;
  for (let j = 0; j < coureurs.length; j += 1) {
    const lui = coureurs[j]!;
    if (j === i || !lui.present) continue;
    const d = devant(moi.s, lui.s, longueur, boucle);
    if (Math.abs(d) < longueurs(moi, lui) && (d > 0 || (d === 0 && j < i))) {
      if (j > 0) voisin = true;
      if (etroitAvec(moi, lui, j)) etroit = true;
    }
    else if (d < 0 && -d - longueurs(moi, lui) < PELOTON.derriere && lui.vitesse > moi.vitesse - 2) presse = true;
  }
  moi.coteACote = voisin ? moi.coteACote + dt : 0;
  if (moi.range === 0 && (etroit || moi.coteACote > (presse ? PELOTON.coteACotePresse : PELOTON.coteACote))) {
    moi.range = PELOTON.range;
    moi.coteACote = 0;
  }
}

/** Un pas de côté du rival vers son couloir : vitesse et accélération bornées ; `couloirAvant` : celui de l'image d'avant. */
export function glisserVers(moi: Coureur, couloirAvant: number, dt: number): void {
  if (dt <= 0) return;
  const pas = moi.couloir - couloirAvant;
  // Le couloir glisse avec la route (la trajectoire, un voisin qui bouge) : on le suit sans retard.
  const suit = Math.abs(pas) < 0.6 ? pas / dt : 0;
  // Retenu depuis un moment, il manœuvre plus franchement.
  const max = Math.max(PELOTON.coteMin * (1 + Math.min(1, moi.attend)), Math.min(PELOTON.cote, moi.vitesse * PELOTON.coteParVitesse));
  const voulue = Math.max(-max, Math.min(max, suit + 2.8 * (moi.couloir - moi.offset)));
  moi.cote += Math.max(-PELOTON.coteAccel * dt, Math.min(PELOTON.coteAccel * dt, voulue - moi.cote));
  moi.offset = borne(moi.offset + moi.cote * dt, moi.lo, moi.hi);
  if (moi.offset === moi.lo || moi.offset === moi.hi) moi.cote = 0;
}

/** Chemin (m) fait vers l'avant depuis l'image d'avant ; négatif en marche arrière. */
const chemin = (c: Coureur, longueur: number, boucle: boolean): number => devant(c.s0, c.s, longueur, boucle);

function deplacer(c: Coureur, ds: number, longueur: number, boucle: boolean): void {
  c.s += ds;
  if (boucle && longueur > 0) c.s = ((c.s % longueur) + longueur) % longueur;
}

/** Plus la place pour deux : `moi`, derrière, freine fort sans se figer ; les flancs se frôlent le temps qu'il cède. */
function ceder(moi: Coureur, passeur: Coureur, penL: number, parSeconde: number, dt: number, longueur: number, boucle: boolean): void {
  deplacer(moi, -Math.min(penL, parSeconde * dt, Math.max(0, chemin(moi, longueur, boucle)) / 2), longueur, boucle);
  moi.vitesse = Math.min(moi.vitesse, Math.max(0, passeur.vitesse - parSeconde, moi.vitesse - PELOTON.choc * dt));
}

/**
 * Le contact : après quelques passes, plus personne ne se recouvre. `s0`, `offset0` : les places de l'image d'avant,
 * sans recouvrement. Un joueur arrivé, ou un rival arrivé face au joueur, ne retient plus rien.
 */
export function resoudreContacts(coureurs: readonly Coureur[], reglage: Pick<ReglageContact, 'frottement' | 'cedeParSeconde'>, dt: number, longueur: number, boucle: boolean): void {
  for (const c of coureurs) c.frotte = false;
  for (let passe = 0; passe < PELOTON.passes; passe += 1) {
    let touche = false;
    for (let i = 0; i < coureurs.length - 1; i += 1) {
      const a = coureurs[i]!;
      if (!a.present) continue;
      for (let j = i + 1; j < coureurs.length; j += 1) {
        const b = coureurs[j]!;
        if (!b.present || (i === 0 && (a.arrive || b.arrive))) continue;
        const L = longueurs(a, b);
        const W = largeurs(a, b);
        const d = devant(a.s, b.s, longueur, boucle);
        const e = b.offset - a.offset;
        const penL = L - Math.abs(d);
        const penW = W - Math.abs(e);
        if (penL <= 1e-4 || penW <= 1e-4) continue;
        touche = true;
        const d0 = devant(a.s0, b.s0, longueur, boucle);
        const e0 = b.offset0 - a.offset0;
        let reste = 0;
        if (Math.abs(e0) - W >= Math.abs(d0) - L) {
          // Flanc contre flanc : chacun de son côté, le reste à celui qui a la place.
          const cote = e0 === 0 ? (e >= 0 ? 1 : -1) : Math.sign(e0);
          const ecarter = W - e * cote + 1e-3;
          const b1 = borne(b.offset + (cote * ecarter) / 2, b.lo, b.hi);
          const pb = Math.max(0, (b1 - b.offset) * cote);
          const a1 = borne(a.offset - cote * (ecarter - pb), a.lo, a.hi);
          const pa = Math.max(0, (a.offset - a1) * cote);
          const b2 = borne(b.offset + cote * (ecarter - pa), b.lo, b.hi);
          const pb2 = Math.max(pb, (b2 - b.offset) * cote);
          a.offset -= cote * pa;
          b.offset += cote * pb2;
          reste = ecarter - pa - pb2;
          if (passe === 0) {
            // Les caisses frottent : un peu de vitesse en moins, et plus de poussée de côté l'une vers l'autre.
            a.vitesse = Math.max(0, a.vitesse - reglage.frottement * dt);
            b.vitesse = Math.max(0, b.vitesse - reglage.frottement * dt);
            if (a.cote * cote > 0) a.cote = 0;
            if (b.cote * cote < 0) b.cote = 0;
            if (i === 0) a.frotte = b.frotte = true;
          }
          if (reste <= 2e-3) continue;
        }
        if (reste > 0) {
          if (passe === 0) ceder(d >= 0 ? a : b, d >= 0 ? b : a, penL, reglage.cedeParSeconde, dt, longueur, boucle);
          continue;
        }
        // Nez contre pare-chocs : celui de derrière est retenu, celui de devant ne recule pas dedans.
        const derriere = d0 >= 0 ? a : b;
        const avant = derriere === a ? b : a;
        if (passe === 0 && derriere.attend > PELOTON.patience && avant.vitesse < 2 && penW < PELOTON.force) {
          // Il ne manque que quelques centimètres : l'arrêté est poussé de côté, doucement.
          const cote = Math.sign(avant.offset - derriere.offset) || 1;
          avant.offset = borne(avant.offset + cote * Math.min(penW + 1e-3, PELOTON.forceVitesse * dt), avant.lo, avant.hi);
        }
        const recul = penL + 1e-3;
        const part = Math.min(recul, Math.max(0, chemin(derriere, longueur, boucle)));
        deplacer(derriere, -part, longueur, boucle);
        const autre = Math.min(recul - part, Math.max(0, -chemin(avant, longueur, boucle)));
        if (autre > 0) deplacer(avant, autre, longueur, boucle);
        if (passe === 0) {
          const ecartV = derriere.vitesse - avant.vitesse;
          if (ecartV > 0) {
            derriere.vitesse -= Math.min(ecartV, PELOTON.choc * dt);
            avant.vitesse += Math.min(ecartV, PELOTON.poussee * dt);
          }
        }
      }
    }
    if (!touche) return;
  }
  // Coincé de toutes parts : dans un pare-chocs, un rival garde sa place d'avant ; flanc contre flanc, celui de derrière cède.
  for (let i = coureurs.length - 1; i > 0; i -= 1) {
    const c = coureurs[i]!;
    if (!c.present) continue;
    for (let j = 0; j < coureurs.length; j += 1) {
      const o = coureurs[j]!;
      if (j === i || !o.present || (j === 0 && (o.arrive || c.arrive))) continue;
      const d = devant(c.s, o.s, longueur, boucle);
      const penL = longueurs(c, o) - Math.abs(d);
      if (penL <= 0.01 || largeurs(c, o) - Math.abs(c.offset - o.offset) <= 0.01) continue;
      if (longueurs(c, o) - Math.abs(devant(c.s0, o.s0, longueur, boucle)) > 0.01) {
        // Chaque paire une fois.
        if (j < i) ceder(d >= 0 ? c : o, d >= 0 ? o : c, penL, reglage.cedeParSeconde, dt, longueur, boucle);
        continue;
      }
      c.s = c.s0;
      c.offset = borne(c.offset0, c.lo, c.hi);
      c.vitesse = Math.min(c.vitesse, o.vitesse);
      break;
    }
  }
}
