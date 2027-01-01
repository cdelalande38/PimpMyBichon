// Objets d'un plateau de montagne : bouleau, roseaux, rochers gris, ponton et barque, botte de foin, clôture de piquets,
// poteau électrique de bois et ses fils, borne, panneau de virage, lavoir. Une géométrie par nature, posée en instances par
// le décor ; la carte choisit (route.json, instances), aucun lieu n'est nommé ici.
import { BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, CylinderGeometry, PlaneGeometry, Shape, ShapeGeometry } from 'three';
import { MAP_INSTANCE_STRIDE } from '../../data/mapTypes.ts';
import { bois, fondre, rocherGeometry, teinter } from './mobilier.ts';

const tirage = (k: number) => {
  const v = Math.sin(k * 12.9898 + 4.1) * 43758.5453;
  return v - Math.floor(v);
};
const boite = (w: number, h: number, d: number, x: number, y: number, z: number, teinte: string) => teinter(new BoxGeometry(w, h, d).translate(x, y, z), teinte);

/** Fût de bouleau, blanc et mince (UV au-delà de 8). */
export function futBouleau(): BufferGeometry {
  const fut = new CylinderGeometry(0.06, 0.15, 7.4, 5, 1, true).translate(0, 3.2, 0);
  const uv = fut.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 1) uv.setX(i, 8 + uv.getX(i));
  return bois(fut, true);
}

/** Bouleau, 9 m : houppier étroit et clair (UV de 0 à 1). */
export function bouleauGeometry(): BufferGeometry {
  const parts = [futBouleau()];
  for (let k = 0; k < 3; k += 1) parts.push(bois(new CircleGeometry(1, 6, k).scale(1.75, 3.3, 1).translate(0, 6, 0).rotateY((k * Math.PI) / 3), false));
  return fondre(parts);
}

/** Touffe de roseaux, 2 m : lames effilées en gerbe et quelques épis bruns. */
export function roseauGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let k = 0; k < 26; k += 1) {
    const [a, r, h] = [k * 2.4, 0.1 + 0.95 * Math.sqrt(tirage(k)), 1.3 + 0.85 * tirage(k + 20)];
    const lame = new BufferGeometry();
    const penche = 0.16 + 0.34 * tirage(k + 40);
    lame.setAttribute('position', new BufferAttribute(new Float32Array([-0.075, -0.5, 0, 0.075, -0.5, 0, penche, h, penche * 0.4]), 3));
    lame.setAttribute('uv', new BufferAttribute(new Float32Array(6), 2));
    lame.computeVertexNormals();
    parts.push(teinter(lame.rotateY(a * 1.7).translate(Math.cos(a) * r, 0, Math.sin(a) * r), ['#8f9a4a', '#b3ab62', '#76863f', '#c6b274'][k % 4] ?? '#8f9a4a'));
    if (k % 7 === 0) parts.push(teinter(new CylinderGeometry(0.035, 0.035, 0.24, 4, 1).translate(Math.cos(a) * r * 0.6, h + 0.1, Math.sin(a) * r * 0.6), '#6b452a'));
  }
  return fondre(parts);
}

export const rocheGeometry = (): BufferGeometry => rocherGeometry(['#57544f', '#a7a398']);

