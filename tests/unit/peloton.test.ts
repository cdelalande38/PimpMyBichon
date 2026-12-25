// La course à plusieurs (src/drive/adversaire/peloton.ts, pelotonEnCourse.ts) : personne ne se traverse, ne saute, ne sort
// de la route ni ne reste bloqué, quel que soit le joueur ; la grille tient sur tous les départs ; le choix du menu, les
// gains, les hauts faits et la carrière suivent la place. Les courses entières sur les 16 cartes se rejouent avec
// `courseSimulee` (./peloton-simulation.ts) ; ici, un échantillon court.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADVERSAIRES, COURSE_PELOTON, lireAdversaires, NIVEAUX_DUEL, PARTANTS, relireChoixDuel, relireChoixPeloton } from '../../src/data/adversaires.ts';
import { CARRIERE, epreuveDe, lireCarriere, placeVisee, type RendezVous } from '../../src/data/carriere.ts';
import { REFERENCES } from '../../src/data/courses.ts';
import { REFERENCES_DRIFT } from '../../src/data/drift.ts';
import { MAPS } from '../../src/data/maps.ts';
import { modeDe } from '../../src/data/modes.ts';
import { vehicleById, VEHICLES } from '../../src/data/vehicles.ts';
import { partantsParDefaut } from '../../src/drive/adversaire/choix.ts';
import { devant } from '../../src/drive/adversaire/contact.ts';
import { PelotonEnCourse, rangDepart, tirerPlateau } from '../../src/drive/adversaire/pelotonEnCourse.ts';
import { choisirVoix } from '../../src/drive/adversaire/son.ts';
import { armerDepart, createDepart, distanceArrivee } from '../../src/drive/depart.ts';
import { createPilot, performanceRoute } from '../../src/drive/pilote.ts';
import { cloturerCourse } from '../../src/jeu/bilan.ts';
import { duelImpose, echecEnCourse, jugerRendezVous, medailleDeCarriere } from '../../src/jeu/carriere.ts';
import type { PlaceCourse, ResultatCourse } from '../../src/jeu/contrat.ts';
import { calculerGains } from '../../src/jeu/gains.ts';
import { resultatDe } from '../../src/state/drive.ts';
import { texteVerdict } from '../../src/ui/carriere/ProchainRendezVous.tsx';
import { alea, carte, courseSimulee, type Joueur } from './peloton-simulation.ts';

const [FACILE, NORMAL, DIFFICILE] = NIVEAUX_DUEL as [typeof NIVEAUX_DUEL[number], typeof NIVEAUX_DUEL[number], typeof NIVEAUX_DUEL[number]];
const VEHICULE = ADVERSAIRES[0]!.vehicule;

describe('dans le peloton', () => {
  // Une route étroite de lacets, une ville large ; toutes les façons de gêner.
  const essais: [string, 3 | 6, Joueur][] = [
    ['monaco-ville', 6, 'normal'], ['monaco-ville', 6, 'arrete'], ['monaco-ville', 6, 'zigzag'],
    ['paris-seine', 6, 'normal'], ['docks-yokohama', 6, 'freine'], ['docks-yokohama', 6, 'normal'], ['miami-beach', 3, 'arrete'], ['tokyo-neons', 6, 'recule'],
  ];
  it.each(essais)('%s, %i au départ, joueur « %s » : ni traversée, ni saut, ni sortie, ni blocage', { timeout: 60_000 }, (map, partants, joueur) => {
    const m = courseSimulee({ map, partants, niveau: NORMAL, vehicule: VEHICULE, joueur });
    expect(m.recouvrement).toBeLessThan(0.02);
    expect(m.sauts).toBe(0);
    // Vitesse de côté : un rival glisse, il ne saute pas (7 m/s : 12 cm par image à 60 images par seconde).
    expect(m.cote).toBeLessThan(7);
    expect(m.poussee).toBeLessThan(12);
    expect(m.sortie).toBeLessThan(0.3);
    expect(m.attente).toBeLessThan(2.5);
    // Joueur arrêté : tous les autres passent et finissent.
    if (joueur === 'arrete') expect(m.restants).toBe(0);
    expect(m.depassements).toBeGreaterThan(0);
  });

  // Joueur planté en travers juste après la grille, route étroite, vraies tailles : le camion restait 26 s dans son pare-chocs.
  it.each([[1, 1, 1.4, -1], [5, 21, 0.8, -1], [1, 9, 2, -0.4]])('un joueur arrêté juste devant la grille (départ %i, tirage %i) est contourné', { timeout: 60_000 }, (depart, graine, arret, braque) => {
    const m = courseSimulee({ map: 'plateau-matheysin', depart: carte('plateau-matheysin').route.starts[depart]!, partants: 6, niveau: NORMAL, vehicule: 'van', joueur: 'bloque', graine, arret, braque, max: 40 });
    // Le temps de s'arrêter, de se décider et de se décaler de toute la largeur de la route.
    expect(m.arret).toBeLessThan(5);
    expect(m.recouvrement).toBeLessThan(0.02);
  });

  it('juste après le vert, la place est celle de la grille, sans temps d’écart avant la ligne', () => {
    const vues: [number, number | null][] = [];
    courseSimulee({ map: 'miami-beach', partants: 6, niveau: NORMAL, vehicule: VEHICULE, joueur: 'normal', max: 0.3, trace: (_t, p) => vues.push([p.place, p.ecart]) });
    expect(vues.length).toBeGreaterThan(5);
    for (const v of vues) expect(v).toEqual([4, null]);
  });

  it('la même course, deux fois : le même résultat', () => {
    const une = () => courseSimulee({ map: 'monaco-ville', partants: 3, niveau: NORMAL, vehicule: VEHICULE, joueur: 'normal', graine: 4, max: 30 });
    expect(une()).toEqual(une());
  });
});

