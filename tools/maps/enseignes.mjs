// @ts-check
// Atlas des mots d'enseigne (assets-src/maps/enseignes/<jeu>.json et .webp) : chaque mot debout (une case par
// signe, de haut en bas) et couché. L'image est un champ de distance en gris (128 : le bord du trait), nette de
// près, et le nuanceur en tire aussi le halo des tubes. Elle est versionnée : la fabrication des cartes la copie,
// sans avoir besoin de la police. Pour la redessiner (poste avec Noto Sans CJK) :
//   node tools/maps/enseignes.mjs asie

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

export const DOSSIER_ENSEIGNES = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets-src', 'maps', 'enseignes');

/** Portée du champ de distance de part et d'autre du trait, en pixels. */
const PORTEE = 14;

/**
 * @typedef {{ t: string, genre: string, debout?: boolean, couche?: boolean }} Mot
 * @typedef {{ police: string, cellule: number, colonnes: number, rangees: number, mots: Mot[] }} Jeu
 * @typedef {{ t: string, genre: string, debout: boolean, x: number, y: number, l: number, h: number }} Case en cases de l'atlas, y vers le bas
 */

/** Signes d'un mot : les chiffres qui se suivent tiennent dans une case. @param {string} t */
const signes = (t) => t.match(/\d+|./gu) ?? [];
const latin = (/** @type {string} */ t) => /^[A-Z0-9]+$/.test(t);

/**
 * Place de chaque mot, les plus grands d'abord, dans la première place libre.
 * @param {Jeu} jeu @returns {Case[]}
 */
export function rangerMots(jeu) {
  /** @type {Case[]} */
  const cases = [];
  for (const m of jeu.mots) {
    const n = signes(m.t).length;
    if (m.debout !== false) cases.push({ t: m.t, genre: m.genre, debout: true, x: 0, y: 0, l: 1, h: n });
    // Un signe seul est le même debout et couché.
    if (m.couche !== false && (n > 1 || latin(m.t))) cases.push({ t: m.t, genre: m.genre, debout: false, x: 0, y: 0, l: latin(m.t) ? (m.t.length < 3 ? 1 : Math.ceil(m.t.length * 0.6)) : n, h: 1 });
  }
  cases.sort((a, b) => b.l * b.h - a.l * a.h || b.h - a.h);
  const pris = new Set();
  for (const c of cases) {
    let pose = false;
    for (let y = 0; y + c.h <= jeu.rangees && !pose; y += 1)
      for (let x = 0; x + c.l <= jeu.colonnes && !pose; x += 1) {
        const k = Array.from({ length: c.l * c.h }, (_, i) => `${x + (i % c.l)}|${y + Math.floor(i / c.l)}`);
        if (k.some((q) => pris.has(q))) continue;
        for (const q of k) pris.add(q);
        [c.x, c.y, pose] = [x, y, true];
      }
    if (!pose) throw new Error(`enseignes : plus de place dans l'atlas pour « ${c.t} »`);
  }
  return cases;
}

/** @param {string} nom @returns {Jeu} */
export const lireJeu = (nom) => JSON.parse(readFileSync(join(DOSSIER_ENSEIGNES, `${nom}.json`), 'utf8'));

/** Distance au premier pixel « vrai », bornée à PORTEE (balayage direct). @param {Uint8Array} m @param {number} w @param {number} h */
function distances(m, w, h) {
  const d = new Float32Array(w * h).fill(PORTEE * PORTEE);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      if (!m[y * w + x]) continue;
      // Seuls les pixels du bord comptent.
      if (x > 0 && x < w - 1 && y > 0 && y < h - 1 && m[y * w + x - 1] && m[y * w + x + 1] && m[(y - 1) * w + x] && m[(y + 1) * w + x]) {
        d[y * w + x] = 0;
        continue;
      }
      for (let v = Math.max(0, y - PORTEE); v <= Math.min(h - 1, y + PORTEE); v += 1)
        for (let u = Math.max(0, x - PORTEE); u <= Math.min(w - 1, x + PORTEE); u += 1) {
          const q = (u - x) ** 2 + (v - y) ** 2;
          if (q < (d[v * w + u] ?? 0)) d[v * w + u] = q;
        }
    }
  return d.map(Math.sqrt);
}

/** @param {string} nom */
async function dessiner(nom) {
  const jeu = lireJeu(nom);
  const C = jeu.cellule;
  const [w, h] = [jeu.colonnes * C, jeu.rangees * C];
  const T = Math.round(C * 0.84);
  const texte = rangerMots(jeu).flatMap((c) => {
    if (latin(c.t)) return [`<text x="${(c.x + c.l / 2) * C}" y="${(c.y + 0.5) * C + T * 0.36}" font-size="${Math.min(T, (c.l * C * 0.92) / (c.t.length * 0.64)).toFixed(1)}" text-anchor="middle">${c.t}</text>`];
    return signes(c.t).map((s, k) => {
      const [x, y] = [(c.x + (c.debout ? 0 : k) + 0.5) * C, (c.y + (c.debout ? k : 0) + 0.5) * C];
      const tourne = c.debout && s === 'ー' ? ` transform="rotate(90 ${x} ${y}) translate(0 ${-T * 0.02})"` : '';
      return `<text x="${x}" y="${y + T * 0.38}" font-size="${s.length > 1 ? T * 0.86 : T}" text-anchor="middle"${tourne}>${s}</text>`;
    });
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#000"/><g fill="#fff" font-family="Noto Sans CJK JP" font-weight="700">${texte.join('')}</g></svg>`;
  const gris = await sharp(Buffer.from(svg)).greyscale().raw().toBuffer();
  const plein = Uint8Array.from({ length: w * h }, (_, i) => ((gris[i] ?? 0) > 127 ? 1 : 0));
  const dehors = distances(plein, w, h);
  const dedans = distances(plein.map((v) => 1 - v), w, h);
  const champ = Uint8Array.from({ length: w * h }, (_, i) => Math.round(127.5 + (127.5 * ((dedans[i] ?? 0) - (dehors[i] ?? 0))) / PORTEE));
  const bytes = await sharp(champ, { raw: { width: w, height: h, channels: 1 } }).webp({ quality: 88, effort: 6 }).toBuffer();
  writeFileSync(join(DOSSIER_ENSEIGNES, `${nom}.webp`), bytes);
  console.log(`enseignes ${nom} : ${w} × ${h}, ${(bytes.length / 1024).toFixed(0)} Kio`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await dessiner(process.argv[2] ?? 'asie');
