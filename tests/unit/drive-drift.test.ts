// Drift au frein (src/data/adherence.ts, `DRIFT` ; src/drive/pilote.ts ; demande du 18 novembre 2026) : un coup
// de frein bref, à bonne vitesse et le manche braqué, fait décrocher l'arrière ; le freinage droit ou tenu
// freine comme avant ; la glisse se tient au gaz dans le virage, s'éteint en ligne droite, se rattrape en
// relâchant ou en contre-braquant, reste bornée si l'on insiste ; la direction assistée tient l'angle ;
// une propulsion tient plus d'angle qu'une traction ; une moto glisse peu ; le pilote automatique ne drifte pas.
// Le manche des essais suit l'axe de la route (`mancheVersAxe`, la conduite des paliers de médaille).

import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { intensiteDrift, virageSerre } from '../../src/audio/sfx/regles.ts';
import { DRIFT, METEOS, SURVIRAGE } from '../../src/data/adherence.ts';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { driftPropose, paliersDrift, scoreReference, VIRAGES_MIN } from '../../src/data/drift.ts';
import { MAPS } from '../../src/data/maps.ts';
import { vehicleById, VEHICLES } from '../../src/data/vehicles.ts';
import type { DriveInput, Weather } from '../../src/drive/contrat.ts';
import { distanceArrivee } from '../../src/drive/depart.ts';
import { createPilot, performanceRoute, type PilotWithProfile } from '../../src/drive/pilote.ts';
import { createPose, createRail } from '../../src/drive/rail.ts';
import { CONDUCTEURS, mancheVersAxe, MARTELAGES, marteler, sansFrein, simulerDrift, TENUS, viragesPayes } from '../../src/drive/simulationDrift.ts';
import { trouverVirages } from '../../src/drive/virages.ts';
import { createEtatDrift, pasDrift } from '../../src/jeu/drift.ts';

const DT = 1 / 60;
const deg = (rad: number) => ((rad * 180) / Math.PI).toFixed(0);

function relever(text: string): void {
  console.log(text);
  const file = process.env.PMB_RELEVES;
  if (file) appendFileSync(file, `${text}\n`);
}

type Segment = { line: number } | { arc: number; turn: number };

/** Route d'essai (chaussée large : on glisse sans toucher le bord). */
function route(segments: Segment[], width = 24): MapRoute {
  const step = 2;
  const rail: number[] = [0, 0, 0];
  let x = 0;
  let z = 0;
  let heading = 0;
  let travelled = 0;
  let next = step;
  const fine = 0.05;
  for (const segment of segments) {
    const length = 'line' in segment ? segment.line : Math.abs(segment.turn) * segment.arc;
    const rate = 'line' in segment ? 0 : segment.turn / length;
    for (let d = 0; d < length - 1e-9; d += fine) {
      heading += rate * fine;
      x += Math.cos(heading) * fine;
      z -= Math.sin(heading) * fine;
      travelled += fine;
      if (travelled >= next - 1e-9) {
        rail.push(x, 0, z);
        next += step;
      }
    }
  }
  const length = (rail.length / 3 - 1) * step;
  return { format: 'pmb-carte', version: 1, id: 'essai', loop: false, length, step, rail, sections: [{ from: 0, to: length, ground: 'sol', urban: false, lanes: 2, width }], chunks: [], starts: [], far: null };
}

/** 300 m droits, une longue courbe à gauche de 60 m de rayon (un demi-tour et demi), 600 m droits. */
const EPINGLE = route([{ line: 300 }, { arc: 60, turn: 1.5 * Math.PI }, { line: 600 }]);
const ENTREE = 300;
const SORTIE = 300 + 1.5 * Math.PI * 60;

function pilotOf(id: string, weather: Weather = 'sec', r: MapRoute = EPINGLE): { pilot: PilotWithProfile; kind: 'car' | 'bike' } {
  const vehicle = vehicleById(id);
  if (!vehicle) throw new Error(id);
  const pilot = createPilot(createRail(r), performanceRoute(vehicle));
  pilot.setWeather(weather);
  return { pilot, kind: vehicle.kind };
}

const pose = createPose();
const input: DriveInput = { auto: false, throttle: 0, brake: 0, lane: 0, steer: 0 };

