// Décor de la sortie de nuit et OpenStreetMap (src/drive/scene/decor.ts, enseignes.ts) : géométrie
// du palmier, mots des enseignes de commerces (un par genre, aucun nom), enseignes d'ambiance.

import { describe, expect, it } from 'vitest';
import { MAP_SHOP_KINDS } from '../../src/data/mapTypes.ts';
import { palmGeometry, shrubGeometry, treeGeometry } from '../../src/drive/scene/decor.ts';
import { DECOR_SIGN_CELLS, SHOP_SIGNS, shopSignCell, SIGN_ITEMS } from '../../src/drive/scene/enseignes.ts';

describe('décor des cartes enrichies par OpenStreetMap', () => {
  it('réserve les branches et les couronnes décalées du pin aux profils détaillés', () => {
    const eco = treeGeometry(true), pin = treeGeometry(true,true);
    expect(eco.index!.count/3).toBe(16);
    expect(pin.index!.count/3).toBeLessThanOrEqual(54);
    const p = pin.getAttribute('position'), t = pin.getAttribute('pmbTrunk');
    let rameaux = 0;
    for (let i=0;i<p.count;i++) {
      if (t.getX(i) === 1 && Math.hypot(p.getX(i),p.getZ(i)) > 1) rameaux++;
      expect(Math.hypot(p.getX(i),p.getZ(i))).toBeLessThan(4.3);
    }
    expect(rameaux).toBeGreaterThan(8);
    eco.dispose();
    pin.dispose();
  });

  it('pose un massif sur 18 triangles, avec les UV réservés aux arbustes', () => {
    const g = shrubGeometry();
    expect(g.index!.count / 3).toBe(18);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      expect(uv.getX(i)).toBeGreaterThanOrEqual(6);
      expect(uv.getX(i)).toBeLessThanOrEqual(7);
    }
    g.dispose();
  });

  it('le palmier est une silhouette légère : stipe et neuf palmes vues des deux faces', () => {
    const g = palmGeometry();
    const tri = g.getAttribute('position').count / 3;
    expect(g.getAttribute('normal')).toBeDefined();
    const uv = g.getAttribute('uv');
    const tige = g.getAttribute('pmbTrunk');
    let palmes = 0;
    for (let i=0; i<uv.count; i++) {
      if (tige.getX(i) === 1) continue;
      expect(uv.getX(i)).toBeGreaterThanOrEqual(4);
      expect(uv.getX(i)).toBeLessThanOrEqual(5);
      if (uv.getX(i) === 5) palmes++;
    }
    expect(palmes).toBe(9);
    expect(tri).toBeGreaterThan(30);
    expect(tri).toBeLessThan(60);
    g.computeBoundingBox();
    expect(g.boundingBox?.max.y).toBeGreaterThan(7.5);
    g.dispose();
  });

  it('réserve la couronne haute aux profils détaillés, pour quinze triangles de plus', () => {
    const leger = palmGeometry(false);
    const complet = palmGeometry(true);
    expect(complet.getAttribute('position').count - leger.getAttribute('position').count).toBe(45);
    complet.computeBoundingBox();
    leger.computeBoundingBox();
    expect(complet.boundingBox!.max.y).toBeGreaterThan(leger.boundingBox!.max.y);
    complet.dispose();
    leger.dispose();
  });

  it('chaque genre de commerce a son mot dans l’atlas, et l’atlas tient en 4 × 6 cases', () => {
    expect(SIGN_ITEMS.length).toBeLessThanOrEqual(28);
    for (const k of MAP_SHOP_KINDS) {
      expect(SIGN_ITEMS[shopSignCell(k)]).toBe(SHOP_SIGNS[k]);
      expect(SHOP_SIGNS[k]).toMatch(/^[A-ZÀ-Ý]+$/);
    }
  });

  it('les enseignes d’ambiance ne se font pas passer pour un commerce', () => {
    const commerces = new Set(Object.values(SHOP_SIGNS));
    for (const c of DECOR_SIGN_CELLS) {
      expect(c).toBeGreaterThanOrEqual(0);
      expect(commerces.has(SIGN_ITEMS[c] ?? '')).toBe(false);
    }
  });
});
