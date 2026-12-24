// Relief des cartes hors de France (tools/maps/fournisseurs/relief.mjs) et ce qui l'entoure dans fetch.mjs :
// lecture des tuiles, interpolation, lissage du relief mondial, trous (jamais 0 à terre en silence), second
// service d'OpenStreetMap, routes numérotées. Aucun réseau : les réponses sont fabriquées ici.

import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { altitudesManquantes, comblerRelief, lecteur, poserAltitudes, serrer } from '../../tools/maps/fetch.mjs';
import { distanceEnMer } from '../../tools/maps/geom2d.mjs';
import { filtrerOverpass } from '../../tools/maps/enrichissement.mjs';
import { creer, enAgglomeration, projectionLocale } from '../../tools/maps/fournisseurs/osm.mjs';
import { choisirRelief } from '../../tools/maps/fournisseurs/relief.mjs';

const dir = mkdtempSync(join(tmpdir(), 'pmb-relief-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

type Lire = Parameters<ReturnType<typeof choisirRelief>['altitudes']>[0]['lire'];

describe('sources de relief', () => {
  it('garde l’IGN à défaut, et tient ses mélanges avec « sans donnée » pour des trous', async () => {
    const r = choisirRelief({});
    expect(r.nom).toBe('ign');
    const lire: Lire = async () => ({ elevations: [12.5, -99999, -815, -0.2] });
    expect(await r.altitudes({ lire }, [[7, 43], [8, 43], [9, 43], [10, 43]], 10)).toEqual([12.5, NaN, NaN, -0.2]);
    expect(await choisirRelief({ relief: 'plat' }).altitudes({ lire }, [[7, 43]], 10)).toEqual([0]);
    expect(choisirRelief({ relief: 'plat' }).credits('2026-12')).toEqual([]);
    expect(() => choisirRelief({ relief: 'lune' })).toThrow(/inconnu/);
  });

  it('Japon : interpole entre les pixels, d’une tuile à l’autre, et prend le modèle à 10 m où le 5 m manque', async () => {
    // Altitude = colonne mondiale du pixel au zoom 15 ; le modèle fin n'a rien à l'est de la première tuile.
    const [lon, lat] = [138.89, 36.475];
    const n = 256 * 2 ** 15;
    const X = ((lon + 180) / 360) * n;
    const tx0 = Math.floor(X / 256);
    const demandes: string[] = [];
    const lire: Lire = async (url) => {
      const [, jeu = '', , x = ''] = /xyz\/(\w+)\/(\d+)\/(\d+)\//.exec(url) ?? [];
      demandes.push(jeu);
      if (jeu !== 'dem' && (jeu !== 'dem5a' || Number(x) !== tx0)) return '';
      const k = jeu === 'dem' ? 2 : 1;
      const ligne = Array.from({ length: 256 }, (_, i) => (k === 1 && i >= 250 ? 'e' : String((Number(x) * 256 + i + 0.5) * k - tx0 * 256))).join(',');
      return `${Array(256).fill(ligne).join('\n')}\n`;
    };
    const lonDe = (px: number) => ((tx0 * 256 + px) / n) * 360 - 180;
    const z = await choisirRelief({ relief: 'japon' }).altitudes({ lire }, [[lonDe(100.25), lat], [lonDe(300), lat]], 10);
    expect(z[0]).toBeCloseTo(100.25, 2);
    expect(z[1]).toBeCloseTo(300, 2);
    expect(new Set(demandes)).toEqual(new Set(['dem5a', 'dem5b', 'dem5c', 'dem']));
    // Le lointain se contente d'un zoom plus bas : une tuile couvre des kilomètres.
    demandes.length = 0;
    await choisirRelief({ relief: 'japon' }).altitudes({ lire }, [[lon, lat]], 400);
    expect(demandes).toEqual(['dem']);
  });

  it('États-Unis : range les réponses par rang, et refuse une erreur rendue comme une réponse', async () => {
    const lire: Lire = async (_url, o) => {
      const points = JSON.parse(new URLSearchParams(o?.corps).get('geometry') ?? '').points as number[][];
      const samples = points.map((p, locationId) => ({ locationId, value: p[0] === -114 ? 'NoData' : String(p[1]) })).reverse();
      return o?.filtre?.({ samples: samples.slice(1) }).json;
    };
    const pts = Array.from({ length: 203 }, (_, k): [number, number] => [k === 5 ? -114 : -113, 35 + k / 1000]);
    const z = await choisirRelief({ relief: 'etats-unis' }).altitudes({ lire }, pts, 10);
    expect(z[0]).toBeCloseTo(35, 6);
    expect(z[201]).toBeCloseTo(35.201, 6);
    // Points sans donnée, ou absents de la réponse (le dernier de chaque lot).
    expect([z[5], z[199], z[202]]).toEqual([NaN, NaN, NaN]);
    const refus: Lire = async (_url, o) => o?.filtre?.({ error: { message: 'trop de points' } }).json;
    await expect(choisirRelief({ relief: 'etats-unis' }).altitudes({ lire: refus }, pts, 10)).rejects.toThrow(/trop de points/);
  });

  it('monde : garde une pente, adoucit une lisière, ramène le fond de la mer à 0, au nord et au sud', async () => {
    const tuile = (z: (i: number, j: number) => number) => {
      const b = Buffer.alloc(3601 * 3601 * 2);
      for (let j = 0; j < 3601; j += 1) for (let i = 0; i < 3601; i += 1) b.writeInt16BE(Math.round(z(i, j)), (j * 3601 + i) * 2);
      return gzipSync(b, { level: 1 });
    };
    // Pente de 10 % vers le sud, forêt de 15 m à l'est de la colonne 1 800, mer à l'est de la colonne 3 000.
    const octets = tuile((i, j) => (i > 3000 ? -200 : 100 + j * 3.09 + (i > 1800 ? 15 : 0)));
    const urls: string[] = [];
    const lire: Lire = async (url) => {
      urls.push(url);
      return octets;
    };
    const p = (i: number, j: number): [number, number] => [12 + i / 3600, 42 - j / 3600];
    const r = choisirRelief({ relief: 'monde', pays: 'italie', mer: true });
    const z = await r.altitudes({ lire }, [p(900.5, 1000.5), p(1800, 1000), p(1801, 1000), p(3200, 1000)], 10);
    expect(z[0]).toBeCloseTo(100 + 1000.5 * 3.09, 0);
    // Lisière : 15 m d'un nœud à l'autre dans la donnée, moins de 6 m après lissage.
    expect((z[2] ?? 0) - (z[1] ?? 0)).toBeLessThan(6);
    expect(z[3]).toBe(0);
    expect(new Set(urls)).toEqual(new Set(['https://s3.amazonaws.com/elevation-tiles-prod/skadi/N41/N41E012.hgt.gz']));
    urls.length = 0;
    await choisirRelief({ relief: 'monde', pays: 'australie' }).altitudes({ lire }, [[151.21, -33.85]], 10);
    expect(urls).toEqual(['https://s3.amazonaws.com/elevation-tiles-prod/skadi/S34/S34E151.hgt.gz']);
  });

  it('monde : nomme la mention du pays, et refuse un pays dont elle n’est pas renseignée', () => {
    expect(choisirRelief({ relief: 'monde', pays: 'italie' }).credits('2026-12').map((c) => c.source).join()).toMatch(/Copernicus.*EU-DEM/);
    expect(choisirRelief({ relief: 'monde', pays: 'australie' }).credits('2026-12')).toHaveLength(2);
    expect(() => choisirRelief({ relief: 'monde' })).toThrow(/mention du pays/);
    expect(() => choisirRelief({ relief: 'monde', pays: 'atlantide' })).toThrow(/atlantide/);
  });
});

describe('relief qui manque', () => {
  const grille = (nx: number, nz: number) => Array.from({ length: nx * nz }, (_, k): [number, number] => [k % nx, Math.floor(k / nx)]);
  const noeuds = grille(20, 20);
  /** Mer à l'ouest de la colonne 5. */
  const enMer = (i: number) => i < 5;
  beforeEach(() => void vi.spyOn(console, 'log').mockImplementation(() => {}));

  it('met la mer à 0, et elle seule', () => {
    const z = noeuds.map(([i]) => (i < 5 ? NaN : 50));
    expect(comblerRelief('essai', z, noeuds, enMer)).toBe(0);
    expect(z.filter((v) => v === 0)).toHaveLength(100);
    // Le même trou sur une carte sans mer arrête tout.
    expect(() => comblerRelief('essai', noeuds.map(([i]) => (i < 5 ? NaN : 50)), noeuds)).toThrow(/sans altitude à terre.*relief/s);
  });

  it('au bord de la mer, un pays que la source ne couvre pas n’est pas pris pour de l’eau', () => {
    // Côte est-ouest dans le sens d'OpenStreetMap (terre à gauche) : la mer au sud (Z positif), un cap pointu au milieu, une île au large.
    const cotes = [
      [[-1000, 0], [0, 0], [50, 300]],
      [[50, 300], [100, 0], [2000, 0]],
      [[500, 900], [600, 900], [600, 800], [500, 800], [500, 900]],
    ].map((l) => l.map(([x = 0, z = 0]) => [x, z]));
    const d = (x: number, z: number) => distanceEnMer(x, z, cotes);
    expect(d(1000, 40)).toBeCloseTo(40, 6);
    expect(d(1000, -40)).toBeCloseTo(-40, 6);
    expect(d(50, 290)).toBeLessThan(0);
    // Au-delà de la pointe : le point le plus proche est un sommet, partagé par deux traits.
    for (const [x, z] of [[50, 320], [40, 320], [60, 320]] as const) expect(d(x, z)).toBeGreaterThan(0);
    expect(d(550, 850)).toBeLessThan(0);
    expect(d(550, 700)).toBeGreaterThan(0);
    expect(distanceEnMer(0, 0, [])).toBe(-Infinity);

    // Source coupée à l'est de la colonne 18 : mer (Z positif) à 0, collines de 300 m remplies, jamais 0.
    const surMer = (i: number, j: number) => distanceEnMer((i - 10) * 100, (j - 10) * 100 + 50, [[[-5000, 0], [5000, 0]]]) > -15;
    const z = noeuds.map(([i, j]) => (surMer(i, j) || i > 18 ? NaN : 300));
    expect(comblerRelief('essai', z, noeuds, surMer)).toBe(10);
    noeuds.forEach(([i, j], k) => (surMer(i, j) ? expect(z[k]).toBe(0) : expect(z[k]).toBeGreaterThan(100)));
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('10 points sur 400'));
    // Trois colonnes de terre manquantes : la source ne convient pas, tout s'arrête.
    expect(() => comblerRelief('essai', noeuds.map(([i, j]) => (surMer(i, j) || i > 16 ? NaN : 300)), noeuds, surMer)).toThrow(/ne couvre pas/);
  });

  it('remplit un petit trou à terre d’après ses voisins et le dit ; ne laisse pas la mer déborder', () => {
    const trou = ([i, j]: [number, number]) => i >= 10 && i < 13 && j >= 8 && j < 11;
    const z = noeuds.map((n) => (trou(n) ? NaN : n[0] * 10));
    expect(comblerRelief('essai', z, noeuds, enMer)).toBe(9);
    noeuds.forEach((n, k) => expect(z[k]).toBeCloseTo(n[0] * 10, 1));
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('9 points sur 400'));
    // Une bande sans donnée qui part de la mer et entre dans les terres n'est pas de l'eau.
    const bande = noeuds.map(([i, j]) => (i < 5 || (j === 10 && i < 12) ? NaN : 80));
    expect(comblerRelief('essai', bande, noeuds, enMer)).toBe(7);
    expect(bande[10 * 20 + 11]).toBeGreaterThan(60);
  });

  it('interpole la route sur un pont, et s’arrête quand elle n’a pas de relief', () => {
    const ch = { ...serrer([[0, 0, -1000], [40, 0, -1000], [100, 0, -1000], [140, 0, -1000]], [0, 1, 2, 2], 20), troncons: [{ sol: 'sol' }, { sol: 'pont' }, { sol: 'sol' }] };
    expect(ch.points.map((p) => p[0])).toEqual([0, 20, 40, 60, 80, 100, 120, 140]);
    // Le ravin sous le pont est à 5 m.
    poserAltitudes(ch, [100, 100, 100, 5, 5, 106, 106, 106]);
    altitudesManquantes(ch.points);
    expect(ch.points.map((p) => Math.round(p[2] ?? 0))).toEqual([100, 100, 100, 102, 104, 106, 106, 106]);
    expect(() => poserAltitudes(ch, [100, NaN, 100, 5, 5, 106, 106, 106])).toThrow(/sans altitude/);
  });
});