describe('le plateau et la grille', () => {
  it('des véhicules tous différents, et pas toujours les mêmes', () => {
    const tirages = Array.from({ length: 12 }, (_, k) => tirerPlateau(5, alea(k)));
    for (const t of tirages) expect(new Set(t.map((e) => e.vehicule.id)).size).toBe(5);
    expect(new Set(tirages.map((t) => t.map((e) => e.adversaire.id).join())).size).toBeGreaterThan(6);
    // Les rivaux nommés par un rendez-vous partent en tête, dans l'ordre ; le reste est tiré au sort, sans eux.
    const nommes = [ADVERSAIRES[3]!.id, ADVERSAIRES[1]!.id];
    const avecEux = Array.from({ length: 12 }, (_, k) => tirerPlateau(5, alea(k), ADVERSAIRES, nommes).map((e) => e.adversaire.id));
    for (const ids of avecEux) expect([ids.slice(0, 2), new Set(ids).size]).toEqual([nommes, 5]);
    expect(new Set(avecEux.map((ids) => ids.join())).size).toBeGreaterThan(6);
    // Un seul véhicule pour tous les adversaires : on ne le tire qu'une fois.
    expect(tirerPlateau(5, alea(1), ADVERSAIRES.map((a) => ({ ...a, vehicule: VEHICULE })))).toHaveLength(1);
  });

  it('sur tous les départs de toutes les cartes : derrière la ligne, sans se toucher, le joueur 2e sur 3 et 4e sur 6', () => {
    const perf = performanceRoute(vehicleById(VEHICULE)!);
    expect(PARTANTS.map(rangDepart)).toEqual([1, 3]);
    for (const map of MAPS) {
      const { route, rail } = carte(map.id);
      for (const partants of PARTANTS) {
        const p = new PelotonEnCourse(tirerPlateau(partants - 1, alea(partants)), rail, NORMAL, perf);
        const pilote = createPilot(rail, perf);
        for (const d of route.starts) {
          const ici = `${map.id} ${d.id} ${partants}`;
          pilote.reset(d.at);
          const aCourir = distanceArrivee(rail, d);
          const etat = armerDepart(createDepart(), pilote.motion.s, rail.loop, false, 1, aCourir);
          let ligne = Number.NaN;
          p.surGrille = (s) => { ligne = s; };
          p.depart(pilote, perf.kind, etat, pilote.motion.s, pilote.motion.offset, 1, aCourir);
          expect(ligne, ici).toBe(etat.ligne);
          const bord = ligne + p.joueur.demiLongueur;
          const avant = p.coureurs.map((c) => devant(bord, c.s, rail.length, rail.loop) + c.demiLongueur);
          expect(Math.max(...avant), ici).toBeLessThan(0.01);
          expect(avant.filter((a) => a > avant[0]!).length, ici).toBe(rangDepart(partants));
          expect(p.place, ici).toBe(rangDepart(partants) + 1);
          p.coureurs.forEach((a, i) => p.coureurs.slice(i + 1).forEach((b) => {
            const libre = Math.max(Math.abs(devant(a.s, b.s, rail.length, rail.loop)) - a.demiLongueur - b.demiLongueur, Math.abs(a.offset - b.offset) - a.demiLargeur - b.demiLargeur);
            expect(libre, ici).toBeGreaterThan(0);
            if (!rail.loop) expect(Math.min(a.s, b.s), ici).toBeGreaterThan(-1e-6);
          }));
          // La même arrivée pour tous, propre au départ ou bout de la route.
          if (aCourir > 0) expect((etat.ligne + etat.aCourir) % rail.length, ici).toBeCloseTo(d.arrivee! % rail.length, 5);
        }
      }
    }
  });

  it('le classement donne un temps à tous et laisse chacun où il est', () => {
    const { route, rail } = carte('monaco-ville');
    const perf = performanceRoute(vehicleById(VEHICULE)!);
    const p = new PelotonEnCourse(tirerPlateau(5, alea(2)), rail, FACILE, perf);
    const pilote = createPilot(rail, perf);
    pilote.reset(route.starts[0]!.at);
    const etat = armerDepart(createDepart(), pilote.motion.s, rail.loop, false, 1, 0);
    p.depart(pilote, perf.kind, etat, pilote.motion.s, pilote.motion.offset, 1, 0);
    const avant = p.rivaux.map((r) => [r.pilote.pilot.motion.s, r.pilote.pilot.motion.speed]);
    const c = p.classement(1, { nom: 'Toi', vehicule: 'x', couleur: '#fff' });
    expect(c).toMatchObject({ place: 1, partants: 6, niveau: 'facile' });
    expect(c.classement).toHaveLength(6);
    const temps = c.classement.map((l) => l.temps);
    expect(temps).toEqual([...temps].sort((a, b) => a - b));
    expect(temps.at(-1)!).toBeGreaterThan(30);
    expect(p.rivaux.map((r) => [r.pilote.pilot.motion.s, r.pilote.pilot.motion.speed])).toEqual(avant);
  });
});

