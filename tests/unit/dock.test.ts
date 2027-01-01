// Dock : fermé, compact ou agrandi (origine, lecture tolérante, sauvegarde), pile des niveaux
// (« Retour »), et recadrage de la scène au-dessus du dock agrandi.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createStore, get, set } from 'idb-keyval';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOCK_TOP_MARGIN, dockShift, easeOutCubic } from '../../src/scene/fit.ts';
import { DEFAULT_DOCK, DOCK_KEY, sanitizeDock, sanitizeLevels } from '../../src/state/dock.ts';

describe('taille du dock', () => {
  it('s’ouvre sur sa grille ; seul un « fermé » explicite se relit', () => {
    expect(DEFAULT_DOCK).toEqual({ closed: false });
    expect(sanitizeDock({ closed: true, expanded: true })).toEqual({ closed: true });
    for (const raw of [null, undefined, 42, 'agrandi', [], {}, { expanded: true }, { closed: 'oui' }, { closed: 1 }]) expect(sanitizeDock(raw), JSON.stringify(raw)).toEqual({ closed: false });
  });
});

describe('pile des niveaux du dock', () => {
  it('n’accepte que l’ordre de l’atelier : une zone de peinture, puis le nuancier', () => {
    const zone = { kind: 'zone', zone: 'carrosserie', step: 'couleur' } as const;
    const picker = { kind: 'nuancier', target: 'color' } as const;
    expect(sanitizeLevels('peinture', [zone, picker])).toEqual([zone, picker]);
    expect(sanitizeLevels('peinture', [picker])).toEqual([]);
    expect(sanitizeLevels('peinture', [zone, zone])).toEqual([zone]);
    expect(sanitizeLevels('ambiance', [zone])).toEqual([]);
    expect(sanitizeLevels('peinture', [{ kind: 'zone', zone: '<b>', step: 'couleur' }])).toEqual([]);
    expect(sanitizeLevels('peinture', 'zone')).toEqual([]);
  });

  it('« Retour » ramène à la grille d’un appui ; seuls le nuancier et « Jouer » se quittent par étapes', async () => {
    vi.resetModules();
    const { useDock } = await import('../../src/state/dock.ts');
    const dock = useDock.getState;
    expect(dock().menu).toBe('accueil');
    expect(dock().back()).toBe(false);
    // Une zone choisie n'est pas un étage de plus : un seul « Retour ».
    dock().openEntry('peinture');
    expect(dock().menu).toBe('contenu');
    dock().setLevels([{ kind: 'zone', zone: 'carrosserie', step: 'finition' }]);
    expect(dock().back()).toBe(true);
    expect(dock().menu).toBe('accueil');
    expect(dock().levels).toEqual([]);
    expect(dock().zone).toBe('carrosserie');
    // Le nuancier, lui, rend la zone.
    dock().openEntry('peinture', 'toit');
    dock().push({ kind: 'nuancier', target: 'color' });
    expect(dock().back()).toBe(true);
    expect(dock().levels).toEqual([{ kind: 'zone', zone: 'toit', step: 'couleur' }]);
    // Une pièce du moteur ou un poste de carrosserie non plus.
    dock().openEntry('moteur');
    dock().setLevels([{ kind: 'element', element: 'culasses', libelle: 'Culasses' }]);
    expect(dock().levels).toHaveLength(1);
    expect(dock().back()).toBe(true);
    expect(dock().menu).toBe('accueil');
    // Hors de la peinture, pas de zone.
    dock().openEntry('ambiance');
    dock().push({ kind: 'zone', zone: 'toit', step: 'couleur' });
    expect(dock().levels).toEqual([]);
    // Ouverture de l'extérieur : le dock se rouvre s'il était fermé ; fermé, il repart de sa grille.
    dock().setClosed(true);
    expect(dock().menu).toBe('accueil');
    dock().openEntry('peinture', 'jantes');
    expect(dock()).toMatchObject({ closed: false, entry: 'peinture', menu: 'contenu', levels: [{ kind: 'zone', zone: 'jantes', step: 'couleur' }] });
    dock().setClosed(true);
    dock().setClosed(false);
    expect(dock()).toMatchObject({ menu: 'accueil', entry: 'peinture', levels: [] });
  });
});

