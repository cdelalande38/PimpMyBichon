// @ts-check
// Banque de cycles d'un moteur (src/audio/engine/cycles.ts la rejoue) : des morceaux de vraies prises,
// montées en charge et levers de pied, dont on connaît le régime cycle par cycle
// (assets-src/sons/cycles/<famille>.json). La fabrication coupe, rapproche le timbre des prises d'une
// même famille, égalise le niveau, met tout bout à bout dans un seul fichier. Aucune synthèse.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../lib/cli.mjs';
import { cheminPrive } from './catalogue.mjs';
import { decoder, PLAFOND, TAUX } from './signal.mjs';

export const DOSSIER_CYCLES = join(REPO_ROOT, 'assets-src', 'sons', 'cycles');
/** Vrai son gardé de chaque côté d'un morceau (s) : le lecteur y termine ses fondus. */
const MARGE = 0.06;
/** Niveau efficace visé pour chaque cycle. */
const NIVEAU = 0.12;
/** Demi-longueur du filtre de timbre (échantillons). */
const DEMI = 512;

/**
 * @typedef {object} Morceau
 * @property {string} prise       identifiant de la prise (catalogue)
 * @property {'on' | 'off'} couche  « on » : en charge ; « off » : lever de pied
 * @property {number} depart      premier début de cycle, en secondes dans la prise
 * @property {number[]} regimes   régime de chaque cycle, à la suite, en tr/min
 * @property {[number, number][]} [timbre]  correction de timbre : points [fréquence Hz, gain dB]
 * @property {string} pourquoi
 */

/**
 * Claquements d'échappement (pétarades), les mêmes pour tous les moteurs : instants dans une prise, en secondes.
 * @typedef {{ prise: string, instants: number[], pourquoi: string }} Petards
 */

/** @param {string} famille @returns {Morceau[]} */
export function lireCycles(famille) {
  const chemin = join(DOSSIER_CYCLES, `${famille}.json`);
  return existsSync(chemin) ? JSON.parse(readFileSync(chemin, 'utf8')).morceaux : [];
}

/** @returns {Petards | null} */
export function lirePetards() {
  const chemin = join(DOSSIER_CYCLES, 'petards.json');
  return existsSync(chemin) ? JSON.parse(readFileSync(chemin, 'utf8')) : null;
}

/** Durée gardée d'un claquement (s), dont l'attaque. */
const PETARD = 0.12;
const PETARD_AVANT = 0.006;

/** Un claquement seul : attaque nette, puis extinction qui retire le moteur derrière. */
export function couperPetard(/** @type {Float32Array} */ pcm) {
  const graves = timbrer(pcm, [[40, -40], [90, -3], [140, 0]]);
  let crete = 0;
  const out = graves.map((v, i) => {
    const t = i / TAUX;
    const y = v * Math.min(1, t / 0.002) * Math.exp(-Math.max(0, t - 0.022) / 0.022);
    crete = Math.max(crete, Math.abs(y));
    return y;
  });
  return out.map((v) => (v / Math.max(1e-6, crete)) * 0.8);
}

/** Début de chaque cycle, en échantillons, à partir de `depart` (échantillons) et des régimes. */
export function marques(/** @type {number} */ depart, /** @type {number[]} */ regimes) {
  const m = [depart];
  for (const r of regimes) m.push(/** @type {number} */ (m[m.length - 1]) + (120 * TAUX) / r);
  return m;
}

/**
 * Filtre à phase linéaire d'après des points [Hz, dB], reliés en ligne droite sur l'échelle des octaves.
 * @param {Float32Array} pcm @param {[number, number][]} points @returns {Float32Array}
 */
export function timbrer(pcm, points) {
  if (points.length === 0) return pcm;
  const gain = (/** @type {number} */ f) => {
    const i = points.findIndex(([p]) => p >= f);
    if (i === 0) return points[0]?.[1] ?? 0;
    if (i < 0) return points[points.length - 1]?.[1] ?? 0;
    const [fa, ga] = /** @type {[number, number]} */ (points[i - 1]);
    const [fb, gb] = /** @type {[number, number]} */ (points[i]);
    return ga + (gb - ga) * (Math.log(f / fa) / Math.log(fb / fa));
  };
  const n = DEMI * 2;
  const amplitudes = Array.from({ length: DEMI + 1 }, (_, k) => 10 ** (gain(Math.max(1, (k * TAUX) / n)) / 20));
  const h = new Float32Array(DEMI + 1);
  for (let t = 0; t <= DEMI; t += 1) {
    let somme = /** @type {number} */ (amplitudes[0]) + /** @type {number} */ (amplitudes[DEMI]) * Math.cos(Math.PI * t);
    for (let k = 1; k < DEMI; k += 1) somme += 2 * /** @type {number} */ (amplitudes[k]) * Math.cos((2 * Math.PI * k * t) / n);
    h[t] = (somme / n) * (0.5 + 0.5 * Math.cos((Math.PI * t) / DEMI));
  }
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i += 1) {
    let s = /** @type {number} */ (h[0]) * /** @type {number} */ (pcm[i]);
    for (let t = 1; t <= DEMI; t += 1) s += /** @type {number} */ (h[t]) * ((pcm[i - t] ?? 0) + (pcm[i + t] ?? 0));
    out[i] = s;
  }
  return out;
}