/** Un pas : le manche suit l'axe, plus `plus` (négatif : vers la gauche) ; gaz, frein, aide. */
function pas(pilot: PilotWithProfile, kind: 'car' | 'bike', throttle: number, brake = 0, plus = 0, assist = false): number {
  input.throttle = throttle;
  input.brake = brake;
  input.assist = assist;
  input.steer = Math.max(-1, Math.min(1, mancheVersAxe(pilot, pilot.rail.poseAt(pilot.motion.s, pose).curvature) + plus));
  return pilot.step(DT, input, kind).drift ?? 0;
}

/** Lancé sur l'axe jusqu'à `kmh`, tenu jusqu'à l'abscisse `s`. */
function amener(pilot: PilotWithProfile, kind: 'car' | 'bike', kmh: number, s: number, assist = false): void {
  for (let i = 0; i < 60 * 120 && pilot.motion.s < s; i += 1) pas(pilot, kind, Math.min(1, Math.max(0, (kmh / 3.6 - pilot.motion.speed) * 0.8 + 0.2)), 0, 0, assist);
}

/** Coup de frein de `seconds` s, manche poussé de `plus` au-delà de l'axe, puis relâché (la glisse part au relâché). */
function coup(pilot: PilotWithProfile, kind: 'car' | 'bike', seconds = 0.15, plus = -0.65, assist = false): void {
  for (let t = 0; t < seconds - 1e-9; t += DT) pas(pilot, kind, 0, 1, plus, assist);
  pas(pilot, kind, 0, 0, plus, assist);
}

/** Pendant `seconds` s : rend la dérive la plus faible et la plus forte (valeur absolue). */
function tenir(pilot: PilotWithProfile, kind: 'car' | 'bike', seconds: number, throttle = 1, plus = 0, assist = false): { min: number; max: number } {
  let min = Infinity;
  let max = 0;
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    const d = Math.abs(pas(pilot, kind, throttle, 0, plus, assist));
    min = Math.min(min, d);
    max = Math.max(max, d);
  }
  return { min, max };
}

