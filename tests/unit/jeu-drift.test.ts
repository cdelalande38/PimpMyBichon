// Le format « Drift » (vague V) : le score des drifts (src/jeu/drift.ts, règles de src/data/drift.ts), les
// combos, les drifts perdus ; les paliers de médaille (drift.json) ; les gains, les hauts faits à stickers ;
// la mesure de la course (src/drive/course.ts) et l'écran de fin.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { articleParId } from '../../src/data/boutique.ts';
import { formatSpec } from '../../src/data/courses.ts';
import { driftPropose, lireFichierDrift, medailleDrift, paliersDrift, POINTS_DRIFT, REFERENCES_DRIFT, scoreReference } from '../../src/data/drift.ts';
import { HAUTS_FAITS } from '../../src/data/hautsFaits.ts';
import { MAPS } from '../../src/data/maps.ts';
import { stickerById } from '../../src/data/stickers.ts';
import { VEHICLES } from '../../src/data/vehicles.ts';
import type { Rail } from '../../src/drive/contrat.ts';
import { courseFinie, createMesures, SuiviCourse } from '../../src/drive/course.ts';
import { armerDepart, createDepart } from '../../src/drive/depart.ts';
import { liveVirages, type Virages } from '../../src/drive/virages.ts';
import { cloturer } from '../../src/jeu/cloture.ts';
import type { Bilan, ResultatCourse } from '../../src/jeu/contrat.ts';
import { bilanDrift, cotesPayes, createEtatDrift, pasDrift, pointsEnCours, pointsParSeconde, zonesDrift, type EtatDrift } from '../../src/jeu/drift.ts';
import { etatVide } from '../../src/jeu/etat.ts';
import { calculerGains } from '../../src/jeu/gains.ts';
import { resultatDe } from '../../src/state/drive.ts';
import { FinCourseVue, formatPoints, ligneRecordDrift } from '../../src/ui/drive/FinCourseVue.tsx';

const DT = 1 / 30;
const P = POINTS_DRIFT;

/** `seconds` s à cet angle (rad) et cette vitesse (m/s) ; `payes` : côtés payés ici (3, les deux) ; `elan` : l'impulsion en cours. */
function rouler(e: EtatDrift, seconds: number, angle: number, vitesse = 15, contact = 0, payes = 3, elan = 0): void {
  for (let t = 0; t < seconds - 1e-9; t += DT) pasDrift(e, DT, angle, vitesse, contact, payes, elan);
}

/** Rail d'essai : tout droit, sauf les courbures données entre deux abscisses. */
function railCourbe(length: number, loop: boolean, courbes: { de: number; a: number; k: number }[]): Rail {
  return {
    length,
    loop,
    poseAt: (s, pose) => {
      pose.curvature = courbes.find((c) => s >= c.de && s <= c.a)?.k ?? 0;
      return pose;
    },
  } as Rail;
}

describe('zones payées', () => {
  it('la courbe et ses abords, de son côté seulement ; la partie presque droite d’un long virage ne paie pas', () => {
    const rail = railCourbe(1000, false, [{ de: 300, a: 360, k: 1 / 40 }, { de: 360, a: 560, k: 1 / 900 }]);
    const zones = zonesDrift(rail, { liste: [{ debut: 300, fin: 560, sens: 1 }] } as unknown as Virages);
    expect(cotesPayes(zones, 330)).toBe(1);
    expect(cotesPayes(zones, 300 - P.zone.marge + 1)).toBe(1);
    expect(cotesPayes(zones, 360 + P.zone.marge - 1)).toBe(1);
    for (const s of [0, 240, 420, 550, 999, 5000, -10]) expect(cotesPayes(zones, s), String(s)).toBe(0);
    expect(cotesPayes(null, 330)).toBe(0);
  });

  it('dans un S les deux côtés se recouvrent ; sur une boucle, la zone passe la ligne', () => {
    const rail = railCourbe(1000, true, [{ de: 0, a: 40, k: -1 / 30 }, { de: 50, a: 90, k: 1 / 30 }]);
    const zones = zonesDrift(rail, { liste: [{ debut: 0, fin: 40, sens: -1 }, { debut: 50, fin: 90, sens: 1 }] } as unknown as Virages);
    expect(cotesPayes(zones, 45)).toBe(3);
    expect(cotesPayes(zones, 10)).toBe(2);
    expect(cotesPayes(zones, 990)).toBe(2);
    expect(cotesPayes(zones, 900)).toBe(0);
  });
});

