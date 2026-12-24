// Direction à la main (src/drive/pilote.ts) : le joueur tient le braquage. Fonctions pures (courbure
// du volant, adhérence, glissement, bord), ligne droite tenue sans toucher, virage pris en braquant,
// virage raté sans braquer, bornes, arrêt ; aucun frein posé par l'app (le bord seul ralentit) ; passage
// de relais avec le pilote automatique sans à-coup ; et un joueur « raisonnable » qui boucle chaque
// carte avec chaque véhicule sans frotter plus de quelques fois.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { VEHICLES } from '../../src/data/vehicles.ts';
import type { DriveInput, DrivePerformance, Rail } from '../../src/drive/contrat.ts';
import {
  bordLibre,
  courbureBraquage,
  courbureStable,
  courbureTenue,
  courbureVolant,
  createEtatLibre,
  createPilot,
  debordCap,
  glissementSousVirage,
  laneLimits,
  performanceDe,
  PILOT,
  type PilotWithProfile,
  volantPour,
} from '../../src/drive/pilote.ts';
import { directionSouris, lireManche } from '../../src/ui/drive/manche.ts';
import { createPose, createRail } from '../../src/drive/rail.ts';

type Segment = { line: number } | { arc: number; turn: number };

/** Route d'essai : lignes droites et arcs (rayon, angle positif à gauche), chaussée de 7 m. */
function makeRoute(segments: Segment[], width = 7): MapRoute {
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
  return {
    format: 'pmb-carte',
    version: 1,
    id: 'essai',
    loop: false,
    length,
    step,
    rail,
    sections: [{ from: 0, to: length, ground: 'sol', urban: false, lanes: 2, width }],
    chunks: [],
    starts: [],
    far: null,
  };
}

const DT = 1 / 60;
const main = (throttle: number, steer: number, extra: Partial<DriveInput> = {}): DriveInput => ({ auto: false, throttle, brake: 0, lane: 0, steer, ...extra });

/** Lance le véhicule en pilote automatique jusqu'à la vitesse voulue (m/s), en ligne droite. */
function lancer(pilot: PilotWithProfile, kind: 'car' | 'bike', speed: number): void {
  for (let i = 0; i < 60 * 60 && pilot.motion.speed < speed; i += 1) pilot.step(DT, main(1, 0), kind);
}

/**
 * Un joueur « raisonnable » : il vise le milieu de la chaussée un peu plus loin (poursuite pure), avec
 * un retard de 0,2 s ; il règle sa vitesse sur la courbe qui vient (une part de l'adhérence), sans
 * dépasser une allure honnête pour le véhicule. Rend ce qu'il pousse sur le manche, gaz et frein.
 */
function joueur(rail: Rail, perf: DrivePerformance, cruise: number, dt = DT) {
  const pose = createPose();
  const ahead = createPose();
  const delay = Math.round(0.2 / dt);
  const queue = new Float64Array(delay);
  let at = 0;
  // Un freinage commencé dure au moins 0,4 s : un coup de frein bref, braqué, lancerait une glisse (DRIFT, src/data/adherence.ts).
  let freinage = 0;
  return (pilot: PilotWithProfile): DriveInput => {
    const m = pilot.motion;
    const v = m.speed;
    rail.poseAt(m.s, pose);
    const [tx, , tz] = pose.tangent;
    const fl = Math.hypot(tx, tz) || 1;
    const px = pose.position[0] + (tz / fl) * m.offset;
    const pz = pose.position[2] - (tx / fl) * m.offset;
    const h = pose.heading + (m.yaw ?? 0);
    const look = Math.max(7, v * 0.9);
    rail.poseAt(m.s + look, ahead);
    const dx = ahead.position[0] - px;
    const dz = ahead.position[2] - pz;
    const forward = dx * Math.cos(h) - dz * Math.sin(h);
    const left = -dx * Math.sin(h) - dz * Math.cos(h);
    const wantK = (2 * left) / Math.max(1, forward * forward + left * left);
    const u = volantPour(wantK, v, perf.grip, perf.kind);
    const steer = queue[at]!;
    queue[at] = u;
    at = (at + 1) % delay;
    // Vitesse : la courbe la plus serrée sur la distance de freinage qui vient.
    let k = 0;
    const span = 25 + (v * v) / 6;
    for (let d = 0; d <= span; d += 4) k = Math.max(k, Math.abs(rail.poseAt(m.s + d, ahead).curvature));
    const target = Math.min(cruise, Math.sqrt((0.7 * perf.grip) / Math.max(k, 1e-6)));
    let brake = Math.min(1, Math.max(0, (v - target) * 0.4));
    if (brake > 0.05) freinage = 0.4;
    else if (freinage > 0) {
      freinage -= dt;
      brake = 0.2;
    }
    return { auto: false, throttle: brake > 0 ? 0 : Math.min(1, Math.max(0, (target - v) * 0.5)), brake, lane: 0, steer };
  };
}