/** Ponton de planches sur pieux, posé au niveau de l'eau : il part de la rive (+Z, vers la route), avance de 12 m sur le lac et finit en T. */
export function pontonGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const planche = (k: number) => ['#b3a68f', '#a3957e', '#c0b49c'][k % 3] ?? '#b3a68f';
  for (let k = 0; k < 27; k += 1) parts.push(boite(1.9, 0.06, 0.48, 0, 0.62 + 0.015 * tirage(k), 2.4 - k * 0.52, planche(k)));
  for (let k = 0; k < 12; k += 1) parts.push(boite(0.48, 0.06, 2.2, -2.86 + k * 0.52, 0.63 + 0.015 * tirage(k + 30), -12.6, planche(k + 1)));
  for (const c of [-1, 1]) {
    parts.push(boite(0.12, 0.18, 14, c * 0.8, 0.5, -4.6, '#6d6152'), boite(6.2, 0.18, 0.12, 0, 0.5, -12.6 + c, '#6d6152'));
    // Pieux d'amarrage : ils dépassent du tablier, c'est eux que la route voit par-dessus la glissière.
    for (const [x, z, h] of [[0.98, 0.4, 1.3], [0.98, -3.6, 1.55], [0.98, -7.6, 1.45], [3, -11.6, 1.7], [3, -13.6, 1.6]] as const) parts.push(teinter(new CylinderGeometry(0.1, 0.11, h + 2.4, 6, 1).translate(c * x, (h - 2.4) / 2, z), '#7d6c58'));
  }
  return fondre(parts);
}

/** Barque de pêche, 3,9 m, posée sur l'eau, l'étrave vers −Z ; `teintes` : dehors, dedans. */
export function barqueGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  // Sections de la poupe à l'étrave : z, demi-largeur au plat-bord, au fond, hauteur du plat-bord.
  const S = [[1.9, 0.56, 0.4, 0.42], [0.7, 0.7, 0.5, 0.38], [-0.7, 0.62, 0.4, 0.42], [-1.6, 0.3, 0.14, 0.52], [-2.05, 0.02, 0.01, 0.62]] as const;
  const quad = (a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], teinte: string) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(12), 2));
    g.computeVertexNormals();
    parts.push(teinter(g, teinte));
  };
  for (let i = 0; i + 1 < S.length; i += 1) {
    const [a, b] = [S[i], S[i + 1]] as [readonly [number, number, number, number], readonly [number, number, number, number]];
    for (const c of [-1, 1]) {
      quad([c * a[2], -0.15, a[0]], [c * b[2], -0.15, b[0]], [c * b[1], b[3], b[0]], [c * a[1], a[3], a[0]], '#d6d2c2');
      quad([c * a[1], a[3], a[0]], [c * b[1], b[3], b[0]], [c * b[1] * 0.88, b[3] - 0.02, b[0]], [c * a[1] * 0.88, a[3] - 0.02, a[0]], '#7d3d2c');
    }
    quad([-a[2] * 1.15, 0.06, a[0]], [a[2] * 1.15, 0.06, a[0]], [b[2] * 1.15, 0.06, b[0]], [-b[2] * 1.15, 0.06, b[0]], '#6b563d');
  }
  quad([-0.4, -0.15, 1.9], [0.4, -0.15, 1.9], [0.56, 0.42, 1.9], [-0.56, 0.42, 1.9], '#b9b5a5');
  for (const z of [0.95, -0.55]) parts.push(boite(1.22, 0.05, 0.26, 0, 0.29, z, '#8d7452'));
  parts.push(teinter(new CylinderGeometry(0.025, 0.025, 2.5, 5, 1).rotateX(Math.PI / 2 - 0.1).translate(0.3, 0.42, 0.1), '#a58a62'));
  return fondre(parts);
}

/** Botte de foin ronde, couchée. */
export function botteGeometry(): BufferGeometry {
  const r = 0.72;
  return fondre([
    teinter(new CylinderGeometry(r, r, 1.25, 12, 1, true).rotateZ(Math.PI / 2).translate(0, r - 0.06, 0), '#a88d4c'),
    ...[-1, 1].flatMap((c) => [[r, '#8f7436', 0], [r * 0.62, '#b89c58', 0.012], [r * 0.3, '#8f7436', 0.024]].map(([q, teinte, d]) => teinter(new CircleGeometry(q as number, 12).rotateY((c * Math.PI) / 2).translate(c * (0.625 + (d as number)), r - 0.06, 0), teinte as string))),
  ]);
}

