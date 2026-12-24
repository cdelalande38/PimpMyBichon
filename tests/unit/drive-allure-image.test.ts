// Impression de vitesse à l'allure réduite (24 décembre 2026) : la route défile moins vite que ne le dit le cadran, l'image
// comble l'écart. Tout est nul quand les deux vitesses sont égales (Rodéo) et quand le téléphone demande moins de mouvement.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DriveInput, DriveMotion, VehicleFrame } from '../../src/drive/contrat.ts';
import { CAMERA_ALLURE, CAMERA_FEEL, cameraFeel, cameraShot, chase, cockpit, createShot, DEFAULT_ORBIT, manqueAllure } from '../../src/drive/cameras.ts';
import { createPilot, performanceDe, performanceRoute, vitesseVraie } from '../../src/drive/pilote.ts';
import { createPose, createRail } from '../../src/drive/rail.ts';
import { intensiteDefilement } from '../../src/drive/scene/defilement.ts';
import { Filets, FILETS, intensiteFilets } from '../../src/drive/scene/filets.ts';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { vehicleById } from '../../src/data/vehicles.ts';

/** Rail plat : tout droit, ou à gauche sur un arc de rayon `rayon` (m). */
function railPlat(length: number, rayon = Infinity) {
  const rail: number[] = [];
  for (let s = 0; s <= length; s += 2) {
    if (rayon === Infinity) rail.push(s, 0, 0);
    else rail.push(rayon * Math.sin(s / rayon), 0, -rayon * (1 - Math.cos(s / rayon)));
  }
  return createRail({ format: 'pmb-carte', version: 1, id: 'essai', loop: false, length, step: 2, rail, sections: [{ from: 0, to: length, ground: 'sol', urban: false, lanes: 2, width: 7 }], chunks: [], starts: [], far: null } as MapRoute);
}
const LONG = railPlat(4000);
const PAYSAGE = 844 / 390;
const PORTRAIT = 390 / 844;
const frame: VehicleFrame = { kind: 'car', position: [500, 0, 0], heading: 0, pitch: 0, roll: 0, halfLength: 2.1, halfWidth: 0.92, height: 1.35 };
/** Un véhicule dont le cadran dit `kmh` : à l'allure réduite, ou à la vitesse du cadran (Rodéo). */
const motion = (kmh: number, reduite = true, pull = 0): DriveMotion => {
  const cadran = kmh / 3.6;
  return { s: 500, speed: reduite ? vitesseVraie(cadran, 70) : cadran, cadran, accel: pull, offset: 0, roll: 0, dive: 0, braking: false, finished: false, pull };
};
const plan = (m: DriveMotion, time = 0) => {
  if (time === 0) chase.time = Number.NaN;
  const shot = cameraShot('poursuite', frame, m, LONG, time, DEFAULT_ORBIT, createShot());
  return { recul: frame.position[0] - shot.position[0], haut: shot.position[1], champ: shot.fov, shot };
};

const avant = { reducedMotion: cameraFeel.reducedMotion, aspect: cockpit.aspect };
beforeEach(() => {
  cameraFeel.reducedMotion = false;
  cockpit.aspect = PAYSAGE;
});
afterEach(() => {
  cameraFeel.reducedMotion = avant.reducedMotion;
  cameraFeel.rodeo = false;
  cockpit.aspect = avant.aspect;
});

