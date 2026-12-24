// Le trottoir et l'accotement à la main (src/drive/pilote.ts, retour du 23 décembre 2026 : « passer un peu sur les
// trottoirs sans rebondir dessus comme un mur imaginaire ») : la limite est l'obstacle, côté par côté (`MapRoute.bords`),
// en direction libre seulement ; sans donnée, rien ne change ; dessus, un léger ralentissement et une petite secousse à la
// montée ; en glisse, un frôlement ne coupe rien (« dès qu'on frôle les bords ça casse le drift »), un vrai choc, si ; repris par l'aide ou le pilote automatique, le véhicule
// revient sur la chaussée sans être recalé.
import { describe, expect, it } from 'vitest';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import type { DriveInput } from '../../src/drive/contrat.ts';
import { vehicleById } from '../../src/data/vehicles.ts';
import { createPilot, performanceDe, PILOT, placeAuDela, type PilotWithProfile } from '../../src/drive/pilote.ts';
import { createRail } from '../../src/drive/rail.ts';
import { createEtatDrift, pasDrift } from '../../src/jeu/drift.ts';

const DT = 1 / 60;
const LONGUEUR = 2000;
const N = LONGUEUR / 4 + 1;

/** Ligne droite, de 7 m de large d'office, place libre donnée de chaque côté (absente : pas de `bords`). */
function route(gauche?: number, droite = 0, bordure = 0.14, width = 7): MapRoute {
  return {
    format: 'pmb-carte',
    version: 1,
    id: 'essai',
    loop: false,
    length: LONGUEUR,
    step: 4,
    rail: Array.from({ length: N }, (_, i) => [i * 4, 0, 0]).flat(),
    sections: [{ from: 0, to: LONGUEUR, ground: 'sol', urban: true, lanes: 2, width }],
    chunks: [],
    starts: [],
    far: null,
    ...(gauche === undefined ? {} : { bords: { pas: 4, gauche: Array<number>(N).fill(gauche), droite: Array<number>(N).fill(droite), bordure: Array<number>(N).fill(bordure) } }),
  };
}

const commande = (steer: number, extra: Partial<DriveInput> = {}): DriveInput => ({ auto: false, throttle: 0.4, brake: 0, lane: 0, steer, ...extra });

/** Pousse le véhicule de côté (1 à gauche, −1 à droite) jusqu'à ce qu'il soit tenu, puis droit : son écart final. */
function pousser(pilot: PilotWithProfile, cote: number, extra: Partial<DriveInput> = {}): number {
  pilot.reset(20);
  pilot.motion.speed = 12;
  let loin = 0;
  for (let i = 0; i < 60 * 12; i += 1) loin = Math.max(loin, cote * pilot.step(DT, commande(-0.35 * cote, extra), 'car').offset);
  return loin;
}

/** Flanc au bord de la chaussée (m d'écart à l'axe) pour une voiture générique. */
const BORD = 3.5 - PILOT.halfWidth.car;

