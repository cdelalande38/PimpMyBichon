// Séparation de l'écran principal : en haut à droite, une colonne de boutons ronds à icône (Radio,
// Photo, Atelier) pour ce qui n'est pas de la personnalisation ; en bas, le dock ne porte plus que
// la personnalisation, en une grille de tuiles (menu.spec.ts). Le panneau Atelier
// réunit « Réglages » et « Sous le capot ». Captures : captures/raccourcis/.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ARTICLES_PREPARATION, openApp, openAtelier, poserArticles, quick, VIEWPORT, waitForScene, openBooster } from './helpers.ts';

const dock = (page: Page) => page.locator('footer.dock');
const tabs = (page: Page) => dock(page).getByRole('navigation', { name: 'Onglets de l’atelier' });

async function shot(page: Page, name: string): Promise<void> {
  const path = resolve('captures', 'raccourcis', `${name}.png`);
  mkdirSync(dirname(path), { recursive: true });
  await page.screenshot({ path });
}

test.describe('raccourcis et dock de personnalisation', () => {
  test('colonne de boutons ronds en haut à droite, dock sans rangée d’actions', { tag: '@essentiel' }, async ({ page }) => {
    await openApp(page);
    await waitForScene(page);

    const column = quick(page);
    const names = ['Atelier', 'Photo', 'Radio'];
    for (const [index, name] of names.entries()) {
      const button = column.getByRole('button').nth(index);
      await expect(button).toHaveAccessibleName(new RegExp(`^${name}`));
      const box = await button.boundingBox();
      expect(box, name).not.toBeNull();
      if (!box) continue;
      // Ronds de 48 px, collés au bord droit, dans le haut de l'écran.
      expect(box.width, `largeur de ${name}`).toBeGreaterThanOrEqual(48);
      expect(box.height, `hauteur de ${name}`).toBeGreaterThanOrEqual(48);
      expect(box.x + box.width, `${name} au bord droit`).toBeGreaterThan(VIEWPORT.width - 40);
      expect(box.y, `${name} dans le haut de l’écran`).toBeLessThan(VIEWPORT.height / 3);
    }

    // Le dock ne porte que la personnalisation.
    await expect(tabs(page)).toBeVisible();
    for (const name of ['Radio', 'Photo', 'Sous le capot', 'Réglages']) {
      await expect(dock(page).getByRole('button', { name, exact: true })).toHaveCount(0);
    }
    await shot(page, '01-accueil');
  });

  test('« Atelier » ouvre un panneau à trois rubriques ; un seul « Retour » le ferme', { tag: '@essentiel' }, async ({ page }) => {
    await openApp(page);
    await openAtelier(page, 'Réglages');
    await expect(page).toHaveURL(/#\/reglages$/);
    const rubriques = page.getByRole('navigation', { name: 'Rubriques de l’atelier' });
    await expect(rubriques.getByRole('button')).toHaveText(['Réglages', 'Sous le capot', 'Ton compte']);
    await shot(page, '02-atelier-reglages');

    await rubriques.getByRole('button', { name: 'Sous le capot' }).click();
    await expect(page).toHaveURL(/#\/capot$/);
    await expect(page.getByRole('dialog', { name: 'Sous le capot' })).toBeVisible();
    await shot(page, '03-atelier-capot');

    // Passer d'une rubrique à l'autre ne s'empile pas : le retour du navigateur ferme le panneau.
    await page.goBack();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page).not.toHaveURL(/#\//);

    // La roue dentée rouvre la dernière rubrique vue.
    await quick(page).getByRole('button', { name: 'Atelier', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Sous le capot' })).toBeVisible();
  });

  test('« Photo » entre en mode photo ; la colonne disparaît, et revient au retour', async ({ page }) => {
    await openApp(page);
    await waitForScene(page);
    await quick(page).getByRole('button', { name: 'Photo', exact: true }).click();
    const bar = page.getByRole('contentinfo', { name: 'Mode photo' });
    await expect(bar).toBeVisible();
    await expect(quick(page)).toHaveCount(0);
    await bar.getByRole('button', { name: 'Retour' }).click();
    await expect(quick(page).getByRole('button', { name: /^Radio/ })).toBeVisible();
  });

  test('« Booster · Réglages » : une option se choisit, le chiffre suit', async ({ page }) => {
    test.setTimeout(120_000);
    await openApp(page);
    await poserArticles(page, ARTICLES_PREPARATION);
    await waitForScene(page);
    await openBooster(page, 'Réglages');
    const tab = dock(page).locator('.dock-tab');
    await expect(tab.getByTestId('moteur-origine')).toBeVisible();
    await expect(tab.getByTestId('moteur-prepare')).toBeInViewport();
    const first = tab.locator('.engine-slot').first().getByRole('button').nth(1);
    await first.tap();
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await expect(tab.getByTestId('moteur-gain')).not.toHaveText(/^\+\s*0\s*ch$/);
    await shot(page, '04-moteur');
  });
});
