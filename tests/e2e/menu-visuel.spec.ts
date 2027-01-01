// Menu visuel : un petit dessin sur les choix (jantes, pneus, volants, pommeaux, sièges, finitions, assiette, ambiances,
// cartes) et une icône sur les volets. La grille de tuiles : menu.spec.ts. Captures dans captures/vague-n-menu/.

import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ENTREE_SORTIE, openApp, openEntry, reloadSaved, waitForBench, waitForStill, openHauteur } from './helpers.ts';

const dock = (page: Page) => page.locator('footer.dock');

async function shot(page: Page, name: string): Promise<void> {
  const path = resolve('captures', 'vague-n-menu', `${name}.png`);
  mkdirSync(dirname(path), { recursive: true });
  await page.screenshot({ path });
}

/** Pose le véhicule à l'écran par la sauvegarde (la Cox : roues, intérieur et moteur à régler). */
async function chooseVehicle(page: Page, id: string): Promise<void> {
  await page.evaluate(
    (value) =>
      new Promise<void>((done, fail) => {
        const open = indexedDB.open('pimpmybichon');
        open.onupgradeneeded = () => open.result.createObjectStore('kv');
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(JSON.stringify({ state: { current: value, builds: {}, recents: [] }, version: 1 }), 'pmb-builds');
          tx.oncomplete = () => {
            open.result.close();
            done();
          };
          tx.onerror = () => fail(tx.error);
        };
      }),
    id,
  );
}

test.describe('menu visuel', () => {
  test('volets et choix portent leur dessin', async ({ page }) => {
    test.setTimeout(300_000);
    await openApp(page);
    await chooseVehicle(page, 'cox');
    await reloadSaved(page);
    await waitForBench(page);

    // Roues : volets à icône ; chaque jante et chaque pneu son dessin .
    await openEntry(page, 'Roues');
    const roues = dock(page).locator('.dock-tab[data-onglet="roues"]');
    const volets = roues.getByRole('group', { name: 'Volets des roues' });
    for (const volet of ['Jantes', 'Pneus', 'Tailles', 'Hauteur']) await expect(volets.getByRole('button', { name: volet, exact: true }).locator('svg.icon')).toHaveCount(1);
    const rims = roues.getByRole('group', { name: 'Dessin des jantes' }).getByRole('button');
    const rimCount = await rims.count();
    expect(rimCount).toBeGreaterThan(1);
    await expect(roues.getByRole('group', { name: 'Dessin des jantes' }).locator('svg.picto')).toHaveCount(rimCount);
    await shot(page, '05-roues-jantes');
    await volets.getByRole('button', { name: 'Pneus', exact: true }).click();
    const tires = roues.getByRole('group', { name: 'Type de pneu' });
    await expect(tires.locator('svg.picto')).toHaveCount(await tires.getByRole('button').count());
    await volets.getByRole('button', { name: 'Tailles', exact: true }).click();
    await volets.getByRole('button', { name: 'Jantes', exact: true }).click();

    // Suspension : chaque cran d'assiette montre la caisse plus ou moins basse.
    await openHauteur(page);
    const ride = dock(page).getByRole('group', { name: 'Assiette' });
    await expect(ride.locator('svg.picto')).toHaveCount(await ride.getByRole('button').count());

    // Intérieur : volets à icône ; volants, pommeaux et sièges en silhouette ; densités en étoiles.
    await openEntry(page, 'Intérieur');
    const inside = dock(page).locator('.dock-tab[data-onglet="interieur"]');
    const insideVolets = inside.getByRole('group', { name: 'Volets de l’intérieur' });
    for (const volet of ['Volant', 'Pommeau', 'Sièges', 'Ciel']) await expect(insideVolets.getByRole('button', { name: volet, exact: true }).locator('svg.icon')).toHaveCount(1);
    const steering = inside.getByRole('group', { name: 'Dessin du volant' });
    await expect(steering.locator('svg.picto')).toHaveCount(await steering.getByRole('button').count());
    await page.waitForTimeout(600);
    await shot(page, '07-interieur-volants');
    for (const [volet, group] of [
      ['Pommeau', 'Pommeau de levier'],
      ['Sièges', 'Sièges avant'],
    ] as const) {
      await insideVolets.getByRole('button', { name: volet, exact: true }).click();
      const row = inside.getByRole('group', { name: group });
      await expect(row.locator('svg.picto')).toHaveCount(await row.getByRole('button').count());
    }
    await page.waitForTimeout(600);
    await shot(page, '08-interieur-sieges');
    await insideVolets.getByRole('button', { name: 'Ciel', exact: true }).click();
    await expect(inside.getByRole('group', { name: 'Densité des étoiles' }).locator('svg.picto-etoiles')).toHaveCount(3);

    // Peinture, étape Finition : chaque finition en sphère peinte de la teinte de la zone.
    await openEntry(page, 'Peinture');
    await dock(page).locator('.paint-zones .paint-zone').first().click();
    await dock(page).getByRole('navigation', { name: 'Peinture' }).getByRole('button', { name: 'Finition', exact: true }).click();
    const finishes = dock(page).getByRole('group', { name: 'Finitions' });
    await expect(finishes.locator('svg.picto-sphere')).toHaveCount(await finishes.getByRole('button').count());
    await waitForStill(page);
    await shot(page, '09-peinture-finitions');

    // Ambiance : ses couleurs.
    await openEntry(page, 'Ambiance');
    const ambiances = dock(page).getByRole('group', { name: 'Ambiance' });
    await expect(ambiances.locator('svg.picto')).toHaveCount(await ambiances.getByRole('button').count());

    // Jouer : la miniature du tracé de chaque lieu (celui de sa première carte), après « Contre la montre ».
    await openEntry(page, ENTREE_SORTIE);
    await dock(page).getByRole('group', { name: 'Mode' }).locator('[data-mode="chrono"]').tap();
    const maps = dock(page).getByRole('group', { name: 'Lieu' });
    await expect(maps.getByRole('button').first()).toBeVisible();
    await expect(maps.locator('svg.picto-carte')).toHaveCount(await maps.getByRole('button').count());
    await waitForStill(page);
    await shot(page, '10-sortie-cartes');
  });
});
