/* global document */
// Le van est indisponible sur le réseau de ce navigateur isolé uniquement.
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';

const prise = process.argv[2];
assert.ok(prise === 'avant' || prise === 'apres');
const browser = await chromium.launch({ args: ['--enable-features=Vulkan', '--use-angle=vulkan'] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'fr-FR' });
  await page.route('**/assets/vehicles/van/body.glb', route => route.abort('internetdisconnected'));
  await page.goto('http://localhost:' + (process.env.PMB_PORT ?? '4173') + '/PimpMyBichon/');
  await page.locator('.tuto-chargement').waitFor({ state: 'hidden' });
  const dock = page.locator('footer.dock');
  await dock.getByRole('button', { name: 'Véhicule', exact: true }).tap();
  await dock.locator('[data-vehicle="van"]').tap();
  await page.locator('.stage[data-bench="erreur"]').waitFor();
  await page.evaluate(() => { document.documentElement.dataset.text = 'tres-grand'; });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const chemin = 'captures/decembre/' + prise + '-reseau-portrait.png';
  if (prise !== 'avant' || !existsSync(chemin)) await page.screenshot({ path: chemin });
} finally {
  await browser.close();
}
