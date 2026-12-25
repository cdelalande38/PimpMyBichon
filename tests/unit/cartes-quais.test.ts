// Décor permanent d'une carte à quais et à monuments (tools/maps/quais.mjs, volumes.mjs, arches.mjs,
// reperes.mjs, immeubles.mjs, permanent.mjs) : ce que la géométrie promet à l'app, sur de petits cas.

import { describe, expect, it } from 'vitest';
import { Mesh, Vector3 } from 'three';
import { tracerArches } from '../../tools/maps/arches.mjs';
import { ecrireObjets } from '../../tools/maps/maillage.mjs';
import { batirImmeubles, cotesVus, ETAGE, etager, REZ } from '../../tools/maps/immeubles.mjs';
import { bandeRoute, surPont } from '../../tools/maps/permanent.mjs';
import { couperTerrain, preparerQuais, tracerQuais } from '../../tools/maps/quais.mjs';
import { condenser, construireReperes, partCouverte } from '../../tools/maps/reperes.mjs';
import { cercle, contour, retrait, STYLES, volume, Volumes } from '../../tools/maps/volumes.mjs';
import { Assembleur } from '../../tools/maps/maillage.mjs';
import { STYLES_PIERRE } from '../../src/drive/scene/pierre.ts';

const RECT = contour([[0, 0], [20, 0], [20, 10], [0, 10]]);

/** Volume signé d'un maillage fermé : positif quand toutes ses faces regardent dehors. */
function volumeSigne(m: { pos: number[]; idx: number[] }): number {
  const p = (i: number) => new Vector3(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]);
  let v = 0;
  for (let k = 0; k < m.idx.length; k += 3) v += p(m.idx[k] as number).dot(p(m.idx[k + 1] as number).cross(p(m.idx[k + 2] as number))) / 6;
  return v;
}
const styles = (m: { couleur?: number[] }) => new Set((m.couleur ?? []).filter((_, i) => i % 4 === 3).map((v) => v & 31));
const bornes = (m: { pos: number[] }, axe: number) => {
  const v = m.pos.filter((_, i) => i % 3 === axe);
  return [Math.min(...v), Math.max(...v)] as const;
};

describe('volumes', () => {
  it('l’outil et la matière numérotent les styles de la même façon', () => {
    expect(STYLES_PIERRE).toEqual(STYLES);
    // Cinq bits de style, trois de mise en lumière : le tout tient dans l'octet d'opacité.
    expect(Math.max(...Object.values(STYLES))).toBeLessThan(32);
    const m = new Volumes();
    m.lumiere = 7;
    m.peindre('#ffffff', 'dentelle');
    expect(m.peinture[3]).toBe(STYLES.dentelle + 7 * 32);
  });

  it.each([
    ['plat', 0, 2000],
    ['pyramide', 6, 800 + 400],
    ['pignon', 6, 800 + 600],
    ['croupe', 6, 800 + 500],
    ['mansarde', 3, 1400 + 400],
  ])('le toit « %s » ferme le volume, faces dehors', (toit, ht, attendu) => {
    const m = new Volumes();
    volume(m, { an: RECT, y0: 0, y1: 10, toit, ht });
    // Le dessous n'est pas écrit : posé à y = 0, il ne compte pas dans le volume signé.
    expect(volumeSigne(m)).toBeGreaterThan(attendu * 0.82);
    expect(volumeSigne(m)).toBeLessThan(attendu * 1.18);
    expect(bornes(m, 1)).toEqual([0, 10]);
  });

  it('un contour rentré reste dedans, et se dit impossible quand il se replie', () => {
    expect(retrait(RECT, 2)).toEqual([[2, 2], [18, 2], [18, 8], [2, 8]]);
    expect(retrait(RECT, 6)).toBeNull();
    // Un côté mitoyen ne recule pas.
    expect(retrait(RECT, [0, 2, 2, 2])).toEqual([[2, 0], [18, 0], [18, 8], [2, 8]]);
  });

  it('le fichier rend les positions au 1/64 de mètre près, avec teintes et styles', async () => {
    const m = new Volumes();
    volume(m, { an: RECT.map(([x = 0, z = 0]) => [x + 700.33, z - 80.21]), y0: 31.7, y1: 47.2, mur: { style: 'fenetres', teinte: '#d9cdb4' } });
    const { bytes, triangles } = ecrireObjets('essai', [{ nom: 'case_0_0', role: 'pierre', maille: m }]);
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
    const o = gltf.scene.getObjectByName('case_0_0') as Mesh;
    expect(triangles).toBe(m.triangles);
    const p = o.geometry.getAttribute('position');
    gltf.scene.updateMatrixWorld(true);
    const v = new Vector3();
    for (let i = 0; i < p.count; i += 1) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      for (const k of [0, 1, 2]) expect(Math.abs(v.getComponent(k) - (m.pos[i * 3 + k] as number))).toBeLessThanOrEqual(1 / 128 + 1e-4);
    }
    const c = o.geometry.getAttribute('color');
    expect(Math.round(c.getW(0) * 255)).toBe(STYLES.fenetres);
    expect(Math.round(c.getX(0) * 255)).toBe(0xd9);
    expect((o.material as { name: string }).name).toBe('pierre');
  });
});

