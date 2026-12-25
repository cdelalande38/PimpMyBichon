// Éclairage fixe des murs peints. Un texel décrit la lumière renvoyée (RVB)
// et l'atténuation du matériau (A). Les coordonnées sont en mètres, dans le
// sens des UV du mur. Aucune lecture du tampon de rendu ni passe par image.
import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three';
import type { Ambiance } from '../../data/ambiances.ts';
import { colorOf, SPOT_SLOTS, type GarageLayout, type Vec3 } from '../../data/garage.ts';
import type { Box } from './cut.ts';

type Mur = '+z' | '-x';

const saturation = (x: number) => Math.min(1, Math.max(0, x));

// Panneaux peints, joints biseautés et plinthe. La lumière rasante révèle le
// grain. Le bruit est stable, y compris si le contexte WebGL est recréé.
function finition(x: number, y: number, largeur: number, hauteur: number, grain: number): number {
  const u = x % 1.5;
  const v = y % 0.96;
  const joint = Math.min(u, 1.5 - u, v, 0.96 - v);
  const bord = Math.min(x, largeur - x, y, hauteur - y);
  const coin = 0.37 + 0.63 * saturation(bord * 3.6);
  const pied = y < 0.105 ? 0.19 : y < 0.13 ? 0.91 : 0.78;
  const chanfrein = joint < 0.01 ? 0.48 : Math.min(u, v) < 0.025 ? 1.12 : 1;
  return saturation(coin * pied * chanfrein * (0.945 + 0.11 * grain));
}

/** Atténuation des contacts. On parcourt seulement le rectangle dilaté de
 * chaque meuble proche, jamais tous les meubles pour chaque texel. */
function ombres(pixels: Uint8Array, colonnes: number, lignes: number, mur: Mur, layout: GarageLayout, meubles: readonly Box[]) {
  const { width, depth, height } = layout.room;
  const axe = mur === '+z' ? 0 : 2;
  const largeur = axe === 0 ? width : depth;
  const sx = colonnes / largeur,
    sy = lignes / height;
  const masque = new Uint8Array(colonnes * lignes);
  for (const { min, max } of meubles) {
    const ecart = Math.max(0, mur === '+z' ? min[2] + depth / 2 : width / 2 - max[0]);
    if (ecart >= 0.46) continue;
    const sortie = mur === '+z' ? max[2] - min[2] : max[0] - min[0];
    const rayon = 0.09 + Math.min(0.36, sortie * 0.62 + ecart * 0.3);
    const force = (1 - ecart / 0.46) * 0.61;
    const gauche = min[axe] + largeur / 2,
      droite = max[axe] + largeur / 2;
    const bas = min[1] - Math.min(0.13, sortie * 0.16),
      haut = max[1];
    const debut = Math.max(0, Math.floor((gauche - rayon) * sx));
    const fin = Math.min(colonnes, Math.ceil((droite + rayon) * sx));
    for (let j = Math.max(0, Math.floor((bas - rayon) * sy)); j < Math.min(lignes, (haut + rayon) * sy); j++) {
      const y = (j + 0.5) / sy;
      const dy = Math.max(0, bas - y, y - haut);
      for (let i = debut; i < fin; i++) {
        const x = (i + 0.5) / sx;
        const dx = Math.max(0, gauche - x, x - droite);
        const t = saturation(1 - Math.sqrt(dx * dx + dy * dy) / rayon);
        const k = j * colonnes + i;
        masque[k] = Math.max(masque[k] ?? 0, Math.round(255 * force * t * t));
      }
    }
  }
  let graine = 3791;
  for (let j = 0; j < lignes; j++)
    for (let i = 0; i < colonnes; i++) {
      graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0;
      const k = j * colonnes + i;
      const mat = finition((i + 0.5) / sx, (j + 0.5) / sy, largeur, height, graine / 4294967296);
      pixels[k * 4 + 3] = Math.round((255 - (masque[k] ?? 0)) * mat);
    }
}

/** Une seule texture par mur. Les changements de palette réutilisent le
 * relief et les ombres. Les retombées et les spots suivent le plan du garage. */
