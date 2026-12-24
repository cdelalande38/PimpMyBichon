// Ville à remparts et à coupoles (tools/maps/remparts.mjs, coupoles.mjs), relief réglé à la main (nivellement.mjs),
// trous comblés (comblement.mjs), route sous son propre pont (couverture.mjs), pavés et neige (src/drive/scene/).

import { describe, expect, it } from 'vitest';
import { comblerTrous } from '../../tools/maps/comblement.mjs';
import { boule, bulbe, MOTIFS, octet } from '../../tools/maps/coupoles.mjs';
import { chausseeCouverte, solSurChaussee } from '../../tools/maps/couverture.mjs';
import { Assembleur } from '../../tools/maps/maillage.mjs';
import { altitudeProfil, niveler, surface } from '../../tools/maps/nivellement.mjs';
import { creneaux, tourRempart, tracerRemparts } from '../../tools/maps/remparts.mjs';
import { STYLES, Volumes } from '../../tools/maps/volumes.mjs';
import { validateRoute } from '../../src/data/maps.ts';
import { createRain } from '../../src/drive/scene/ciel.ts';
import { formSignCells, SIGN_ITEMS } from '../../src/drive/scene/enseignes.ts';
import { conditionPaves } from '../../src/drive/scene/hiver.ts';
import { createNightUniforms } from '../../src/drive/scene/materiaux.ts';
import { globesGeometry, LANTERNE } from '../../src/drive/scene/quais.ts';

const styles = (m: { couleur?: number[] }) => new Set((m.couleur ?? []).filter((_, i) => i % 4 === 3).map((v) => v & 31));
const axe = (m: { pos: number[] }, k: number) => m.pos.filter((_, i) => i % 3 === k);
const contexte = (sol: (x: number, z: number) => number = () => 0) => ({ P: (u: number, v: number) => [u, v], sol, axe: 0, emprises: [] as number[][][] });

describe('remparts', () => {
  const carre = { contour: [0, 0, 60, 0, 60, 60, 0, 60], h: [12, 12, 12, 12] };

  it('suit le terrain, garde sa hauteur aux angles et laisse ouvert un côté demandé', () => {
    const c = contexte((x) => x * 0.05);
    const [plein, ouvert] = [new Volumes(), new Volumes()];
    tracerRemparts(plein, carre, c);
    tracerRemparts(ouvert, { ...carre, sauf: [0] }, contexte());
    expect(c.emprises).toHaveLength(4);
    expect(ouvert.triangles).toBeLessThan(plein.triangles);
    const y = axe(plein, 1);
    expect(Math.min(...y)).toBeLessThan(-1);
    expect(Math.max(...y)).toBeCloseTo(12 + 3 + 2.3, 1);
    expect(styles(plein).has(STYLES.brique)).toBe(true);
  });

  it('donne le même mur quel que soit le sens du contour', () => {
    const [a, b] = [new Volumes(), new Volumes()];
    tracerRemparts(a, carre, contexte());
    tracerRemparts(b, { ...carre, contour: [0, 60, 60, 60, 60, 0, 0, 0] }, contexte());
    const etendue = (m: Volumes) => [0, 2].flatMap((k) => [Math.min(...axe(m, k)), Math.max(...axe(m, k))].map((v) => Math.round(v * 100) / 100));
    expect(etendue(a)).toEqual(etendue(b));
  });

  it('taille des créneaux à deux pointes et une entaille', () => {
    const m = new Volumes();
    creneaux(m, [0, 0], [27, 0], 10, 10);
    const y = new Set(axe(m, 1).map((v) => Math.round((v - 10) * 100) / 100));
    expect([...y].sort((a, b) => a - b)).toEqual([0, 1.47, 2.3]);
  });

  it('élève une tour jusqu’à une boule dorée', () => {
    const m = new Volumes();
    tourRempart(m, { u: 0, v: 0, cote: 12, corps: 18, etages: [4], tente: 7, fleche: 3 }, contexte());
    expect(Math.max(...axe(m, 1))).toBeGreaterThan(30);
    expect(styles(m).has(STYLES.tuiles)).toBe(true);
    expect(styles(m).has(STYLES.or)).toBe(true);
  });
});

