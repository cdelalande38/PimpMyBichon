// Mobilier et végétation des routes d'ailleurs : cèdre, yucca, cactus, roche, miroir rond d'épingle, distributeur
// de boissons, lanterne de pierre. Une géométrie par nature, posée en instances par le décor ; la carte choisit
// (route.json, « modeles » et instances), aucun pays n'est nommé ici. Teintes portées par les sommets.
import { BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, PlaneGeometry, TorusGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { emitAttribute } from './materiaux.ts';

export function fondre(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts) as BufferGeometry;
  for (const p of parts) p.dispose();
  return g;
}

/** Une pièce teintée ; `emit` négatif : éclairée de sa propre teinte (materiaux.ts, pmbEmit). */
export function teinter(g: BufferGeometry, teinte: string | ((i: number) => Color), emit = 0): BufferGeometry {
  const piece = g.index ? g.toNonIndexed() : g;
  if (piece !== g) g.dispose();
  const n = piece.getAttribute('position').count;
  const couleurs = new Float32Array(n * 3);
  const unie = typeof teinte === 'string' ? new Color(teinte) : null;
  for (let i = 0; i < n; i += 1) (unie ?? (teinte as (i: number) => Color)(i)).toArray(couleurs, i * 3);
  piece.setAttribute('color', new BufferAttribute(couleurs, 3));
  const e = emitAttribute(n, n);
  if (emit) (e.array as Float32Array).fill(emit);
  piece.setAttribute('pmbEmit', e);
  return piece;
}

/** Feuillage ou bois d'un arbre (attribut `pmbTrunk` : 1 pour l'écorce ; peinte de nuit comme de jour, 0,75 celle, claire, d'un platane ou d'un eucalyptus, 0,85 celle, rousse, d'un pin). */
export function bois(g: BufferGeometry, tronc: boolean | 0.75 | 0.85): BufferGeometry {
  g.setAttribute('pmbTrunk', new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(Number(tronc)), 1));
  return g;
}

/** Cèdre de montagne, 15 m : long fût nu, houppier étroit en fuseau (UV de 2 à 3, le conifère de la matière). */
export function cedreGeometry(): BufferGeometry {
  const parts = [bois(new CylinderGeometry(0.13, 0.27, 6.4, 5, 1, true).translate(0, 2.6, 0), true)];
  for (let k = 0; k < 3; k += 1) {
    const face = new PlaneGeometry(4.4, 12.2).translate(0, 9.3, 0).rotateY((k * Math.PI) / 3 + 0.3);
    const uv = face.getAttribute('uv');
    const pos = face.getAttribute('position');
    for (let j = 0; j < uv.count; j += 1) {
      const pointe = 1 - 0.92 * uv.getY(j);
      pos.setX(j, pos.getX(j) * pointe);
      pos.setZ(j, pos.getZ(j) * pointe);
      uv.setX(j, 2.5 + (uv.getX(j) - 0.5) * pointe);
    }
    parts.push(bois(face, false));
  }
  return fondre(parts);
}

