// Volumes du son (demande du 25 décembre 2026) : sauvegardes d'avant, rampe entre le garage et la
// course, tirage du premier morceau, deux packs aux mêmes dossiers.

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('idb-keyval', () => ({ createStore: () => null, get: async () => undefined, set: async () => undefined, del: async () => undefined }));

import { ordreOuverture } from '../../src/audio/radio/order.ts';
import { withPack, type Catalog, type Pack, type Station } from '../../src/audio/radio/catalog.ts';
import { BUILTIN_STATIONS } from '../../src/audio/radio/accueil.ts';
import { musiqueEnCourse, playStation, setVolume, stopPlayback } from '../../src/audio/radio/player.ts';
import { MIXAGE_ORIGINE } from '../../src/drive/mixage.ts';
import { migrerMixage } from '../../src/state/mixage.ts';
import { DEFAULT_PREFS, sanitizePrefs, useRadio } from '../../src/state/radio.ts';

describe('sauvegardes d’avant', () => {
  it('autoradio : d’origine au garage, le niveau de la course (20 %) et aléatoire', () => {
    expect(DEFAULT_PREFS).toMatchObject({ volume: 0.2, shuffle: true });
    expect(DEFAULT_PREFS.volume * 100).toBe(MIXAGE_ORIGINE.radio);
  });

  it('autoradio jamais réglé : 20 %, aléatoire allumé ; un volume choisi est gardé', () => {
    expect(sanitizePrefs({ volume: 0.9, shuffle: false, lastStationId: 'x' })).toMatchObject({ volume: 0.2, shuffle: true, lastStationId: 'x' });
    expect(sanitizePrefs({ volume: 0.6, shuffle: false })).toMatchObject({ volume: 0.6, shuffle: true });
  });

  it('autoradio resté aux 30 % du matin du 25 décembre : 20 %, l’aléatoire choisi reste', () => {
    expect(sanitizePrefs({ v: 2, volume: 0.3, shuffle: false })).toMatchObject({ volume: 0.2, shuffle: false });
    expect(sanitizePrefs({ v: 2, volume: 0.9, shuffle: false })).toMatchObject({ volume: 0.9, shuffle: false });
  });

  it('autoradio déjà passé aux nouvelles valeurs : 30 % et 90 % choisis restent', () => {
    expect(sanitizePrefs({ v: 3, volume: 0.3, shuffle: false })).toMatchObject({ volume: 0.3, shuffle: false });
    expect(sanitizePrefs({ v: 3, volume: 0.9, shuffle: true })).toMatchObject({ volume: 0.9, shuffle: true });
  });

  it('mélange de la route : les valeurs jamais touchées changent, les autres restent, une seule fois', () => {
    expect(migrerMixage({ radio: 45, moteur: 100, route: 70 }, 1)).toEqual({ radio: 20, moteur: 90, route: 90, animations: 30 });
    expect(migrerMixage({ radio: 0, moteur: 100, route: 55 }, 1)).toEqual({ radio: 0, moteur: 90, route: 55, animations: 30 });
    expect(migrerMixage({ radio: 45, moteur: 100, route: 70, animations: 0 }, 2)).toEqual({ radio: 45, moteur: 100, route: 70, animations: 0 });
  });
});

describe('premier morceau d’une station', () => {
  const ids = ['a', 'b', 'c', 'd'];

  it('en aléatoire : tiré au sort, jamais le dernier entendu', () => {
    const premiers = new Set([0, 0.3, 0.6, 0.999].flatMap((x) => [0, 0.5, 0.999].map((y) => {
      let i = 0;
      return ordreOuverture(ids, true, 'b', () => (i++ === 0 ? x : y))[0];
    })));
    expect(premiers.has('b')).toBe(false);
    expect(premiers.size).toBeGreaterThan(1);
    expect(ordreOuverture(ids, true, 'b').sort()).toEqual(ids);
    expect(ordreOuverture(['a'], true, 'a')).toEqual(['a']);
  });

  it('dans l’ordre : celui qui suit le dernier entendu', () => {
    expect(ordreOuverture(ids, false, 'b')).toEqual(['c', 'd', 'a', 'b']);
    expect(ordreOuverture(ids, false, 'd')[0]).toBe('a');
    expect(ordreOuverture(ids, false, null)).toEqual(ids);
  });
});