describe('drift au frein', () => {
  it('coup de frein bref en appui : l’arrière décroche ; tenu, ou en ligne droite sans braquer : un freinage comme avant', () => {
    const essai = (seconds: number, ligneDroite: boolean) => {
      const { pilot, kind } = pilotOf('concept');
      amener(pilot, kind, 60, ligneDroite ? 150 : ENTREE + 15);
      coup(pilot, kind, seconds, ligneDroite ? 0 : -0.65);
      const glisse = pilot.glisse;
      return { glisse, max: tenir(pilot, kind, 1).max, pilot };
    };
    const bref = essai(0.15, false);
    const tenu = essai(0.8, false);
    const droit = essai(0.15, true);
    relever(`concept, sec, 60 km/h en appui : coup de frein bref → ${deg(bref.max)}° ; freinage tenu → ${deg(tenu.max)}° ; en ligne droite sans braquer → ${deg(droit.max)}°`);
    // Virage à gauche, manche à gauche : la caisse part à gauche (dérive positive).
    expect(bref.glisse).toBe(1);
    expect(bref.max).toBeGreaterThan(0.35);
    expect(tenu.glisse).toBe(0);
    expect(tenu.max).toBeLessThan(0.15);
    expect(droit.glisse).toBe(0);
    expect(droit.max).toBeLessThan(0.02);
  });

  it('trop lent : le coup de frein ne lance rien', () => {
    const { pilot, kind } = pilotOf('concept');
    amener(pilot, kind, DRIFT.vitesseMin * 3.6 * 0.7, ENTREE + 15);
    coup(pilot, kind);
    expect(pilot.glisse).toBe(0);
    expect(tenir(pilot, kind, 1, 0.3).max).toBeLessThan(0.15);
  });

  it('la glisse se tient au gaz dans le virage ; gaz relâché, la caisse se remet droite', () => {
    const { pilot, kind } = pilotOf('concept');
    amener(pilot, kind, 60, ENTREE + 15);
    coup(pilot, kind);
    tenir(pilot, kind, 0.8);
    const tenue = tenir(pilot, kind, 2.5);
    relever(`concept, sec, courbe de 60 m : glisse tenue plein gaz de ${deg(tenue.min)}° à ${deg(tenue.max)}°, ${(pilot.motion.speed * 3.6).toFixed(0)} km/h`);
    expect(pilot.motion.s).toBeLessThan(SORTIE);
    expect(tenue.min).toBeGreaterThan(0.2);
    expect(tenue.max).toBeLessThan(DRIFT.lache);
    expect(pilot.glisse).toBe(1);
    let droite = -1;
    for (let t = 0; t < 3; t += DT) {
      pas(pilot, kind, 0);
      if (droite < 0 && Math.abs(pilot.motion.drift ?? 0) < 0.05) droite = t;
    }
    relever(`  gaz relâché : droite en ${droite.toFixed(2)} s`);
    expect(droite).toBeGreaterThan(0);
    expect(droite).toBeLessThan(1.5);
    expect(pilot.glisse).toBe(0);
  });

  it('en ligne droite, plein gaz, la glisse s’éteint d’elle-même (pas de glisse sans fin)', () => {
    const { pilot, kind } = pilotOf('concept');
    amener(pilot, kind, 70, 120);
    coup(pilot, kind, 0.15, -0.75);
    expect(pilot.glisse).toBe(1);
    let finie = -1;
    for (let t = 0; t < 4; t += DT) {
      pas(pilot, kind, 1);
      if (finie < 0 && pilot.glisse === 0) finie = t;
    }
    relever(`concept, sec, ligne droite plein gaz après un coup de frein braqué : glisse finie en ${finie.toFixed(2)} s`);
    expect(finie).toBeGreaterThan(0);
    expect(finie).toBeLessThan(2);
    expect(Math.abs(pilot.motion.drift ?? 0)).toBeLessThan(0.05);
  });

  it('contre-braquer rattrape la glisse', () => {
    const { pilot, kind } = pilotOf('concept');
    amener(pilot, kind, 60, ENTREE + 15);
    coup(pilot, kind);
    tenir(pilot, kind, 0.8);
    let droite = -1;
    for (let t = 0; t < 3; t += DT) {
      // Franchement de l'autre côté du virage.
      pas(pilot, kind, 0.6, 0, 1.2);
      if (droite < 0 && Math.abs(pilot.motion.drift ?? 0) < 0.05) droite = t;
    }
    relever(`concept, sec : contre-braqué (gaz 0,6) → droite en ${droite.toFixed(2)} s`);
    expect(droite).toBeGreaterThan(0);
    expect(droite).toBeLessThan(1.5);
  });

  // Retour du 24 décembre 2026 : « le drift part un peu trop, le véhicule fait un demi-tour complet » (DRIFT tapé, manche à fond).
  it('manche à fond, plein gaz, DRIFT tapé ou tenu, frein pulsé : l’angle reste borné, jamais de tête-à-queue', () => {
    for (const id of ['concept', 'cox', 'van', 'buggy', 'hot-rod', 'camion']) {
      for (const meteo of ['sec', 'pluie', 'neige'] as const) {
        for (const [nom, duree] of [['frein pulsé', 0], ['DRIFT tapé', 0.1], ['DRIFT tapé', 0.3], ['DRIFT tenu 1 s', 1], ['DRIFT tenu', 9]] as const) {
          for (const kmh of [50, 80]) {
            const { pilot, kind } = pilotOf(id, meteo);
            amener(pilot, kind, kmh, ENTREE + 15);
            if (duree === 0) coup(pilot, kind, 0.15, -1);
            else pilot.demanderDrift!();
            let max = 0;
            for (let t = 0; t < 4; t += DT) max = Math.max(max, Math.abs(pilot.step(DT, { auto: false, throttle: 1, brake: 0, lane: 0, steer: -1, drift: t < duree || undefined }, kind).drift ?? 0));
            expect(max, `${id}, ${meteo}, ${nom}, ${kmh} km/h`).toBeLessThanOrEqual(DRIFT.assiste * 1.1);
          }
        }
      }
    }
  });

  it('direction assistée : l’aide tient l’angle, sous le tête-à-queue', () => {
    const { pilot, kind } = pilotOf('concept');
    amener(pilot, kind, 60, ENTREE + 15, true);
    coup(pilot, kind, 0.15, -1.2, true);
    expect(pilot.glisse).toBe(1);
    tenir(pilot, kind, 0.8, 1, 0, true);
    const tenue = tenir(pilot, kind, 2, 1, 0, true);
    relever(`concept, sec, direction assistée : glisse tenue de ${deg(tenue.min)}° à ${deg(tenue.max)}°`);
    expect(tenue.min).toBeGreaterThan(0.2);
    expect(tenue.max).toBeLessThanOrEqual(DRIFT.assiste * 1.15);
  });

  it('une propulsion tient plus d’angle qu’une traction ; une moto glisse peu, sans tête-à-queue', () => {
    const angle = (id: string) => {
      const { pilot, kind } = pilotOf(id);
      amener(pilot, kind, 50, ENTREE + 15);
      coup(pilot, kind);
      tenir(pilot, kind, 0.8);
      return { ...tenir(pilot, kind, 1.5), kind };
    };
    const cox = angle('cox');
    const van = angle('van');
    const moto = angle('sportive');
    relever(`courbe de 60 m, 50 km/h, glisse tenue plein gaz : cox (propulsion) ${deg(cox.min)}–${deg(cox.max)}°, van (traction) ${deg(van.min)}–${deg(van.max)}°, sportive (moto) ${deg(moto.min)}–${deg(moto.max)}°`);
    expect(cox.max).toBeGreaterThan(van.max);
    expect(moto.max).toBeLessThanOrEqual(SURVIRAGE.moto.max + 1e-9);
  });

  it('le pilote automatique ne drifte pas, même frein pulsé', () => {
    const { pilot, kind } = pilotOf('concept');
    for (let i = 0; i < 60 * 40; i += 1) {
      const m = pilot.step(DT, { auto: true, throttle: 0, brake: i % 20 < 5 ? 1 : 0, lane: 0, steer: -1 }, kind);
      expect(Math.abs(m.drift ?? 0)).toBe(0);
    }
    expect(pilot.glisse).toBe(0);
  });
});