describe('score des drifts', () => {
  it('l’angle, la vitesse et la durée comptent ; le drift compte une fois la caisse droite', () => {
    expect(pointsParSeconde(P.angleRef, P.vitesseRef)).toBeCloseTo(P.parSeconde, 6);
    expect(pointsParSeconde(1, 15)).toBeGreaterThan(pointsParSeconde(0.5, 15));
    expect(pointsParSeconde(0.5, 30)).toBeGreaterThan(pointsParSeconde(0.5, 15));
    // Au-delà de l'angle compté, rien de plus ; à la vitesse la plus basse, rien.
    expect(pointsParSeconde(1.3, 15)).toBe(pointsParSeconde(P.angleMax, 15));
    expect(pointsParSeconde(0.5, P.vitesseMin)).toBe(0);
    const e = createEtatDrift();
    rouler(e, 1.2, 0.5);
    expect(e.cote).toBe(1);
    expect(e.total).toBe(0);
    rouler(e, 1, 0);
    expect(e.cote).toBe(0);
    expect(e.nombre).toBe(1);
    expect(e.total).toBeGreaterThan(110);
    expect(e.total).toBeLessThan(130);
    expect(e.plusLong).toBeCloseTo(1.2, 1);
    expect(e.dernier).toBe(e.total);
  });

  it('sous l’angle ou trop lent : rien ; un drift trop court ne compte pas', () => {
    const e = createEtatDrift();
    rouler(e, 3, P.angleMin * 0.9);
    rouler(e, 3, 0.6, P.vitesseMin * 0.8);
    rouler(e, P.dureeMin * 0.5, -0.6);
    rouler(e, 1, 0);
    expect(e.total).toBe(0);
    expect(e.nombre).toBe(0);
    expect(e.mult).toBe(1);
  });

  it('le virage paie : en ligne droite ou à contre-courbe, presque rien, et le multiplicateur ne monte pas', () => {
    const en = (payes: number) => {
      const e = createEtatDrift();
      rouler(e, 4, 0.5, 15, 0, payes);
      return e;
    };
    const plein = en(1);
    expect(plein.virage).toBe(true);
    // La caisse à gauche : le côté droit (2) ne la paie pas plus que la ligne droite.
    for (const payes of [0, 2]) {
      const e = en(payes);
      expect(e.virage).toBe(false);
      expect(e.progres).toBe(0);
      expect(e.mult).toBe(1);
      expect(bilanDrift(e).score).toBeLessThan(bilanDrift(en(1)).score * 0.02);
    }
  });

  it('tenir paie : un cran toutes les `cran` s, le progrès va de 0 à 1, plafond à 5 ; un cran ne revalorise pas les points déjà pris', () => {
    const e = createEtatDrift();
    let avant = 0;
    let crans = 0;
    for (let t = 0; t < 10; t += DT) {
      const mult = e.mult;
      pasDrift(e, DT, 0.5, 15, 0, 3, 0);
      expect(e.progres).toBeGreaterThanOrEqual(0);
      expect(e.progres).toBeLessThanOrEqual(1);
      const pts = e.points * e.mult;
      expect(pts - avant).toBeLessThanOrEqual(P.parSeconde * DT * P.multMax + 1e-6);
      avant = pts;
      if (e.mult !== mult) crans += 1;
    }
    expect(crans).toBe(P.multMax - 1);
    expect(e.mult).toBe(P.multMax);
    expect(e.progres).toBe(1);
    // Un drift tenu 6 s vaut plus que quatre de 1,5 s séparés par une ligne droite.
    const tenu = createEtatDrift();
    rouler(tenu, 6, 0.5);
    const morceaux = createEtatDrift();
    for (let i = 0; i < 4; i += 1) {
      rouler(morceaux, 1.5, 0.5);
      rouler(morceaux, 3, 0, 15, 0, 0);
    }
    expect(bilanDrift(tenu).score).toBeGreaterThan(bilanDrift(morceaux).score * 1.5);
  });

  it('enchaîner de vrais drifts monte la chaîne ; trop courts ou trop pauvres, non ; attendre trop la casse', () => {
    const e = createEtatDrift();
    rouler(e, 1, 0.5);
    rouler(e, 0.6, 0);
    const premier = e.dernier;
    expect(e.mult).toBe(2);
    rouler(e, 1, -0.5);
    rouler(e, 0.6, 0);
    // Même drift, multiplicateur 2.
    expect(e.dernier).toBeGreaterThan(premier * 1.9);
    // Changement de côté sans se remettre droit : compté, le suivant monte d'un cran aussitôt.
    rouler(e, 1, 0.5);
    rouler(e, 1, -0.5);
    expect(e.nombre).toBe(3);
    expect(e.cote).toBe(-1);
    expect(e.mult).toBe(4);
    // Trop long droit : la chaîne casse.
    rouler(e, P.enchainement + 0.5, 0);
    rouler(e, 1, 0.5);
    expect(e.mult).toBe(1);
    expect(e.multMax).toBe(4);
    // Compté mais trop court, ou assez long mais au pas : pas de cran.
    for (const [duree, vitesse] of [[P.dureeMin + 0.1, 15], [1.2, P.vitesseMin + 0.5]] as const) {
      const f = createEtatDrift();
      rouler(f, duree, 0.5, vitesse);
      rouler(f, 0.6, 0);
      expect(f.nombre).toBe(1);
      expect(f.mult).toBe(1);
    }
  });

  it('en travers en ligne droite, la chaîne s’éteint quand même', () => {
    const e = createEtatDrift();
    rouler(e, 3.5, 0.5);
    expect(e.mult).toBe(3);
    const pris = e.points * e.mult;
    rouler(e, P.enchainement + 0.2, 0.5, 15, 0, 0);
    expect(e.cote).toBe(1);
    expect(e.mult).toBe(1);
    // Les points déjà pris gardent leur valeur.
    expect(e.points * e.mult).toBeGreaterThanOrEqual(pris);
  });

  it('marteler ne paie pas : l’impulsion ne remplit pas la jauge, relancer la vide et ne rapporte presque rien', () => {
    const e = createEtatDrift();
    rouler(e, 0.5, 0.5, 15, 0, 3, 1);
    expect(e.virage).toBe(true);
    expect(e.progres).toBe(0);
    rouler(e, 0.9, 0.5);
    expect(e.progres).toBeGreaterThan(0.5);
    const pts = e.points;
    rouler(e, 0.5, 0.5, 15, 0, 3, 2);
    expect(e.virage).toBe(false);
    expect(e.progres).toBe(0);
    expect(e.points - pts).toBeLessThan(2);
  });

  it('d’un virage à l’autre d’un S, lever puis reposer le doigt ne coûte rien ; du même côté, si', () => {
    // Deux virages opposés de 1,5 s ; le second commence par un appui neuf (relance, puis glisse tenue).
    const enS = (elan: number, second = -0.5) => {
      const e = createEtatDrift();
      rouler(e, 1.5, 0.5, 15, 0, 1);
      rouler(e, 0.5, second, 15, 0, second > 0 ? 1 : 2, elan);
      rouler(e, 1, second, 15, 0, second > 0 ? 1 : 2);
      return bilanDrift(e).score;
    };
    expect(enS(2)).toBe(enS(0));
    expect(enS(1)).toBe(enS(0));
    expect(enS(2, 0.5)).toBeLessThan(enS(0, 0.5) * 0.8);
    // Une seule fois par virage : la relance d'après, du même côté, ne paie pas.
    const e = createEtatDrift();
    rouler(e, 1.5, 0.5, 15, 0, 1);
    rouler(e, 0.5, -0.5, 15, 0, 2, 2);
    expect(e.virage).toBe(true);
    rouler(e, 0.1, -0.5, 15, 0, 2);
    rouler(e, 0.3, -0.5, 15, 0, 2, 2);
    expect(e.virage).toBe(false);
  });

  it('traîner la glisse hors virage cuit les pneus : le virage ne paie plus, puis ils refroidissent ; un appui un peu tôt ne coûte rien', () => {
    const virageApres = (hors: number, droit = 0) => {
      const e = createEtatDrift();
      rouler(e, hors, 0.5, 15, 0, 0);
      rouler(e, droit, 0);
      const avant = pointsEnCours(e) + e.total;
      rouler(e, 1.5, 0.5, 15, 0, 1);
      return pointsEnCours(e) + e.total - avant;
    };
    expect(virageApres(1)).toBeGreaterThan(140);
    expect(virageApres(P.pneus.cuits - 0.1)).toBeGreaterThan(140);
    expect(virageApres(4)).toBeLessThan(10);
    // Le temps de refroidir, caisse droite.
    expect(virageApres(4, (4 - P.pneus.cuits) / P.pneus.droit + 0.2)).toBeGreaterThan(140);
  });

  it('un vrai choc perd le drift en cours et deux crans ; la toupie remet tout à 1', () => {
    const e = createEtatDrift();
    rouler(e, 5, 0.5);
    rouler(e, 0.6, 0);
    const avant = e.total;
    expect(e.mult).toBe(4);
    rouler(e, 0.5, 0.5);
    pasDrift(e, DT, 0.5, 15, -1, 3, 0, true);
    expect(e.total).toBe(avant);
    expect(e.dernier).toBeLessThan(0);
    expect(e.cote).toBe(0);
    expect(e.virage).toBe(false);
    expect(e.progres).toBe(0);
    expect(e.mult).toBe(4 - P.bordCrans);
    // Le contact oublié, la chaîne repart de là.
    rouler(e, 1, 0.5);
    expect(e.cote).toBe(1);
    expect(e.mult).toBe(2);
    rouler(e, DT, P.toupie + 0.1);
    expect(e.total).toBe(avant);
    expect(e.cote).toBe(0);
    expect(e.mult).toBe(1);
    // Jamais sous 1.
    const f = createEtatDrift();
    rouler(f, 1, 0.5);
    pasDrift(f, DT, 0.5, 15, 1, 3, 0, true);
    expect(f.mult).toBe(1);
  });

  it('un frôlement du bord ne coûte rien ; le long d’un mur, plus rien ne se paie, et le compteur ne clignote pas (retours des 19 novembre et 23 décembre 2026)', () => {
    const e = createEtatDrift();
    rouler(e, 1, 0.5);
    const pts = e.points;
    rouler(e, 3 * DT, 0.5, 15, 1);
    expect(e.cote).toBe(1);
    expect(e.points).toBeGreaterThan(pts);
    rouler(e, 1, 0.5);
    expect(e.points).toBeGreaterThan(pts);
    expect(e.fins).toBe(0);
    // Caisse en travers contre le mur pendant 5 s, contact franc ou haché d'une image à l'autre : le drift finit, compté,
    // aucun ne recommence tant que le contact n'est pas oublié, et le mur ne rapporte plus rien passé `frole`.
    for (const hache of [false, true]) {
      const f = createEtatDrift();
      rouler(f, 1, 0.5);
      let commences = 0;
      for (let i = 0; i < 5 / DT; i += 1) {
        const avant = f.cote;
        pasDrift(f, DT, 0.5, 15, hache && i % 2 === 1 ? 0 : -1, 3, 0);
        if (avant === 0 && f.cote !== 0) commences += 1;
      }
      expect(f.fins).toBe(1);
      expect(f.dernier).toBeGreaterThan(0);
      // Les 5 s au large en vaudraient plus de mille.
      expect(f.total).toBeLessThan(250);
      expect(commences).toBe(0);
      // Dégagé, toujours en travers : un nouveau drift repart, une fois le contact oublié.
      rouler(f, 2, 0.5);
      expect(f.cote).toBe(1);
    }
    // En toupie : perdu une fois, rien ne recommence tant qu'elle dure.
    const g = createEtatDrift();
    rouler(g, 1, 0.5);
    rouler(g, 1, POINTS_DRIFT.toupie + 0.2);
    expect(g.fins).toBe(1);
    expect(g.cote).toBe(0);
  });

  it('à l’arrivée, le drift en cours compte', () => {
    const e = createEtatDrift();
    rouler(e, 1.4, 0.5);
    const b = bilanDrift(e);
    expect(b.score).toBeGreaterThan(130);
    expect(b.nombre).toBe(1);
    expect(b.meilleur).toBe(b.score);
  });
});

