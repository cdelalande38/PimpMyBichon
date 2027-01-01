/// <reference types="vite/client" />
// Catalogue des véhicules (§ 3, § 6), découvert au build : chaque dossier
// public/assets/vehicles/<id>/ qui porte un vehicle.json en fait partie, sans une ligne de code.
// Les manifestes sont validés ici (erreur claire, chemin du fichier compris) et triés par `order` :
// le premier est le véhicule de départ. Aucun identifiant de véhicule n'est écrit dans le code.

import { TRANSMISSIONS } from './adherence.ts';
import { BOITES_NOMMEES } from './boites.ts';
import { FINISHES } from './finishes.ts';
import { INTERIOR_CATALOGUE } from './habitacle.ts';
import { checkEngineModel, checkEnginePose } from './moteurs.ts';
import { checkNeons } from './neons.ts';
import { checkLights } from './phares.ts';
import { checkPieces } from './pieces.ts';
import { ORIGINE, WHEEL_CATALOGUE } from './wheels.ts';
import type { EngineSpec, InteriorView, Paint, PlaceId, SkyMotif, VehicleId, VehicleManifest, Zone, ZoneGroup } from './vehicleTypes.ts';

/** Dossier des véhicules, sous le socle de l'app. */
export const VEHICLES_DIR = 'assets/vehicles/';

const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const HEX = /^#[0-9a-f]{6}$/;
const KINDS: ReadonlyArray<VehicleManifest['kind']> = ['car', 'bike'];
const WAVES: ReadonlyArray<VehicleManifest['wave']> = [0, 1, 2, 3];
const GROUPS: readonly ZoneGroup[] = ['carrosserie', 'accastillage'];
const FUELS: ReadonlyArray<EngineSpec['fuel']> = ['essence', 'diesel'];
const FEEDS: ReadonlyArray<EngineSpec['feed']> = ['carburateur', 'injection'];
const BOOSTS: ReadonlyArray<EngineSpec['boost']> = ['atmo', 'turbo', 'compresseur'];
const MOTIFS: readonly SkyMotif[] = ['eclair', 'flamme'];

type Raw = Record<string, unknown>;

function isObject(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function checkPaint(raw: unknown, where: string, problems: string[]): void {
  if (!isObject(raw)) {
    problems.push(`${where}.paint manquant`);
    return;
  }
  if (typeof raw.color !== 'string' || !HEX.test(raw.color)) problems.push(`${where}.paint.color doit être de la forme « #rrggbb » en minuscules`);
  if (!FINISHES.some((item) => item.id === raw.finish)) problems.push(`${where}.paint.finish inconnue (${String(raw.finish)})`);
  if (raw.flake !== undefined && !positive(raw.flake)) problems.push(`${where}.paint.flake doit être un nombre positif`);
  if (raw.color2 !== undefined && (typeof raw.color2 !== 'string' || !HEX.test(raw.color2))) problems.push(`${where}.paint.color2 doit être de la forme « #rrggbb »`);
}

function checkZones(raw: unknown, problems: string[]): void {
  if (!Array.isArray(raw) || raw.length === 0) {
    problems.push('zones : au moins une zone à colorer');
    return;
  }
  const seen = new Set<string>();
  raw.forEach((zone: unknown, index) => {
    const where = `zones[${index}]`;
    if (!isObject(zone)) {
      problems.push(`${where} n'est pas un objet`);
      return;
    }
    if (typeof zone.id !== 'string' || !ID.test(zone.id)) problems.push(`${where}.id invalide (minuscules, chiffres, « - » et « _ »)`);
    else if (seen.has(zone.id)) problems.push(`${where}.id « ${zone.id} » en double`);
    else seen.add(zone.id);
    if (!text(zone.label)) problems.push(`${where}.label manquant`);
    if (!strings(zone.materials)) problems.push(`${where}.materials doit être une liste de noms de matériaux`);
    if (!GROUPS.includes(zone.group as ZoneGroup)) problems.push(`${where}.group doit valoir ${GROUPS.join(' ou ')}`);
    if (zone.linked !== undefined && typeof zone.linked !== 'boolean') problems.push(`${where}.linked doit être vrai ou faux`);
    checkPaint(zone.paint, where, problems);
  });
}

function checkEngine(raw: unknown, problems: string[]): void {
  if (raw === undefined) return;
  if (!isObject(raw)) {
    problems.push('engine doit être un objet');
    return;
  }
  if (!text(raw.label)) problems.push('engine.label manquant');
  if (!FUELS.includes(raw.fuel as EngineSpec['fuel'])) problems.push(`engine.fuel doit valoir ${FUELS.join(' ou ')}`);
  if (!FEEDS.includes(raw.feed as EngineSpec['feed'])) problems.push(`engine.feed doit valoir ${FEEDS.join(' ou ')}`);
  if (!BOOSTS.includes(raw.boost as EngineSpec['boost'])) problems.push(`engine.boost doit valoir ${BOOSTS.join(', ')}`);
  if (!positive(raw.power)) problems.push('engine.power doit être un nombre de chevaux positif');
  checkEngineModel(raw.model, problems);
  checkEnginePose(raw.pose, raw.model, problems);
}

/** Performances sur la route : masse, vitesse de pointe et adhérence dans des bornes plausibles ; boîte connue. */
function checkPerformance(raw: unknown, problems: string[]): void {
  if (raw === undefined) return;
  if (!isObject(raw)) {
    problems.push('performance doit être un objet');
    return;
  }
  const within = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
  if (!within(raw.mass, 80, 5000)) problems.push('performance.mass doit être une masse en kg, de 80 à 5 000');
  if (!within(raw.topKmh, 40, 420)) problems.push('performance.topKmh doit être une vitesse en km/h, de 40 à 420');
  if (!within(raw.grip, 2, 15)) problems.push('performance.grip doit être une accélération latérale en m/s², de 2 à 15');
  if (raw.gearbox !== undefined && (typeof raw.gearbox !== 'string' || !(raw.gearbox in BOITES_NOMMEES))) {
    problems.push(`performance.gearbox doit valoir ${Object.keys(BOITES_NOMMEES).join(' ou ')}`);
  }
  if (raw.transmission !== undefined && !(TRANSMISSIONS as readonly unknown[]).includes(raw.transmission)) {
    problems.push(`performance.transmission doit valoir ${TRANSMISSIONS.join(' ou ')}`);
  }
}

function range(value: unknown, min: number, max: number): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === 'number' && n >= min && n <= max) && (value[0] as number) <= (value[1] as number);
}

