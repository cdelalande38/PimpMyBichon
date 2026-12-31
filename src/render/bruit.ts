// Tuile de bruit partagée par la fumée des pneus (src/drive/scene/fumee.ts) et les flammes d'échappement
// (src/scene/vehicle/flammes.ts). Les pixels sont calculés une fois ; chaque utilisateur a sa texture, qu'il libère
// avec sa scène (une texture commune retiendrait le moteur de rendu de l'écran quitté).

import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

/** Côté de la tuile de bruit (pixels). */
const TUILE = 128;

let pixelsDuBruit: Uint8Array<ArrayBuffer> | null = null;

/** Bruit à quatre octaves qui se raccorde d'un bord à l'autre : hauteur, puis sa pente (x, y). */
function calculer(): Uint8Array<ArrayBuffer> {
  const n = TUILE;
  const h = new Float32Array(n * n);
  let graine = 7;
  for (let cases = 5, force = 0.5; cases <= 40; cases *= 2, force /= 2) {
    const grille = new Float32Array(cases * cases);
    for (let i = 0; i < grille.length; i += 1) grille[i] = (graine = (graine * 16807) % 2147483647) / 2147483647;
    const lire = (x: number, y: number) => grille[(y % cases) * cases + (x % cases)] ?? 0;
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        const u = (x * cases) / n;
        const v = (y * cases) / n;
        const i = Math.floor(u);
        const j = Math.floor(v);
        const f = (u - i) ** 2 * (3 - 2 * (u - i));
        const g = (v - j) ** 2 * (3 - 2 * (v - j));
        const haut = lire(i, j) * (1 - f) + lire(i + 1, j) * f;
        const bas = lire(i, j + 1) * (1 - f) + lire(i + 1, j + 1) * f;
        h[y * n + x] = (h[y * n + x] ?? 0) + (haut * (1 - g) + bas * g) * force * 1.07;
      }
    }
  }
  const pixels = new Uint8Array(n * n * 4);
  const octet = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const a = (dx: number, dy: number) => h[((y + dy + n) % n) * n + ((x + dx + n) % n)] ?? 0;
      pixels.set([octet((a(0, 0) - 0.5) * 1.7 + 0.5), octet(0.5 + (a(-2, 0) - a(2, 0)) * 2.4), octet(0.5 + (a(0, -2) - a(0, 2)) * 2.4), 255], (y * n + x) * 4);
    }
  }
  return pixels;
}

export function tuileDeBruit(): DataTexture {
  pixelsDuBruit ??= calculer();
  const texture = new DataTexture(pixelsDuBruit, TUILE, TUILE);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