describe('quais', () => {
  // Fleuve de 60 m de large, est-ouest ; quai haut à 8 m, atteint 20 m après la rive nord, au ras de l'eau au sud.
  const fleuve = [{ y: 0, anneaux: [[[-400, 0], [400, 0], [400, 60], [-400, 60]]] }];
  const relief = (_x: number, z: number) => (z < 30 ? Math.min(8, 1 + Math.max(0, -z) * 0.35) : 8);
  const q = preparerQuais(fleuve, relief, { berge: 2.3 });

  it('le terrain s’arrête au mur haut : eau, berge basse, puis quai', () => {
    expect(q.niveau).toBe(0);
    expect(q.hauteur(0, 30)).toBeLessThan(0);
    const nord = q.en(0, -3) as { d: number; f: number; w: number; haut: number };
    expect(nord.d).toBeCloseTo(3, 1);
    expect(nord.w).toBeGreaterThan(6);
    expect(nord.f).toBeLessThan(0);
    expect(q.hauteur(0, -3)).toBeCloseTo(2.3, 5);
    expect(q.hauteur(0, -40)).toBeCloseTo(8, 1);
    // Au sud, le quai haut tombe dans l'eau : pas de berge.
    expect((q.en(0, 63) as { w: number }).w).toBe(0);
    expect(q.en(0, 400)).toBeNull();
  });

  it('les murs tournent leur face vers l’eau et le parapet s’ouvre sous un pont', () => {
    const m = new Volumes();
    const trace = tracerQuais(q, { maille: () => m, sol: (x, z) => q.hauteurHaute(x, z), utile: (x) => Math.abs(x) < 200, ouvert: (x) => Math.abs(x) < 10 });
    expect(trace.longueur).toBeGreaterThan(700);
    const plein = trace.parapets.flat();
    expect(plein.some((s) => !s.plein && Math.abs(s.x) < 9)).toBe(true);
    expect(plein.filter((s) => Math.abs(s.x) > 11).every((s) => s.plein)).toBe(true);
    const n = m.normales();
    let vers = 0;
    for (let i = 0; i < m.pos.length / 3; i += 1) {
      // Mur bas de la rive nord : la normale regarde le sud (l'eau).
      if (Math.abs(m.pos[i * 3 + 2] as number) < 0.01 && (m.pos[i * 3 + 1] as number) < 0 && Math.abs(n[i * 3 + 2] as number) > 0.9) vers += Math.sign(n[i * 3 + 2] as number);
    }
    expect(vers).toBeGreaterThan(10);
    // Dans l'ouverture, rien ne monte au niveau de la chaussée (quai à 8 m).
    for (let i = 0; i < m.idx.length; i += 3) {
      const t = m.idx.slice(i, i + 3);
      const x = t.map((k) => m.pos[k * 3] as number);
      if (Math.min(...x) < 0 && Math.max(...x) > 0) expect(Math.max(...t.map((k) => m.pos[k * 3 + 1] as number))).toBeLessThan(7.7);
    }
  });

  it('un triangle de terrain à cheval sur le bord est coupé, pas gardé ni ôté', () => {
    const te = new Assembleur();
    te.tri(te.sommet(0, 5, -10), te.sommet(10, 5, -10), te.sommet(5, 5, 10));
    const avant = volumeSigne(te);
    couperTerrain(te, (_x, z) => z, () => 7);
    expect(avant).not.toBe(0);
    expect(Math.min(...te.pos.filter((_, i) => i % 3 === 2))).toBeCloseTo(0, 1);
    expect(te.pos.filter((_, i) => i % 3 === 1)).toContain(7);
  });
});

