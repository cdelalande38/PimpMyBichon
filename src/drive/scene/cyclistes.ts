// Deux sens sur la promenade, hors de la bande de conduite. Une seule
// géométrie animée et une seule commande de dessin pour les deux files.
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, Vector3, type MeshStandardMaterial } from 'three';
import type { Promenade } from '../../data/mapTypes.ts';

type Point = [number,number,number];
const noir = '#1e2732', alu = '#c4cece', peau = '#bd7651', cadre = '#ff703a';
const piste = [11.84,12.95] as const;

export function surPiste(parc: Promenade, x: number, z: number) {
  const [tx,tz] = parc.direction;
  const dx = x-parc.origine[0], dz = z-parc.origine[2];
  const s = parc.repere+dx*tx+dz*tz;
  const r = -dx*tz+dz*tx;
  return s>=parc.debut+20 && s<=parc.fin-20 && r>11.05 && r<13.75;
}

function velo() {
  const points: number[] = [], couleurs: number[] = [], indices: number[] = [];
  const couleur = new Color();
  function sommet(x: number,y: number,z: number, teinte: string) {
    points.push(x,y,z);
    couleur.set(teinte);
    couleurs.push(couleur.r,couleur.g,couleur.b);
  }
  // Tubes à section variable, l'axe du vélo est +X.
  function tube(a: Point, b: Point, ra: number, rb: number, teinte: string) {
    const k = points.length/3, axe = new Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const u = new Vector3(-axe.y,axe.x,0);
    if (!u.lengthSq()) u.set(1,0,0);
    u.normalize();
    const v = new Vector3().crossVectors(axe,u);
    for (let j=0;j<6;j++) {
      const t = j*Math.PI/3, dx = Math.cos(t), dy = Math.sin(t);
      const n = u.clone().multiplyScalar(dx).addScaledVector(v,dy);
      for (const [p,r] of [[a,ra],[b,rb]] as const) sommet(p[0]+r*n.x,p[1]+r*n.y,p[2]+r*n.z,teinte);
      const h = k+2*j, l = k+2*((j+1)%6);
      indices.push(h,l,h+1,h+1,l,l+1);
    }
    for (let j=1;j<5;j++) indices.push(k,k+2*j+2,k+2*j,k+1,k+2*j+1,k+2*j+3);
  }
  // Pneus, jantes et fourches.
  for (const x of [-0.53,0.53]) {
    const k = points.length/3;
    for (let j=0;j<20;j++) {
      const a = j*Math.PI/10;
      for (const [r,z] of [[0.35,0],[0.326,0.028],[0.303,0],[0.326,-0.028]] as const) {
        sommet(x+Math.cos(a)*r,0.35+Math.sin(a)*r,z,r===0.303 ? alu : noir);
      }
      for (let l=0;l<4;l++) {
        const p = k+j*4, q = k+((j+1)%20)*4, m = (l+1)%4;
        indices.push(p+l,q+l,p+m,p+m,q+l,q+m);
      }
    }
    tube([x,0.35,0],x<0 ? [-0.16,0.85,0] : [0.37,0.84,0],0.017,0.022,cadre);
  }
  const pedale: Point = [-0.08,0.31,0], hanche: Point = [-0.19,0.99,0];
  tube([-0.53,0.35,0],pedale,0.016,0.019,noir);
  tube(pedale,hanche,0.028,0.019,alu);
  tube(pedale,[0.37,0.84,0],0.036,0.03,cadre);
  tube([-0.16,0.81,0],[0.38,0.84,0],0.025,0.02,cadre);
  tube([0.37,0.84,0],[0.34,1.04,0],0.023,0.016,noir);
  tube([0.34,1.04,-0.26],[0.34,1.04,0.26],0.02,0.02,noir);
  tube(hanche,[-0.124,1.11,0],0.126,0.125,noir);
  tube([-0.13,1.07,0],[0.1,1.39,0],0.125,0.169,'#16b4b1');
  tube([0.12,1.4,0],[0.2,1.61,0],0.078,0.113,peau);
  tube([0.17,1.567,0],[0.14,1.68,0],0.144,0.084,'#ffecbb');
  for (const side of [-1,1]) {
    const coude: Point = [0.19,1.17,0.224*side];
    tube([0.07,1.39,0.127*side],coude,0.067,0.042,'#10878a');
    tube(coude,[0.35,1.04,side*0.21],0.042,0.036,peau);
  }
  // Les six derniers tubes sont déformés, le reste du tampon reste fixe.
  const debut = points.length/3;
  for (const side of [-1,1]) {
    const z = side*0.092;
    tube([-0.19,0.99,z],[0.13,0.64,z],0.095,0.059,noir);
    tube([0.13,0.64,z],[-0.08,0.31,z],0.06,0.034,peau);
    tube([-0.15,0.31,z],[-0.003,0.31,z],0.052,0.043,'#fff5dc');
  }
  const geo = new BufferGeometry();
  const pos = new BufferAttribute(new Float32Array(points),3).setUsage(DynamicDrawUsage);
  geo.setAttribute('position',pos);
  geo.setAttribute('color',new BufferAttribute(new Float32Array(couleurs),3));
  geo.setAttribute('pmbEmit',new BufferAttribute(new Float32Array(pos.count),1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  // Deux segments de 44 cm, pédales opposées. Le genou reste en avant
  // de l'axe hanche-cheville à toutes les phases du pédalage.
  function pedaler(t: number) {
    for (let i=0;i<2;i++) {
      const angle = t*4.8+i*Math.PI;
      const x = 0.146*Math.cos(angle), y = -0.146*Math.sin(angle);
      const dx = 0.11+x, dy = -0.68+y;
      const f = Math.sqrt(0.44**2/(dx*dx+dy*dy)-0.25);
      const kx = -0.19+dx/2-dy*f-0.13, ky = 0.99+dy/2+dx*f-0.64;
      for (let j=0;j<36;j++) {
        const k = debut+i*36+j;
        const joint = Math.floor(j/12)+j%2;
        pos.setXY(k,points[k*3]!+(joint===0 ? 0 : joint===1 ? kx : x),points[k*3+1]!+(joint===0 ? 0 : joint===1 ? ky : y));
      }
    }
    pos.clearUpdateRanges();
    pos.addUpdateRange(debut*3,72*3);
    pos.needsUpdate = true;
  }
  return { geo, pedaler };
}

export function cyclistes(parc: Promenade, material: MeshStandardMaterial) {
  const { geo,pedaler } = velo();
  const mesh = new InstancedMesh(geo,material,12);
  mesh.name = 'piste_cyclable';
  mesh.frustumCulled = false;
  const matrix = new Matrix4();
  const [tx,tz] = parc.direction, [px,py,pz] = parc.origine;
  const cap = Math.atan2(-tz,tx);
  const debut = parc.debut+35, longueur = parc.fin-parc.debut-80;
  function rouler(s: number, t: number) {
    mesh.visible = longueur>0 && s>debut-140 && s<debut+longueur+140;
    if (!mesh.visible) return;
    let n=0;
    for (let i=0;i<12;i++) {
      const sens = i%2 ? -1 : 1;
      const d = ((parc.repere-debut+1.6+i*longueur/12+sens*t*4.2)%longueur+longueur)%longueur;
      const u = debut+d;
      if (Math.abs(u-s)>145) continue;
      const r = piste[i%2]!;
      const taille = Math.min(1,d/12,(longueur-d)/12,(145-Math.abs(u-s))/15);
      matrix.makeRotationY(cap+(sens<0 ? Math.PI : 0));
      matrix.multiplyScalar(taille);
      matrix.elements[15] = 1;
      matrix.setPosition(px+tx*(u-parc.repere)-tz*r,py+0.014,pz+tz*(u-parc.repere)+tx*r);
      mesh.setMatrixAt(n++,matrix);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    pedaler(t);
  }
  return { mesh, rouler, dispose() { geo.dispose(); mesh.dispose(); } };
}
