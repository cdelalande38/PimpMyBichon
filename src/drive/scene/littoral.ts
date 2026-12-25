// Parc en bord de mer sur une section rectiligne et plane.
// Le repère local a son axe X vers le sud et Z vers la chaussée. Le sable et le
// chemin du même repère sont directement dans la matière du sol, sans surépaisseur.
import { BufferAttribute, BufferGeometry, Color } from 'three';
import { amenagerPort } from './port.ts';
import type { MapChunk, MapRoute, Promenade } from '../../data/mapTypes.ts';

const CREME = '#fff2d6';
const BOIS = '#b38056';
const BLEU = '#166c84';
const CORAIL = '#f34945';
const CORAIL_PALE = '#f2b8a4';
const VITRE = '#184358';
type Point = [number, number, number];

export interface Lot {
  ici(s: number): boolean;
  placer(s: number, r: number, niveau?: number): void;
  bloc(x: number, y: number, z: number, w: number, h: number, d: number, teinte: string, pente?: number, lumiere?: number): void;
  face(points: Point[], teinte: string, lumiere?: number, dallage?: boolean): void;
}

/** Un seul lot opaque par tronçon, évacué avec le reste du décor. */
export function promenade(chunk: Pick<MapChunk, 'from' | 'to' | 'origin'>, parc: Promenade, route?: Pick<MapRoute, 'rail' | 'step'>, arbres: [number,number][] = []): BufferGeometry | null {
  const ici = (s: number) => s >= chunk.from && s < chunk.to;
  if (chunk.from >= parc.fin || chunk.to <= parc.debut) return null;
  const [tx, tz] = parc.direction;
  const [px, py, pz] = parc.origine;
  const points: number[] = [];
  const couleurs: number[] = [];
  const lumieres: number[] = [];
  const pave: number[] = [];
  const indices: number[] = [];
  const color = new Color();
  const [ox, oy, oz] = chunk.origin;
  // Le tablier se raccorde au trottoir (+14 cm), avec une petite lèvre en
  // pierre. Le rail complet est disponible même si le tronçon voisin manque.
  const niveauQuai = (s: number) => {
    if (!route) return py;
    const t = s / route.step;
    const i = Math.floor(t) * 3 + 1;
    const a = route.rail[i] ?? py, b = route.rail[i + 3] ?? a;
    return a + (b - a) * (t - Math.floor(t)) + 0.175;
  };
  let sud = 0, plage = 0, altitude = py, surQuai = false;
  function placer(s: number, r: number, niveau?: number) {
    sud = parc.repere - s;
    plage = r;
    surQuai = !!parc.port && niveau === undefined;
    altitude = niveau ?? py;
  }
  function face(p: Point[], teinte: string, lumiere = 0, dallage = false) {
    const k = points.length / 3;
    color.set(teinte);
    // Le banc et sa jardinière couvrent [s-2,5 ; s+1,1]. Le même
    // décalage sur les quatre coins évite un glissement des ombres.
    let banc = -100;
    if (dallage && parc.port) {
      const centre = parc.repere - sud + 2.8;
      for (const b of parc.port.bancs) if (Math.abs(b-centre)<Math.abs(banc-centre)) banc = b;
    }
    for (const [x, y, z] of p) {
      const u = x + sud, v = plage - z;
      const s = parc.repere - u;
      if (parc.port) pave.push(dallage ? s - parc.debut : 0, dallage ? v : 0, dallage ? s - banc : 0);
      points.push(px - ox - u * tx - v * tz, (surQuai ? niveauQuai(s) : altitude) + y - oy, pz - oz - u * tz + v * tx);
      couleurs.push(color.r, color.g, color.b);
      lumieres.push(lumiere);
    }
    indices.push(k, k + 1, k + 2);
    if (p.length === 4) indices.push(k, k + 2, k + 3);
  }
  // Volumes à pente constante pour les rampes et les auvents.
  function bloc(x: number, y: number, z: number, w: number, h: number, d: number, teinte: string, pente = 0, lumiere = 0) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, f = z + d / 2;
    const l = y - h / 2 - pente / 2, r = l + pente;
    const p: Point = [a,l,c], q: Point = [b,l,c], v: Point = [b,r,f], u: Point = [a,r,f];
    const P: Point = [a,l+h,c], Q: Point = [b,l+h,c], V: Point = [b,r+h,f], U: Point = [a,r+h,f];
    face([u,v,V,U], teinte, lumiere);
    face([q,p,P,Q], teinte, lumiere);
    face([v,q,Q,V], teinte, lumiere);
    face([p,u,U,P], teinte, lumiere);
    face([U,V,Q,P], teinte, lumiere);
    face([p,q,v,u], teinte, lumiere);
  }
  function cabine(couleur: string, bord: string) {
    // Pilotis et terrasse avec garde-corps. La rampe descend vers le chemin.
    for (const x of [-2.4, -1.02, 1.02, 2.4]) {
      for (const z of [-1.6, 2.15]) bloc(x, 0.71, z, 0.2, 1.52, 0.2, BOIS);
      bloc(x, 1.89, 2.15, 0.08, 0.92, 0.08, CREME);
    }
    bloc(0, 1.36, 0.32, 5.2, 0.28, 4.12, bord);
    bloc(0, 1.51, 0.32, 5.25, 0.075, 4.16, CREME);
    bloc(0, 0.74, 4.46, 1.93, 0.14, 4.23, BOIS, -1.52);
    for (const side of [-1, 1]) {
      for (const h of [1.92, 2.33]) bloc(1.71 * side,h,2.15,1.44,0.07,0.08,CREME);
      bloc(side, 1.58, 4.35, 0.09, 0.1, 4.42, CREME, -1.5);
      bloc(side, 0.42, 6.5, 0.1, 0.86, 0.1, bord);
      bloc(side * 2.35, 2.96, 1.28, 0.14, 2.85, 0.14, CREME);
    }
    // Caisse nervurée, baies panoramiques, double casquette et fanion.
    bloc(0, 2.14, -0.18, 4.45, 1.2, 2.96, couleur);
    for (let i = 0; i < 4; i++) bloc(0,1.71+i*0.26,-0.18,4.52,0.045,3.04,i === 1 ? CREME : bord);
    bloc(0, 2.74, -0.18, 4.74, 0.12, 3.2, CREME);
    bloc(0, 3.37, -0.18, 4.35, 1.15, 2.86, VITRE);
    for (let i = -2; i <= 2; i++) bloc(i*1.08, 3.37, 1.28, 0.095, 1.2, 0.09, CREME);
    bloc(0, 4.05, 0.12, 5.45, 0.26, 4.56, couleur, 0.42);
    bloc(0, 4.23, 0.12, 5.63, 0.11, 4.66, CREME, 0.42);
    bloc(0, 4.09, 2.36, 5.28, 0.07, 0.06, CREME, 0, 0.65);
    bloc(-1.6, 5.02, -0.23, 0.06, 2.18, 0.06, CREME);
    bloc(-0.88, 5.74, -0.23, 1.42, 0.64, 0.05, CORAIL);
    bloc(-0.88, 5.98, -0.23, 1.43, 0.13, 0.06, '#ffcb47');
  }
  function parasol(couleur: string) {
    bloc(0, 1.23, 0, 0.055, 2.5, 0.055, CREME);
    const bord = (i: number, y: number): Point => [1.57*Math.cos(i*Math.PI/6), y, 1.57*Math.sin(i*Math.PI/6)];
    for (let i = 0; i < 12; i++) {
      const a = bord(i,2.04), b = bord(i+1,2.04);
      const teinte = i % 2 ? CREME : couleur;
      face([[0,2.57,0],b,a], teinte);
      face([a,b,bord(i+1,1.86),bord(i,1.86)], teinte);
    }
    for (const x of [-0.62, 0.62]) {
      bloc(x,0.33,0.33,0.61,0.16,1.6,CREME);
      bloc(x,0.62,-0.58,0.61,0.1,0.4,couleur,-0.52);
    }
  }
  if (parc.port) {
    amenagerPort(parc, parc.port, { bloc, face, ici, placer }, arbres);
  } else {
    const postes = parc.postes ?? [];
    for (const [i,[s,r]] of postes.entries()) {
      if (!ici(s)) continue;
      placer(s,r);
      cabine(i % 2 ? CORAIL : '#39cec2', i % 2 ? '#91284a' : BLEU);
    }
    for (const [s,r] of parc.parasols ?? []) {
      if (!ici(s)) continue;
      placer(s,r);
      parasol(s % 2 ? CORAIL : '#17b6bb');
    }
    // Muret ondulé entre la promenade et le sable, ouvert au droit des postes ; veilleuses au ras des dalles.
    const pas = 1.5;
    const onde = (s: number) => 15.6 + 0.6 * Math.sin(s * 0.42);
    for (let k = 0; k * pas < parc.fin - parc.debut - 72; k++) {
      const s = parc.debut + 28 + k * pas;
      if (!ici(s) || postes.some(([p]) => Math.abs(p-s-pas/2) < 3)) continue;
      placer(s,0);
      // Coin du muret : x va vers les abscisses décroissantes, z vers la chaussée.
      const coin = (a: number, recul: number, y: number): Point => [-a*pas, y, -onde(s+a*pas)+recul];
      face([coin(1,0.2,-0.1),coin(0,0.2,-0.1),coin(0,0.2,0.46),coin(1,0.2,0.46)],CORAIL_PALE);
      face([coin(1,0.27,0.46),coin(0,0.27,0.46),coin(0,0.27,0.6),coin(1,0.27,0.6)],CREME);
      face([coin(1,0.27,0.6),coin(0,0.27,0.6),coin(0,-0.27,0.6),coin(1,-0.27,0.6)],CREME);
      if (k%4===0) face([coin(0.62,0.215,0.16),coin(0.38,0.215,0.16),coin(0.38,0.215,0.24),coin(0.62,0.215,0.24)],'#ffe0ac',1.4);
    }
    // Herbes de dune, en touffes, au pied du muret et entre les postes.
    for (let k = 0; k < (parc.fin - parc.debut - 60) / 1.3; k++) {
      const s = parc.debut + 24 + k * 1.3;
      if (!ici(s) || Math.sin(s * 0.17) + Math.sin(s * 0.061) < -0.5 || postes.some(([p]) => Math.abs(p-s) < 4)) continue;
      placer(s, 17.2 + 1.5 * Math.sin(s * 7.3) + (k % 3 ? 0 : 12 + 6 * Math.sin(s * 3.1)));
      for (let j = 0; j < 7; j++) {
        const a = j * 2.4 + s, l = 0.35 + 0.22 * Math.sin(s * 5 + j * 3);
        const [dx, dz] = [Math.cos(a), Math.sin(a)];
        face([[-0.06*dz,-0.03,0.06*dx],[0.06*dz,-0.03,-0.06*dx],[dx*l,0.55+0.4*l,dz*l]], j % 3 ? '#8a9a58' : '#b9b27a');
      }
    }
  }
  if (!points.length) return null;
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(points),3));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(couleurs),3));
  geo.setAttribute('pmbEmit', new BufferAttribute(new Float32Array(lumieres),1));
  if (parc.port) geo.setAttribute('pmbQuai', new BufferAttribute(new Float32Array(pave),3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