describe('médailles du drift', () => {
  it('paliers en parts du score de référence ; au-dessus du bronze, une médaille', () => {
    const p = paliersDrift(1000);
    expect(p.or).toBeGreaterThan(p.argent);
    expect(p.argent).toBeGreaterThan(p.bronze);
    expect(medailleDrift(p.or, 1000)).toBe('or');
    expect(medailleDrift(p.argent, 1000)).toBe('argent');
    expect(medailleDrift(p.bronze, 1000)).toBe('bronze');
    expect(medailleDrift(p.bronze - 10, 1000)).toBeNull();
    expect(medailleDrift(5000, null)).toBeNull();
  });

  it('lecture tolérante de drift.json ; chaque départ de chaque carte a sa référence par météo, quel que soit le véhicule', () => {
    expect(lireFichierDrift({ format: 'autre' })).toBeNull();
    // Le barème a changé : un fichier d'avant ne vaut plus rien.
    expect(lireFichierDrift({ format: 'pmb-drift', version: 1, departs: { b: { score: 900, vehicules: { x: 800 } } } })).toBeNull();
    const lu = lireFichierDrift({ format: 'pmb-drift', version: 2, departs: { a: { sec: { score: -3 } }, b: { sec: { score: 900, vehicules: { x: 800, y: 'non' } }, pluie: 'non', brume: { score: 5 } } } });
    expect(lu).toEqual({ format: 'pmb-drift', version: 2, departs: { b: { sec: { score: 900, vehicules: { x: 800 } } } } });
    // La météo de la course, puis le véhicule, sinon la médiane ; sans référence, rien.
    expect(scoreReference('c', 'b', 'sec', 'x', { c: lu! })).toBe(800);
    expect(scoreReference('c', 'b', 'sec', 'y', { c: lu! })).toBe(900);
    expect(scoreReference('c', 'b', 'neige', 'x', { c: lu! })).toBeNull();
    // Un départ écarté par l'outil n'est pas proposé ; une carte sans fichier les garde tous.
    expect(driftPropose('c', 'b', { c: lu! })).toBe(true);
    expect(driftPropose('c', 'a', { c: lu! })).toBe(false);
    expect(driftPropose('autre', 'a', { c: lu! })).toBe(true);
    for (const map of MAPS) {
      const fichier = REFERENCES_DRIFT[map.id];
      expect(fichier, map.id).toBeDefined();
      expect(Object.keys(fichier!.departs).length, map.id).toBeGreaterThan(0);
      for (const [depart, meteos] of Object.entries(fichier!.departs)) {
        for (const meteo of ['sec', 'pluie', 'neige'] as const) {
          const ref = meteos[meteo]!;
          expect(ref.score, `${map.id} ${depart} ${meteo}`).toBeGreaterThan(0);
          expect(scoreReference(map.id, depart, meteo, 'inconnu')).toBe(ref.score);
          for (const v of VEHICLES) expect(scoreReference(map.id, depart, meteo, v.id), `${map.id} ${depart} ${meteo} ${v.id}`).toBeGreaterThan(0);
        }
      }
    }
  });
});

