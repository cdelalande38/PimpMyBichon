// L'écran « Jouer » par étapes (vagues U et X) : le lieu des cartes (champ `zone` des manifestes), les modes
// (src/data/modes.ts), les étapes et leur pile dans le dock, le titre d'étape, « Continuer » sur la dernière sortie,
// le format par défaut (course d'un tour), l'aperçu réservé à la balade et la migration d'une sauvegarde d'avant.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createStore, set } from 'idb-keyval';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIDES_FORMAT, FORMAT_PAR_DEFAUT } from '../../src/data/courses.ts';
import { buildMapCatalog, circuitLabel, MAPS, validateMapManifest, zoneOf, zonesOf } from '../../src/data/maps.ts';
import type { MapManifest } from '../../src/data/mapTypes.ts';
import { formatDuMode, MODES_JEU, modeDe } from '../../src/data/modes.ts';
import { departsRodeo } from '../../src/data/rodeo.ts';
import { sanitizeLevels, type DockLevel } from '../../src/state/dock.ts';
import { AUTO_INPUT, debutDeSortie, DEFAULT_DRIVE_PREFS, DRIVE_KEY, DRIVE_VERSION, migrerDrivePrefs, sanitizeDerniere } from '../../src/state/drive.ts';
import { apresCircuit, apresLieu, etapeDe, etapesCourse, niveauCarriere, niveauCourse, niveauLieu, pileJusqua, rappel, titreEtape } from '../../src/ui/drive/entree/etapes.ts';

const BASE = {
  name: 'Route d’essai',
  kind: 'route',
  route: 'route.json',
  credits: [{ source: 'IGN, BD TOPO', licence: 'Licence Ouverte 2.0', date: '2026-11' }],
};

function carte(id: string, order: number, zone?: MapManifest['zone']): MapManifest {
  return validateMapManifest({ ...BASE, id, name: `Carte ${id}`, order, ...(zone ? { zone } : {}) }, id);
}

const SEULE = carte('lacs', 1, { id: 'plateau', label: 'Plateau', circuit: 'Les lacs' });
const VILLE = carte('ville', 2, { id: 'port', label: 'Le port', circuit: 'La ville' });
const CIRCUIT = carte('circuit', 3, { id: 'port', label: 'Le port', circuit: 'Le circuit' });
const LIBRE = carte('libre', 4);
const CATALOGUE = [SEULE, VILLE, CIRCUIT, LIBRE];

const sortie = (levels: DockLevel[]) => levels.map((level) => (level.kind === 'sortie' ? level.etape : level.kind));

describe('lieu des cartes (champ zone des manifestes)', () => {
  it('les quatre cartes livrées déclarent leur lieu, et chaque lieu un seul nom', () => {
    for (const map of MAPS) {
      expect(map.zone, map.id).toBeDefined();
      expect(map.zone?.label.trim().length, map.id).toBeGreaterThan(0);
      expect(map.zone?.circuit?.trim().length, map.id).toBeGreaterThan(0);
    }
    const zones = zonesOf();
    expect(zones.reduce((n, zone) => n + zone.maps.length, 0)).toBe(MAPS.length);
    expect(new Set(zones.map((zone) => zone.id)).size).toBe(zones.length);
    // Un lieu au moins porte plusieurs circuits : l'étape du circuit sert.
    expect(zones.some((zone) => zone.maps.length > 1)).toBe(true);
  });

  it('validation : forme du lieu, et un même nom pour un même lieu', () => {
    expect(() => validateMapManifest({ ...BASE, id: 'a', order: 1, zone: 'port' }, 'a')).toThrow(/zone doit être un objet/);
    expect(() => validateMapManifest({ ...BASE, id: 'a', order: 1, zone: { id: 'Le Port', label: 'Le port' } }, 'a')).toThrow(/zone\.id/);
    expect(() => validateMapManifest({ ...BASE, id: 'a', order: 1, zone: { id: 'port', label: ' ' } }, 'a')).toThrow(/zone\.label/);
    expect(() => validateMapManifest({ ...BASE, id: 'a', order: 1, zone: { id: 'port', label: 'Le port', circuit: 3 } }, 'a')).toThrow(/zone\.circuit/);
    expect(() =>
      buildMapCatalog({
        '/x/maps/a/map.json': { ...BASE, id: 'a', order: 1, zone: { id: 'port', label: 'Le port' } },
        '/x/maps/b/map.json': { ...BASE, id: 'b', order: 2, zone: { id: 'port', label: 'Le vieux port' } },
      }),
    ).toThrow(/zone « port »/);
  });

  it('lieux dans l’ordre de leur première carte ; une carte sans lieu en fait un à elle seule', () => {
    const zones = zonesOf(CATALOGUE);
    expect(zones.map((zone) => [zone.id, zone.maps.map((map) => map.id)])).toEqual([
      ['plateau', ['lacs']],
      ['port', ['ville', 'circuit']],
      ['carte-libre', ['libre']],
    ]);
    expect(zoneOf(LIBRE).label).toBe('Carte libre');
    expect(circuitLabel(CIRCUIT)).toBe('Le circuit');
    expect(circuitLabel(LIBRE)).toBe('Carte libre');
  });
});