describe('la difficulté, à plusieurs', () => {
  it('une conduite par nombre au départ et par niveau, plus rapide d’un niveau au suivant ; un niveau inconnu est refusé', () => {
    for (const n of PARTANTS) {
      const r = NIVEAUX_DUEL.map((niveau) => COURSE_PELOTON.niveaux[n]![niveau.id]!);
      for (const cle of ['allure', 'freinage', 'audace'] as const) for (let i = 1; i < r.length; i += 1) expect(r[i]![cle]!, `${n} ${cle}`).toBeGreaterThan(r[i - 1]![cle]!);
    }
    const livre = JSON.parse(readFileSync('public/assets/adversaires/adversaires.json', 'utf8')) as { course: object };
    expect(lireAdversaires(livre, VEHICLES).problemes).toEqual([]);
    expect(lireAdversaires({ ...livre, course: { ...livre.course, niveaux: { 6: { dur: { allure: 0.9 } } } } }, VEHICLES).problemes).toHaveLength(1);
    expect(lireAdversaires({ ...livre, course: { ...livre.course, niveaux: { 6: { facile: { allure: 2 } } } } }, VEHICLES).problemes).toHaveLength(1);
  });

  it.each(['cox', 'sportive'])('au Difficile à six, la première place se gagne au NOS et à la préparation (%s)', { timeout: 60_000 }, (vehicule) => {
    const course = (nos: number, pieces?: Record<string, string>) => courseSimulee({ map: 'miami-beach', partants: 6, niveau: DIFFICILE, vehicule, joueur: 'normal', graine: 11, nos, ...(pieces && { pieces }) }).place;
    expect(course(180, { reprog: 'stage2', carbu: 'gros-carbu', nitro: 'nitro-moyen' })).toBe(1);
    expect(course(0)).toBeGreaterThan(1);
  });
});