describe('trottoirs à la main', () => {
  it('place ajoutée : rien au ras d’un obstacle, le bout de la place libre au-delà de la garde, sans saut entre les deux', () => {
    const garde = PILOT.lane.clearanceCar;
    expect(placeAuDela(0, 'car')).toBe(0);
    expect(placeAuDela(undefined, 'car')).toBe(0);
    expect(placeAuDela(Number.NaN, 'car')).toBe(0);
    expect(placeAuDela(1.5, 'car')).toBeCloseTo(1.5 + garde, 9);
    expect(placeAuDela(2, 'bike')).toBeCloseTo(2 + PILOT.lane.clearanceBike, 9);
    for (let l = 0; l < 2; l += 0.01) expect(placeAuDela(l + 0.01, 'car') - placeAuDela(l, 'car')).toBeLessThanOrEqual(0.0201);
  });

  it('le flanc va jusqu’à la place libre de son côté, et pas plus', () => {
    const pilot = createPilot(createRail(route(1.5, 0)));
    expect(pousser(pilot, 1)).toBeGreaterThan(BORD + 1.5 - 0.25);
    expect(pousser(pilot, 1)).toBeLessThanOrEqual(BORD + 1.5 + 1e-9);
    // L'autre côté, un mur au bord : la garde reste.
    expect(pousser(pilot, -1)).toBeLessThanOrEqual(BORD - PILOT.lane.clearanceCar + 1e-9);
  });

  it('sans donnée, ou à 0, la limite d’avant', () => {
    const sans = createPilot(createRail(route()));
    const zero = createPilot(createRail(route(0, 0)));
    for (const cote of [-1, 1]) {
      expect(pousser(sans, cote)).toBeLessThanOrEqual(BORD - PILOT.lane.clearanceCar + 1e-9);
      expect(pousser(zero, cote)).toBe(pousser(sans, cote));
    }
  });

  it('la conduite assistée et le pilote automatique restent sur la chaussée', () => {
    const pilot = createPilot(createRail(route(2, 2)));
    for (const cote of [-1, 1]) {
      expect(pousser(pilot, cote, { assist: true })).toBeLessThanOrEqual(BORD - PILOT.lane.clearanceCar + 1e-9);
      expect(pousser(pilot, cote, { auto: true })).toBeLessThanOrEqual(BORD - PILOT.lane.clearanceCar + 1e-9);
    }
  });

  it.each([{ auto: true }, { assist: true, steer: undefined }] as Partial<DriveInput>[])('repris sur le trottoir (%o), il revient sur la chaussée sans être recalé', (reprise) => {
    const pilot = createPilot(createRail(route(2, 2)));
    for (const cote of [-1, 1]) {
      expect(pousser(pilot, cote)).toBeGreaterThan(BORD + 1);
      let avant = pilot.motion.offset;
      for (let i = 0; i < 60 * 6; i += 1) {
        const { offset } = pilot.step(DT, commande(0, reprise), 'car');
        expect(Math.abs(offset - avant)).toBeLessThan(0.15);
        avant = offset;
      }
      expect(Math.abs(avant)).toBeLessThan(BORD - PILOT.lane.clearanceCar + 1e-9);
    }
  });
});

describe('sur le trottoir', () => {
  /** Roule 3 s droit, décalé de `ecart` m, gaz lâché : vitesse perdue (m/s). */
  const rouler = (pilot: PilotWithProfile, ecart: number): number => {
    pilot.reset(20);
    pilot.motion.speed = 20;
    pilot.motion.offset = ecart;
    for (let i = 0; i < 180; i += 1) pilot.step(DT, commande(0, { throttle: 0 }), 'car');
    expect(pilot.contact).toBe(0);
    return 20 - pilot.motion.speed;
  };

  it('ralentit un peu, à proportion de ce qui est dessus : jamais un mur', () => {
    const pilot = createPilot(createRail(route(4, 4)));
    const chaussee = rouler(pilot, 0);
    const deuxRoues = rouler(pilot, 3.5);
    const dessus = rouler(pilot, 5.5);
    expect(deuxRoues).toBeGreaterThan(chaussee + 1);
    expect(dessus).toBeGreaterThan(deuxRoues + 1);
    // Tout dessus : 1,5 m/s², soit 5 km/h par seconde.
    expect(dessus - chaussee).toBeLessThan(PILOT.free.trottoir.frein * 3 + 0.2);
  });

  it('une secousse par montée, petite, et rien de plain-pied', () => {
    for (const [bordure, montees] of [[0.14, 1], [0, 0]] as const) {
      const pilot = createPilot(createRail(route(3, 3, bordure)));
      pilot.reset(20);
      pilot.motion.speed = 15;
      let roulis = 0;
      let cabre = 0;
      let monte = false;
      for (let i = 0; i < 240; i += 1) {
        const m = pilot.step(DT, commande(pilot.motion.offset < 3.3 && !monte ? -0.3 : 0.1), 'car');
        if (m.offset > 3.3) monte = true;
        roulis = Math.max(roulis, Math.abs(m.roll));
        cabre = Math.max(cabre, Math.abs(m.dive));
      }
      expect(monte).toBe(true);
      expect(pilot.motion.montees).toBe(montees);
      // Moins de 3° en tout, virage compris.
      expect(roulis).toBeLessThan(0.05);
      expect(cabre).toBeLessThan(0.035);
    }
  });
});