describe('étapes de l’écran Jouer', () => {
  it('un lieu à un seul circuit va droit à la section ; plusieurs : l’étape du circuit', () => {
    const [plateau, port] = zonesOf(CATALOGUE);
    expect(apresLieu(plateau!, 'course')).toEqual({ niveau: { kind: 'sortie', etape: 'section', libelle: 'Choisis ta section' }, carte: SEULE });
    expect(apresLieu(port!, 'course')).toEqual({ niveau: { kind: 'sortie', etape: 'circuit', libelle: 'Le port', lieu: 'port' }, carte: null });
    expect(apresCircuit(CIRCUIT, 'course')).toEqual({ kind: 'sortie', etape: 'section', libelle: 'Choisis ta section' });
  });

  it('après la carte : la section, les règles des modes qui en ont, la météo', () => {
    for (const mode of ['course', 'duel', 'rodeo'] as const) expect(etapesCourse(CIRCUIT, mode), mode).toEqual(['section', 'regles', 'meteo']);
    for (const mode of ['drift', 'balade'] as const) expect(etapesCourse(CIRCUIT, mode, true), mode).toEqual(['section', 'meteo']);
    // Contre la montre : le nombre de tours, sur une boucle seulement.
    expect(etapesCourse(CIRCUIT, 'chrono')).toEqual(['section', 'meteo']);
    expect(etapesCourse(CIRCUIT, 'chrono', true)).toEqual(['section', 'regles', 'meteo']);
    // Rodéo : une seule ligne droite ne se choisit pas.
    for (const map of MAPS) expect(etapesCourse(map, 'rodeo').includes('section'), map.id).toBe(departsRodeo(map).length !== 1);
  });

  it('étape à l’écran : les modes sans niveau, puis le haut de la pile', () => {
    expect(etapeDe([])).toBe('mode');
    expect(etapeDe([niveauLieu('Course')])).toBe('zone');
    expect(etapeDe([niveauCarriere()])).toBe('carriere');
    expect(etapeDe([{ kind: 'zone', zone: 'toit', step: 'couleur' }])).toBe('mode');
  });

  it('le titre d’étape remplace le fil : ce qu’on attend, en toutes lettres', () => {
    const [, port] = zonesOf(CATALOGUE);
    expect(titreEtape([])).toBe('Choisis ta course');
    expect(titreEtape([niveauLieu('Course')])).toBe('Choisis ton lieu');
    expect(titreEtape([niveauLieu('Course'), apresLieu(port!, 'course').niveau])).toBe('Choisis ton circuit');
    expect(titreEtape(pileJusqua('regles', CIRCUIT, 'duel', false, CATALOGUE))).toBe('Choisis ton adversaire');
    expect(titreEtape(pileJusqua('meteo', CIRCUIT, 'duel', false, CATALOGUE))).toBe('Choisis la météo');
    expect(titreEtape([niveauCarriere()])).toBe('Carrière');
    expect(titreEtape([niveauCarriere(), { kind: 'element', element: 'saison-1', libelle: 'Saison 1' }])).toBe('Saison 1');
  });

  it('pile de « Continuer » et du fil : jusqu’à l’étape voulue, « Retour » remonte étape par étape', () => {
    expect(sortie(pileJusqua('meteo', CIRCUIT, 'course', false, CATALOGUE))).toEqual(['zone', 'circuit', 'section', 'regles', 'meteo']);
    expect(sortie(pileJusqua('meteo', SEULE, 'drift', false, CATALOGUE))).toEqual(['zone', 'section', 'meteo']);
    expect(sortie(pileJusqua('section', CIRCUIT, 'course', false, CATALOGUE))).toEqual(['zone', 'circuit', 'section']);
    const pile = pileJusqua('meteo', CIRCUIT, 'course', false, CATALOGUE);
    expect(pile.slice(0, 2).map((level) => (level.kind === 'sortie' ? level.libelle : ''))).toEqual(['Course', 'Le port']);
    // La pile passe la validation du dock telle quelle.
    expect(sanitizeLevels('sortie', pile)).toEqual(pile);
  });

  it('le dock ne garde une pile de la sortie que dans l’ordre des étapes', () => {
    const lieu = niveauLieu('Course');
    const circuit = apresLieu(zonesOf(CATALOGUE)[1]!, 'course').niveau;
    expect(sanitizeLevels('sortie', [lieu, circuit])).toEqual([lieu, circuit]);
    expect(sanitizeLevels('sortie', [circuit])).toEqual([]);
    expect(sanitizeLevels('sortie', [lieu, niveauCourse('meteo', 'course'), circuit])).toEqual([lieu, niveauCourse('meteo', 'course')]);
    expect(sanitizeLevels('sortie', [lieu, { kind: 'sortie', etape: 'depart', libelle: 'x' }])).toEqual([lieu]);
    expect(sanitizeLevels('sortie', [niveauCarriere(), lieu])).toEqual([niveauCarriere()]);
    expect(sanitizeLevels('sortie', [lieu, { kind: 'sortie', etape: 'circuit', libelle: 'x', lieu: '<b>' }])).toEqual([lieu]);
    expect(sanitizeLevels('peinture', [lieu])).toEqual([]);
    expect(sanitizeLevels('sortie', [{ kind: 'zone', zone: 'toit', step: 'couleur' }])).toEqual([]);
  });

  it('le rappel relit lieu, circuit et départ en une ligne', () => {
    expect(rappel(CIRCUIT, 'Le casino', CATALOGUE)).toBe('Le port › Le circuit › Le casino');
    expect(rappel(SEULE, null, CATALOGUE)).toBe('Plateau › Les lacs');
  });
});

