// Le vrai garage, immobile, avec les mêmes commandes que sur le site public.
// PMB_ANGLE=vulkan node tools/captures/comparatif/atelier.mjs avant|essai|apres
import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const phase = process.argv[2] ?? '';
assert.ok(['avant', 'essai', 'apres'].includes(phase));
const dossier = resolve('captures/decembre');
mkdirSync(dossier, { recursive: true });
const browser = await chromium.launch({
  args:
    process.env.PMB_ANGLE === 'vulkan'
      ? ['--enable-features=Vulkan', '--use-angle=vulkan']
      : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 675 }, reducedMotion: 'reduce', locale: 'fr-FR' });
  /** @type {string[]} */
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') erreurs.push(m.text());
  });
  await page.goto('http://localhost:' + (process.env.PMB_PORT ?? '4173') + '/PimpMyBichon/');
  await page.waitForSelector('.stage[data-bench="pret"]', { timeout: 90000 });
  await page.locator('.tuto-chargement').waitFor({ state: 'hidden' });
  await page.keyboard.press('Digit4');
  const groupe = page.getByRole('group', { name: 'Ambiance', exact: true });
  await groupe.waitFor();
  const vues = [
    ['spots', 'Bichon', 'pc'],
    ['ambiance-neon', 'Néon', 'pc'],
    ['ambiance-atelier', 'Atelier', 'pc'],
    ['spots', 'Bichon', 'portrait'],
  ];
  for (const [nom, libelle, format] of vues) {
    const path = resolve(dossier, phase + '-' + nom + '-' + format + '.png');
    if (phase === 'avant' && existsSync(path)) continue;
    if (format === 'portrait') await page.setViewportSize({ width: 390, height: 844 });
    if (nom === 'ambiance-atelier' || format === 'portrait') {
      const id = format === 'portrait' ? 'concept' : 'cox';
      await page.keyboard.press('Digit1');
      await page.locator('button[data-vehicle="' + id + '"]').click();
      await page.waitForSelector('.stage[data-vehicle="' + id + '"][data-bench="pret"]');
      await page.keyboard.press('Digit4');
    }
    const bouton = groupe.getByRole('button').filter({ hasText: libelle });
    await bouton.click();
    assert.equal(await bouton.getAttribute('aria-pressed'), 'true');
    await page.waitForTimeout(1400);
    await page.screenshot({
      path,
      style: '.tuto-aide, .app > :not(.stage), .stage > :not(:has(canvas)) {visibility:hidden!important} canvas{visibility:visible!important}',
    });
    console.log(path);
  }
  assert.deepEqual(erreurs, []);
} finally {
  await browser.close();
}
