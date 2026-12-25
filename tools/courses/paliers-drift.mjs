#!/usr/bin/env node
// @ts-check
// npm run courses:drift — scores de référence du format « Drift » (src/data/drift.ts, médailles).
//
// Pour chaque carte construite (public/assets/maps/<id>/route.json, npm run maps:build), chaque départ d'au moins
// VIRAGES_MIN virages payés (src/data/drift.ts ; les autres ne sont pas proposés en drift) et chaque météo, simule un
// parcours (un tour, ou du départ à son arrivée) avec chaque véhicule du catalogue : les conducteurs appliqués de
// src/drive/simulationDrift.ts (direction libre, bouton DRIFT tenu dans les virages, au pas d'une image), comptés par le
// vrai score (src/jeu/drift.ts). Écrit public/assets/maps/<id>/drift.json (versionné) : l'or et le bronze de chaque
// véhicule, et la médiane du catalogue (l'argent est une part de l'or, PARTS_DRIFT).
//
// L'or est le meilleur parcours des appliqués, 5 % au moins au-dessus des conducteurs qui ne freinent jamais. Le bronze en
// est une part, ramenée à ce que le maladroit fait neuf fois sur dix quand il ferait moins, et toujours 5 % au-dessus
// du martelage. Un départ où deux virages suffisent à l'or, avec un seul véhicule sous une seule météo, n'est pas proposé en
// drift. L'outil échoue si un geste qui ne doit pas payer paie, ou si le maladroit manque le bronze plus d'une fois sur deux
// sur dix autres parcours que ceux du calage. Rien n'est téléchargé.
//
// Options : --carte <id> (une seule carte), --verifier (n'écrit rien, dit si les fichiers sont à jour), --fils <n> (cas
// calculés en même temps, la moitié des cœurs par défaut ; le résultat n'en dépend pas), --ajouter <id,id> (ne calcule que
// ces véhicules et garde les paliers déjà écrits des autres : pour un véhicule neuf, si ni la route ni la conduite n'ont changé).
// Les modules de l'app (TypeScript) sont chargés par Vite (aucune dépendance de plus).

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { createServer } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const seule = args.includes('--carte') ? args[args.indexOf('--carte') + 1] : null;
const verifier = args.includes('--verifier');
const fils = args.includes('--fils') ? Number(args[args.indexOf('--fils') + 1]) : Math.max(1, Math.floor(availableParallelism() / 2));
const ajoutes = args.includes('--ajouter') ? /** @type {string} */ (args[args.indexOf('--ajouter') + 1]).split(',') : null;
const METEOS = /** @type {const} */ (['sec', 'pluie', 'neige']);

/** Arrondi à la dizaine. */
const arrondi = (/** @type {number} */ n) => Math.round(n / 10) * 10;
/** @param {number[]} values */
function mediane(values) {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (v.length === 0) return Number.NaN;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? /** @type {number} */ (v[m]) : (/** @type {number} */ (v[m - 1]) + /** @type {number} */ (v[m])) / 2;
}

const server = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});

const { simulerDrift, viragesPayes, APPLIQUES, CONDUCTEURS, marteler, MARTELAGES, sansFrein, TENUS } = await server.ssrLoadModule('/src/drive/simulationDrift.ts');
const { PARTS_DRIFT, paliersDrift, VIRAGES_MIN } = await server.ssrLoadModule('/src/data/drift.ts');
const { piloteDeSimulation } = await server.ssrLoadModule('/src/drive/simulationCourse.ts');
const { VEHICLES } = await server.ssrLoadModule('/src/data/vehicles.ts');
const { performanceRoute } = await server.ssrLoadModule('/src/drive/pilote.ts');
const { MAPS, validateRoute } = await server.ssrLoadModule('/src/data/maps.ts');

/** Graines du maladroit : vingt parcours pour caler le bronze, dix autres pour le contrôler. */
const CALAGE = Array.from({ length: 20 }, (_, i) => i + 1);
const CONTROLE = Array.from({ length: 10 }, (_, i) => i + 101);

/** Une carte construite : sa route et ses véhicules prêts à rouler ; null sans route. @param {any} map */
function preparer(map) {
  const routeFile = join(ROOT, 'public/assets/maps', map.id, map.route);
  if (!existsSync(routeFile)) return null;
  const route = validateRoute(JSON.parse(readFileSync(routeFile, 'utf8')), map);
  const pilotes = VEHICLES.map((/** @type {any} */ v) => ({ id: v.id, pilot: piloteDeSimulation(route, performanceRoute(v)) })).sort((/** @type {any} */ a, /** @type {any} */ b) => a.id.localeCompare(b.id));
  return { route, pilotes };
}

/**
 * Un cas : un véhicule, un départ, une météo. `court` : deux virages y donnent l'or.
 * @param {any} route @param {any} pilot @param {any} start @param {string} meteo @param {number} virages
 * @returns {{ court?: boolean, palier?: { or: number, bronze: number }, faute?: boolean, controle?: { score: number, paliers: Record<string, number> }[], ligne?: string }}
 */