/** Niveau de chaque cycle ramené à NIVEAU, lissé sur quelques cycles : le grain d'un cycle à l'autre reste. */
export function egaliserCycles(/** @type {Float32Array} */ pcm, /** @type {number[]} */ m) {
  /** @type {number[]} */
  const e = [];
  for (let i = 0; i + 1 < m.length; i += 1) {
    const a = Math.round(/** @type {number} */ (m[i]));
    const b = Math.round(/** @type {number} */ (m[i + 1]));
    let s = 0;
    for (let k = a; k < b; k += 1) s += /** @type {number} */ (pcm[k]) ** 2;
    e.push(Math.sqrt(s / Math.max(1, b - a)));
  }
  const g = e.map((_, i) => {
    let somme = 0;
    let poids = 0;
    for (let d = -7; d <= 7; d += 1) {
      const v = e[Math.min(e.length - 1, Math.max(0, i + d))] ?? 0;
      const w = Math.exp(-((d / 2.5) ** 2) / 2);
      somme += v * w;
      poids += w;
    }
    return NIVEAU / Math.max(1e-4, somme / poids);
  });
  const out = new Float32Array(pcm.length);
  let i = 0;
  for (let k = 0; k < pcm.length; k += 1) {
    while (i < g.length - 1 && k > (/** @type {number} */ (m[i]) + /** @type {number} */ (m[i + 1])) / 2) i += 1;
    const centre = (j = 0) => (/** @type {number} */ (m[j]) + /** @type {number} */ (m[j + 1])) / 2;
    const avant = Math.max(0, i - 1);
    const t = i === avant ? 1 : Math.min(1, Math.max(0, (k - centre(avant)) / (centre(i) - centre(avant))));
    const y = /** @type {number} */ (pcm[k]) * (/** @type {number} */ (g[avant]) * (1 - t) + /** @type {number} */ (g[i]) * t);
    // Une crête isolée est arrondie sous le plafond.
    out[k] = Math.abs(y) <= 0.7 ? y : Math.sign(y) * (0.7 + (PLAFOND - 0.7) * Math.tanh((Math.abs(y) - 0.7) / (PLAFOND - 0.7)));
  }
  return out;
}

/**
 * Met les morceaux puis les claquements bout à bout. Rend le son, le premier début de cycle de chaque morceau
 * et le début et la longueur de chaque claquement (échantillons).
 * @param {Morceau[]} morceaux @param {Petards | null} petards
 * @param {(prise: string) => string} fichierDe  chemin privé d'une prise
 */
export function fabriquerCycles(morceaux, petards, fichierDe) {
  /** @type {Float32Array[]} */
  const sons = [];
  /** @type {number[]} */
  const departs = [];
  let total = 0;
  for (const morceau of morceaux) {
    const debut = Math.max(0, morceau.depart - MARGE);
    const duree = morceau.regimes.reduce((s, r) => s + 120 / r, 0);
    const brut = decoder(cheminPrive(fichierDe(morceau.prise)), debut, morceau.depart + duree + MARGE);
    const m = marques((morceau.depart - debut) * TAUX, morceau.regimes);
    if (/** @type {number} */ (m[m.length - 1]) > brut.length) throw new Error(`${morceau.prise} : la prise finit avant le dernier cycle`);
    const pcm = egaliserCycles(timbrer(brut, morceau.timbre ?? []), m);
    const fondu = Math.round(0.01 * TAUX);
    for (let k = 0; k < fondu; k += 1) {
      pcm[k] = /** @type {number} */ (pcm[k]) * (k / fondu);
      pcm[pcm.length - 1 - k] = /** @type {number} */ (pcm[pcm.length - 1 - k]) * (k / fondu);
    }
    departs.push(Math.round((total + /** @type {number} */ (m[0])) * 10) / 10);
    sons.push(pcm);
    total += pcm.length;
  }
  /** @type {[number, number][]} */
  const claquements = [];
  for (const t of petards?.instants ?? []) {
    const pcm = couperPetard(decoder(cheminPrive(fichierDe(/** @type {Petards} */ (petards).prise)), t - PETARD_AVANT, t - PETARD_AVANT + PETARD));
    claquements.push([total, pcm.length]);
    // Un silence après chacun : l'encodeur ne bave pas sur le suivant.
    sons.push(pcm, new Float32Array(Math.round(0.02 * TAUX)));
    total += pcm.length + Math.round(0.02 * TAUX);
  }
  const tout = new Float32Array(total);
  let place = 0;
  for (const son of sons) {
    tout.set(son, place);
    place += son.length;
  }
  return { pcm: tout, departs, claquements };
}
