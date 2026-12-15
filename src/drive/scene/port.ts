// Accessoires assemblés dans le même lot que la promenade. Le relief échantillonné
// place le mobilier à terre, le niveau du bassin est commun à toutes les coques.
import type { Promenade } from '../../data/mapTypes.ts';
import type { Lot } from './littoral.ts';
type Point = [number, number, number];
const CALCAIRE = '#ead6b9';
const FONTE = '#263738';
const TECK = '#c58451';
const BLANC = '#fff6db';

export function amenagerPort(parc: Promenade, port: NonNullable<Promenade['port']>, lot: Lot) {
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
    // Muret, garde-corps et lanternes à intervalles réguliers. Les fondations
    // se recouvrent pour absorber les petites différences de pente du terrain.
    bloc(-2, -0.07, 0, 4.01, 0.78, 0.46, CALCAIRE);
    bloc(-2, 0.33, 0, 4, 0.1, 0.54, BLANC);
    bloc(-2, 1.17, 0, 4.04, 0.09, 0.11, FONTE);
    bloc(-2, 0.61, 0, 4.04, 0.046, 0.074, FONTE);
    for (let k = 1; k < 10; k++) {
      const x = -0.4*k;
      face([[x,0.37,0],[x+0.043,0.37,0],[x+0.043,1.14,0],[x,1.14,0]], FONTE);
    }
    bloc(0,0.41,0,0.53,1.59,0.56,CALCAIRE);
    bloc(0,1.2,0,0.68,0.14,0.68,BLANC);
    if ((s-parc.debut)%12 === 0) {
      bloc(0,1.32,0,0.42,0.12,0.42,FONTE);
      bloc(0,1.61,0,0.31,0.48,0.31,BLANC,0,0.63);
      bloc(0,1.91,0,0.47,0.13,0.47,FONTE);
      bloc(0,2.02,0,0.2,0.1,0.2,FONTE);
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
    bloc(0,0.14,0,0.9,0.8,0.86,CALCAIRE);
    bloc(0,0.56,0,1.03,0.14,0.96,BLANC);
    bloc(0,0.64,0,0.87,0.04,0.81,'#523826');
    for (let j=0; j<38; j++) {
      const angle = j*2.4, x = Math.cos(angle), z = Math.sin(angle);
      const longueur = 0.24 + 0.62*(j%8)/8;
      const bout: Point = [x*longueur,1.66-longueur*0.78,z*longueur];
      const milieu: Point = [x*0.31,0.96,z*0.31];
      for (const cote of [-1,1]) {
        const bord: Point = [x*0.35+z*0.146*cote,0.93,z*0.35-x*0.146*cote];
        const teinte = cote < 0 ? '#3c7f5a' : '#74ac68';
        face([[0,0.62,0],bord,milieu],teinte);
        face([milieu,bord,bout],teinte);
      }
    }
  }
}
