// Menu du garage (src/data/dockMenu.ts) : une seule grille, tout à un appui, sans tuile moteur pour un véhicule sans moteur.
import { describe, expect, it } from 'vitest';
import { DOCK_MENU, entreeDe, tuiles } from '../../src/data/dockMenu.ts';

describe('menu du garage', () => {
  it('douze tuiles dans l’ordre (trois rangées de quatre) ; « Jouer » a son propre bouton', () => {
    expect(tuiles(true).map((entry) => entry.label)).toEqual(['Véhicule', 'Booster', 'Peinture', 'Stickers', 'Carrosserie', 'Roues', 'Phares', 'Néons', 'Moteur', 'Échappement', 'Intérieur', 'Ambiance']);
    expect(DOCK_MENU.filter((entry) => entry.cachee).map((entry) => entry.id)).toEqual(['sortie']);
    expect(new Set(DOCK_MENU.map((entry) => entry.id)).size).toBe(DOCK_MENU.length);
  });

  it('un véhicule sans moteur déclaré n’a ni Booster, ni Moteur, ni Échappement', () => {
    expect(tuiles(false).map((entry) => entry.id)).toEqual(['vehicule', 'peinture', 'stickers', 'carrosserie', 'roues', 'phares', 'neons', 'interieur', 'ambiance']);
    expect(entreeDe('moteur', false)).toBeUndefined();
    expect(entreeDe('moteur', true)?.label).toBe('Moteur');
    expect(entreeDe('sortie', false)?.label).toBe('Jouer');
  });
});
