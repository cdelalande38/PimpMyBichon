// La promenade suit la pente du trottoir. Seules les coques utilisent le niveau du bassin.
import type { Promenade } from '../../data/mapTypes.ts';
import type { Lot } from './littoral.ts';
type Point = [number, number, number];
const CALCAIRE = '#ead6b9';
const FONTE = '#263738';
const TECK = '#c58451';
const BLANC = '#fff6db';

export function amenagerPort(parc: Promenade, port: NonNullable<Promenade['port']>, lot: Lot, arbres: [number,number][]) {
  const { ici, placer, face, bloc } = lot;
  for (const [i, [s,r]] of port.voiliers.entries()) {
    if (!ici(s)) continue;
    placer(s, r, port.niveau);
    const voile = ['#225570','#941e28','#e9d8b0','#147880'][i%4]!;
    const taille = 0.87 + ((s*3)%11)*0.024;
    const sommet = 16.8*taille;
    // Coque effilée en cinq couples et liston de couleur le long du pont.
    const couples = [[-6.1,0.12],[-3.4,1.64],[0,2.1],[4.5,1.96],[5.9,1.71]] as const;
    for (let k=1; k<couples.length; k++) {
      const [x,a] = couples[k-1]!, [y,b] = couples[k]!;
      for (const cote of [-1,1]) {
        const u = cote*a, v = cote*b;
        face([[x,-0.6,u*0.52],[y,-0.6,v*0.52],[y,1.1,v],[x,1.1,u]],BLANC);
        face([[x,1.1,u],[y,1.1,v],[y,1.32,v],[x,1.32,u]],voile);
      }
      face([[x,1.32,a],[y,1.32,b],[y,1.32,-b],[x,1.32,-a]],CALCAIRE);
    }
    bloc(0.52,1.66,0,6.1,0.72,3.15,BLANC);
    bloc(0.6,2.28,0,5.4,0.62,2.87,'#1c3747');
    bloc(0.55,2.64,0,5.8,0.15,3.12,BLANC);
    for (const x of [-1.4,0.65,2.8]) bloc(x,2.24,0,0.1,0.64,2.93,BLANC);
    bloc(-1.35,sommet/2+1.3,0,0.18,sommet-2.6,0.18,BLANC);
    bloc(-1.35,sommet,0,0.14,0.21,0.14,BLANC,0,1.8);
    bloc(1.43,3.36,0,5.7,0.42,0.46,voile);
    for (const h of [0.55,0.75]) bloc(-1.35,h*sommet,0,0.09,0.11,4.7,BLANC);
    for (const x of [-5.95,5.8]) {
      face([[x,1.3,0],[x+0.07,1.3,0],[-1.31,sommet-0.26,0],[-1.38,sommet-0.26,0]],FONTE);
    }
    face([[-1.35,sommet-0.27,0],[-1.35,sommet-1.11,0],[0.68,sommet-0.87,0.39]],voile);
  }
  for (let s = parc.debut; s < parc.fin; s += 4) {
    if (!ici(s)) continue;
    placer(s,13);
    // Dalles, mur de soutènement et main courante partagent exactement les
    // mêmes sections, y compris au changement de tronçon. Les extrémités
    // des lisses entrent dans les piliers, sans faces coplanaires.
    const fin = Math.min(4, parc.fin - s);
    face([[-fin,0,6.45],[0,0,6.45],[0,0,-0.23],[-fin,0,-0.23]], CALCAIRE, 0, true);
    for (const z of [-0.23,6.45]) {
      face([[-fin,-1.25,z],[0,-1.25,z],[0,0,z],[-fin,0,z]], '#9a8168');
    }
    for (const x of [0,-fin]) {
      if (s-x === parc.debut || s-x === parc.fin) {
        face([[x,-1.25,-0.23],[x,-1.25,6.45],[x,0,6.45],[x,0,-0.23]], CALCAIRE);
      }
    }
    bloc(-fin/2, 0.13, 0, fin-0.18, 0.3, 0.46, CALCAIRE);
    bloc(-fin/2, 0.33, 0, fin-0.18, 0.1, 0.54, BLANC);
    bloc(-fin/2, 1.17, 0, fin-0.18, 0.09, 0.11, FONTE);
    bloc(-fin/2, 0.61, 0, fin-0.18, 0.046, 0.074, FONTE);
    for (let k = 1; k < 10; k++) {
      const x = -fin*k/10;
      face([[x,0.37,0],[x+0.043,0.37,0],[x+0.043,1.14,0],[x,1.14,0]], FONTE);
    }
    if (s+fin === parc.fin) {
      bloc(-fin,0.56,0,0.53,1.18,0.56,CALCAIRE);
      bloc(-fin,1.2,0,0.68,0.14,0.68,BLANC);
    }
    bloc(0,0.56,0,0.53,1.18,0.56,CALCAIRE);
    bloc(0,1.2,0,0.68,0.14,0.68,BLANC);
    bloc(0,0.13,0,0.64,0.26,0.68,'#b49a7c');
    if ((s-parc.debut)%12 === 0) {
      bloc(0,1.32,0,0.42,0.12,0.42,FONTE);
      bloc(0,1.61,0,0.31,0.48,0.31,BLANC,0,0.63);
      for (const x of [-0.15,0.15]) bloc(x,1.61,0.16,0.035,0.5,0.035,FONTE);
      bloc(0,1.91,0,0.47,0.13,0.47,FONTE);
      bloc(0,2.02,0,0.2,0.1,0.2,FONTE);
    }
  }
  // Fosses à grille octogonale autour des troncs réellement conservés.
  for (const [s,r] of arbres) {
    placer(s,r);
    const bord = (k: number, rayon: number): Point =>
      [rayon*Math.cos(k*Math.PI/4),0.025,rayon*Math.sin(k*Math.PI/4)];
    for (let k=0;k<8;k++) {
      face([[0,0.025,0],bord(k+1,0.64),bord(k,0.64)],'#392c21');
      face([bord(k,0.64),bord(k+1,0.64),bord(k+1,0.73),bord(k,0.73)],FONTE);
      const barre = [bord(k,0.18),bord(k,0.64),bord(k+0.07,0.64),bord(k+0.23,0.18)];
      for (const p of barre) p[1] += 0.016;
      face(barre,'#766954');
    }
  }
  for (const s of port.bancs) {
    if (!ici(s)) continue;
    placer(s,9.3);
    for (const x of [-0.88,0.88]) {
      bloc(x,0.13,0,0.12,0.72,0.47,FONTE);
      bloc(x,0.75,-0.21,0.085,0.58,0.08,FONTE);
      bloc(x,0.7,0.02,0.095,0.065,0.54,FONTE);
    }
    for (let i=0; i<4; i++) {
      bloc(0,0.51,i*0.13-0.18,2.21,0.07,0.111,TECK);
      bloc(0,0.65+i*0.11,-0.16,2.21,0.092,0.055,TECK);
    }
    // Jardinière en pierre avec rosettes lancéolées.
    placer(s-1.94,9.36);
    bloc(0,0.25,0,0.9,0.55,0.86,CALCAIRE);
    bloc(0,0.085,0,0.96,0.17,0.92,'#af8865');
    bloc(0,0.56,0,1.03,0.14,0.96,BLANC);
    bloc(0,0.64,0,0.87,0.04,0.81,'#523826');
    for (let j=0; j<24; j++) {
      const angle = j*2.4, x = Math.cos(angle), z = Math.sin(angle);
      const longueur = 0.24 + 0.62*(j%8)/8;
      const bout: Point = [x*longueur,1.66-longueur*0.78,z*longueur];
      const milieu: Point = [x*0.31,0.96,z*0.31];
      for (const cote of [-1,1]) {
        const bord: Point = [x*0.35+z*0.146*cote,0.93,z*0.35-x*0.146*cote];
        const teinte = cote < 0 ? '#356d5b' : (j%3 ? '#70ae75' : '#a9bd63');
        face([[0,0.62,0],bord,milieu],teinte);
        face([milieu,bord,bout],teinte);
      }
      // Grappes de laurier-rose, avec des pétales orientés en éventail.
      if (j%3 === 0) {
        const h = 1.33 + 0.16*Math.sin(j+s), a = x*0.42, b = z*0.42;
        face([[0,0.76,0],[a,h,b],[a+0.035,h,b+0.023]],'#526128');
        for (let k=0;k<5;k++) {
          const u = Math.cos(k*1.257), v = Math.sin(k*1.257);
          face([[a,h-0.09,b],[a+0.16*u,h+0.046,b+0.16*v],
            [a+0.12*u-0.14*v,h+0.115,b+0.12*v+0.14*u]],k%2 ? '#f74e72' : '#ff998b');
        }
      }
    }
  }
}