describe('ponts', () => {
  const pont = { id: 'essai', largeur: 14, genre: 'pierre' as const, travees: 3, neon: '#ffb347' };

  it('le tablier relie les deux rives, les arches laissent passer l’eau', () => {
    const [m, f] = [new Volumes(), new Volumes()];
    tracerArches(m, f, pont, { a: { x: 0, z: 0 }, b: { x: 90, z: 0 }, ya: 8, yb: 8.4, eau: 0, vide: undefined });
    expect(bornes(m, 0)[0]).toBeLessThan(1);
    expect(bornes(m, 0)[1]).toBeGreaterThan(89);
    expect(bornes(m, 1)[0]).toBeLessThan(0);
    expect(styles(m).has(STYLES.lueur)).toBe(true);
    // Deux piles dans l'eau pour trois travées : ailleurs, rien ne touche l'eau.
    const pieds = new Set<number>();
    for (let i = 0; i < m.pos.length / 3; i += 1) if ((m.pos[i * 3 + 1] as number) < 0.2) pieds.add(Math.round((m.pos[i * 3] as number) / 30));
    expect([...pieds].every((k) => k >= 0 && k <= 3)).toBe(true);
    expect(m.triangles + f.triangles).toBeLessThan(2500);
  });

  it('le parapet et ses lanternes s’ouvrent là où la route sort du pont', () => {
    const m = new Volumes();
    tracerArches(m, new Volumes(), pont, { a: { x: 0, z: 0 }, b: { x: 90, z: 0 }, ya: 8, yb: 8, eau: 0, vide: () => [2, 20, 8.1] });
    const haut = (cote: number) => {
      let y = 0;
      for (let i = 0; i < m.pos.length; i += 3) if ((m.pos[i + 2] as number) * cote > 3) y = Math.max(y, m.pos[i + 1] as number);
      return y;
    };
    expect(haut(-1) - haut(1)).toBeGreaterThan(3);
  });

  it('la route du parcours réserve sa bande sur le pont qu’elle prend', () => {
    const p = { o: pont, a: { x: 0, z: 0 }, b: { x: 90, z: 0 }, L: 90, dx: 1, dz: 0 };
    const profils = Array.from({ length: 40 }, (_, i) => ({ p: [i * 3 - 10, 8, 1], n: [0, 1], e: 4, ye: 8.1 }));
    expect(bandeRoute(p, profils)?.(45)).toEqual([-3, 5, 8.09]);
    expect(bandeRoute(p, profils.map((q) => ({ ...q, p: [q.p[0] as number, 8, 40] })))).toBeUndefined();
    expect(surPont([p], 45, 6)).toBe(true);
    expect(surPont([p], 45, 9)).toBe(false);
  });
});

