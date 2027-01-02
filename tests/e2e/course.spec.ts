// La course à plusieurs (25 décembre 2026 ; src/drive/adversaire/pelotonEnCourse.ts, src/ui/drive/Peloton.tsx) : le mode
// « Course », 3 ou 6 au départ et la difficulté ; la grille pendant les feux, la place à l'écran et sur la mini-carte ;
// à l'arrivée, la place, le classement complet, et « Revanche » qui garde les mêmes rivaux.
// Comme tests/e2e/duel.spec.ts, la route de la première carte est servie avec ses départs près du bout.
// Captures de revue à la demande : PMB_CAPTURES_COURSE=<dossier>.

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { DRIVE_STAGE_CLASS } from '../../src/drive/contrat.ts';
import { allerAEtape, attendreSurLaRoute, auSec, cartesDuMenu, commencerCourse, DELAI_ROUTE, HORS_CI, ENTREE_SORTIE, openApp, openEntry, pickMap, reglerSortie, waitForScene } from './helpers.ts';

const CAPTURES = process.env.PMB_CAPTURES_COURSE;
const PAYSAGE = { width: 844, height: 390 } as const;
const PORTRAIT = { width: 390, height: 844 } as const;
const stage = (page: Page) => page.locator(`.${DRIVE_STAGE_CLASS}`);
const dock = (page: Page) => page.locator('footer.dock');
const jouer = (page: Page) => dock(page).getByRole('button', { name: 'Jouer', exact: true });

async function photo(page: Page, nom: string): Promise<void> {
  if (!CAPTURES) return;
  mkdirSync(CAPTURES, { recursive: true });
  await page.screenshot({ path: resolve(CAPTURES, `${nom}.png`) });
}

/** Le menu, à la météo de la course sur la première carte, au sec ; ses départs posés `avant` m avant le bout. */
async function menuCourse(page: Page, avant: number): Promise<void> {
  const carte = cartesDuMenu()[0]!;
  await page.route(`**/assets/maps/${carte.id}/route.json`, async (route) => {
    const response = await route.fetch();
    const json = (await response.json()) as { length: number; starts: { at: number; arrivee?: number }[] };
    for (const start of json.starts) {
      start.at = json.length - avant;
      delete start.arrivee;
    }
    await route.fulfill({ response, json });
  });
  await openApp(page);
  await waitForScene(page);
  await openEntry(page, ENTREE_SORTIE);
  await pickMap(page, 0, 'course');
  await expect(dock(page).locator('.plan-depart')).toBeVisible();
  await auSec(page);
}

const choisir = async (page: Page, partants: number, niveau: string) => {
  await allerAEtape(page, 'regles');
  for (const bouton of [dock(page).getByRole('group', { name: 'Au départ' }).locator(`[data-partants="${partants}"]`), dock(page).getByRole('group', { name: 'Difficulté' }).locator(`[data-niveau="${niveau}"]`)]) {
    await bouton.tap();
    await expect(bouton).toHaveAttribute('aria-pressed', 'true');
  }
  await allerAEtape(page, 'meteo');
};

