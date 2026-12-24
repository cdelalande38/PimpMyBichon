import { expect, test } from '@playwright/test';
import { attendreSurLaRoute, DELAI_ROUTE, preferBalade } from './helpers.ts';

test.use({ viewport: { width: 1187, height: 1287 }, isMobile: false, hasTouch: false });
test('à la souris, corriger la trajectoire sans quitter les gaz ni changer brutalement de côté', async ({ page }) => {
  test.setTimeout(900_000);
  await page.goto('./#/sortie');
  const zone = page.locator('.drive-mid');
  const scene = page.locator('.drive-stage');
  await expect(scene).toHaveAttribute('data-sortie', 'prete', { timeout: DELAI_ROUTE });
  await expect(scene).toHaveAttribute('data-depart', 'parti', { timeout: DELAI_ROUTE });
  const manche = page.locator('.drive-manche');
  const box = (await zone.boundingBox())!;
  const x = box.x + box.width * 0.65;
  const y = box.y + box.height * 0.65;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 24, y - 100);
  await expect(manche).toHaveAttribute('data-placement', '0.00');
  await expect(manche).toHaveAttribute('data-gaz', '1.00');
  await page.mouse.move(x - 44, y - 100);
  // La course du manche, en proportion : c'est le pilote qui adoucit le volant autour du neutre.
  await expect(manche).toHaveAttribute('data-placement', '-0.04');
  await expect(manche).toHaveAttribute('data-frein', '0.00');
  await page.mouse.up();
  await expect(manche).toHaveAttribute('data-actif', 'false');

  await page.getByRole('button', { name: 'Réglages de la sortie' }).click();
  await page.getByRole('group', { name: 'Commande' }).getByRole('button', { name: 'Pédales' }).click();
  // Se placer aux pédales est propre à la conduite assistée, à choisir : la direction est libre par défaut.
  await page.getByRole('group', { name: 'Conduite assistée' }).getByRole('button', { name: 'Oui', exact: true }).click();
  await page.getByRole('button', { name: 'Fermer les réglages' }).click();
  await expect(zone).toHaveAttribute('data-commande', 'pedales');
  const gaz = zone.locator('[data-pedale="gaz"]');
  const frein = zone.locator('[data-pedale="frein"]');
  const direction = zone.locator('.drive-lane');
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (const dx of [24, -25, 30, -30, 0]) {
    await page.mouse.move(x + dx, y + dx);
    await expect(direction).toHaveText('glisse pour te placer');
    await expect(gaz).toHaveAttribute('data-appui', 'true');
    await expect(frein).toHaveAttribute('data-appui', 'false');
  }
  // En secondes de route : à une image par seconde (CI), 150 s d'horloge n'en font qu'une dizaine.
  const vitesse = async () => Number(await scene.getAttribute('data-vitesse'));
  await attendreSurLaRoute(page, 'les gaz tenus lancent la voiture', vitesse, (v) => v > 45, { secondes: 30 });
  // Même en passant dans la moitié gauche, le clic reste sur GAZ.
  await page.mouse.move(x - 180, y + 50);
  await expect(direction).toContainText('gauche');
  await expect(gaz).toHaveAttribute('data-appui', 'true');
  await expect(frein).toHaveAttribute('data-appui', 'false');
  await page.mouse.move(x, y);
  await expect(direction).toHaveText('glisse pour te placer');
  await page.mouse.move(x + 85, y);
  await expect(direction).toContainText('droite');
  await page.mouse.up();
  await expect(direction).toHaveText('glisse pour te placer');
  await expect(gaz).toHaveAttribute('data-appui', 'false');
  await page.mouse.move(box.x + box.width * 0.25, y);
  await page.mouse.down();
  await expect(frein).toHaveAttribute('data-appui', 'true');
  // Frein tenu à l'arrêt, la voiture part en marche arrière : le relevé peut ne voir que le recul.
  await attendreSurLaRoute(page, 'le frein arrête la voiture', async () => (await vitesse()) === 0 || (await scene.getAttribute('data-recul')) === 'oui', Boolean, { secondes: 30 });
  await page.mouse.up();
});

test('réouverture directe de la balade avec les pédales et la direction libre sauvegardées', async ({ page }) => {
  test.setTimeout(300_000);
  await preferBalade(page, { commande: 'pedales', direction: 'libre' });
  await page.goto('about:blank');
  await page.goto('./#/sortie');
  const zone = page.locator('.drive-mid');
  await expect(page.locator('.drive-stage')).toHaveAttribute('data-sortie', 'prete', { timeout: DELAI_ROUTE });
  await expect(page.locator('.drive-invite')).toBeVisible();
  await expect(zone).toHaveAttribute('data-conduite', 'auto');
  await page.keyboard.press('Enter');
  await expect(zone).toHaveAttribute('data-commande', 'pedales');
  await expect(zone.locator('.drive-lane')).toContainText('glisse pour tourner');
});