describe('le choix au menu', () => {
  it('une sauvegarde d’avant garde son duel, ou devient « Contre la montre »', () => {
    const duel = { actif: true, adversaire: null, niveau: 'facile' };
    expect(relireChoixDuel(duel).actif).toBe(true);
    for (const avant of [duel, { ...duel, actif: false }, {}, null, 'x']) expect(relireChoixPeloton(avant)).toEqual({ peloton: false, partants: null });
    expect(modeDe('tours3', false, relireChoixPeloton({ actif: false }).peloton)).toBe('chrono');
    expect(relireChoixPeloton({ peloton: true, partants: 3 })).toEqual({ peloton: true, partants: 3 });
    expect(relireChoixPeloton({ peloton: true, actif: true, partants: 4 })).toEqual({ peloton: false, partants: null });
  });
  it('six au départ, trois en qualité Économie', () => {
    expect([partantsParDefaut('eco'), partantsParDefaut('standard')]).toEqual([3, 6]);
  });
});

const place = (p: number, partants: 3 | 6, niveau = NORMAL): PlaceCourse => ({ place: p, partants, niveau: niveau.id, palier: niveau.gains, classement: [] });
const course = (peloton?: PlaceCourse): ResultatCourse => ({
  carte: 'c', depart: 'd', vehicule: VEHICULE, format: 'tour1', meteo: 'sec', moment: 'jour', temps: 60, tours: [60], ancienRecord: null, medaille: null,
  stats: { distance: 1000, vitesseMax: 100, glisse: 0, chocs: 1, nos: 0 }, ...(peloton && { peloton }),
});

describe('ce que rapporte la place', () => {
  it('la base du format, puis la place selon la difficulté ; à trois, 60 % pour les deux premiers', () => {
    const base = calculerGains(course()).dollars;
    const paie = (p: PlaceCourse) => calculerGains(course(p)).dollars - base;
    expect([1, 2, 3, 4].map((n) => [FACILE, NORMAL, DIFFICILE].map((niveau) => paie(place(n, 6, niveau))))).toEqual([[40, 70, 110], [20, 40, 60], [10, 20, 30], [0, 0, 0]]);
    expect([1, 2, 3].map((n) => paie(place(n, 3, DIFFICILE)))).toEqual([66, 36, 0]);
  });

  it('ni record ni médaille au temps, même sur un temps en or', () => {
    const r = resultatDe({ ...course(place(1, 6)), temps: 0.1 }, {});
    expect([r.medaille, r.ancienRecord]).toEqual([null, null]);
  });

  it('un haut fait à la première victoire à six, par difficulté', async () => {
    const { useJeu } = await import('../../src/state/jeu.ts');
    useJeu.setState(useJeu.getInitialState(), true);
    const ids = (p: PlaceCourse) => cloturerCourse(course(p)).hautsFaits.map((h) => h.id).filter((id) => id.startsWith('peloton-'));
    expect(ids(place(2, 6))).toEqual([]);
    expect(ids(place(1, 3))).toEqual([]);
    expect(ids(place(1, 6))).toEqual(['peloton-argent']);
    expect(ids(place(1, 6))).toEqual([]);
    expect(ids(place(1, 6, DIFFICILE))).toEqual(['peloton-or']);
  });
});