const RESULTAT: ResultatCourse = {
  carte: 'monaco-circuit',
  depart: 'port',
  vehicule: 'concept',
  format: 'drift',
  meteo: 'sec',
  moment: 'nuit',
  temps: 143.2,
  tours: [143.2],
  ancienRecord: null,
  medaille: 'or',
  stats: { distance: 3300, vitesseMax: 160, glisse: 400, chocs: 2, nos: 0 },
  drift: { score: 12450, meilleur: 2310, plusLong: 4.4, nombre: 21, multMax: 5 },
};

describe('le format « Drift » en course', () => {
  it('une marche arrière ne refait pas payer le même virage, et la chaîne s’y éteint', () => {
    const rail = railCourbe(1000, false, [{ de: 0, a: 400, k: 1 / 40 }]);
    liveVirages.current = { rail, virages: { liste: [{ debut: 0, fin: 400, sens: 1 }] } as unknown as Virages } as typeof liveVirages.current;
    try {
      const suivi = new SuiviCourse();
      suivi.remettre();
      const etat = armerDepart(createDepart(), 0, false, false, 1);
      etat.phase = 'parti';
      const aller = (de: number, a: number, reversing = false) => {
        for (let s = de; reversing ? s > a : s < a; s += (reversing ? -15 : 15) * DT) {
          etat.parcouru = s;
          suivi.pas(etat, DT, { auto: false }, { s, speed: 15, slip: 0, drift: reversing ? 0 : 0.5, elan: 0, choc: false, reversing }, 0, false);
        }
      };
      aller(0, 100);
      const e = suivi.drift;
      const premier = pointsEnCours(e);
      expect(premier).toBeGreaterThan(600);
      aller(100, 0, true);
      expect(e.total).toBe(premier);
      expect(e.mult).toBe(1);
      aller(0, 95);
      expect(e.total + pointsEnCours(e) - premier).toBeLessThan(premier * 0.03);
      // Au-delà, du neuf, une fois les pneus refroidis.
      aller(95, 400);
      expect(e.total + pointsEnCours(e)).toBeGreaterThan(premier * 1.5);
    } finally {
      liveVirages.current = null;
    }
  });

  it('un tour, la mesure rend le score ; la médaille se prend sur le score, sans record de temps', () => {
    expect(formatSpec('drift').label).toBe('Drift');
    const etat = armerDepart(createDepart(), 0, true, false, 1);
    etat.phase = 'arrive';
    etat.arrivee = 90_000;
    etat.tempsTours[0] = 90_000;
    etat.tours = 1;
    const score = createEtatDrift();
    rouler(score, 3, 0.6, 20);
    const finie = courseFinie(etat, createMesures(), { carte: 'monaco-circuit', depart: 'port', vehicule: 'concept', format: 'drift', meteo: 'sec', moment: 'nuit' }, score);
    expect(finie?.drift?.score).toBeGreaterThan(0);
    const ref = scoreReference('monaco-circuit', 'port', 'sec', 'concept')!;
    const r = resultatDe({ ...finie!, drift: { ...finie!.drift!, score: paliersDrift(ref).or } }, { 'course|monaco-circuit|port|drift': 1 });
    expect(r.medaille).toBe('or');
    // La médaille lit la météo de la course.
    for (const meteo of ['pluie', 'neige'] as const) {
      const score = paliersDrift(scoreReference('monaco-circuit', 'port', meteo, 'concept')!).argent;
      expect(resultatDe({ ...finie!, meteo, drift: { ...finie!.drift!, score } }, {}).medaille).toBe('argent');
    }
    expect(r.ancienRecord).toBeNull();
    // Les autres formats ne portent pas de score.
    expect(courseFinie(etat, createMesures(), { carte: 'monaco-circuit', depart: 'port', vehicule: 'concept', format: 'tour1', meteo: 'sec', moment: 'nuit' }, score)?.drift).toBeUndefined();
  });

  it('gains à l’échelle de la course d’un tour ; hauts faits du drift : des stickers, aucun dollar', () => {
    const g = calculerGains(RESULTAT);
    expect(g.detail.map((l) => l.motif)).toEqual(['Parcours de drift fini', 'Médaille d’or']);
    expect(g.dollars).toBe(100);
    const { bilan } = cloturer(etatVide(), RESULTAT);
    const ids = bilan.hautsFaits.map((h) => h.id);
    expect(ids).toEqual(expect.arrayContaining(['premier-drift', 'drift-argent', 'drift-or']));
    for (const id of ['premier-drift', 'drift-argent', 'drift-or']) {
      const def = HAUTS_FAITS.find((h) => h.id === id)!;
      expect(def.recompense.dollars ?? 0).toBe(0);
      for (const article of def.recompense.articles ?? []) {
        expect(articleParId(article)?.famille).toBe('sticker');
        expect(stickerById(article.replace(/^sticker-/, ''))).toBeDefined();
      }
    }
    expect(bilan.deblocages.map((a) => a.id)).toEqual(expect.arrayContaining(['sticker-graffiti-fleche', 'sticker-graffiti-gaz', 'sticker-etoile-laurier']));
  });

  it('écran de fin : le score à la place du temps, le meilleur drift, le plus long, la médaille', () => {
    const bilan: Bilan = { resultat: RESULTAT, gains: calculerGains(RESULTAT), solde: 500, hautsFaits: [], deblocages: [] };
    const html = renderToStaticMarkup(createElement(FinCourseVue, { bilan, onRejouer: () => undefined, onGarage: () => undefined }));
    const t = html.replace(/<[^>]+>/g, ' ').replace(/[ \n\t]+/g, ' ');
    expect(t).toContain('Drift');
    expect(t).toContain(`${(12450).toLocaleString('fr-FR')} points`);
    expect(t).toContain(`Meilleur drift ${(2310).toLocaleString('fr-FR')} points, le plus long 4,4 s, ×5 au plus.`);
    expect(t).toContain('Médaille d’or au sec');
    expect(t).toContain('2:23.2 · ');
    expect(t).not.toContain('record');
  });

  it('à l’arrivée : le record toutes catégories et celui du véhicule', () => {
    expect(ligneRecordDrift(900, 'sec', undefined, undefined)).toBeNull();
    const dit = (score: number, ancien: number, vehicule?: number) => ligneRecordDrift(score, 'pluie', ancien, vehicule)!;
    expect(dit(5000, 4000, 3000)).toEqual({ texte: 'Nouveau record toutes catégories sous la pluie (+' + formatPoints(1000) + ')', record: true });
    expect(dit(3500, 4000, 3000).record).toBe(true);
    expect(dit(3500, 4000, 3000).texte).toContain('Nouveau record avec ce véhicule (+500 points)');
    expect(dit(3500, 4000)).toMatchObject({ record: false });
    expect(dit(3500, 4000).texte).toContain('Premier score avec ce véhicule');
    expect(dit(2000, 4000, 3000).texte).toContain(`avec ce véhicule · ${formatPoints(3000)}`);
    expect(dit(2000, 4000, 4000).texte).toBe(`Record toutes catégories sous la pluie · ${formatPoints(4000)}`);
  });
});
