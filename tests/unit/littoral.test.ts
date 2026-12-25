import { readFileSync } from 'node:fs';
import type { Promenade } from '../../src/data/mapTypes.ts';
import { describe, expect, it } from 'vitest';
import { promenade } from '../../src/drive/scene/littoral.ts';
import { Matrix4, MeshStandardMaterial, Vector3 } from 'three';
import { cyclistes, surPiste } from '../../src/drive/scene/cyclistes.ts';
import { Sillage } from '../../src/drive/scene/sillage.ts';

describe('front de mer', () => {
  it('ne produit rien loin de la plage et répartit les volumes entre tronçons sans doublon', () => {
    const carte = JSON.parse(readFileSync('assets-src/maps/miami-beach/carte.json', 'utf8')) as { promenade: Omit<Promenade, 'origine'> };
    const plan: Promenade = { ...carte.promenade, origine: [40.16, 0, -542.18] };
    const plage = promenade({from:496,to:744,origin:plan.origine},plan)!;
    expect(plage.index!.count/3).toBeLessThan(5000);
    plage.dispose();
    const lot = (from: number, to: number) => promenade({ from, to, origin: [40, 0, -542] }, plan);
    expect(lot(992, 1240)).toBeNull();
    const parc = lot(496, 744)!;
    const gauche = lot(496, 547)!;
    const droite = lot(547, 744)!;
    const n = parc.getAttribute('position').count;
    expect(n).toBe(gauche.getAttribute('position').count + droite.getAttribute('position').count);
    expect(parc.index!.count / 3).toBeLessThan(16000);
    for (const nom of ['position','normal','pmbEmit','color']) {
      const a = parc.getAttribute(nom);
      expect(a.count).toBe(n);
      expect(a.array.every(Number.isFinite)).toBe(true);
    }
    expect(parc.getAttribute('pmbEmit').array.some((x) => x > 0)).toBe(true);
    parc.dispose();
    gauche.dispose();
    droite.dispose();
  });

  it('garde les deux files sur la piste, hors de la chaussée, quel que soit le temps de jeu', () => {
    const plan: Promenade = { debut:128, fin:900, repere:560, origine:[40.16,0,-542.18], direction:[0.194,-0.981] };
    const mat = new MeshStandardMaterial();
    const piste = cyclistes(plan,mat);
    const m = new Matrix4(), p = new Vector3();
    const pos = piste.mesh.geometry.getAttribute('position');
    const avant = pos.array.slice();
    for (const t of [0,0.25,2,57,79,148,2000]) {
      piste.rouler(560,t);
      expect(piste.mesh.count).toBeGreaterThan(1);
      expect(piste.mesh.count).toBeLessThanOrEqual(6);
      expect(pos.array.every(Number.isFinite)).toBe(true);
      for (let k=0;k<piste.mesh.count;k++) {
        piste.mesh.getMatrixAt(k,m);
        p.setFromMatrixPosition(m);
        expect(surPiste(plan,p.x,p.z)).toBe(true);
      }
    }
    expect(pos.array.slice(-15)).not.toEqual(avant.slice(-15));
    expect(surPiste(plan,plan.origine[0],plan.origine[2])).toBe(false);
    piste.rouler(1400,0);
    expect(piste.mesh.visible).toBe(false);
    piste.dispose();
    mat.dispose();
  });

  it('aligne la promenade sur le profil de la rue et garde les coques au niveau de la mer', () => {
    const carte = JSON.parse(readFileSync('assets-src/maps/monaco-ville/carte.json', 'utf8')) as { promenade: Omit<Promenade, 'origine'> };
    // Les bateaux de cette carte viennent de « bateaux » (tools/maps/bateaux.mjs) : ceux de la promenade sont donnés ici.
    const plan: Promenade = { ...carte.promenade, port: { ...carte.promenade.port!, voiliers: [[1187,94],[1218,137]] }, origine: [515.29,-1.14,-705.79] };
    const chunk = { from: 990, to: 1300, origin: plan.origine };
    const profil = (y: number) => ({ step: 2, rail: Array.from({length: 1950}, (_,i) => i%3 === 1 ? y : 0) });
    const arbres: [number,number][] = [[1166,9.5],[1183,8.5],[1197,8.4],[1239,8.4],[1252,9.7],[1264,10.2]];
    const bas = promenade(chunk, plan, profil(-2), arbres)!;
    const haut = promenade(chunk, plan, profil(1), arbres)!;
    const quai = bas.getAttribute('pmbQuai');
    expect(quai.count).toBe(bas.getAttribute('position').count);
    expect(quai.array.every(Number.isFinite)).toBe(true);
    const a = bas.getAttribute('position'), b = haut.getAttribute('position');
    let mer = 0, sol = 0, erreurs = 0;
    for (let i=0; i<a.count; i++) {
      const diff = b.getY(i)-a.getY(i);
      if (Math.hypot(a.getX(i),a.getZ(i)) > 75) {
        mer++;
        if (diff !== 0) erreurs++;
      } else {
        sol++;
        if (!(Math.abs(diff-3) < 1e-5)) erreurs++;
      }
    }
    expect(mer).toBeGreaterThan(0);
    expect(sol).toBeGreaterThan(0);
    expect(erreurs).toBe(0);
    expect(bas.index!.count/3).toBeLessThan(8000);
    bas.dispose();
    haut.dispose();
  });

  it('joint les dalles au même niveau et à la même phase de motif entre deux origines locales', () => {
    const plan: Promenade = { debut: 0, fin: 8, repere: 0, origine: [0,0,0], direction: [1,0],
      port: { niveau: -2, voiliers: [], bancs: [4] } };
    const route = { step: 2, rail: [0,0,0,2,0.07,0,4,0.13,0,6,0.15,0,8,0.12,0] };
    const dalles = (from: number) => {
      const origine: [number,number,number] = [from,from/2,1];
      const lot = promenade({from, to:from+4, origin:origine},plan,route)!;
      const p = lot.getAttribute('position'), uv = lot.getAttribute('pmbQuai');
      const bord = [];
      for (let i=0;i<p.count;i++) {
        if (uv.getY(i) === 0 || uv.getX(i) !== 4) continue;
        expect(uv.getZ(i)).toBe(0);
        expect(lot.getAttribute('normal').getY(i)).toBeGreaterThan(0.99);
        expect(p.getY(i)+origine[1]).toBeCloseTo(0.13+0.175,5);
        expect(p.getZ(i)+origine[2]).toBeCloseTo(uv.getY(i),5);
        bord.push([p.getX(i)+origine[0],uv.getX(i),uv.getY(i)]);
      }
      lot.dispose();
      return bord.sort();
    };
    expect(dalles(0)).toHaveLength(2);
    expect(dalles(0)).toEqual(dalles(4));
  });

  it('active le sillage seulement avec un essieu, de l’eau et de la vitesse', () => {
    const s = new Sillage();
    s.suivre(1, 19, 1, 0);
    expect(s.mesh.visible).toBe(false);
    s.essieu.set(-1.4, -0.8, 0.8);
    s.suivre(2, 19, 1, 0.5);
    expect(s.mesh.visible).toBe(true);
    expect(s.mesh.material.uniforms.force?.value).toBe(1);
    s.suivre(3, 0, 1, 0);
    expect(s.mesh.visible).toBe(false);
    s.suivre(4, 19, 0, 0);
    expect(s.mesh.visible).toBe(false);
    s.dispose();
  });
});
