#!/usr/bin/env node
// @ts-check
// npm run courses:drift — scores de référence du format « Drift » (src/data/drift.ts, médailles).
//
// Pour chaque carte construite (public/assets/maps/<id>/route.json, npm run maps:build), chaque départ d'au moins
// VIRAGES_MIN virages payés (src/data/drift.ts ; les autres ne sont pas proposés en drift) et chaque météo, simule un
// parcours (un tour, ou du départ à son arrivée) avec chaque véhicule du catalogue : les conducteurs appliqués de
// src/drive/simulationDrift.ts (direction libre, bouton DRIFT tenu dans les virages, au pas d'une image), comptés par le
// vrai score (src/jeu/drift.ts). Écrit public/assets/maps/<id>/drift.json (versionné) : pour chaque véhicule le meilleur
// de ces parcours, et la médiane du catalogue ; les paliers des médailles en sont des parts (MEDAILLES_DRIFT).
//
// Le bronze doit rester à la portée du conducteur maladroit (médiane de trois parcours) : là où il ferait moins, la
// référence est ramenée à ce qu'il lui faut. À l'inverse, elle monte 5 % au-dessus des gestes qui ne doivent pas payer
// (marteler DRIFT : pas de bronze ; le garder partout sans jamais freiner : pas d'or), et l'outil échoue si l'un d'eux paie
// quand même. Rien n'est téléchargé.
//
// Options : --carte <id> (une seule carte ; une commande par carte peut tourner en parallèle), --verifier (n'écrit
// rien, dit si les fichiers sont à jour).
// Les modules de l'app (TypeScript) sont chargés par Vite (aucune dépendance de plus).

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const seule = args.includes('--carte') ? args[args.indexOf('--carte') + 1] : null;
const verifier = args.includes('--verifier');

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

