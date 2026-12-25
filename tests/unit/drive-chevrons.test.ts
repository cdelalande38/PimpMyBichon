// Balises de virage (src/drive/scene/chevrons.ts) sur les cartes fabriquées : côté extérieur, pointe dans
// le sens du virage, jamais sur la chaussée, nombre borné, fenêtre autour du véhicule, libération.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { InstancedMesh, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { REGLAGES_VIRAGES } from '../../src/data/virages.ts';
import { createPose, createRail, lateralPoint } from '../../src/drive/rail.ts';
import { BALISE_STRIDE, LISSE_STRIDE, RARES, Chevrons, chevronGeometry, planBalises } from '../../src/drive/scene/chevrons.ts';
import { createNightUniforms } from '../../src/drive/scene/materiaux.ts';
import { liveVirages, trouverVirages } from '../../src/drive/virages.ts';

const DOSSIER = 'public/assets/maps';
const CARTES = (existsSync(DOSSIER) ? readdirSync(DOSSIER) : []).filter((id) => existsSync(`${DOSSIER}/${id}/route.json`));

function charger(id: string): MapRoute {
  return JSON.parse(readFileSync(`${DOSSIER}/${id}/route.json`, 'utf8')) as MapRoute;
}

describe('plan des balises', () => {
  it('peu de panneaux : aucun ne montre son dos à sa propre route au fond d’une épingle', () => {
    // Deux droites parallèles à 12 m l'une de l'autre, reliées par un demi-tour à droite puis reprises à gauche.
    const axe: number[] = [];
    for (let x = 0; x < 100; x += 2) axe.push(x, 0, 0);
    for (let a = 0; a <= Math.PI + 1e-6; a += Math.PI / 10) axe.push(100 + 6 * Math.sin(a), 0, 6 - 6 * Math.cos(a));
    for (let a = Math.PI / 10; a <= Math.PI / 2 + 1e-6; a += Math.PI / 10) axe.push(98 - 6 * Math.sin(a), 0, 18 - 6 * Math.cos(a));
    for (let z = 20; z < 120; z += 2) axe.push(92, 0, z);
    const n = axe.length / 3;
    const rail = createRail({ id: 'epingle', loop: false, length: (n - 1) * 2, step: 2, rail: axe, sections: [{ from: 0, to: (n - 1) * 2, width: 7 }] } as unknown as MapRoute);
    const virages = trouverVirages(rail);
    /** Cosinus de la face de chaque panneau avec le côté route. */
    const faces = (reglages: typeof RARES) => {
      const { donnees: d, count } = planBalises(rail, virages, reglages, 1);
      return Array.from({ length: count }, (_, i) => {
        const [ax = 0, , az = 0, px = 0, pz = 0, cap = 0] = d.subarray(i * BALISE_STRIDE);
        return (Math.sin(cap) * (ax - px) + Math.cos(cap) * (az - pz)) / Math.hypot(ax - px, az - pz);
      });
    };
    expect(Math.min(...faces({ ...RARES, chevrons: { ...RARES.chevrons, dos: undefined } }))).toBeLessThan(-0.75);
    expect(Math.min(...faces(RARES))).toBeGreaterThanOrEqual(-0.75);
  });
  it('il y a des cartes fabriquées à éprouver', () => {
    expect(CARTES.length).toBeGreaterThanOrEqual(4);
  });

  for (const id of CARTES) {
    it(`${id} : à l’extérieur, hors chaussée, nombre borné, face vers l’arrivant`, () => {
      const rail = createRail(charger(id));
      const virages = trouverVirages(rail);
      const plan = planBalises(rail, virages);
      const c = REGLAGES_VIRAGES.chevrons;
      const pose = createPose();
      const point: [number, number, number] = [0, 0, 0];
      let total = 0;
      let cranMax = 0;
      for (let v = 0; v < virages.liste.length; v += 1) {
        const virage = virages.liste[v]!;
        cranMax = Math.max(cranMax, virage.cran);
        const debut = plan.debut[v]!;
        const nombre = plan.nombre[v]!;
        if (virage.cran < c.cranMin) {
          expect(nombre).toBe(0);
          expect(debut).toBe(-1);
          continue;
        }
        // Nombre borné par la longueur posée et l'écart du cran.
        const borne = Math.floor((c.avance[virage.cran - 1]! + virage.longueur + c.prolongement) / c.ecart[virage.cran - 1]!) + 1;
        expect(nombre).toBeLessThanOrEqual(borne);
        expect(nombre).toBeGreaterThan(0);
        for (let k = 0; k < nombre; k += 1) {
          const o = (debut + k) * BALISE_STRIDE;
          const s = plan.abscisse[debut + k]!;
          rail.poseAt(s, pose);
          // Écart latéral signé du pied, vers la gauche de la marche : négatif pour un virage à gauche (extérieur = droite).
          const px = plan.donnees[o + 3]!;
          const pz = plan.donnees[o + 4]!;
          const gauche = lateralPoint(pose, 1, 0, point);
          const ecart = (px - pose.position[0]) * (gauche[0] - pose.position[0]) + (pz - pose.position[2]) * (gauche[2] - pose.position[2]);
          expect(Math.sign(ecart), `${id} virage ${v} panneau ${k}`).toBe(-virage.sens);
          // Jamais sur la chaussée dessinée : à plus d'une demi-largeur de l'axe.
          expect(Math.abs(ecart)).toBeGreaterThan(pose.width / 2 + 0.2);
          expect(plan.donnees[o + 6]).toBe(virage.sens);
          // Face (+Z tourné par le cap) : vers l'arrière de la route, c'est-à-dire contre la tangente.
          const cap = plan.donnees[o + 5]!;
          const face = [Math.sin(cap), Math.cos(cap)];
          const contre = -(face[0]! * pose.tangent[0] + face[1]! * pose.tangent[2]);
          expect(contre, `${id} virage ${v} panneau ${k} regarde en arrière`).toBeGreaterThan(0.3);
        }
        total += nombre;
      }
      expect(total).toBe(plan.count);
      expect(cranMax).toBeGreaterThanOrEqual(2);
      // Les panneaux plus nombreux là où le virage est plus sévère : écart de plus en plus serré.
      for (let i = 1; i < c.ecart.length; i += 1) expect(c.ecart[i]).toBeLessThan(c.ecart[i - 1]!);
      for (let i = 1; i < c.avance.length; i += 1) expect(c.avance[i]).toBeGreaterThan(c.avance[i - 1]!);
    });

    it(`${id} : aucune lisse ne rentre dans la place où l’on peut mordre le trottoir`, () => {
      const rail = createRail(charger(id));
      const virages = trouverVirages(rail);
      const plan = planBalises(rail, virages);
      const pose = createPose();
      const dedans: string[] = [];
      virages.liste.forEach((_, v) => {
        for (let i = plan.debut[v]!; i < plan.debut[v]! + plan.nombre[v]! - 1; i += 1) {
          const s0 = plan.abscisse[i]!;
          const s1 = plan.abscisse[i + 1]! + (plan.abscisse[i + 1]! < s0 ? rail.length : 0);
          const bouts = plan.lisses.subarray(plan.lissesDe[i]! * LISSE_STRIDE, plan.lissesDe[i + 1]! * LISSE_STRIDE);
          let couvert = 0;
          for (let o = 0; o < bouts.length; o += LISSE_STRIDE) couvert += bouts[o + 5]! - bouts[o + 4]!;
          // D'un panneau à l'autre, sans trou de plus de 50 cm (là où la chaussée change de largeur d'un coup).
          expect((1 - couvert) * (s1 - s0), `${id} à ${s0.toFixed(0)} m`).toBeLessThan(0.5);
          for (let s = s0 - 1; s <= s1 + 1; s += 0.1) {
            rail.poseAt(s, pose);
            const [tx, , tz] = pose.tangent;
            for (let o = 0; o < bouts.length; o += LISSE_STRIDE) {
              // Où la barre coupe le travers de la route à cette abscisse, et son écart à l'axe (positif : à gauche).
              const [ax, az, bx, bz] = bouts.subarray(o, o + 4) as unknown as [number, number, number, number];
              const da = (ax - pose.position[0]) * tx + (az - pose.position[2]) * tz;
              const db = (bx - pose.position[0]) * tx + (bz - pose.position[2]) * tz;
              if (da * db > 0 || da === db) continue;
              const t = da / (da - db);
              const ecart = ((ax + (bx - ax) * t - pose.position[0]) * tz - (az + (bz - az) * t - pose.position[2]) * tx) / Math.hypot(tx, tz);
              const manque = pose.width / 2 + (ecart > 0 ? pose.libreGauche! : pose.libreDroite!) - Math.abs(ecart);
              if (manque > 0) dedans.push(`${s.toFixed(1)} m : ${manque.toFixed(2)}`);
            }
          }
        }
      });
      expect(dedans).toEqual([]);
    });

    it(`${id} : la fenêtre ne pose que le voisinage, au plus trois appels de dessin, libérée au démontage`, () => {
      const route = charger(id);
      const rail = createRail(route);
      const balises = new Chevrons(createNightUniforms(), rail);
      expect(liveVirages.current?.virages).toBe(balises.virages);
      const pas = Math.max(250, Math.floor(rail.length / 40));
      let posees = 0;
      const { lisses } = balises.plan;
      // Deux virages qui se suivent peuvent partager un panneau : plusieurs barres partent alors du même point.
      const plan = new Map<string, [number, number][]>();
      for (let o = 0; o < lisses.length; o += LISSE_STRIDE) {
        const depart = `${lisses[o]},${lisses[o + 1]}`;
        plan.set(depart, [...(plan.get(depart) ?? []), [lisses[o + 2]!, lisses[o + 3]!]]);
      }
      const barres = balises.group.children[2] as InstancedMesh;
      const m = new Matrix4();
      const bout = new Vector3();
      for (let s = 0; s < rail.length; s += pas) {
        balises.update(null, s, null, 0);
        const p = balises.posees;
        expect(p.gauche + p.droite).toBeLessThanOrEqual(REGLAGES_VIRAGES.chevrons.max);
        expect(p.lisses).toBeLessThanOrEqual(REGLAGES_VIRAGES.chevrons.max);
        expect(balises.appels).toBeLessThanOrEqual(3);
        posees = Math.max(posees, p.gauche + p.droite);
        // Rien n'est posé loin du véhicule : tout le plan ne tient pas dans la fenêtre sur une longue route.
        if (balises.plan.count > 3 * REGLAGES_VIRAGES.chevrons.max) expect(p.gauche + p.droite).toBeLessThan(balises.plan.count);
        // Les barres dessinées sont celles du plan : mêmes bouts, au centimètre près.
        let ecart = 0;
        for (let k = 0; k < p.lisses; k += 1) {
          barres.getMatrixAt(k, m);
          bout.setFromMatrixPosition(m);
          const fins = plan.get(`${bout.x},${bout.z}`) ?? [];
          bout.set(1, 0, 0).applyMatrix4(m);
          ecart = Math.max(ecart, Math.min(...fins.map(([x, z]) => Math.hypot(bout.x - x, bout.z - z))));
        }
        expect(ecart).toBeLessThan(0.01);
      }
      expect(posees).toBeGreaterThan(0);
      balises.dispose();
      expect(liveVirages.current).toBeNull();
    });
  }

  it('le panneau pointe à droite ou à gauche : deux géométries en miroir, faces vers +Z', () => {
    const g = chevronGeometry(true);
    const d = chevronGeometry(false);
    expect(g.getAttribute('position').count).toBe(d.getAttribute('position').count);
    // Les chevrons blancs sont nettement plus clairs que le fond : seuls eux renvoient la lumière.
    const colors = g.getAttribute('color');
    let clairs = 0;
    for (let i = 0; i < colors.count; i += 1) if (colors.getX(i) > 0.8) clairs += 1;
    expect(clairs).toBeGreaterThan(0);
    expect(clairs).toBeLessThan(colors.count / 2);
    // Pointe à droite : la pointe (sommet blanc à mi-hauteur, le plus écarté) est du côté +X ; à gauche, du côté −X.
    const pointe = (geo: ReturnType<typeof chevronGeometry>) => {
      const pos = geo.getAttribute('position');
      const col = geo.getAttribute('color');
      let x = 0;
      for (let i = 0; i < pos.count; i += 1) if (col.getX(i) > 0.8 && Math.abs(pos.getY(i) - 1.575) < 1e-3 && Math.abs(pos.getX(i)) > Math.abs(x)) x = pos.getX(i);
      return x;
    };
    expect(pointe(g)).toBeGreaterThan(0);
    expect(pointe(d)).toBeLessThan(0);
  });
});