describe('sauvegarde du dock', () => {
  type DockModule = typeof import('../../src/state/dock.ts');

  async function launch(): Promise<DockModule['useDock']> {
    vi.resetModules();
    const { useDock } = await import('../../src/state/dock.ts');
    await vi.waitFor(() => expect(useDock.getState().hydrated).toBe(true));
    return useDock;
  }

  const db = () => createStore('pimpmybichon', 'kv');

  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  it('retrouve le dock fermé au lancement suivant, sans sa mesure à l’écran', async () => {
    const first = await launch();
    expect(first.getState().closed).toBe(false);
    first.getState().setTop(320);
    first.getState().setClosed(true);
    await vi.waitFor(async () => {
      const raw = await get<string>(DOCK_KEY, db());
      expect(raw ? (JSON.parse(raw) as { state: unknown }).state : null).toEqual({ closed: true });
    });
    const second = await launch();
    expect(second.getState().closed).toBe(true);
    expect(second.getState().top).toBeNull();
  });

  it('lancé en paysage, le menu s’ouvre fermé sans toucher à la sauvegarde ; en portrait, rien ne change', async () => {
    const stub = (paysage: boolean) => {
      globalThis.matchMedia = ((requete: string) => ({ matches: paysage && requete.includes('landscape') })) as typeof globalThis.matchMedia;
    };
    try {
      stub(true);
      const paysage = await launch();
      expect(paysage.getState().closed).toBe(true);
      paysage.getState().setClosed(false);
      await vi.waitFor(async () => {
        const raw = await get<string>(DOCK_KEY, db());
        expect(raw ? (JSON.parse(raw) as { state: unknown }).state : null).toEqual({ closed: false });
      });
      // La séance se ferme menu fermé : la sauvegarde ne retient pas cette fermeture, un lancement en portrait rouvre le menu.
      paysage.getState().setClosed(true);
      await new Promise((fini) => setTimeout(fini, 50));
      stub(false);
      expect((await launch()).getState().closed).toBe(false);
    } finally {
      delete (globalThis as { matchMedia?: unknown }).matchMedia;
    }
  });

  it.each([
    [{ expanded: true }, 1],
    [{ expanded: '<script>' }, 1],
    [{ expanded: true, extra: 1 }, 0],
  ])('une sauvegarde d’avant (%j, version %i) rouvre le dock ouvert', async (state, version) => {
    await set(DOCK_KEY, JSON.stringify({ state, version }), db());
    expect((await launch()).getState().closed).toBe(false);
  });
});

describe('recadrage au-dessus du dock agrandi', () => {
  it('ne bouge rien sans dock agrandi', () => {
    expect(dockShift(844, null)).toBe(0);
    expect(dockShift(844, Number.NaN)).toBe(0);
    expect(dockShift(0, 300)).toBe(0);
  });

  it('amène la cible au milieu de la partie libre', () => {
    const height = 844;
    const top = 340;
    const shift = dockShift(height, top);
    // La cible, au centre de l'image, remonte de `shift` pixels.
    expect(height / 2 - shift).toBeCloseTo((height * DOCK_TOP_MARGIN + top) / 2, 0);
    expect(shift).toBeGreaterThan(0);
  });

  it('ne descend jamais la vue, et borne un haut de dock hors de l’écran', () => {
    expect(dockShift(844, 844)).toBe(0);
    expect(dockShift(844, 2000)).toBe(0);
    expect(dockShift(844, -50)).toBe(dockShift(844, 0));
  });

  it('la courbe de transition part de 0 et arrive à 1', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(2)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });
});
