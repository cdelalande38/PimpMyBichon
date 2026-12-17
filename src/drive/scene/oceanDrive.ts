// Accessoires fixes du front de mer. Vue depuis la chaussée, x va vers la
// gauche et -z vers la rue. Les panneaux ont une épaisseur, les tubes sont
// dans le même lot opaque que leur support, y compris dans le reflet du sol.
import { Color } from 'three';
import type { Promenade } from '../../data/mapTypes.ts';
import type { Lot } from './littoral.ts';

const ivoire = '#ffefce', laiton = '#c28e49', verre = '#123141';
const styles = [
  ['#1a616b','#48f8ea','#93dcd1'], ['#90314e','#ff4879','#ffb3a1'],
  ['#2b416d','#ffa75a','#a3c6e7'], ['#624371','#ec76ff','#ffd9ad'],
] as const;

const avance = (r: number) => Math.min(3.4, -r - 6.8);

// Une source au centre des tubes cintrés. Le moteur applique le même fondu
// que pour les enseignes et conserve son plafond de six sources actives.
export function lumiereMarquises(parc: Promenade, from: number, to: number): number[] {
  const sources: number[] = [];
  const [tx, tz] = parc.direction;
  const [px, py, pz] = parc.origine;
  const couleur = new Color();
  for (const [i, [s, r]] of (parc.hotels ?? []).entries()) {
    if (s < from || s >= to) continue;
    const d = s - parc.repere, v = r + avance(r) - 0.25;
    couleur.set(styles[i % styles.length]![1]).multiplyScalar(1.08);
    sources.push(px + d*tx - v*tz, py + 2.8, pz + d*tz + v*tx, couleur.r, couleur.g, couleur.b);
  }
  return sources;
}

