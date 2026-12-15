// Relief des façades ordinaires. On prolonge le lot de murs du tronçon une fois
// le relief de collision et les enseignes calculés. Ni appel de dessin ni matériau
// de plus. Le type 5 de pmbFacade marque la corniche, le 6 le bandeau des vitrines.
import { BufferAttribute, type BufferGeometry } from 'three';

export const MAX_BANDEAUX = 160;
export const MAX_TERRASSES = 220;

export function ajouterCorniches(mur: BufferGeometry, origineY: number, terrasses = false): number {
  const pos = mur.getAttribute('position');
  const normal = mur.getAttribute('normal');
  const facade = mur.getAttribute('pmbFacade');
  if (mur.index || !normal || !facade) return 0;
  const points: number[] = [];
  const normales: number[] = [];
  const donnees: number[] = [];
  // Chaque pan a exactement une arête haute. L'ordre des deux sommets
  // sur le triangle donne la tangente, et donc la normale sortante.
  let count = 0;
  let reliefs = 0;
  for (let i = 0; i + 2 < pos.count && count < MAX_BANDEAUX; i += 3) {
    const bas = facade.getX(i);
    const haut = facade.getY(i);
    const seed = facade.getZ(i);
    if (seed >= 1 || haut - bas < (terrasses ? 3.8 : 5)) continue;
    const enHaut = (j: number) => Math.abs(pos.getY(j) + origineY - haut) < 0.01;
    const a = enHaut(i) ? (enHaut(i + 1) ? i : i + 2) : i + 1;
    const b = a === i + 2 ? i : a + 1;
    if (!enHaut(a) || !enHaut(b)) continue;
    const x = pos.getX(a),
      z = pos.getZ(a);
    const dx = pos.getX(b) - x,
      dz = pos.getZ(b) - z;
    const longueur = Math.hypot(dx, dz);
    if (longueur < 3.2) continue;
    const tx = dx / longueur,
      tz = dz / longueur;
    const nx = tz,
      nz = -tx;
    const bande = (y: number, epaisseur: number, avance: number, genre: number, retrait = 0.02, fond = 0, chute = 0) => {
      if (genre <= 6 && count >= MAX_BANDEAUX) return;
      const pente = chute / (avance - fond);
      const coef = 1 / Math.hypot(1, pente);
      const hauteur = y - origineY;
      // Coordonnées locales des huit coins du bandeau en saillie.
      const face = (a: number, b: number, c: number, d: number, ux: number, uy: number, uz: number) => {
        for (const k of [a, b, c, a, c, d]) {
          const s = k & 1 ? longueur - retrait : retrait;
          const r = k & 2 ? avance : fond;
          points.push(x + s * tx + r * nx, hauteur + (k & 4 ? epaisseur : 0) - (k & 2 ? chute : 0), z + s * tz + r * nz);
          normales.push(ux, uy, uz);
          donnees.push(y, y + epaisseur, genre + seed);
        }
      };
      face(2, 6, 7, 3, nx, 0, nz);
      face(4, 5, 7, 6, nx * pente * coef, coef, nz * pente * coef);
      face(0, 2, 3, 1, -nx * pente * coef, -coef, -nz * pente * coef);
      if (fond > 0) face(0, 1, 5, 4, -nx, 0, -nz);
      face(0, 4, 6, 2, -tx, 0, -tz);
      face(1, 3, 7, 5, tx, 0, tz);
      if (genre <= 6) count++;
      else reliefs++;
    };
    bande(haut - 0.32, 0.28, 0.31, 5);
    const h = haut - bas;
    if (h >= 8.5) bande(bas + (h < 26 ? 3.18 : 3.6), 0.38, 0.82, 6);
    if (!terrasses || longueur < 5.2 || reliefs + 2 > MAX_TERRASSES) continue;
    if (h < 8.5) {
      // Stores en deux pièces, toile inclinée et lambrequin à l'aplomb du trottoir.
      const store = bas + Math.min(3.43, h - 0.55);
      bande(store, 0.09, 1.48, 9, 0.24, 0, 0.63);
      bande(store - 0.88, 0.25, 1.48, 10, 0.24, 1.41);
      continue;
    }
    // Dalles et garde-corps vitrés. Les hauteurs suivent la même division des
    // étages que les baies (materiaux.ts). Conserver des façades lisses en alternance.
    const tour = h >= 26;
    if (tour && seed < 0.55) continue;
    const rdc = tour ? 4.6 : 4;
    const etages = Math.max(1, Math.round((h - rdc - 0.45) / (tour ? 3.4 : 3)));
    const pas = (h - rdc - 0.45) / etages;
    const retrait = Math.min(1.7, longueur * (0.05 + 0.08 * seed));
    for (let i = 0; i < Math.min(etages, 8) && reliefs + 2 <= MAX_TERRASSES; i += tour || seed < 0.46 ? 2 : 1) {
      const sol = bas + rdc + i * pas;
      bande(sol - 0.18, 0.19, 1.09, 7, retrait);
      bande(sol + 0.01, 0.88, 1.03, 8, retrait + 0.05, 0.97);
    }
  }
  if (!count) return 0;
  // Ces murs plats, sans index ni UV, ne portent que les trois attributs lus par le matériau.
  for (const [nom, suite] of [
    ['position', points],
    ['normal', normales],
    ['pmbFacade', donnees],
  ] as const) {
    const data = new Float32Array(pos.count * 3 + suite.length);
    data.set(mur.getAttribute(nom).array);
    data.set(suite, pos.count * 3);
    mur.setAttribute(nom, new BufferAttribute(data, 3));
  }
  mur.computeBoundingBox();
  mur.computeBoundingSphere();
  return count + reliefs;
}
