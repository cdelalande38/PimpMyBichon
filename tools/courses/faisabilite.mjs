#!/usr/bin/env node
// @ts-check
// node tools/courses/faisabilite.mjs — chaque rendez-vous de la carrière est-il faisable ? (vague V)
//
// Pour chaque rendez-vous de public/assets/carriere/carriere.json, et chaque véhicule du catalogue que ses
// contraintes permettent (une moto, une voiture), simule la conduite à la main appliquée
// (src/drive/simulationCourse.ts : plein gaz, freinage au dernier moment, direction assistée, SANS NOS)
// dans les conditions du rendez-vous (météo, nombre de tours), puis la compare au seuil de son objectif
// (src/data/courses.ts : seuils du véhicule, météo comprise). Marge = seuil ÷ temps − 1. Chaque véhicule court
// deux fois : tel que le catalogue le donne (« série »), et préparé (`prepare` : le meilleur pneu sous cette
// météo et chaque poste moteur à fond, bouteille de NOS comprise).
//
// Selon l'épreuve, le conducteur et la marge changent :
// - drift : le meilleur des conducteurs appliqués (src/drive/simulationDrift.ts, `APPLIQUES`) ; score ÷ seuil − 1 ;
// - duel : la même conduite à la main, contre l'adversaire à la mesure du véhicule, seul sur la route
//   (src/drive/adversaire/simulation.ts) ; son temps ÷ le nôtre − 1. Le NOS part au début de chaque ligne droite,
//   comme chez l'adversaire (sauf « sans NOS ») ; le contact entre les deux n'est pas compté ;
// - course à plusieurs : la même conduite dans le vrai peloton (tests/unit/peloton-simulation.ts), contacts compris, NOS
//   dans les lignes droites, `PELOTONS` plateaux tirés au sort. Pas de marge en secondes : la part des courses qui
//   remplissent l'objectif, moins ce qu'il en faut au moins (`REUSSITE`) ; « sans effort » n'y est pas mesuré ;
// - rodéo : une course sans faute contre l'adversaire à la mesure du véhicule de série, ses fautes tirées
//   `COURSES` fois ; marge au milieu de ces courses.
//
// « Sans effort » : ce que fait un conducteur qui n'y met rien (pilote automatique ; au drift, DRIFT
// martelé ; au rodéo, tous les rapports passés trop tôt, sans NOS). S'il réussit plus d'une fois sur deux là où il faut
// l'argent, l'or ou finir devant, le rendez-vous est gagné d'avance.
//
// La nuit ne change rien à la conduite simulée. « Sans toucher le bord » : la conduite à la main sert de référence
// quand elle finit sans un contact ; sinon le pilote automatique, qui doit alors finir propre et sous le seuil (sans
// marge de plus : il respecte les panneaux, un joueur va deux fois plus vite). Rien n'est écrit ; sortie en erreur si un rendez-vous passe sous la marge ou se gagne d'avance.
//
// Options : --saison <id> (une seule saison), --rendez-vous <id,id…> (ceux-là seuls), --peloton (les courses à plusieurs seules), --vehicule <id> (un seul véhicule), --marge <part> (marge minimale, 0,05 par défaut),
// --detail (une ligne par véhicule, au lieu du plus serré).

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const seule = args.includes('--saison') ? args[args.indexOf('--saison') + 1] : null;
const seuls = args.includes('--rendez-vous') ? String(args[args.indexOf('--rendez-vous') + 1]).split(',') : null;
const seulVehicule = args.includes('--vehicule') ? args[args.indexOf('--vehicule') + 1] : null;
const MARGE_MIN = args.includes('--marge') ? Number(args[args.indexOf('--marge') + 1]) : 0.05;

const detail = args.includes('--detail');
const pelotonSeul = args.includes('--peloton');

const server = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});