describe('direction : fonctions pures', () => {
  it('courbure du volant : à gauche positive, à droite négative, nulle au neutre ; bornée par le braquage ; plus douce avec la vitesse', () => {
    expect(courbureVolant(0, 20, 9, 'car')).toBe(0);
    expect(courbureVolant(-1, 20, 9, 'car')).toBeGreaterThan(0);
    expect(courbureVolant(1, 20, 9, 'car')).toBeLessThan(0);
    expect(courbureVolant(-1, 0, 9, 'car')).toBeCloseTo(courbureBraquage('car'), 9);
    expect(courbureVolant(-5, 1, 9, 'bike')).toBeCloseTo(courbureBraquage('bike'), 9);
    // À 200 km/h, manche à fond : une courbe de plus de 120 m de rayon.
    expect(1 / courbureVolant(-1, 200 / 3.6, 9.5, 'car')).toBeGreaterThan(120);
    let last = Infinity;
    for (const v of [5, 10, 20, 40, 70]) {
      const k = courbureVolant(-1, v, 9, 'car');
      expect(k).toBeLessThanOrEqual(last);
      last = k;
    }
    expect(courbureVolant(Number.NaN, 20, 9, 'car')).toBe(0);
  });

  it('adhérence : au-delà, la courbure obtenue plafonne et le glissement monte de 0 à 1', () => {
    expect(courbureTenue(0.01, 20, 9)).toBeCloseTo(0.01, 9);
    expect(courbureTenue(0.1, 20, 9)).toBeCloseTo(9 / 400, 9);
    expect(courbureTenue(-0.1, 20, 9)).toBeCloseTo(-9 / 400, 9);
    expect(courbureTenue(0.2, 0, 9)).toBe(0.2);
    expect(glissementSousVirage(0.01, 20, 9)).toBe(0);
    expect(glissementSousVirage(0.03, 20, 9)).toBeGreaterThan(0);
    expect(glissementSousVirage(0.1, 20, 9)).toBe(1);
  });

  it('bord : borné, cap ramené le long du bord, vitesse perdue franchement de face, peu en effleurant', () => {
    expect(debordCap(0, 1, 2.2)).toBe(0);
    expect(debordCap(0.3, 1, 2.2)).toBeGreaterThan(0.5);
    const face = createEtatLibre();
    face.offset = 3;
    face.psi = 0.5;
    const brushed = createEtatLibre();
    brushed.offset = 3;
    brushed.psi = 0.03;
    const a = bordLibre(face, -2.5, 2.5, 1, 2.2, 20, 1 / 120);
    const b = bordLibre(brushed, -2.5, 2.5, 1, 2.2, 20, 1 / 120);
    expect(face.contact).toBe(1);
    expect(face.offset).toBeLessThanOrEqual(2.5 - debordCap(0.5, 1, 2.2) + 1e-9);
    expect(face.psi).toBeLessThan(0.5);
    expect(face.psi).toBeGreaterThan(0.4);
    expect(a).toBeGreaterThan(b * 5);
    // Au milieu : rien.
    const libre = createEtatLibre();
    expect(bordLibre(libre, -2.5, 2.5, 1, 2.2, 20, 1 / 120)).toBe(0);
    expect(libre.contact).toBe(0);
  });
});

