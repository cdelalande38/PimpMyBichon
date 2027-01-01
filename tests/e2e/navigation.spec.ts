// Navigation du menu : la grille, une entrée, la ligne de repère (« Retour », où l'on est, « Fermer le menu »), le nuancier,
// la pastille « Personnaliser » qui rouvre à la grille, Échap et le focus au clavier, le défilement qui ne saute pas.
// Les tailles d'écran et de texte : menu.spec.ts. Captures : captures/navigation/.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ARTICLES_PREPARATION, openApp, openEntry, poserArticles, reloadSaved, waitForScene, openBooster } from './helpers.ts';

const dock = (page: Page) => page.locator('footer.dock');
const tabs = (page: Page) => dock(page).getByRole('navigation', { name: 'Onglets de l’atelier' });
const back = (page: Page) => dock(page).getByRole('button', { name: 'Retour', exact: true });
const close = (page: Page) => dock(page).getByRole('button', { name: 'Fermer le menu' });
const reopen = (page: Page) => dock(page).getByRole('button', { name: 'Personnaliser' });
const ici = (page: Page) => dock(page).locator('.dock-crumb-here');
const zones = (page: Page) => dock(page).getByRole('group', { name: 'Zones' }).getByRole('button');
const colors = (page: Page) => dock(page).getByRole('group', { name: 'Couleurs' });
const picker = (page: Page) => dock(page).getByRole('region', { name: /^Nuancier/ });

async function shot(page: Page, name: string): Promise<void> {
  const path = resolve('captures', 'navigation', `${name}.png`);
  mkdirSync(dirname(path), { recursive: true });
  await page.screenshot({ path });
}

