// Objets d'une côte du grand sud : portique de rondins et de pierre au-dessus de la route, eucalyptus, fougère
// arborescente, kangourou au repos, panneau losange, jetée sur pilotis, parasols et planches de surf. Une géométrie
// par nature, posée en instances par le décor ; la carte choisit (route.json, instances), aucun lieu n'est nommé ici.
import { BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, PlaneGeometry, Shape, ShapeGeometry, SphereGeometry } from 'three';
import { bois, fondre, rocherGeometry, teinter } from './mobilier.ts';

/** Suite sans hasard vrai : la même géométrie à chaque chargement. */
const tirage = (k: number) => {
  const v = Math.sin(k * 12.9898 + 4.1) * 43758.5453;
  return v - Math.floor(v);
};
const ECORCES = ['#6b4c33', '#7a5a3d', '#5d4430', '#876a4a'] as const;

/** Rondin de `l` mètres le long de Y, écorce brune et bouts sciés. */
function rondin(r: number, l: number, k: number): BufferGeometry[] {
  const fut = teinter(new CylinderGeometry(r * 0.94, r, l, 8, 1, true), ECORCES[k % 4] ?? ECORCES[0]);
  const bout = (s: number) => teinter(new CircleGeometry(r * 0.95, 8).rotateX((-s * Math.PI) / 2).translate(0, (s * l) / 2, 0), '#b8966a');
  return [fut, bout(1), bout(-1)];
}

/**
 * Portique de bienvenue, 13 m de passage libre : quatre grumes par pied, scellées dans un socle de moellons, deux
 * sommiers de rondins et des traverses en travers. La route passe dessous le long de Z.
 */
export function portiqueGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const pose = (pieces: BufferGeometry[], f: (g: BufferGeometry) => BufferGeometry) => parts.push(...pieces.map(f));
  const pied = 7.75;
  for (const c of [-1, 1]) {
    // Moellons : cinq assises de blocs irréguliers autour d'un noyau sombre.
    parts.push(teinter(new BoxGeometry(2, 3.3, 2.5).translate(c * pied, 0.95, 0), '#4c4238'));
    for (let a = 0; a < 6; a += 1)
      for (let f = 0; f < 4; f += 1)
        for (let b = 0; b < 3; b += 1) {
          const k = a * 31 + f * 7 + b + (c > 0 ? 200 : 0);
          const cote = f % 2 === 0 ? 2.5 : 2;
          const large = (cote / 3) * (0.82 + 0.16 * tirage(k));
          const bloc = new BoxGeometry(large, 0.47 + 0.06 * tirage(k + 9), 0.26 + 0.14 * tirage(k + 5));
          bloc.translate((b - 1) * (cote / 3) + (a % 2 ? 0.1 : -0.1), -0.45 + a * 0.55, f % 2 === 0 ? 1.03 : 1.28).rotateY((f % 2 === 0 ? 1 : 0) * (Math.PI / 2) + (f > 1 ? Math.PI : 0)).translate(c * pied, 0, 0);
          parts.push(teinter(bloc, ['#a88b64', '#8f7a5e', '#b99b70', '#7d6e5a', '#9c8468'][Math.floor(tirage(k + 2) * 5)] ?? '#a88b64'));
        }
    parts.push(teinter(new BoxGeometry(2.5, 0.2, 3).translate(c * pied, 2.72, 0), '#c2a881'));
    for (const [dx, dz] of [[-0.5, -0.75], [0.5, -0.75], [-0.5, 0.75], [0.5, 0.75]] as const)
      pose(rondin(0.27, 4.9, Math.round(dx + dz * 3 + 5)), (g) => g.translate(c * pied + dx, 5.2, dz));
    // Jambes de force vers le passage.
    for (const dz of [-0.75, 0.75]) pose(rondin(0.17, 3.1, 1), (g) => g.rotateZ(-c * 0.85).translate(c * (pied - 1.7), 6.3, dz));
  }
  for (const [y, dz, r, l] of [[7.75, -0.75, 0.3, 19.4], [7.75, 0.75, 0.3, 19.4], [8.95, -0.55, 0.24, 17.2], [8.95, 0.55, 0.24, 17.2]] as const)
    pose(rondin(r, l, Math.round(y + dz)), (g) => g.rotateZ(Math.PI / 2).translate(0, y, dz));
  // Traverses et petit toit de rondins couchés dans le sens de la route.
  for (let k = 0; k < 17; k += 1) pose(rondin(0.13, 3.1 + 0.3 * tirage(k), k), (g) => g.rotateX(Math.PI / 2).translate(-8.4 + k * 1.05, 8.18, 0));
  for (let k = 0; k < 13; k += 1) pose(rondin(0.15, 3.5 + 0.35 * tirage(k + 40), k + 1), (g) => g.rotateX(Math.PI / 2).translate(-7.5 + k * 1.25, 9.33, 0));
  for (let k = 0; k < 8; k += 1) for (const dz of [-0.55, 0.55]) pose(rondin(0.12, 0.9, k), (g) => g.translate(-7 + k * 2, 8.4, dz));
  return fondre(parts);
}

