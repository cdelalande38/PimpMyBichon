// Le mode « Rodéo » (src/data/rodeo.ts, src/drive/adversaire/rodeo.ts) : ses lignes droites dans les seules données de
// carte, la course à deux voies sur les vraies routes (chacun la sienne, avant comme après la ligne), le faux départ,
// les notes du joueur, l'adversaire à ta mesure, médailles, records, gains, hauts faits, météo du mode, commandes.
import 'fake-indexeddb/auto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ADVERSAIRES, NIVEAUX_DUEL } from '../../src/data/adversaires.ts';
import { cleRecord, seuilsDe, tempsRodeo } from '../../src/data/courses.ts';
import { ECONOMIE, ECONOMIE_DUEL, ECONOMIE_DUEL_RODEO } from '../../src/data/economie.ts';
import { cartesDuFormat, MAPS, validateMapManifest, validateRoute } from '../../src/data/maps.ts';
import type { MapManifest, MapRoute, MapStart } from '../../src/data/mapTypes.ts';
import { formatDuMode, modeDe } from '../../src/data/modes.ts';
import { ANNONCE_FAUX_DEPART, CONDUITE_PARFAITE, departsRodeo, FAUX_DEPART, NIVEAUX_DROITE, VOIE_RODEO, type ConduiteDroite } from '../../src/data/rodeo.ts';
import { VEHICLES } from '../../src/data/vehicles.ts';
import type { VehicleManifest } from '../../src/data/vehicleTypes.ts';
import { createPiloteDroite, pasDroite, remettreDroite } from '../../src/drive/adversaire/droite.ts';
import { mesureDuRodeo, RodeoEnCourse } from '../../src/drive/adversaire/rodeo.ts';
import type { DriveInput, Weather } from '../../src/drive/contrat.ts';
import type { CourseFinie } from '../../src/drive/course.ts';
import { armerDepart, createDepart, pasDepart, tenuSurLaLigne, type EtatDepart } from '../../src/drive/depart.ts';
import { createPilot, performanceDe } from '../../src/drive/pilote.ts';
import { createRail } from '../../src/drive/rail.ts';
import { calculerGains } from '../../src/jeu/gains.ts';
import type { StatsRodeo } from '../../src/jeu/contrat.ts';
import { AUTO_INPUT, debutDeSortie, resultatDe, sanitizeDrivePrefs, useDrive } from '../../src/state/drive.ts';
import { verifierDroites } from '../../tools/maps/droites.mjs';

const DT = 1 / 60;
const VOITURE = { demiLargeur: 0.95, demiLongueur: 2.2 };
const LIGNES = MAPS.flatMap((map) => departsRodeo(map).map((depart) => ({ map, depart })));
const construite = (map: MapManifest) => existsSync(`public/assets/maps/${map.id}/${map.route}`);
const lues = new Map<string, MapRoute>();
const route = (map: MapManifest): MapRoute => {
  const r = lues.get(map.id) ?? validateRoute(JSON.parse(readFileSync(`public/assets/maps/${map.id}/${map.route}`, 'utf8')), map);
  lues.set(map.id, r);
  return r;
};

/** Une ligne droite sans fin sous la main : la première carte construite. */
const [ESSAI] = LIGNES.filter(({ map }) => construite(map));

interface Joueur {
  conduite?: ConduiteDroite;
  /** Appuie sur « rapport » pendant les feux. */
  tropTot?: boolean;
}