describe('téléchargement', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const finir = async <T,>(p: Promise<T>) => {
    p.catch(() => {});
    await vi.runAllTimersAsync();
    return p;
  };

  it('passe au second service après deux échecs, page d’erreur en 200 comprise, et s’y tient', async () => {
    const appels: string[] = [];
    const reponses = [new Response('trop de monde', { status: 504 }), new Response('<html>erreur</html>'), new Response('{"elements":[1]}'), new Response('{"elements":[2]}')];
    vi.stubGlobal('fetch', async (url: string) => (appels.push(new URL(url).host), reponses.shift()));
    const brut = join(dir, 'secours');
    const o = { secours: 'https://deux.test/api', filtre: (json: unknown) => ({ json, noms: [] }) };
    const ctx = lecteur(brut);
    expect(await finir(ctx.lire('https://un.test/api', o))).toEqual({ elements: [1] });
    expect(await finir(ctx.lire('https://un.test/api?b', o))).toEqual({ elements: [2] });
    expect(appels).toEqual(['un.test', 'un.test', 'deux.test', 'deux.test']);
    // Gardé sous l'adresse habituelle : une relance ne redemande rien.
    expect(await lecteur(brut).lire('https://un.test/api', o)).toEqual({ elements: [1] });
  });

  it('ne garde pas une réponse incomplète d’OpenStreetMap', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"elements":[],"remark":"runtime error: Query timed out"}'));
    const brut = join(dir, 'incomplet');
    await expect(finir(creer(projectionLocale([138, 36, 139, 37])).routes(lecteur(brut), [138, 36, 139, 37]))).rejects.toThrow(/incomplète/);
    expect(readdirSync(brut)).toEqual([]);
  });

  it('retient qu’une tuile n’existe pas, sans prendre une autre erreur pour une absence', async () => {
    const appels: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => (appels.push(url), new Response('', { status: url.endsWith('absent') ? 404 : 403 })));
    const ctx = lecteur(join(dir, 'absent'));
    const o = { format: 'texte', absentPermis: true } as const;
    expect(await finir(ctx.lire('https://un.test/absent', o))).toBe('');
    expect(await finir(ctx.lire('https://un.test/absent', o))).toBe('');
    expect(appels).toHaveLength(1);
    await expect(finir(ctx.lire('https://un.test/interdit', o))).rejects.toThrow(/403/);
  });
});

