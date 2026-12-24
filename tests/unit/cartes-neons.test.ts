import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lireJeu, rangerMots } from '../../tools/maps/enseignes.mjs';
import { Grille } from '../../tools/maps/enrichissement.mjs';
import { dansPolygone } from '../../tools/maps/geom2d.mjs';
import { Assembleur } from '../../tools/maps/maillage.mjs';
import { peindreCarrefour, peindreStop } from '../../tools/maps/marquage.mjs';
import { comblerRue, densiteEn, etagesParDefaut, GABARIT, horsDesMurs, PAR_GROUPE, poserFoule, poserNeons, STYLES, tablier } from '../../tools/maps/neons.mjs';

// Une rue droite de 400 m le long de x, trottoir compris jusqu'à 7 m de l'axe.
const rail = (s: number) => ({ i: Math.round(s), s, c: 0, x: s, y: 0, z: 0, tx: 1, tz: 0, e: 7, ye: 0 });
const proche = (x: number, z: number, r: number) => (Math.abs(z) < r ? { ...rail(x), d: Math.abs(z) } : null);
const vide = { rail, proche, longueur: 400, batis: [], rues: new Grille<number>(12), parc: () => false, tabliers: [] };

describe('ville de néons', () => {
  it('range les mots de l’atlas sans chevauchement, dans l’image, et garde la case vide', () => {
    const jeu = lireJeu('asie');
    const cases = rangerMots(jeu);
    const prises = new Set<string>([`${jeu.colonnes - 1}|${jeu.rangees - 1}`]);
    for (const c of cases)
      for (let x = c.x; x < c.x + c.l; x += 1)
        for (let y = c.y; y < c.y + c.h; y += 1) {
          expect(prises.has(`${x}|${y}`), c.t).toBe(false);
          expect(x < jeu.colonnes && y < jeu.rangees, c.t).toBe(true);
          prises.add(`${x}|${y}`);
        }
    for (const mot of ['ラーメン', '寿司', '居酒屋', 'カラオケ', '24時間', '営業中']) expect(cases.some((c) => c.t === mot), mot).toBe(true);
  });

  it('prend la première zone qui contient l’abscisse, sinon les réglages de la carte', () => {
    const conf = { jeu: 'asie', partout: 0.3, serre: 0.5, zones: [{ de: 100, a: 200, densite: 1, ecrans: 0.8 }, { de: 0, a: 300, densite: 0.1, serre: 0 }] };
    expect(densiteEn(conf, 150)).toEqual({ densite: 1, ecrans: 0.8, serre: 0.5 });
    expect(densiteEn(conf, 250)).toEqual({ densite: 0.1, ecrans: 0, serre: 0 });
    expect(densiteEn(conf, 350)).toEqual({ densite: 0.3, ecrans: 0, serre: 0.5 });
  });

  it('tire les étages manquants selon la surface', () => {
    const regles = [{ surface: 50, de: 2, a: 4 }, { surface: 1e6, de: 7, a: 13 }];
    expect([etagesParDefaut(regles, 30, 0), etagesParDefaut(regles, 30, 0.999), etagesParDefaut(regles, 500, 0)]).toEqual([2, 4, 7]);
  });

  it('comble la rue sans mordre le trottoir, un parc, une rue voisine ni un autre immeuble', () => {
    const rues = new Grille<number>(12);
    for (let z = -40; z <= 40; z += 3) rues.ajouter(200, z, 3);
    const pris = [[60, 8], [90, 8], [90, 30], [60, 30]];
    const l = comblerRue({ ...vide, conf: { jeu: 'asie', serre: 1 }, rues, batis: [{ an: pris, h: 10, y: 0, c: 0 }], parc: (x, z) => x > 300 && z < 0 });
    expect(l.length).toBeGreaterThan(40);
    for (const { an } of l)
      for (const [x = 0, z = 0] of an) {
        expect(Math.abs(z)).toBeGreaterThan(8.4);
        expect(Math.abs(x - 200)).toBeGreaterThan(3);
        expect(dansPolygone(x, z, [pris])).toBe(false);
        expect(x > 300.1 && z < 0).toBe(false);
      }
    expect(comblerRue({ ...vide, conf: { jeu: 'asie', serre: 0 } })).toEqual([]);
  });

  it('refuse un arbre dans un immeuble ou contre sa façade, et rien sur une carte sans immeuble de néons', () => {
    const libre = horsDesMurs([{ an: [[0, 0], [10, 0], [10, 30], [0, 30]] }]);
    expect([libre(5, 15), libre(-1, 15), libre(12, 15), libre(-2.6, 15), libre(5, 33)]).toEqual([false, false, false, true, true]);
    expect(horsDesMurs([])(5, 15)).toBe(true);
  });

  it('tient la foule derrière le trottoir où l’on roule, face à la route', () => {
    const place = { s: 200, rayon: 15, foule: 220 };
    const l = poserFoule(place, { rail, libre: (x) => Math.abs(x - 200) > 1 });
    expect(l.length * PAR_GROUPE).toBe(220);
    for (const g of l) {
      expect(Math.abs(g.z)).toBeGreaterThan(8);
      expect(Math.abs(g.x - 200)).toBeLessThan(29);
      expect(Math.cos(g.cap) * Math.sign(g.z)).toBeLessThan(0);
    }
  });

  it('pose enseignes, écran, viaduc et métro au-dessus du gabarit', () => {
    const m = new Assembleur();
    const batis = Array.from({ length: 12 }, (_, i) => ({ an: [[20 + i * 14, 9], [32 + i * 14, 9], [32 + i * 14, 22], [20 + i * 14, 22]], h: 24, y: 0, c: 0 }));
    const viaduc = { s: 300, angle: 90, portee: 40, largeur: 9, dessous: 5.6, metro: true };
    const poses: string[] = [];
    const bilan = poserNeons({
      conf: { jeu: 'asie', zones: [{ de: 0, a: 400, densite: 1 }], ecrans: [{ s: 60, cote: 'droite', largeur: 10, hauteur: 7, y: 7, motif: 'poissons' }], viaducs: [viaduc] },
      cases: rangerMots(lireJeu('asie')), batis, commerces: new Grille(12), maille: () => m, sol: () => 0, rail, proche, longueur: 400,
      poser: (nature: string) => void poses.push(nature), lueur: () => undefined,
    });
    expect(bilan).toMatchObject({ facades: 12, ecrans: 1, viaducs: 1 });
    expect(bilan.enseignes).toBeGreaterThan(12);
    const styles = new Set(Array.from({ length: (m.couleur?.length ?? 0) / 4 }, (_, i) => (m.couleur?.[i * 4 + 3] ?? 0) >> 4));
    for (const s of [STYLES.caisson, STYLES.ecran, STYLES.metro]) expect(styles.has(s)).toBe(true);
    // Rien au-dessus de la chaussée sous le gabarit.
    for (let i = 0; i < m.pos.length; i += 3) if (Math.abs(m.pos[i + 2] ?? 0) < 5) expect(m.pos[i + 1]).toBeGreaterThan(GABARIT);
    expect(tablier(viaduc, rail).y).toBeCloseTo(5.6);
  });

  it('peint l’arrêt et le grand carrefour dans la chaussée', () => {
    const quads: number[][][] = [];
    const r = { demi: 5.25, quad: (c: number[][]) => void quads.push(c) };
    peindreStop(r);
    const arret = quads.length;
    peindreCarrefour(r, 15);
    expect(arret).toBeGreaterThan(15);
    expect(quads.length - arret).toBeGreaterThan(40);
    for (const [u = 0] of quads.flat()) expect(Math.abs(u)).toBeLessThanOrEqual(5.25);
  });

  it('garde les mêmes rangs de style dans le nuanceur, et les motifs des écrans', () => {
    const code = readFileSync(new URL('../../src/drive/scene/villeNeon.ts', import.meta.url), 'utf8');
    expect(STYLES).toEqual({ mat: 0, caisson: 1, tube: 2, ecran: 3, metro: 4, lumiere: 5, foule: 6, grillage: 7, bande: 8, pneus: 9, stands: 10, guirlande: 11, lisiere: 12 });
    const piste = readFileSync(new URL('../../src/drive/scene/circuit.ts', import.meta.url), 'utf8');
    for (let k = 6; k <= 12; k += 1) expect(piste).toContain(`style == ${k} `);
    for (const s of ['style == 0', 'style == 1', 'style == 3', 'style == 4', 'code >> 4']) expect(code).toContain(s);
  });
});
