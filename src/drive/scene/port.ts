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
  // À plus de 80 m, les petites pièces du gréement ne couvrent que
  // quelques pixels. Une face double suit le bordé, sans boîte cachée.
  const profil = (x:number,y:number,z:number,w:number,h:number,teinte:string,lumiere=0) => {
    const a = x-w/2, b = x+w/2, bas = y-h/2, haut = y+h/2;
    face([[a,bas,z],[b,bas,z],[b,haut,z],[a,haut,z]],teinte,lumiere);
  };
  for (const [i, [s,r]] of port.voiliers.entries()) {
    if (!ici(s)) continue;
    placer(s, r, port.niveau);
    const voile = ['#225570','#941e28','#e9d8b0','#147880'][i%4]!;
    const taille = 0.87 + ((s*3)%11)*0.024;
    const sommet = 16.8*taille;
    // Ponton flottant côté terre. Les filins et les défenses rejoignent
    // le bordé dans le repère du voilier, au niveau constant du bassin.
    bloc(0,0.31,3.98,14.4,0.49,1.92,'#57463d');
    bloc(0,0.60,3.98,14.5,0.13,2.0,TECK);
    for (const x of [-6.85,-3.4,3.4,6.85]) {
      profil(x,0.45,3.25,0.32,2.12,FONTE);
      profil(x,1.48,3.28,0.36,0.21,BLANC);
      face([[x,1.17,3.05],[x,1.23,3.05],[x*0.78,1.35,1.53],[x*0.78,1.29,1.53]],'#eee1c5');
    }
    for (const x of [-2.9,0,3.9]) {
      profil(x,0.63,2.23,0.35,1.04,BLANC);
      profil(x,1.20,2.23,0.13,0.16,FONTE);
    }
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
    for (const [x, largeur] of [[-6.1,0.12],[5.9,1.71]] as const) {
      face([[x,-0.6,-largeur*0.52],[x,-0.6,largeur*0.52],[x,1.32,largeur],[x,1.32,-largeur]],BLANC);
    }
    bloc(0.52,1.66,0,6.1,0.72,3.15,BLANC);
    bloc(0.6,2.28,0,5.4,0.62,2.87,'#1c3747');
    bloc(0.55,2.64,0,5.8,0.15,3.12,BLANC);
    for (const x of [-1.4,0.65,2.8]) bloc(x,2.24,0,0.1,0.64,2.93,BLANC);
    profil(-1.35,sommet/2+1.3,0,0.18,sommet-2.6,BLANC);
    profil(-1.35,sommet,0.04,0.14,0.21,BLANC,1.8);
    profil(1.43,3.36,0.09,5.7,0.42,voile);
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
    // Extrémités noyées dans les piliers. Garder les quatre faces
    // longitudinales, avec des normales distinctes sur chaque arête.
    const lisse = (y:number,h:number,d:number,teinte:string) => {
      const a = -fin+0.09, b = -0.09, z = d/2, bas = y-h/2, haut = y+h/2;
      profil(-fin/2,y,z,fin-0.18,h,teinte);
      profil(-fin/2,y,-z,fin-0.18,h,teinte);
      face([[a,haut,z],[b,haut,z],[b,haut,-z],[a,haut,-z]],teinte);
      face([[a,bas,-z],[b,bas,-z],[b,bas,z],[a,bas,z]],teinte);
    };
    lisse(0.13,0.3,0.46,CALCAIRE);
    lisse(0.33,0.1,0.54,BLANC);
    lisse(1.17,0.09,0.11,FONTE);
    lisse(0.61,0.046,0.074,FONTE);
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