test.describe('course à plusieurs', () => {
  test.use({ serviceWorkers: 'block' });

  test('le menu : 3 ou 6 au départ, la difficulté, ce que « Jouer » annonce', { tag: '@essentiel' }, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await menuCourse(page, 160);
    const partants = dock(page).getByRole('group', { name: 'Au départ' });
    await expect(jouer(page)).toHaveAttribute('data-mode', 'course');
    for (const [n, niveau] of [[6, 'difficile'], [3, 'facile']] as const) {
      await choisir(page, n, niveau);
      await expect(jouer(page)).toContainText(`Course à ${n}, ${niveau}`);
    }
    await allerAEtape(page, 'regles');
    await expect(partants.getByRole('button')).toHaveCount(2);
    await expect(dock(page).getByRole('group', { name: 'Adversaire' })).toHaveCount(0);
    for (const taille of [PORTRAIT, PAYSAGE]) {
      await page.setViewportSize(taille);
      for (const bouton of await partants.getByRole('button').all()) {
        const box = await bouton.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(48);
        expect(await bouton.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      }
      await photo(page, `01-reglages-${taille === PORTRAIT ? 'portrait' : 'paysage'}`);
    }
    expect(errors).toEqual([]);
  });

  test('à six en Facile : la grille, la place qui change, le classement, « Revanche » avec les mêmes', async ({ page }) => {
    test.skip(...HORS_CI);
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await menuCourse(page, 420);
    await choisir(page, 6, 'facile');
    await jouer(page).tap();
    await expect(stage(page)).toHaveAttribute('data-sortie', 'prete', { timeout: DELAI_ROUTE });
    await reglerSortie(page, 'Conduite assistée', 'Oui');
    await commencerCourse(page);
    // Aux feux : six noms, le joueur quatrième.
    const grille = page.locator('.peloton-grille li');
    await expect(grille).toHaveCount(6, { timeout: DELAI_ROUTE });
    await expect(grille.nth(3)).toContainText('Toi');
    await expect(stage(page)).toHaveAttribute('data-place', '4/6');
    const plateau = await stage(page).getAttribute('data-plateau');
    expect(new Set(plateau!.split(' ')).size).toBe(5);
    await expect(stage(page)).toHaveAttribute('data-depart', 'parti', { timeout: DELAI_ROUTE });
    await expect(page.locator('.peloton-grille')).toHaveCount(0);
    const position = page.locator('.peloton-position');
    await expect(position).toHaveAttribute('data-visible', 'oui', { timeout: DELAI_ROUTE });
    await expect(position.locator('b')).toHaveText(/^(1er|[2-6]e) \/ 6$/);
    // Resté sur place, il se fait doubler par tout le monde.
    await attendreSurLaRoute(page, 'dernier', () => stage(page).getAttribute('data-place'), (v) => v === '6/6', { secondes: 20, horloge: 180_000, intervalle: 300 });
    await expect(position.locator('b')).toHaveText('6e / 6');
    await expect(page.locator('.minicarte')).toHaveAttribute('data-adversaire', /^[1-5]$/);
    await page.keyboard.down('ArrowUp');
    const fin = page.locator('.fin-course');
    await attendreSurLaRoute(page, 'écran de fin', () => fin.isVisible(), (vu) => vu, { secondes: 90, horloge: 300_000, intervalle: 500 });
    await page.keyboard.up('ArrowUp');
    await expect(fin.locator('.peloton-place')).toContainText('/ 6');
    await fin.locator('.fin-course-defile').click();
    const lignes = fin.locator('.peloton-classement li');
    await expect(lignes).toHaveCount(6);
    await expect(fin.locator('.peloton-classement li[data-joueur]')).toHaveCount(1);
    await expect(lignes.first().locator('em')).toHaveText(/^\d+:\d\d/);
    await expect(lignes.last().locator('em')).toHaveText(/^\+ \d+,\d s$/);
    await photo(page, '03-classement');
    const actes = fin.locator('.fin-course-actes').getByRole('button');
    await expect(actes.first()).toHaveText(/Revanche/);
    await actes.first().tap();
    await expect(fin).toHaveCount(0);
    await expect(stage(page)).toHaveAttribute('data-place', '4/6', { timeout: DELAI_ROUTE });
    await expect(stage(page)).toHaveAttribute('data-plateau', plateau!);
    // Téléphone couché, les six noms restent dans la moitié haute, loin du pouce.
    await expect(grille).toHaveCount(6, { timeout: DELAI_ROUTE });
    await page.setViewportSize(PAYSAGE);
    const liste = await page.locator('.peloton-grille').boundingBox();
    expect(liste!.y + liste!.height).toBeLessThan(PAYSAGE.height / 2);
    await photo(page, '02-grille-paysage');
    expect(errors).toEqual([]);
  });
});
