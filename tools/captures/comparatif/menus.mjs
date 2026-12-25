/* global document, requestAnimationFrame, indexedDB */
// Les deux prises utilisent le même parcours, une sauvegarde neuve et le site compilé.
// Démarrer « npm run preview », puis « node tools/captures/comparatif/menus.mjs avant » ou « apres ».
import { chromium } from 'playwright';
import { mkdirSync, existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

// Ajouter « carriere » à la commande pour limiter les prises aux deux états du panneau.
// Seule la base éphémère créée par Playwright reçoit la progression de démonstration.
const carriere = process.argv[3] === 'carriere';
const garage = process.argv[3] === 'garage';
const ciel = process.argv[3] === 'ciel';
const filtre = process.argv[carriere || garage || ciel ? 4 : 3];
const prise = process.argv[2] ?? '';
if (!['avant', 'apres', 'essai'].includes(prise)) throw new Error('Choisir avant, apres ou essai.');
const dossier = resolve('captures/decembre');
mkdirSync(dossier, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  /** @type {Array<[string, number, number]>} */
  const formats = [
    ['portrait', 390, 844],
    ['paysage', 844, 390],
    ['pc', 1366, 768],
  ];
  for (const [format, width, height] of formats) {
    if (filtre && filtre !== format) continue;
    const mobile = format !== 'pc';
    if (garage && !mobile) continue;
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1,
      isMobile: mobile,
      hasTouch: mobile,
      locale: 'fr-FR',
      reducedMotion: 'reduce',
    });
    /** @type {string[]} */
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.setDefaultTimeout(45000);
    const dock = page.locator('footer.dock');
    /** @param {string} sel */
    const clic = async (sel) => dock.locator(sel).click();
    const revenir = async () => clic('.dock-back');
    /** @param {string} nom */
    const capturer = async (nom) => {
      // Les références du garage précèdent la convention de suffixe par appareil.
      const file = resolve(dossier, prise + '-' + nom + (garage ? '' : '-' + format) + '.png');
      await page.waitForTimeout(650);
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].filter((img) => img.closest('footer.dock')).map((img) => img.decode()));
      });
      if (prise !== 'avant' || !existsSync(file)) await page.screenshot({ path: file });
      const stats = await dock.evaluate((el) => {
        const boutons = [...el.querySelectorAll('button:not([hidden]),summary')].filter((b) => b.getBoundingClientRect().width);
        const petits = boutons.filter((b) => b.getBoundingClientRect().width < 47.5 || b.getBoundingClientRect().height < 47.5).map((b) => b.textContent);
        const ligne = el.querySelector('.entree-corps,.chips-vehicles,.carriere-corps');
        const diff = ligne ? [ligne.scrollWidth - ligne.clientWidth, ligne.scrollHeight - ligne.clientHeight] : [];
        const coupes = boutons.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent);
        return { hauteur: Math.round(el.getBoundingClientRect().height), diff, petits, coupes };
      });
      console.log(format, nom, JSON.stringify(stats));
      if (prise === 'apres') {
        assert.deepEqual(stats.petits, []);
        assert.deepEqual(stats.coupes, []);
      }
    };
    await page.goto('http://localhost:' + (process.env.PMB_PORT ?? '4173') + '/PimpMyBichon/');
    await page.waitForSelector('[data-bench="pret"]', { timeout: 120000 });
    await page.locator('.tuto-chargement').waitFor({ state: 'hidden' });
    if (garage) {
      // La référence en paysage a été prise juste après avoir tourné l'écran,
      // avec le menu resté ouvert. Un démarrage direct en paysage le replie.
      if (await dock.locator('.dock-open:not(.dock-jouer)').count()) await clic('.dock-open:not(.dock-jouer)');
      await dock.locator('.dock-close').waitFor();
      await capturer(format === 'portrait' ? 'garage' : 'large');
      assert.deepEqual(errors, []);
      await page.close();
      continue;
    }
    if (carriere) {
      const ouvrir = async () => {
        await dock.getByRole('button', { name: 'Jouer', exact: true }).click();
        await clic('[data-mode="carriere"]');
        // L'histoire de la carrière (intro, ouverture d'une saison) se passe.
        while (await page.locator('dialog.scene').count()) await page.keyboard.press('Escape');
        await dock.locator('.carriere-fiche-depart').filter({ hasNotText: '…' }).waitFor();
      };
      await ouvrir();
      await capturer('carriere');
      /** @type {{saisons: {rendezVous:{id:string, contraintes?:string[]}[]}[]}} */
      const catalogue = JSON.parse(readFileSync('public/assets/carriere/carriere.json', 'utf8'));
      const liste = catalogue.saisons.flatMap((s) => s.rendezVous);
      const moto = liste.findIndex((r) => r.contraintes?.includes('moto'));
      assert.ok(moto > 0);
      const resultats = Object.fromEntries(liste.slice(0, moto).map((r) => [r.id, { reussi: true, essais: 1, medaille: 'argent', meilleurTemps: 120 }]));
      await page.evaluate(
        (donnees) =>
          new Promise((done, fail) => {
            const req = indexedDB.open('pimpmybichon');
            req.onerror = () => fail(req.error);
            req.onsuccess = () => {
              const tx = req.result.transaction('kv', 'readwrite');
              tx.objectStore('kv').put(
                JSON.stringify({ version: 1, state: { solde: 900, articles: {}, hautsFaits: {}, cumuls: {}, carriere: { resultats: donnees } } }),
                'pmb-jeu',
              );
              tx.oncomplete = () => done(true);
              tx.onerror = () => fail(tx.error);
            };
          }),
        resultats,
      );
      await page.reload();
      await page.waitForSelector('[data-bench="pret"]', { timeout: 120000 });
      await page.locator('.tuto-chargement').waitFor({ state: 'hidden' });
      await ouvrir();
      await dock.locator('[data-contrainte="moto"]').waitFor();
      await capturer('carriere-moto');
      if (prise === 'apres') {
        const alerte = dock.locator('.carriere-fiche-alerte');
        assert.ok(await alerte.evaluate((el) => {
          const corps = el.closest('.carriere-corps');
          return corps && el.getBoundingClientRect().bottom <= corps.getBoundingClientRect().bottom + 1;
        }), 'L’invitation à choisir un véhicule doit rester visible sans défiler');
        assert.equal(await dock.locator('.carriere-sortir').count(), 0);
        assert.equal(await dock.locator('.carriere-fiche-enjeu dd small').count(), 0);
        assert.equal(await dock.locator('.carriere-modele').count(), 2);
        await page.keyboard.press('Escape');
        await clic('[data-mode="carriere"]');
        const modele = dock.locator('.carriere-modele').first();
        const id = await modele.getAttribute('data-vehicle');
        await modele.click();
        await dock.locator('.carriere-sortir').waitFor();
        await page.waitForSelector('.stage[data-vehicle="' + id + '"][data-bench="pret"]', { timeout: 120000 });
        assert.match(await dock.locator('.carriere-fiche-enjeu dd small').innerText(), /sous/);
        assert.equal(await dock.locator('.carriere-fiche-alerte').count(), 0);
        assert.ok(!page.url().includes('#/sortie'));
      }
      assert.deepEqual(errors, []);
      await page.close();
      continue;
    }
    if (await dock.locator('.dock-open:not(.dock-jouer)').count()) await clic('.dock-open:not(.dock-jouer)');
    if (ciel) {
      await dock.getByRole('button', { name: 'Jouer', exact: true }).click();
      await clic('[data-mode="course"]');
      await clic('[data-zone="miami"]');
      await dock.locator('.entree-departs button').first().waitFor();
      await clic('.entree-ciel-resume');
      await clic('[aria-label="Sec"]');
      const choix = dock.getByRole('button', { name: prise === 'avant' ? 'Jour' : 'Aurore', exact: true });
      await choix.click();
      assert.equal(await choix.getAttribute('aria-pressed'), 'true');
      await dock.locator('#entree-ciel').scrollIntoViewIfNeeded();
      await capturer('aurore');
      assert.deepEqual(errors, []);
      await page.close();
      continue;
    }
    await clic('.dock-sections button:first-of-type');
    await dock.locator('.chips-vehicles').waitFor();
    await capturer('vehicules');
    await revenir();
    await dock.getByRole('button', { name: 'Jouer', exact: true }).click();
    await capturer('modes');
    await clic('[data-mode="course"]');
    await capturer('lieux');
    await clic('[data-zone="monaco"]');
    await capturer('circuits');
    await clic('[data-carte="monaco-circuit"]');
    await dock.locator('.entree-departs button').first().waitFor();
    await capturer('grille-course');
    await clic('.entree-changer');
    await clic('[data-zone="miami"]');
    await dock.locator('.entree-departs button').first().waitFor();
    await capturer('miami');
    const plan = dock.locator('.plan-course');
    const trace = (await plan.count()) ? await plan.getAttribute('points') : '';
    await clic('.entree-departs button:last-child');
    await capturer('sprint');
    if (prise === 'apres') {
      assert.ok(trace && (await plan.getAttribute('points')) !== trace);
      assert.match(await dock.locator('.plan-depart').innerText(), /1,2/);
      const or = dock.locator('.plan-or b');
      const sousPluie = await or.innerText();
      await clic('.entree-ciel-resume');
      await clic('[aria-label="Sec"]');
      assert.notEqual(await or.innerText(), sousPluie);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