describe('direction libre dans le pilote', () => {
  const kind = 'car' as const;

  it('ligne droite tenue sans toucher : ni écart, ni cap, ni glissement', () => {
    const rail = createRail(makeRoute([{ line: 3000 }]));
    const pilot = createPilot(rail);
    const start = pilot.motion.offset;
    for (let i = 0; i < 60 * 30; i += 1) pilot.step(DT, main(0.7, 0), kind);
    expect(pilot.motion.speed).toBeGreaterThan(20);
    expect(pilot.motion.offset).toBeCloseTo(start, 6);
    expect(pilot.motion.yaw).toBeCloseTo(0, 9);
    expect(pilot.motion.slip).toBe(0);
    expect(pilot.contact).toBe(0);
  });

  it('le manche braque : à gauche le véhicule part à gauche ; lâché, son cap revient dans l’axe sans le ramener au milieu', () => {
    const rail = createRail(makeRoute([{ line: 3000 }], 14));
    const pilot = createPilot(rail);
    lancer(pilot, kind, 15);
    const o = pilot.motion.offset;
    for (let i = 0; i < 20; i += 1) pilot.step(DT, main(0.4, -0.6), kind);
    const yaw = pilot.motion.yaw ?? 0;
    expect(yaw).toBeGreaterThan(0.01);
    expect(pilot.motion.steer ?? 0).toBeGreaterThan(0);
    // Lâché : le cap s'efface en douceur, jamais de l'autre côté ; la place prise sur la chaussée reste.
    for (let i = 0; i < 30; i += 1) pilot.step(DT, main(0.4, 0), kind);
    expect(pilot.motion.yaw ?? 0).toBeLessThan(yaw * 0.8);
    for (let i = 0; i < 240; i += 1) {
      pilot.step(DT, main(0.4, 0), kind);
      expect(pilot.motion.yaw ?? 0).toBeGreaterThan(-1e-3);
    }
    expect(pilot.motion.yaw ?? 0).toBeLessThan(0.01);
    expect(pilot.motion.offset).toBeGreaterThan(o + 0.2);
    expect(pilot.contact).toBe(0);
  });

  it('la stabilité ne prend pas le virage : manche au neutre, on touche le bord extérieur en quelques dizaines de mètres', () => {
    for (const rayon of [40, 80, 150]) {
      const rail = createRail(makeRoute([{ line: 200 }, { arc: rayon, turn: 170 / rayon }, { line: 200 }], 9));
      const pilot = createPilot(rail);
      pilot.reset(195);
      pilot.motion.speed = 18;
      while (pilot.contact === 0 && pilot.motion.s < 370) pilot.step(DT, main(0.4, 0), kind);
      expect(pilot.contact, `rayon ${rayon} m`).not.toBe(0);
      expect(pilot.motion.s - 200, `rayon ${rayon} m`).toBeLessThan(90);
    }
  });

  it('la stabilité s’efface à mesure que le manche s’engage : en butée, toute la force est au joueur ; rien quand le cap est droit', () => {
    for (const vitesse of [8, 15, 22, 30]) {
      expect(courbureStable(0, 0, vitesse, false)).toBeCloseTo(0, 9);
      const [lache, demi, presque, butee] = [0, 0.5, 0.8, 1].map((volant) => -courbureStable(volant, 0.1, vitesse, false));
      expect(lache).toBeGreaterThan(demi!);
      expect(demi).toBeGreaterThan(presque!);
      expect(presque).toBeGreaterThan(0);
      expect(butee).toBeCloseTo(0, 9);
    }
  });

  it('virage raté sans braquer : tout droit vers le bord extérieur, il frotte, le bord le ralentit ; jamais hors de la chaussée', () => {
    const rail = createRail(makeRoute([{ line: 200 }, { arc: 40, turn: Math.PI / 2 }, { line: 400 }]));
    const pilot = createPilot(rail);
    const pose = createPose();
    const lim: [number, number] = [0, 0];
    lancer(pilot, kind, 14);
    let touched = 0;
    while (pilot.motion.s < 300 && !pilot.motion.finished) {
      pilot.step(DT, main(0.5, 0), kind);
      if (pilot.contact !== 0) touched = pilot.contact;
      rail.poseAt(pilot.motion.s, pose);
      laneLimits(pose, kind, PILOT.halfWidth.car, PILOT.halfLength.car, lim);
      expect(pilot.motion.offset).toBeGreaterThanOrEqual(lim[0] - 1e-9);
      expect(pilot.motion.offset).toBeLessThanOrEqual(lim[1] + 1e-9);
    }
    // Virage à gauche : l'extérieur est à droite.
    expect(touched).toBe(-1);
  });

  it('virage pris en braquant : un joueur qui braque vers le milieu passe sans toucher le bord', () => {
    const rail = createRail(makeRoute([{ line: 150 }, { arc: 40, turn: Math.PI / 2 }, { line: 100 }, { arc: 30, turn: -Math.PI / 2 }, { line: 200 }]));
    const perf = performanceDe({ kind: 'car' });
    const pilot = createPilot(rail, perf);
    const player = joueur(rail, perf, 15);
    let contacts = 0;
    let maxSteer = 0;
    let maxYaw = 0;
    for (let i = 0; i < 60 * 120 && !pilot.motion.finished; i += 1) {
      pilot.step(DT, player(pilot), kind);
      if (pilot.contact !== 0) contacts += 1;
      maxSteer = Math.max(maxSteer, Math.abs(pilot.motion.steer ?? 0));
      maxYaw = Math.max(maxYaw, Math.abs(pilot.motion.yaw ?? 0));
    }
    expect(pilot.motion.finished).toBe(true);
    expect(contacts).toBe(0);
    // Les roues braquent vraiment ; le cap relatif reste raisonnable.
    expect(maxSteer).toBeGreaterThan(0.03);
    expect(maxYaw).toBeLessThan(0.3);
  });

  it('à l’arrêt, braquer ne déplace rien', () => {
    const rail = createRail(makeRoute([{ line: 500 }]));
    const pilot = createPilot(rail);
    const o = pilot.motion.offset;
    for (let i = 0; i < 120; i += 1) pilot.step(DT, main(0, -1), kind);
    expect(pilot.motion.offset).toBe(o);
    expect(pilot.motion.s).toBe(0);
    expect(pilot.motion.yaw).toBe(0);
  });

  it('lacets de 8 m : ils se prennent au pas, en braquant', () => {
    const rail = createRail(makeRoute([{ line: 60 }, { arc: 8, turn: Math.PI }, { line: 40 }, { arc: 8, turn: -Math.PI }, { line: 80 }], 6));
    for (const vehicle of VEHICLES) {
      const perf = performanceDe(vehicle);
      const pilot = createPilot(rail, perf);
      const player = joueur(rail, perf, 7);
      let contacts = 0;
      let was = 0;
      for (let i = 0; i < 60 * 120 && !pilot.motion.finished; i += 1) {
        pilot.step(DT, player(pilot), vehicle.kind);
        if (pilot.contact !== 0 && was === 0) contacts += 1;
        was = pilot.contact;
      }
      expect(pilot.motion.finished, vehicle.id).toBe(true);
      expect(contacts, vehicle.id).toBeLessThanOrEqual(1);
    }
  });
});