/** Le joueur (un conducteur de ligne droite dans la voie de droite) contre l'adversaire, `apres` s passé la ligne. */
function courir(map: MapManifest, depart: MapStart, vehicle: VehicleManifest, { conduite = CONDUITE_PARFAITE, tropTot = false }: Joueur = {}, meteo: Weather = 'sec', niveau = 1, apres = 0) {
  const rail = createRail(route(map));
  const adversaire = ADVERSAIRES.find((a) => a.vehicule === vehicle.id) ?? ADVERSAIRES[0]!;
  const rodeo = new RodeoEnCourse(adversaire, vehicle, rail, NIVEAUX_DUEL[niveau]!, 7);
  const p = createPiloteDroite(createPilot(rail, performanceDe(vehicle)), conduite);
  const aCourir = depart.arrivee! - depart.at;
  const etat: EtatDepart = createDepart();
  const lancer = () => {
    remettreDroite(p, depart.at, -VOIE_RODEO, aCourir, 1);
    p.pilot.setWeather(meteo);
    rodeo.pilote.pilot.setWeather(meteo);
    armerDepart(etat, depart.at, rail.loop, false, 1, aCourir);
    rodeo.depart(p.pilot, 'car', depart.at, p.pilot.motion.offset, VOITURE.demiLargeur, VOITURE.demiLongueur, 1, true, aCourir);
  };
  lancer();
  let ecartVoie = 0;
  let plusPres = Infinity;
  let fini: { temps: number; stats: StatsRodeo } | null = null;
  const dits = new Set<string>();
  const pas = () => {
    const { motion } = p.pilot;
    if (tropTot && etat.phase === 'feux' && etat.rouges === 2 && !p.input.rapport) p.input.rapport = 1;
    if (fini) p.pilot.step(DT, { ...AUTO_INPUT, voie: -VOIE_RODEO }, 'car');
    else {
      const tenu = rodeo.tenir(etat, p.input);
      pasDroite(p, DT, tenu);
      ecartVoie = Math.max(ecartVoie, Math.abs(motion.offset + VOIE_RODEO), Math.abs(rodeo.offset - VOIE_RODEO));
    }
    pasDepart(etat, DT, true, motion.s, rail, motion.finished);
    rodeo.pas(DT, p.pilot, etat);
    if (rodeo.annonce) dits.add(rodeo.annonce.texte);
    const long = Math.abs(motion.s - rodeo.pilote.pilot.motion.s) - 2 * VOITURE.demiLongueur;
    const cote = Math.abs(motion.offset - rodeo.offset) - 2 * VOITURE.demiLargeur;
    plusPres = Math.min(plusPres, Math.max(long, cote));
    if (etat.phase === 'arrive' && !fini) fini = { temps: etat.arrivee / 1000, stats: rodeo.bilanJoueur(motion.speed) };
  };
  let reste = 120;
  for (; reste > 0 && !fini; reste -= DT) pas();
  for (let t = 0; t < apres; t += DT) pas();
  return { fini: fini as { temps: number; stats: StatsRodeo } | null, rodeo, etat, ecartVoie, plusPres, dits, lancer, joueur: p.pilot };
}

describe('lignes droites, dans les données des cartes', () => {
  it('une carte de plus n’a besoin que de son champ `droites` ; sans lui, elle n’est pas proposée', () => {
    const base = { name: 'X', kind: 'route', order: 9, route: 'route.json', credits: [{ source: 'IGN', licence: 'Licence Ouverte 2.0', date: '2026-11' }] };
    const avec = validateMapManifest({ ...base, id: 'neuve', droites: [{ id: 'piste', label: 'La piste', at: 50, longueur: 1200 }, { id: 'bout', label: 'Le bout', at: 0, longueur: 500 }] }, 'neuve');
    const sans = validateMapManifest({ ...base, id: 'sans' }, 'sans');
    expect(departsRodeo(avec)).toEqual([
      { id: 'piste-400', label: 'La piste · 400 m', at: 50, arrivee: 450 },
      { id: 'piste-1000', label: `La piste · ${(1000).toLocaleString('fr-FR')} m`, at: 50, arrivee: 1050 },
      { id: 'bout-400', label: 'Le bout · 400 m', at: 0, arrivee: 400 },
    ]);
    expect(cartesDuFormat('rodeo', [avec, sans])).toEqual([avec]);
    expect(cartesDuFormat('tour1', [avec, sans])).toEqual([avec, sans]);
    for (const droites of [[], 'x', [{ id: 'a', label: 'A', at: -1, longueur: 500 }], [{ id: 'a', label: 'A', at: 1 }], [{ id: 'a', label: 'A', at: 1, longueur: 500 }, { id: 'a', label: 'B', at: 9, longueur: 500 }]])
      expect(() => validateMapManifest({ ...base, id: 'neuve', droites }, 'neuve'), JSON.stringify(droites)).toThrow(/droites/);
  });

  it('celles du catalogue tiennent sur leur route, et ne sont pas des départs des autres modes', () => {
    expect(LIGNES.length).toBeGreaterThan(0);
    for (const map of cartesDuFormat('rodeo').filter(construite)) {
      const r = route(map);
      expect(verifierDroites(map as Parameters<typeof verifierDroites>[0], r as Parameters<typeof verifierDroites>[1]), map.id).toEqual([]);
      for (const depart of departsRodeo(map)) expect(r.starts.map((s) => s.id), map.id).not.toContain(depart.id);
    }
  });

  it('le contrôle refuse un virage, une chaussée étroite, une route trop courte', () => {
    // Un quart de tour de 100 m de rayon au bout de 300 m.
    const rail: number[] = [];
    for (let s = 0; s <= 900; s += 2) {
      const a = Math.min(Math.PI / 2, Math.max(0, s - 300) / 100);
      const l = Math.max(0, s - 300 - 50 * Math.PI);
      rail.push(Math.min(s, 300) + 100 * Math.sin(a), 0, 100 * (1 - Math.cos(a)) + l);
    }
    const r = { rail, step: 2, length: 900, loop: false, sections: [{ from: 0, to: 700, width: 7 }, { from: 700, to: 900, width: 5 }] };
    const dit = (at: number, longueur: number) => verifierDroites({ droites: [{ id: 'd', at, longueur }] }, r).join(' ');
    expect(dit(0, 150)).toBe('');
    expect(dit(0, 400)).toMatch(/virage de 100 m/);
    expect(dit(0, 280)).toMatch(/juste après/);
    expect(dit(480, 250)).toMatch(/chaussée de 5 m/);
    expect(dit(500, 400)).toMatch(/après ses 400 m/);
  });
});

