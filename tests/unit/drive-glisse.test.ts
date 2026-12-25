// La glisse à l'image (src/drive/scene/glisse.ts, fumee.ts, traces.ts) : ce que dégagent les pneus suit l'angle et
// l'allure, la météo choisit entre fumée, poudre et trace, une moto n'a qu'une roue, l'adversaire a les siennes, tout est
// borné et se remet à zéro.

import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import type { DriveMotion } from '../../src/drive/contrat.ts';
import { BOUFFEES } from '../../src/drive/scene/fumee.ts';
import { doseGlisse, Glisse, type Glisseur } from '../../src/drive/scene/glisse.ts';
import { createNightUniforms } from '../../src/drive/scene/materiaux.ts';
import type { MomentEtat } from '../../src/drive/scene/moment.ts';
import { TRONCONS } from '../../src/drive/scene/traces.ts';

const SEC = { wet: 0, rain: 0, snow: 0 };
const PLUIE = { wet: 1, rain: 1, snow: 0 };
const NEIGE = { wet: 0, rain: 0, snow: 1 };
const DT = 1 / 60;

const motion = (over: Partial<DriveMotion> = {}) => ({ speed: 25, drift: 0.6, spin: 0, ...over }) as DriveMotion;

function banc(leger = false, sansFumee = false) {
  const look = { ambianceIntensite: 1, astreIntensite: 1 } as MomentEtat;
  const glisse = new Glisse(createNightUniforms(), look, leger, sansFumee);
  const caisse = new Object3D();
  const joueur = glisse.joueur;
  joueur.essieu.set(-1.3, -0.8, 0.8);
  /** Roule tout droit pendant `images` images, dans cette glisse. */
  const rouler = (images: number, ici = SEC, m = motion(), g: Glisseur = joueur, objet = caisse) => {
    for (let i = 0; i < images; i += 1) {
      objet.position.x += m.speed * DT;
      objet.updateMatrixWorld(true);
      glisse.traces.avancer(DT);
      glisse.fumee?.avancer(DT, look);
      glisse.suivre(DT, g, objet, m, ici);
    }
  };
  const compter = (maillage: 'fumee' | 'traces') => {
    const geo = glisse[maillage]?.mesh.geometry;
    const lu = geo?.getAttribute(maillage === 'fumee' ? 'elan' : 'fin');
    let n = 0;
    for (let i = 0; i < (lu?.count ?? 0); i += 1) if ((lu?.getW(i) ?? 0) > 0) n += 1;
    return n;
  };
  return { glisse, joueur, caisse, rouler, compter };
}

describe('dose', () => {
  it('nulle quand les pneus roulent, puis monte avec l’angle et avec l’allure', () => {
    expect(doseGlisse(motion({ drift: 0 }), true)).toBe(0);
    expect(doseGlisse(motion({ speed: 2 }), true)).toBe(0);
    const petit = doseGlisse(motion({ drift: 0.2 }), true);
    expect(petit).toBeGreaterThan(0);
    expect(doseGlisse(motion({ drift: -0.4 }), true)).toBeGreaterThan(petit);
    expect(doseGlisse(motion({ drift: 0.2, speed: 40 }), true)).toBeGreaterThan(petit);
    expect(doseGlisse(motion({ drift: 2, speed: 60 }), true)).toBe(1);
  });

  it('un patinage ne fume que si l’arrière est moteur', () => {
    expect(doseGlisse(motion({ drift: 0, speed: 5, spin: 1 }), true)).toBeGreaterThan(0);
    expect(doseGlisse(motion({ drift: 0, speed: 5, spin: 1 }), false)).toBe(0);
  });
});

