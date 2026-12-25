// Front de mer pastel (« bati »: « deco ») : hôtels et barres (tools/maps/deco.mjs), mobilier (frontdemer.mjs), rivage
// ramené devant la promenade et grève plate (houle.mjs), teintes des néons communes au nuanceur (src/drive/scene/deco.ts).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { DECO_BRANCHES } from '../../src/drive/scene/deco.ts';
import { PIERRE_FRAGMENT } from '../../src/drive/scene/pierre.ts';
import { maillagesTroncon } from '../../tools/maps/check.mjs';
import { arrondir, batirDeco, lineaire, LETTRES, MOTS, NEONS } from '../../tools/maps/deco.mjs';
import { DESSOUS_FEU, meubler } from '../../tools/maps/frontdemer.mjs';
import { aire } from '../../tools/maps/geom2d.mjs';
import { avancerMer, greve } from '../../tools/maps/houle.mjs';
import { STYLES, Volumes } from '../../tools/maps/volumes.mjs';

const sommets = (m: { pos: number[] }) => Array.from({ length: m.pos.length / 3 }, (_, i) => m.pos.slice(3 * i, 3 * i + 3) as [number, number, number]);
/** Rue droite vers z négatif, à x = 0, trottoir compris jusqu'à x = ±6. */
const proche = (x: number, z: number, r: number) => (Math.abs(x) > r ? null : { d: Math.abs(x), e: 6, x: 0, z, c: 0 });
const carre = (x0: number, z0: number, x1: number, z1: number) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const YEUX = Array.from({ length: 20 }, (_, i) => [0, 100 - 10 * i, 6]);

const batir = (liste: Array<{ an: number[][]; h: number | null }>) => {
  const m = new Volumes();
  const lueurs: number[] = [];
  const r = batirDeco(liste.map((b) => ({ ...b, y: 0, bas: -0.5, c: 0 })), { proche, maille: () => m, lueur: (_, x) => lueurs.push(x), yeux: YEUX });
  return { m, r, lueurs };
};