describe('modes de l’écran Jouer', () => {
  it('une carte par mode livré, chaque mode dit ce qu’on y gagne', () => {
    const livres = MODES_JEU.filter((mode) => mode.disponible).map((mode) => mode.id);
    expect(livres).toEqual(['carriere', 'course', 'chrono', 'duel', 'drift', 'rodeo', 'balade']);
    for (const mode of MODES_JEU) expect(mode.aide.trim().length, mode.id).toBeGreaterThan(0);
  });

  it('un mode règle le format, le format dit le mode (la course et le contre la montre gardent 1 ou 3 tours)', () => {
    expect(formatDuMode('balade', 'tour1')).toBe('balade');
    expect(formatDuMode('drift', 'tour1')).toBe('drift');
    expect(formatDuMode('duel', 'tours3')).toBe('tour1');
    expect(formatDuMode('course', 'tours3')).toBe('tours3');
    expect(formatDuMode('chrono', 'tours3')).toBe('tours3');
    expect(formatDuMode('course', 'drift')).toBe('tour1');
    expect(modeDe('tour1', true)).toBe('duel');
    expect(modeDe('tours3', false)).toBe('chrono');
    expect(modeDe('tours3', false, true)).toBe('course');
    expect(modeDe('drift', false, true)).toBe('drift');
    expect(modeDe('balade', false)).toBe('balade');
  });

  it('l’aperçu ne reste qu’en balade : le reste part droit sur la grille, à la main', () => {
    const base = { direction: 'assistee', directionDrift: 'libre', input: { ...AUTO_INPUT, nos: 2 } } as const;
    expect(debutDeSortie({ ...base, format: 'balade' })).toEqual({ apercu: true, input: AUTO_INPUT, director: true });
    for (const format of ['tour1', 'tours3', 'drift'] as const) {
      const debut = debutDeSortie({ ...base, format });
      expect(debut, format).toMatchObject({ apercu: false, director: false, camera: 'poursuite' });
      expect(debut.input, format).toMatchObject({ auto: false, nos: 2 });
    }
    // Drift : direction libre d'office ; ailleurs, assistée.
    expect(debutDeSortie({ ...base, format: 'drift' }).input.assist).toBeUndefined();
    expect(debutDeSortie({ ...base, format: 'tour1' }).input.assist).toBe(true);
  });
});

