// @ts-check
// Calcul dans le repère commun de la carte, avant la conversion en flottants locaux des GLB.
import { genreDuPied } from './genres.mjs';

/** @typedef {import('./maillage.mjs').Assembleur} Maillage */
/** @typedef {Map<import('./maillage.mjs').Role, Maillage>} Troncon */

/**
 * Les deux copies d'une rangée de bord doivent éclairer de la même façon.
 * Ne jamais souder les rôles entre eux (arête vive du trottoir), ni les
 * sommets de deux routes qui se croisent à des niveaux différents.
 * @param {Troncon[]} troncons
 * @param {boolean} boucle
 */
export function raccorderNormales(troncons, boucle) {
  if (!troncons.length) return;
  for (const role of /** @type {const} */ (['chaussee', 'accotement', 'terrain'])) {
    /** @param {number[]} p @param {number} i */
    const cle = (p, i) => [0, 1, 2].map(k => Math.round((p[i+k] ?? 0)*1000)).join('/');
    const lots = troncons.map(t => t.get(role));
    for (const m of lots) if (m) m.normalesReliees = m.normales(role === 'terrain');
    for (let j = 1; j < lots.length + Number(boucle); j++) {
      const a = lots[j-1], b = lots[j % lots.length];
      if (!a?.normalesReliees || !b?.normalesReliees) continue;
      const na = a.normalesReliees, nb = b.normalesReliees;
      /** @type {Map<string,number>} */
      const points = new Map();
      for (let i=0; i<a.pos.length; i+=3) points.set(cle(a.pos,i), i);
      for (let i=0; i<b.pos.length; i+=3) {
        const k = points.get(cle(b.pos,i));
        if (k === undefined) continue;
        const x = (na[k] ?? 0)+(nb[i] ?? 0);
        const y = (na[k+1] ?? 0)+(nb[i+1] ?? 0);
        const z = (na[k+2] ?? 0)+(nb[i+2] ?? 0);
        const l = Math.hypot(x,y,z);
        if (l < 0.001) continue;
        na[k] = nb[i] = x/l;
        na[k+1] = nb[i+1] = y/l;
        na[k+2] = nb[i+2] = z/l;
      }
    }
  }
}

// Même graine que facadeAttribute (abri.ts), avec la précision locale des
// sommets reçus par Three. Teinte des bandeaux et des stores, en lumière linéaire.
/** @param {number} bas @param {number} haut @param {number} origine */
function couleur(bas, haut, origine) {
  if (genreDuPied(bas) !== 0 || haut-bas < 3.8) return [0,0,0];
  if (haut-bas < 8.5) return [0.78,0.42,0.18];
  const a = Math.fround(bas-origine)+origine, b = Math.fround(haut-origine)+origine;
  const h = Math.sin(a*12.9898 + b*78.233)*43758.5453;
  const s = Math.fround(Math.min(0.999,h-Math.floor(h))) * 7.31;
  const t = s-Math.floor(s);
  return t < 0.28 ? [0.04,0.64,0.88] : t < 0.52 ? [1,0.095,0.19] : t < 0.78 ? [1,0.46,0.13] : [0.33,0.23,1];
}

/**
 * Distance exacte au segment de façade le plus proche dans un rayon de 8 m.
 * L'index porte sur la carte entière pour que les deux côtés d'un raccord
 * voient les mêmes façades, y compris au chargement du premier tronçon.
 * @param {Troncon[]} troncons
 * @param {number[]} originesY
 * @param {Array<{ p: number[], q: number[], bas: number, haut: number, rgb: number[] }>} [autres] pans d'un bâti sans rôle « mur », et leur lumière
 */
export function eclairerAbords(troncons, originesY, autres = []) {
  const rayon = 8;
  /** @typedef {{x:number,z:number,dx:number,dz:number,inv:number,bas:number,haut:number,rgb:number[]}} Pan */
  /** @type {Map<string,Pan[]>} */
  const grille = new Map();
  /** @param {number} x */
  const cellule = x => Math.floor(x/rayon);
  /** @param {number} x @param {number} z @param {number} u @param {number} v @param {number} bas @param {number} haut @param {number[]} rgb */
  const ranger = (x,z,u,v,bas,haut,rgb) => {
    const dx=u-x, dz=v-z;
    if (dx*dx+dz*dz < 0.01) return;
    const pan = { x,z,dx,dz,bas,haut,inv:1/(dx*dx+dz*dz),rgb };
    for (let i=cellule(Math.min(x,u))-1; i<=cellule(Math.max(x,u))+1; i++) {
      for (let j=cellule(Math.min(z,v))-1; j<=cellule(Math.max(z,v))+1; j++) {
        const key=i+'/'+j;
        const liste=grille.get(key);
        if (liste) liste.push(pan);
        else grille.set(key,[pan]);
      }
    }
  };
  for (const { p, q, bas, haut, rgb } of autres) ranger(p[0] ?? 0,p[1] ?? 0,q[0] ?? 0,q[1] ?? 0,bas,haut,rgb);
  troncons.forEach((t,c) => {
    const p = t.get('mur')?.pos;
    if (!p) return;
    // Un pan est un quad, deux pieds suivis des deux sommets.
    for (let k=0; k+11<p.length; k+=12) {
      const bas=p[k+1] ?? 0, haut=p[k+7] ?? 0;
      ranger(p[k] ?? 0,p[k+2] ?? 0,p[k+3] ?? 0,p[k+5] ?? 0,bas,haut,couleur(bas,haut,originesY[c] ?? 0));
    }
  });
  for (const t of troncons) for (const role of /** @type {const} */ (['terrain','accotement'])) {
    const m=t.get(role);
    if (!m) continue;
    const p=m.pos;
    const data=new Uint8Array(4*p.length/3);
    for (let k=0, i=0; k<p.length; k+=3, i+=4) {
      const x=p[k] ?? 0, y=p[k+1] ?? 0, z=p[k+2] ?? 0;
      let min=rayon*rayon;
      for (const a of grille.get(cellule(x)+'/'+cellule(z)) ?? []) {
        // Éviter les fuites à travers la voûte des tunnels et les ponts.
        if (y<a.bas-1.2 || y>a.haut) continue;
        const dx=x-a.x, dz=z-a.z;
        const u=Math.max(0, Math.min(1,(dx*a.dx+dz*a.dz)*a.inv));
        const d2=(dx-u*a.dx)**2+(dz-u*a.dz)**2;
        if (d2>=min) continue;
        min=d2;
        const rebond = 255 * Math.max(0, 1-d2/64)**2 / (1+d2*0.095);
        for(let l=0;l<3;l++) data[i+l]=Math.round((a.rgb[l] ?? 0)*rebond);
      }
      data[i+3]=Math.round(255*(1-Math.sqrt(min)/rayon));
    }
    m.rebond=data;
  }
}