/** Poteau électrique de bois, 8,4 m, sa traverse et ses trois isolateurs ; la ligne suit l'axe Z. */
export function poteauBoisGeometry(): BufferGeometry {
  return fondre([
    teinter(new CylinderGeometry(0.1, 0.15, 9.4, 7, 1).translate(0, 3.7, 0), '#5b4a39'),
    boite(1.7, 0.1, 0.12, 0, 7.75, 0.12, '#4d4034'),
    ...FILS.map(([x, y]) => teinter(new CylinderGeometry(0.045, 0.06, 0.2, 6, 1).translate(x, y - 0.1, 0.12), '#cfd3cd')),
  ]);
}
/** Attache des trois fils sur le poteau : écart à droite, hauteur. */
const FILS = [[-0.75, 8], [0, 8.58], [0.75, 8]] as const;

/** Borne de pierre blanche à tête jaune, sans inscription. */
export const borneGeometry = (): BufferGeometry =>
  fondre([boite(0.34, 0.75, 0.22, 0, 0.2, 0, '#cfcabd'), teinter(new CylinderGeometry(0.17, 0.17, 0.22, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(0, 0.575, 0), '#c99a1c')]);

/** Panneau de danger « virage » : triangle à bord rouge, flèche courbe noire ; la face est vers +Z. */
export function panneauVirageGeometry(): BufferGeometry {
  const triangle = (r: number, z: number, teinte: string) => {
    const s = new Shape();
    [0, 1, 2].forEach((k) => { const a = Math.PI / 2 + (k * 2 * Math.PI) / 3; s[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); });
    return teinter(new ShapeGeometry(s).translate(0, 2.05, z), teinte);
  };
  const fleche = new Shape();
  [[-0.1, -0.2], [-0.02, -0.2], [-0.02, -0.02], [0.08, 0.06], [0.12, 0.01], [0.14, 0.17], [-0.02, 0.14], [0.03, 0.1], [-0.1, 0]].forEach(([x = 0, y = 0], i) => fleche[i ? 'lineTo' : 'moveTo'](x, y));
  return fondre([
    teinter(new CylinderGeometry(0.035, 0.035, 2.9, 6, 1, true).translate(0, 0.9, -0.05), '#7c8084'),
    triangle(0.62, 0, '#a5160f'),
    triangle(0.44, 0.008, '#dedbd0'),
    teinter(new ShapeGeometry(fleche).translate(0, 2.05, 0.016), '#121110'),
    teinter(new PlaneGeometry(0.62, 0.5).rotateY(Math.PI).translate(0, 1.98, -0.012), '#7c8084'),
  ]);
}

/** Lavoir : long bac de pierre plein d'eau, sa borne, un petit toit à deux pans sur quatre poteaux ; ouvert vers +Z. */
export function lavoirGeometry(): BufferGeometry {
  const pierre = '#98907f';
  const parts = [
    boite(4.2, 0.5, 0.24, 0, 0.35, 0.78, pierre), boite(4.2, 0.5, 0.24, 0, 0.35, -0.78, pierre),
    boite(0.24, 0.5, 1.4, -1.98, 0.35, 0, pierre), boite(0.24, 0.5, 1.4, 1.98, 0.35, 0, pierre),
    boite(4.9, 0.7, 2.7, 0, -0.26, 0, '#7d776b'), boite(3.8, 0.04, 1.4, 0, 0.5, 0, '#22343a'),
    boite(0.34, 1.35, 0.3, 0, 0.75, -1.02, '#a39b8b'), teinter(new CylinderGeometry(0.03, 0.03, 0.4, 6, 1).rotateX(Math.PI / 2).translate(0, 1.05, -0.72), '#3b3a37'),
  ];
  for (const x of [-2.1, 2.1]) for (const z of [-1.15, 1.15]) parts.push(boite(0.16, 2.6, 0.16, x, 1.3, z, '#5b4633'));
  for (const z of [-1.15, 1.15]) parts.push(boite(4.7, 0.16, 0.16, 0, 2.55, z, '#5b4633'));
  for (const c of [-1, 1]) parts.push(teinter(new BoxGeometry(5.2, 0.09, 2.05).rotateX(c * 0.72).translate(0, 3.12, c * 0.78), '#4a4e55'));
  return fondre(parts);
}

/**
 * Ce qui relie deux poteaux voisins d'un tronçon : les fils d'une ligne, ou les lisses d'une clôture avec ses piquets.
 * Une seule géométrie, bâtie au chargement ; deux poteaux plus éloignés que `portee` ne sont pas reliés.
 */
export function relier(data: readonly number[], nature: 'cloture' | 'poteaubois'): BufferGeometry | null {
  const parts: BufferGeometry[] = [];
  const cloture = nature === 'cloture';
  const portee = cloture ? 5 : 62;
  const n = data.length / MAP_INSTANCE_STRIDE;
  const lire = (i: number) => data.slice(i * MAP_INSTANCE_STRIDE, (i + 1) * MAP_INSTANCE_STRIDE) as [number, number, number, number, number];
  const pos: number[] = [];
  /** Lisse de section rectangulaire, dessus et deux flancs. */
  const ruban = (a: readonly number[], b: readonly number[], h: number, d: number) => {
    const L = Math.hypot((b[0] ?? 0) - (a[0] ?? 0), (b[2] ?? 0) - (a[2] ?? 0)) || 1;
    const [ox, oz] = [((-(b[2] ?? 0) + (a[2] ?? 0)) / L) * d, (((b[0] ?? 0) - (a[0] ?? 0)) / L) * d];
    const P = (q: readonly number[], c: number, y: number) => [(q[0] ?? 0) + ox * c, (q[1] ?? 0) + y, (q[2] ?? 0) + oz * c];
    const faces = cloture ? [[P(a, 1, -h), P(b, 1, -h), P(b, 1, h), P(a, 1, h)], [P(a, -1, h), P(b, -1, h), P(b, -1, -h), P(a, -1, -h)], [P(a, 1, h), P(b, 1, h), P(b, -1, h), P(a, -1, h)]] : [[P(a, 1, -h), P(b, 1, -h), P(b, -1, h), P(a, -1, h)]];
    for (const [A = [], B = [], C = [], D = []] of faces) pos.push(...A, ...B, ...C, ...A, ...C, ...D);
  };
  for (let i = 0; i < n; i += 1) {
    const [x, y, z, , cap] = lire(i);
    if (cloture) parts.push(teinter(new BoxGeometry(0.13, 1.75, 0.13).rotateY(cap).translate(x, y + 0.36, z), i % 3 ? '#6e6150' : '#5a4d3e'));
    if (i + 1 >= n) continue;
    const [X, Y, Z, , CAP] = lire(i + 1);
    const D = Math.hypot(X - x, Z - z);
    if (D > portee || D < 0.5) continue;
    if (cloture) for (const h of [0.5, 0.98]) ruban([x, y + h, z], [X, Y + h, Z], 0.05, 0.035);
    else
      for (const [u, h] of FILS) {
        const [a, b] = [[x + Math.cos(cap) * u, y + h, z - Math.sin(cap) * u], [X + Math.cos(CAP) * u, Y + h, Z - Math.sin(CAP) * u]];
        const pas = 6;
        const P = (k: number) => { const t = k / pas; return [0, 1, 2].map((q) => (a[q] ?? 0) + ((b[q] ?? 0) - (a[q] ?? 0)) * t - (q === 1 ? D * 0.075 * t * (1 - t) : 0)); };
        for (let k = 0; k < pas; k += 1) ruban(P(k), P(k + 1), 0.013, 0.013);
      }
  }
  if (pos.length) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.computeVertexNormals();
    parts.push(teinter(g, cloture ? '#7d705e' : '#15161a'));
  }
  return parts.length ? fondre(parts) : null;
}