describe('la carrière', () => {
  const modele = CARRIERE.find((r) => r.format === 'tour1' && r.objectif === 'finir')!;
  const brut = (autre: Record<string, unknown>) => ({ format: 'pmb-carriere', version: 2, saisons: [{ id: 's', titre: 'S', sousTitre: 'Une saison', rendezVous: [{ ...modele, id: 'essai', contraintes: [], ...autre }] }] });
  const lire = (autre: Record<string, unknown>) => lireCarriere(brut(autre), { cartes: MAPS, references: REFERENCES, drift: REFERENCES_DRIFT, niveaux: NIVEAUX_DUEL, vehicules: VEHICLES, adversaires: ADVERSAIRES });

  it('un rendez-vous peut imposer le nombre au départ, la difficulté et la place', () => {
    const lu = lire({ objectif: 'podium', partants: 6, niveau: 'normal' });
    expect(lu.problemes).toEqual([]);
    expect(lu.rendezVous[0]).toMatchObject({ objectif: 'podium', partants: 6, niveau: 'normal' });
    expect(epreuveDe(lu.rendezVous[0]!)).toBe('Course à 6');
    expect(duelImpose(lu.rendezVous[0]!)).toMatchObject({ actif: false, peloton: true, partants: 6, niveau: 'normal' });
    for (const faux of [{ objectif: 'podium', niveau: 'normal' }, { objectif: 'premier', partants: 4, niveau: 'normal' }, { objectif: 'premier', partants: 3 }, { objectif: 'finir', partants: 6 }, { objectif: 'podium', partants: 6, niveau: 'normal', format: 'balade' }]) expect(lire(faux).problemes, JSON.stringify(faux)).not.toEqual([]);
    // Depuis la saison 6, le fichier livré en a, à trois et à six.
    for (const n of PARTANTS) expect(CARRIERE.some((r) => r.partants === n), String(n)).toBe(true);
  });

  it('la carrière garde la médaille de la place : l’or au premier, rien hors du podium', () => {
    const medailles = (partants: 3 | 6) => Array.from({ length: partants }, (_, k) => medailleDeCarriere(course(place(k + 1, partants))));
    expect(medailles(6)).toEqual(['or', 'argent', 'bronze', null, null, null]);
    expect(medailles(3)).toEqual(['or', 'argent', null]);
    expect(medailleDeCarriere({ ...course(), medaille: 'bronze' })).toBe('bronze');
  });

  it('jugé à la place, et dit en clair', () => {
    const rdv = (objectif: 'podium' | 'premier', partants: 3 | 6): RendezVous => ({ ...modele, objectif, partants, niveau: 'normal', contraintes: [] });
    const juger = (r: RendezVous, p?: PlaceCourse) => jugerRendezVous(r, { ...course(p), carte: r.carte, depart: r.depart, meteo: r.meteo, moment: r.moment, format: r.format }, null);
    expect([placeVisee(rdv('podium', 6)), placeVisee(rdv('podium', 3)), placeVisee(rdv('premier', 6))]).toEqual([3, 2, 1]);
    expect(juger(rdv('podium', 6), place(3, 6))).toMatchObject({ reussi: true, raison: 'place' });
    expect(juger(rdv('podium', 6), place(5, 6))).toMatchObject({ reussi: false, raison: 'trop-loin', ecart: 2 });
    expect(juger(rdv('podium', 3), place(3, 3))).toMatchObject({ reussi: false, raison: 'trop-loin' });
    expect(juger(rdv('premier', 3), place(1, 3))).toMatchObject({ reussi: true });
    // Couru seul, à trois au lieu de six, ou à une autre difficulté : ce n'était pas le rendez-vous.
    for (const p of [undefined, place(1, 3), place(1, 6, FACILE)]) expect(juger(rdv('premier', 6), p)).toMatchObject({ reussi: false, raison: 'non-conforme', ecarts: ['partants'] });
    expect(echecEnCourse(rdv('podium', 6), { chocs: 0, nos: 0 }, 9e9, null, false)).toBeNull();
    expect(echecEnCourse(rdv('podium', 6), { chocs: 0, nos: 0 }, 0, null, true)).toBe('devance');
    const manque = { ...juger(rdv('podium', 6), place(4, 6)), rendezVous: rdv('podium', 6), numero: 2, saisonNumero: 1 } as Parameters<typeof texteVerdict>[0];
    expect(texteVerdict(manque, { temps: 60, peloton: place(4, 6) }).phrase).toBe('Il fallait monter sur le podium : tu finis 4e sur 6, à une place près.');
  });
});

describe('les moteurs qu’on entend', () => {
  beforeEach(() => void vi.useRealTimers());
  it('les deux plus proches, chacun gardant sa voix tant qu’un autre n’est pas nettement plus près', () => {
    const { rail } = carte('monaco-ville');
    const r = (id: number, s: number) => ({ id, corps: { s, present: true }, pilote: { pilot: { rail } } }) as never;
    const a = r(1, 110);
    const b = r(2, 130);
    const c = r(3, 135);
    const voix: Parameters<typeof choisirVoix>[2] = [null, null];
    const p = { enPiste: true, rivaux: [c, a, b] };
    choisirVoix(p, 100, voix);
    expect(voix).toEqual([a, b]);
    // `c` passe à peine devant `b` : personne ne change ; nettement : il prend la voix de `b`, `a` garde la sienne.
    (c as { corps: { s: number } }).corps.s = 128;
    choisirVoix(p, 100, voix);
    expect(voix).toEqual([a, b]);
    (c as { corps: { s: number } }).corps.s = 104;
    choisirVoix(p, 100, voix);
    expect(voix).toEqual([a, c]);
    choisirVoix(null, 100, voix);
    expect(voix).toEqual([null, null]);
  });
});