function wheelSize(value: unknown): boolean {
  return isObject(value) && positive(value.diameter) && positive(value.width) && positive(value.aspect);
}

/** Roues et assiette (§ 5.4) : cotes d'origine dans les bornes, dessins et pneus connus du catalogue. */
function checkWheels(raw: Raw, problems: string[]): void {
  const wheels = raw.wheels;
  if (wheels === undefined) return;
  if (!isObject(wheels)) {
    problems.push('wheels doit être un objet');
    return;
  }
  const gap = wheels.gap;
  if (!(Array.isArray(gap) && gap.length === 2 && gap.every((n) => typeof n === 'number' && n >= 0 && n < 1))) problems.push('wheels.gap doit porter deux longueurs (avant, arrière), en mètres');
  if (!(typeof wheels.floor === 'number' && wheels.floor >= 0 && wheels.floor < 2)) problems.push('wheels.floor doit être une hauteur en mètres');
  for (const key of ['nodes', 'grounded'] as const) {
    if (wheels[key] !== undefined && !strings(wheels[key])) problems.push(`wheels.${key} doit être une liste de noms de nœuds`);
  }
  const fit = wheels.fit;
  if (fit === undefined) return;
  if (!isObject(fit)) {
    problems.push('wheels.fit doit être un objet');
    return;
  }
  const zones = Array.isArray(raw.zones) ? raw.zones : [];
  if (!zones.some((zone: unknown) => isObject(zone) && zone.id === fit.zone)) problems.push(`wheels.fit.zone « ${String(fit.zone)} » : aucune zone de ce nom`);
  const kind = raw.kind === 'bike' ? 'bike' : 'car';
  const rims = WHEEL_CATALOGUE.rims.filter((rim) => rim.kind === kind);
  if (!rims.some((rim) => rim.id === fit.rim)) problems.push(`wheels.fit.rim « ${String(fit.rim)} » : jante inconnue pour ce genre de véhicule`);
  if (fit.rims !== undefined && (!strings(fit.rims) || !fit.rims.every((id) => rims.some((rim) => rim.id === id)))) problems.push('wheels.fit.rims : une jante inconnue pour ce genre de véhicule');
  if (!WHEEL_CATALOGUE.tires.some((tire) => tire.id === fit.tire)) problems.push(`wheels.fit.tire « ${String(fit.tire)} » : pneu inconnu`);
  if (fit.own !== undefined && !(isObject(fit.own) && [fit.own.rim, fit.own.tire].every((list) => strings(list) && list.length > 0) && strings(wheels.nodes))) {
    problems.push('wheels.fit.own doit porter rim et tire (matériaux de la jante et du pneu du modèle), avec wheels.nodes');
  }
  if (!range(fit.diameter, 10, 24)) problems.push('wheels.fit.diameter doit porter deux diamètres de jante, de 10 à 24 pouces');
  if (fit.twin !== undefined && typeof fit.twin !== 'boolean') problems.push('wheels.fit.twin doit être vrai ou faux');
  if (!range(fit.aspect, 20, 100)) problems.push('wheels.fit.aspect doit porter deux séries, de 20 à 100 %');
  if (fit.width !== undefined && !range(fit.width, 80, 400)) problems.push('wheels.fit.width doit porter deux largeurs, de 80 à 400 mm');
  if (fit.rearWidth !== undefined && !range(fit.rearWidth, 80, 400)) problems.push('wheels.fit.rearWidth doit porter deux largeurs, de 80 à 400 mm');
  for (const axle of ['front', 'rear'] as const) {
    const size = fit[axle];
    if (size === undefined && axle === 'rear') continue;
    if (!wheelSize(size)) {
      problems.push(`wheels.fit.${axle} doit porter diameter, width et aspect`);
      continue;
    }
    const s = size as Raw;
    if (axle === 'front' && range(fit.diameter, 10, 24) && ((s.diameter as number) < fit.diameter[0] || (s.diameter as number) > fit.diameter[1])) problems.push('wheels.fit.front.diameter hors des bornes de wheels.fit.diameter');
  }
}