/** Yucca : tronc fourchu, une boule de lames raides au bout de chaque branche (UV de 4 à 5, le long de la lame). */
export function yuccaGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const pos: number[] = [];
  const uv: number[] = [];
  const branches = [[0, 0, 2.5, 0], [0.5, 0.52, 1.35, 0.4], [-0.46, 0.5, 1.15, 2.5]] as const;
  for (const [penche, base, longueur, tour] of branches) {
    const tige = new CylinderGeometry(0.1, 0.15, longueur, 5, 1, true).translate(0, longueur / 2, 0).rotateZ(-penche * 1.5).translate(0, base * 2, 0).rotateY(tour);
    parts.push(bois(tige.toNonIndexed(), true));
    tige.dispose();
    const cx = Math.sin(penche * 1.5) * longueur;
    const [x, y, z] = [cx * Math.cos(tour), base * 2 + Math.cos(penche * 1.5) * longueur, -cx * Math.sin(tour)];
    for (let k = 0; k < 17; k += 1) {
      // Spirale de tournesol sur les deux tiers d'une sphère : les vieilles lames retombent.
      const h = 1 - (k / 16) * 1.35;
      const r = Math.sqrt(Math.max(0, 1 - h * h));
      const a = k * 2.4 + tour;
      const [dx, dy, dz] = [Math.cos(a) * r, h, Math.sin(a) * r];
      const l = 0.78 + 0.16 * (k % 3);
      const [lx, lz] = [-Math.sin(a) * 0.075, Math.cos(a) * 0.075];
      pos.push(x - lx, y, z - lz, x + lx, y, z + lz, x + dx * l, y + dy * l, z + dz * l);
      uv.push(4.1, 0.5, 4.1, 0.5, 4.9, 0.5);
    }
  }
  const lames = new BufferGeometry();
  lames.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  lames.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  lames.computeVertexNormals();
  parts.push(bois(lames, false));
  return fondre(parts);
}

/** Cactus cierge de 4 m, côtelé, deux bras. */
export function cactusGeometry(): BufferGeometry {
  const creux = new Color('#3f5a34');
  const crete = new Color('#7f9560');
  const parts: BufferGeometry[] = [];
  const colonne = (r: number, h: number) => {
    const g = new CylinderGeometry(r * 0.86, r, h, 10, 1, true).toNonIndexed();
    const p = g.getAttribute('position');
    const cote = Array.from({ length: p.count }, (_, i) => Math.round((Math.atan2(p.getZ(i), p.getX(i)) / Math.PI) * 5) % 2 === 0);
    cote.forEach((oui, i) => { if (!oui) p.setXYZ(i, p.getX(i) * 0.78, p.getY(i), p.getZ(i) * 0.78); });
    g.computeVertexNormals();
    return teinter(g.translate(0, h / 2, 0), (i) => (cote[i] ? crete : creux));
  };
  const tete = (r: number, x: number, y: number) => teinter(new CylinderGeometry(r * 0.3, r * 0.8, r * 0.7, 7, 1).translate(x, y + r * 0.3, 0), '#7f9560');
  parts.push(colonne(0.27, 3.9), tete(0.27, 0, 3.9));
  for (const [cote, y, h] of [[1, 1.7, 1.5], [-1, 1.25, 1.9]] as const) {
    parts.push(teinter(new CylinderGeometry(0.15, 0.17, 0.62, 7, 1).rotateZ(Math.PI / 2).translate(cote * 0.46, y, 0), '#5d7a48'));
    parts.push(colonne(0.18, h).translate(cote * 0.72, y - 0.12, 0), tete(0.18, cote * 0.72, y + h - 0.12));
  }
  return fondre(parts);
}

/** Roche du désert : bloc cassé, à demi enterré, sa base plus sombre. */
export function rocherGeometry(teintes: readonly [string, string] = ['#7d4c33', '#c48d62']): BufferGeometry {
  const g = new IcosahedronGeometry(1, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i += 1) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 0.8 + 0.34 * Math.sin(x * 4.1 + z * 2.3) * Math.cos(y * 3.7 - z * 1.9);
    p.setXYZ(i, x * k * 1.25, Math.min(0.62, y * k * 0.8) + 0.22, z * k);
  }
  g.computeVertexNormals();
  const [bas, haut] = [new Color(teintes[0]), new Color(teintes[1])];
  const c = new Color();
  return teinter(g, (i) => c.copy(bas).lerp(haut, Math.min(1, Math.max(0, p.getY(i) * 0.8 + 0.25 + 0.2 * Math.sin(Math.floor(i / 3) * 2.7)))));
}