describe('la course, sur les vraies routes', () => {
  it('chacun sa voie, aucun contact, ni en course ni passé la ligne ; un temps proche de la référence', () => {
    for (const { map, depart } of LIGNES.filter((l) => construite(l.map))) {
      for (const vehicle of VEHICLES) {
        for (const meteo of ['sec', 'neige'] as const) {
          const nom = `${map.id} ${depart.id} ${vehicle.id} ${meteo}`;
          const c = courir(map, depart, vehicle, {}, meteo, 1, 12);
          expect(c.fini, nom).not.toBeNull();
          expect(c.ecartVoie, nom).toBeLessThan(0.6);
          expect(c.plusPres, nom).toBeGreaterThan(0);
          expect(c.rodeo.duel.verdict, nom).not.toBeNull();
          const reference = tempsRodeo(map.id, depart.id, vehicle.id, meteo)!;
          expect(Math.abs(c.fini!.temps - reference), nom).toBeLessThan(0.15);
          expect(c.fini!.temps, nom).toBeLessThan(seuilsDe(map.id, depart.id, 'rodeo', vehicle.id, meteo)!.or);
        }
      }
    }
  }, 240_000);

  it('une conduite sans faute se compte sans faute, et bat plus souvent le Facile que le Difficile', () => {
    const { map, depart } = ESSAI!;
    const v = VEHICLES[0]!;
    const c = courir(map, depart, v);
    const { stats } = c.fini!;
    expect(stats).toMatchObject({ corrects: 0, rates: 0, auVert: 'parfait', fauxDepart: false });
    expect(stats.parfaits).toBeGreaterThan(0);
    expect(stats.vitesseLigne).toBeGreaterThan(60);
    expect(c.dits).toContain('Départ parfait');
    expect(c.dits).toContain('Parfait');
    const ecart = (niveau: number) => {
      const x = courir(map, depart, v, {}, 'sec', niveau).rodeo.duel.verdict!;
      return x.gagne ? x.ecart : -x.ecart;
    };
    expect(ecart(0)).toBeGreaterThan(ecart(2));
    expect(ecart(0)).toBeGreaterThan(0);
  });

  it('mal conduite, elle se perd contre le Difficile, et l’écran dit pourquoi', () => {
    const { map, depart } = ESSAI!;
    const c = courir(map, depart, VEHICLES[0]!, { conduite: { auVert: { biais: -3, hasard: 0 }, passages: { biais: -2.6, hasard: 0 }, nos: { a: [], biais: 0, hasard: 0 } } }, 'sec', 2);
    expect(c.rodeo.duel.verdict?.gagne).toBe(false);
    expect(c.fini!.stats.rates).toBeGreaterThan(0);
    expect(c.dits).toContain('Moteur étouffé');
    expect(c.dits).toContain('Raté, trop tôt');
  });

  it('faux départ : annoncé, retenu une demi-seconde après le vert, et la revanche l’oublie', () => {
    const { map, depart } = ESSAI!;
    const v = VEHICLES[0]!;
    const propre = courir(map, depart, v);
    const c = courir(map, depart, v, { tropTot: true });
    expect(c.dits).toContain(ANNONCE_FAUX_DEPART.texte);
    expect(c.fini!.stats.fauxDepart).toBe(true);
    const cout = c.fini!.temps - propre.fini!.temps;
    expect(cout).toBeGreaterThan(FAUX_DEPART * 0.8);
    expect(cout).toBeLessThan(FAUX_DEPART * 1.3);
    c.lancer();
    expect(c.rodeo.bilanJoueur(0)).toEqual({ vitesseLigne: 0, parfaits: 0, corrects: 0, rates: 0, auVert: 'rate', fauxDepart: false });
    expect(c.rodeo.annonce).toBeNull();
    expect(tenuSurLaLigne(c.etat)).toBe(true);
    // Un appui d'avant la course ne compte pas.
    expect(c.rodeo.tenir(c.etat, { ...AUTO_INPUT, rapport: 12 } as DriveInput)).toBe(true);
    expect(c.rodeo.bilanJoueur(0).fauxDepart).toBe(false);
  });

  it('la revanche change les fautes de l’adversaire, pas la grille', () => {
    const { map, depart } = ESSAI!;
    const c = courir(map, depart, VEHICLES[0]!, {}, 'sec', 1);
    const premier = c.rodeo.duel.verdict!;
    const { s, offset } = { s: depart.at, offset: VOIE_RODEO };
    c.lancer();
    expect(c.rodeo.grille).toMatchObject({ mode: 'cote', offsetJoueur: -VOIE_RODEO, offsetAdversaire: offset, sJoueur: s });
    const temps = (graine: number) => {
      const r = new RodeoEnCourse(ADVERSAIRES[0]!, VEHICLES[0]!, createRail(route(map)), NIVEAUX_DUEL[1]!, graine);
      const etat = createDepart();
      const joueur = createPilot(createRail(route(map)), performanceDe(VEHICLES[0]!));
      armerDepart(etat, depart.at, false, false, 1, 400);
      r.depart(joueur, 'car', depart.at, -VOIE_RODEO, 0.95, 2.2, 1, true, 400);
      for (let t = 0; t < 60 && r.duel.adv.phase !== 'arrive'; t += DT) {
        pasDepart(etat, DT, true, depart.at, r['rail'], false);
        r.pas(DT, joueur, etat);
      }
      return r.duel.adv.arrivee;
    };
    expect(temps(1)).toBe(temps(1));
    expect(temps(1)).not.toBe(temps(2));
    expect(premier).toBeTruthy();
  });

  it('chaque niveau du duel a sa conduite, et l’adversaire à ta mesure est le plus proche en temps', () => {
    for (const n of NIVEAUX_DUEL) expect(NIVEAUX_DROITE[n.id], n.id).toBeDefined();
    const { map, depart } = LIGNES[0]!;
    for (const v of VEHICLES) {
      const m = mesureDuRodeo(v, undefined, map.id, depart, 'sec');
      expect(m.temps, v.id).toBe(tempsRodeo(map.id, depart.id, v.id, 'sec'));
      const ecarts = ADVERSAIRES.map((a) => Math.abs(tempsRodeo(map.id, depart.id, a.vehicule, 'sec')! - m.temps!));
      expect(Math.abs(tempsRodeo(map.id, depart.id, m.adversaire!.vehicule, 'sec')! - m.temps!), v.id).toBe(Math.min(...ecarts));
    }
  });
});