function juger(route, pilot, start, meteo, virages) {
  const courir = (/** @type {any} */ plus) => simulerDrift(pilot, route, { at: start.at, arrivee: start.arrivee, meteo, ...plus });
  const essais = APPLIQUES.map((/** @type {any} */ conducteur) => courir({ conducteur })).filter((/** @type {any} */ b) => Number.isFinite(b.temps));
  const b = essais.sort((/** @type {any} */ x, /** @type {any} */ y) => y.score - x.score)[0];
  const maladroits = (/** @type {number[]} */ graines) => graines.map((graine) => courir({ conducteur: CONDUCTEURS.maladroit, graine }).score);
  const martele = Math.max(...MARTELAGES.map((/** @type {any} */ m) => courir({ geste: marteler(...m), max: 1500 }).score));
  const tenus = TENUS.map((/** @type {any} */ t) => courir({ geste: sansFrein(...t), max: 1500 }).score);
  const tenu = Math.max(...tenus);
  if (!b) return { ligne: 'sans score', faute: true, controle: [] };
  const or = arrondi(Math.max(b.score, 1.05 * tenu));
  let deux = 0;
  // Deux glisses ne font l'or que si la meilleure en vaut la moitié : on ne l'essaie que là.
  if (2 * Math.max(...essais.map((/** @type {any} */ e) => e.meilleur)) >= or) {
    const paires = Array.from({ length: virages }, (_, i) => Array.from({ length: i }, (_, j) => [j, i])).flat();
    deux = Math.max(...paires.flatMap((seulement) => APPLIQUES.map((/** @type {any} */ conducteur) => courir({ conducteur, seulement }).score)));
    if (deux >= or) return { court: true };
  }
  const maladroit = /** @type {number} */ (maladroits(CALAGE).sort((x, y) => x - y)[1]);
  const bronze = Math.max(Math.floor(Math.min(PARTS_DRIFT.bronze * or, maladroit) / 10), Math.ceil((1.05 * martele) / 10)) * 10;
  const paliers = paliersDrift({ or, bronze });
  const controle = maladroits(CONTROLE);
  const prises = controle.filter((score) => score >= bronze).length;
  const faute = martele >= bronze || tenu >= or || 2 * prises < controle.length;
  const part = (/** @type {number} */ score) => `${Math.round((100 * score) / or)} %`;
  return { palier: { or, bronze }, faute, controle: controle.map((score) => ({ score, paliers })), ligne: `or ${String(or).padStart(6)}, bronze ${String(bronze).padStart(5)} (${part(bronze)}) ; appliqué ${b.score}, ${b.nombre} drifts (${b.appuis} appuis, meilleur ${b.meilleur}, plus long ${b.plusLong} s, ×${b.multMax}), ${b.temps.toFixed(0)} s, au bord ${b.bord.toFixed(1)} s ; martelé ${part(martele)} ; sans frein ${tenus.map(part).join(', ')} ; maladroit : bronze ${prises} fois sur ${controle.length}${deux ? ` ; deux virages ${part(deux)}` : ''}` };
}

/** Fil de calcul : reçoit un cas, rend son résultat. */
function servir() {
  const port = /** @type {import('node:worker_threads').MessagePort} */ (parentPort);
  /** @type {Map<string, any>} */
  const cartes = new Map();
  port.on('message', ({ carte, depart, meteo, id, virages }) => {
    if (!cartes.has(carte)) cartes.set(carte, preparer(MAPS.find((/** @type {any} */ m) => m.id === carte)));
    const { route, pilotes } = cartes.get(carte);
    port.postMessage(juger(route, pilotes.find((/** @type {any} */ p) => p.id === id).pilot, route.starts.find((/** @type {any} */ s) => s.id === depart), meteo, virages));
  });
}