export function oceanDrive(hotels: NonNullable<Promenade['hotels']>, lot: Lot) {
  const { ici, placer, face, bloc } = lot;
  // Rosettes de bord de plage, en touffes irrégulières entre chaussée et piste.
  // Une feuille a une nervure, une face éclairée et une face en retrait.
  for (let s=244;s<744;s+=6) {
    if (!ici(s) || Math.sin(s*3.1)<-0.32) continue;
    placer(s,7.85+0.38*Math.cos(s));
    for (let j=0;j<3;j++) {
      const x = j*0.89, z = 0.3*Math.cos(s+j);
      for (let k=0;k<12;k++) {
        const a = k*2.4+s+j;
        const rayon = (0.25+0.033*k)*(1+0.31*Math.sin(s+j));
        const dx = Math.cos(a), dz = Math.sin(a);
        const h = (0.81-0.041*k)*(1+0.33*Math.sin(s+j));
        const pied: [number,number,number] = [x,-0.05,z];
        const pointe: [number,number,number] = [x+rayon*dx,h,z+rayon*dz];
        const milieu = (b: number): [number,number,number] =>
          [x+0.38*rayon*dx+b*dz,0.68*h+0.07-Math.abs(b)*0.45,z+0.38*rayon*dz-b*dx];
        face([pied,milieu(-0.094),pointe,milieu(0)],k%3 ? '#467641' : '#81a640');
        face([pied,milieu(0),pointe,milieu(0.094)],k%3 ? '#255e45' : '#648740');
      }
    }
  }
  for (const [i,[s,r,largeur]] of hotels.entries()) {
    if (!ici(s)) continue;
    placer(s,r);
    const [fonce,neon,enduit] = styles[i%styles.length]!;
    const tour = i%3 !== 1;
    const haut = tour ? 9.2 : 7.6;
    const demi = largeur/2;
    // Un bandeau en relief à gradins, une corniche profonde et deux ailes.
    bloc(0,6.08,0.12,largeur,0.65,0.76,enduit);
    bloc(0,6.39,-0.12,largeur+0.12,0.14,0.72,ivoire);
    for (const signe of [-1,1]) {
      const x = signe*(demi-0.31);
      bloc(x,3.05,0.06,0.57,6.1,0.69,enduit);
      bloc(x,0.44,-0.24,0.67,0.93,0.34,fonce);
      bloc(x,4.87,-0.303,0.12,2.38,0.07,ivoire);
      bloc(x,4.87,-0.35,0.049,2.29,0.035,neon,0,-1.3);
      // Ailettes superposées, en retrait vers le sommet.
      for (let j=0;j<3;j++) {
        const w = Math.min(demi-0.32, 3.42-j*0.68);
        bloc(signe*w*0.5,6.53+j*0.29,0.56,w,0.28,1.52,j===1 ? enduit : ivoire);
      }
    }
    // Portique vitré. Deux vantaux et leurs poignées, impostes en laiton.
    bloc(0,1.47,-0.48,3.52,3.04,1.47,verre);
    for (const signe of [-1,1]) {
      bloc(signe*1.6,1.38,-1.34,0.28,2.85,0.47,ivoire);
      bloc(signe*0.98,1.25,-1.23,0.065,2.5,0.07,laiton);
      bloc(signe*0.12,1.11,-1.29,0.043,0.64,0.07,laiton);
      bloc(signe*1.58,1.8,-1.59,0.12,0.48,0.09,'#fff7dd',0,0.4);
    }
    bloc(0,1.2,-1.23,0.053,2.4,0.07,laiton);
    bloc(0,2.34,-1.23,3.25,0.08,0.07,laiton);
    // Hall derrière les portes. Les impostes et les reflets du plafond
    // restent en retrait des poignées et des traverses en laiton.
    const panneau = (x: number, y: number, z: number, w: number, h: number, teinte: string, em = 0) =>
      face([[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z]],teinte,em);
    for (const cote of [-1,1]) {
      panneau(0.5*cote,1.22,-1.22,0.87,2.1,'#214450',-0.058);
      panneau(0.5*cote,0.14,-1.25,0.87,0.16,laiton);
      panneau(0.5*cote,2.51,-1.24,0.86,0.23,'#ffb764',-0.27);
      panneau(1.22*cote,1.37,-1.22,0.35,2.5,'#e69b4c',-0.12);
      for (let j=0;j<4;j++) {
        const x = cote*(1.09+j*0.085);
        panneau(x,1.37,-1.234,0.029,2.5,verre);
      }
      for (let j=0;j<3;j++) {
        panneau(0.5*cote,2.13-j*0.14,-1.226,0.75-0.18*j,0.024,ivoire,-0.23);
      }
      panneau(0.75*cote,1.25,-1.226,0.028,1.34,neon,-0.16);
      panneau(0.63*cote,1.25,-1.226,0.027,1.06,neon,-0.11);
      panneau(1.6*cote,0.21,-1.582,0.29,0.42,laiton);
      panneau(1.6*cote,0.42,-1.585,0.29,0.052,fonce);
      for (let j=0;j<4;j++) panneau(cote*(demi-0.31),1.3+0.12*j,-0.29,0.57,0.039,fonce);
    }
    // Mât central et rosace en éventail sur fond de céramique émaillée.
    bloc(0,(haut+3)/2,-0.38,2.68,haut-3,1.35,enduit);
    bloc(0,(haut+3)/2,-1.09,2.12,haut-3.18,0.12,fonce);
    for (let j=-2;j<=2;j++) {
      const h = haut+0.98-0.54*Math.abs(j);
      bloc(j*0.44,(h+6.05)/2,-1.16,0.26,h-6.05,0.22,ivoire);
      bloc(j*0.44,(h+6.05)/2,-1.29,0.085,h-6.15,0.04,neon,0,-2.1);
    }
    for (let j=-4;j<=4;j++) {
      const a = j*0.26;
      const rayon = 1.01-0.042*Math.abs(j);
      const x = Math.sin(a)*rayon, y = 4.54+Math.cos(a)*rayon;
      face([[-0.022,4.44,-1.18],[0.022,4.44,-1.18],[x+0.082,y,-1.18],[x-0.082,y,-1.18]],j%2 ? laiton : neon,j%2 ? 0 : -1.6);
    }
    // Marquise cintrée, trois filets lumineux et soffite en retrait.
    const nez = avance(r);
    bloc(0,3.03,-(nez-0.48)/2,4.88,0.76,nez-0.48,fonce);
    for (let j=0;j<8;j++) {
      const bord = (k: number, y: number): [number,number,number] => {
        const a = (k-4)*Math.PI/8;
        return [2.44*Math.sin(a),y,0.49-nez-0.54*Math.cos(a)];
      };
      for (const [y,h,teinte,em] of [[2.66,0.97,fonce,0],[2.72,0.06,neon,-2.6],[3.3,0.055,neon,-1.9],[3.48,0.15,ivoire,0]] as const) {
        const p = (k: number, t: number) => {
          const v = bord(k,t);
          if (y>2.66) v[2]-=0.024;
          return v;
        };
        face([p(j,y),p(j+1,y),p(j+1,y+h),p(j,y+h)],teinte,em);
      }
      face([bord(j,2.66),bord(j+1,2.66),[0,2.66,0.49-nez]],laiton);
      face([bord(j,3.63),bord(j+1,3.63),[0,3.63,0.49-nez]],ivoire);
    }
    for (let j=-3;j<=3;j++) {
      const z = 0.43-nez-0.54*Math.sqrt(1-(j*0.19)**2);
      bloc(j*0.46,3.04,z,0.13,0.13,0.06,ivoire,0,0.52);
    }
  }
}