describe('deux packs aux mêmes dossiers', () => {
  const pack = (id: string, extra: Partial<Pack>): Pack => ({ id, origin: 'fichier', label: `${id}.zip`, files: [`${id}.zip`], sourceBytes: 1, bytes: 1, importedAt: 0, ...extra });
  const rock = (id: string, packId: string): Station => ({ id, packId, folder: 'rock', name: 'Rock', tracks: [] });
  const vide: Catalog = { packs: [], stations: [] };

  it('un autre pack s’ajoute, sous le nom de son pack ; le même fichier remplace', () => {
    const un = withPack(vide, pack('p1', { label: 'garage.zip' }), [rock('s1', 'p1')]).catalog;
    const deux = withPack(un, pack('p2', { label: 'route.zip' }), [rock('s2', 'p2')]);
    expect(deux.replaced).toEqual([]);
    expect(deux.catalog.stations.map((s) => s.name)).toEqual(['Rock', 'Rock (route)']);
    const encore = withPack(deux.catalog, pack('p3', { label: 'route.zip' }), [rock('s3', 'p3')]);
    expect(encore.replaced.map((s) => s.id)).toEqual(['s2']);
    expect(encore.catalog.stations.map((s) => s.name)).toEqual(['Rock', 'Rock (route)']);
    expect(encore.orphans.map((p) => p.id)).toEqual(['p2']);
  });

  it('par adresse : la même adresse remplace, une autre du même hébergeur s’ajoute', () => {
    const adresse = (id: string, url: string) => pack(id, { origin: 'adresse', label: 'hote.example', url });
    const un = withPack(vide, adresse('p1', 'https://hote.example/a.zip'), [rock('s1', 'p1')]).catalog;
    const deux = withPack(un, adresse('p2', 'https://hote.example/mes%20sons.zip?cle=1'), [rock('s2', 'p2')]).catalog;
    expect(deux.stations.map((s) => s.name)).toEqual(['Rock', 'Rock (mes sons)']);
    expect(withPack(deux, adresse('p3', 'https://hote.example/a.zip'), [rock('s3', 'p3')]).replaced.map((s) => s.id)).toEqual(['s1']);
    // Même nom de fichier sur trois hébergeurs : trois noms à l'écran.
    const trois = withPack(deux, adresse('p3', 'https://deux.example/mes%20sons.zip'), [rock('s3', 'p3')]).catalog;
    expect(trois.stations.map((s) => s.name)).toEqual(['Rock', 'Rock (mes sons)', 'Rock (mes sons 2)']);
  });
});

describe('musique : garage et course', () => {
  afterEach(() => {
    stopPlayback();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('premier son au volume du garage, puis rampes d’une seconde sans dépasser les deux réglages', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
    const elements: { volume: number; joue: number[] }[] = [];
    vi.stubGlobal('Audio', class {
      volume = 1;
      joue: number[] = [];
      paused = true;
      currentTime = 0;
      duration = Number.NaN;
      src = '';
      preload = '';
      constructor() {
        elements.push(this);
      }
      play() {
        this.joue.push(this.volume);
        return Promise.resolve();
      }
      pause() {}
      load() {}
      removeAttribute() {}
      addEventListener() {}
    });
    useRadio.setState({ ...DEFAULT_PREFS, volume: 0.3, catalog: { packs: [], stations: [...BUILTIN_STATIONS] } });
    await playStation(BUILTIN_STATIONS[0]!.id);
    const son = elements.find((el) => el.joue.length > 0)!;
    expect(son.joue).toEqual([0.3]);

    const releve = () => {
      const volumes: number[] = [];
      for (let t = 0; t < 1200; t += 40) {
        vi.advanceTimersByTime(40);
        volumes.push(son.volume);
      }
      return volumes;
    };
    musiqueEnCourse(0.2);
    const descente = releve();
    expect(descente.at(-1)).toBeCloseTo(0.2, 5);
    expect(descente[11]).toBeGreaterThan(0.21);
    expect(descente.every((v) => v <= 0.3 + 1e-9 && v >= 0.2 - 1e-9)).toBe(true);
    // En course : le volume du garage ne s'entend pas, celui de la course agit tout de suite.
    setVolume(0.8);
    expect(son.volume).toBeCloseTo(0.2, 5);
    musiqueEnCourse(0.5);
    expect(son.volume).toBeCloseTo(0.5, 5);
    musiqueEnCourse(null);
    const montee = releve();
    expect(montee.at(-1)).toBeCloseTo(0.8, 5);
    expect(montee.every((v) => v <= 0.8 + 1e-9 && v >= 0.5 - 1e-9)).toBe(true);
    setVolume(DEFAULT_PREFS.volume);
  });
});