/** Deux miroirs ronds sur un mât orange, un vers chaque branche de l'épingle ; la route est vers +Z. */
export function miroirGeometry(): BufferGeometry {
  const parts = [teinter(new CylinderGeometry(0.05, 0.05, 3.3, 6, 1, true).translate(0, 1.35, 0), '#e2620f')];
  for (const s of [-1, 1]) {
    const poser = (g: BufferGeometry) => g.rotateX(0.14).rotateY(s * 0.95).translate(s * 0.36, 2.62, 0.16);
    parts.push(
      teinter(poser(new CircleGeometry(0.4, 16).translate(0, 0, 0.03)), '#aebfd0', -0.05),
      teinter(poser(new CircleGeometry(0.44, 12).rotateY(Math.PI)), '#e2620f'),
      teinter(poser(new TorusGeometry(0.42, 0.045, 4, 16)), '#f0700f', -0.03),
      teinter(poser(new BoxGeometry(0.72, 0.03, 0.26).translate(0, 0.45, 0.08)), '#e2620f'),
    );
  }
  return fondre(parts);
}

/** Lumière du distributeur et de la lanterne : devant la vitrine, au cœur du verre (m), et leur teinte linéaire. */
export const LUEURS = {
  distributeur: { y: 1.25, z: 0.75, teinte: [0.6, 0.8, 1.0] },
  lanterne: { y: 1.25, z: 0.3, teinte: [1.9, 0.78, 0.24] },
  terrasse: { y: 2.2, z: 0.6, teinte: [2.4, 1.25, 0.5] },
  fontaine: { y: 1.6, z: 0, teinte: [1.1, 1.3, 1.25] },
} as const;

/** Distributeur de boissons, 1,9 m, vitrine allumée vers +Z : trois rangs de canettes, une baie de sortie, une dalle. */
export function distributeurGeometry(): BufferGeometry {
  const CANETTES = ['#e4443a', '#2f7fd0', '#f2b930', '#3f9a5a', '#e9e4d8', '#7a4fb0'];
  const parts = [
    teinter(new BoxGeometry(1.5, 0.5, 1.3).translate(0, -0.2, 0), '#8f8d88'),
    teinter(new BoxGeometry(1.12, 1.84, 0.72).translate(0, 0.97, 0), '#7d8791'),
    teinter(new PlaneGeometry(0.98, 0.98).translate(0, 1.32, 0.365), '#9fc4dc', -0.12),
    teinter(new PlaneGeometry(1.1, 0.13).translate(0, 1.86, 0.367), '#2f9cf0', -0.5),
    teinter(new PlaneGeometry(0.62, 0.2).translate(-0.12, 0.34, 0.366), '#14171c'),
    teinter(new PlaneGeometry(0.16, 0.34).translate(0.4, 0.62, 0.366), '#2c333c'),
    teinter(new PlaneGeometry(0.1, 0.05).translate(0.4, 0.7, 0.37), '#54ff8a', -0.9),
  ];
  for (let r = 0; r < 3; r += 1)
    for (let k = 0; k < 6; k += 1)
      parts.push(teinter(new PlaneGeometry(0.1, 0.2).translate((k - 2.5) * 0.155, 1.0 + r * 0.31, 0.37), CANETTES[(k * 2 + r * 5) % 6] as string, -0.32));
  return fondre(parts);
}

/** Lanterne de pierre du bord de route, 1,7 m, sa flamme derrière le papier. */
export function lanterneDePierreGeometry(): BufferGeometry {
  const quart = Math.PI / 4;
  const pierre = '#8a8a82';
  return fondre([
    teinter(new CylinderGeometry(0.3, 0.38, 0.5, 6, 1).translate(0, 0, 0), pierre),
    teinter(new CylinderGeometry(0.11, 0.14, 0.72, 6, 1, true).translate(0, 0.6, 0), pierre),
    teinter(new CylinderGeometry(0.31, 0.18, 0.14, 6, 1).translate(0, 1.02, 0), pierre),
    teinter(new CylinderGeometry(0.21, 0.21, 0.32, 4, 1, true, quart).translate(0, 1.25, 0), '#ffb45c', -0.75),
    teinter(new CylinderGeometry(0.1, 0.52, 0.26, 6, 1).translate(0, 1.54, 0), '#77776f'),
    teinter(new CylinderGeometry(0.02, 0.09, 0.2, 5, 1).translate(0, 1.76, 0), pierre),
  ]);
}