function point(value: unknown): boolean {
  return Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === 'number' && Number.isFinite(n));
}

const PLACES: readonly PlaceId[] = ['conducteur', 'passager', 'arriere'];

/** Sorties d'échappement (section exhaust) : une à quatre bouches, direction non nulle, nœuds nommés. */
function checkExhaust(raw: unknown, problems: string[]): void {
  if (raw === undefined) return;
  const outlets = isObject(raw) ? raw.outlets : undefined;
  if (!isObject(raw) || !Array.isArray(outlets) || outlets.length < 1 || outlets.length > 4) {
    problems.push('exhaust doit porter outlets : une à quatre sorties');
    return;
  }
  outlets.forEach((outlet: unknown, index) => {
    const ok = isObject(outlet) && point(outlet.position) && point(outlet.direction) && Math.hypot(...(outlet.direction as number[])) > 1e-3;
    if (!ok || (isObject(outlet) && outlet.radius !== undefined && !(positive(outlet.radius) && (outlet.radius as number) < 0.2))) {
      problems.push(`exhaust.outlets n° ${index + 1} : position et direction (trois nombres, direction non nulle), radius facultatif (en mètres, sous 0,2)`);
    }
  });
  if (raw.tips !== undefined && (raw.nodes !== undefined || (raw.tips !== 'oval' && raw.tips !== 'round'))) {
    problems.push('exhaust.tips doit être oval ou round et ne se combine pas avec exhaust.nodes');
  }
  if (raw.nodes !== undefined && (!strings(raw.nodes) || raw.nodes.length === 0 || raw.nodes.some((name) => name.trim() === ''))) problems.push('exhaust.nodes doit être une liste de noms de nœuds');
}

function checkView(view: unknown, where: string, problems: string[]): void {
  if (!isObject(view)) {
    problems.push(`${where} doit être un objet`);
    return;
  }
  if (view.place !== undefined && !PLACES.includes(view.place as PlaceId)) problems.push(`${where}.place doit valoir ${PLACES.join(', ')}`);
  const seat = view.seat;
  if (seat !== undefined) {
    const ok =
      isObject(seat) &&
      Array.isArray(seat.anchors) &&
      seat.anchors.length > 0 &&
      seat.anchors.every((name) => typeof name === 'string' && name.length > 0) &&
      typeof seat.up === 'number' &&
      seat.up >= 0.5 &&
      seat.up <= 1.2 &&
      (typeof seat.ahead === 'number' ? seat.behind === undefined : typeof seat.behind === 'number') &&
      ['ahead', 'behind', 'side', 'headroom'].every((key) => seat[key] === undefined || (typeof seat[key] === 'number' && Math.abs(seat[key] as number) <= 2));
    if (!ok) problems.push(`${where}.seat doit porter anchors (noms d'ancres), up (0,5 à 1,2 m) et ahead ou behind, en mètres`);
  }
  if (seat === undefined && !point(view.eye)) problems.push(`${where} doit porter seat (place sur les sièges) ou eye (trois nombres, en mètres)`);
  if (view.eye !== undefined && !point(view.eye)) problems.push(`${where}.eye doit porter trois nombres, en mètres`);
  const look = view.look;
  if (look !== undefined && !(isObject(look) && typeof look.yaw === 'number' && Math.abs(look.yaw) <= 180 && typeof look.pitch === 'number' && Math.abs(look.pitch) <= 60)) {
    problems.push(`${where}.look doit porter yaw (−180 à 180° ; 180 : vers l’arrière) et pitch (−60 à 60°)`);
  }
  if (look === undefined && !point(view.target)) problems.push(`${where} doit porter look (cap du regard) ou target (trois nombres, en mètres)`);
  if (view.target !== undefined && !point(view.target)) problems.push(`${where}.target doit porter trois nombres, en mètres`);
  if (view.label !== undefined && !text(view.label)) problems.push(`${where}.label doit être un texte`);
  if (view.fov !== undefined && !(typeof view.fov === 'number' && view.fov >= 60 && view.fov <= 110)) problems.push(`${where}.fov doit être un angle de 60 à 110 degrés`);
  if (view.volets !== undefined && !(Array.isArray(view.volets) && view.volets.every((item) => ['volant', 'pommeau', 'sieges', 'ciel'].includes(item as string)))) {
    problems.push(`${where}.volets doit citer des volets de l'intérieur : volant, pommeau, sieges, ciel`);
  }
  if (view.conduite !== undefined) checkDriveEye(view.conduite, `${where}.conduite`, problems);
}