test.describe('navigation du dock', () => {
  test('peinture : zone, finition et nuancier sur un écran ; « Retour » rend la grille ; fermer, rouvrir à la grille, recharger', { tag: '@essentiel' }, async ({ page }) => {
    test.setTimeout(150_000);
    await openApp(page);
    await waitForScene(page);

    // La grille : le véhicule à l'écran dans la ligne de repère, pas de « Retour ».
    await expect(dock(page).locator('.dock-vehicle')).not.toBeEmpty();
    await expect(back(page)).toHaveCount(0);
    await shot(page, '00-grille');
    // « Peinture » : les zones et les couleurs de la première, sans étape de plus.
    await tabs(page).getByRole('button', { name: 'Peinture', exact: true }).tap();
    await expect(ici(page)).toHaveText('Peinture');
    await expect(tabs(page)).toHaveCount(0);
    await expect(zones(page).first()).toHaveAttribute('aria-pressed', 'true');
    await expect(colors(page)).toBeVisible();
    await shot(page, '01-peinture');
    // Une autre zone : ses couleurs, les zones restent là. L'onglet ouvert reste le même.
    await zones(page).nth(1).tap();
    await expect(zones(page).nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(colors(page)).toBeVisible();
    await dock(page).getByRole('navigation', { name: 'Peinture' }).getByRole('button', { name: 'Finition' }).tap();
    await zones(page).first().tap();
    await expect(dock(page).getByRole('group', { name: 'Finitions' })).toBeVisible();
    await dock(page).getByRole('navigation', { name: 'Peinture' }).getByRole('button', { name: 'Couleur' }).tap();

    // Le nuancier prend toute la place ; « Retour » le referme, puis rend la grille d'un seul appui.
    await dock(page).getByRole('button', { name: 'Autre couleur' }).tap();
    await expect(picker(page)).toBeVisible();
    await expect(ici(page)).toHaveText('Nuancier');
    await shot(page, '03-peinture-nuancier');
    await back(page).tap();
    await expect(picker(page)).toHaveCount(0);
    await expect(colors(page)).toBeVisible();
    await back(page).tap();
    await expect(tabs(page)).toBeVisible();
    await expect(back(page)).toHaveCount(0);
    // La dernière entrée ouverte est repérée dans la grille.
    await expect(tabs(page).getByRole('button', { name: 'Peinture', exact: true })).toHaveAttribute('aria-current', 'true');

    // Fermer le menu : une seule pastille au pouce, le cadrage d'origine ; « Personnaliser » rouvre à la grille.
    await openEntry(page, 'Peinture');
    await close(page).tap();
    await expect(dock(page)).toHaveAttribute('data-taille', 'ferme');
    await expect(tabs(page)).toHaveCount(0);
    await expect(page.locator('.stage')).toHaveAttribute('data-decalage', '0');
    await shot(page, '04-dock-ferme');
    await reopen(page).tap();
    await expect(tabs(page)).toBeVisible();
    await expect(back(page)).toHaveCount(0);

    // Rechargement : le dock fermé est retrouvé.
    await close(page).tap();
    await expect(reopen(page)).toBeVisible();
    await reloadSaved(page);
    await expect(dock(page)).toHaveAttribute('data-taille', 'ferme');
    await reopen(page).tap();
    await expect(tabs(page)).toBeVisible();
  });

  test('clavier : Échap rend la grille, puis ferme le menu ; le focus suit ; les boutons se nomment', async ({ page }) => {
    await openApp(page);
    await openEntry(page, 'Peinture');
    await dock(page).getByRole('button', { name: 'Autre couleur' }).click();
    await expect(picker(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(picker(page)).toHaveCount(0);
    await expect(colors(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tabs(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(reopen(page)).toBeVisible();
    // Au clavier, la pastille se trouve et rouvre le dock ; le focus reste dans le dock.
    const focusInDock = () => page.evaluate(() => Boolean(document.activeElement?.closest('footer.dock')));
    await reopen(page).focus();
    await page.keyboard.press('Enter');
    await expect(close(page)).toBeVisible();
    await expect.poll(focusInDock, { message: 'focus après « Personnaliser »' }).toBe(true);
    // « Retour » au clavier : le bouton disparaît avec l'entrée, le focus passe à la grille.
    await tabs(page).getByRole('button', { name: 'Roues', exact: true }).focus();
    await page.keyboard.press('Enter');
    await back(page).focus();
    await page.keyboard.press('Enter');
    await expect(tabs(page)).toBeVisible();
    await expect.poll(focusInDock, { message: 'focus après « Retour »' }).toBe(true);
    // « Fermer le menu » au clavier : le focus passe à « Personnaliser ».
    await close(page).focus();
    await page.keyboard.press('Enter');
    await expect(reopen(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(close(page)).toBeVisible();
    // Un panneau ouvert garde sa touche Échap : le dock ne bouge pas.
    await page.goto('./#/reglages');
    await expect(page.getByRole('dialog', { name: 'Réglages' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(close(page)).toBeVisible();
  });

  test('défilement stable : choisir une option ne déplace jamais le menu', async ({ page }) => {
    test.setTimeout(150_000);
    // Écran bas : les finitions et les options du moteur débordent, le contenu défile.
    await page.setViewportSize({ width: 390, height: 640 });
    await openApp(page);
    await poserArticles(page, ARTICLES_PREPARATION);
    await waitForScene(page);
    const body = dock(page).locator('.dock-tab');
    await openEntry(page, 'Peinture');
    await dock(page).getByRole('navigation', { name: 'Peinture' }).getByRole('button', { name: 'Finition' }).tap();
    const finish = dock(page).getByRole('group', { name: 'Finitions' }).getByRole('button').last();
    await finish.evaluate((element) => element.scrollIntoView({ block: 'end' }));
    const top = await body.evaluate((element) => element.scrollTop);
    expect(top, 'les finitions défilent').toBeGreaterThan(0);
    await finish.tap();
    await expect(finish).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(300);
    expect(await body.evaluate((element) => element.scrollTop), 'position inchangée après une finition').toBe(top);

    await openBooster(page, 'Réglages');
    const stage = body.getByRole('button', { name: /^Stage 2/ });
    await stage.evaluate((element) => element.scrollIntoView({ block: 'end' }));
    const engineTop = await body.evaluate((element) => element.scrollTop);
    await stage.tap();
    await expect(stage).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(300);
    expect(await body.evaluate((element) => element.scrollTop), 'réglages : position inchangée').toBe(engineTop);
  });

  test('dernières couleurs : la couleur touchée reste sous le doigt, l’ordre ne bouge pas', async ({ page }) => {
    test.setTimeout(150_000);
    await openApp(page);
    await waitForScene(page);
    // Douze dernières couleurs, hors palette, posées dans la sauvegarde des builds.
    const recents = Array.from({ length: 12 }, (_, i) => `#${(0x102030 + i * 0x0b0a09).toString(16).padStart(6, '0')}`);
    const current = await page.locator('.stage').getAttribute('data-vehicle');
    await page.evaluate(
      async ({ recents, current }) =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('pimpmybichon');
          open.onupgradeneeded = () => open.result.createObjectStore('kv');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const store = open.result.transaction('kv', 'readwrite').objectStore('kv');
            const read = store.get('pmb-builds');
            read.onsuccess = () => {
              const saved = typeof read.result === 'string' ? JSON.parse(read.result) : { state: { current, builds: {} }, version: 1 };
              saved.state.recents = recents;
              const write = store.put(JSON.stringify(saved), 'pmb-builds');
              write.onsuccess = () => {
                open.result.close();
                resolve();
              };
            };
          };
        }),
      { recents, current },
    );
    await reloadSaved(page);
    await waitForScene(page);
    await openEntry(page, 'Peinture');
    await zones(page).first().tap();
    const row = colors(page);
    await expect(row.getByRole('button', { name: /^Récente/ })).toHaveCount(12);
    const order = () => row.getByRole('button', { name: /^Récente/ }).evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')));
    const before = await order();
    // On touche la dernière récente, puis l'avant-dernière.
    await row.getByRole('button', { name: /^Récente/ }).last().scrollIntoViewIfNeeded();
    for (const index of [11, 10]) {
      const target = row.getByRole('button', { name: /^Récente/ }).nth(index);
      const name = await target.getAttribute('aria-label');
      const box = await target.boundingBox();
      if (!box) throw new Error('récente hors écran');
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.touchscreen.tap(x, y);
      await expect(row.getByRole('button', { name: name ?? '' })).toHaveAttribute('aria-pressed', 'true');
      await page.waitForTimeout(300);
      const under = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label'), { x, y });
      expect(under, 'la couleur touchée reste sous le doigt').toBe(name);
      expect(await order(), 'l’ordre des dernières couleurs ne change pas').toEqual(before);
    }
  });
});

test.describe('étiquette du véhicule', () => {
  // Sans service worker, le modèle passe par la page : on peut le couper.
  test.use({ serviceWorkers: 'block' });

  test('modèle introuvable : l’étiquette ne recouvre aucun bouton, quatre tailles d’écran, trois tailles de texte', async ({ page }) => {
    test.setTimeout(180_000);
    await page.route('**/assets/vehicles/van/body.glb', (route) => route.abort('internetdisconnected'));
    await openApp(page);
    await openEntry(page, 'Véhicule');
    await dock(page).getByRole('group', { name: 'Véhicule' }).locator('[data-vehicle="van"]').tap();
    await expect(page.locator('.stage')).toHaveAttribute('data-bench', 'erreur', { timeout: 30_000 });
    await expect(page.locator('.tag')).toContainText('introuvable Vérifie ta connexion.');
    for (const [width, height] of [
      [390, 844],
      [360, 780],
      [320, 568],
      [844, 390],
    ] as const) {
      await page.setViewportSize({ width, height });
      for (const size of ['normal', 'grand', 'tres-grand']) {
        await page.evaluate((value) => {
          document.documentElement.dataset.text = value;
        }, size);
        // L'étiquette et le « ? » se recalent (mesure au changement de taille) : on les attend.
        await expect
          .poll(
            async () =>
              page.evaluate(() => {
                const tag = document.querySelector('.mid > .tag')?.getBoundingClientRect();
                if (!tag) return ['pas d’étiquette'];
                return [...document.querySelectorAll<HTMLElement>('button')]
                  .filter((button) => button.getClientRects().length > 0)
                  .filter((button) => {
                    const box = button.getBoundingClientRect();
                    return box.left < tag.right && box.right > tag.left && box.top < tag.bottom && box.bottom > tag.top;
                  })
                  .map((button) => button.getAttribute('aria-label') ?? button.textContent?.trim() ?? '?');
              }),
            { message: `${width} × ${height}, texte ${size} : boutons sous l’étiquette` },
          )
          .toEqual([]);
        // Le cache, l’aide et le menu laissent aussi le bouton de reprise accessible.
        const retry = page.getByRole('button', { name: 'Réessayer', exact: true });
        await expect(retry).toBeInViewport({ ratio: 1 });
        await expect.poll(() => retry.evaluate((button) => {
          const box = button.getBoundingClientRect();
          return [...document.querySelectorAll('.tuto-aide, .pill, footer.dock, .quick-btn')].filter(el => {
            const r = el.getBoundingClientRect();
            return r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
          }).map(el => el.className);
        }), { message: `${width} × ${height}, texte ${size} : obstacles à la reprise` }).toEqual([]);
        if (height > 700) {
          const aide = await page.getByRole('button', { name: 'Aide', exact: true }).boundingBox();
          expect((aide?.y ?? 0) + (aide?.height ?? 0)).toBeLessThan((await retry.boundingBox())?.y ?? 0);
        }
      }
    }
    await page.unroute('**/assets/vehicles/van/body.glb');
    await page.getByRole('button', { name: 'Réessayer', exact: true }).tap();
    await expect(page.locator('.stage')).toHaveAttribute('data-bench', 'pret', { timeout: 30_000 });
    await expect(page.locator('.stage')).toHaveAttribute('data-vehicle', 'van');
    await expect(page.locator('.mid-retry')).toHaveCount(0);
  });
});