async function principal() {
  const inconnus = (ajoutes ?? []).filter((id) => !VEHICLES.some((/** @type {any} */ v) => v.id === id));
  if (inconnus.length > 0) throw new Error(`--ajouter : véhicule inconnu, ${inconnus.join(', ')}`);
  let ecarts = 0;
  let fautes = 0;
  const ouvriers = Array.from({ length: fils }, () => new Worker(fileURLToPath(import.meta.url)));
  const libres = [...ouvriers];
  /** @type {{ tache: object, rendre: (r: any) => void }[]} */
  const attente = [];
  const distribuer = () => {
    while (libres.length > 0 && attente.length > 0) {
      const ouvrier = /** @type {Worker} */ (libres.pop());
      const { tache, rendre } = /** @type {typeof attente[0]} */ (attente.shift());
      ouvrier.once('message', (r) => {
        libres.push(ouvrier);
        rendre(r);
        distribuer();
      });
      ouvrier.postMessage(tache);
    }
  };
  /** @param {object} tache @returns {Promise<any>} */
  const confier = (tache) => new Promise((rendre) => {
    attente.push({ tache, rendre });
    distribuer();
  });
  for (const map of MAPS) {
    if (seule && map.id !== seule) continue;
    const debut = Date.now();
    const prete = preparer(map);
    if (!prete) {
      console.log(`${map.id} : route absente (npm run maps:build), passée`);
      continue;
    }
    const { route, pilotes } = prete;
    const out = join(ROOT, 'public/assets/maps', map.id, 'drift.json');
    const connus = ajoutes ? JSON.parse(readFileSync(out, 'utf8')).departs : {};
    const aCalculer = pilotes.filter((/** @type {any} */ { id }) => !ajoutes || ajoutes.includes(id));
    /** @type {Record<string, Record<string, { or: number, bronze: number, vehicules: Record<string, { or: number, bronze: number }> }>>} */
    const departs = {};
    /** @type {{ score: number, paliers: Record<string, number> }[]} */
    const controles = [];
    const lignes = [];
    const resultats = await Promise.all(route.starts.map(async (/** @type {any} */ start) => {
      const virages = viragesPayes(pilotes[0].pilot.rail, start);
      const ecarte = ajoutes !== null && !connus[start.id];
      const cas = virages < VIRAGES_MIN || ecarte ? [] : await Promise.all(METEOS.flatMap((meteo) => aCalculer.map(async (/** @type {any} */ { id }) => ({ meteo, id, ...(await confier({ carte: map.id, depart: start.id, meteo, id, virages })) }))));
      return { start, virages, ecarte, cas };
    }));
    for (const { start, virages, ecarte, cas } of resultats) {
      if (virages < VIRAGES_MIN) {
        lignes.push(`  ${start.id.padEnd(14)} pas proposé en drift : ${virages} virage(s) payé(s)`);
        continue;
      }
      if (ecarte) {
        lignes.push(`  ${start.id.padEnd(14)} pas proposé en drift : déjà écarté pour un autre véhicule`);
        continue;
      }
      const court = cas.find((/** @type {any} */ c) => c.court);
      if (court) {
        lignes.push(`  ${start.id.padEnd(14)} pas proposé en drift : deux virages y donnent l'or (${court.id}, ${court.meteo})`);
        continue;
      }
      for (const meteo of METEOS) {
        const palier = (/** @type {string} */ id) => cas.find((/** @type {any} */ c) => c.meteo === meteo && c.id === id)?.palier ?? connus[start.id]?.[meteo]?.vehicules[id];
        const vehicules = Object.fromEntries(pilotes.map((/** @type {any} */ { id }) => [id, palier(id)]).filter((/** @type {any} */ [, p]) => p));
        const tous = Object.values(vehicules);
        const milieu = { or: arrondi(mediane(tous.map((p) => p.or))), bronze: arrondi(mediane(tous.map((p) => p.bronze))) };
        if (milieu.or > 0) (departs[start.id] ??= {})[meteo] = { ...milieu, vehicules };
      }
      for (const { meteo, id, faute, controle, ligne } of cas) {
        lignes.push(`  ${start.id.padEnd(14)} ${meteo.padEnd(5)} ${id.padEnd(9)} ${ligne}${faute ? ' ← FAUTE' : ''}`);
        controles.push(...controle);
        if (faute) fautes += 1;
      }
    }
    const fichier = { format: 'pmb-drift', version: 3, outil: 'npm run courses:drift', departs };
    const texte = `${JSON.stringify(fichier, null, 2)}\n`;
    console.log(`${map.id} (${route.loop ? 'boucle' : 'route ouverte'}, ${(route.length / 1000).toFixed(1)} km, ${aCalculer.length} véhicules sur ${VEHICLES.length}, ${((Date.now() - debut) / 1000).toFixed(0)} s)`);
    for (const ligne of lignes) console.log(ligne);
    console.log(`  maladroit, ${controles.length} parcours de contrôle : ${['or', 'argent', 'bronze'].map((m) => `${m} ${((100 * controles.filter((c) => c.score >= /** @type {number} */ (c.paliers[m])).length) / controles.length).toFixed(1)} %`).join(', ')}`);
    if (verifier) {
      const actuel = existsSync(out) ? readFileSync(out, 'utf8') : '';
      if (actuel !== texte) {
        ecarts += 1;
        console.log(`  → ${map.id}/drift.json n'est pas à jour`);
      }
    } else {
      writeFileSync(out, texte);
      console.log(`  → public/assets/maps/${map.id}/drift.json`);
    }
  }
  await Promise.all(ouvriers.map((o) => o.terminate()));
  if (fautes > 0) console.log(`${fautes} cas où un geste qui ne doit pas payer paie, ou où le maladroit manque trop le bronze (← FAUTE)`);
  if (ecarts + fautes > 0) process.exitCode = 1;
}

if (isMainThread) {
  await principal();
  await server.close();
} else servir();