export function eclairageMur(mur: Mur, layout: GarageLayout, meubles: readonly Box[]) {
  const fond = mur === '+z';
  const largeur = fond ? layout.room.width : layout.room.depth;
  const colonnes = fond ? 512 : 400;
  const lignes = 192;
  const pixels = new Uint8Array(colonnes * lignes * 4);
  ombres(pixels, colonnes, lignes, mur, layout, meubles);
  const texture = new DataTexture(pixels, colonnes, lignes);
  texture.name = fond ? 'lumiere_fond' : 'lumiere_droite';
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  const abscisse = (p: Vec3) => (fond ? p[0] : p[2]) + largeur / 2;
  let precedent: Ambiance | undefined;

  function update(ambiance: Ambiance) {
    if (precedent === ambiance) return;
    precedent = ambiance;
    // Le centre d'une tache lumineuse descend depuis la source ; son
    // ouverture augmente avec la distance, son intensité décroît.
    const sources = layout.halos
      .filter((h) => h.facing === mur && !h.probeOnly)
      .map((h) => ({
        x: abscisse(h.at),
        y: h.at[1],
        w: h.size[0] * 0.5,
        h: h.size[1] * 0.5,
        spot: false,
        rgb: new Color(colorOf(ambiance, h.color)).multiplyScalar(h.gain * ambiance.haloGain * 0.62),
      }));
    for (const spot of layout.spots) {
      if (spot.wallHalo !== mur) continue;
      const [w, h] = layout.spotHalo.size;
      const rang = SPOT_SLOTS.indexOf(spot.color);
      const coeur = new Color(ambiance.spotCores[rang] ?? ambiance.accent);
      const gain = (ambiance.spotHaloGain[rang] ?? 1) * ambiance.haloGain * layout.spotHalo.gain;
      sources.push({
        x: abscisse(spot.at),
        y: spot.at[1],
        w: fond ? w : 1.12,
        h: fond ? h : 1.95,
        spot: true,
        rgb: new Color(colorOf(ambiance, spot.color)).lerp(coeur, 0.22).multiplyScalar(gain * (fond ? 1.28 : 0.55)),
      });
    }
    const bande = layout.strips.find((b) => b.facing === mur);
    const led = new Color(bande ? colorOf(ambiance, bande.color) : 0).multiplyScalar(ambiance.stripGain * 0.135);
    const ligne = new Float32Array(colonnes * 3);
    for (let j = 0; j < lignes; j++) {
      const y = ((j + 0.5) * layout.room.height) / lignes;
      ligne.fill(0);
      for (const source of sources) {
        const dy = (source.y - y) / source.h;
        if (source.spot ? dy < 0 || dy > 2.2 : Math.abs(dy) > 1) continue;
        const rayon = source.w * (source.spot ? 0.16 + 0.75 * dy : 1);
        const gain = source.spot ? Math.min(1, dy * 12 + 0.18) / (1 + dy * dy * 8) ** 1.5 : 1;
        const debut = Math.max(0, Math.floor(((source.x - rayon) * colonnes) / largeur));
        const fin = Math.min(colonnes, Math.ceil(((source.x + rayon) * colonnes) / largeur));
        for (let i = debut; i < fin; i++) {
          const dx = (((i + 0.5) * largeur) / colonnes - source.x) / rayon;
          const poids = gain * Math.max(0, 1 - dx * dx - (source.spot ? 0 : dy * dy)) ** 3;
          const p = i * 3;
          ligne[p] = (ligne[p] ?? 0) + source.rgb.r * poids;
          ligne[p + 1] = (ligne[p + 1] ?? 0) + source.rgb.g * poids;
          ligne[p + 2] = (ligne[p + 2] ?? 0) + source.rgb.b * poids;
        }
      }
      const lueur = bande ? Math.exp(-Math.abs(bande.from[1] - y) * 8) : 0;
      for (let i = 0; i < colonnes; i++) {
        const k = (j * colonnes + i) * 4;
        // Codage racine pour conserver les dégradés sombres en huit bits.
        const facteur = (pixels[k + 3] ?? 0) / (255 * 4);
        pixels[k] = Math.round(255 * Math.sqrt(Math.min(1, ((ligne[i * 3] ?? 0) + led.r * lueur) * facteur)));
        pixels[k + 1] = Math.round(255 * Math.sqrt(Math.min(1, ((ligne[i * 3 + 1] ?? 0) + led.g * lueur) * facteur)));
        pixels[k + 2] = Math.round(255 * Math.sqrt(Math.min(1, ((ligne[i * 3 + 2] ?? 0) + led.b * lueur) * facteur)));
      }
    }
    texture.needsUpdate = true;
  }
  return { texture, update };
}
