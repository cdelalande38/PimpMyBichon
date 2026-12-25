// Les virages à drifter, peints sur la chaussée (format « Drift ») : un crochet à l'entrée, un autre à la sortie. Une bande
// en travers, et le long de chaque rive un trait qui part vers l'intérieur du virage. Longs et larges : à 40 m, la perspective
// écrase deux mètres de route en un pixel. Les places viennent des virages calculés au départ (src/jeu/viragesDrift.ts),
// jamais d'une donnée de carte.
//
// Posés comme la ligne de départ (lignes.ts), sur le relief chargé, dévers compris ; peints comme le marquage : usure,
// pluie, neige, phares. Seuls les virages proches sont posés, dans une géométrie réécrite sur place quand la fenêtre avance ou
// qu'un tronçon arrive : un seul appel de dessin, rien d'alloué par image.

import { BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial } from 'three';
import { COULEURS_VIRAGE } from '../../data/drift.ts';
import type { ViragesDrift } from '../../jeu/viragesDrift.ts';
import { NO_MIRROR_LAYER } from '../../render/layers.ts';
import type { Rail } from '../contrat.ts';
import { createPose } from '../rail.ts';
import { LIGNES, type SolLignes } from './lignes.ts';
import { patchNight, ROLE_LOOKS, type NightUniforms } from './materiaux.ts';
import { SOL_ROLES } from './sol.ts';

const BANDE = {
  /** Virages posés à la fois : celui qu'on vient de passer, celui où l'on est, et les suivants. */
  virages: 4,
  /** Longueur de la bande en travers, du trait le long des rives, sa largeur, son écart au bord (m). */
  travers: 2,
  rive: 12,
  trait: 0.6,
  retrait: 0.55,
  /** Entre la sortie d'un virage et l'entrée du suivant quand ils se touchent (m, de chaque côté). */
  ecart: 0.2,
  /** Peinture plus claire que nature : elle se lit à l'ombre des immeubles. Les lampadaires et les phares sont baissés d'autant. */
  clarte: 1.6,
  /** Cases dans la largeur et dans la longueur des traits. */
  cols: 8,
  pas: 6,
} as const;

const SOMMETS = 2 * (BANDE.cols + 1) + 2 * 2 * (BANDE.pas + 1);
const CASES = BANDE.cols + 2 * BANDE.pas;
/** Deux crochets par virage. */
const CROCHETS = BANDE.virages * 2;

export class BandesDrift {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly position = new BufferAttribute(new Float32Array(CROCHETS * SOMMETS * 3), 3);
  private readonly route = new BufferAttribute(new Float32Array(CROCHETS * SOMMETS * 4), 4);
  private readonly pose = createPose();
  private rail: Rail | null = null;
  private virages: ViragesDrift | null = null;
  private ligne = 0;
  private longueur = 0;
  private ici = -1;
  private relief = -1;
  /** Prochain sommet à écrire. */
  private k = 0;