describe('repères', () => {
  const proj = { forward: (lon: number, lat: number) => [lon * 1000, lat * 1000] as [number, number] };
  const carre = (x: number, y: number, r: number) => [[-r, -r], [r, -r], [r, r], [-r, r], [-r, -r]].map(([a = 0, b = 0]) => ({ lon: (x + a) / 1000, lat: (y + b) / 1000 }));

  it('condense OpenStreetMap : parties gardées, contour général et sous-sol écartés', () => {
    const brut = {
      elements: [
        { type: 'way', id: 1, tags: { building: 'yes', height: '40' }, geometry: carre(0, 0, 20) },
        { type: 'way', id: 2, tags: { 'building:part': 'yes', height: '30 m', min_height: '10', 'roof:shape': 'dome', 'roof:height': '8', 'roof:colour': '#C90' }, geometry: carre(0, 0, 8) },
        { type: 'way', id: 3, tags: { building: 'yes', 'building:levels': '4', layer: '-1' }, geometry: carre(4, 0, 8) },
        { type: 'way', id: 4, tags: { building: 'yes', 'building:levels': '5' }, geometry: carre(60, 0, 8) },
        { type: 'way', id: 5, tags: { building: 'yes', height: '9' }, geometry: carre(400, 0, 8) },
      ],
    };
    const v = condenser(brut, proj, { lon: 0, lat: 0, rayon: 100, etage: 3 });
    expect(v.map((x) => x.w)).toEqual([2, 4]);
    expect(v[0]).toMatchObject({ h: 30, b: 10, t: 'dome', r: 8, k: '#cc9900' });
    expect(v[1]).toMatchObject({ h: 15 });
  });

  it('place un repère par sa longitude et sa latitude, et prend la place du bâtiment d’origine', () => {
    const ctx = { versCarte: (lon: number, lat: number) => [lon * 1000, -lat * 1000], projete: (e: number, n: number) => [e, -n], sol: () => 12, batiments: [RECT] };
    const { objets, emprises } = construireReperes(
      [{ id: 'essai', lon: 0.5, lat: 0, axe: 90, portee: 3000, volumes: [{ boite: [-10, -4, 10, 4], a: 20 }, { rond: [0, 0, 3], de: 20, a: 30, toit: 'dome', ht: 6 }] }],
      null,
      ctx,
    );
    expect(objets).toHaveLength(1);
    expect(objets[0]).toMatchObject({ nom: 'repere_essai', role: 'pierre', portee: 3000 });
    const m = (objets[0] as { maille: Volumes }).maille;
    // Axe à 90° : la grande longueur va du nord au sud.
    expect(bornes(m, 0)).toEqual([496, 504]);
    expect(bornes(m, 2)).toEqual([-10, 10]);
    expect(bornes(m, 1)[1]).toBeCloseTo(42, 5);
    expect(emprises).toHaveLength(1);
    expect(partCouverte(contour([[495, -8], [505, -8], [505, 8], [495, 8]]), emprises)).toBeGreaterThan(0.6);
    expect(partCouverte(contour([[600, 0], [610, 0], [610, 8], [600, 8]]), emprises)).toBe(0);
  });

  it('un repère peut porter l’altitude du plan (« altitude ») au lieu de suivre le terrain', () => {
    const ctx = { versCarte: (lon: number, lat: number) => [lon * 1000, -lat * 1000], projete: (e: number, n: number) => [e, -n], sol: () => 12, batiments: [], zero: 10 };
    const { objets } = construireReperes([{ id: 'roc', lon: 0, lat: 0, axe: 0, altitude: 60, volumes: [{ boite: [-5, -5, 5, 5], a: 20 }] }], null, ctx);
    expect(bornes((objets[0] as { maille: Volumes }).maille, 1)[1]).toBeCloseTo(70, 5);
  });

  it('une tour ajourée s’affine en montant, à claire-voie', () => {
    const ctx = { versCarte: () => [0, 0], projete: (e: number, n: number) => [e, n], sol: () => 0, batiments: [] };
    const { objets, emprises } = construireReperes(
      [{ id: 'fer', lon: 0, lat: 0, osm: false, tour: { profil: [[0, 30, 10], [60, 10, 6], [120, 3, 3]], niveaux: [0, 20, 40, 60, 80, 100, 120], sommet: 120 } }],
      null,
      ctx,
    );
    const f = (objets.find((o) => o.role === 'treillis') as { nom: string; maille: Volumes });
    expect(f.nom).toBe('repere_fer_fer');
    expect(styles(f.maille)).toEqual(new Set([STYLES.dentelle]));
    const large = (h: number) => Math.max(...f.maille.pos.filter((_, i) => i % 3 === 0 && Math.abs((f.maille.pos[i + 1] as number) - h) < 0.01));
    expect(large(0)).toBeCloseTo(30, 5);
    expect(large(60)).toBeCloseTo(10, 5);
    expect(large(20)).toBeGreaterThan(large(40));
    expect(large(120)).toBeCloseTo(3, 5);
    // Le bâtiment plein que la base de données dessine sous la tour disparaît, pas son voisin.
    expect(partCouverte(contour([[-10, -10], [10, -10], [10, 10], [-10, 10]]), emprises)).toBeGreaterThan(0.9);
    expect(partCouverte(contour([[200, 0], [210, 0], [210, 8], [200, 8]]), emprises)).toBe(0);
  });
});

