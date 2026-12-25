// Arbres et mobilier d'une ville du sud : pin parasol, cyprès, terrasse de café à parasols et guirlande, fontaine
// à vasque éclairée. Une géométrie par nature, posée en instances par le décor ; la carte choisit
// (route.json, instances), aucune ville n'est nommée ici.
import { BoxGeometry, type BufferGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, PlaneGeometry } from 'three';
import { bois, fondre, teinter } from './mobilier.ts';

/** Pin parasol, 15 m : long fût nu un peu penché, charpentières en éventail, houppier plat en ombrelle (UV de 0 à 1). */
export function pinGeometry(): BufferGeometry {
  const penche = (g: BufferGeometry) => g.rotateZ(-0.05);
  const parts = [bois(penche(new CylinderGeometry(0.17, 0.36, 11.2, 6, 1, true).translate(0, 5.1, 0)), 0.85)];
  for (let k = 0; k < 4; k += 1) {
    const a = k * 1.62 + 0.3;
    parts.push(bois(new CylinderGeometry(0.05, 0.13, 4.6, 4, 1, true).translate(0, 2.3, 0).rotateZ(-0.86).translate(0.5, 10, 0).rotateY(a), 0.85));
  }
  // Tranches debout en demi-lune aplatie, puis deux nappes couchées : l'ombrelle se lit de côté comme d'en dessous.
  for (let k = 0; k < 4; k += 1) parts.push(bois(new CircleGeometry(5.6, 8).scale(1, 0.32, 1).translate(0.5, 13.1 + (k % 2) * 0.25, 0).rotateY((k * Math.PI) / 4 + 0.2), false));
  parts.push(bois(new CircleGeometry(5.3, 9).rotateX(-Math.PI / 2 + 0.05).translate(0.5, 12.7, 0), false));
  parts.push(bois(new CircleGeometry(4.2, 8).rotateX(-Math.PI / 2 - 0.07).translate(0.4, 13.9, 0.2), false));
  for (let k = 0; k < 5; k += 1) {
    const a = k * 1.257;
    parts.push(bois(new PlaneGeometry(4.4, 2.7).rotateX(-1.05).rotateY(-a + Math.PI / 2).translate(0.5 + Math.cos(a) * 3.5, 12.75, Math.sin(a) * 3.5), false));
  }
  return fondre(parts);
}

/** Cyprès, 13 m : une flamme étroite, feuillue presque jusqu'au pied (UV de 0 à 1). */
export function cypresGeometry(): BufferGeometry {
  const parts = [bois(new CylinderGeometry(0.1, 0.16, 2.4, 5, 1, true).translate(0, 0.9, 0), 0.85)];
  for (let k = 0; k < 3; k += 1)
    for (const [y, l, h] of [[4.1, 1.05, 3.9], [8.3, 0.85, 4.5]] as const) parts.push(bois(new CircleGeometry(1, 8).scale(l, h, 1).translate(0, y, 0).rotateY((k * Math.PI) / 3 + 0.2), false));
  return fondre(parts);
}

/**
 * Terrasse de café, 7 m de façade (x) sur 3,2 m, côté rue vers +Z : deux parasols écrus, quatre tables nappées et
 * leurs photophores, chaises, jardinières, guirlande d'ampoules entre deux mâts.
 */
export function terrasseGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    parts.push(teinter(new CylinderGeometry(0.03, 0.04, 2.6, 4, 1, true).translate(s * 1.75, 1.3, -0.2), '#5a4230'));
    // Dessous éclairé par les photophores, dessus mat.
    parts.push(teinter(new ConeGeometry(1.75, 0.62, 4, 1, true, Math.PI / 4).translate(s * 1.75, 2.62, -0.2), '#d8c39a', -0.16));
    parts.push(teinter(new BoxGeometry(1.1, 0.42, 0.34).translate(s * 2.75, 0.21, 1.42), '#7a3f26'));
    parts.push(teinter(new BoxGeometry(1.02, 0.34, 0.28).translate(s * 2.75, 0.56, 1.42), '#35502c'));
    parts.push(teinter(new CylinderGeometry(0.03, 0.03, 3.1, 4, 1, true).translate(s * 3.4, 1.55, 1.42), '#2a2622'));
    for (const d of [-0.9, 0.9]) {
      const [x, z] = [s * 1.75 + d, -0.2 + d * 0.35];
      parts.push(teinter(new CylinderGeometry(0.42, 0.42, 0.05, 7).translate(x, 0.74, z), '#c9b9a0', -0.12));
      parts.push(teinter(new CylinderGeometry(0.4, 0.34, 0.3, 7, 1, true).translate(x, 0.58, z), '#8f2f22', -0.06));
      parts.push(teinter(new CylinderGeometry(0.04, 0.04, 0.12, 4, 1, true).translate(x, 0.83, z), '#ffb45c', -1.3));
      for (const c of [-1, 1]) {
        parts.push(teinter(new BoxGeometry(0.4, 0.05, 0.4).translate(x + c * 0.62, 0.45, z), '#4a3524'));
        parts.push(teinter(new BoxGeometry(0.05, 0.5, 0.4).translate(x + c * 0.82, 0.68, z), '#4a3524'));
      }
    }
  }
  // Guirlande : le fil pend entre les mâts.
  for (let k = 0; k <= 10; k += 1) {
    const t = k / 5 - 1;
    parts.push(teinter(new BoxGeometry(0.09, 0.11, 0.09).translate(t * 3.4, 2.72 + 0.34 * t * t, 1.42), '#ffc06a', -1.6));
  }
  return fondre(parts);
}

/** Fontaine ronde de place, 4 m : marche, bassin de pierre, eau éclairée par en dessous, vasque haute et ses jets. */
export function fontaineGeometry(): BufferGeometry {
  const pierre = '#b9ab90';
  return fondre([
    teinter(new CylinderGeometry(2.5, 2.6, 0.18, 14).translate(0, 0.09, 0), '#97897a'),
    teinter(new CylinderGeometry(2.05, 1.9, 0.72, 14, 1, true).translate(0, 0.52, 0), pierre, -0.08),
    teinter(new CylinderGeometry(1.75, 1.75, 0.02, 14).translate(0, 0.74, 0), '#86c7d6', -0.5),
    teinter(new CylinderGeometry(0.26, 0.42, 1.5, 8, 1, true).translate(0, 1.3, 0), pierre, -0.28),
    teinter(new CylinderGeometry(1.05, 0.3, 0.36, 12).translate(0, 2.16, 0), pierre, -0.3),
    // Filets d'eau tout autour de la vasque.
    ...Array.from({ length: 12 }, (_, k) => teinter(new PlaneGeometry(0.13, 1.5).translate(0, 1.5, 1.02).rotateY((k * Math.PI) / 6), '#bfe3ea', -0.34)),
    teinter(new CylinderGeometry(0.1, 0.2, 0.7, 6, 1, true).translate(0, 2.68, 0), pierre, -0.3),
    teinter(new ConeGeometry(0.34, 0.9, 7, 1, true).translate(0, 3.3, 0), '#c5e6ea', -0.4),
  ]);
}