/** Œil de conduite d'une place (interiorView.conduite) : valeurs bornées, paires portrait puis paysage. */
function checkDriveEye(raw: unknown, where: string, problems: string[]): void {
  if (!isObject(raw)) {
    problems.push(`${where} doit être un objet`);
    return;
  }
  const within = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
  const pair = (value: unknown, min: number, max: number) => Array.isArray(value) && value.length === 2 && value.every((item) => within(item, min, max));
  if (raw.lift !== undefined && !within(raw.lift, -0.1, 0.35)) problems.push(`${where}.lift doit être un relevé de −0,1 à 0,35 m`);
  if (raw.ahead !== undefined && !within(raw.ahead, -0.3, 0.3)) problems.push(`${where}.ahead doit être une avancée de −0,3 à 0,3 m`);
  if (raw.regard !== undefined && !pair(raw.regard, 0, 0.2)) problems.push(`${where}.regard doit porter deux débattements (bas, haut) de 0 à 0,2 m`);
  if (raw.horizon !== undefined && !pair(raw.horizon, 0.3, 0.6)) problems.push(`${where}.horizon doit porter deux parts de l'image (portrait, paysage) de 0,3 à 0,6`);
  if (raw.fov !== undefined && !pair(raw.fov, 30, 100)) problems.push(`${where}.fov doit porter deux champs (portrait, paysage) de 30 à 100 degrés`);
}

/** Points de vue intérieurs, ciel étoilé et lumière d'habitacle. */
/** Instrument d'un panneau de planche (cabin.panels[].instrument) : vitesse ou régime, plage, balayage. */
function checkInstrument(instrument: unknown, shape: string, where: string, problems: string[]): void {
  if (!isObject(instrument)) {
    problems.push(`${where} doit être un objet`);
    return;
  }
  const { mesure, max, affichage, balayage, sens, barre } = instrument;
  if (mesure !== 'vitesse' && mesure !== 'regime') problems.push(`${where}.mesure doit valoir vitesse ou regime`);
  if (max !== undefined && !positive(max)) problems.push(`${where}.max doit être une valeur positive (km/h ou tr/min)`);
  if (affichage !== undefined && affichage !== 'aiguille' && affichage !== 'chiffres') problems.push(`${where}.affichage doit valoir aiguille ou chiffres`);
  if (affichage === 'aiguille' && shape !== 'disque') problems.push(`${where} : l'aiguille demande un panneau en disque`);
  if (balayage !== undefined) {
    const ok = Array.isArray(balayage) && balayage.length === 2 && balayage.every((a) => typeof a === 'number' && Number.isFinite(a) && Math.abs(a) <= 360) && balayage[0] !== balayage[1];
    if (!ok) problems.push(`${where}.balayage doit porter deux angles différents, de −360 à 360 degrés`);
  }
  if (sens !== undefined && sens !== 'horaire' && sens !== 'antihoraire') problems.push(`${where}.sens doit valoir horaire ou antihoraire`);
  if (barre !== undefined && barre !== 'regime') problems.push(`${where}.barre doit valoir regime`);
}

