// La glisse à l'image (§ 5.5, format « Drift » ; « on voit juste un véhicule prendre un virage, pas de vrai dérapage ») :
// ce que les pneus arrière dégagent et laissent, selon ce qu'ils glissent et la météo sous les roues. Au sec : une
// fumée claire (fumee.ts) et deux rubans de gomme (traces.ts) ; sur la neige : une poudre et un sillon clair ; sur le
// mouillé : une trace discrète, et la gerbe d'eau du sillage grossit (sillage.ts). Une moto n'a qu'une roue arrière.
// Un `Glisseur` par véhicule (le joueur, l'adversaire du duel) ; une fumée et des traces pour tous. « Moins de
// mouvement » : les traces seulement. Rien d'alloué par image.

import { Group, Vector3, type Object3D } from 'three';
import { vitesseLue, type DriveMotion } from '../contrat.ts';
import type { WeatherAmounts } from './abri.ts';
import { Fumee } from './fumee.ts';
import type { NightUniforms } from './materiaux.ts';
import type { MomentEtat } from './moment.ts';
import { roueEnPlus } from './roues.ts';
import { Ruban, Traces } from './traces.ts';
import type { DriveRig } from './vehicule.tsx';

/** Glissement des pneus sur la route (m/s) où l'on commence à voir quelque chose, et où tout y est ; part du patinage. */
const GLISSEMENT = { debut: 2, plein: 13, patinage: 0.6 } as const;

/**
 * Ce que glissent les pneus arrière, de 0 (ils roulent) à 1 : leur vitesse de travers, donc l'angle et l'allure
 * ensemble ; et le patinage quand l'arrière est moteur.
 */
export function doseGlisse(motion: Pick<DriveMotion, 'speed' | 'cadran' | 'drift' | 'spin'>, motrices: boolean): number {
  const travers = vitesseLue(motion) * Math.sin(Math.min(Math.PI / 2, Math.abs(motion.drift ?? 0)));
  const patine = motrices ? roueEnPlus(motion.spin ?? 0) * GLISSEMENT.patinage : 0;
  const t = Math.min(1, Math.max(0, (Math.hypot(travers, patine) - GLISSEMENT.debut) / (GLISSEMENT.plein - GLISSEMENT.debut)));
  return t * t * (3 - 2 * t);
}

/** Un véhicule qui peut glisser. */
export class Glisseur {
  /** Essieu arrière dans son repère : abscisse, puis ses deux roues de gauche à droite (z égaux : une moto). */
  readonly essieu = new Vector3();
  /** Second essieu arrière (un camion) : de combien il est devant le premier, en mètres ; 0 : un seul. */
  tandem = 0;
  /** Ses roues arrière sont motrices (leur patinage fume). */
  motrices = true;
  /** Dose de cette image (0 à 1). */
  dose = 0;
  /** Par roue : contact à l'image d'avant (x, z), bouffées en attente, ruban. */
  readonly avant = new Float32Array(8);
  readonly reste = new Float32Array(4);
  readonly rubans: readonly Ruban[] = [new Ruban(), new Ruban(), new Ruban(), new Ruban()];
  pose = false;

  lever(): void {
    this.pose = false;
    for (let i = 0; i < this.rubans.length; i += 1) this.rubans[i]!.vif = -1;
  }
}

const point = new Vector3();
const leve = (ruban: Ruban): boolean => ruban.vif < 0;

export class Glisse {
  readonly group = new Group();
  readonly joueur = new Glisseur();
  /** Le véhicule d'en face : celui du duel, ou le plus proche de la course à plusieurs. */
  rival = new Glisseur();
  readonly fumee: Fumee | null;
  readonly traces: Traces;
  /** Part des bouffées gardées quand la scène s'allège faute de cadence. */
  densite = 1;

  constructor(nuit: NightUniforms, look: MomentEtat, leger: boolean, sansFumee: boolean) {
    this.fumee = sansFumee ? null : new Fumee(nuit, look, leger);
    this.traces = new Traces(leger);
    this.group.name = 'glisse';
    this.group.add(this.traces.mesh);
    if (this.fumee) this.group.add(this.fumee.mesh);
  }