/** Eucalyptus, 12 m : fût pâle qui fourche, branches découvertes, feuillage en bouquets séparés au bout (UV de 0 à 1). */
export function eucalyptusGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  /** Branche de a vers b, plus fine au bout. */
  const branche = (a: readonly number[], b: readonly number[], r0: number, r1: number, cotes: number) => {
    const [dx, dy, dz] = [0, 1, 2].map((i) => (b[i] ?? 0) - (a[i] ?? 0)) as [number, number, number];
    const l = Math.hypot(dx, dy, dz);
    const g = new CylinderGeometry(r1, r0, l, cotes, 1, true).translate(0, l / 2, 0).rotateX(Math.acos(dy / l)).rotateY(Math.atan2(dx, dz)).translate(a[0] ?? 0, a[1] ?? 0, a[2] ?? 0);
    parts.push(bois(g, 0.75));
  };
  const coude = [0.35, 3.6, 0.12];
  const fourche = [0.1, 6.4, -0.15];
  branche([0, -1, 0], coude, 0.34, 0.25, 6);
  branche(coude, fourche, 0.25, 0.18, 6);
  const bouquets: ReadonlyArray<readonly [number, number, number, number]> = [[2.9, 8.7, 0.6, 3.1], [-2.6, 9.3, 1.1, 3.2], [0.4, 11.9, -0.5, 3.4], [-0.8, 8.3, -2.7, 2.9], [1.7, 10.5, 2.1, 3], [-1.9, 7, -0.7, 2.3], [2.1, 10.9, -1.6, 2.6], [-1.3, 11, 0.4, 2.8]];
  for (const [i, [x, y, z, l]] of bouquets.entries()) {
    // Cinq branches pour huit bouquets : les trois du haut se touchent.
    if (i < 6 && i !== 4) branche(i === 5 ? coude : fourche, [x, y - 0.2, z], 0.12, 0.05, 3);
    for (let k = 0; k < 2; k += 1) parts.push(bois(new PlaneGeometry(l, l * 0.74).rotateY((k * Math.PI) / 2 + i * 1.1).translate(x, y + 0.15, z), false));
    parts.push(bois(new PlaneGeometry(l * 0.95, l * 0.95).rotateX(-1.25).rotateY(i * 2.1).translate(x, y + 0.2, z), false));
  }
  return fondre(parts);
}

/** Fougère arborescente, 1,9 m : un court tronc velu et une couronne de frondes qui retombent (UV de 4 à 5). */
export function fougereGeometry(): BufferGeometry {
  const parts = [bois(new CylinderGeometry(0.1, 0.15, 1.1, 5, 1, true).translate(0, 0.35, 0).toNonIndexed(), true)];
  const pos: number[] = [];
  const uv: number[] = [];
  for (let k = 0; k < 11; k += 1) {
    const a = k * 2.4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const monte = 0.55 + 0.25 * tirage(k);
    const l = 1.5 + 0.4 * tirage(k + 7);
    // Trois segments le long de la fronde : elle monte puis retombe.
    const P = (t: number, w: number): [number, number, number] => [c * t * l - s * w, 0.9 + monte * Math.sin(t * 2.5) - 0.35 * t * t, s * t * l + c * w];
    for (let i = 0; i < 3; i += 1) {
      const [t0, t1] = [i / 3, (i + 1) / 3];
      const w = 0.27;
      const [A, B, C, D] = [P(t0, -w), P(t0, w), P(t1, w), P(t1, -w)];
      pos.push(...A, ...B, ...C, ...A, ...C, ...D);
      uv.push(4 + t0, 0, 4 + t0, 1, 4 + t1, 1, 4 + t0, 0, 4 + t1, 1, 4 + t1, 0);
    }
  }
  const frondes = new BufferGeometry();
  frondes.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  frondes.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  frondes.computeVertexNormals();
  parts.push(bois(frondes, false));
  return fondre(parts);
}

/** Bloc de grès tombé de la falaise : crème dessus, brun gris au pied. */
export const blocGeometry = (): BufferGeometry => rocherGeometry(['#6d5c49', '#c7ab80']);