describe('route numérotée avec OpenStreetMap', () => {
  it('suit un numéro parmi plusieurs, sans confondre 6 et 66', async () => {
    const voie = (id: number, ref: string, lon: number) => ({ type: 'way', id, nodes: [id, id + 1], geometry: [{ lon, lat: 35 }, { lon: lon + 0.001, lat: 35 }], tags: { highway: 'secondary', ref } });
    const lire: Lire = async (_url, o) => o?.filtre?.({ elements: [voie(1, 'CR 10;US 66 Hist', -114), voie(2, 'CR 10', -113.999), voie(3, 'US 6', -113.998)] }).json;
    const f = creer(projectionLocale([-114.1, 34.9, -113.9, 35.1]));
    const ids = async (n: string) => (await f.routeNumerotee({ lire }, [-114.1, 34.9, -113.9, 35.1], n)).map((r) => r.id);
    expect(await ids('US 66 Hist')).toEqual(['1-0']);
    expect(await ids('CR 10')).toEqual(['1-0', '2-0']);
    expect(await ids('US 66')).toEqual([]);
    // Les références d'itinéraires de randonnée restent écartées de brut/.
    expect(filtrerOverpass({ elements: [{ type: 'way', id: 1, tags: { highway: 'path', ref: 'Sentier des crêtes numéro 12' } }] }).json.elements[0].tags).toEqual({ highway: 'path' });
  });
});

describe('agglomération d’après le bâti', () => {
  it('ne prend pour une rue ni une route de montagne, ni une ferme au bord d’une longue ligne droite', () => {
    const maison = (x: number, y: number) => ({ anneau: [[x, y], [x + 10, y], [x + 10, y + 10], [x, y + 10]] });
    const route = [[0, 0], [600, 0]];
    expect(enAgglomeration(route, [])).toBe(false);
    expect(enAgglomeration(route, [maison(300, 15)])).toBe(false);
    expect(enAgglomeration(route, Array.from({ length: 8 }, (_, k) => maison(k * 70, 15)))).toBe(true);
    expect(enAgglomeration(route, Array.from({ length: 8 }, (_, k) => maison(k * 70, 60)))).toBe(false);
  });
});