describe('coupoles', () => {
  it('garde la hauteur et l’ampleur demandées, pour chaque dessin', () => {
    for (const motif of Object.keys(MOTIFS) as Array<keyof typeof MOTIFS>) {
      const m = new Volumes();
      bulbe(m, 5, -3, 10, 2, 6, { motif, a: '#ffffff', b: '#208040' });
      expect(Math.min(...axe(m, 1))).toBeCloseTo(10);
      expect(Math.max(...axe(m, 1))).toBeCloseTo(16);
      const large = Math.max(...axe(m, 0)) - 5;
      expect(large).toBeGreaterThan(1.85);
      expect(large).toBeLessThan(2.15);
      expect(styles(m)).toEqual(new Set([STYLES.bulbe]));
    }
  });

  it('range deux couleurs sur deux octets, et dore les boules', () => {
    expect(octet('#ffffff')).toBe(255);
    expect(octet('#000000')).toBe(0);
    const m = new Volumes();
    boule(m, 0, 0, 0, 0.5);
    expect(styles(m)).toEqual(new Set([STYLES.or]));
  });
});

describe('nivellement', () => {
  it('interpole le profil, et le referme sur une boucle', () => {
    const p = [[0, 0], [100, 10], [200, 4]];
    expect(altitudeProfil(p, 50)).toBeCloseTo(5);
    expect(altitudeProfil(p, 999)).toBe(4);
    expect(altitudeProfil(p, 250, 300)).toBeCloseTo(2);
    expect(altitudeProfil(p, 300, 300)).toBeCloseTo(0);
  });

  const pts = [[0, 0, 0], [100, 0, 5], [0, 100, 5], [100, 100, 10], [50, 50, 5]];

  it('passe par les points cotés sans les dépasser', () => {
    const h = surface(pts);
    for (const [x = 0, z = 0, y = 0] of pts) expect(Math.abs(h(x, z) - y)).toBeLessThan(0.3);
    expect(h(5000, 5000)).toBeLessThanOrEqual(10);
    expect(() => surface([[0, 0, 1], [0, 0, 2], [0, 0, 3]])).toThrow('confondus');
  });

  it('règle le relief proche, laisse le lointain, et descend le seul bassin', () => {
    const rond = (r: number) => [0, 0, r, 0, r, r, 0, r];
    const d = {
      couloir: { pas: 10, suites: [[0, 0, 2]], dm: [900, 900] },
      lointain: { proche: { i0: 0, j0: 0, nx: 2, pas: 2000, dm: [900, 900] } },
      lacs: [{ y: 80, anneaux: [rond(40)] }, { y: 80, anneaux: [rond(400)] }],
    };
    niveler(d, pts);
    expect(d.couloir.dm.every((v) => v < 30)).toBe(true);
    expect(d.lointain.proche.dm[0]).toBeLessThan(30);
    expect(d.lointain.proche.dm[1]).toBe(900);
    expect(d.lacs[0]?.y).toBeLessThan(5);
    expect(d.lacs[1]?.y).toBe(80);
  });
});

describe('trous du terrain', () => {
  const plaque = (x0: number, x1: number, m = new Assembleur()) => {
    m.quad(m.sommet(x0, 0, 0), m.sommet(x0, 0, 40), m.sommet(x1, 0, 40), m.sommet(x1, 0, 0));
    return m;
  };

  it('comble le jour entre deux bandes, et lui seul', () => {
    const m = plaque(24, 40, plaque(0, 16));
    const n = comblerTrous([m], [[20, 20]], 12, () => m, () => 0);
    expect(n).toBeGreaterThan(30);
    const ajoutes = axe(m, 0).slice(8);
    expect(Math.min(...ajoutes)).toBeGreaterThanOrEqual(14);
    expect(Math.max(...ajoutes)).toBeLessThanOrEqual(26);
    expect(comblerTrous([plaque(0, 40)], [[20, 20]], 12, () => m, () => 0)).toBe(0);
  });

  it('ne comble pas là où on le refuse, et ôte un pli vu de dessous', () => {
    const m = plaque(24, 40, plaque(0, 16));
    expect(comblerTrous([m], [[20, 20]], 12, () => null, () => 0)).toBe(0);
    const avant = m.triangles;
    m.tri(m.sommet(2, 1, 2), m.sommet(6, 1, 2), m.sommet(2, 1, 6));
    comblerTrous([m], [[20, 20]], 12, () => null, () => 0);
    expect(m.triangles).toBe(avant);
  });
});