describe('aucun frein posé par l’app, à la main', () => {
  for (const assist of [false, true]) {
    it(`${assist ? 'direction assistée' : 'direction libre'} : plein gaz dans un virage serré, le véhicule élargit, frotte, et seul le bord le ralentit`, () => {
      const rail = createRail(makeRoute([{ line: 300 }, { arc: 25, turn: Math.PI }, { line: 300 }]));
      const perf = performanceDe({ kind: 'car', performance: { mass: 1200, grip: 8, topKmh: 160 } });
      const pilot = createPilot(rail, perf);
      lancer(pilot, 'car', 25);
      const pose = createPose();
      const lim: [number, number] = [0, 0];
      let slip = 0;
      let lost = 0;
      let rubbing = 0;
      let depuisContact = Infinity;
      let lastS = pilot.motion.s;
      // En braquant à fond vers l'intérieur (libre) ou laissé à l'aide (assistée), gaz à fond, jamais de frein.
      for (let i = 0; i < 60 * 30 && pilot.motion.s < 300 + 25 * Math.PI; i += 1) {
        const before = pilot.motion.speed;
        pilot.step(DT, main(1, assist ? 0 : -1, assist ? { assist: true, steer: undefined } : {}), 'car');
        const m = pilot.motion;
        expect(m.braking).toBe(false);
        expect(m.s).toBeGreaterThanOrEqual(lastS - 1e-9);
        lastS = m.s;
        slip = Math.max(slip, m.slip ?? 0);
        // Seul le choc peut ralentir la voiture, pendant le contact puis sa récupération.
        depuisContact = pilot.contact ? 0 : depuisContact + DT;
        if (m.speed < before - 0.02) {
          lost += before - m.speed;
          expect(depuisContact, `à ${m.s.toFixed(1)} m`).toBeLessThanOrEqual(PILOT.free.edge.reprise);
        }
        if (pilot.contact !== 0) rubbing += 1;
        // Accélération latérale prise : jamais au-delà de ce que les pneus tiennent.
        expect(Math.abs(pilot.lateral)).toBeLessThanOrEqual(perf.grip * PILOT.free.tenue + 1e-6);
        rail.poseAt(m.s, pose);
        laneLimits(pose, 'car', PILOT.halfWidth.car, PILOT.halfLength.car, lim);
        expect(m.offset).toBeGreaterThanOrEqual(lim[0] - 1e-9);
        expect(m.offset).toBeLessThanOrEqual(lim[1] + 1e-9);
      }
      expect(rubbing).toBeGreaterThan(0);
      expect(lost).toBeGreaterThan(3);
      expect(slip).toBeGreaterThan(0.5);
      // Le bord ralentit sans arrêter net : le véhicule passe la courbe.
      expect(pilot.motion.speed).toBeGreaterThan(5);
    });
  }

  it('feux stop : ceux du joueur seulement', () => {
    const rail = createRail(makeRoute([{ line: 2000 }]));
    const pilot = createPilot(rail);
    lancer(pilot, 'car', 25);
    pilot.step(DT, main(0, 0), 'car');
    expect(pilot.motion.braking).toBe(false);
    pilot.step(DT, { auto: false, throttle: 0, brake: 1, lane: 0, steer: 0 }, 'car');
    expect(pilot.motion.braking).toBe(true);
  });
});