/** Trois lampions de papier rouge sous une perche, à 2,3 m, au mur d'un petit restaurant ; la rue est vers +Z. */
export function lampionGeometry(): BufferGeometry {
  const parts = [teinter(new BoxGeometry(1.9, 0.05, 0.05).translate(0, 2.86, 0.12), '#2a1a12'), teinter(new BoxGeometry(0.05, 0.05, 0.45).translate(0, 2.86, -0.1), '#2a1a12')];
  for (const x of [-0.7, 0, 0.7])
    parts.push(
      teinter(new CylinderGeometry(0.21, 0.27, 0.2, 9, 1, true).translate(x, 2.63, 0.12), '#ff3a1c', -0.62),
      teinter(new CylinderGeometry(0.27, 0.27, 0.24, 9, 1, true).translate(x, 2.41, 0.12), '#ff5a26', -0.8),
      teinter(new CylinderGeometry(0.27, 0.2, 0.18, 9, 1, true).translate(x, 2.2, 0.12), '#ff3a1c', -0.62),
      teinter(new CylinderGeometry(0.13, 0.13, 0.07, 8, 1).translate(x, 2.76, 0.12), '#17120f'),
      teinter(new CylinderGeometry(0.13, 0.13, 0.07, 8, 1).translate(x, 2.09, 0.12), '#17120f'),
    );
  return fondre(parts);
}

/** Tête de la lanterne de papier : hauteur sur le créneau, retrait vers la route, m. */
export const LANTERNE_PAPIER = { height: 1.62, reach: 0.42 };

/** Lanterne de papier rouge et or au bout d'une perche courte, posée sur un créneau, tournée vers +Z (la route). */
export function lanternePapierGeometry(): BufferGeometry {
  const { height: h, reach: z } = LANTERNE_PAPIER;
  const parts = [
    teinter(new CylinderGeometry(0.035, 0.05, h + 0.5, 5, 1, true).translate(0, (h + 0.5) / 2, 0), '#3a2015'),
    teinter(new BoxGeometry(0.05, 0.05, z + 0.12).translate(0, h + 0.47, z / 2), '#3a2015'),
  ];
  // Panse en trois anneaux, coiffes dorées, frange.
  for (const [r0, r1, haut, y, teinte, emit] of [[0.17, 0.3, 0.16, 0.2, '#f0200c', -0.2], [0.3, 0.3, 0.24, 0, '#ff3a14', -0.34], [0.3, 0.17, 0.16, -0.2, '#f0200c', -0.2], [0.18, 0.18, 0.07, 0.3, '#e0a030', -0.12], [0.18, 0.18, 0.07, -0.3, '#e0a030', -0.12], [0.05, 0.08, 0.26, -0.46, '#d8942a', -0.1]] as const)
    parts.push(teinter(new CylinderGeometry(r0, r1, haut, 8, 1, true).translate(0, h + y, z), teinte, emit));
  return fondre(parts);
}

/** Cinq personnes qui attendent, face à +Z (x, z, taille, tour, manteau, bas) : silhouettes sans visage, manteaux sombres et une tache de couleur. */
const GROUPE = [
  [-0.75, 0.28, 1.0, 0.2, '#1d222c', '#14161b'], [-0.12, 0.42, 0.94, -0.15, '#a08c6c', '#1a1c22'], [0.62, 0.3, 1.05, 0.1, '#2a2f38', '#20242c'],
  [-0.42, -0.42, 1.03, -0.3, '#4a4238', '#17191e'], [0.34, -0.46, 0.97, 0.35, '#7c2a33', '#101216'],
] as const;

