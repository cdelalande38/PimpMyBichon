#!/usr/bin/env node
// @ts-check
// Les trois sons de l'intro de la carrière (src/ui/histoire/Intro.tsx), montés à partir de deux prises CC0 du dossier
// privé et calés sur les animations de src/ui/histoire/intro.css et histoire.css :
//   rideau      une vieille porte de garage : le loquet, le roulement haché au pas des treize lames, la butée ;
//   neon-meurt  l'enseigne qui grésille et s'éteint lettre après lettre ;
//   neon-prend  l'enseigne qui se rallume, puis ronronne et se tait.
// Les tintements des néons viennent de vrais tubes ; leur ronflement est calculé ici (la prise ne le laisse pas entendre).
// Écrit les montages dans le dossier privé (sfx/interface/montage_*.wav) ; à lancer si une durée de l'intro change,
// puis `npm run sons:build -- --famille interface`.

import { writeFileSync } from 'node:fs';
import { cheminPrive } from './catalogue.mjs';
import { decoder, TAUX, wav } from './signal.mjs';

/** Hasard rejouable : les mêmes montages à chaque lancement. */
let graine = 20261225;
const hasard = () => {
  graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0;
  return graine / 2 ** 32;
};
const secondes = (/** @type {number} */ s) => Math.round(s * TAUX);

/** Filtre du second ordre (formules RBJ), en place. */
function filtrer(/** @type {Float32Array} */ x, /** @type {'haut' | 'bas'} */ genre, /** @type {number} */ hz, q = 0.707) {
  const w = (2 * Math.PI * hz) / TAUX;
  const c = Math.cos(w);
  const a = Math.sin(w) / (2 * q);
  const b1 = genre === 'haut' ? -(1 + c) : 1 - c;
  const b0 = Math.abs(b1) / 2;
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < x.length; i++) {
    const e = x[i] ?? 0;
    const y = (b0 * e + b1 * x1 + b0 * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a);
    [x1, x2, y1, y2] = [e, x1, y, y1];
    x[i] = y;
  }
  return x;
}

/** Un extrait à entrée et sortie adoucies, ramené à une crête de 1. */
function extrait(/** @type {Float32Array} */ prise, /** @type {number} */ debut, /** @type {number} */ fin, entree = 0.003, sortie = 0.05) {
  const x = prise.slice(secondes(debut), secondes(fin));
  const crete = x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
  return x.map((v, i) => (v / crete) * Math.min(1, i / secondes(entree), (x.length - 1 - i) / secondes(sortie)));
}

/** Pose un son dans le montage, à cet instant ; `hauteur` : vitesse de lecture. */
function poser(/** @type {Float32Array} */ sortie, /** @type {Float32Array} */ son, /** @type {number} */ t, gain = 1, hauteur = 1) {
  const debut = secondes(t);
  for (let i = 0; i * hauteur < son.length - 1 && debut + i < sortie.length; i++) {
    const p = i * hauteur;
    const n = Math.floor(p);
    sortie[debut + i] = (sortie[debut + i] ?? 0) + gain * ((son[n] ?? 0) * (1 - p + n) + (son[n + 1] ?? 0) * (p - n));
  }
}

/** Valeur d'une suite d'images clés [[part, valeur], …] ; avant et après : les bouts. */
function cle(/** @type {[number, number][]} */ images, /** @type {number} */ part) {
  const suivante = images.findIndex(([p]) => p >= part);
  if (suivante === 0 || suivante === -1) return (images.at(suivante) ?? [0, 0])[1];
  const [p0, v0] = images[suivante - 1] ?? [0, 0];
  const [p1, v1] = images[suivante] ?? [1, 0];
  return v0 + ((v1 - v0) * (part - p0)) / (p1 - p0);
}

/** Le ronflement d'un transformateur d'enseigne : harmoniques de 100 Hz et souffle de la décharge, à chaque alternance. */
function ronflement(/** @type {number} */ duree) {
  const souffle = filtrer(filtrer(Float32Array.from({ length: secondes(duree) }, () => hasard() * 2 - 1), 'haut', 1800), 'bas', 7500);
  const phases = Array.from({ length: 36 }, () => hasard() * 2 * Math.PI);
  let respire = 1;
  return souffle.map((n, i) => {
    const t = i / TAUX;
    if (i % 2400 === 0) respire += (0.82 + hasard() * 0.36 - respire) * 0.6;
    let h = 0;
    for (let k = 2; k <= 36; k++) h += Math.sin(2 * Math.PI * 100 * k * t + (phases[k - 1] ?? 0)) / k ** 0.75;
    return Math.tanh(respire * (0.22 * h + 2.4 * n * Math.abs(Math.sin(2 * Math.PI * 50 * t)) ** 8));
  });
}

/**
 * Une enseigne de douze lettres. Le ronflement suit la lumière : moitié l'enseigne entière, moitié la dernière lettre
 * entrée en scène, dont les ratés le hachent. Chaque reprise d'une lettre claque ; une sur cinq tinte comme un tube.
 */
function enseigne(/** @type {number} */ duree, /** @type {number} */ depart, /** @type {number} */ ecart, /** @type {(i: number, t: number) => number} */ lumiere, /** @type {(i: number) => number[]} */ reprises) {
  const x = ronflement(duree);
  let gain = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / TAUX;
    let somme = 0;
    for (let l = 0; l < 12; l++) somme += lumiere(l, t);
    const enCours = Math.floor((t - depart) / ecart);
    const vise = 0.55 * (somme / 12) ** 0.7 + (enCours >= 0 && enCours < 12 ? 0.45 * lumiere(enCours, t) : 0.45 * (somme / 12));
    gain += (vise - gain) * 0.006;
    x[i] = (x[i] ?? 0) * 0.7 * gain * Math.min(1, t / 0.04, (duree - t) / 0.5);
  }
  for (let l = 0; l < 12; l++) {
    for (const t of reprises(l)) {
      const tinte = hasard() < 0.2;
      const son = (tinte ? tintements : claquements)[Math.floor(hasard() * (tinte ? tintements : claquements).length)];
      if (son) poser(x, son, t, (tinte ? 0.16 : 0.45) + hasard() * 0.25, 0.8 + hasard() * 0.6);
    }
  }
  return x;
}