describe('passage de relais avec le pilote automatique', () => {
  it('ne convertit pas l’angle de la caisse en commande latérale après une glisse', () => {
    const rail = createRail(makeRoute([{ line: 3000 }], 14));
    const pilot = createPilot(rail);
    const auto: DriveInput = { auto: true, throttle: 0, brake: 0, lane: 0 };
    for (let i = 0; i < 480; i++) pilot.step(DT, auto, 'car');
    pilot.step(DT, main(0.5, 0), 'car');
    // La caisse est encore en travers, le véhicule se déplace droit.
    pilot.motion.yaw = 0.48;
    pilot.motion.drift = 0.48;
    pilot.motion.travelYaw = 0;
    const pos = pilot.motion.offset;
    pilot.step(DT, auto, 'car');
    expect(pilot.motion.yaw).toBeGreaterThan(0.35);
    expect(Math.abs(pilot.motion.travelYaw!)).toBeLessThan(0.01);
    expect(Math.abs(pilot.motion.offset - pos)).toBeLessThan(0.01);
  });


  it('à la main puis en automatique : écart et cap continus, le cap s’efface doucement', () => {
    const rail = createRail(makeRoute([{ line: 3000 }], 14));
    const pilot = createPilot(rail);
    for (let i = 0; i < 60 * 8; i += 1) pilot.step(DT, { auto: true, throttle: 0, brake: 0, lane: 0 }, 'car');
    let offset = pilot.motion.offset;
    let yaw = pilot.motion.yaw ?? 0;
    const check = () => {
      expect(Math.abs(pilot.motion.offset - offset)).toBeLessThan(0.1);
      expect(Math.abs((pilot.motion.yaw ?? 0) - yaw)).toBeLessThan(0.02);
      offset = pilot.motion.offset;
      yaw = pilot.motion.yaw ?? 0;
    };
    for (let i = 0; i < 25; i += 1) {
      pilot.step(DT, main(0.5, -0.5), 'car');
      check();
    }
    expect(yaw).toBeGreaterThan(0.02);
    for (let i = 0; i < 60 * 3; i += 1) {
      pilot.step(DT, { auto: true, throttle: 0, brake: 0, lane: 0 }, 'car');
      check();
    }
    expect(Math.abs(pilot.motion.yaw ?? 0)).toBeLessThan(0.05);
  });
});