export function fouleGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const [x, z, k, tour, manteau, bas] of GROUPE) {
    const poser = (g: BufferGeometry) => g.rotateY(tour).scale(k, k, k).translate(x, 0, z);
    for (const c of [-0.09, 0.09]) parts.push(teinter(poser(new CylinderGeometry(0.075, 0.055, 0.86, 4, 1, true).translate(c, 0.43, 0)), bas));
    parts.push(
      teinter(poser(new CylinderGeometry(0.17, 0.23, 0.68, 7, 1, true).scale(1, 1, 0.68).translate(0, 1.06, 0)), manteau),
      teinter(poser(new CylinderGeometry(0.07, 0.17, 0.12, 7, 1, true).scale(1, 1, 0.68).translate(0, 1.46, 0)), manteau),
      teinter(poser(new IcosahedronGeometry(0.115, 0).scale(0.9, 1.1, 1).translate(0, 1.6, 0.02)), '#b98d72'),
      teinter(poser(new IcosahedronGeometry(0.128, 0).scale(0.95, 0.95, 1).translate(0, 1.645, -0.025)), '#15120f'),
    );
  }
  return fondre(parts);
}

/** Leurs parapluies, ouverts sous la pluie : un sur deux est transparent et clair, les autres sombres ou de couleur. */
export function parapluiesGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const toiles = ['#c9d6dc', '#1a1d26', '#c9d6dc', '#b3222f', '#23305a'];
  GROUPE.forEach(([x, z, k], i) => {
    const y = 1.98 * k + 0.05 * (i % 3);
    parts.push(teinter(new CylinderGeometry(0.012, 0.012, 0.95, 3, 1, true).translate(x + 0.16, y - 0.42, z + 0.1), '#30343a'));
    const toile = new ConeGeometry(0.56, 0.24, 8, 1, true).rotateZ(i % 2 ? 0.09 : -0.07).translate(x + 0.16, y, z + 0.1);
    const dessous = toile.clone().toNonIndexed();
    const p = dessous.getAttribute('position');
    for (let j = 0; j + 2 < p.count; j += 3) {
      const [a, b, c] = [p.getX(j + 1), p.getY(j + 1), p.getZ(j + 1)];
      p.setXYZ(j + 1, p.getX(j + 2), p.getY(j + 2), p.getZ(j + 2));
      p.setXYZ(j + 2, a, b, c);
    }
    dessous.computeVertexNormals();
    parts.push(teinter(toile, toiles[i] as string), teinter(dessous, toiles[i] as string));
  });
  return fondre(parts);
}

/** Poteau électrique de béton, 10 m : deux traverses, isolateurs, transformateur ; la rue est vers +Z. */
export function poteauGeometry(): BufferGeometry {
  const parts = [
    teinter(new CylinderGeometry(0.11, 0.17, 10.6, 8, 1, true).translate(0, 4.9, 0), '#8e8c86'),
    teinter(new CylinderGeometry(0.175, 0.175, 1.5, 8, 1, true).translate(0, 1.15, 0), '#d8b428'),
    teinter(new BoxGeometry(0.09, 0.09, 1.7).translate(0, 9.4, 0), '#55585c'),
    teinter(new BoxGeometry(0.09, 0.09, 1.3).translate(0, 8.5, 0.1), '#55585c'),
    teinter(new CylinderGeometry(0.27, 0.27, 0.85, 9, 1).translate(0, 7.55, -0.42), '#7d8287'),
    teinter(new BoxGeometry(0.34, 0.5, 0.24).translate(0, 5.3, 0.24), '#6d7074'),
  ];
  for (const z of [-0.7, 0, 0.7]) parts.push(teinter(new CylinderGeometry(0.05, 0.07, 0.2, 6, 1).translate(0, 9.54, z), '#e6e2d8'));
  return fondre(parts);
}