/** Écrit un montage dans le dossier privé, crête à -1 dB. */
function ecrire(/** @type {string} */ nom, /** @type {Float32Array} */ x) {
  const crete = x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
  writeFileSync(cheminPrive(`sfx/interface/montage_${nom}.wav`), wav(x.map((v) => (v / crete) * 0.89)));
  console.log(`montage_${nom}.wav : ${(x.length / TAUX).toFixed(2)} s`);
}

// ─── Le rideau ─── `intro-monte` : 2,6 s après 0,15 s, treize lames, chacune monte 0,143 s puis s'arrête 0,057 s.
const MONTEE = { depart: 0.15, duree: 2.6, lame: 0.2, marche: 0.143 };
const porte = decoder(cheminPrive('sfx/atelier/brut_porte-garage.wav'), 0, 14.25);
const rideau = new Float32Array(secondes(3.7));
poser(rideau, extrait(porte, 0.08, 0.6, 0.004, 0.2), 0, 0.8);
const roulement = extrait(porte, 5.55, 5.55 + MONTEE.duree + 0.1, 0.05, 0.12);
let gain = 0;
poser(rideau, roulement.map((v, i) => {
  const t = i / TAUX;
  const vise = (0.5 + (0.5 * t) / MONTEE.duree) * (t % MONTEE.lame < MONTEE.marche ? 1 : 0.3);
  gain += (vise - gain) * 0.004;
  return v * gain;
}), MONTEE.depart, 0.9);
// Chaque lame claque en s'enroulant : la queue du loquet, plus ou moins haute.
const lame = extrait(porte, 0.33, 0.43, 0.002, 0.07);
for (let l = 1; l < 13; l++) poser(rideau, lame, MONTEE.depart + (l - 1) * MONTEE.lame + MONTEE.marche - 0.01, 0.28 + 0.2 * hasard(), 0.9 + 0.35 * hasard());
// La butée : la crête du choc de fermeture tombe quand le rideau arrive en haut.
const butee = extrait(porte, 13.4, 14.2, 0.01, 0.4);
const crete = butee.reduce((m, v, i) => (Math.abs(v) > Math.abs(butee[m] ?? 0) ? i : m), 0) / TAUX;
poser(rideau, butee, MONTEE.depart + MONTEE.duree - crete, 1);
// Une saturation douce remonte le roulement sous la butée, qui l'écraserait.
ecrire('rideau', rideau.map((v) => Math.tanh(2.8 * v)));

// ─── Les néons ───
const tubes = filtrer(decoder(cheminPrive('sfx/atelier/brut_neon-allumage.wav'), 0, 26.4), 'haut', 900);
const claquements = [[2.03, 2.13], [2.7, 2.78], [6.52, 6.62], [7.34, 7.44]].map(([a, b]) => extrait(tubes, a ?? 0, b ?? 0, 0.002, 0.06));
const tintements = [[5.2, 5.42], [5.52, 5.8]].map(([a, b]) => extrait(tubes, a ?? 0, b ?? 0, 0.002, 0.1));
// `intro-meurt` : 0,62 s par lettre, 0,19 s d'écart ; la première tient encore (`intro-tient`, 3,6 s).
const [MEURT_DEPART, MEURT_ECART] = [0.3, 0.19];
/** @type {[number, number][]} */
const MEURT = [[0, 1], [0.14, 0.15], [0.26, 1], [0.4, 0.15], [0.58, 1], [0.72, 0.05], [0.8, 0.6], [1, 0]];
/** @type {[number, number][]} */
const TIENT = [[0, 1], [0.2, 1], [0.25, 0.2], [0.3, 1], [0.52, 0.2], [0.56, 0.7], [0.64, 0.35], [0.8, 0.12], [0.84, 0.35], [1, 0.45]];
const debutMeurt = (/** @type {number} */ l) => MEURT_DEPART + l * MEURT_ECART;
ecrire('neon-meurt', enseigne(4, MEURT_DEPART, MEURT_ECART, (l, t) => (l === 0 ? cle(TIENT, t / 3.6) : cle(MEURT, (t - debutMeurt(l)) / 0.62)), (l) => (l === 0 ? [1.08, 2.02, 3.02] : [0.26, 0.58, 0.8].map((p) => debutMeurt(l) + p * 0.62))));
// `neon-prend` sur le titre : 0,42 s par lettre, 0,115 s d'écart, puis l'enseigne entière ronronne et se tait.
const [PREND_DEPART, PREND_ECART] = [0.2, 0.115];
/** @type {[number, number][]} */
const PREND = [[0, 0], [0.12, 0.85], [0.22, 0], [0.34, 0.85], [0.44, 0], [0.5, 0.3], [0.62, 0.3], [1, 1]];
const debutPrend = (/** @type {number} */ l) => PREND_DEPART + l * PREND_ECART;
ecrire('neon-prend', enseigne(3.2, PREND_DEPART, PREND_ECART, (l, t) => cle(PREND, (t - debutPrend(l)) / 0.42) * Math.max(0, Math.min(1, (3.2 - t) / 1.2)), (l) => [0.12, 0.34, 0.62].map((p) => debutPrend(l) + p * 0.42)));