describe('format par défaut et dernière sortie', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  it('une sauvegarde neuve court un tour ; chaque format dit ce qu’il rapporte', () => {
    expect(FORMAT_PAR_DEFAUT).toBe('tour1');
    expect(DEFAULT_DRIVE_PREFS.format).toBe('tour1');
    expect(AIDES_FORMAT.balade).toMatch(/sans gain/);
    expect(AIDES_FORMAT.tour1).toMatch(/dollars/);
    expect(AIDES_FORMAT.tours3).toMatch(/dollars/);
  });

  it('migration : une balade d’avant repart une fois sur la course d’un tour ; un autre choix reste', () => {
    expect(DRIVE_VERSION).toBe(3);
    expect(migrerDrivePrefs({ format: 'balade' }, 1).format).toBe('tour1');
    expect(migrerDrivePrefs({}, 0).format).toBe('tour1');
    expect(migrerDrivePrefs({ format: 'tours3' }, 1).format).toBe('tours3');
    expect(migrerDrivePrefs({ format: 'balade' }, 2).format).toBe('balade');
  });

  it('migration : l’assistée d’avant, enregistrée sans être choisie, repart une fois sur libre ; choisie depuis, elle reste', () => {
    expect(migrerDrivePrefs({ direction: 'assistee', camera: 'avant' }, 2)).toMatchObject({ direction: 'libre', camera: 'avant' });
    expect(migrerDrivePrefs({ direction: 'assistee' }, 3).direction).toBe('assistee');
  });

  it('dernière sortie relue de façon tolérante', () => {
    expect(sanitizeDerniere({ map: 'monaco-circuit', start: 'casino' })).toEqual({ map: 'monaco-circuit', start: 'casino' });
    expect(sanitizeDerniere({ map: 'monaco-circuit', start: 4 })).toEqual({ map: 'monaco-circuit', start: null });
    // Un rendez-vous de carrière le note : « Continuer » y reprend.
    expect(sanitizeDerniere({ map: 'monaco-circuit', start: 'casino', carriere: true })).toEqual({ map: 'monaco-circuit', start: 'casino', carriere: true });
    expect(sanitizeDerniere({ map: 'monaco-circuit', start: 'casino', carriere: 'oui' })).toEqual({ map: 'monaco-circuit', start: 'casino' });
    for (const raw of [null, 'x', { map: '../x' }, { map: '' }, { start: 'a' }]) expect(sanitizeDerniere(raw), JSON.stringify(raw)).toBeNull();
  });

  it('au lancement : une sauvegarde de version 1 en balade passe à la course d’un tour, une de version 2 garde la balade', async () => {
    const db = createStore('pimpmybichon', 'kv');
    const launch = async () => {
      vi.resetModules();
      const { useDrive } = await import('../../src/state/drive.ts');
      await vi.waitFor(() => expect(useDrive.getState().hydrated).toBe(true));
      return useDrive.getState();
    };
    await set(DRIVE_KEY, JSON.stringify({ state: { weather: 'sec', format: 'balade' }, version: 1 }), db);
    expect((await launch()).format).toBe('tour1');
    globalThis.indexedDB = new IDBFactory();
    await set(DRIVE_KEY, JSON.stringify({ state: { weather: 'sec', format: 'balade', derniere: { map: MAPS[0]!.id, start: null } }, version: 2 }), createStore('pimpmybichon', 'kv'));
    const relu = await launch();
    expect(relu.format).toBe('balade');
    expect(relu.derniere).toEqual({ map: MAPS[0]!.id, start: null });
  });
});
