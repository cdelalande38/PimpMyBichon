// État de la sortie (src/state/drive.ts) : entrer et sortir, caméras et réalisateur, commandes,
// ralenti et pause, télémétrie ; seules la météo et la caméra préférées sont sauvegardées.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createStore, get, set } from 'idb-keyval';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CAMERA_IDS } from '../../src/drive/contrat.ts';
import { MAPS } from '../../src/data/maps.ts';
import { BOUTONS_LANCEMENT, boutonDeLancement } from '../../src/ui/drive/manche.ts';
import { AUTO_INPUT, DEFAULT_DRIVE_PREFS, etapeFondu, FONDU_MS, FONDU_SECOURS_MS, DRIVE_KEY, IDLE_TELEMETRY, nextCameraOf, sanitizeDrivePrefs } from '../../src/state/drive.ts';

type DriveModule = typeof import('../../src/state/drive.ts');

async function launch(): Promise<DriveModule['useDrive']> {
  vi.resetModules();
  const { useDrive } = await import('../../src/state/drive.ts');
  await vi.waitFor(() => expect(useDrive.getState().hydrated).toBe(true));
  return useDrive;
}

const db = () => createStore('pimpmybichon', 'kv');
const first = MAPS[0]!;

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe('préférences', () => {
  it('lecture tolérante : une valeur inconnue retombe sur l’origine', () => {
    expect(sanitizeDrivePrefs({ weather: 'sec', camera: 'orbite' })).toEqual({ moment: 'nuit', weather: 'sec', camera: 'orbite', commande: 'manche', direction: 'libre', directionDrift: 'libre', format: 'tour1', autreMeteo: 'sec' });
    expect(sanitizeDrivePrefs({ moment: 'jour', weather: 'neige', camera: 'orbite', commande: 'pedales', direction: 'assistee', format: 'tours3' })).toEqual({
      moment: 'jour',
      weather: 'neige',
      camera: 'orbite',
      commande: 'pedales',
      direction: 'assistee',
      directionDrift: 'libre',
      format: 'tours3',
      autreMeteo: 'sec',
    });
    for (const raw of [
      null,
      42,
      'pluie',
      [],
      {},
      { moment: 'aube', weather: 'grele', camera: 'drone', commande: 'volant', direction: 'auto' },
      { moment: '__proto__' },
      { weather: '__proto__' },
      { camera: '__proto__' },
      { commande: '__proto__' },
      { direction: '__proto__' },
    ]) {
      expect(sanitizeDrivePrefs(raw), JSON.stringify(raw)).toEqual(DEFAULT_DRIVE_PREFS);
    }
  });

  it('caméra suivante : dans l’ordre du contrat, et l’on revient au début', () => {
    expect(nextCameraOf('poursuite')).toBe('rasante');
    expect(nextCameraOf('orbite')).toBe(CAMERA_IDS[0]);
  });

  it('garde la météo, la caméra, la commande et la dernière sortie d’une séance à l’autre, et rien d’autre', async () => {
    const drive = await launch();
    expect(drive.getState().commande).toBe('manche');
    drive.getState().setWeather('sec');
    drive.getState().setCommande('pedales');
    drive.getState().setDirection('assistee');
    drive.getState().setFormat('tour1');
    drive.getState().setMoment('jour');
    drive.getState().setRegard('haut');
    drive.getState().enter(first.id, null);
    // Entrer sur une course met la caméra de poursuite : la caméra se règle ensuite.
    drive.getState().setCamera('avant');
    drive.getState().setSlow(true);
    await vi.waitFor(async () => {
      const raw = await get<string>(DRIVE_KEY, db());
      expect(raw ? (JSON.parse(raw) as { state: unknown }).state : null).toEqual({ moment: 'jour', weather: 'sec', camera: 'avant', commande: 'pedales', direction: 'assistee', directionDrift: 'libre', format: 'tour1', autreMeteo: 'sec', regard: 'haut', derniere: { map: first.id, start: null } });
    });
    const again = await launch();
    const state = again.getState();
    expect({ moment: state.moment, weather: state.weather, camera: state.camera, commande: state.commande, direction: state.direction, format: state.format, regard: state.regard, map: state.map, slow: state.slow }).toEqual({
      moment: 'jour',
      weather: 'sec',
      camera: 'avant',
      commande: 'pedales',
      direction: 'assistee',
      format: 'tour1',
      regard: 'haut',
      map: null,
      slow: false,
    });
  });

  it('une sauvegarde trafiquée ne bloque pas l’ouverture', async () => {
    await set(DRIVE_KEY, JSON.stringify({ state: { moment: ['jour'], weather: '<script>', camera: 12, commande: { a: 1 }, direction: 7, format: 'tours9' }, version: 1 }), db());
    const drive = await launch();
    const { moment, weather, camera, commande, direction, directionDrift, format, autreMeteo } = drive.getState();
    expect({ moment, weather, camera, commande, direction, directionDrift, format, autreMeteo }).toEqual(DEFAULT_DRIVE_PREFS);
  });
});