describe('immeubles de pierre', () => {
  const bati = (x: number, z: number, h: number) => ({ an: contour([[x, z], [x + 14, z], [x + 14, z + 12], [x, z + 12]]), h, y: 0, bas: -1, graine: 0.4, devant: true, boutique: false, annexe: false });

  it('cale la hauteur sur des étages entiers', () => {
    expect(etager(20)).toEqual({ h: REZ + 5 * ETAGE, n: 5 });
    expect(etager(5).n).toBe(1);
  });

  it('ne garde que les murs vus de la route', () => {
    const batis = [bati(0, 0, 18), bati(0, -40, 12), bati(0, -80, 70)].map((b) => ({ ...b, egout: b.h }));
    // Route au sud : le premier rang cache le deuxième, plus bas ; le troisième, plus haut, dépasse.
    const vus = cotesVus(batis, [[7, 40, 3]]);
    const sud = (k: number) => (batis[k] as { an: number[][] }).an.findIndex((p, i, an) => (p[1] as number) === (an[(i + 1) % an.length] as number[])[1] && Math.max(...an.map((q) => q[1] as number)) === p[1]);
    expect(vus[0]?.[sud(0)]).toBe(1);
    expect([...(vus[0] as Uint8Array)].reduce((s, v) => s + v, 0)).toBe(1);
    expect([...(vus[1] as Uint8Array)].some(Boolean)).toBe(false);
    expect(vus[2]?.[sud(2)]).toBe(1);
  });

  it('au-dessus de 29 m, les souches se posent sur le toit plat, sans flotter ; sur des tuiles, elles partent du versant', () => {
    /** Ce qui dépasse le toit d'une paire de mitoyens ; une souche sur cinq manque, d'où plusieurs paires. */
    const depasse = (h: number, facades?: 'ocre' | 'enduits') => Math.max(...[0, 3, 6, 9, 12].map((x) => {
      const m = new Volumes();
      batirImmeubles([bati(x, 0, h), bati(x + 14, 0, h)], () => m, [[14, 60, 3], [-60, 6, 3], [90, 6, 3], [14, -60, 3]], facades);
      return Math.max(...m.pos.filter((_, i) => i % 3 === 1));
    })) - etager(h).h;
    expect(depasse(40)).toBeCloseTo(1.7, 1);
    expect(depasse(40, 'enduits')).toBeCloseTo(1.7, 1);
    expect(depasse(20, 'enduits')).toBeCloseTo(depasse(20), 5);
    expect(depasse(20, 'ocre')).toBeCloseTo(2.9, 1);
  });

  it('sur la Riviera, le toit est plat à parapet, et rien à portée de roue ne dépasse de 60 cm', () => {
    const m = new Volumes();
    batirImmeubles([bati(0, 0, 20)], () => m, [[7, 18, 3], [-20, 6, 3], [34, 6, 3], [7, -30, 3]], 'riviera');
    expect(m.triangles).toBeGreaterThan(20);
    expect(styles(m).has(STYLES.comble)).toBe(false);
    // Façade à z = 12, sous 3 m : devanture et store.
    expect(Math.max(...m.pos.filter((_, i) => i % 3 === 2 && (m.pos[i - 1] as number) < 3))).toBeLessThan(12.6);
  });

  it('sur la Riviera, une souche part du haut du mur, et une tour a un socle à vitrines', () => {
    for (const h of [12, 20, 40])
      for (const x of [0, 3, 6, 9, 12]) {
        const m = new Volumes();
        batirImmeubles([bati(x, 0, h), bati(x + 14, 0, h)], () => m, [[14, 60, 3], [-60, 6, 3], [90, 6, 3], [14, -60, 3]], 'riviera');
        // Sommets de la souche : à cheval sur le mur commun, à moins de 40 cm de part et d'autre.
        const y = m.pos.filter((_, i) => i % 3 === 1 && Math.abs((m.pos[i - 1] as number) - x - 14.35) < 0.31 && (m.pos[i + 1] as number) > 2 && (m.pos[i + 1] as number) < 10);
        if (y.length) expect(Math.min(...y)).toBeLessThan(etager(h, 40).h);
      }
    const m = new Volumes();
    batirImmeubles([{ ...bati(0, 0, 40), boutique: true }], () => m, [[7, 60, 3]], 'riviera');
    // Bleu de la teinte : 243, devanture d'immeuble ; 250, tour.
    const bas = (bleu: number) => Math.min(...m.pos.filter((_, i) => i % 3 === 1 && (m.couleur as number[])[((i - 1) / 3) * 4 + 2] === bleu && ((m.couleur as number[])[((i - 1) / 3) * 4 + 3] as number) % 32 === STYLES.immeuble));
    expect(bas(243)).toBe(-1);
    expect(bas(250)).toBeCloseTo(REZ + ETAGE);
  });

  it('deux immeubles mitoyens n’ont pas de mur entre eux', () => {
    const m = new Volumes();
    batirImmeubles([bati(0, 0, 20), bati(14, 0, 20)], () => m, [[14, 60, 3], [-60, 6, 3], [90, 6, 3], [14, -60, 3]]);
    // Façade : style « immeuble », jamais dans le plan commun x = 14.
    for (let k = 0; k < m.idx.length; k += 3) {
      const t = [0, 1, 2].map((j) => m.idx[k + j] as number);
      const facade = ((m.couleur as number[])[(t[0] as number) * 4 + 3] as number) % 32 === STYLES.immeuble;
      if (facade) expect(t.every((i) => Math.abs((m.pos[i * 3] as number) - 14) < 0.01)).toBe(false);
    }
    expect(styles(m).has(STYLES.comble)).toBe(true);
  });

  it('un cercle garde son sens trigonométrique', () => {
    const c = cercle(0, 0, 5, 8);
    expect(c).toHaveLength(8);
    const [a, b] = [c[0] as number[], c[1] as number[]];
    expect((a[0] as number) * (b[1] as number) - (a[1] as number) * (b[0] as number)).toBeGreaterThan(0);
  });
});
