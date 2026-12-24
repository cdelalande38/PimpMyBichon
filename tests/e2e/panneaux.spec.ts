import { expect, test, type Page } from '@playwright/test';
import { capture, openApp, openAtelier, quick, reloadSaved, VIEWPORT, waitForScene } from './helpers.ts';

async function expectControlsInThumbZone(page: Page, height: number = VIEWPORT.height): Promise<void> {
  const buttons = page.locator('dialog[open] button:visible');
  const count = await buttons.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i += 1) {
    const button = buttons.nth(i);
    const label = (await button.innerText()).trim().replace(/\s+/g, ' ');
    const box = await button.boundingBox();
    expect(box, `bouton « ${label} » mesurable`).not.toBeNull();
    if (!box) continue;
    expect(box.height, `hauteur de « ${label} »`).toBeGreaterThanOrEqual(48);
    expect(box.width, `largeur de « ${label} »`).toBeGreaterThanOrEqual(48);
    // Décision de l'utilisateur : le tiers bas ne vaut plus que pour la personnalisation (le dock).
    // Dans un panneau, il tient pour ses commandes du bas : « Retour à l'atelier », les actions et
    // les rubriques du panneau Atelier ; le contenu, au-dessus, garde ses 48 px.
    const bottom = await button.evaluate((element) => element.closest('.sheet-acts, .atelier-tabs') !== null);
    if (bottom) expect(box.y, `« ${label} » dans le tiers bas`).toBeGreaterThanOrEqual((height * 2) / 3);
  }
}

test.describe('panneaux', () => {
  test('« Sous le capot » dit quelle version tourne et où en est le socle', async ({ page }) => {
    await openApp(page);
    await waitForScene(page);
    await openAtelier(page, 'Sous le capot');

    const dialog = page.getByRole('dialog', { name: 'Sous le capot' });
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/#\/capot$/);
    await expect(dialog.getByText('Version')).toBeVisible();
    await expect(dialog.getByText(/WebGL 2/)).toBeVisible();
    await expect(dialog.getByText(/Absents\s: sons et musique muets|Dossier privé présent|Présents\s:/)).toBeVisible();
    await expect(dialog.getByText(/Le mobilier du garage, modelé par le code.*placeholder_banc/)).toBeVisible();
    await expectControlsInThumbZone(page);
    await capture(page, '02-sous-le-capot');
  });

  test('les réglages se changent au pouce et survivent à un rechargement', async ({ page }) => {
    await openApp(page);
    await openAtelier(page, 'Réglages');

    const dialog = page.getByRole('dialog', { name: 'Réglages' });
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/#\/reglages$/);
    await expectControlsInThumbZone(page);
    await capture(page, '03-reglages');

    await dialog.getByRole('button', { name: 'Texte' }).click();
    await dialog.getByRole('button', { name: /Très grand/ }).click();
    await expect(page.locator('html')).toHaveAttribute('data-text', 'tres-grand');
    await expectControlsInThumbZone(page);
    await capture(page, '04-reglages-texte-tres-grand');

    await dialog.getByRole('button', { name: 'Qualité' }).click();
    await dialog.getByRole('button', { name: /Économie/ }).click();
    await expect(dialog.getByRole('button', { name: /Économie/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await dialog.getByRole('button', { name: 'Retour à l’atelier' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page).not.toHaveURL(/#\/reglages/);
    await capture(page, '05-garage-texte-tres-grand');

    // Reprise : la sauvegarde IndexedDB est relue au lancement suivant.
    await reloadSaved(page);
    await expect(page.locator('html')).toHaveAttribute('data-text', 'tres-grand');
    await openAtelier(page, 'Réglages');
    await expect(
      page.getByRole('dialog').getByRole('button', { name: /Économie/ }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('sur un écran plus petit (360 × 780), les réglages restent sous le pouce à toutes les tailles de texte', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await openApp(page, '#/reglages');
    const dialog = page.getByRole('dialog', { name: 'Réglages' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Texte' }).click();
    for (const size of ['Normal', 'Grand', 'Très grand']) {
      await dialog.getByRole('button', { name: new RegExp(`^${size}`) }).click();
      await expectControlsInThumbZone(page, 780);
    }
    // Le choix en cours reste visible dans la rangée qui défile.
    await expect(dialog.getByRole('button', { name: /^Très grand/ })).toBeInViewport({ ratio: 0.9 });
  });

  test('le retour du navigateur et la touche Échap ferment le panneau', async ({ page }) => {
    await openApp(page);
    await openAtelier(page, 'Réglages');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page).not.toHaveURL(/#\/reglages/);

    await openAtelier(page, 'Sous le capot');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page).not.toHaveURL(/#\/capot/);
  });

  test('les liens reçus ouvrent le bon panneau', async ({ page }) => {
    await openApp(page, '#/commande');
    await expect(
      page.getByRole('dialog', { name: 'Le carnet de commandes n’est pas encore ouvert' }),
    ).toBeVisible();
    await capture(page, '06-commande');

    await openApp(page, '#b=PMB2.eJyrVkrLz1eyUkpKLFKqBQAdegQ0');
    await reloadSaved(page);
    await expect(page.getByRole('dialog', { name: 'Tu as reçu un build' })).toBeVisible();
    await capture(page, '07-lien-de-build');

    await openApp(page, '#d=PMB2.eJyrVkrLz1eyUkpKLFKqBQAdegQ0');
    await reloadSaved(page);
    await expect(page.getByRole('dialog', { name: 'Tu as reçu une commande' })).toBeVisible();

    // Fermer un panneau ouvert par un lien direct ramène au garage sans quitter l'app.
    await page.getByRole('button', { name: 'Retour à l’atelier' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(quick(page).getByRole('button', { name: 'Atelier', exact: true })).toBeVisible();
  });

  test('un code reçu n’est jamais interprété comme du HTML', async ({ page }) => {
    const payload = encodeURIComponent('<img src=x onerror="window.__pwned=1">');
    await openApp(page, `#b=${payload}`);
    await expect(page.getByRole('dialog', { name: 'Lien illisible' })).toBeVisible();
    await capture(page, '08-lien-illisible');
    expect(await page.evaluate(() => '__pwned' in window)).toBe(false);
    // Celle du code, nulle part dans la page : l'écran de chargement a la sienne.
    expect(await page.locator('img[src="x"]').count()).toBe(0);
  });
});