describe('route qui passe sous son propre pont', () => {
  // Aller à l'altitude 0 le long de X, demi-tour au loin, retour par-dessus à `haut` mètres.
  const passage = (haut: number, ground: string) => {
    const rail: number[] = [];
    for (let x = -20; x <= 20; x += 2) rail.push(x, 0, 0);
    for (let z = -20; z <= 20; z += 2) rail.push(0, haut, z);
    const n = 21 * 2;
    const route = { rail, step: 2, loop: false, length: 2 * (rail.length / 3 - 1), sections: [{ from: 0, to: n - 2, ground: 'sol', width: 6 }, { from: n, to: 84, ground, width: 6 }] };
    const dalle = { role: 'ouvrage', positions: [-3, haut - 0.8, -20, -3, haut - 0.8, 20, 3, haut - 0.8, 20, 3, haut - 0.8, -20], index: [0, 1, 2, 0, 2, 3] };
    return [route, [dalle]] as [typeof route, Array<typeof dalle>];
  };
  const dessous = (r: { couverts?: Array<{ s: number }>; fautes?: Array<{ s: number }> }) => (r.couverts ?? r.fautes ?? []).filter((c) => c.s < 40).length;

  it('accepte le tablier au gabarit, refuse le même trop bas ou qui n’est pas un pont', () => {
    expect(dessous(chausseeCouverte(...passage(7, 'pont')))).toBe(0);
    expect(dessous(chausseeCouverte(...passage(3, 'pont')))).toBeGreaterThan(0);
    expect(dessous(chausseeCouverte(...passage(7, 'sol')))).toBeGreaterThan(0);
    expect(dessous(solSurChaussee(...passage(7, 'pont')))).toBe(0);
  });

  it('voit une lame de terrain presque verticale en travers de la chaussée, pas la même coupée sous le tablier', () => {
    const route = { rail: [0, 0, 0, 10, 0, 0, 20, 0, 0], step: 10, loop: false, length: 20, sections: [{ from: 0, to: 20, ground: 'pont', width: 8 }] };
    const chaussee = { role: 'chaussee', positions: [0, 0, -4, 0, 0, 4, 20, 0, 4, 20, 0, -4], index: [0, 1, 2, 0, 2, 3] };
    const lame = (haut: number) => ({ role: 'terrain', positions: [10.3, -8, -3, 10.31, haut, 0, 10.3, -8, 3], index: [0, 1, 2] });
    expect(solSurChaussee(route, [chaussee, lame(0.14)]).fautes).toMatchObject([{ s: 10, role: 'terrain', dy: 0.14 }]);
    expect(solSurChaussee(route, [chaussee, lame(-0.9)]).fautes).toEqual([]);
  });
});

describe('pavés, enseignes, globes et neige', () => {
  it('n’accepte que des nombres pour les portions pavées, écrites dans un nuanceur', () => {
    expect(conditionPaves([[0, 440], [3880, 4123]])).toBe('( s > 0.0 && s < 440.0 ) || ( s > 3880.0 && s < 4123.0 )');
    for (const paves of [['0); discard'], [[1, '2']], [[5, 2]], 12]) expect(() => validateRoute({ paves }, { id: 'essai' })).toThrow('paves');
  });

  it('ne montre l’étoile que sur une carte qui s’en sert', () => {
    const etoile = SIGN_ITEMS.indexOf('★');
    expect(formSignCells({ boutique: '★' })).toContain(etoile);
    expect(formSignCells({ boutique: '>>>' })).not.toContain(etoile);
    expect(formSignCells({})).toHaveLength(3);
  });

  it('candélabre : les globes brillent à la hauteur de la lumière, le fût non', () => {
    const g = globesGeometry();
    const [p, e] = [g.getAttribute('position'), g.getAttribute('pmbEmit')];
    const brille = Array.from({ length: p.count }, (_, i) => i).filter((i) => e.getX(i) > 0).map((i) => p.getY(i));
    expect(Math.min(...brille)).toBeGreaterThan(LANTERNE.height - 0.6);
    expect(Math.max(...brille)).toBeLessThan(LANTERNE.height + 0.6);
    expect((g.index?.count ?? p.count) / 3).toBeLessThan(200);
  });

  it('les flocons montrent leur face à la caméra : à l’envers, ils sont éliminés et la neige ne se voit pas', () => {
    const { material } = createRain(4, createNightUniforms());
    expect(material.vertexShader).toContain('vec3 right = normalize( cross( vec3( 0.0, 1.0, 0.0 ), view ) );\n    vec3 up = cross( view, right );');
    expect(material.uniforms.pmbLamps).toBeDefined();
    material.dispose();
  });
});