function checkInterior(raw: Raw, problems: string[]): void {
  if (raw.interiorView !== undefined) checkView(raw.interiorView, 'interiorView', problems);
  if (raw.interiorViews !== undefined) {
    if (!Array.isArray(raw.interiorViews)) problems.push('interiorViews doit être une liste de points de vue');
    else if (raw.interiorView === undefined) problems.push('interiorViews demande un premier point de vue, interiorView');
    else raw.interiorViews.forEach((view: unknown, i) => checkView(view, `interiorViews[${i}]`, problems));
    const places = [raw.interiorView, ...(Array.isArray(raw.interiorViews) ? raw.interiorViews : [])].map((view) => (isObject(view) ? view.place : undefined)).filter((place) => place !== undefined);
    if (new Set(places).size !== places.length) problems.push('interiorView et interiorViews : chaque place une fois au plus');
  }
  if (raw.cabin === undefined) return;
  const cabin = raw.cabin;
  if (!isObject(cabin)) {
    problems.push('cabin doit être un objet');
    return;
  }
  const { sky, light, panels } = cabin;
  if (panels !== undefined) {
    if (!Array.isArray(panels)) problems.push('cabin.panels doit être une liste');
    else
      panels.forEach((panel: unknown, i) => {
        const size = isObject(panel) ? panel.size : undefined;
        const ok =
          isObject(panel) &&
          (panel.shape === 'disque' || panel.shape === 'rectangle') &&
          point(panel.center) &&
          point(panel.normal) &&
          Array.isArray(size) &&
          size.length === 2 &&
          size.every(positive) &&
          typeof panel.color === 'string' &&
          HEX.test(panel.color) &&
          (panel.intensity === undefined || (typeof panel.intensity === 'number' && panel.intensity >= 0 && panel.intensity <= 1));
        if (!ok) problems.push(`cabin.panels[${i}] doit porter shape (disque ou rectangle), center et normal (trois nombres), size (deux longueurs), color (#rrggbb), intensity de 0 à 1`);
        else {
          const raw = panel as Raw;
          if (raw.haut !== undefined && !(positive(raw.haut) && raw.shape === 'rectangle' && raw.haut <= (size as number[])[0]! * 1.5)) problems.push(`cabin.panels[${i}].haut doit être une largeur positive, sur un rectangle (bord haut d'un écran trapézoïdal)`);
          if (raw.instrument !== undefined) checkInstrument(raw.instrument, raw.shape as string, `cabin.panels[${i}].instrument`, problems);
        }
      });
  }
  if (sky !== undefined) {
    const size = isObject(sky) ? sky.size : undefined;
    if (
      !isObject(sky) ||
      !point(sky.center) ||
      !Array.isArray(size) ||
      size.length !== 2 ||
      !size.every(positive) ||
      !(typeof sky.count === 'number' && Number.isInteger(sky.count) && sky.count > 0 && sky.count <= 2000) ||
      typeof sky.color !== 'string' ||
      !HEX.test(sky.color)
    ) {
      problems.push('cabin.sky doit porter center (trois nombres), size (deux longueurs), count (1 à 2 000 points) et color (#rrggbb)');
    } else if (sky.crown !== undefined && !(typeof sky.crown === 'number' && sky.crown >= 0 && sky.crown <= 0.2)) {
      problems.push('cabin.sky.crown doit être un bombé de 0 à 0,2 m');
    } else if (sky.on !== undefined && typeof sky.on !== 'boolean') {
      problems.push('cabin.sky.on doit valoir vrai ou faux');
    } else if (sky.medallion !== undefined) {
      const medallion = sky.medallion;
      if (!isObject(medallion) || !positive(medallion.radius) || !MOTIFS.includes(medallion.motif as SkyMotif)) {
        problems.push(`cabin.sky.medallion doit porter radius (en mètres) et motif (${MOTIFS.join(' ou ')})`);
      }
    }
  }
  if (light !== undefined) {
    if (
      !isObject(light) ||
      !point(light.position) ||
      !positive(light.intensity) ||
      !positive(light.distance) ||
      (light.color !== undefined && (typeof light.color !== 'string' || !HEX.test(light.color)))
    ) {
      problems.push('cabin.light doit porter position (trois nombres), intensity et distance positives, color facultative (#rrggbb)');
    }
  }
}

