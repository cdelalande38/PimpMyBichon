import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { definesPort, PORT_STYLES } from '../../src/drive/scene/docks.ts';
import { BORDS, lireBord, obstacles } from '../../tools/maps/bords.mjs';
import { maillagesPermanent, maillagesTroncon } from '../../tools/maps/check.mjs';
import { Assembleur } from '../../tools/maps/maillage.mjs';
import { DOCKS, outils, pile, poserPort, viragesDuSol } from '../../tools/maps/port.mjs';
import { abordsDePiste, viragesDePiste } from '../../tools/maps/vibreurs.mjs';

const carte = JSON.parse(readFileSync('assets-src/maps/docks-yokohama/carte.json', 'utf8')) as { piste: Parameters<typeof abordsDePiste>[0]; port: object };

describe('port de commerce', () => {
  it('dessine chaque style que la fabrication pose', () => {
    for (const [nom, style] of Object.entries(DOCKS)) if (nom !== 'mat' && nom !== 'lumiere') expect(PORT_STYLES, nom).toContain(`style == ${style} )`);
    // Un style sans virgule de trop ni accolade perdue : le nuanceur ne se compile qu'au navigateur.
    expect(PORT_STYLES.split('{').length).toBe(PORT_STYLES.split('}').length);
  });

  it('passe les virages au nuanceur, et une liste neutre sans virage', () => {
    expect(definesPort({ place: [], virages: [[10, 40, 1, 25], [90, 120.5, -1, 30]] })).toEqual({ PMB_DOCKS_SOL: '', PMB_DOCKS_N: '2', PMB_DOCKS_VIRAGES: 'vec3(10.0,40.0,1.0),vec3(90.0,120.5,-1.0)' });
    expect(definesPort(undefined).PMB_DOCKS_N).toBe('1');
  });

  it('ne dessine d’une pile que ses faces visibles', () => {
    const un = new Assembleur();
    const huit = new Assembleur();
    const o = { x: 0, z: 0, ux: 1, uz: 0, ox: 0, oz: 1, y: 0 };
    expect(pile(outils(un, o), { n: 1, m: 1, h: () => 1, u: 0, w: 0, graine: 1 })).toBeGreaterThan(0);
    pile(outils(huit, o), { n: 2, m: 2, h: () => 2, u: 0, w: 0, graine: 1 });
    expect(huit.idx.length).toBeLessThan(un.idx.length * 8 * 0.7);
  });

  it('laisse un dégagement visible des deux côtés d’une route droite, et rien sur la chaussée', () => {
    const rail = Array.from({ length: 1201 }, (_, i) => [i, 0, 0]);
    const stations = rail.map((_, i) => i).filter((i) => i % 2 === 0);
    const abords = abordsDePiste(carte.piste, { rail, step: 1, stations, demi: rail.map(() => 6), boucle: false, longueur: 1200 });
    const maille = new Assembleur();
    const { place, objets } = poserPort({
      conf: { ...carte.port, bords: [{ de: 300, a: 600, cote: 'gauche', etages: [2, 4], rangs: 2 }], parcs: [], grues: [], portiques: [{ s: 700, route: true }], hangars: [], vrac: [] },
      virages: abords.virages, sw: abords.sw, longueur: 1200, boucle: false, pas: 2, step: 1, sections: [{ from: 0, to: 1200, width: 12 }],
      rail: (s: number) => { const i = Math.max(0, Math.min(1200, Math.round(s))); return { i, s: i, c: 0, x: i, y: 0, z: 0, tx: 1, tz: 0, e: 6 + (abords.sw[Math.round(i / 2)] ?? 0), ye: 0 }; },
      maille: () => maille, sol: () => 0, libre: (_x: number, z: number, m: number) => Math.abs(z) > 10.2 + m, lampe: () => {}, foule: () => {}, lueur: () => {},
      batiments: [], proche: (x: number, z: number) => ({ s: x, d: Math.abs(z) }), rive: () => Infinity, reflet: () => undefined,
    } as never);
    expect(objets.length).toBeGreaterThan(0);
    for (const cote of place) for (const v of cote) expect(v).toBeGreaterThan(3);
    // Au-dessus de la chaussée, seulement la poutre du portique : jamais plus bas que 5 m.
    for (let i = 0; i < maille.pos.length; i += 3) if (Math.abs(maille.pos[i + 2] ?? 0) < 5.8) expect((maille.pos[i + 1] ?? 0) < 0.2 || (maille.pos[i + 1] ?? 0) > 5).toBe(true);
  });

  it('recolle le virage qui passe la jointure d’une boucle, et le donne des deux côtés au nuanceur', () => {
    // Anneau de quatre droites de 100 m et quatre quarts de tour de 20 m de rayon ; départ au milieu d'un quart de tour.
    const pts: number[][] = [];
    const arc = 10 * Math.PI;
    const tour = 4 * (100 + arc);
    for (let i = 0; i <= Math.round(tour); i += 1) {
      const s = ((i * tour) / Math.round(tour) + 100 + arc / 2) % tour;
      const cote = Math.floor(s / (100 + arc));
      const u = s - cote * (100 + arc);
      const a = Math.max(0, u - 100) / 20;
      const [x, z] = [Math.min(u, 100) + 20 * Math.sin(a) - 50, -70 + 20 - 20 * Math.cos(a)];
      const f = (cote * Math.PI) / 2;
      pts.push([x * Math.cos(f) - z * Math.sin(f), 0, x * Math.sin(f) + z * Math.cos(f)]);
    }
    const pas = tour / Math.round(tour);
    const v = viragesDePiste(pts, pas, true, true);
    expect(v).toHaveLength(4);
    const dernier = v[3]!;
    expect(dernier.de).toBeLessThan(tour - 10);
    expect(dernier.a).toBeGreaterThan(tour + 10);
    const sol = viragesDuSol(v, tour);
    expect(sol).toHaveLength(5);
    expect(sol.some(([de = 0, a = 0]) => de < 0 && a > 10)).toBe(true);
  });

  it('arrête la voiture contre ce qui se voit : ni mur invisible, ni flanc dans le décor', () => {
    const dossier = 'public/assets/maps/docks-yokohama/';
    const r = JSON.parse(readFileSync(`${dossier}route.json`, 'utf8')) as MapRoute;
    const lire = (f: string) => new Uint8Array(readFileSync(dossier + f));
    const fixes = [r.permanent!, ...(r.permanent!.parts ?? [])].flatMap((p) => maillagesPermanent(lire(p.file)));
    // Le décor du port est dans le rôle « neon », que la fabrication ne mesure pas : c'est lui qu'on regarde ici.
    // La route est à plat : seuls les triangles qui descendent à hauteur de caisse comptent.
    const bas = (m: { positions: ArrayLike<number>; index: ArrayLike<number> | null }) => Uint32Array.from(Array.from({ length: m.index!.length / 3 }, (_, t) => [0, 1, 2].map((k) => m.index![t * 3 + k]!)).filter((t) => t.some((i) => m.positions[i * 3 + 1]! < BORDS.haut) && t.some((i) => m.positions[i * 3 + 1]! > BORDS.bas)).flat());
    const vus = [...r.chunks.flatMap((c) => maillagesTroncon(lire(c.file), c.origin)).filter((m) => m.role === 'neon').map((m) => ({ ...m, role: 'glissiere', index: bas(m) })), ...fixes];
    const vu = obstacles({ ...r, chunks: [] }, vus);
    const b = r.bords!;
    const ecarts = [vu.gauche, vu.droite].flatMap((l, c) => Array.from(l, (d, i) => {
      const s = (i + 0.5) * r.step;
      const demi = r.sections.find((q) => s <= q.to)!.width / 2;
      return { s: Math.round(s), cote: c, e: d - demi - lireBord(c ? b.droite : b.gauche, b.pas, s, true) - BORDS.garde };
    }));
    expect(ecarts.filter((q) => q.e < -BORDS.garde)).toEqual([]);
    // Un changement de largeur déclarée (12 ou 14 m) déplace la limite d'un mètre d'un coup : la glissière le rattrape en biais.
    expect(ecarts.filter((q) => !(q.e < 2))).toEqual([]);
    expect(ecarts.filter((q) => q.e > 1).length / ecarts.length).toBeLessThan(0.03);
  }, 60000);
});