// Tableau mesuré (hors navigateur) : sur un lacet de Monaco (ville) et une courbe rapide du plateau Matheysin, un
// coup de frein type (0,15 s, manche poussé de 0,65 vers l'intérieur) à l'entrée du virage, puis plein gaz en
// suivant l'axe de la route : l'angle le plus fort, la durée de glisse (dérive d'au moins 10°), le bord, le
// tête-à-queue ; pour une propulsion (la Cox), une traction (le van) et une moto (la sportive), par météo.
// Écrit dans la sortie du test et dans le fichier que nomme PMB_RELEVES.
const CARTES = { lacet: 'monaco-ville', courbe: 'plateau-matheysin' } as const;
const fichierCarte = (id: string) => new URL(`../../public/assets/maps/${id}/route.json`, import.meta.url);

describe.skipIf(!existsSync(fichierCarte(CARTES.lacet)) || !existsSync(fichierCarte(CARTES.courbe)))('drift au frein : tableau mesuré sur les cartes', () => {
  it('lacet de Monaco et courbe rapide : angle et durée de glisse, par véhicule et par météo', () => {
    const lignes: string[] = [];
    for (const [nom, carte, rayonVise, kmh] of [
      ['lacet', CARTES.lacet, 30, 45],
      ['courbe rapide', CARTES.courbe, 200, 90],
    ] as const) {
      const r = JSON.parse(readFileSync(fichierCarte(carte), 'utf8')) as MapRoute;
      const rail = createRail(r);
      const v = trouverVirages(rail).liste.filter((x) => x.angle > (nom === 'lacet' ? 1.5 : 0.5) && x.debut > 200);
      const virage = v.reduce((a, b) => (Math.abs(b.rayon - rayonVise) < Math.abs(a.rayon - rayonVise) ? b : a));
      lignes.push(`${nom} (${carte}, à ${Math.round(virage.debut)} m) : rayon ${Math.round(virage.rayon)} m, ${deg(virage.angle)}° tournés, entrée à ${kmh} km/h`);
      for (const id of ['cox', 'van', 'sportive']) {
        const cells: string[] = [];
        for (const meteo of ['sec', 'pluie', 'neige'] as const) {
          const { pilot, kind } = pilotOf(id, meteo, r);
          pilot.reset(virage.debut - 150);
          amener(pilot, kind, kmh * (meteo === 'neige' ? 0.75 : 1), virage.debut + 3);
          const vitesse = pilot.motion.speed * 3.6;
          coup(pilot, kind, 0.15, -virage.sens * 0.65);
          const lancee = pilot.glisse !== 0;
          let max = 0;
          let glisse = 0;
          let bord = false;
          for (let t = 0; t < 8 && pilot.motion.s < virage.fin + 20; t += DT) {
            const d = Math.abs(pas(pilot, kind, 1));
            max = Math.max(max, d);
            if (d >= 0.17) glisse += DT;
            if (pilot.contact !== 0) bord = true;
          }
          cells.push(`${meteo} ${lancee ? '' : '(pas lancée) '}${deg(max)}° ${glisse.toFixed(1)} s${bord ? ' bord' : ''} [${vitesse.toFixed(0)} km/h]`);
        }
        lignes.push(`  ${id.padEnd(9)} ${cells.join(' · ')}`);
      }
    }
    relever(lignes.join('\n'));
    expect(lignes.length).toBe(8);
  });
});