describe('hôtels du front de mer', () => {
  it('arrondit les deux angles de la façade sans sortir de l’emprise', () => {
    const an = carre(-20, -8, -10, 8);
    const f = an.findIndex((p, i) => p[0] === -10 && an[(i + 1) % 4]![0] === -10);
    const r = arrondir(an, f);
    expect(r.an).toHaveLength(12);
    expect(r.facade.filter(Boolean)).toHaveLength(9);
    expect(aire(r.an)).toBeLessThan(aire(an));
    expect(aire(r.an)).toBeGreaterThan(aire(an) * 0.96);
    expect(r.an.every(([x = 0, z = 0]) => x <= -10 + 1e-9 && Math.abs(z) <= 8 + 1e-9)).toBe(true);
  });

  it('garnit la façade tournée vers la rue sans jamais dépasser le bord du trottoir', () => {
    // Vingt hôtels, donc vingt tirages : vérandas, parasols, enseignes en drapeau.
    const liste = Array.from({ length: 20 }, (_, k) => ({ an: carre(-22, -90 + 9 * k * 2, -9, -78 + 9 * k * 2), h: 12 }));
    const { m, r, lueurs } = batir(liste);
    expect(r).toMatchObject({ hotels: 20, barres: 0 });
    expect(lueurs).toHaveLength(20);
    expect(Math.max(...sommets(m).map(([x]) => x))).toBeLessThan(-6);
    expect(m.pos.every(Number.isFinite)).toBe(true);
    expect(m.idx.length / 3 / 20).toBeLessThan(900);
    const styles = new Set(m.couleur!.filter((_, i) => i % 4 === 3).map((a) => Math.round(a) & 31));
    expect([STYLES.deco, STYLES.uni, STYLES.lueur].every((s) => styles.has(s))).toBe(true);
  });

  it('fait d’un immeuble haut une barre à balcons, et ne bâtit pas ce que personne ne voit', () => {
    expect(batir([{ an: carre(-40, -20, -15, 20), h: 45 }]).r).toMatchObject({ hotels: 0, barres: 1 });
    // Une remise derrière un immeuble large et plus haut.
    expect(batir([{ an: carre(-30, -400, -15, 400), h: 15 }, { an: carre(-45, -4, -38, 4), h: 3 }]).r.caches).toBe(1);
  });

  it('passe avant tout autre bâti qui partagerait les numéros 30 et 31, et seulement sur sa carte', () => {
    expect(DECO_BRANCHES.trim()).toMatch(/^#ifdef PMB_DECO\s+else if \( style >= 30 \)[^]*#endif$/);
    const sansDeco = PIERRE_FRAGMENT.replace(DECO_BRANCHES, '');
    expect(sansDeco).not.toContain('PMB_DECO');
    const autre = sansDeco.search(/style == 3[01]\b/);
    if (autre >= 0) expect(PIERRE_FRAGMENT.indexOf(DECO_BRANCHES)).toBeLessThan(autre);
  });

  it('n’écrit que des lettres qu’il sait tracer, avec les néons du nuanceur', () => {
    for (const mot of MOTS) for (const l of mot) expect(LETTRES[l], l).toBeDefined();
    const vus = [...DECO_BRANCHES.slice(0, DECO_BRANCHES.indexOf('float graine')).matchAll(/vec3\( ([\d.]+), ([\d.]+), ([\d.]+) \)/g)].map((v) => v.slice(1).map(Number));
    expect(vus).toHaveLength(7);
    vus.forEach((v, k) => lineaire(NEONS[k + 1]!).forEach((c, j) => expect(Math.abs(c - v[j]!), `néon ${k + 1}`).toBeLessThan(0.03)));
  });
});

describe('mobilier de l’avenue', () => {
  it('se pose au-delà du trottoir, et rien ne passe sur la chaussée sous le gabarit', () => {
    const m = new Volumes();
    const palmiers: number[] = [];
    const pose = meubler({
      longueur: 400,
      rail: (s) => ({ s, c: 0, x: 0, z: -s, tx: 0, tz: -1, e: 6, ye: 0 }),
      maille: () => m,
      murs: () => 8,
      libre: () => true,
      planter: (x) => palmiers.push(x) > 0,
      proche,
      sol: () => 0,
      terrasses: (s) => s < 200,
      feux: [{ s: 100, rouge: true }, { s: 300, rouge: false }],
      passages: [108],
      cotes: Array.from({ length: 12 }, (_, k) => ({ x: 14 + 6 * k, z: -200, dx: 1, dz: 0, w: 3.5 })),
    });
    expect(pose.feux).toBe(2);
    expect(pose.voitures).toBeGreaterThan(0);
    expect(pose.bancs).toBeGreaterThan(0);
    expect(pose.bouches).toBeGreaterThan(0);
    expect(palmiers.filter((x) => x < 0).length).toBeLessThan(palmiers.filter((x) => x > 0).length);
    expect(palmiers.every((x) => Math.abs(x) >= 7.7)).toBe(true);
    for (const [x, y] of sommets(m)) if (Math.abs(x) < 6.05) expect(y).toBeGreaterThanOrEqual(DESSOUS_FEU);
  });
});

describe('rivage d’une côte plate', () => {
  it('tient la mer à distance de la promenade, puis la rend à la côte de la donnée', () => {
    const d = avancerMer({ direction: [0, -1], origine: [0, 0, 0], repere: 100, distance: 90, fin: 300 });
    expect(d(0, 0)).toBeCloseTo(90);
    expect(d(90, 50)).toBeCloseTo(0);
    expect(d(100, 0)).toBeLessThan(0);
    // 100 m après la fin : 60 m de plus.
    expect(d(90, -300)).toBeCloseTo(60);
  });

  it('descend sans marche sous l’eau et ne relève jamais le terrain', () => {
    let avant = greve(0, 60, -0.9);
    for (let d = 59; d >= -60; d -= 1) {
      const y = greve(0, d, -0.9);
      expect(y).toBeLessThanOrEqual(0);
      expect(avant - y).toBeLessThan(0.1);
      avant = y;
    }
    expect(greve(0, 0, -0.9)).toBeLessThan(-0.9);
    expect(greve(0, 40, -0.9)).toBe(0);
  });
});

describe('bouts du parcours', () => {
  it('pose la voiture du premier départ sur la chaussée, à l’arrière aussi', () => {
    const D = 'public/assets/maps/miami-beach';
    const r = JSON.parse(readFileSync(`${D}/route.json`, 'utf8')) as MapRoute;
    const c = r.chunks[0]!;
    const chaussee = maillagesTroncon(new Uint8Array(readFileSync(`${D}/${c.file}`)), c.origin).find((m) => m.role === 'chaussee')!;
    const [x0, , z0, x1, , z1] = r.rail as unknown as [number, number, number, number, number, number];
    const l = Math.hypot(x0 - x1, z0 - z1);
    // Le plus loin que va la route derrière le premier point du rail : sa demi-largeur, 5 m.
    let recul = 0;
    for (let i = 0; i < chaussee.positions.length; i += 3)
      recul = Math.max(recul, ((chaussee.positions[i]! - x0) * (x0 - x1) + (chaussee.positions[i + 2]! - z0) * (z0 - z1)) / l);
    expect(recul).toBeGreaterThan(4.5);
  });
});
