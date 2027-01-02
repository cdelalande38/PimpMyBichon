// Étapes de l'écran « Jouer », plein écran (demande du 2 janvier 2027 : « on choisi le type de course puis le lieux puis
// la section puis la météo ») : une question à la fois, chacune remplace la précédente. Le mode (aucun niveau ; les cartes
// de src/data/modes.ts) → le lieu → le circuit, si le lieu en a plusieurs → la section de route → les règles, dans les
// modes qui en ont (pilotes et difficulté, nombre de tours) → la météo, où l'on part. « Carrière » mène à son panneau.
// Les étapes sont des niveaux du dock (src/state/dock.ts) : « Retour » remonte d'une étape, le fil (Fil.tsx) de plusieurs.
// Logique pure, sans React : testée dans tests/unit/entree-sortie.test.ts. Aucun lieu ni aucune carte
// n'est écrit ici : tout vient du catalogue (manifestes des cartes).

import { circuitLabel, zoneOf, zonesOf, type ZoneEntry } from '../../../data/maps.ts';
import type { MapManifest } from '../../../data/mapTypes.ts';
import { MODES_JEU, type ModeId } from '../../../data/modes.ts';
import { departsRodeo } from '../../../data/rodeo.ts';
import type { DockLevel, EtapeSortie } from '../../../state/dock.ts';

/** Étape à l'écran : les modes (aucun niveau), puis celles de la pile. */
export type Etape = 'mode' | EtapeSortie;

/** Étapes qui suivent le choix de la carte. */
export type EtapeCourse = 'section' | 'regles' | 'meteo';

export type ModeSortie = Exclude<ModeId, 'carriere'>;

export const LIBELLE_CARRIERE = 'Carrière';

/** Libellé du départ quand la route n'a pas pu se charger (hors ligne) : on part du début. */
export const LIBELLE_DEBUT = 'Du début';

/** Étape à l'écran d'après la pile du dock (un niveau d'une autre entrée ne compte pas). */
export function etapeDe(levels: readonly DockLevel[]): Etape {
  const top = levels.at(-1);
  // Carrière (vague V) : la saison, puis le rendez-vous choisis sont des niveaux `element` sous l'étape.
  if (top?.kind === 'element' && levels[0]?.kind === 'sortie' && levels[0].etape === 'carriere') return 'carriere';
  return top?.kind === 'sortie' ? top.etape : 'mode';
}

/** Titre de l'étape, en tête de l'écran : ce qu'on attend du joueur, en toutes lettres. */
export function titreEtape(levels: readonly DockLevel[]): string {
  const top = levels.at(-1);
  switch (etapeDe(levels)) {
    case 'mode':
      return 'Choisis ta course';
    case 'zone':
      return 'Choisis ton lieu';
    case 'circuit':
      return 'Choisis ton circuit';
    default:
      return top?.kind === 'sortie' || top?.kind === 'element' ? top.libelle : '';
  }
}

/** Le nom d'un mode (« Contre la montre »). */
export function nomMode(mode: ModeId): string {
  return MODES_JEU.find((item) => item.id === mode)?.label ?? '';
}

/** Niveau de l'étape du lieu, ouverte par un mode de sortie (`libelle` : le nom du mode). */
export function niveauLieu(libelle: string): DockLevel {
  return { kind: 'sortie', etape: 'zone', libelle };
}

/** Niveau de l'étape « Carrière ». */
export function niveauCarriere(): DockLevel {
  return { kind: 'sortie', etape: 'carriere', libelle: LIBELLE_CARRIERE };
}

/** Niveau d'une étape qui suit la carte ; son libellé est le titre à l'écran. */
export function niveauCourse(etape: EtapeCourse, mode: ModeSortie): DockLevel {
  const libelle = {
    section: mode === 'rodeo' ? 'Choisis ta ligne droite' : 'Choisis ta section',
    regles: mode === 'chrono' ? 'Combien de tours ?' : mode === 'course' ? 'Choisis tes adversaires' : 'Choisis ton adversaire',
    meteo: 'Choisis la météo',
  }[etape];
  return { kind: 'sortie', etape, libelle };
}

/**
 * Ce qui reste à choisir une fois la carte connue. La section ne se demande pas quand il n'y a qu'une ligne droite ; les
 * règles, seulement face à des pilotes, ou contre la montre quand la section se court en boucle (1 ou 3 tours).
 */
export function etapesCourse(map: MapManifest, mode: ModeSortie, boucle = false): EtapeCourse[] {
  const etapes: EtapeCourse[] = [];
  if (mode !== 'rodeo' || departsRodeo(map).length !== 1) etapes.push('section');
  if (mode === 'course' || mode === 'duel' || mode === 'rodeo' || (mode === 'chrono' && boucle)) etapes.push('regles');
  return [...etapes, 'meteo'];
}

/** Après le choix d'un circuit : la première étape de la course. */
export function apresCircuit(map: MapManifest, mode: ModeSortie): DockLevel {
  return niveauCourse(etapesCourse(map, mode)[0] ?? 'meteo', mode);
}

/** Après le choix d'un lieu : l'étape de ses circuits ; s'il n'en a qu'un, directement la suite (`carte` : la carte alors choisie). */
export function apresLieu(zone: ZoneEntry, mode: ModeSortie): { niveau: DockLevel; carte: MapManifest | null } {
  const seule = zone.maps.length === 1 ? (zone.maps[0] ?? null) : null;
  if (seule) return { niveau: apresCircuit(seule, mode), carte: seule };
  return { niveau: { kind: 'sortie', etape: 'circuit', libelle: zone.label, lieu: zone.id }, carte: null };
}

/** Le lieu d'une carte dans le catalogue. */
export function lieuDe(map: MapManifest, catalog?: readonly MapManifest[]): ZoneEntry {
  const id = zoneOf(map).id;
  return zonesOf(catalog).find((zone) => zone.id === id) ?? { id, label: zoneOf(map).label, maps: [map] };
}

/**
 * La pile jusqu'à `etape` comprise : « Continuer » va droit à la météo, le fil revient sur une étape passée ; « Retour »
 * remonte ensuite étape par étape.
 */
export function pileJusqua(etape: EtapeCourse, map: MapManifest, mode: ModeSortie, boucle = false, catalog?: readonly MapManifest[]): DockLevel[] {
  const zone = lieuDe(map, catalog);
  const suite = etapesCourse(map, mode, boucle);
  return [niveauLieu(nomMode(mode)), ...(zone.maps.length > 1 ? [apresLieu(zone, mode).niveau] : []), ...suite.slice(0, suite.indexOf(etape) + 1).map((item) => niveauCourse(item, mode))];
}

/** Ligne de rappel des choix (« Monaco › Le circuit › Place du Casino ») : lieu, circuit, section. */
export function rappel(map: MapManifest, depart: string | null, catalog?: readonly MapManifest[]): string {
  const parts = [lieuDe(map, catalog).label, circuitLabel(map)];
  if (depart) parts.push(depart);
  return parts.join(' › ');
}