/** Kangourou debout, 1,6 m, tourné vers +Z : il regarde passer. */
export function kangourouGeometry(): BufferGeometry {
  const [dos, ventre, sombre] = [new Color('#8d6a4a'), new Color('#c9ad88'), '#4d3a2b'];
  const c = new Color();
  const masse = (rx: number, ry: number, rz: number, penche: number, x: number, y: number, z: number) => {
    const g = new SphereGeometry(1, 8, 6).scale(rx, ry, rz).rotateX(penche).translate(x, y, z).toNonIndexed();
    const p = g.getAttribute('position');
    return teinter(g, (i) => c.copy(dos).lerp(ventre, Math.max(0, Math.min(1, ((p.getZ(i) - z) / rz) * 0.9 - 0.1))));
  };
  const parts = [
    masse(0.27, 0.42, 0.29, 0.3, 0, 0.66, -0.08),
    masse(0.19, 0.36, 0.2, 0.12, 0, 1.08, 0.06),
    masse(0.09, 0.2, 0.1, 0.25, 0, 1.4, 0.13),
    masse(0.085, 0.09, 0.17, 0.25, 0, 1.55, 0.24),
    // Queue épaisse, posée au sol.
    teinter(new CylinderGeometry(0.03, 0.11, 1.05, 6, 1).rotateX(-2.02).translate(0, 0.27, -0.66), '#7d5d41'),
  ];
  for (const s of [-1, 1]) {
    parts.push(masse(0.12, 0.27, 0.22, -0.5, s * 0.22, 0.46, 0));
    parts.push(teinter(new BoxGeometry(0.09, 0.06, 0.5).translate(s * 0.2, 0.04, 0.16), sombre));
    parts.push(teinter(new CylinderGeometry(0.025, 0.04, 0.36, 5, 1).rotateX(-0.75).translate(s * 0.16, 1, 0.3), '#7d5d41'));
    parts.push(teinter(new ConeGeometry(0.045, 0.21, 5, 1).rotateZ(-s * 0.3).translate(s * 0.07, 1.72, 0.16), '#7d5d41'));
  }
  return fondre(parts);
}

/** Silhouette du kangourou en plein bond, dans un carré d'un mètre. */
const BOND = [
  [0.4, 0.33], [0.31, 0.38], [0.26, 0.31], [0.16, 0.2], [0.2, 0.07], [0.3, 0.02], [0.27, -0.02], [0.13, 0.03], [0.07, 0.08], [-0.02, -0.04], [0.02, -0.16], [0.17, -0.22], [0.3, -0.33], [0.26, -0.36], [0.1, -0.29], [-0.08, -0.22],
  [-0.14, -0.08], [-0.24, -0.08], [-0.42, -0.2], [-0.45, -0.17], [-0.28, 0.02], [-0.13, 0.12], [0.06, 0.24], [0.17, 0.33], [0.19, 0.44], [0.24, 0.38], [0.29, 0.44],
] as const;

/** Panneau losange jaune, un kangourou noir en plein bond ; la face est vers +Z. */
export function panneauLosangeGeometry(): BufferGeometry {
  const losange = (cote: number, z: number) => new PlaneGeometry(cote, cote).rotateZ(Math.PI / 4).translate(0, 2.25, z);
  const bond = new Shape();
  BOND.forEach(([x, y], i) => (i === 0 ? bond.moveTo(x, y) : bond.lineTo(x, y)));
  return fondre([
    teinter(new CylinderGeometry(0.045, 0.045, 3.2, 6, 1, true).translate(0, 0.9, -0.04), '#8b8f92'),
    teinter(losange(1.02, 0), '#17140c'),
    teinter(losange(0.95, 0.01), '#f2b705', -0.1),
    teinter(new PlaneGeometry(1.02, 1.02).rotateZ(Math.PI / 4).rotateY(Math.PI).translate(0, 2.25, -0.01), '#82868a'),
    teinter(new ShapeGeometry(bond).scale(1.02, 1.02, 1).translate(0, 2.25, 0.02), '#14110a'),
  ]);
}

