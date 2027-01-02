import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { ARTICLES_PREPARATION, backToSections, openApp, openBooster, openEntry, poserArticles, quick, tuilesDuMenu, waitForBench, waitForScene } from './helpers.ts';
import { tuiles } from '../../src/data/dockMenu.ts';

// Menu du garage (retour du 1er janvier 2027) : douze tuiles, toutes à l'écran sans défiler, à un appui de leur contenu ;
// « Retour » ramène à la grille d'un seul appui, d'où que l'on soit. Une entrée ne dépasse pas 60 % de l'écran, aucune
// rangée ne se coupe en largeur, le véhicule reste au-dessus.

const dock = (page: Page) => page.locator('footer.dock');
const close = (page: Page) => dock(page).getByRole('button', { name: 'Fermer le menu', exact: true });
const back = (page: Page) => dock(page).getByRole('button', { name: 'Retour', exact: true });
const ENTREES = tuiles(true);

async function shot(page: Page, name: string): Promise<void> {
  const path = resolve('captures', 'menu', `${name}.png`);
  mkdirSync(dirname(path), { recursive: true });
  await page.screenshot({ path });
}

/** Rangées de l'onglet courant (et onglets) qui débordent en largeur : aucune attendue. */
async function overflowingRows(page: Page): Promise<string[]> {
  return dock(page).evaluate((footer) => {
    const rows = [...footer.querySelectorAll<HTMLElement>('.tabs, .chips, .dock-tab, .paint-bar, .paint-extra')];
    return rows
      .filter((row) => row.getClientRects().length > 0 && row.scrollWidth > row.clientWidth + 1)
      .map((row) => `${row.className} (${row.scrollWidth} > ${row.clientWidth})`);
  });
}

/** Chaque bouton visible du dock tient dans la largeur de l'écran et fait 48 px. */
async function expectButtonsInside(page: Page, width: number, label: string): Promise<void> {
  const buttons = dock(page).locator('button:visible');
  const count = await buttons.count();
  for (let i = 0; i < count; i += 1) {
    const box = await buttons.nth(i).boundingBox();
    if (!box) continue;
    const name = `${label} · bouton ${i}`;
    expect(box.height, `hauteur, ${name}`).toBeGreaterThanOrEqual(48);
    expect(box.width, `largeur, ${name}`).toBeGreaterThanOrEqual(48);
    expect(box.x, `bord gauche, ${name}`).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width, `bord droit, ${name}`).toBeLessThanOrEqual(width + 1);
  }
}

/** Cadre du véhicule à l'écran, posé par la scène : haut et bas de sa boîte projetée. */
async function vehicleFrame(stage: Locator): Promise<{ top: number; bottom: number } | null> {
  const raw = await stage.getAttribute('data-vehicule-ecran');
  if (!raw) return null;
  const [top, bottom] = raw.split(',').map(Number);
  return top === undefined || bottom === undefined ? null : { top, bottom };
}

/** Le véhicule tient dans la partie libre, au-dessus du dock agrandi. */
async function expectVehicleAboveDock(page: Page): Promise<void> {
  const stage = page.locator('.stage');
  await expect
    .poll(
      async () => {
        const frame = await vehicleFrame(stage);
        const dockTop = (await dock(page).boundingBox())?.y ?? 0;
        if (!frame) return 'pas de cadre';
        if (frame.top < 0) return `haut coupé (${frame.top})`;
        if (frame.bottom > dockTop) return `bas sous le dock (${frame.bottom} > ${Math.round(dockTop)})`;
        return 'ok';
      },
      { message: 'véhicule au-dessus du dock agrandi', timeout: 15_000 },
    )
    .toBe('ok');
}

/** Les douze tuiles : à l'écran d'un coup, mot entier, 48 px. */
async function grilleEntiere(page: Page, label: string): Promise<void> {
  // Mesurer avec la vraie police : sur une machine lente, celle de secours, plus large, est encore à l'écran.
  await page.evaluate(() => Promise.all([...document.fonts].map((police) => police.load())));
  const boutons = tuilesDuMenu(page).getByRole('button');
  await expect(boutons).toHaveText(ENTREES.map((entry) => entry.label));
  for (const [i, bouton] of (await boutons.all()).entries()) {
    const nom = `${ENTREES[i]?.label} (${label})`;
    await expect(bouton, nom).toBeInViewport({ ratio: 1 });
    await expect(bouton.locator('svg.icon[aria-hidden="true"]'), nom).toHaveCount(1);
    expect(await bouton.evaluate((element) => element.scrollWidth <= element.clientWidth + 1), `${nom} : mot entier`).toBe(true);
    const lignes = await bouton.locator('.dock-label').evaluate((element) => {
      const texte = document.createRange();
      texte.selectNodeContents(element);
      return texte.getClientRects().length;
    });
    expect(lignes, `${nom} : sur une ligne`).toBe(1);
  }
  await expectButtonsInside(page, page.viewportSize()?.width ?? 390, label);
}

async function texte(page: Page, taille: string): Promise<void> {
  await openApp(page, '#/reglages');
  const dialog = page.getByRole('dialog', { name: 'Réglages' });
  await dialog.getByRole('button', { name: 'Texte' }).click();
  await dialog.getByRole('button', { name: new RegExp(`^${taille}`) }).click();
  await dialog.getByRole('button', { name: 'Retour à l’atelier' }).click();
  await expect(dialog).toBeHidden();
}