describe('une sortie', () => {
  it('entrer : sur le choix du menu, pilote automatique et réalisateur d’office ; rentrer remet à zéro', async () => {
    const drive = await launch();
    // L'aperçu ne reste qu'en balade (vague X) : les autres formats partent droit sur la grille.
    drive.getState().setFormat('balade');
    expect(drive.getState().map).toBeNull();
    drive.getState().chooseMap(first.id);
    drive.getState().chooseStart('quelque-part');
    drive.getState().setDirector(false);
    drive.getState().enter();
    let state = drive.getState();
    expect(state.map).toBe(first.id);
    expect(state.start).toBe('quelque-part');
    expect(state.director).toBe(true);
    expect(state.input).toEqual(AUTO_INPUT);
    expect(state.telemetry).toEqual(IDLE_TELEMETRY);
    state.setTelemetry({ ...IDLE_TELEMETRY, ready: true, speedKmh: 72, s: 140, progress: 0.01 });
    expect(drive.getState().telemetry.speedKmh).toBe(72);
    drive.getState().leave();
    state = drive.getState();
    expect(state.map).toBeNull();
    expect(state.telemetry).toEqual(IDLE_TELEMETRY);
    // Le choix du menu reste pour la prochaine fois.
    expect(state.choice).toEqual({ map: first.id, start: 'quelque-part' });
  });

  it('une carte inconnue n’est pas choisie ; sans choix, la première du catalogue', async () => {
    const drive = await launch();
    drive.getState().chooseMap('nulle-part');
    expect(drive.getState().choice.map).toBeNull();
    drive.getState().enter('nulle-part');
    expect(drive.getState().map).toBe(first.id);
  });

  it('aperçu, commencer, pilote automatique, repartir', async () => {
    const drive = await launch();
    // L'aperçu ne reste qu'en balade (vague X) : les autres formats partent droit sur la grille.
    drive.getState().setFormat('balade');
    drive.getState().setDirection('assistee');
    drive.getState().enter();
    expect(drive.getState()).toMatchObject({ apercu: true, director: true, input: AUTO_INPUT });
    const course = drive.getState().course;
    drive.getState().setCamera('orbite');
    drive.getState().setPaused(true);
    // Un appui sur la route : la course, à la main, poursuite, réalisateur coupé, pause levée.
    drive.getState().commencer();
    expect(drive.getState()).toMatchObject({ apercu: false, course: course + 1, camera: 'poursuite', director: false, paused: false });
    expect(drive.getState().input).toMatchObject({ auto: false, throttle: 0, brake: 0, assist: true });
    // « Pilote automatique » : le pilote reprend, le réalisateur revient, la course reste (pas d'aperçu, pas de nouveau départ).
    drive.getState().fireNos();
    drive.getState().laisserConduire();
    expect(drive.getState()).toMatchObject({ apercu: false, course: course + 1, director: true });
    expect(drive.getState().input).toMatchObject({ auto: true, nos: 1 });
    // « Repartir » : un nouveau départ à la main.
    drive.getState().commencer();
    expect(drive.getState()).toMatchObject({ apercu: false, course: course + 2 });
    expect(drive.getState().input.auto).toBe(false);
    // Rentrer puis ressortir : de nouveau l'aperçu ; « Réessayer » aussi.
    drive.getState().leave();
    drive.getState().enter();
    expect(drive.getState().apercu).toBe(true);
    drive.getState().commencer();
    drive.getState().retry();
    expect(drive.getState()).toMatchObject({ apercu: true, input: AUTO_INPUT });
  });

  it('garde le plus grand score de drift par départ, sans relire un ancien chrono en points', async () => {
    const drive = await launch();
    const { cleScore } = await import('../../src/data/drift.ts');
    drive.setState({ meilleurs: { 'course|monaco-ville|drift|drift': 92000 } });
    const arriver = (score: number, depart = 'drift', vehicule = 'concept', meteo: 'sec' | 'pluie' = 'sec') => {
      drive.getState().terminerCourse({
        carte: 'monaco-ville', depart, format: 'drift', temps: 91, tours: [91], moment: 'jour', meteo, vehicule,
        stats: { distance: 2400, vitesseMax: 98, glisse: 6, nos: 0, chocs: 0 },
        drift: { score, meilleur: score, nombre: 1, plusLong: 6, multMax: 1 },
      });
      return drive.getState().fin!.resultat;
    };
    expect(arriver(1234).ancienScore).toBeUndefined();
    expect(arriver(880).ancienScore).toBe(1234);
    expect(arriver(2300).ancienScore).toBe(1234);
    expect(arriver(760, 'casino').ancienScore).toBeUndefined();
    expect(drive.getState().meilleurs[cleScore('monaco-ville', 'drift', 'sec')]).toBe(2300);
    expect(drive.getState().meilleurs[cleScore('monaco-ville', 'casino', 'sec')]).toBe(760);
    // Un autre véhicule : son record à lui, à côté du record toutes catégories.
    expect(arriver(900, 'drift', 'van')).toMatchObject({ ancienScore: 2300 });
    expect(drive.getState().fin!.resultat.ancienScoreVehicule).toBeUndefined();
    expect(arriver(800, 'drift', 'van')).toMatchObject({ ancienScore: 2300, ancienScoreVehicule: 900 });
    expect(drive.getState().meilleurs[cleScore('monaco-ville', 'drift', 'sec', 'van')]).toBe(900);
    expect(drive.getState().meilleurs[cleScore('monaco-ville', 'drift', 'sec', 'concept')]).toBe(2300);
    expect(drive.getState().meilleurs[cleScore('monaco-ville', 'drift', 'sec')]).toBe(2300);
    // Une autre météo : un autre record, le premier reste.
    expect(arriver(500, 'drift', 'concept', 'pluie').ancienScore).toBeUndefined();
    expect(arriver(600, 'drift', 'concept', 'pluie').ancienScore).toBe(500);
    expect(drive.getState().meilleurs[cleScore('monaco-ville', 'drift', 'sec')]).toBe(2300);
  });

  it('les scores de l’ancien barème restent dans la sauvegarde sans être le record à battre', async () => {
    await set(DRIVE_KEY, JSON.stringify({ state: { meilleurs: { 'score|miami-beach|ocean-drive': 69799, 'drift2|miami-beach|ocean-drive': 9000, 'course|miami-beach|nord|tour1': 61000 } }, version: 2 }), db());
    const drive = await launch();
    const { ancienRecordDrift, cleScore } = await import('../../src/data/drift.ts');
    const { cleRecord } = await import('../../src/data/courses.ts');
    expect(drive.getState().meilleurs[cleScore('miami-beach', 'ocean-drive', 'sec')]).toBeUndefined();
    // Le record d'avant, sans sa météo : il se lit encore au menu ; celui d'hier, avec sa météo, passe devant.
    expect(ancienRecordDrift(drive.getState().meilleurs, 'miami-beach', 'ocean-drive', 'sec')).toBe(9000);
    expect(ancienRecordDrift({ 'drift2|c|d': 9000, 'drift3|c|d|sec': 8000 }, 'c', 'd', 'sec')).toBe(8000);
    expect(ancienRecordDrift({ 'drift2|c|d': 9000, 'drift3|c|d|sec': 8000 }, 'c', 'd', 'pluie')).toBe(9000);
    // Un temps d'avant l'allure réduite ne se compare plus : il serait imbattable.
    expect(drive.getState().meilleurs[cleRecord('miami-beach', 'nord', 'tour1', 'concept')]).toBeUndefined();
    drive.getState().terminerCourse({
      carte: 'miami-beach', depart: 'ocean-drive', format: 'drift', temps: 140, tours: [140], moment: 'jour', meteo: 'sec', vehicule: 'concept',
      stats: { distance: 4700, vitesseMax: 98, glisse: 6, nos: 0, chocs: 0 },
      drift: { score: 5000, meilleur: 2000, nombre: 9, plusLong: 6, multMax: 4 },
    });
    expect(drive.getState().fin!.resultat.ancienScore).toBeUndefined();
    await vi.waitFor(async () => {
      const garde = (JSON.parse((await get(DRIVE_KEY, db())) as string) as { state: { meilleurs: Record<string, number> } }).state.meilleurs;
      expect(garde).toMatchObject({ 'score|miami-beach|ocean-drive': 69799, 'drift2|miami-beach|ocean-drive': 9000, 'course|miami-beach|nord|tour1': 61000, [cleScore('miami-beach', 'ocean-drive', 'sec')]: 5000, [cleScore('miami-beach', 'ocean-drive', 'sec', 'concept')]: 5000 });
    });
  });

  it('une course quitte la ligne avec sa météo : elle ne change plus jusqu’à l’arrivée', async () => {
    const drive = await launch();
    const { liveDepart } = await import('../../src/state/drive.ts');
    const { armerDepart, createDepart } = await import('../../src/drive/depart.ts');
    const etat = armerDepart(createDepart(), 0, false, false, 1);
    liveDepart.current = etat;
    const change = (weather: 'sec' | 'pluie' | 'neige') => {
      drive.getState().setWeather(weather);
      return drive.getState().weather === weather;
    };
    try {
      // Aux feux, et au vert sans avoir roulé : elle se choisit encore.
      etat.phase = 'feux';
      expect(change('sec')).toBe(true);
      etat.phase = 'parti';
      expect(change('neige')).toBe(true);
      etat.parcouru = 5;
      expect(change('sec')).toBe(false);
      // Rendue en balade, arrivée, ou repartie de la ligne : elle est libre.
      etat.toursCourse = 0;
      expect(change('sec')).toBe(true);
      etat.toursCourse = 1;
      etat.phase = 'arrive';
      expect(change('pluie')).toBe(true);
      armerDepart(etat, 0, false, false, 1);
      expect(change('sec')).toBe(true);
    } finally {
      liveDepart.current = null;
    }
  });

  it('bloque chaque impulsion du NOS pendant le contrat, puis rend la commande au pilote', async () => {
    const drive = await launch();
    const { CARRIERE } = await import('../../src/data/carriere.ts');
    const contrat = CARRIERE.find(r => r.contraintes.includes('sans-nos'))!;
    drive.getState().lancerRendezVous(contrat, 1, 2);
    drive.getState().enter();
    expect(drive.getState().input.auto).toBe(false);
    const avant = drive.getState().input.nos;
    drive.getState().fireNos();
    drive.getState().commencer();
    drive.getState().fireNos();
    expect(drive.getState().input.nos).toBe(avant);
    drive.getState().leave();
    drive.getState().enter();
    drive.getState().commencer();
    drive.getState().fireNos();
    expect(drive.getState().input.nos).toBe(1);
  });

  it('course, duel, drift : droit sur la grille, à la main ; la balade seule garde l’aperçu (vague X)', async () => {
    const drive = await launch();
    drive.getState().setDirection('assistee');
    for (const format of ['tour1', 'tours3', 'drift'] as const) {
      drive.getState().leave();
      drive.getState().setFormat(format);
      drive.getState().enter();
      expect(drive.getState(), format).toMatchObject({ apercu: false, director: false, camera: 'poursuite' });
      expect(drive.getState().input, format).toMatchObject({ auto: false, throttle: 0, brake: 0 });
      expect(drive.getState().input.assist, format).toBe(format === 'drift' ? undefined : true);
    }
    // Le drift a sa préférence : remettre l'aide en drift ne touche pas l'autre, et inversement.
    drive.getState().setDirection('assistee');
    expect(drive.getState()).toMatchObject({ direction: 'assistee', directionDrift: 'assistee', input: { assist: true } });
    drive.getState().setDirection('libre');
    expect(drive.getState()).toMatchObject({ direction: 'assistee', directionDrift: 'libre' });
    expect(drive.getState().input.assist).toBeUndefined();
    // « Réessayer » et « Repartir sur » respectent la même règle.
    drive.getState().setFormat('tour1');
    drive.getState().retry();
    expect(drive.getState()).toMatchObject({ apercu: false, input: { auto: false } });
    drive.getState().leave();
    drive.getState().setFormat('balade');
    drive.getState().enter();
    expect(drive.getState()).toMatchObject({ apercu: true, director: true, input: AUTO_INPUT });
    drive.getState().retry();
    expect(drive.getState().apercu).toBe(true);
  });

  it('fondu de fin d’aperçu : levé, confirmé noir, baissé par la scène ; remis à zéro par chaque départ', async () => {
    const drive = await launch();
    // L'aperçu ne reste qu'en balade (vague X) : les autres formats partent droit sur la grille.
    drive.getState().setFormat('balade');
    drive.getState().enter();
    expect(drive.getState().fondu).toBe('non');
    drive.getState().setFondu('sortie');
    drive.getState().setFondu('noir');
    expect(drive.getState().fondu).toBe('noir');
    // Un appui sur la route pendant le fondu : la course part, l'écran n'est pas laissé noir.
    drive.getState().commencer();
    expect(drive.getState().fondu).toBe('non');
    drive.getState().setFondu('sortie');
    drive.getState().retry();
    expect(drive.getState().fondu).toBe('non');
    drive.getState().setFondu('noir');
    drive.getState().leave();
    expect(drive.getState().fondu).toBe('non');
    drive.getState().enter();
    drive.getState().setFondu('sortie');
    const same = drive.getState();
    drive.getState().setFondu('sortie');
    expect(drive.getState()).toBe(same);
  });

  it('fin de route en aperçu : lever le fondu, attendre que l’écran confirme le noir, reprendre ; coupe franche sans mouvement', () => {
    const t0 = 5_000;
    expect(etapeFondu(-1, t0, false, false)).toBe('lever');
    // Tant que l'écran n'a pas dit « noir », on attend, quelle que soit la lenteur des images.
    expect(etapeFondu(t0, t0 + 1, false, false)).toBe('attendre');
    expect(etapeFondu(t0, t0 + FONDU_MS * 2, false, false)).toBe('attendre');
    expect(etapeFondu(t0, t0 + 1, false, true)).toBe('reprendre');
    // Rendu figé : l'horloge sert de secours.
    expect(etapeFondu(t0, t0 + FONDU_SECOURS_MS - 1, false, false)).toBe('attendre');
    expect(etapeFondu(t0, t0 + FONDU_SECOURS_MS, false, false)).toBe('reprendre');
    // Mouvement réduit : jamais de fondu, la scène reprend aussitôt.
    expect(etapeFondu(-1, t0, true, false)).toBe('reprendre');
    expect(etapeFondu(t0, t0 + 1, true, false)).toBe('reprendre');
    expect(FONDU_MS).toBe(400);
  });

  it('caméra choisie à la main : le réalisateur s’arrête', async () => {
    const drive = await launch();
    // L'aperçu ne reste qu'en balade (vague X) : les autres formats partent droit sur la grille.
    drive.getState().setFormat('balade');
    drive.getState().enter();
    expect(drive.getState().director).toBe(true);
    drive.getState().nextCamera();
    expect(drive.getState().director).toBe(false);
    expect(drive.getState().camera).toBe(nextCameraOf(DEFAULT_DRIVE_PREFS.camera));
    drive.getState().setDirector(true);
    drive.getState().setCamera('orbite');
    expect(drive.getState()).toMatchObject({ camera: 'orbite', director: false });
  });

  it('par défaut : direction libre ; l’assistée, choisie, passe au pilote à la prise du volant et le format Drift la coupe sans toucher au réglage', async () => {
    const drive = await launch();
    expect(drive.getState().direction).toBe('libre');
    drive.getState().enter();
    drive.getState().setAuto(false);
    expect('assist' in drive.getState().input).toBe(false);
    drive.getState().setAuto(true);
    drive.getState().setDirection('assistee');
    drive.getState().setAuto(false);
    expect(drive.getState().input.assist).toBe(true);
    drive.getState().setAuto(true);
    drive.getState().setFormat('drift');
    drive.getState().setAuto(false);
    expect('assist' in drive.getState().input).toBe(false);
    expect(drive.getState().direction).toBe('assistee');
  });

  it('commandes : ignorées en pilote automatique, bornées à la main, relâchées au changement de mode', async () => {
    const drive = await launch();
    // L'aperçu ne reste qu'en balade (vague X) : les autres formats partent droit sur la grille.
    drive.getState().setFormat('balade');
    // Direction libre choisie : le défaut est l'assistée depuis le 19 novembre 2026.
    drive.getState().setDirection('libre');
    drive.getState().enter();
    drive.getState().setThrottle(1);
    expect(drive.getState().input).toEqual(AUTO_INPUT);
    drive.getState().setAuto(false);
    drive.getState().setThrottle(3);
    drive.getState().setBrake(-1);
    drive.getState().setLane(1);
    expect(drive.getState().input).toEqual({ auto: false, throttle: 1, brake: 0, lane: 1 });
    drive.getState().setThrottle(Number.NaN);
    expect(drive.getState().input.throttle).toBe(0);
    drive.getState().setAuto(true);
    expect(drive.getState().input).toEqual(AUTO_INPUT);
  });

  it('manche : gaz, frein et placement d’un coup, bornés ; sans placement, retour aux bords demandés', async () => {
    const drive = await launch();
    // L'aperçu ne reste qu'en balade (vague X) : les autres formats partent droit sur la grille.
    drive.getState().setFormat('balade');
    // Direction libre choisie : le défaut est l'assistée depuis le 19 novembre 2026.
    drive.getState().setDirection('libre');
    drive.getState().enter();
    drive.getState().setManual({ throttle: 1, brake: 0, steer: 1 });
    expect(drive.getState().input).toEqual(AUTO_INPUT);
    drive.getState().setAuto(false);
    drive.getState().setManual({ throttle: 0.4, brake: -2, steer: -3 });
    expect(drive.getState().input).toEqual({ auto: false, throttle: 0.4, brake: 0, lane: 0, steer: -1 });
    const same = drive.getState().input;
    drive.getState().setManual({ throttle: 0.4, brake: 0, steer: -1 });
    expect(drive.getState().input).toBe(same);
    drive.getState().setManual({ throttle: Number.NaN, brake: 0.5, steer: Number.NaN });
    expect(drive.getState().input).toEqual({ auto: false, throttle: 0, brake: 0.5, lane: 0, steer: 0 });
    drive.getState().setManual({ throttle: 0, brake: 0 });
    expect('steer' in drive.getState().input).toBe(false);
    drive.getState().setAuto(true);
    expect(drive.getState().input).toEqual(AUTO_INPUT);
  });

  it('à la main : poursuite et réalisateur coupé ; rien ne les remet tout seul ; direction assistée passée au pilote', async () => {
    const drive = await launch();
    // L'aperçu ne reste qu'en balade (vague X) : les autres formats partent droit sur la grille.
    drive.getState().setFormat('balade');
    // Direction libre choisie : le défaut est l'assistée depuis le 19 novembre 2026.
    drive.getState().setDirection('libre');
    drive.getState().enter();
    expect(drive.getState().director).toBe(true);
    drive.getState().setCamera('avant');
    drive.getState().setDirector(true);
    drive.getState().setAuto(false);
    expect(drive.getState().camera).toBe('poursuite');
    expect(drive.getState().director).toBe(false);
    expect('assist' in drive.getState().input).toBe(false);
    // Le joueur choisit une autre caméra : un second passage à la main (déjà à la main) n'y touche pas.
    drive.getState().setCamera('embarquee');
    drive.getState().setAuto(false);
    expect(drive.getState().camera).toBe('embarquee');
    // Retour au pilote automatique, pause, bout du parcours : rien ne change de caméra ni ne rallume le réalisateur.
    drive.getState().setAuto(true);
    drive.getState().setPaused(true);
    drive.getState().setPaused(false);
    drive.getState().setTelemetry({ ready: true, failed: false, speedKmh: 0, s: 100, progress: 1, finished: true });
    drive.getState().retry();
    expect(drive.getState().camera).toBe('embarquee');
    expect(drive.getState().director).toBe(false);
    // Direction assistée : passée au pilote tout de suite, et à chaque prise du volant.
    drive.getState().setAuto(false);
    drive.getState().setDirection('assistee');
    expect(drive.getState().input.assist).toBe(true);
    drive.getState().setManual({ throttle: 0.5, brake: 0, steer: 0.2 });
    expect(drive.getState().input).toEqual({ auto: false, throttle: 0.5, brake: 0, lane: 0, steer: 0.2, assist: true });
    drive.getState().setAuto(true);
    drive.getState().setAuto(false);
    expect(drive.getState().input.assist).toBe(true);
    drive.getState().setDirection('libre');
    expect('assist' in drive.getState().input).toBe(false);
    drive.getState().setDirection('volant' as never);
    expect(drive.getState().direction).toBe('libre');
  });

  it('orbite bornée, ralenti, pause, télémétrie publiée seulement quand elle change', async () => {
    const drive = await launch();
    // L'aperçu ne reste qu'en balade (vague X) : les autres formats partent droit sur la grille.
    drive.getState().setFormat('balade');
    drive.getState().setOrbit({ pitch: 9, distance: -4 });
    expect(drive.getState().orbit.pitch).toBeLessThan(1.3);
    expect(drive.getState().orbit.distance).toBeGreaterThan(2);
    drive.getState().setSlow(true);
    drive.getState().setPaused(true);
    expect(drive.getState()).toMatchObject({ slow: true, paused: true });
    const before = drive.getState();
    drive.getState().setTelemetry({ ...before.telemetry });
    expect(drive.getState()).toBe(before);
  });

  it('erreur puis « Réessayer » : la scène est remontée, la télémétrie repart de zéro', async () => {
    const drive = await launch();
    // L'aperçu ne reste qu'en balade (vague X) : les autres formats partent droit sur la grille.
    drive.getState().setFormat('balade');
    drive.getState().enter();
    drive.getState().fail();
    expect(drive.getState().telemetry.failed).toBe(true);
    const attempt = drive.getState().attempt;
    drive.getState().retry();
    expect(drive.getState().attempt).toBe(attempt + 1);
    expect(drive.getState().telemetry).toEqual(IDLE_TELEMETRY);
  });
});

describe('manette physique : le bouton qui lance la course', () => {
  const pad = (...presses: number[]) => ({
    axes: [0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({ value: presses.includes(i) ? 1 : 0, pressed: presses.includes(i) })),
  });

  it('un bouton de face ou Start compte, ni les gâchettes ni la croix', () => {
    expect(BOUTONS_LANCEMENT).toEqual([0, 1, 2, 3, 9]);
    for (const index of BOUTONS_LANCEMENT) expect(boutonDeLancement(pad(index))).toBe(true);
    for (const index of [4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16]) expect(boutonDeLancement(pad(index))).toBe(false);
    expect(boutonDeLancement(pad())).toBe(false);
    expect(boutonDeLancement({ axes: [], buttons: [] })).toBe(false);
  });
});
