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
let fautes = 0;
try {
  const { simulerDrift, viragesPayes, APPLIQUES, CONDUCTEURS, marteler, MARTELAGES, sansFrein, TENUS } = await server.ssrLoadModule('/src/drive/simulationDrift.ts');
  const { PARTS_DRIFT, paliersDrift, VIRAGES_MIN } = await server.ssrLoadModule('/src/data/drift.ts');
  const { piloteDeSimulation } = await server.ssrLoadModule('/src/drive/simulationCourse.ts');
  const { VEHICLES } = await server.ssrLoadModule('/src/data/vehicles.ts');
  const { performanceRoute } = await server.ssrLoadModule('/src/drive/pilote.ts');
  const { MAPS, validateRoute } = await server.ssrLoadModule('/src/data/maps.ts');

  /** Graines du maladroit : vingt parcours pour caler le bronze, dix autres pour le contrôler. */
  const CALAGE = Array.from({ length: 20 }, (_, i) => i + 1);
  const CONTROLE = Array.from({ length: 10 }, (_, i) => i + 101);
  for (const map of MAPS) {
    if (seule && map.id !== seule) continue;
    const routeFile = join(ROOT, 'public/assets/maps', map.id, map.route);
    if (!existsSync(routeFile)) {
      console.log(`${map.id} : route absente (npm run maps:build), passée`);
      continue;
    }
    const route = validateRoute(JSON.parse(readFileSync(routeFile, 'utf8')), map);
    /** @type {Record<string, Record<string, { or: number, bronze: number, vehicules: Record<string, { or: number, bronze: number }> }>>} */
    const departs = {};
    /** @type {{ score: number, paliers: Record<string, number> }[]} */
    const controles = [];
    const lignes = [];
    const debut = Date.now();
    const pilotes = VEHICLES.map((/** @type {any} */ v) => ({ id: v.id, pilot: piloteDeSimulation(route, performanceRoute(v)) })).sort((/** @type {any} */ a, /** @type {any} */ b) => a.id.localeCompare(b.id));
    for (const start of route.starts) {
      const virages = viragesPayes(pilotes[0].pilot.rail, start);
      if (virages < VIRAGES_MIN) {
        lignes.push(`  ${start.id.padEnd(14)} pas proposé en drift : ${virages} virage(s) payé(s)`);
        continue;
      }
      let court = '';
      const cas = [];
      for (const meteo of /** @type {const} */ (['sec', 'pluie', 'neige'])) {
        if (court) break;
        /** @type {Record<string, { or: number, bronze: number }>} */
        const vehicules = {};
        for (const { id, pilot } of pilotes) {
          const courir = (/** @type {any} */ plus) => simulerDrift(pilot, route, { at: start.at, arrivee: start.arrivee, meteo, ...plus });
          const essais = APPLIQUES.map((/** @type {any} */ conducteur) => courir({ conducteur })).filter((/** @type {any} */ b) => Number.isFinite(b.temps));
          const b = essais.sort((/** @type {any} */ x, /** @type {any} */ y) => y.score - x.score)[0];
          const maladroits = (/** @type {number[]} */ graines) => graines.map((graine) => courir({ conducteur: CONDUCTEURS.maladroit, graine }).score);
          const martele = Math.max(...MARTELAGES.map((/** @type {any} */ m) => courir({ geste: marteler(...m), max: 1500 }).score));
          const tenus = TENUS.map((/** @type {any} */ t) => courir({ geste: sansFrein(...t), max: 1500 }).score);
          const tenu = Math.max(...tenus);
          if (!b) {
            cas.push({ ligne: 'sans score', meteo, id, faute: true, controle: [] });
            continue;
          }
          const or = arrondi(Math.max(b.score, 1.05 * tenu));
          let deux = 0;
          // Deux glisses ne font l'or que si la meilleure en vaut la moitié : on ne l'essaie que là.
          if (2 * Math.max(...essais.map((/** @type {any} */ e) => e.meilleur)) >= or) {
            const paires = Array.from({ length: virages }, (_, i) => Array.from({ length: i }, (_, j) => [j, i])).flat();
            deux = Math.max(...paires.flatMap((seulement) => APPLIQUES.map((/** @type {any} */ conducteur) => courir({ conducteur, seulement }).score)));
            if (deux >= or) {
              court = `${id}, ${meteo}`;
              break;
            }
          }
          const maladroit = /** @type {number} */ (maladroits(CALAGE).sort((x, y) => x - y)[1]);
          const bronze = Math.max(Math.floor(Math.min(PARTS_DRIFT.bronze * or, maladroit) / 10), Math.ceil((1.05 * martele) / 10)) * 10;
          vehicules[id] = { or, bronze };
          const paliers = paliersDrift({ or, bronze });
          const controle = maladroits(CONTROLE);
          const prises = controle.filter((score) => score >= bronze).length;
          const faute = martele >= bronze || tenu >= or || 2 * prises < controle.length;
          const part = (/** @type {number} */ score) => `${Math.round((100 * score) / or)} %`;
          cas.push({ meteo, id, faute, controle: controle.map((score) => ({ score, paliers })), ligne: `or ${String(or).padStart(6)}, bronze ${String(bronze).padStart(5)} (${part(bronze)}) ; appliqué ${b.score}, ${b.nombre} drifts (${b.appuis} appuis, meilleur ${b.meilleur}, plus long ${b.plusLong} s, ×${b.multMax}), ${b.temps.toFixed(0)} s, au bord ${b.bord.toFixed(1)} s ; martelé ${part(martele)} ; sans frein ${tenus.map(part).join(', ')} ; maladroit : bronze ${prises} fois sur ${controle.length}${deux ? ` ; deux virages ${part(deux)}` : ''}` });
        }
        const tous = Object.values(vehicules);
        const milieu = { or: arrondi(mediane(tous.map((p) => p.or))), bronze: arrondi(mediane(tous.map((p) => p.bronze))) };
        if (milieu.or > 0) (departs[start.id] ??= {})[meteo] = { ...milieu, vehicules };
      }
      if (court) {
        delete departs[start.id];
        lignes.push(`  ${start.id.padEnd(14)} pas proposé en drift : deux virages y donnent l'or (${court})`);
        continue;
      }
      for (const { meteo, id, faute, controle, ligne } of cas) {
        lignes.push(`  ${start.id.padEnd(14)} ${meteo.padEnd(5)} ${id.padEnd(9)} ${ligne}${faute ? ' ← FAUTE' : ''}`);
        controles.push(...controle);
        if (faute) fautes += 1;
      }
    }
    const fichier = { format: 'pmb-drift', version: 3, outil: 'npm run courses:drift', departs };
    const out = join(ROOT, 'public/assets/maps', map.id, 'drift.json');
    const texte = `${JSON.stringify(fichier, null, 2)}\n`;
    console.log(`${map.id} (${route.loop ? 'boucle' : 'route ouverte'}, ${(route.length / 1000).toFixed(1)} km, ${VEHICLES.length} véhicules, ${((Date.now() - debut) / 1000).toFixed(0)} s)`);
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
} finally {
  await server.close();
}
if (fautes > 0) console.log(`${fautes} cas où un geste qui ne doit pas payer paie, ou où le maladroit manque trop le bronze (← FAUTE)`);
if (ecarts + fautes > 0) process.exit(1);
