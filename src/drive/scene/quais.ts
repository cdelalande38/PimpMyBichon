// Mobilier des quais d'une ville de pierre : platanes, réverbères à lanterne ou à globes, étals des bouquinistes.
// Une géométrie par nature, posée en instances par le décor ; la carte choisit ses modèles
// (route.json, « modeles »), aucune ville n'est nommée ici.
import { BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, PlaneGeometry, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { emitAttribute } from './materiaux.ts';

/** Lumière d'un réverbère à lanterne : au milieu du verre, sans crosse. */
export const LANTERNE = { height: 4.9, reach: 0 };

function fondre(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts) as BufferGeometry;
  for (const p of parts) p.dispose();
  return g;
}

/**
 * Platane d'alignement, 12 m : fût clair et tacheté (`pmbTrunk` à 0,75), trois charpentières en V,
 * houppier en boule de touffes (UV de 0 à 1 : la matière y découpe le feuillage).
 */
export function plataneGeometry(detail: boolean): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const poser = (g: BufferGeometry, bois: number) => {
    g.setAttribute('pmbTrunk', new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(bois), 1));
    parts.push(g);
  };
  poser(new CylinderGeometry(0.17, 0.29, 5.4, 6, 1, true).translate(0, 1.9, 0), 0.75);
  for (let k = 0; k < 3; k += 1) {
    poser(new CircleGeometry(3.7, 6, k).scale(1, 1.12, 1).translate(0, 8, 0).rotateY((k * Math.PI) / 3 + 0.2), 0);
    if (!detail) continue;
    const a = k * 2.1 + 0.4;
    poser(new CylinderGeometry(0.06, 0.14, 3.8, 4, 1, true).translate(0, 1.9, 0).rotateZ(-0.5).translate(0, 4.3, 0).rotateY(a), 0.75);
  }
  if (detail) {
    for (let k = 0; k < 6; k += 1) {
      const [a, y, r] = [k * 2.4 + 0.3, 5.6 + k * 0.92, 2.5 - Math.abs(k - 2) * 0.42];
      poser(new PlaneGeometry(4.3, 3.7).rotateX(k % 2 ? -0.7 : 0.55).rotateY(k * 1.3).translate(Math.cos(a) * r, y, Math.sin(a) * r), 0);
    }
  }
  return fondre(parts);
}

/** Réverbère : socle, fût de fonte, lanterne à quatre vitres (elles brillent), chapeau. */
export function lanterneGeometry(): BufferGeometry {
  const quart = Math.PI / 4;
  const parts = [
    new CylinderGeometry(0.15, 0.24, 0.95, 6, 1, true).translate(0, 0.47, 0),
    new CylinderGeometry(0.055, 0.1, 3.7, 6, 1, true).translate(0, 2.75, 0),
    new CylinderGeometry(0.19, 0.06, 0.12, 4, 1, true, quart).translate(0, 4.56, 0),
    new CylinderGeometry(0.4, 0.24, 0.62, 4, 1, true, quart).translate(0, LANTERNE.height + 0.02, 0),
    new CylinderGeometry(0.07, 0.46, 0.3, 4, 1, true, quart).translate(0, 5.36, 0),
    new CylinderGeometry(0.02, 0.05, 0.24, 4, 1, true).translate(0, 5.63, 0),
  ];
  parts.forEach((p, i) => {
    const n = p.getAttribute('position').count;
    p.setAttribute('pmbEmit', new BufferAttribute(new Float32Array(n).fill(i === 3 ? 0.42 : 0), 1));
  });
  return fondre(parts);
}

/** Candélabre : socle, fût, deux bras et trois globes laiteux (ils brillent), même hauteur de lumière que la lanterne. */
export function globesGeometry(): BufferGeometry {
  const globe = (x: number, y: number) => new SphereGeometry(0.23, 7, 4).translate(x, y, 0);
  const fonte = [
    new CylinderGeometry(0.17, 0.28, 0.95, 6, 1, true).translate(0, 0.47, 0),
    new CylinderGeometry(0.055, 0.11, 4.1, 6, 1, true).translate(0, 2.95, 0),
    new BoxGeometry(1.15, 0.07, 0.07).translate(0, 4.4, 0),
  ];
  const parts = [...fonte, globe(0, LANTERNE.height + 0.28), globe(-0.55, LANTERNE.height - 0.24), globe(0.55, LANTERNE.height - 0.24)];
  parts.forEach((p, i) => {
    const n = p.getAttribute('position').count;
    p.setAttribute('pmbEmit', new BufferAttribute(new Float32Array(n).fill(i < fonte.length ? 0 : 0.42), 1));
    // Le verre reste laiteux le jour, lampe éteinte.
    p.setAttribute('color', new BufferAttribute(new Float32Array(n * 3).fill(i < fonte.length ? 0.07 : 0.95), 3));
  });
  return fondre(parts);
}

const VERT = new Color('#1c3f2d');
const LIVRES = ['#a8412f', '#d9c9a0', '#2f5a86', '#7d2f46', '#c98a2b', '#4d7a5a', '#e0d8c8', '#5b3f78'].map((c) => new Color(c));

/**
 * Étal de bouquiniste, 8,6 m de parapet (x), côté rue vers +Z : quatre boîtes vertes, deux ouvertes,
 * leur couvercle relevé tapissé de gravures, les livres en rang, une guirlande sous le couvercle.
 */
export function etalGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  /** emit < 0 : éclairé de sa propre teinte ; > 0 : ampoules. */
  const poser = (g: BufferGeometry, teinte: Color, emit = 0) => {
    const n = g.getAttribute('position').count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) teinte.toArray(c, i * 3);
    g.setAttribute('color', new BufferAttribute(c, 3));
    const e = emitAttribute(n, n);
    if (emit) (e.array as Float32Array).fill(emit);
    g.setAttribute('pmbEmit', e);
    parts.push(g);
  };
  for (let b = 0; b < 4; b += 1) {
    const x = (b - 1.5) * 2.15;
    poser(new BoxGeometry(2, 0.36, 0.76).translate(x, 0.18, 0), VERT);
    if (b % 3 === 0) {
      poser(new PlaneGeometry(2.04, 0.84).rotateX(-1.32).translate(x, 0.45, 0), VERT);
      continue;
    }
    // Couvercle relevé côté fleuve, et ses gravures.
    poser(new BoxGeometry(2, 0.72, 0.04).translate(0, 0.36, 0).rotateX(-0.22).translate(x, 0.36, -0.36), VERT);
    for (let k = 0; k < 4; k += 1)
      poser(new PlaneGeometry(0.34, 0.44).translate((k - 1.5) * 0.46, 0.36, 0.03).rotateX(-0.22).translate(x, 0.36, -0.36), LIVRES[(b * 3 + k * 5 + 1) % 8] as Color, -0.42);
    poser(new BoxGeometry(1.9, 0.035, 0.035).translate(0, 0.71, 0.05).rotateX(-0.22).translate(x, 0.36, -0.36), LIVRES[6] as Color, 0.3);
    for (let k = 0; k < 7; k += 1) {
      const h = 0.13 + ((k * 7 + b) % 4) * 0.03;
      poser(new BoxGeometry(0.24, h, 0.3).translate(x + (k - 3) * 0.265, 0.36 + h / 2, 0.12), LIVRES[(b + k * 3) % 8] as Color, -0.3);
    }
  }
  return fondre(parts);
}
