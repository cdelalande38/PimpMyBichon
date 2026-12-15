/* global innerWidth */
// Vignettes du garage et des décors, à régénérer après un changement de modèles ou de fonds.
// Site compilé servi par npm run preview, sauvegarde vierge, couleurs de série, cadrage du jeu.
import { chromium } from 'playwright';
import { mkdirSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

// Le mode comparatif ne régénère que la vignette du véhicule demandé, en
// phase après. Les captures non redimensionnées rejoignent l'album hors ligne.
const phase = process.argv[2];
const modele = process.argv[3];
if (phase && (!['avant','apres'].includes(phase) || !modele || !/^[a-z0-9-]+$/.test(modele))) throw Error('Usage : catalogue.mjs [avant|apres véhicule]');
const dossier = 'src/ui/catalogue';
mkdirSync(dossier, { recursive: true });
for (const id of phase ? [] : readdirSync('public/assets/maps')) {
  const base = join('public/assets/maps', id);
  if (!existsSync(join(base, 'map.json'))) continue;
  const carte = JSON.parse(readFileSync(join(base, 'map.json'), 'utf8'));
  if (!carte.fond) continue;
  await sharp(join(base, carte.fond.paysage))
    .resize(560)
    .webp({ quality: 84 })
    .toFile(join(dossier, 'lieu-' + id + '.webp'));
}
const browser = await chromium.launch({ args: process.env.PMB_ANGLE === 'vulkan' ? ['--enable-features=Vulkan', '--use-angle=vulkan'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 880, height: 900 }, reducedMotion: 'reduce', locale: 'fr-FR' });
  await page.goto('http://localhost:' + (process.env.PMB_PORT ?? '4173') + '/PimpMyBichon/');
  await page.waitForSelector('.stage[data-bench="pret"]', { timeout: 120000 });
  await page.locator('.tuto-chargement').waitFor({ state: 'hidden' });
  const dock = page.locator('footer.dock');
  const ouvrir = dock.locator('.dock-open:not(.dock-jouer)');
  if (await ouvrir.count()) await ouvrir.click();
  await dock.locator('.dock-sections button:first-of-type').click();
  const ids = await dock.locator('button[data-vehicle]').evaluateAll((els) => els.map((el) => el.dataset.vehicle));
  if (!ids.length) throw Error('Aucun véhicule');
  if (modele && !ids.includes(modele)) throw Error('Véhicule absent du garage');
  for (const id of ids) {
    if (modele && id !== modele) continue;
    if (await dock.locator('.dock-sections').count()) await dock.locator('.dock-sections button:first-of-type').click();
    await dock.locator('[data-vehicle="' + id + '"]').click();
    await page.waitForSelector('.stage[data-vehicle="' + id + '"][data-bench="pret"][data-vehicule-ecran*=","]', { timeout: 90000 });
    await dock.locator('.dock-back').click();
    await page.waitForSelector('.stage[data-decalage="0"]');
    await page.waitForTimeout(1200);
    const clip = await page.locator('.stage').evaluate((el) => {
      const [x, x2] = (el.dataset.vehiculeLargeur ?? '').split(',').map(Number);
      const [y, y2] = (el.dataset.vehiculeEcran ?? '').split(',').map(Number);
      if (x === undefined || y === undefined || x2 === undefined || y2 === undefined || !(x2 > x && y2 > y)) throw Error('Cadrage du véhicule absent');
      const width = Math.min(innerWidth, Math.max((x2 - x) * 1.03, (y2 - y) * 1.7));
      const height = width / 1.7;
      return { x: Math.max(0, (x + x2 - width) / 2), y: Math.max(0, (y + y2 - height) / 2), width, height };
    });
    console.log(id, clip);
    const shot = await page.screenshot({
      clip,
      style: '.app > :not(.stage), .stage > :not(:has(canvas)) {visibility:hidden!important} canvas{visibility:visible!important}',
    });
    if (phase) {
      mkdirSync('captures/decembre', { recursive:true });
      const fichier = join('captures/decembre',phase+'-atelier-'+id+'-pc.png');
      if (phase !== 'avant' || !existsSync(fichier)) await sharp(shot).resize(850,500).png().toFile(fichier);
      if (phase === 'avant') continue;
    }
    await sharp(shot)
      .resize(340, 200)
      .webp({ quality: 84 })
      .toFile(join(dossier, 'garage-' + id + '.webp'));
  }
} finally {
  await browser.close();
}
