// L'histoire de la carrière : ses textes (public/assets/carriere/histoire.json, src/data/histoire.ts), la scène à jouer,
// la lettre gagnée et le mot de fin (src/jeu/histoire.ts), ce qui a été vu dans la sauvegarde (src/state/jeu.ts).
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createStore, get, set } from 'idb-keyval';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADVERSAIRES } from '../../src/data/adversaires.ts';
import { CARRIERE, SAISONS } from '../../src/data/carriere.ts';
import { HISTOIRE, LETTRES_ENSEIGNE, lireHistoire, neonDe, TEMPS_INTRO, TEXTE_MAX, type Histoire } from '../../src/data/histoire.ts';
import { MAPS } from '../../src/data/maps.ts';
import { cleScene, lettreDe, motDeFin, nettoyerScenesVues, sceneAJouer, type ScenesVues } from '../../src/jeu/histoire.ts';
import { progressionVide } from '../../src/jeu/carriere.ts';
import type { VerdictRendezVous } from '../../src/jeu/carriereCloture.ts';

const [S1, S2] = SAISONS as unknown as [(typeof SAISONS)[number], (typeof SAISONS)[number]];
const derniere = SAISONS[SAISONS.length - 1]!;
const CONTEXTE = { cartes: MAPS.map((m) => m.id), personnages: ADVERSAIRES.map((a) => a.id) };

/** Les `n` premiers rendez-vous réussis. */
const reussis = (n: number) => ({ ...progressionVide(), resultats: Object.fromEntries(CARRIERE.slice(0, n).map((r) => [r.id, { reussi: true, essais: 1, medaille: null, meilleurTemps: 60 }])) });

/** Joue tout ce que le panneau proposerait d'affilée ; rend les clés, dans l'ordre. */
function jouees(vues: ScenesVues, n: number): string[] {
  const cles: string[] = [];
  let etat = vues;
  for (let scene = sceneAJouer(etat, reussis(n), SAISONS); scene && cles.length < 10; scene = sceneAJouer(etat, reussis(n), SAISONS)) {
    cles.push(cleScene(scene));
    etat = { ...etat, [cleScene(scene)]: true };
  }
  return cles;
}

describe('histoire.json', () => {
  it('se lit sans problème : personnages, décors et longueurs', () => {
    expect(HISTOIRE.problemes).toEqual([]);
    expect(HISTOIRE.intro.map((t) => t.decor)).toEqual(TEMPS_INTRO);
    expect(HISTOIRE.intro.find((t) => t.decor === 'cartes')?.cartes).toHaveLength(5);
    expect(HISTOIRE.rates.length).toBeGreaterThan(1);
  });

  it('chaque saison a son enseigne, son ouverture et sa fin ; chaque rendez-vous, son avant et son après', () => {
    for (const s of SAISONS) {
      const h = HISTOIRE.saisons[s.id];
      expect(h?.ouverture.length, `ouverture de ${s.id}`).toBeGreaterThan(0);
      expect(h?.fin.length, `fin de ${s.id}`).toBeGreaterThan(0);
      expect(neonDe(s.id)).toMatch(/^#[0-9a-f]{6}$/i);
    }
    const muets = CARRIERE.filter((r) => !HISTOIRE.rendezVous[r.id]?.avant || !HISTOIRE.rendezVous[r.id]?.apres).map((r) => r.id);
    expect(muets).toEqual([]);
  });

  it('une réplique abîmée s’écarte seule ; un fichier étranger ne raconte rien', () => {
    const bon = { qui: null, texte: 'Bonjour.', decor: 'garage' };
    const lue = lireHistoire(
      {
        format: 'pmb-histoire',
        version: 1,
        saisons: { a: { neon: 'rose', ouverture: [bon, { ...bon, decor: 'lune' }, { ...bon, qui: 'personne' }, { ...bon, texte: 'x'.repeat(TEXTE_MAX + 1) }, null] } },
        rendezVous: { r: { avant: { qui: 'inconnue', texte: 'Psst.' }, apres: 3 } },
        rates: 'non',
      },
      CONTEXTE,
    );
    expect(lue.saisons.a?.ouverture).toEqual([bon]);
    expect(lue.saisons.a?.fin).toEqual([]);
    expect(lue.saisons.a?.neon).toMatch(/^#/);
    expect(lue.rendezVous.r).toEqual({ avant: { qui: 'inconnue', texte: 'Psst.' }, apres: undefined });
    expect(lue.rates).toEqual([]);
    expect(lue.problemes.length).toBeGreaterThanOrEqual(6);
    for (const brut of [null, undefined, [], 'x', { format: 'autre', version: 1 }, { format: 'pmb-histoire', version: 2 }]) {
      expect(lireHistoire(brut, CONTEXTE)).toMatchObject({ intro: [], saisons: {}, rendezVous: {}, rates: [] });
    }
  });
});

describe('la scène à jouer en arrivant sur la carrière', () => {
  it('joueur neuf : l’intro, puis l’ouverture de la saison 1, une seule fois', () => {
    expect(jouees({}, 0)).toEqual(['intro', `ouverture:${S1.id}`]);
    expect(jouees({ intro: true, [`ouverture:${S1.id}`]: true }, 0)).toEqual([]);
    expect(jouees({ intro: true, [`ouverture:${S1.id}`]: true }, 5)).toEqual([]);
  });

  it('joueur déjà avancé : l’intro et l’ouverture de sa saison, rien du passé', () => {
    expect(jouees({}, S1.rendezVous.length + 3)).toEqual(['intro', `ouverture:${S2.id}`]);
  });

  it('saison bouclée : sa fin, puis l’ouverture de la suivante ; la dernière, sa fin seule', () => {
    const vu = { intro: true, [`ouverture:${S1.id}`]: true } as const;
    expect(jouees(vu, S1.rendezVous.length)).toEqual([`fin:${S1.id}`, `ouverture:${S2.id}`]);
    expect(jouees({ intro: true, [`ouverture:${derniere.id}`]: true }, CARRIERE.length)).toEqual([`fin:${derniere.id}`]);
  });

  it('tout bouclé avant l’histoire : l’intro seulement', () => {
    expect(jouees({}, CARRIERE.length)).toEqual(['intro']);
  });

  it('sans texte ou sans saison, rien ne se joue', () => {
    const muette: Histoire = { intro: [], saisons: {}, rendezVous: {}, rates: [], problemes: [] };
    expect(sceneAJouer({}, reussis(0), SAISONS, muette)).toBeNull();
    expect(sceneAJouer({ intro: true }, reussis(0), [])).toBeNull();
  });
});

describe('ce qui a été vu, dans la sauvegarde du jeu', () => {
  const db = () => createStore('pimpmybichon', 'kv');
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
    vi.resetModules();
  });
  const relire = async (state: unknown) => {
    await set('pmb-jeu', JSON.stringify({ state, version: 1 }), db());
    const { useJeu } = await import('../../src/state/jeu.ts');
    await vi.waitFor(() => expect(useJeu.persist.hasHydrated()).toBe(true));
    return useJeu;
  };

  it('lecture tolérante', () => {
    for (const brut of [undefined, null, 3, 'intro', ['intro']]) expect(nettoyerScenesVues(brut)).toEqual({});
    expect(nettoyerScenesVues({ intro: true, 'ouverture:x': true, 'fin:x': 'oui', autre: true, 'ouverture:<b>': true })).toEqual({ intro: true, 'ouverture:x': true });
  });

  it('une sauvegarde d’avant garde son solde et sa progression, et n’a rien vu', async () => {
    const useJeu = await relire({ solde: 420, articles: {}, hautsFaits: {}, cumuls: {}, carriere: reussis(3) });
    expect(useJeu.getState()).toMatchObject({ solde: 420, histoire: {} });
    expect(Object.keys(useJeu.getState().carriere.resultats)).toHaveLength(3);
  });

  it('une scène vue s’enregistre, et la remise à zéro l’oublie', async () => {
    const useJeu = await relire({ solde: 1, histoire: { intro: true } });
    useJeu.getState().marquerVue({ type: 'ouverture', saison: S1.id });
    const attendu = { intro: true, [`ouverture:${S1.id}`]: true };
    expect(useJeu.getState().histoire).toEqual(attendu);
    await vi.waitFor(async () => expect(JSON.parse((await get<string>('pmb-jeu', db()))!).state.histoire).toEqual(attendu));
    useJeu.getState().remettreAZero();
    expect(useJeu.getState().histoire).toEqual({});
  });
});