// Le compteur qui clignotait (retour du 19 novembre 2026 : « le score oscille souvent en 0, 2 et perdu », et la voiture
// tremble) : Monaco-ville sous la pluie, direction libre, gaz tenu (lâché au-dessus de 70 km/h), manche poussé deux fois
// plus que l'axe ne le demande (à fond dans les virages : la caisse frôle le trottoir), une minute, image par image.
// Avant correction (concept) : 577 drifts commencés et 574 perdus par minute, l'affichage changeait 1 156 fois ; au
// trottoir, la caisse faisait des allers-retours d'une image à l'autre (contact, dérive refermée, plus de contact…).
describe.skipIf(!existsSync(fichierCarte('monaco-ville')))('drift : le long du trottoir, ni clignotement ni tremblement', () => {
  it('Monaco-ville, pluie, concept, une minute à fond dans les virages', () => {
    const r = JSON.parse(readFileSync(fichierCarte('monaco-ville'), 'utf8')) as MapRoute;
    const { pilot, kind } = pilotOf('concept', 'pluie', r);
    pilot.reset(300);
    const e = createEtatDrift();
    let commences = 0;
    let perdus = 0;
    let bord = 0;
    let allersRetours = 0;
    let cote = 0;
    let fins = 0;
    let cap = [0, 0];
    for (let t = 0; t < 60; t += DT) {
      input.throttle = pilot.motion.speed * 3.6 > 70 ? 0 : 1;
      input.brake = 0;
      input.assist = false;
      input.steer = Math.max(-1, Math.min(1, 2 * mancheVersAxe(pilot, pilot.rail.poseAt(pilot.motion.s, pose).curvature)));
      const m = pilot.step(DT, input, kind);
      if (pilot.contact !== 0) bord += DT;
      pasDrift(e, DT, m.drift ?? 0, m.speed, pilot.contact, 3, m.elan ?? 0, m.choc === true);
      if (cote === 0 && e.cote !== 0) commences += 1;
      if (e.fins !== fins && e.dernier < 0) perdus += 1;
      cote = e.cote;
      fins = e.fins;
      // Aller-retour du cap d'une image à l'autre (plus de 0,3° dans un sens puis dans l'autre), au bord.
      const y = m.yaw ?? 0;
      const d1 = y - cap[0]!;
      const d0 = cap[0]! - cap[1]!;
      if (t > 0.1 && pilot.contact !== 0 && d1 * d0 < 0 && Math.min(Math.abs(d1), Math.abs(d0)) > (0.3 * Math.PI) / 180) allersRetours += 1;
      cap = [y, cap[0]!];
    }
    relever(`Monaco-ville, pluie, concept, 1 min à fond dans les virages : ${commences} drifts commencés, ${e.nombre} comptés, ${perdus} perdus, ${bord.toFixed(1)} s au bord, ${allersRetours} allers-retours du cap au bord, score ${e.total}`);
    expect(commences).toBeLessThan(30);
    expect(perdus).toBeLessThan(15);
    expect(allersRetours).toBeLessThan(3);
  });
});

