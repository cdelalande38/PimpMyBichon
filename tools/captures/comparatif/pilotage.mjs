/* global document, location, requestAnimationFrame */
// Le vrai jeu dans une session vierge de Vite, sans modifier la sauvegarde du joueur.
import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const prise = process.argv[2];
assert.ok(prise === 'avant' || prise === 'apres' || prise === 'essai');
const dossier = process.env.PMB_CAPTURES ?? 'captures/decembre';
mkdirSync(dossier, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-features=Vulkan', '--use-angle=vulkan'] });
try {
  for (const nom of ['glisse', 'contrat', 'epingle', 'lacs']) {
    if (process.argv.length > 3 && !process.argv.slice(3).includes(nom)) continue;
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR', reducedMotion: 'reduce' });
    page.on('pageerror', e => console.error(e.message));
    page.setDefaultTimeout(90000);
    await page.goto('http://localhost:' + (process.env.PMB_PORT ?? '4916') + '/PimpMyBichon/');
    if (nom === 'epingle' || nom === 'lacs') {
      // Même ancien score de démonstration et même résultat dans les deux
      // sessions. Aucun temps ni score n'est mesuré par cette capture.
      await page.waitForSelector('[data-bench="pret"]');
      const carte = nom === 'epingle' ? 'monaco-ville' : 'plateau-matheysin';
      await page.locator('.tuto-chargement').waitFor({ state: 'hidden' });
      await page.evaluate(async (carte) => {
        const { useDrive } = await import(new URL('src/state/drive.ts', location.href).href);
        useDrive.setState({ meilleurs: { ['score|' + carte + '|drift']: 3460, 'score|miami-beach|nord': 940 } });
      }, carte);
      const dock = page.locator('footer.dock');
      await dock.getByRole('button', { name: 'Jouer', exact: true }).click({timeout:20000});
      await dock.locator('[data-mode="drift"]').click();
      if (nom === 'epingle') {
        await dock.locator('[data-zone="monaco"]').click();
        await dock.locator('[data-carte="monaco-ville"]').click();
      } else {
        await dock.locator('[data-zone="plateau-matheysin"]').click();
      }
      const choix = page.locator('.entree-departs button[aria-pressed="true"]');
      await choix.waitFor();
      await page.waitForTimeout(750);
      const file = dossier + '/' + prise + '-' + nom + '-portrait.png';
      if (prise !== 'avant' || !existsSync(file)) await page.screenshot({path:file});
      console.log(nom, await choix.innerText());
      if (prise === 'apres') {
        assert.equal(await choix.getAttribute('data-depart'), 'drift');
        assert.match(await choix.innerText(), /Record/);
      }
      if (nom === 'lacs') {
        await page.close();
        continue;
      }
    }
    await page.evaluate(async (nom) => {
      const { useDrive } = await import(new URL('src/state/drive.ts', location.href).href);
      while (!useDrive.getState().hydrated) await new Promise(resolve => requestAnimationFrame(resolve));
      const d = useDrive.getState();
      if (nom === 'contrat') {
        const { rendezVousParId, placeDe } = await import(new URL('src/data/carriere.ts', location.href).href);
        const rdv = rendezVousParId('argent-sans-nos');
        const place = placeDe(rdv.id);
        d.lancerRendezVous(rdv, place.rang + 1, place.saison.rendezVous.length);
      } else {
        d.chooseMap('miami-beach');
        d.chooseStart('nord');
        d.setFormat('drift');
        d.setWeather('sec');
        d.setMoment('jour');
      }
      location.hash = '#/sortie';
    }, nom);
    await page.locator('.drive-stage[data-sortie="prete"]').waitFor();
    if (nom === 'epingle') {
      await page.evaluate(async () => {
        const { useDrive } = await import(new URL('src/state/drive.ts', location.href).href);
        useDrive.getState().terminerCourse({
          carte: 'miami-beach', depart: 'nord', vehicule: 'concept', format: 'drift', temps: 48, tours: [48],
          meteo: 'sec', moment: 'jour', stats: { distance: 1700, vitesseMax: 118, glisse: 5.2, nos: 0, chocs: 0 },
          drift: { score: 1320, meilleur: 620, nombre: 4, plusLong: 2.4, multMax: 3 },
        });
      });
      await page.locator('.fin-course-record').waitFor();
      await page.waitForTimeout(450);
      const file = dossier + '/' + prise + '-palmares-portrait.png';
      if (prise !== 'avant' || !existsSync(file)) await page.screenshot({path:file});
      const ligne = await page.locator('.fin-course-record').innerText();
      console.log(ligne);
      if (prise === 'apres') assert.match(ligne, /Nouveau record.*380/);
      await page.close();
      continue;
    }
    await page.locator(nom === 'glisse' ? '.drive-drift-aide' : '.drive-amorce').waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const paysage of [false, true]) {
      if (paysage) await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForTimeout(1000);
      const file = dossier + '/' + prise + '-' + nom + (paysage ? '-paysage' : '-portrait') + '.png';
      if (prise !== 'avant' || !existsSync(file)) await page.screenshot({path:file});
      const carte = await page.locator('.drive-minicarte-place').boundingBox();
      const aide = nom === 'glisse' ? await page.locator('.drive-drift-aide').boundingBox() : null;
      const nos = await page.locator('.drive-nos').count();
      console.log(file, {carte, aide, nos});
      if (prise === 'apres') {
        assert.equal(nos, nom === 'glisse' ? 1 : 0);
        if (nom === 'glisse') assert.ok(carte && aide && (carte.x + carte.width < aide.x || carte.y + carte.height < aide.y));
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}