describe('temps, médailles, records, gains', () => {
  it('chaque ligne droite a le temps de chaque véhicule sous chaque météo, plus long quand ça glisse', () => {
    for (const { map, depart } of LIGNES)
      for (const v of VEHICLES) {
        const [sec, pluie, neige] = (['sec', 'pluie', 'neige'] as const).map((m) => tempsRodeo(map.id, depart.id, v.id, m));
        expect(sec, `${map.id} ${depart.id} ${v.id}`).toBeGreaterThan(8);
        expect(pluie!).toBeGreaterThanOrEqual(sec!);
        // À un dixième près : la moins puissante ne patine nulle part.
        expect(neige!).toBeGreaterThan(pluie! - 0.15);
      }
  });

  const finie = (temps: number, rodeo: Partial<StatsRodeo> = {}): CourseFinie => ({
    carte: LIGNES[0]!.map.id,
    depart: LIGNES[0]!.depart.id,
    vehicule: VEHICLES[0]!.id,
    format: 'rodeo',
    meteo: 'sec',
    moment: 'nuit',
    temps,
    tours: [temps],
    stats: { distance: 400, vitesseMax: 120, glisse: 0, chocs: 0, nos: 2 },
    rodeo: { vitesseLigne: 120, parfaits: 3, corrects: 0, rates: 0, auVert: 'parfait', fauxDepart: false, ...rodeo },
  });

  it('un record par ligne droite et par véhicule ; la médaille au temps', () => {
    const { carte, depart, vehicule } = finie(1);
    const seuils = seuilsDe(carte, depart, 'rodeo', vehicule, 'sec')!;
    expect(resultatDe(finie(seuils.or - 0.01), {}).medaille).toBe('or');
    expect(resultatDe(finie(seuils.bronze + 0.01), {}).medaille).toBeNull();
    const meilleurs = { [cleRecord(carte, depart, 'rodeo', vehicule)]: 15_000, [cleRecord(carte, depart, 'rodeo', 'autre')]: 9_000 };
    expect(resultatDe(finie(16), meilleurs).ancienRecord).toBe(15);
    // Ailleurs, la clé n'a pas bougé : les records gardés restent.
    expect(cleRecord('c', 'd', 'tour1', vehicule)).toBe('course2|c|d|tour1');
  });

  it('passé la ligne, l’app reprend le volant sans quitter la voie du joueur', () => {
    const { input } = debutDeSortie({ format: 'rodeo', direction: 'libre', directionDrift: 'libre', input: { ...AUTO_INPUT } });
    const avant = useDrive.getState();
    useDrive.setState({ input });
    useDrive.getState().terminerCourse(finie(16));
    expect(useDrive.getState().input).toMatchObject({ auto: true, voie: -VOIE_RODEO });
    useDrive.setState(avant);
  });

  it('un rodéo paie à la minute comme un duel, jamais de prime « sans choc »', () => {
    const { bronze, argent, or } = ECONOMIE.rodeo.medaille;
    expect(bronze < argent && argent < or).toBe(true);
    const gains = calculerGains(resultatDe(finie(1000), {}));
    expect(gains.detail.map((l) => l.dollars)).not.toContain(0);
    // Or et victoire : 90 s de duel, 35 s de rodéo avec les feux et l'écran de fin.
    const parMinute = (b: typeof ECONOMIE.rodeo, v: number, s: number) => ((b.base + b.medaille.or + b.sansChoc + v) / s) * 60;
    const rapport = parMinute(ECONOMIE.rodeo, ECONOMIE_DUEL_RODEO.victoire.or, 35) / parMinute(ECONOMIE.tour1, ECONOMIE_DUEL.victoire.or, 90);
    expect(rapport).toBeGreaterThan(0.6);
    expect(rapport).toBeLessThan(1.1);
  });
});