describe('fumée et traces', () => {
  it('deux essieux arrière (un camion) : quatre traces, la fumée d’un seul', () => {
    const [un, deux] = [banc(), banc()];
    deux.joueur.tandem = 0.97;
    un.rouler(30);
    deux.rouler(30);
    expect(deux.compter('traces')).toBeGreaterThan(un.compter('traces') * 1.8);
    expect(Math.abs(deux.compter('fumee') - un.compter('fumee'))).toBeLessThanOrEqual(un.compter('fumee') * 0.15);
    // Au même instant, les traces du second essieu sont 0,97 m devant celles du premier.
    const { debut } = deux.glisse.traces.mesh.geometry.attributes;
    expect(debut!.getX(2) - debut!.getX(0)).toBeCloseTo(0.97, 2);
  });

  it('au sec : fumée et gomme sous les deux roues ; droit : rien de neuf', () => {
    const { glisse, rouler, compter } = banc();
    rouler(30, SEC, motion({ drift: 0 }));
    expect(glisse.group.children.every((m) => !m.visible)).toBe(true);
    rouler(40);
    expect(compter('fumee')).toBeGreaterThan(20);
    expect(compter('traces')).toBeGreaterThan(20);
    const { debut } = glisse.traces.mesh.geometry.attributes;
    const cotes = new Set(Array.from({ length: 20 }, (_, i) => Math.round((debut?.getZ(i) ?? 0) * 10)));
    expect(cotes).toEqual(new Set([-8, 8]));
    const avant = compter('traces');
    rouler(10, SEC, motion({ drift: 0 }));
    expect(compter('traces')).toBeLessThanOrEqual(avant);
  });

  it('sous la pluie, pas de fumée ; sur la neige, une poudre et un sillon clair', () => {
    const mouille = banc();
    mouille.rouler(40, PLUIE);
    expect(mouille.compter('fumee')).toBe(0);
    expect(mouille.compter('traces')).toBeGreaterThan(20);
    const neige = banc();
    neige.rouler(40, NEIGE);
    expect(neige.glisse.fumee?.mesh.geometry.getAttribute('forme').getW(3)).toBe(1);
    expect(neige.glisse.traces.mesh.geometry.getAttribute('suite').getW(3)).toBeGreaterThan(1);
    const sec = banc();
    sec.rouler(40);
    expect(sec.glisse.traces.mesh.geometry.getAttribute('suite').getW(3)).toBe(0);
    // Plus discret sur le mouillé.
    const force = (b: ReturnType<typeof banc>) => b.glisse.traces.mesh.geometry.getAttribute('fin').getW(3);
    expect(force(mouille)).toBeLessThan(force(sec) / 2);
  });

  it('une moto ne laisse qu’un ruban', () => {
    const { glisse, joueur, rouler } = banc();
    joueur.essieu.set(-0.7, 0, 0);
    rouler(40, SEC, motion({ drift: 0.3 }));
    const debut = glisse.traces.mesh.geometry.getAttribute('debut');
    for (let i = 0; i < 10; i += 1) expect(debut.getZ(i)).toBe(0);
  });

  it('l’adversaire a sa fumée et ses traces ; caché, il n’en a pas', () => {
    const { glisse, rouler, compter } = banc();
    glisse.rival.essieu.set(-1.3, -0.8, 0.8);
    const autre = new Object3D();
    autre.position.z = 5;
    autre.visible = false;
    rouler(30, SEC, motion(), glisse.rival, autre);
    expect(compter('traces')).toBe(0);
    autre.visible = true;
    rouler(30, SEC, motion(), glisse.rival, autre);
    expect(compter('fumee')).toBeGreaterThan(10);
    expect(compter('traces')).toBeGreaterThan(10);
    // Il n'a pas de sillage : sous la pluie, une poudre d'eau.
    glisse.reset();
    rouler(30, PLUIE, motion(), glisse.rival, autre);
    expect(compter('fumee')).toBeGreaterThan(10);
    expect(glisse.fumee?.mesh.geometry.getAttribute('forme').getW(3)).toBe(1);
  });

  it('bornées : la réserve se reprend, un véhicule replacé ailleurs ne tire pas de trait, le repos vide tout', () => {
    const { glisse, caisse, rouler, compter } = banc();
    rouler(900);
    expect(compter('fumee')).toBeLessThanOrEqual(BOUFFEES.complet);
    expect(compter('traces')).toBeLessThanOrEqual(TRONCONS.complet);
    caisse.position.x += 300;
    rouler(30);
    const { debut, fin } = glisse.traces.mesh.geometry.attributes;
    for (let i = 0; i < TRONCONS.complet; i += 1) expect(Math.abs((fin?.getX(i) ?? 0) - (debut?.getX(i) ?? 0))).toBeLessThan(2);
    glisse.reset();
    expect(compter('fumee') + compter('traces')).toBe(0);
    expect(glisse.group.children.every((m) => !m.visible)).toBe(true);
    glisse.dispose();
  });

  it('économie : moins de bouffées et de tronçons ; « moins de mouvement » : les traces seules', () => {
    const eco = banc(true);
    expect(eco.glisse.fumee?.mesh.geometry.instanceCount).toBe(BOUFFEES.eco);
    expect(eco.glisse.traces.mesh.geometry.instanceCount).toBe(TRONCONS.eco);
    const calme = banc(false, true);
    calme.rouler(40);
    expect(calme.glisse.fumee).toBeNull();
    expect(calme.compter('traces')).toBeGreaterThan(20);
  });
});