/** Pièces d'habitacle au choix (section interior) : origines connues du catalogue, zones du manifeste. */
function checkInteriorParts(raw: Raw, problems: string[]): void {
  const interior = raw.interior;
  if (interior === undefined) return;
  if (!isObject(interior)) {
    problems.push('interior doit être un objet');
    return;
  }
  if (interior.fixed !== undefined && typeof interior.fixed !== 'boolean') problems.push('interior.fixed doit valoir vrai ou faux');
  if (interior.steeringNode !== undefined && (typeof interior.steeringNode !== 'string' || interior.steeringNode.trim() === '')) problems.push('interior.steeringNode doit être un nom de nœud');
  const zones = Array.isArray(raw.zones) ? raw.zones.map((zone: unknown) => (isObject(zone) ? zone.id : undefined)) : [];
  if (interior.tints !== undefined && !(Array.isArray(interior.tints) && interior.tints.length > 0 && interior.tints.every((zone) => typeof zone === 'string' && zones.includes(zone)))) {
    problems.push('interior.tints doit être une liste de zones du manifeste (teintes de l’habitacle)');
  }
  if (interior.seatNodes !== undefined && !(strings(interior.seatNodes) && interior.seatNodes.length > 0)) problems.push('interior.seatNodes doit être une liste de noms de nœuds');
  const anchors = interior.anchors;
  if (anchors !== undefined) {
    const ok = (a: unknown) =>
      isObject(a) &&
      point(a.position) &&
      (a.rotation === undefined || (Array.isArray(a.rotation) && a.rotation.length === 4 && a.rotation.every((n) => typeof n === 'number' && Number.isFinite(n)))) &&
      (a.scale === undefined || (positive(a.scale) && (a.scale as number) < 2)) &&
      [a.stem, a.floor].every((n) => n === undefined || (positive(n) && (n as number) < 1));
    if (!isObject(anchors) || !Object.values(anchors).every(ok)) problems.push('interior.anchors : chaque ancre porte position (trois nombres), et au besoin rotation (quaternion), scale, stem et floor');
  }
  // Les pièces du modèle : son volant, ses sièges ; un pommeau « origine » veut dire pas de levier.
  const own = { steering: interior.steeringNode !== undefined, knob: true, seats: interior.seatNodes !== undefined } as const;
  const lists = { steering: INTERIOR_CATALOGUE.steering, knob: INTERIOR_CATALOGUE.knobs, seats: INTERIOR_CATALOGUE.seats } as const;
  for (const key of ['steering', 'knob', 'seats'] as const) {
    const slot = interior[key];
    if (slot === undefined) continue;
    if (!isObject(slot) || typeof slot.default !== 'string' || !(slot.default === ORIGINE ? own[key] : lists[key].some((item) => item.id === slot.default))) {
      problems.push(`interior.${key}.default doit être une pièce du catalogue de l'habitacle`);
      continue;
    }
    if (slot.zone !== undefined && !zones.includes(slot.zone)) problems.push(`interior.${key}.zone « ${String(slot.zone)} » : zone absente du manifeste`);
    if (slot.scale !== undefined && !(typeof slot.scale === 'number' && slot.scale > 0.5 && slot.scale < 2)) problems.push(`interior.${key}.scale doit être une échelle de 0,5 à 2`);
  }
  const clearance = interior.clearance;
  if (clearance !== undefined) {
    const dash = isObject(clearance) ? clearance.dash : undefined;
    if (!isObject(clearance) || typeof clearance.floor !== 'number' || !Array.isArray(dash) || dash.length !== 2 || !dash.every((n) => typeof n === 'number' && Number.isFinite(n))) {
      problems.push('interior.clearance doit porter floor (hauteur) et dash (x de la face, y du dessus), en mètres');
    }
  }
}

/**
 * Places de la vue intérieure d'un véhicule : la première (le conducteur) s'ouvre en entrant. Vide :
 * pas de vue intérieure. Un point de vue sans place (ancien format) compte comme le conducteur.
 */
export function interiorViewsOf(vehicle: Pick<VehicleManifest, 'interiorView' | 'interiorViews'>): readonly InteriorView[] {
  if (!vehicle.interiorView) return [];
  return [vehicle.interiorView, ...(vehicle.interiorViews ?? [])];
}

/** Place d'un point de vue du manifeste ; sans place déclarée : le conducteur pour le premier. */
export function placeIdOf(view: InteriorView, rank: number): PlaceId {
  return view.place ?? (rank === 0 ? 'conducteur' : (PLACES[Math.min(rank, PLACES.length - 1)] ?? 'conducteur'));
}

/** Les places d'un véhicule, dans l'ordre du manifeste : identifiant, nom affiché, point de vue. */
export function placesOf(vehicle: Pick<VehicleManifest, 'interiorView' | 'interiorViews'>): ReadonlyArray<{ id: PlaceId; label: string; view: InteriorView }> {
  return interiorViewsOf(vehicle).map((view, rank) => {
    const id = placeIdOf(view, rank);
    return { id, label: view.label ?? PLACE_LABELS[id], view };
  });
}