let ecarts = 0;
let triches = 0;
try {
  const { simulerDrift, viragesPayes, APPLIQUES, CONDUCTEURS, marteler, MARTELAGES, tenirPartout } = await server.ssrLoadModule('/src/drive/simulationDrift.ts');
  const { MEDAILLES_DRIFT, paliersDrift, VIRAGES_MIN } = await server.ssrLoadModule('/src/data/drift.ts');
  const { piloteDeSimulation } = await server.ssrLoadModule('/src/drive/simulationCourse.ts');
  const { VEHICLES } = await server.ssrLoadModule('/src/data/vehicles.ts');
  const { performanceDe } = await server.ssrLoadModule('/src/drive/pilote.ts');
  const { MAPS, validateRoute } = await server.ssrLoadModule('/src/data/maps.ts');

  const BRONZE = MEDAILLES_DRIFT.find((/** @type {any} */ m) => m.id === 'bronze').part;
  for (const map of MAPS) {
    if (seule && map.id !== seule) continue;
    const routeFile = join(ROOT, 'public/assets/maps', map.id, map.route);
    if (!existsSync(routeFile)) {
      console.log(`${map.id} : route absente (npm run maps:build), passée`);
      continue;
    }
    const route = validateRoute(JSON.parse(readFileSync(routeFile, 'utf8')), map);
    /** @type {Record<string, Record<string, { score: number, vehicules: Record<string, number> }>>} */
    const departs = {};
    /** @type {number[]} */
    const parts = [];
    const lignes = [];
    const debut = Date.now();
    const pilotes = VEHICLES.map((/** @type {any} */ v) => ({ id: v.id, pilot: piloteDeSimulation(route, performanceDe(v)) })).sort((/** @type {any} */ a, /** @type {any} */ b) => a.id.localeCompare(b.id));
    for (const start of route.starts) {
      const virages = viragesPayes(pilotes[0].pilot.rail, start);
      if (virages < VIRAGES_MIN) {
        lignes.push(`  ${start.id.padEnd(14)} pas proposé en drift : ${virages} virage(s) payé(s)`);
        continue;
      }
      for (const meteo of /** @type {const} */ (['sec', 'pluie', 'neige'])) {
        /** @type {Record<string, number>} */
        const vehicules = {};
        for (const { id, pilot } of pilotes) {
          const courir = (/** @type {any} */ plus) => simulerDrift(pilot, route, { at: start.at, arrivee: start.arrivee, meteo, ...plus });
          const essais = APPLIQUES.map((/** @type {any} */ conducteur) => courir({ conducteur })).filter((/** @type {any} */ b) => Number.isFinite(b.temps));
          const b = essais.sort((/** @type {any} */ x, /** @type {any} */ y) => y.score - x.score)[0];
          const maladroit = mediane([1, 2, 3].map((graine) => courir({ conducteur: CONDUCTEURS.maladroit, graine }).score));
          const martele = Math.max(...MARTELAGES.map((/** @type {any} */ m) => courir({ geste: marteler(...m), max: 1500 }).score));
          const [tenu, ouvert] = [0, 0.3].map((ouvre) => courir({ geste: tenirPartout(ouvre), max: 1500 }).score);
          // 5 % au-dessus des gestes qui ne doivent pas payer, puis à la portée du maladroit, qui a le dernier mot.
          const reference = b ? arrondi(Math.min(Math.max(b.score, 1.05 * Math.max(tenu, ouvert, martele / BRONZE)), (maladroit - 5) / BRONZE)) : 0;
          if (!b || !(reference > 0)) {
            lignes.push(`  ${start.id.padEnd(14)} ${meteo.padEnd(5)} ${id.padEnd(9)} sans score`);
            continue;
          }
          vehicules[id] = reference;
          parts.push(maladroit / reference);
          const { or, bronze } = paliersDrift(reference);
          const triche = martele >= bronze || tenu >= or;
          if (triche) triches += 1;
          lignes.push(`  ${start.id.padEnd(14)} ${meteo.padEnd(5)} ${id.padEnd(9)} ${String(reference).padStart(6)} pts (appliqué ${b.score})  ${String(b.nombre).padStart(3)} drifts (${b.appuis} appuis, meilleur ${b.meilleur}, plus long ${b.plusLong} s, ×${b.multMax})  ${b.temps.toFixed(0)} s, au bord ${b.bord.toFixed(1)} s ; maladroit ${maladroit} (${Math.round((100 * maladroit) / reference)} %), martelé ${Math.round((100 * martele) / reference)} %, tenu partout ${Math.round((100 * tenu) / reference)} % (en braquant ${Math.round((100 * ouvert) / reference)} %)${triche ? ' ← TRICHE' : ''}`);
        }
        const score = arrondi(mediane(Object.values(vehicules)));
        if (Number.isFinite(score) && score > 0) (departs[start.id] ??= {})[meteo] = { score, vehicules };
      }
    }
    const fichier = { format: 'pmb-drift', version: 2, outil: 'npm run courses:drift', departs };
    const out = join(ROOT, 'public/assets/maps', map.id, 'drift.json');
    const texte = `${JSON.stringify(fichier, null, 2)}\n`;
    console.log(`${map.id} (${route.loop ? 'boucle' : 'route ouverte'}, ${(route.length / 1000).toFixed(1)} km, ${VEHICLES.length} véhicules, ${((Date.now() - debut) / 1000).toFixed(0)} s)`);
    for (const ligne of lignes) console.log(ligne);
    console.log(`  maladroit : ${Math.round(100 * mediane(parts))} % de la référence (médiane de ${parts.length}) ; ${MEDAILLES_DRIFT.map((/** @type {any} */ m) => `${m.id} ${Math.round((100 * parts.filter((p) => p >= m.part).length) / parts.length)} %`).join(', ')}`);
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
} finally {
  await server.close();
}
if (triches > 0) console.log(`${triches} cas où un geste qui ne doit pas payer paie (← TRICHE)`);
if (ecarts + triches > 0) process.exit(1);
