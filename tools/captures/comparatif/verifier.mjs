/* global document, innerWidth, innerHeight, HTMLVideoElement */
// Exercer le fichier autonome sans serveur ni réseau, y compris les raccourcis du direct.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const dossier = resolve('captures/decembre');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, offline: true });
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await page.goto(pathToFileURL(resolve(dossier, 'Comparatif.html')).href);
  const chapitres = page.locator('#sujets option');
  const nombre = await chapitres.count();
  assert.ok(nombre >= 26);
  const mesurer = async () => {
    const etat = await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => img.decode()));
      const cadre = document.getElementById('cadre')?.getBoundingClientRect();
      if (!cadre) throw Error('Comparatif absent');
      const vues = [...document.images].filter((el) => el.offsetWidth);
      return {
        largeur: document.body.scrollWidth - innerWidth,
        hauteur: document.body.scrollHeight - innerHeight,
        debord: Math.max(cadre.right - innerWidth, cadre.bottom - innerHeight, -cadre.x, -cadre.y),
        defaut: vues.some((img) => Math.abs(img.offsetWidth - (img.offsetHeight * img.naturalWidth) / img.naturalHeight) > 2),
      };
    });
    assert.ok(etat.largeur <= 1 && etat.hauteur <= 1 && etat.debord <= 1 && !etat.defaut, JSON.stringify(etat));
  };
  /** @param {string} cle */
  const choisir = (cle) => page.locator('#sujets').selectOption({ label: cle });
  await mesurer();
  await page.screenshot({ path: resolve(dossier, 'presentation.png') });
  await page.keyboard.press('3');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Miami · Coupé candy');
  await mesurer();
  await page.screenshot({ path: resolve(dossier, 'presentation-3d.png') });
  await page.goto(pathToFileURL(resolve(dossier, 'Comparatif.html')).href + '#sportive');
  await page.waitForFunction(() => document.querySelector('#sujets option:checked')?.textContent === 'Plateau · Sportive');
  await mesurer();
  await page.keyboard.press('4');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Monaco · Caméra en virage');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({ path: resolve(dossier, 'presentation-poursuite.png') });
  await page.keyboard.press('c');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Monaco · Les quais');
  await page.keyboard.press('5');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Miami · Premiers rayons');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({ path: resolve(dossier, 'presentation-lumiere.png') });
  await page.keyboard.press('c');
  await page.keyboard.press('6');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Monaco · Vue sur le port');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({ path: resolve(dossier, 'presentation-port.png') });
  await page.keyboard.press('c');
  await choisir('Miami · Le pilote');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({ path: resolve(dossier, 'presentation-pilote.png') });
  await page.keyboard.press('c');
  await page.keyboard.press('7');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Miami · Ocean Drive');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({ path: resolve(dossier, 'presentation-ocean-drive.png') });
  await choisir('Miami · Au volant');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({ path: resolve(dossier, 'presentation-bitume.png') });
  await page.keyboard.press('c');
  await page.keyboard.press('8');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Cox · Projecteurs');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({ path: resolve(dossier, 'presentation-cox.png') });
  await page.keyboard.press('c');
  await page.keyboard.press('9');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Van · Calandre');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({ path: resolve(dossier, 'presentation-van.png') });
  await page.keyboard.press('c');
  await page.keyboard.press('0');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Garage · Sous les spots');
  assert.equal(await page.locator('#format').inputValue(), 'pc');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({ path: resolve(dossier, 'presentation-spots.png') });
  await page.keyboard.press('c');
  await page.keyboard.press('p');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Monaco · La promenade du port');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({path:resolve(dossier,'presentation-promenade.png')});
  await page.keyboard.press('c');
  await page.keyboard.press('l');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Miami · Marquises de nuit');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({path:resolve(dossier,'presentation-facades.png')});
  await page.keyboard.press('c');
  /** @param {string} id */
  const verifierLecture = async (id) => {
    await page.locator('#' + id).waitFor();
    await page.waitForFunction((nom) => {
      const video = document.getElementById(nom);
      return video instanceof HTMLVideoElement && !video.paused && video.currentTime > 0.1;
    }, id, { timeout: 10000 });
  };
  for (const [touche, titre] of /** @type {const} */ ([['k', 'Carrière · Saison 1'], ['e', 'Concept · Doubles sorties'], ['m', 'Plateau · Entrée du pont'], ['g', 'Drift · Les premiers gestes']])) {
    await page.keyboard.press(touche);
    assert.equal(await page.locator('#sujets option:checked').innerText(), titre);
    await page.keyboard.press('d');
    await mesurer();
    await page.screenshot({path:resolve(dossier,'presentation-' + touche + '.png')});
    await page.keyboard.press('c');
  }
  await page.keyboard.press('t');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Plateau · Direction assistée');
  await page.locator('#lecture').click();
  await verifierLecture('corde');
  await page.keyboard.press('Escape');
  await page.locator('#film').waitFor({ state: 'hidden' });
  await page.keyboard.press('r');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Plateau · En entrée de virage');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({path:resolve(dossier,'presentation-asphalte.png')});
  await page.locator('#lecture').click();
  await verifierLecture('route');
  assert.equal(await page.locator('#titre-film').innerText(), 'Plateau · Asphalte et marquages');
  await page.keyboard.press('Escape');
  await page.locator('#film').waitFor({ state: 'hidden' });
  await page.keyboard.press('c');
  await page.keyboard.press('o');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Monaco · À l’ombre des pins');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({path:resolve(dossier,'presentation-ombres.png')});
  await page.locator('#lecture').click();
  await verifierLecture('ombres');
  await page.keyboard.press('Escape');
  await page.locator('#film').waitFor({ state: 'hidden' });
  await page.keyboard.press('c');
  await page.keyboard.press('i');
  await verifierLecture('immersion');
  await page.keyboard.press('Escape');
  await page.locator('#film').waitFor({ state: 'hidden' });
  await page.keyboard.press('s');
  await verifierLecture('souris');
  await page.locator('#voir-immersion').click();
  await verifierLecture('immersion');
  await page.locator('#autre-film').click();
  await verifierLecture('souris');
  await page.locator('#autre-film').click();
  await verifierLecture('conduite');
  await page.keyboard.press('Escape');
  await page.locator('#film').waitFor({ state: 'hidden' });
  await page.keyboard.press('v');
  await page.locator('#film').waitFor();
  await verifierLecture('conduite');
  await page.keyboard.press('Escape');
  await page.locator('#film').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Monaco · Contact de nuit');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({path:resolve(dossier,'presentation-contact.png')});
  await page.keyboard.press('c');
  let total = 0;
  for (let i = 0; i < nombre; i++) {
    await page.locator('#sujets').selectOption(String(i));
    for (const appareil of await page.locator('#format option').evaluateAll((options) => options.map((o) => o.getAttribute('value') ?? ''))) {
      if (await page.locator('#format').isVisible()) await page.locator('#format').selectOption(appareil);
      await mesurer();
      total++;
    }
  }
  await choisir('Les trois destinations');
  await page.locator('#format').selectOption('portrait');
  await page.keyboard.press('d');
  await mesurer();
  await page.screenshot({ path: resolve(dossier, 'presentation-duo.png') });
  await page.keyboard.press('z');
  await mesurer();
  assert.ok(await page.locator('#apres').evaluate((img) => img.parentElement && img.getBoundingClientRect().height > img.parentElement.offsetHeight * 1.5));
  await page.screenshot({ path: resolve(dossier, 'presentation-zoom.png') });
  await page.keyboard.press('z');
  await page.keyboard.press('a');
  assert.equal(await page.locator('#curseur').inputValue(), '100');
  await page.keyboard.press('b');
  assert.equal(await page.locator('#curseur').inputValue(), '0');
  await page.keyboard.press('c');
  const box = await page.locator('#cadre').boundingBox();
  assert.ok(box);
  await page.mouse.move(box.x + box.width / 2, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.25, box.y + 100);
  await page.mouse.up();
  assert.ok(Math.abs(Number(await page.locator('#curseur').inputValue()) - 25) <= 1);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#sujets option:checked').innerText(), 'Monaco');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('f');
  await page.waitForFunction(() => !!document.fullscreenElement);
  await mesurer();
  await page.keyboard.press('f');
  await page.waitForFunction(() => !document.fullscreenElement);
  /** @type {Array<[number,number]>} */
  const tailles = [
    [390, 844],
    [844, 390],
    [320, 568],
    [667, 375],
    [1920, 1080],
  ];
  for (const [width, height] of tailles) {
    await page.setViewportSize({ width, height });
    await page.keyboard.press('0');
    assert.equal(await page.locator('#format').inputValue(), width >= 700 ? 'pc' : 'portrait');
    await mesurer();
    await choisir('Les trois destinations');
    for (const appareil of ['pc', 'portrait', 'paysage']) {
      await page.locator('#format').selectOption(appareil);
      for (const key of ['d', 'c']) {
        await page.keyboard.press(key);
        await mesurer();
      }
    }
  }
  await page.goto(pathToFileURL(resolve(dossier, 'Nouveautes.html')).href);
  assert.equal(await page.locator('video[src]').count(), 0);
  assert.equal(await page.locator('#format').inputValue(), 'pc');
  await choisir('Conduite · Virage ou drift');
  const ecoute = page.locator('#ecoute');
  for (const [i, nom] of ['Son avant', 'Son après'].entries()) {
    await ecoute.getByRole('button', { name: nom }).click();
    await page.waitForFunction(i => {
      const sons = document.querySelectorAll('audio');
      return !sons[i]?.paused && (sons[i]?.currentTime ?? 0) > 0.1 && sons[1 - i]?.paused;
    }, i);
  }
  await choisir('Garage · Chronos et moteurs');
  const moteur = page.locator('#motorisation');
  assert.equal(await moteur.locator('option').count(), 5);
  for (let index = 0; index < 5; index++) {
    await moteur.selectOption({ index });
    for (const [i, nom] of ['Son avant', 'Son après'].entries()) {
      await ecoute.getByRole('button', { name: nom }).click();
      await page.waitForFunction(i => {
        const sons = document.querySelectorAll('audio');
        return !sons[i]?.paused && (sons[i]?.currentTime ?? 0) > 0.1 && sons[1 - i]?.paused;
      }, i);
    }
  }
  await choisir('Campagne · Bord touché');
  assert.equal(await ecoute.isVisible(), false);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('audio')].every(son => son.paused)), true);
  const nouveaux = await chapitres.count();
  for (const [width, height] of tailles) {
    await page.setViewportSize({ width, height });
    for (let i=0; i<nouveaux; i++) {
      await page.locator('#sujets').selectOption({index:i});
      await mesurer();
    }
  }
  assert.deepEqual(errors, []);
  console.log(nouveaux, 'chapitres légers vérifiés sur cinq formats.');
  console.log(nombre, 'chapitres et', total, 'vues hors ligne. Navigation, écran entier, curseur et cadrages vérifiés.');
} finally {
  await browser.close();
}