let echecs = 0;
try {
  const sim = await server.ssrLoadModule('/src/drive/simulationCourse.ts');
  const { VEHICLES } = await server.ssrLoadModule('/src/data/vehicles.ts');
  // Sur la route, l'allure réduite ; le rodéo garde la vraie.
  const { performanceDe, performanceRoute } = await server.ssrLoadModule('/src/drive/pilote.ts');
  const { MAPS, validateRoute } = await server.ssrLoadModule('/src/data/maps.ts');
  const { indulgence, seuilsMedailles, tempsReference } = await server.ssrLoadModule('/src/data/courses.ts');
  const { paliersDrift, scoreReference } = await server.ssrLoadModule('/src/data/drift.ts');
  const { APPLIQUES, CONDUCTEURS, marteler, MARTELAGES, sansFrein, simulerDrift, TENUS } = await server.ssrLoadModule('/src/drive/simulationDrift.ts');
  const { adversaireParId, niveauDuel, PILOTAGE_ADVERSAIRE } = await server.ssrLoadModule('/src/data/adversaires.ts');
  const { adversaireAMesure, moinsDeMordant, performanceDansSaCaisse } = await server.ssrLoadModule('/src/drive/adversaire/course.ts');
  const { vehiculePermis } = await server.ssrLoadModule('/src/jeu/carriere.ts');
  const { courseSimulee } = await server.ssrLoadModule('/tests/unit/peloton-simulation.ts');
  const { mesureDuRodeo } = await server.ssrLoadModule('/src/drive/adversaire/rodeo.ts');
  const { createPiloteAdversaire, graineDe, pointsNos } = await server.ssrLoadModule('/src/drive/adversaire/pilotage.ts');
  const { simulerAdversaire } = await server.ssrLoadModule('/src/drive/adversaire/simulation.ts');
  const { chronoDroite, createPiloteDroite } = await server.ssrLoadModule('/src/drive/adversaire/droite.ts');
  const { CONDUITE_PARFAITE, departsRodeo, NIVEAUX_DROITE, VOIE_RODEO } = await server.ssrLoadModule('/src/data/rodeo.ts');
  const { slotsFor } = await server.ssrLoadModule('/src/data/enginePrep.ts');
  const { meilleurPneu } = await server.ssrLoadModule('/src/data/preparation.ts');
  const { WHEEL_SLOTS } = await server.ssrLoadModule('/src/data/wheels.ts');
  const { placeVisee, SAISONS, PROBLEMES_CARRIERE } = await server.ssrLoadModule('/src/data/carriere.ts');
  if (PROBLEMES_CARRIERE.length > 0) throw new Error(`carrière refusée : ${PROBLEMES_CARRIERE.join(' | ')}`);

  /** @type {Map<string, any>} */
  const routes = new Map();
  /** @type {Map<string, any>} */
  const pilotes = new Map();
  const routeDe = (/** @type {string} */ id) => {
    if (routes.has(id)) return routes.get(id);
    const map = MAPS.find((/** @type {{ id: string }} */ m) => m.id === id);
    const file = map ? join(ROOT, 'public/assets/maps', map.id, map.route) : '';
    const route = map && existsSync(file) ? validateRoute(JSON.parse(readFileSync(file, 'utf8')), map) : null;
    routes.set(id, route);
    return route;
  };
  const piloteDe = (/** @type {string} */ carte, /** @type {any} */ vehicle, /** @type {any} */ build = undefined, perf = performanceRoute) => {
    const cle = `${perf.name}|${carte}|${vehicle.id}|${JSON.stringify(build?.parts ?? null)}`;
    if (!pilotes.has(cle)) pilotes.set(cle, sim.piloteDeSimulation(routeDe(carte), perf(vehicle, build)));
    return pilotes.get(cle);
  };
  /** Tout ce qui s'achète et qui compte ici : le pneu de la météo, les postes moteur à fond. */
  const prepare = (/** @type {any} */ vehicle, /** @type {any} */ meteo) => ({
    parts: {
      ...Object.fromEntries(slotsFor(vehicle.engine).map((/** @type {any} */ slot) => [slot.id, slot.options.at(-1).id])),
      [WHEEL_SLOTS.tire]: meilleurPneu(meteo, (/** @type {any} */ t) => !t.kinds || t.kinds.includes(vehicle.kind))?.id,
    },
  });
  const COURSES = 20;
  const PELOTONS = 6;
  // De série, une course bien conduite sur trois ; préparé, une sur deux : on retente autant qu'on veut.
  const REUSSITE = { serie: 1 / 3, prepare: 1 / 2 };
  const graines = Array.from({ length: COURSES }, (_, i) => i + 1);
  const mediane = (/** @type {number[]} */ v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? Number.NaN;
  const vehiculeDe = (/** @type {string} */ id) => VEHICLES.find((/** @type {any} */ v) => v.id === id);

  /** Court avec le NOS envoyé au début de chaque ligne droite d'au moins 100 m, jamais au freinage. */
  const auNos = (/** @type {any} */ pilot, /** @type {() => any} */ courir) => {
    const points = pointsNos(pilot.line, 100, PILOTAGE_ADVERSAIRE.nosRayon);
    const { step } = pilot;
    let nos = 0;
    let avant = Infinity;
    pilot.train.nosReserve = 1;
    pilot.step = (/** @type {number} */ dt, /** @type {any} */ input, /** @type {string} */ kind) => {
      const { s } = pilot.motion;
      if (!input.brake && points.some((/** @type {number} */ p) => p > avant && p <= s)) nos += 1;
      avant = s;
      return step(dt, { ...input, nos }, kind);
    };
    try {
      return courir();
    } finally {
      pilot.step = step;
    }
  };

  /**
   * Un rendez-vous avec ce véhicule : ce qu'il faut (`cible`), ce que fait le conducteur appliqué (`fait`), la marge,
   * ses contacts et la part des courses « sans effort » qui réussissent.
   * @returns {{ cible: string, fait: string, marge: number, contacts: number, facile: number, margeMin?: number, note?: string }}
   */
  const essayer = (/** @type {any} */ rdv, /** @type {any} */ start, /** @type {any} */ vehicle, /** @type {any} */ build) => {
    const pilot = piloteDe(rdv.carte, vehicle, build, rdv.format === 'rodeo' ? performanceDe : performanceRoute);
    const { meteo } = rdv;
    if (rdv.format === 'drift') {
      const seuil = paliersDrift(scoreReference(rdv.carte, rdv.depart, meteo, vehicle.id))[rdv.objectif];
      const courir = (/** @type {any} */ plus) => simulerDrift(pilot, routeDe(rdv.carte), { at: start.at, arrivee: start.arrivee, meteo, ...plus }).score;
      const score = Math.max(...APPLIQUES.map((/** @type {any} */ conducteur) => courir({ conducteur })));
      const reussit = (/** @type {any[]} */ gestes) => gestes.some((geste) => courir({ geste, max: 1500 }) >= seuil);
      const facile = reussit(MARTELAGES.map((/** @type {any} */ m) => marteler(...m))) ? 1 : 0;
      // Pas « sans effort », le manche y suit la route au dixième de seconde ; dit à côté pour juger la difficulté.
      const tenu = reussit(TENUS.map((/** @type {any} */ t) => sansFrein(...t)));
      const maladroit = graines.filter((graine) => courir({ conducteur: CONDUCTEURS.maladroit, graine }) >= seuil).length / COURSES;
      const note = ` (sans frein : ${tenu ? 'oui' : 'non'} ; maladroit : ${Math.round(100 * maladroit)} %)`;
      return { cible: `${seuil} pts`, fait: `${score} pts`, marge: score / seuil - 1, contacts: 0, facile, note };
    }
    if (rdv.format === 'rodeo') {
      const distance = start.arrivee - start.at;
      const rival = mesureDuRodeo(vehicle, undefined, rdv.carte, start, meteo).adversaire;
      const sien = createPiloteDroite(piloteDe(rdv.carte, vehiculeDe(rival.vehicule), undefined, performanceDe), NIVEAUX_DROITE[rdv.niveau]);
      const lui = graines.map((g) => chronoDroite(sien, start.at, VOIE_RODEO, distance, g, meteo));
      const moi = chronoDroite(createPiloteDroite(pilot, CONDUITE_PARFAITE), start.at, -VOIE_RODEO, distance, 0, meteo);
      const mou = createPiloteDroite(pilot, { auVert: { biais: -3, hasard: 0 }, passages: { biais: -3, hasard: 0 }, nos: { a: [], biais: 0, hasard: 0 } });
      const lent = chronoDroite(mou, start.at, -VOIE_RODEO, distance, 0, meteo);
      return { cible: `${s1(mediane(lui))} (${rival.nom})`, fait: s1(moi), marge: mediane(lui) / moi - 1, contacts: 0, facile: lui.filter((t) => lent < t).length / COURSES };
    }
    const tours = rdv.format === 'tours3' ? 3 : 1;
    if (rdv.partants) {
      const nos = rdv.contraintes.includes('sans-nos') ? 0 : 100;
      const places = graines.slice(0, PELOTONS).map((graine) => courseSimulee({ map: rdv.carte, depart: start, partants: rdv.partants, niveau: niveauDuel(rdv.niveau), vehicule: vehicle.id, joueur: 'normal', graine, dt: 1 / 20, max: 1200, nos, pieces: build?.parts, meteo, tours, rivaux: rdv.rivaux }).place);
      const reussies = places.filter((p) => p <= placeVisee(rdv)).length / PELOTONS;
      return { cible: `${placeVisee(rdv)}e au plus sur ${rdv.partants}`, fait: `places ${places.join(' ')}`, marge: reussies - (build ? REUSSITE.prepare : REUSSITE.serie), margeMin: 0, contacts: 0, facile: 0 };
    }
    const options = { at: start.at, arrivee: start.arrivee, tours, meteo };
    const auto = sim.simulerCourse(pilot, { ...options, conduite: 'auto' });
    const courir = () => sim.simulerCourse(pilot, { ...options, conduite: 'main' });
    const main = rdv.objectif === 'devant' && !rdv.contraintes.includes('sans-nos') ? auNos(pilot, courir) : courir();
    // « Sans toucher le bord » : le pilote automatique ne remplace la conduite à la main que si elle touche.
    const r = rdv.contraintes.includes('sans-choc') && main.contacts > 0 ? auto : main;
    let cible = Infinity;
    let nom = '';
    if (rdv.objectif === 'devant') {
      const nomme = adversaireParId(rdv.rivaux?.[0]);
      const rival = nomme ?? adversaireAMesure(vehicle.id);
      const niveau = niveauDuel(rdv.niveau);
      const saPerf = nomme ? performanceDansSaCaisse(performanceRoute(vehicle), vehiculeDe(rival.vehicule).kind) : performanceRoute(vehiculeDe(rival.vehicule));
      const sien = sim.piloteDeSimulation(routeDe(rdv.carte), moinsDeMordant(saPerf, niveau.allure));
      cible = simulerAdversaire(createPiloteAdversaire(sien, niveau, PILOTAGE_ADVERSAIRE, graineDe(rival.id)), start.at, tours, meteo, 0.1, 3600, start.arrivee).temps;
      nom = ` (${rival.nom})`;
    } else {
      const ref = tempsReference(rdv.carte, rdv.depart, rdv.format, vehicle.id);
      if (rdv.objectif !== 'finir' && ref) cible = seuilsMedailles(ref, indulgence(rdv.carte, meteo))[rdv.objectif];
    }
    return { cible: `${s1(cible)}${nom}`, fait: `${s1(r.temps)}${r === auto ? ' (auto)' : ''}`, marge: cible / r.temps - 1, margeMin: r === auto ? 0 : MARGE_MIN, contacts: r.contacts, facile: auto.temps <= cible ? 1 : 0 };
  };
  const s1 = (/** @type {number} */ t) => (Number.isFinite(t) ? `${t.toFixed(1)} s` : '—');
  const pct = (/** @type {number} */ m) => (Number.isFinite(m) ? `${m >= 0 ? '+' : ''}${(m * 100).toFixed(1)} %` : '—');

  console.log(`Marge minimale : ${(MARGE_MIN * 100).toFixed(0)} %, sur chaque véhicule permis, de série et préparé.`);
  console.log('| Saison | n° | Rendez-vous | Carte · départ | Conditions | Contraintes | Objectif | Véhicule | Il faut | Conducteur simulé | Marge | Contacts | Sans effort |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  SAISONS.forEach((/** @type {any} */ saison, /** @type {number} */ s) => {
    if (seule && saison.id !== seule) return;
    saison.rendezVous.forEach((/** @type {any} */ rdv, /** @type {number} */ i) => {
      if ((seuls && !seuls.includes(rdv.id)) || (pelotonSeul && !rdv.partants)) return;
      const route = routeDe(rdv.carte);
      if (!route) {
        console.log(`| ${s + 1} | ${i + 1} | ${rdv.titre} | ${rdv.carte} | route absente (npm run maps:build) | | | | | | | | |`);
        echecs += 1;
        return;
      }
      const departs = rdv.format === 'rodeo' ? departsRodeo(MAPS.find((/** @type {{ id: string }} */ m) => m.id === rdv.carte)) : route.starts;
      const start = departs.find((/** @type {{ id: string }} */ st) => st.id === rdv.depart);
      const permis = VEHICLES.filter((/** @type {any} */ v) => (!seulVehicule || v.id === seulVehicule) && vehiculePermis(rdv, v));
      if (permis.length === 0) return;
      const conditions = [rdv.meteo, rdv.moment, rdv.format].join(', ');
      for (const etat of ['série', 'préparé']) {
        const essais = permis.map((/** @type {any} */ v) => ({ id: v.id, ...essayer(rdv, start, v, etat === 'série' ? undefined : prepare(v, rdv.meteo)) }));
        const contacts = Math.max(...essais.map((/** @type {any} */ e) => e.contacts));
        const montres = detail ? essais : [essais.reduce((/** @type {any} */ a, /** @type {any} */ b) => (b.marge - (b.margeMin ?? MARGE_MIN) < a.marge - (a.margeMin ?? MARGE_MIN) ? b : a))];
        const facile = Math.max(...essais.map((/** @type {any} */ e) => e.facile));
        // « Finir » et le bronze se donnent à qui roule proprement : c'est leur rôle.
        const donne = facile > 0.5 && rdv.objectif !== 'finir' && rdv.objectif !== 'bronze' && etat === 'série';
        const ok = essais.every((/** @type {any} */ e) => e.marge >= (e.margeMin ?? MARGE_MIN)) && !(rdv.contraintes.includes('sans-choc') && contacts > 0) && !donne;
        if (!ok) echecs += 1;
        for (const e of montres) {
          console.log(
            `| ${s + 1} | ${i + 1} | ${rdv.titre} | ${rdv.carte} · ${rdv.depart} | ${conditions} | ${rdv.contraintes.join(', ') || '—'} | ${rdv.objectif}${rdv.niveau ? ` (${rdv.niveau})` : ''} | ${e.id}, ${etat} | ${e.cible} | ${e.fait} | ${pct(e.marge)}${e.marge >= (e.margeMin ?? MARGE_MIN) ? '' : ' ✗'} | ${contacts} | ${Math.round(100 * (detail ? e.facile : facile))} %${e.note ?? ''}${donne ? ' ✗ gagné d’avance' : ''} |`,
          );
        }
      }
    });
  });
} finally {
  await server.close();
}
if (echecs > 0) {
  console.log(`${echecs} cas sous la marge, gagnés d’avance, ou touchant le bord avec « sans toucher le bord »`);
  process.exit(1);
}