describe('Frein à main', () => {
  it('un même geste léger au volant ne lance le crissement long qu’avec une vraie dérive', () => {
    const { pilot, kind } = pilotOf('concept');
    amener(pilot, kind, 60, 60, true);
    const geste: DriveInput = { auto: false, steer: 0.18, assist: true, lane: 0, throttle: 0.6, brake: 0 };
    for (let i = 0; i < 36; i++) {
      pilot.step(DT, geste, kind);
      expect(intensiteDrift(pilot.motion.drift!, pilot.motion.speed)).toBe(0);
      expect(virageSerre(pilot.motion.speed, pilot.lateral, pilot.gripDisponible!, pilot.motion.drift!)).toBe(false);
    }
    pilot.demanderDrift?.();
    for (let i = 0; i < 24; i++) pilot.step(DT, geste, kind);
    expect(intensiteDrift(pilot.motion.drift!, pilot.motion.speed)).toBeGreaterThan(0.7);
    expect(virageSerre(pilot.motion.speed, pilot.lateral, pilot.gripDisponible!, pilot.motion.drift!)).toBe(false);
  });

  it.each([true, false])('ouvre la caisse sans lâcher les gaz (aide %s), puis reprend le cap', (aide) => {
    const { pilot, kind } = pilotOf('concept');
    amener(pilot, kind, 60, 60, aide);
    pilot.demanderDrift?.();
    pas(pilot, kind, 1, 0, -0.35, aide);
    for (let i = 0; i < 22; i++) pas(pilot, kind, 1, 0, 0, aide);
    const m = pilot.motion;
    expect(m.drift).toBeGreaterThan(0.3);
    expect(m.yaw! - m.travelYaw!).toBeCloseTo(m.drift!, 4);
    expect(m.braking).toBe(false);
    for (let i = 0; i < 100; i++) pas(pilot, kind, 0, 0, 0, aide);
    expect(Math.abs(m.drift!)).toBeLessThan(0.03);
  });

  it('ne mémorise aucun appui à l’arrêt ou en ligne droite', () => {
    const { pilot, kind } = pilotOf('concept');
    pilot.demanderDrift?.();
    pas(pilot, kind, 1, 0, 1, true);
    amener(pilot, kind, 50, 40, true);
    pilot.demanderDrift?.();
    pas(pilot, kind, 1, 0, 0, true);
    for (let i = 0; i < 25; i++) pas(pilot, kind, 1, 0, 0.45, true);
    expect(pilot.motion.drift).toBe(0);
  });
});

/** Un pas, DRIFT tenu ou non, plein gaz, le manche sur l'axe plus `plus`. */
function pasTenu(pilot: PilotWithProfile, kind: 'car' | 'bike', drift: boolean, plus = 0): number {
  input.drift = drift;
  const d = pas(pilot, kind, 1, 0, plus);
  input.drift = false;
  return d;
}