describe('l’enseigne et l’écran de fin', () => {
  it('une lettre par rendez-vous d’une saison de douze', () => {
    expect(LETTRES_ENSEIGNE.map((_, i) => lettreDe(i + 1, 12)).join('')).toBe('PIMPMYBICHON');
    expect(lettreDe(13, 12)).toBeNull();
    expect(lettreDe(1, 10)).toBeNull();
  });

  it('le tracé d’une lettre n’a que des nombres', async () => {
    const { traceSvg } = await import('../../src/ui/histoire/Enseigne.tsx');
    const { NEON_ALPHABET } = await import('../../src/data/neonAlphabet.ts');
    for (const lettre of LETTRES_ENSEIGNE) {
      const traits = NEON_ALPHABET[lettre]?.strokes.map(traceSvg) ?? [];
      expect(traits.length, lettre).toBeGreaterThan(0);
      for (const d of traits) expect(d).toMatch(/^M-?[\d.]+ -?[\d.]+([LCA][-\d. ]+)+Z?$/);
    }
  });

  const rdv = S1.rendezVous[4]!;
  const verdict = (v: Partial<VerdictRendezVous>) => ({ reussi: true, raison: 'fini', rendezVous: rdv, numero: 5, total: 12, dejaReussi: false, ...v }) as VerdictRendezVous;

  it('réussi pour la première fois : le mot de la bande et la lettre ; rejoué : ni l’un ni l’autre', () => {
    expect(motDeFin(verdict({}), 80)).toEqual({ replique: HISTOIRE.rendezVous[rdv.id]?.apres, lettre: LETTRES_ENSEIGNE[4] });
    expect(motDeFin(verdict({ dejaReussi: true }), 80)).toBeNull();
    expect(motDeFin(verdict({ dejaReussi: true, reussi: false, raison: 'trop-lent' }), 80)).toBeNull();
    expect(motDeFin(null, 80)).toBeNull();
    expect(motDeFin(verdict({ reussi: false, raison: 'non-conforme' }), 80)).toBeNull();
  });

  it('manqué : une phrase, la même pour la même course, et toutes servent', () => {
    const phrase = (temps: number) => motDeFin(verdict({ reussi: false, raison: 'trop-lent' }), temps);
    expect(phrase(71.234)).toEqual(phrase(71.234));
    expect(phrase(71.234)?.lettre).toBeNull();
    const dites = new Set(Array.from({ length: 200 }, (_, i) => phrase(60 + i * 0.137)?.replique?.texte));
    expect(dites.size).toBe(HISTOIRE.rates.length);
  });
});