describe('poursuite à l’allure réduite', () => {
  it('plus proche et plus basse avec la vitesse, sans toucher le véhicule ; debout, le champ s’ouvre et la caméra reste plus loin', () => {
    for (const [aspect, k] of [[PORTRAIT, 0], [PAYSAGE, 1]] as const) {
      cockpit.aspect = aspect;
      let recul = Infinity;
      for (const kmh of [60, 100, 150, 200, 295]) {
        const p = plan(motion(kmh));
        const egal = plan(motion(kmh, false));
        expect(p.recul).toBeLessThanOrEqual(recul);
        recul = p.recul;
        expect(p.recul).toBeLessThan(egal.recul);
        expect(p.haut).toBeLessThan(egal.haut);
        // Au-dessus du toit : la route se voit toujours derrière la caisse.
        expect(p.haut).toBeGreaterThan(frame.height + 0.3);
        expect(p.recul - frame.halfLength).toBeGreaterThanOrEqual((frame.halfLength + 4) * (1 - CAMERA_ALLURE.approche[k]!) - 0.01);
        expect(p.champ - egal.champ).toBeGreaterThanOrEqual(0);
        expect(p.champ - egal.champ).toBeLessThanOrEqual(CAMERA_ALLURE.champ[k]! + 1e-9);
      }
    }
  });

  it('avant un virage serré, la caméra reprend son recul entier, sans à-coup, et se rapproche de nouveau après', () => {
    // 700 m tout droit, un quart de tour à gauche de 40 m de rayon, puis tout droit.
    const pts: number[] = [];
    const arc = 20 * Math.PI;
    for (let s = 0; s <= 1400; s += 2) {
      const a = Math.min(Math.max(0, s - 700), arc) / 40;
      const reste = Math.max(0, s - 700 - arc);
      pts.push(Math.min(s, 700) + 40 * Math.sin(a), 0, -40 * (1 - Math.cos(a)) - reste);
    }
    const rail = createRail({ format: 'pmb-carte', version: 1, id: 'virage', loop: false, length: 1400, step: 2, rail: pts, sections: [{ from: 0, to: 1400, ground: 'sol', urban: false, lanes: 2, width: 7 }], chunks: [], starts: [], far: null } as MapRoute);
    const pose = createPose();
    const shot = createShot();
    chase.time = Number.NaN;
    const m = motion(150);
    const recul = new Map<number, number>();
    let avantImage = Number.NaN;
    let saut = 0;
    for (let i = 0; i < 1100; i += 1) {
      m.s = 500 + (i * m.speed) / 60;
      if (m.s > 1000) break;
      rail.poseAt(m.s, pose);
      const f = { ...frame, position: [...pose.position] as [number, number, number], heading: pose.heading };
      cameraShot('poursuite', f, m, rail, i / 60, DEFAULT_ORBIT, shot);
      const r = Math.hypot(shot.position[0] - f.position[0], shot.position[2] - f.position[2]);
      saut = Math.max(saut, Math.abs(r - avantImage) || 0);
      avantImage = r;
      recul.set(Math.round(m.s / 10) * 10, r);
    }
    const entier = plan(motion(150, false)).recul;
    expect(recul.get(600)!).toBeLessThan(entier - 1.5);
    // Dès 10 m avant l'entrée : le recul d'une voiture qui avance à la vitesse du cadran.
    expect(recul.get(690)!).toBeGreaterThan(entier - 0.15);
    expect(recul.get(950)!).toBeLessThan(entier - 1.5);
    expect(saut).toBeLessThan(0.12);
  });

  it('l’élan se lit au cadran : même recul que lorsque les deux vitesses étaient égales', () => {
    const cadran = 100 / 3.6;
    const vraie = vitesseVraie(cadran, 70);
    const pull = 4;
    const elan = (reduite: boolean, a: number) => plan(motion(100, reduite, a)).recul - plan(motion(100, reduite)).recul;
    expect(elan(true, pull * (vraie / cadran) ** 2)).toBeCloseTo(elan(false, pull), 6);
    expect(elan(true, 50)).toBeCloseTo(CAMERA_FEEL.pullBackMax, 6);
  });

  it('un choc ne fait pas sauter la caméra', () => {
    const a = plan(motion(200), 0);
    const b = plan(motion(60), 1 / 60);
    expect(Math.abs(b.recul - a.recul)).toBeLessThan(0.15);
    expect(Math.abs(b.haut - a.haut)).toBeLessThan(0.05);
  });

  it('rien de neuf en Rodéo ni en moins de mouvement', () => {
    const vehicle = vehicleById('concept')!;
    const input: DriveInput = { auto: false, throttle: 1, brake: 0, lane: 0 };
    const rodeo = createPilot(LONG, performanceDe(vehicle));
    const route = createPilot(LONG, performanceRoute(vehicle));
    for (let i = 0; i < 600; i += 1) {
      const m = rodeo.step(1 / 60, input, 'car');
      expect(manqueAllure(m)).toBe(0);
      expect(intensiteFilets(m.cadran!, m.speed)).toBe(0);
      route.step(1 / 60, input, 'car');
    }
    expect(manqueAllure(route.motion)).toBeGreaterThan(0.2);
    for (const rodeoOn of [true, false]) {
      cameraFeel.rodeo = rodeoOn;
      const sansCadran = { ...motion(200, false, 3), cadran: undefined };
      expect(plan(motion(200, false, 3)).shot).toEqual(plan(sansCadran).shot);
      expect(chase.manque).toBe(0);
    }
    expect(intensiteDefilement(50, 0)).toBe(intensiteDefilement(50));
    cameraFeel.rodeo = false;
    cameraFeel.reducedMotion = true;
    expect(manqueAllure(motion(200))).toBe(0);
    expect(plan(motion(200)).shot).toEqual(plan(motion(200, false)).shot);
  });
});

describe('filets au bord de la route', () => {
  it('rien sous 80 km/h au cadran, tout vers 200, rien quand le véhicule avance à la vitesse du cadran', () => {
    const a = (kmh: number) => intensiteFilets(kmh / 3.6, vitesseVraie(kmh / 3.6, 70));
    expect(a(0)).toBe(0);
    expect(a(80)).toBe(0);
    expect(a(120)).toBeGreaterThan(0);
    expect(a(160)).toBeGreaterThan(a(120));
    expect(a(200)).toBeCloseTo(1, 6);
    expect(a(295)).toBe(1);
    expect(intensiteFilets(60, 60)).toBe(0);
  });

  it('avancent à la vitesse du cadran, partent du bord de la chaussée même en courbe, et se cachent sur demande', () => {
    const rail = railPlat(160, 30);
    const filets = new Filets();
    const u = filets.mesh.material.uniforms as unknown as { avance: { value: number }; axe: { value: { x: number; y: number; z: number; w: number }[] }; gauche: { value: { x: number; y: number }[] } };
    const m = motion(200);
    m.s = 60;
    filets.suivre(rail, m, 0.1, 1, true);
    expect(filets.mesh.visible).toBe(true);
    expect(u.avance.value).toBeCloseTo(20 / 3.6, 6);
    const pose = createPose();
    for (let i = 0; i < FILETS.points; i += 1) {
      rail.poseAt(m.s - FILETS.derriere + i * FILETS.pas, pose);
      expect(u.axe.value[i]!.w).toBeCloseTo(pose.width / 2, 6);
      expect(u.axe.value[i]!.x + filets.mesh.position.x).toBeCloseTo(pose.position[0], 6);
      expect(u.axe.value[i]!.z + filets.mesh.position.z).toBeCloseTo(pose.position[2], 6);
      // Vers l'extérieur de la route, à angle droit de la marche.
      expect(u.gauche.value[i]!.x * pose.tangent[0] + u.gauche.value[i]!.y * pose.tangent[2]).toBeCloseTo(0, 6);
    }
    filets.suivre(rail, m, 0.1, 1, false);
    expect(filets.mesh.visible).toBe(false);
    filets.dispose();
  });
});