describe('le mode au menu et aux commandes', () => {
  it('le format dit le mode, quel que soit le duel gardé', () => {
    expect(formatDuMode('rodeo', 'tours3')).toBe('rodeo');
    expect([modeDe('rodeo', true), modeDe('rodeo', false)]).toEqual(['rodeo', 'rodeo']);
  });

  it('à la main : boîte à la main, voie tenue, ni manche, ni frein, ni drift', () => {
    const { input } = debutDeSortie({ format: 'rodeo', direction: 'libre', directionDrift: 'libre', input: { ...AUTO_INPUT } });
    expect(input).toMatchObject({ auto: false, assist: true, manuelle: true, voie: -VOIE_RODEO });
    expect(debutDeSortie({ format: 'tour1', direction: 'libre', directionDrift: 'libre', input: { ...AUTO_INPUT } }).input.manuelle).toBeUndefined();
    useDrive.setState({ input, map: 'x' });
    useDrive.getState().setManual({ throttle: 1, brake: 1, reverse: true, drift: true, steer: -1 });
    expect(useDrive.getState().input).toMatchObject({ throttle: 1, brake: 0 });
    for (const cle of ['steer', 'reverse', 'drift'] as const) expect(useDrive.getState().input[cle], cle).toBeUndefined();
    useDrive.setState({ input: { ...AUTO_INPUT }, map: null });
  });

  it('sa météo à lui : sec d’origine, gardée à part, celle des autres modes revient', () => {
    useDrive.setState({ format: 'tour1', weather: 'neige', autreMeteo: sanitizeDrivePrefs({}).autreMeteo });
    const { setFormat, setWeather } = useDrive.getState();
    setFormat('rodeo');
    expect(useDrive.getState().weather).toBe('sec');
    setWeather('pluie');
    setFormat('drift');
    expect(useDrive.getState().weather).toBe('neige');
    setFormat('balade');
    setFormat('rodeo');
    expect(useDrive.getState().weather).toBe('pluie');
    expect(sanitizeDrivePrefs({ autreMeteo: 'grêle' }).autreMeteo).toBe('sec');
  });
});