/** Noms des places, quand le manifeste n'en donne pas. */
export const PLACE_LABELS: Readonly<Record<PlaceId, string>> = Object.freeze({ conducteur: 'Conducteur', passager: 'Passager', arriere: 'Arrière' });

/**
 * La place `id` d'un véhicule ; une place inconnue (ou que ce véhicule n'a pas) retombe sur le
 * conducteur, la première. `null` : pas de vue intérieure.
 */
export function placeOf(vehicle: Pick<VehicleManifest, 'interiorView' | 'interiorViews'>, id: string | null | undefined): { id: PlaceId; label: string; view: InteriorView } | null {
  const places = placesOf(vehicle);
  return places.find((place) => place.id === id) ?? places.find((place) => place.id === 'conducteur') ?? places[0] ?? null;
}

/**
 * Place d'où l'on voit le mieux un volet : celle dont le manifeste cite le volet (volets) ; sinon,
 * pour les sièges, le passager ; sinon le conducteur.
 */
export function placeForVolet(places: ReadonlyArray<{ id: PlaceId; view: { volets?: readonly string[] } }>, volet: string | undefined): PlaceId {
  const declared = places.find((place) => volet !== undefined && (place.view.volets ?? []).includes(volet));
  if (declared) return declared.id;
  if (volet === 'sieges' || volet === 'ciel') return places.find((place) => place.id === 'arriere')?.id ?? places.find((place) => place.id === 'passager')?.id ?? 'conducteur';
  return 'conducteur';
}

/** Chemin du manifeste d'un dossier, tel qu'on le cite dans une erreur. */
export function manifestPath(folder: string): string {
  return `public/${VEHICLES_DIR}${folder}/vehicle.json`;
}

/**
 * Valide un manifeste lu dans le dossier `folder`. Lève une erreur qui cite le fichier et chaque
 * problème trouvé ; rend le manifeste typé sinon.
 */
export function validateManifest(raw: unknown, folder: string): VehicleManifest {
  const problems: string[] = [];
  if (!isObject(raw)) {
    problems.push("le contenu n'est pas un objet JSON");
  } else {
    if (raw.id !== folder) problems.push(`id ${raw.id === undefined ? 'absent' : `« ${String(raw.id)} »`} : il doit être égal au nom du dossier, « ${folder} »`);
    if (!ID.test(folder)) problems.push(`nom de dossier « ${folder} » invalide (minuscules, chiffres, « - » et « _ »)`);
    if (!text(raw.name)) problems.push('name manquant');
    if (!KINDS.includes(raw.kind as VehicleManifest['kind'])) problems.push(`kind doit valoir ${KINDS.join(' ou ')}`);
    if (!WAVES.includes(raw.wave as VehicleManifest['wave'])) problems.push('wave doit valoir 0, 1, 2 ou 3');
    if (typeof raw.order !== 'number' || !Number.isFinite(raw.order)) problems.push('order doit être un nombre');
    if (typeof raw.glb !== 'string' || !/^[a-z0-9][a-z0-9_.-]*\.glb$/i.test(raw.glb) || raw.glb.includes('..')) {
      problems.push('glb doit être un nom de fichier .glb du dossier (« body.glb »)');
    }
    if (raw.hint !== undefined && typeof raw.hint !== 'string') problems.push('hint doit être un texte');
    if (raw.placeholder !== undefined && (typeof raw.placeholder !== 'string' || !/^placeholder_[a-z0-9_]+$/.test(raw.placeholder))) {
      problems.push('placeholder doit être un nom « placeholder_* » déclaré dans TODO_ASSETS.md');
    }
    if (!positive(raw.halfLengthHint)) problems.push('halfLengthHint doit être une demi-longueur positive, en mètres');
    checkZones(raw.zones, problems);
    checkEngine(raw.engine, problems);
    checkPerformance(raw.performance, problems);
    checkLights(raw.lights, problems);
    if (raw.adapt !== undefined && !isObject(raw.adapt)) problems.push('adapt doit être un objet');
    if (raw.presentSide !== undefined && raw.presentSide !== 'gauche' && raw.presentSide !== 'droite') {
      problems.push('presentSide doit valoir « gauche » ou « droite »');
    }
    checkInterior(raw, problems);
    checkInteriorParts(raw, problems);
    checkWheels(raw, problems);
    checkPieces(raw, problems);
    checkExhaust(raw.exhaust, problems);
    checkNeons(raw.neons, raw.kind, problems);
  }
  if (problems.length > 0) {
    throw new Error(`Manifeste de véhicule invalide, ${manifestPath(folder)} : ${problems.join(' ; ')}.`);
  }
  return raw as unknown as VehicleManifest;
}