const MAPS = ['plateau-matheysin', 'monaco-ville', 'monaco-circuit', 'miami-beach'];

describe('jouable au pouce : un joueur raisonnable boucle chaque carte', () => {
  for (const id of MAPS) {
    const file = new URL(`../../public/assets/maps/${id}/route.json`, import.meta.url);
    describe.skipIf(!existsSync(file))(id, () => {
      for (const vehicle of VEHICLES) {
        it(vehicle.id, () => {
          const route = JSON.parse(readFileSync(file, 'utf8')) as MapRoute;
          const rail = createRail(route);
          const perf = performanceDe(vehicle);
          const pilot = createPilot(rail, perf);
          // Allure honnête : 90 km/h, moins pour un véhicule lent.
          const cruise = Math.min(90, perf.topKmh * 0.75) / 3.6;
          const player = joueur(rail, perf, cruise, 1 / 30);
          let contacts = 0;
          let was = 0;
          let t = 0;
          let travelled = 0;
          let last = pilot.motion.s;
          const end = rail.loop ? rail.length : rail.length - 1;
          while (t < 3000 && travelled < end && !pilot.motion.finished) {
            pilot.step(1 / 30, player(pilot), vehicle.kind);
            t += 1 / 30;
            const ds = rail.loop ? (pilot.motion.s - last + rail.length) % rail.length : pilot.motion.s - last;
            travelled += ds;
            last = pilot.motion.s;
            if (pilot.contact !== 0 && was === 0) contacts += 1;
            was = pilot.contact;
          }
          const kmh = (travelled / t) * 3.6;
          console.log(`${id} ${vehicle.id} : ${Math.round(travelled)} m en ${Math.round(t)} s, ${kmh.toFixed(1)} km/h, ${contacts} frottements`);
          expect(travelled, 'parcours bouclé').toBeGreaterThanOrEqual(end - 1);
          expect(contacts).toBeLessThanOrEqual(5);
          expect(kmh).toBeGreaterThan(25);
        });
      }
    });
  }
});