/** Chaque tuile ouvre son entrée, qui tient sous le véhicule sans rangée coupée ; un seul « Retour » rend la grille. */
async function toutesLesEntrees(page: Page, label: string, voir?: (id: string) => Promise<void>): Promise<void> {
  const { width, height } = page.viewportSize() ?? { width: 390, height: 844 };
  for (const entry of ENTREES) {
    await tuilesDuMenu(page).getByRole('button', { name: entry.label, exact: true }).tap();
    await expect(dock(page).locator(`.dock-tab[data-onglet="${entry.id}"]`)).toBeVisible();
    expect((await dock(page).boundingBox())?.height ?? 0, `${entry.label} (${label}) : 60 % de l'écran au plus`).toBeLessThanOrEqual(height * 0.6 + 1);
    expect(await overflowingRows(page), `${entry.label} (${label}) : aucune rangée coupée`).toEqual([]);
    await expectButtonsInside(page, width, `${entry.label} (${label})`);
    await voir?.(entry.id);
    await back(page).tap();
    await expect(tuilesDuMenu(page), `${entry.label} (${label}) : la grille en un « Retour »`).toBeVisible();
  }
}

test.describe('menu du garage', () => {
  test('douze tuiles d’un coup d’œil ; chacune s’ouvre en un appui et se quitte en un « Retour » ; le véhicule reste visible', { tag: '@essentiel' }, async ({ page }) => {
    test.setTimeout(240_000);
    await openApp(page);
    await waitForScene(page);
    await waitForBench(page);
    await expect(back(page)).toHaveCount(0);
    await grilleEntiere(page, '390 × 844');
    await expect(page.locator('.stage')).toHaveAttribute('data-decalage', '0');
    await shot(page, '00-grille');
    await toutesLesEntrees(page, '390 × 844', async (id) => {
      // L'établi a son propre cadrage ; une fois assis dans l'habitacle, on y reste.
      if (id !== 'moteur' && (await page.locator('.stage').getAttribute('data-vue')) === 'atelier') await expectVehicleAboveDock(page);
      await shot(page, `01-${id}`);
    });

    // Mode photo : le dock s'efface, la vue n'est plus décalée ; au retour, le recadrage revient.
    await openEntry(page, 'Peinture');
    await expectVehicleAboveDock(page);
    await expect(quick(page).getByRole('button', { name: /^Radio/ })).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Photo', exact: true }).tap();
    const bar = page.getByRole('contentinfo', { name: 'Mode photo' });
    await expect(bar).toBeVisible();
    await expect(page.locator('.stage')).toHaveAttribute('data-decalage', '0');
    await bar.getByRole('button', { name: 'Retour' }).tap();
    await expectVehicleAboveDock(page);
    await backToSections(page);
    await expect(page.locator('.stage')).toHaveAttribute('data-decalage', '0');
    await expect(close(page)).toBeVisible();
  });

  test('les onglets d’une entrée ne bougent pas quand on en change', async ({ page }) => {
    test.setTimeout(150_000);
    await openApp(page);
    for (const [entree, rangee] of [
      ['Booster', dock(page).getByRole('navigation', { name: 'Booster' })],
      ['Peinture', dock(page).getByRole('navigation', { name: 'Peinture' })],
      ['Roues', dock(page).getByRole('group', { name: 'Volets des roues' })],
      ['Phares', dock(page).getByRole('group', { name: 'Volets des phares' })],
      ['Intérieur', dock(page).getByRole('group', { name: 'Volets de l’intérieur' })],
    ] as const) {
      await openEntry(page, entree);
      const haut = (await rangee.boundingBox())!.y;
      for (const onglet of await rangee.getByRole('button').all()) {
        await onglet.tap();
        expect((await rangee.boundingBox())!.y, `${entree} · ${await onglet.innerText()}`).toBeCloseTo(haut, 0);
      }
    }
  });

  for (const taille of ['Normal', 'Grand', 'Très grand']) {
    test(`sur 360 × 780, texte ${taille} : la grille entière et chaque entrée sans débord`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 360, height: 780 });
      await texte(page, taille);
      await backToSections(page);
      await grilleEntiere(page, taille);
      await shot(page, `10-grille-360-${taille === 'Normal' ? 'normal' : taille === 'Grand' ? 'grand' : 'tres-grand'}`);
      await toutesLesEntrees(page, taille);
      // Fermé : « Personnaliser » et « Jouer » (retour du 18 novembre 2026).
      await close(page).tap();
      await expect(dock(page).locator('button:visible')).toHaveCount(2);
      await expectButtonsInside(page, 360, `${taille}, fermé`);
    });
  }

  test('fiche moteur : les options passent à la ligne, « Origine » reste à l’écran au stage 3', async ({ page }) => {
    test.setTimeout(150_000);
    await openApp(page);
    await poserArticles(page, ARTICLES_PREPARATION);
    await openEntry(page, 'Véhicule');
    await dock(page).getByRole('group', { name: 'Véhicule' }).locator('[data-vehicle="van"]').tap();
    await openBooster(page, 'Réglages');
    const sheet = dock(page).locator('.dock-tab');
    await expect(sheet).toBeVisible();
    const stage3 = sheet.getByRole('button', { name: /^Stage 3/ });
    await stage3.tap();
    await expect(stage3).toHaveAttribute('aria-pressed', 'true');
    const group = sheet.getByRole('group', { name: 'Reprogrammation' });
    await group.scrollIntoViewIfNeeded();
    await expect(group.getByRole('button', { name: /^Origine/ })).toBeInViewport({ ratio: 1 });
    await expect(stage3).toBeInViewport({ ratio: 1 });
    const overflowing = await sheet.evaluate((element) =>
      [...element.querySelectorAll<HTMLElement>('.engine-chips')].filter((row) => row.scrollWidth > row.clientWidth + 1).length,
    );
    expect(overflowing, 'aucune rangée d’options ne déborde en largeur').toBe(0);
    await shot(page, '20-moteur-van-stage-3');
  });
});