  /** Une fois par image, avant les véhicules : l'horloge, et l'arrière du joueur dont les feux et les néons teintent la fumée. */
  avancer(dt: number, look: MomentEtat, rig: Pick<DriveRig, 'body' | 'neon'>, freine: boolean): void {
    this.traces.avancer(dt);
    if (!this.fumee) return;
    this.fumee.avancer(dt, look);
    this.fumee.arriere.set(this.joueur.essieu.x - 0.7, 0.55, 0).applyMatrix4(rig.body.matrixWorld);
    this.fumee.feux.setRGB(1, 0.07, 0.04).multiplyScalar(look.phares * (freine ? 1.5 : 0.6));
    this.fumee.neons.copy(rig.neon);
  }

  /** Un véhicule, une fois posé : `caisse` est son repère au sol (cap et pente), `ici` la météo sous ses roues. */
  suivre(dt: number, g: Glisseur, caisse: Object3D, motion: DriveMotion, ici: WeatherAmounts): void {
    if (dt <= 0) return;
    g.dose = g.essieu.x < 0 && caisse.visible ? doseGlisse(motion, g.motrices) : 0;
    if (g.dose === 0 && g.rubans.every(leve)) {
      g.pose = false;
      return;
    }
    const { dose } = g;
    const neige = Math.min(1, ici.snow);
    const pluie = Math.min(1, ici.rain);
    const sec = Math.max(0, 1 - pluie - neige);
    // Sur le mouillé, le joueur a la gerbe de son sillage ; l'adversaire n'en a pas : ses embruns sont une poudre.
    const poudre = Math.min(1, neige + (g === this.rival ? pluie : 0));
    const e = caisse.matrixWorld.elements;
    // Souffle du pneu qui patine : vers l'arrière de la caisse.
    const souffle = g.motrices ? -0.22 * roueEnPlus(motion.spin ?? 0) : 0;
    // De travers, le pneu frotte sur sa longueur : le ruban s'élargit.
    const demi = 0.1 + 0.05 * Math.abs(Math.sin(motion.drift ?? 0));
    const force = dose * (0.62 * sec + 0.2 * pluie + 0.5 * neige);
    const cotes = g.essieu.y === g.essieu.z ? 1 : 2;
    const roues = g.tandem > 0 ? cotes * 2 : cotes;
    // Deux essieux se partagent la fumée d'un seul : le nuage, et son coût, ne doublent pas.
    const part = cotes / roues;
    for (let i = 0; i < roues; i += 1) {
      point.set(g.essieu.x + (i < cotes ? 0 : g.tandem), 0, i % cotes ? g.essieu.z : g.essieu.y).applyMatrix4(caisse.matrixWorld);
      const { x, y, z } = point;
      const x0 = g.avant[i * 2] ?? x;
      const z0 = g.avant[i * 2 + 1] ?? z;
      g.avant[i * 2] = x;
      g.avant[i * 2 + 1] = z;
      // Première image d'une glisse, ou véhicule replacé ailleurs : rien entre les deux points.
      if (!g.pose || Math.hypot(x - x0, z - z0) > 1 + 90 * dt) {
        g.rubans[i]!.vif = -1;
        continue;
      }
      this.traces.tirer(g.rubans[i]!, x, y, z, force, demi, neige * 2.1);
      if (this.fumee) {
        const reste = (g.reste[i] ?? 0) + dt * this.fumee.debit * this.densite * part * (sec + poudre) * (0.4 + 0.6 * dose);
        g.reste[i] = reste % 1;
        this.fumee.naitre(Math.floor(reste), dt, x0, z0, x, y, z, dose, poudre, (e[0] ?? 0) * souffle, (e[2] ?? 0) * souffle);
      }
    }
    g.pose = true;
  }

  reset(): void {
    this.joueur.lever();
    this.rival.lever();
    this.traces.reset();
    this.fumee?.reset();
  }

  dispose(): void {
    this.group.removeFromParent();
    this.traces.dispose();
    this.fumee?.dispose();
  }
}