describe('contacts rasants en conduite manuelle', () => {
  it.each([
    { kmh: 90, delai: 0, minimum: 86 },
    { kmh: 130, delai: 0.15, minimum: 123 },
  ])('touche à 10° à $kmh km/h, dégagement après $delai s des deux côtés', ({ kmh, delai, minimum }) => {
    const rail = createRail(makeRoute([{line:400}],12));
    for (const cote of [-1,1]) {
      // À 130 km/h le véhicule générique est déjà au-dessus de son
      // limiteur (120). Mesurer la reprise sur le coupé de la capture.
      const p = createPilot(rail, performanceDe(VEHICLES.find((v) => v.id === 'concept')!));
      expect(p.performance.topKmh).toBeGreaterThan(kmh);
      p.reset(20);
      const angle = cote * Math.PI/18;
      p.motion.speed = kmh / 3.6;
      p.motion.travelYaw = p.motion.yaw = angle;
      p.motion.offset = cote * (6 - p.performance.halfWidth - PILOT.lane.clearanceCar
        - debordCap(angle,p.performance.halfWidth,p.performance.halfLength));
      let mini = p.motion.speed;
      for (let i=0;i<180;i++) {
        const redresser = i * DT >= delai && i * DT < delai + 1;
        const m = p.step(DT, main(1, redresser ? cote * 0.6 : 0, { assist: true }), 'car');
        if (i===0) expect(p.contact).toBe(cote);
        mini = Math.min(mini,m.speed);
      }
      expect(mini * 3.6).toBeGreaterThan(minimum);
      expect(p.motion.speed).toBeGreaterThan(mini);
      expect(p.contact).toBe(0);
    }
  });

  it('un petit geste au pouce à 70 km/h reste dosable dans les deux sens de virage', () => {
    for (const sens of [-1,1]) {
      const rail = createRail(makeRoute([{line:50},{arc:160,turn:sens*1.1},{line:80}]));
      for (const cote of [-1,1]) {
        const p = createPilot(rail);
        p.reset(90);
        p.motion.speed = 70/3.6;
        p.motion.offset = 0;
        let avantCorrection = 0;
        for (let i=0; i<90; i++) {
          const pouce = lireManche(i<30 ? cote*25 : i<60 ? -cote*25 : 0,-70);
          const m = p.step(DT,{...pouce,auto:false,lane:0,assist:true},'car');
          expect(p.contact).toBe(0);
          expect(Math.abs(m.offset)).toBeLessThan(0.55);
          if (i === 29) avantCorrection = m.offset * cote;
        }
        expect(avantCorrection).toBeLessThan(-0.02);
        expect(p.motion.offset * cote).toBeGreaterThan(avantCorrection + 0.02);
      }
    }
  });

  it('un impact oblique ralentit plus, sans immobiliser ni coder un freinage du joueur', () => {
    const rail = createRail(makeRoute([{ line: 400 }], 12));
    const p = createPilot(rail);
    function minimum(angle: number) {
      p.reset(20);
      p.motion.speed = 25;
      p.motion.travelYaw = p.motion.yaw = angle;
      p.motion.offset = 6 - p.performance.halfWidth - PILOT.lane.clearanceCar
        - debordCap(angle, p.performance.halfWidth, p.performance.halfLength);
      let mini = p.motion.speed;
      for (let i = 0; i < 180; i++) {
        const m = p.step(DT, main(0.55, i < 15 ? 0.65 : 0), 'car');
        if (i === 0) expect(p.contact).toBe(1);
        expect(m.braking).toBe(false);
        mini = Math.min(mini, m.speed);
      }
      return mini;
    }
    const choc = minimum(0.4);
    expect(choc).toBeGreaterThan(4);
    expect(choc).toBeLessThan(minimum(0.06) * 0.7);
  });


  for (const kmh of [50, 90, 130]) {
    it(`à ${kmh} km/h, décrocher du bord sans pénalité résiduelle`, () => {
      for (const cote of [-1, 1]) {
        for (const meteo of ['sec', 'pluie'] as const) {
          const rail = createRail(makeRoute([{ line: 400 }], 12));
          const perf = performanceDe(VEHICLES.find((v) => v.id === 'concept')!);
          const essai = (bord: boolean) => {
            const p = createPilot(rail, perf);
            p.setWeather(meteo);
            p.reset(20);
            const angle = 4.8 * Math.PI / 180;
            p.motion.speed = kmh / 3.6;
            p.motion.travelYaw = cote * angle;
            p.motion.yaw = cote * angle;
            const limite = 6 - perf.halfWidth - PILOT.lane.clearanceCar;
            p.motion.offset = bord ? cote * (limite - debordCap(angle, perf.halfWidth, perf.halfLength)) : 0;
            const vitesses: number[] = [];
            let duree = 0;
            for (let i = 0; i < 75; i++) {
              const m = p.step(DT, main(0.35, i < 12 ? cote : 0), 'car');
              if (p.contact) {
                expect(p.contact).toBe(cote);
                duree += DT;
              }
              vitesses.push(m.speed);
            }
            if (bord) expect(duree).toBeGreaterThan(0);
            expect(duree).toBeLessThanOrEqual(bord ? 0.25 : 0);
            return vitesses;
          };
          const libre = essai(false);
          const frotte = essai(true);
          expect(Math.min(...frotte.map((v, i) => v / libre[i]!))).toBeGreaterThanOrEqual(0.95);
        }
      }
    });
  }
});