describe('DRIFT tenu', () => {
  it('garde l’angle tout le virage, avec un coût en vitesse ; relâché, la caisse se referme sans à-coup', () => {
    const { pilot, kind } = pilotOf('concept');
    amener(pilot, kind, 60, ENTREE + 5);
    pilot.demanderDrift?.();
    for (let t = 0; t < 0.8; t += DT) pasTenu(pilot, kind, true);
    let min = Infinity;
    let max = 0;
    for (let t = 0; t < 4; t += DT) {
      const d = pasTenu(pilot, kind, true);
      min = Math.min(min, d);
      max = Math.max(max, d);
    }
    expect(pilot.motion.s).toBeLessThan(SORTIE);
    // La même chose sans DRIFT, même vitesse d'entrée : plus vite au même moment.
    const temoin = pilotOf('concept');
    amener(temoin.pilot, temoin.kind, 60, ENTREE + 5);
    for (let t = 0; t < 4.8; t += DT) pas(temoin.pilot, temoin.kind, 1);
    relever(`concept, sec, DRIFT tenu 4,8 s dans la courbe de 60 m : ${deg(min)}° à ${deg(max)}°, ${(pilot.motion.speed * 3.6).toFixed(0)} km/h (sans drifter ${(temoin.pilot.motion.speed * 3.6).toFixed(0)} km/h)`);
    expect(min).toBeGreaterThan(0.3);
    expect(max).toBeLessThan(DRIFT.lache);
    expect(pilot.motion.speed).toBeLessThan(temoin.pilot.motion.speed);
    expect(pilot.motion.speed).toBeGreaterThan(DRIFT.freinMain.vitesse);
    let droite = -1;
    let saut = 0;
    let avant = pilot.motion.drift ?? 0;
    for (let t = 0; t < 2; t += DT) {
      const d = pasTenu(pilot, kind, false);
      saut = Math.max(saut, Math.abs(d - avant));
      avant = d;
      if (droite < 0 && Math.abs(d) < 0.05) droite = t;
    }
    expect(droite).toBeGreaterThan(0.15);
    expect(droite).toBeLessThan(1.5);
    // Moins de 3° d'une image à l'autre.
    expect(saut).toBeLessThan(0.05);
    expect(pilot.glisse).toBe(0);
  });

  it('posé avant le virage, il part dès que le manche braque ; fini de lui-même, il attend un nouvel appui', () => {
    const { pilot, kind } = pilotOf('concept');
    amener(pilot, kind, 60, 100);
    pilot.demanderDrift?.();
    for (let i = 0; i < 20; i += 1) pasTenu(pilot, kind, true);
    expect(pilot.glisse).toBe(0);
    for (let i = 0; i < 20; i += 1) pasTenu(pilot, kind, true, -0.4);
    expect(pilot.glisse).toBe(1);
    // Tenu tout droit, il perd sa vitesse : la glisse s'arrête, et ne repart pas tant que le doigt reste.
    for (let t = 0; t < 30 && pilot.glisse !== 0; t += DT) pasTenu(pilot, kind, true);
    expect(pilot.glisse).toBe(0);
    let repart = false;
    // Avant la courbe : dedans, plein gaz et braqué, la caisse partirait d'elle-même.
    for (let t = 0; t < 2.5; t += DT) {
      pasTenu(pilot, kind, true, -0.4);
      repart ||= pilot.glisse !== 0;
    }
    expect(repart).toBe(false);
    // Le véhicule n'est pas bloqué : il roule, et un nouvel appui repart.
    expect(pilot.motion.speed).toBeGreaterThan(DRIFT.freinMain.vitesse);
    pasTenu(pilot, kind, false);
    pilot.demanderDrift?.();
    pasTenu(pilot, kind, true, -2);
    expect(pilot.glisse).not.toBe(0);
  });

  it('un appui bref garde l’effet d’avant : la glisse se tient ensuite au gaz', () => {
    const angles = [0.1, 0.5].map((appui) => {
      const { pilot, kind } = pilotOf('concept');
      amener(pilot, kind, 60, ENTREE + 5);
      pilot.demanderDrift?.();
      for (let t = 0; t < 2.5; t += DT) pasTenu(pilot, kind, t < appui);
      expect(pilot.glisse).toBe(1);
      return pilot.motion.drift ?? 0;
    });
    expect(angles[0]).toBeGreaterThan(0.25);
    expect(angles[1]).toBeCloseTo(angles[0]!, 1);
  });

  it('`driftPret` dit vrai exactement quand l’appui agit', () => {
    let prets = 0;
    let refus = 0;
    for (const kmh of [15, 24, 28, 60]) {
      for (const s of [150, ENTREE + 15]) {
        for (const plus of [0, -0.1, -0.3, 0.4]) {
          for (const frein of [0, 1]) {
            const { pilot, kind } = pilotOf('concept');
            amener(pilot, kind, kmh, s);
            pas(pilot, kind, frein ? 0 : 1, frein, plus);
            const pret = pilot.driftPret;
            pilot.demanderDrift?.();
            pilot.step(1e-4, input, kind);
            expect(pilot.glisse !== 0, `${kmh} km/h, ${s} m, manche ${plus}, frein ${frein}`).toBe(pret);
            if (pret) prets += 1;
            else refus += 1;
          }
        }
      }
    }
    expect(prets).toBeGreaterThan(5);
    expect(refus).toBeGreaterThan(5);
  });

  it('une remise en place oublie tout de la glisse tenue', () => {
    const { pilot, kind } = pilotOf('concept');
    amener(pilot, kind, 60, ENTREE + 5);
    pilot.demanderDrift?.();
    for (let i = 0; i < 60; i += 1) pasTenu(pilot, kind, true);
    expect(pilot.glisse).toBe(1);
    pilot.reset(0);
    expect(pilot.driftPret).toBe(false);
    expect(pilot.motion.elan).toBe(0);
    const neuf = pilotOf('concept');
    for (const p of [pilot, neuf.pilot]) {
      amener(p, kind, 60, ENTREE + 5);
      p.demanderDrift?.();
      for (let i = 0; i < 90; i += 1) pasTenu(p, kind, i < 6);
    }
    expect(pilot.motion.drift).toBeCloseTo(neuf.pilot.motion.drift!, 9);
  });
});