/** Nom du dossier d'un chemin de manifeste (« …/vehicles/<dossier>/vehicle.json »). */
export function folderOf(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 2] ?? '';
}

/**
 * Catalogue à partir des manifestes lus, indexés par chemin : validés, triés par `order` (puis par
 * identifiant, pour un ordre stable). Lève une erreur si un manifeste est faux ou si rien n'est lu.
 */
export function buildCatalog(entries: Record<string, unknown>): readonly VehicleManifest[] {
  const vehicles = Object.entries(entries).map(([path, raw]) => validateManifest(raw, folderOf(path)));
  if (vehicles.length === 0) throw new Error(`Catalogue vide : aucun vehicle.json sous public/${VEHICLES_DIR}.`);
  return Object.freeze([...vehicles].sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
}

// Découverte au build (et sous Vitest) : chaque manifeste entre dans le bundle, le modèle reste un
// fichier servi par l'app et chargé à la demande.
const MANIFESTS = import.meta.glob<unknown>('../../public/assets/vehicles/*/vehicle.json', { eager: true, import: 'default' });

/** Tous les véhicules du catalogue, triés par `order`. */
export const VEHICLES: readonly VehicleManifest[] = buildCatalog(MANIFESTS);

/** Le plus rapide du catalogue : la référence que les autres rattrapent en se boostant (src/data/boost.ts). */
export const PLUS_RAPIDE = VEHICLES.reduce((a, b) => ((b.performance?.topKmh ?? 0) > (a.performance?.topKmh ?? 0) ? b : a));

export function vehicleById(id: VehicleId | null | undefined): VehicleManifest | undefined {
  return id ? VEHICLES.find((vehicle) => vehicle.id === id) : undefined;
}

/** Le véhicule courant, ou celui de départ (le premier du catalogue) s'il est absent ou inconnu. */
export function resolveVehicle(current: VehicleId | null): VehicleManifest {
  return vehicleById(current) ?? (VEHICLES[0] as VehicleManifest);
}

/** Adresse du modèle d'un véhicule, sous le socle de l'app. */
export function modelUrl(vehicle: Pick<VehicleManifest, 'id' | 'glb'>): string {
  return `${import.meta.env.BASE_URL}${VEHICLES_DIR}${vehicle.id}/${vehicle.glb}`;
}

/** Fichier du modèle allégé (tools/vehicles/leger.mjs), à côté du modèle complet de chaque véhicule. */
const LEGER = 'leger.glb';

/** Adresse du modèle allégé d'un véhicule : les rivaux d'une course à plusieurs. */
export function legerUrl(vehicle: Pick<VehicleManifest, 'id'>): string {
  return modelUrl({ id: vehicle.id, glb: LEGER });
}

/**
 * Manifeste de l'allégé, à passer partout où l'on passe celui du véhicule : le fichier porte déjà ses roues d'origine et
 * son moteur à l'air libre ; ni pièces au choix, ni capot qui s'ouvre, ni stickers, ni néons.
 */
export function manifesteLeger(vehicle: VehicleManifest): VehicleManifest {
  const { engine, wheels } = vehicle;
  return {
    ...vehicle,
    glb: LEGER,
    pieces: undefined,
    livery: undefined,
    neons: undefined,
    ...(engine && { engine: { ...engine, pose: undefined } }),
    ...(wheels && { wheels: { gap: wheels.gap, floor: wheels.floor } }),
  };
}

// Modèles présents au moment du build (« <id>/<fichier> »), relevés par vite.config.ts : les GLB
// des substituts sont produits avant le build et peuvent manquer. Absent hors build (tests).
declare const __PMB_VEHICLE_MODELS__: readonly string[] | undefined;

/** Vrai ou faux si le build sait si le modèle existe ; `null` s'il n'en sait rien. */
export function modelPresent(vehicle: Pick<VehicleManifest, 'id' | 'glb'>): boolean | null {
  const known = typeof __PMB_VEHICLE_MODELS__ === 'undefined' ? null : __PMB_VEHICLE_MODELS__;
  return known === null ? null : known.includes(`${vehicle.id}/${vehicle.glb}`);
}

/** Peinture d'origine de la zone maîtresse : la pastille du véhicule dans le catalogue. */
export function originPaint(vehicle: Pick<VehicleManifest, 'zones'>): Paint | undefined {
  const master: Zone | undefined = vehicle.zones.find((zone) => zone.group === 'carrosserie') ?? vehicle.zones[0];
  return master?.paint;
}