describe('souris et pédales en direction assistée', () => {
  const concept = performanceDe(VEHICLES.find((v) => v.id === 'concept')!);
  const ville = 'public/assets/maps/monaco-ville/route.json';
  it('un mouvement maintenu au seuil de l’ancien changement de file reste une correction de quelques centimètres', () => {
    const rail = createRail(makeRoute([{ line: 800 }], 16));
    for (const sens of [-1, 1]) {
      const p = createPilot(rail, concept);
      p.motion.speed = 90 / 3.6;
      for (let i = 0; i < 360; i++) {
        const m = p.step(DT, main(1, directionSouris(sens * 44), { assist: true }), 'car');
        expect(Math.abs(m.offset)).toBeLessThan(0.08);
        expect(p.contact).toBe(0);
        expect(m.braking).toBe(false);
      }
      expect(p.motion.offset * sens).toBeLessThan(0);
    }
  });

  const plateau = 'public/assets/maps/plateau-matheysin/route.json';
  it.skipIf(!existsSync(plateau))('Plateau, le coupé garde ses distances à la corde sans geste au manche', () => {
    const rail = createRail(JSON.parse(readFileSync(plateau, 'utf8')));
    const p = createPilot(rail, concept);
    for (const hz of [24, 30, 60]) {
      for (const kmh of [35, 40, 45]) {
        p.reset(165);
        p.motion.speed = kmh / 3.6;
        for (let i = 0; i < 15 * hz && p.motion.s < 280; i++) {
          const m = p.step(1 / hz, main(0.1, 0, { assist: true }), 'car');
          expect(p.contact, `${kmh} km/h à ${hz} Hz, distance ${m.s}`).toBe(0);
          expect(m.braking).toBe(false);
        }
        expect(p.motion.s).toBeGreaterThanOrEqual(280);
      }
    }
  });

  it.skipIf(!existsSync(ville))('Monaco, enchaînement du bord de mer de la capture, GAZ maintenu', () => {
    const rail = createRail(JSON.parse(readFileSync(ville, 'utf8')));
    for (const dt of [1 / 60, 1 / 30, 0.1]) {
      const p = createPilot(rail, concept);
      p.reset(3510);
      let pointe = 0;
      let minimum = Infinity;
      let contacts = 0;
      for (let i = 0; i < 15 / dt; i++) {
        // Indications du HUD ramenées au premier déplacement qui les déclenchait.
        const t = i * dt;
        const sens = t < 1 ? 1 : t < 2.6 ? 0 : t < 3.6 ? -1 : t < 4.2 ? 0 : t < 6.7 ? -1 : t < 7.3 ? 0 : t < 9.5 ? -1 : t < 12 ? 1 : -1;
        const m = p.step(dt, main(1, directionSouris(44 * sens), { assist: true }), 'car');
        if (m.s < 3730) pointe = Math.max(pointe, m.speed * 3.6);
        if (m.s > 3700) {
          minimum = Math.min(minimum, m.speed * 3.6);
          if (p.contact) contacts++;
        }
        expect(m.braking).toBe(false);
        expect(Math.abs(m.roll)).toBeLessThan(0.024);
        expect(Math.abs(m.dive)).toBeLessThan(0.02);
      }
      expect(pointe).toBeGreaterThan(150);
      expect(contacts).toBeGreaterThan(0);
      expect(minimum).toBeGreaterThan(75);
      expect(p.motion.s).toBeGreaterThan(3900);
      expect(p.motion.speed * 3.6).toBeGreaterThan(110);
    }
  });

  it.skipIf(!existsSync(ville))('après plusieurs chocs sans intervention, lever le pied ou braquer rétablit la pleine relance', () => {
    const rail = createRail(JSON.parse(readFileSync(ville, 'utf8')));
    for (const geste of [main(0, 0), main(1, -0.1)]) {
      const p = createPilot(rail, concept);
      for (let i = 0; i < 1500 && !p.relance; i++) p.step(0.1, main(1, 0, { assist: true }), 'car');
      expect(p.relance).toBe(true);
      p.step(DT, { ...geste, assist: true }, 'car');
      expect(p.relance).toBe(false);
    }
  });
});