// Ce qui ne doit pas payer (constats des 23 et 24 décembre 2026 : 37 000 à 70 000 points au martelage à Miami ; l'or une fois
// sur quatre en gardant DRIFT partout, sans jamais freiner). `npm run courses:drift` le vérifie sur tous les départs, tous
// les véhicules et les trois météos ; ici, chaque départ proposé une fois, le véhicule et la météo à tour de rôle.
describe.skipIf(!existsSync(fichierCarte('miami-beach')))('ni marteler DRIFT, ni le garder partout, ne paie', () => {
  const proposes = MAPS.flatMap((map) => {
    if (!existsSync(fichierCarte(map.id))) return [];
    const r = JSON.parse(readFileSync(fichierCarte(map.id), 'utf8')) as MapRoute;
    // Les très longs (plus de 6 km) restent à l'outil.
    return r.starts.filter((s) => driftPropose(map.id, s.id) && (distanceArrivee(r, s) || (r.loop ? r.length : r.length - s.at)) < 6000).map((depart) => ({ map, r, depart }));
  });

  it.each(proposes.map((p, i) => ({ ...p, nom: `${p.map.id} ${p.depart.id}`, vehicule: VEHICLES[i % VEHICLES.length]!, meteo: METEOS[i % METEOS.length]! })))('$nom, $vehicule.id, $meteo', ({ map, r, depart, vehicule, meteo }) => {
    const { pilot } = pilotOf(vehicule.id, meteo, r);
    const { or, bronze } = paliersDrift(scoreReference(map.id, depart.id, meteo, vehicule.id)!);
    const score = (plus: Partial<Parameters<typeof simulerDrift>[2]>) => simulerDrift(pilot, r, { at: depart.at, arrivee: depart.arrivee, meteo, max: 1500, ...plus }).score;
    const marteles = [MARTELAGES[0]!, MARTELAGES[3]!, MARTELAGES[5]!].map((m) => score({ geste: marteler(...m) }));
    const tenus = [TENUS[0]!, TENUS[2]!, TENUS[5]!].map((geste) => score({ geste: sansFrein(...geste) }));
    relever(`${map.id} ${depart.id} ${vehicule.id} ${meteo} : or ${or}, bronze ${bronze}, martelage ${marteles.join(', ')}, sans frein ${tenus.join(', ')}`);
    expect(Math.max(...marteles)).toBeLessThan(bronze);
    expect(Math.max(...tenus)).toBeLessThan(or);
  });

  it('Miami, Ocean Drive, au sec : le conducteur maladroit a le bronze, pas l’or, sur d’autres parcours que ceux du calage', () => {
    const { r, depart } = proposes.find((p) => p.map.id === 'miami-beach' && p.depart.id === 'ocean-drive')!;
    for (const vehicule of VEHICLES) {
      const { pilot } = pilotOf(vehicule.id, 'sec', r);
      const { or, bronze } = paliersDrift(scoreReference('miami-beach', depart.id, 'sec', vehicule.id)!);
      const scores = [201, 202, 203].map((graine) => simulerDrift(pilot, r, { at: depart.at, meteo: 'sec', conducteur: CONDUCTEURS.maladroit, graine }).score).sort((a, b) => a - b);
      expect(scores[1], vehicule.id).toBeGreaterThanOrEqual(bronze);
      expect(scores[2], vehicule.id).toBeLessThan(or);
    }
  });

  it('un départ presque sans virage n’est pas proposé en drift ; là où il en reste le moins, deux virages n’y donnent pas l’or', () => {
    for (const { map, r, depart } of proposes) {
      const { pilot } = pilotOf('concept', 'sec', r);
      const virages = viragesPayes(pilot.rail, depart);
      expect(virages, `${map.id} ${depart.id}`).toBeGreaterThanOrEqual(VIRAGES_MIN);
      if (virages > 6) continue;
      const { or } = paliersDrift(scoreReference(map.id, depart.id, 'sec', 'concept')!);
      for (let i = 1; i < virages; i += 1) {
        const deux = simulerDrift(pilot, r, { at: depart.at, arrivee: depart.arrivee, meteo: 'sec', seulement: [i - 1, i] });
        expect(deux.score, `${map.id} ${depart.id}, virages ${i - 1} et ${i}`).toBeLessThan(or);
      }
    }
  });
});
