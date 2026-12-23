#!/usr/bin/env node
// @ts-check
// npm run courses:drift — scores de référence du format « Drift » (src/data/drift.ts, médailles).
//
// Pour chaque carte construite (public/assets/maps/<id>/route.json, npm run maps:build), chaque départ et chaque
// météo, simule un parcours de drift (un tour, ou du départ à son arrivée) avec chaque véhicule du catalogue : le
// conducteur appliqué de src/drive/simulationDrift.ts (direction libre, bouton DRIFT tenu dans les virages, au pas
// d'une image), compté par le vrai score (src/jeu/drift.ts). Écrit public/assets/maps/<id>/drift.json (versionné) : le
// score médian du catalogue et celui de chaque véhicule ; les paliers des médailles en sont des parts
// (src/data/drift.ts, MEDAILLES_DRIFT). Affiche aussi ce qu'obtient le conducteur maladroit (médiane de trois
// parcours), qui justifie ces parts. Rien n'est téléchargé.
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
try {
  const { simulerDrift, CONDUCTEURS } = await server.ssrLoadModule('/src/drive/simulationDrift.ts');
  const { MEDAILLES_DRIFT } = await server.ssrLoadModule('/src/data/drift.ts');
  const { piloteDeSimulation } = await server.ssrLoadModule('/src/drive/simulationCourse.ts');
  const { VEHICLES } = await server.ssrLoadModule('/src/data/vehicles.ts');
  const { performanceDe } = await server.ssrLoadModule('/src/drive/pilote.ts');
  const { MAPS, validateRoute } = await server.ssrLoadModule('/src/data/maps.ts');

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
      for (const meteo of /** @type {const} */ (['sec', 'pluie', 'neige'])) {
        /** @type {Record<string, number>} */
        const vehicules = {};
        for (const { id, pilot } of pilotes) {
          const b = simulerDrift(pilot, route, { at: start.at, arrivee: start.arrivee, meteo });
          const maladroit = mediane([1, 2, 3].map((graine) => simulerDrift(pilot, route, { at: start.at, arrivee: start.arrivee, meteo, conducteur: CONDUCTEURS.maladroit, graine }).score));
          if (Number.isFinite(b.temps) && b.score > 0) {
            vehicules[id] = arrondi(b.score);
            parts.push(maladroit / b.score);
          }
          lignes.push(`  ${start.id.padEnd(14)} ${meteo.padEnd(5)} ${id.padEnd(9)} ${String(b.score).padStart(6)} pts  ${String(b.nombre).padStart(3)} drifts (${b.appuis} appuis, meilleur ${b.meilleur}, plus long ${b.plusLong} s, ×${b.multMax})  ${b.temps.toFixed(0)} s, au bord ${b.bord.toFixed(1)} s ; maladroit ${maladroit} (${Math.round((100 * maladroit) / b.score)} %)`);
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
    console.log(`  maladroit : ${Math.round(100 * mediane(parts))} % de l'appliqué (médiane de ${parts.length}) ; ${MEDAILLES_DRIFT.map((/** @type {any} */ m) => `${m.id} ${Math.round((100 * parts.filter((p) => p >= m.part).length) / parts.length)} %`).join(', ')}`);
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
if (ecarts > 0) process.exit(1);