describe('en glisse, au bord', () => {
  const voiture = vehicleById('concept')!;

  /** DRIFT tenu sur la droite, la marche dirigée vers la gauche de `cap` rad au moment d'arriver au bord. */
  function glisser(cap: number, kmh: number, width: number) {
    const pilot = createPilot(createRail(route(0, 0, 0, width)), performanceDe(voiture));
    pilot.reset(200);
    pilot.motion.speed = kmh / 3.6;
    pilot.step(DT, commande(-0.4), 'car');
    pilot.demanderDrift?.();
    for (let i = 0; i < 24; i += 1) pilot.step(DT, commande(-0.2, { throttle: 1, drift: true }), 'car');
    expect(pilot.glisse).toBe(1);
    const score = createEtatDrift();
    let contacts = 0;
    let choc = false;
    let touche = 0;
    for (let i = 0; i < 180 && touche < 20; i += 1) {
      const vise = pilot.motion.travelYaw! < cap ? -0.5 : 0.5;
      const m = pilot.step(DT, commande(vise, { throttle: 1, drift: true }), 'car');
      pasDrift(score, DT, m.drift ?? 0, m.speed, pilot.contact, 3, m.elan ?? 0, m.choc === true);
      if (pilot.contact !== 0) contacts += 1;
      if (contacts > 0) touche += 1;
      choc ||= m.choc === true;
    }
    return { pilot, contacts, choc, score };
  }

  it('un frôlement ne coupe ni la glisse ni le score', () => {
    const { pilot, contacts, choc, score } = glisser(0.05, 60, 7);
    expect(contacts).toBeGreaterThan(0);
    expect(choc).toBe(false);
    expect(pilot.glisse).toBe(1);
    expect(Math.abs(pilot.motion.drift ?? 0)).toBeGreaterThan(0.3);
    expect(score.fins === 0 || score.dernier > 0).toBe(true);
  });

  it('un vrai choc les coupe', () => {
    const { pilot, contacts, choc, score } = glisser(0.45, 70, 24);
    expect(contacts).toBeGreaterThan(0);
    expect(choc).toBe(true);
    expect(pilot.glisse).toBe(0);
    expect(score.dernier).toBeLessThan(0);
    // Le doigt resté sur DRIFT relance la glisse une fois dégagé (relecture du 24 décembre 2026).
    let relancee = false;
    for (let i = 0; i < 90; i += 1) {
      pilot.step(DT, commande(0.6, { throttle: 1, drift: true }), 'car');
      relancee ||= pilot.glisse !== 0;
    }
    expect(relancee).toBe(true);
  });

  it('contre un obstacle, il glisse le long : jamais renvoyé, jamais déplacé d’un coup', () => {
    const pilot = createPilot(createRail(route(0, 0)), performanceDe(voiture));
    pilot.reset(200);
    pilot.motion.speed = 20;
    let avant = pilot.motion.offset;
    let colle = 0;
    for (let i = 0; i < 240; i += 1) {
      const m = pilot.step(DT, commande(-0.4, { throttle: 0.6 }), 'car');
      expect(Math.abs(m.offset - avant)).toBeLessThan(0.12);
      if (pilot.contact !== 0) {
        colle += 1;
        expect(m.offset - avant).toBeGreaterThan(-0.01);
      }
      avant = m.offset;
    }
    expect(colle).toBeGreaterThan(60);
    expect(pilot.motion.speed).toBeGreaterThan(8);
  });
});