  constructor(uniforms: NightUniforms) {
    const geometry = new BufferGeometry();
    const couleurs = new Float32Array(CROCHETS * SOMMETS * 3);
    const normales = new Float32Array(CROCHETS * SOMMETS * 3);
    const index = new Uint16Array(CROCHETS * CASES * 6);
    const entree = new Color(COULEURS_VIRAGE.entree);
    const sortie = new Color(COULEURS_VIRAGE.sortie);
    let i = 0;
    for (let c = 0; c < CROCHETS; c += 1) {
      const base = c * SOMMETS;
      for (let k = base; k < base + SOMMETS; k += 1) {
        (c % 2 === 0 ? entree : sortie).toArray(couleurs, k * 3);
        normales[k * 3 + 1] = 1;
      }
      // Trois grilles : la bande (une case de long), puis les deux traits (une case de large). Faces vers le ciel.
      let o = base;
      for (const [rangs, cols] of [[1, BANDE.cols], [BANDE.pas, 1], [BANDE.pas, 1]] as const) {
        for (let r = 0; r < rangs; r += 1) {
          for (let q = 0; q < cols; q += 1) {
            const a = o + r * (cols + 1) + q;
            const b = a + cols + 1;
            index.set([a, b, a + 1, a + 1, b, b + 1], i);
            i += 6;
          }
        }
        o += (rangs + 1) * (cols + 1);
      }
    }
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('pmbRoad', this.route);
    geometry.setAttribute('normal', new BufferAttribute(normales, 3));
    geometry.setAttribute('color', new BufferAttribute(couleurs, 3));
    geometry.setIndex(new BufferAttribute(index, 1));
    const { roughness, patch } = ROLE_LOOKS.marquage;
    const m = new MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0, envMapIntensity: 0 });
    m.color.setScalar(BANDE.clarte);
    m.name = 'nuit_bandes_drift';
    m.polygonOffset = true;
    // Devant les lignes de la route, qu'elles recouvrent.
    m.polygonOffsetFactor = -1;
    m.polygonOffsetUnits = -8;
    this.mesh = new Mesh(geometry, patchNight(m, uniforms, { ...patch, lamps: { diffuse: 0.75, spec: 0.4 }, retro: 2.5, mark: BANDE.trait, sol: SOL_ROLES.marquage }));
    this.mesh.name = 'bandes-drift';
    this.mesh.layers.set(NO_MIRROR_LAYER);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Les virages de la course qui part de l'abscisse `ligne` pour `longueur` m ; `null` hors du format « Drift ». */
  poser(rail: Rail, virages: ViragesDrift | null, ligne: number, longueur: number): void {
    this.rail = rail;
    this.virages = virages;
    this.ligne = ligne;
    this.longueur = longueur;
    this.ici = -1;
    this.mesh.visible = virages !== null && virages.liste.length > 0;
  }

  /** À chaque image : ne réécrit que si un virage est passé ou si un tronçon est arrivé. */
  update(sol: SolLignes | null): void {
    const { rail, virages } = this;
    if (!this.mesh.visible || !rail || !virages) return;
    const relief = sol ? sol.size : -1;
    if (virages.ici === this.ici && relief === this.relief) return;
    this.ici = virages.ici;
    this.relief = relief;
    this.k = 0;
    const premier = Math.max(0, Math.min(virages.ici - 1, virages.liste.length - BANDE.virages));
    for (let i = premier; i < premier + BANDE.virages; i += 1) {
      const v = virages.liste[i];
      this.crochet(rail, sol, v ? v.debut + BANDE.ecart : -1, 1);
      // L'arrivée a déjà sa ligne.
      this.crochet(rail, sol, v && v.fin < this.longueur - 1 ? v.fin - BANDE.ecart : -1, -1);
    }
    this.position.needsUpdate = this.route.needsUpdate = true;
  }

  /** Un crochet à `d` m de la ligne, ses traits vers l'avant (`sens` 1) ou vers l'arrière ; `d` négatif : replié, rien ne se voit. */
  private crochet(rail: Rail, sol: SolLignes | null, d: number, sens: 1 | -1): void {
    if (d < 0) {
      (this.position.array as Float32Array).fill(0, this.k * 3, (this.k + SOMMETS) * 3);
      this.k += SOMMETS;
      return;
    }
    const s = this.ligne + d;
    const { travers, rive, trait } = BANDE;
    this.grille(rail, sol, sens > 0 ? s : s - travers, travers, 1, BANDE.cols, 0, 0);
    const de = sens > 0 ? s + travers : s - travers - rive;
    this.grille(rail, sol, de, rive, BANDE.pas, 1, 1, trait);
    this.grille(rail, sol, de, rive, BANDE.pas, 1, -1, trait);
  }

  /** Une grille de sommets : `cote` 0, d'une rive à l'autre ; 1 ou −1, un trait de `large` m le long de la rive gauche ou droite. */
  private grille(rail: Rail, sol: SolLignes | null, de: number, long: number, rangs: number, cols: number, cote: number, large: number): void {
    const { pose } = this;
    const xyz = this.position.array as Float32Array;
    const r = this.route.array as Float32Array;
    for (let j = 0; j <= rangs; j += 1) {
      const s = de + (j * long) / rangs;
      rail.poseAt(rail.loop ? s % rail.length : s, pose);
      const hl = Math.hypot(pose.tangent[0], pose.tangent[2]) || 1;
      // Gauche de la marche.
      const lx = pose.tangent[2] / hl;
      const lz = -pose.tangent[0] / hl;
      const [ax, ay, az] = pose.position;
      const bord = Math.max(1, pose.width / 2 - BANDE.retrait);
      const axe = sol ? sol.ground(ax, az, ay + 1.5) : Number.NaN;
      for (let i = 0; i <= cols; i += 1) {
        // De la droite vers la gauche.
        const lat = cote === 0 ? -bord + (2 * bord * i) / cols : cote > 0 ? bord - large + large * i : -bord + large * i;
        const x = ax + lx * lat;
        const z = az + lz * lat;
        let y = ay + LIGNES.hausseSansRelief;
        if (sol && axe === axe) {
          const h = sol.ground(x, z, ay + 1.5);
          const max = LIGNES.deversMax * Math.abs(lat);
          y = axe + LIGNES.hausse + (h === h ? Math.max(-max, Math.min(max, h - axe)) : 0);
        }
        const k = this.k++;
        xyz[k * 3] = x;
        xyz[k * 3 + 1] = y;
        xyz[k * 3 + 2] = z;
        // Comme `roadAttribute` (abri.ts) : sous un tunnel, ni pluie, ni neige, ni lune.
        const tunnel = pose.ground === 'tunnel';
        r[k * 4] = s;
        r[k * 4 + 1] = lat;
        r[k * 4 + 2] = tunnel ? 1 : 0;
        r[k * 4 + 3] = (tunnel ? -pose.width : pose.width) / 2;
      }
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