/** Jetée de bois sur pilotis, 96 m vers −Z (le large), posée au niveau de l'eau ; un abri et des lanternes au bout. */
export function jeteeGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const [haut, debut, long] = [3.6, 14, 110];
  for (let k = 0; k < long / 2; k += 1) parts.push(teinter(new BoxGeometry(4.2, 0.14, 1.9).translate(0, haut, debut - 1 - k * 2), k % 3 ? '#8f8272' : '#7c7062'));
  for (const s of [-1, 1]) {
    parts.push(teinter(new BoxGeometry(0.22, 0.34, long).translate(s * 1.8, haut - 0.24, debut - long / 2), '#5f5346'));
    parts.push(teinter(new BoxGeometry(0.1, 0.1, long).translate(s * 2, haut + 1.05, debut - long / 2), '#a89a86'));
    parts.push(teinter(new BoxGeometry(0.06, 0.06, long).translate(s * 2, haut + 0.58, debut - long / 2), '#a89a86'));
  }
  for (let z = debut; z >= debut - long; z -= 5) {
    for (const s of [-1, 1]) {
      parts.push(teinter(new CylinderGeometry(0.17, 0.2, haut + 5, 6, 1, true).translate(s * 1.85, haut / 2 - 2.6, z), '#4b4137'));
      parts.push(teinter(new BoxGeometry(0.12, 1.1, 0.12).translate(s * 2, haut + 0.55, z), '#a89a86'));
    }
    parts.push(teinter(new BoxGeometry(0.1, 4.6, 0.16).rotateZ(0.95).translate(0, haut - 1.7, z), '#5f5346'));
  }
  const bout = debut - long;
  // Élargissement du bout : abri bas, toit de tôle, deux lanternes.
  parts.push(teinter(new BoxGeometry(9, 0.16, 11).translate(0, haut + 0.02, bout + 4), '#8a7d6d'));
  for (const s of [-1, 1]) for (const d of [0, 9]) parts.push(teinter(new CylinderGeometry(0.2, 0.22, haut + 5, 6, 1, true).translate(s * 4, haut / 2 - 2.6, bout + d), '#4b4137'));
  parts.push(teinter(new BoxGeometry(4, 2.5, 3.4).translate(1.5, haut + 1.3, bout + 2.4), '#c8d3d0'));
  for (const s of [-1, 1]) parts.push(teinter(new BoxGeometry(4.7, 0.09, 2.3).rotateX(s * 0.42).translate(1.5, haut + 2.95, bout + 2.4 + s * 0.98), '#7c3b2c'));
  for (const z of [debut - 30, debut - 62, bout + 8]) {
    parts.push(teinter(new CylinderGeometry(0.05, 0.06, 3, 5, 1, true).translate(1.95, haut + 1.6, z), '#3d3a36'));
    parts.push(teinter(new BoxGeometry(0.24, 0.3, 0.24).translate(1.95, haut + 3.1, z), '#ffc98a', -1.4));
  }
  return fondre(parts);
}

/** Coin de plage : trois parasols, leurs serviettes. */
export function parasolGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const [x, z, a, b] of [[0, 0, '#d9472f', '#f3ead6'], [3.4, 1.6, '#1f7f92', '#f3ead6'], [-2.9, 2.3, '#e8b23a', '#f6f0e2']] as const) {
    const [toile, creme] = [new Color(a), new Color(b)];
    parts.push(teinter(new CylinderGeometry(0.03, 0.03, 2.5, 5, 1, true).translate(x, 1.05, z), '#e7e2d6'));
    parts.push(teinter(new ConeGeometry(1.35, 0.5, 8, 1, true).toNonIndexed().rotateX(0.14).translate(x, 2.2, z), (i) => (Math.floor(i / 6) % 2 ? creme : toile)));
    parts.push(teinter(new BoxGeometry(0.8, 0.05, 1.8).translate(x + 0.9, 0.05, z + 0.2), a));
    parts.push(teinter(new BoxGeometry(0.8, 0.05, 1.8).translate(x - 0.6, 0.05, z + 0.4), b));
  }
  return fondre(parts);
}

/** Râtelier de cinq planches de surf, debout contre une barre de bois ; elles regardent vers +Z. */
export function planchesGeometry(): BufferGeometry {
  const parts = [
    teinter(new BoxGeometry(3.6, 0.12, 0.12).translate(0, 1.35, -0.2), '#7a5a3d'),
    ...[-1.7, 1.7].map((x) => teinter(new BoxGeometry(0.12, 1.7, 0.12).translate(x, 0.6, -0.2), '#6b4c33')),
  ];
  const teintes = [['#f2efe4', '#d9472f'], ['#1f8a9c', '#f2efe4'], ['#f0c04a', '#2b3f5c'], ['#f2efe4', '#1f7f92'], ['#e2703a', '#f6ecd4']] as const;
  for (const [k, [fond, bande]] of teintes.entries()) {
    const l = 2.05 + 0.3 * tirage(k + 3);
    const poser = (g: BufferGeometry) => g.rotateX(-0.12).translate(-1.4 + k * 0.7, l / 2 - 0.05, 0);
    parts.push(teinter(poser(new SphereGeometry(1, 10, 6).scale(0.27, l / 2, 0.045)), fond));
    parts.push(teinter(poser(new PlaneGeometry(0.09, l * 0.86).translate(0, 0, 0.05)), bande));
  }
  return fondre(parts);
}
