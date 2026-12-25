// Volumes du son (demande du 25 décembre 2026) : au garage, Réglages, onglet « Son » ; réglage gardé au
// rechargement ; en sortie, le mélange appliqué (témoin caché `.drive-son-etat`, src/ui/drive/Mixage.tsx).

import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { DRIVE_STAGE_CLASS } from '../../src/drive/contrat.ts';
import { ENTREE_SORTIE, openApp, openAtelier, openEntry, ouvrirReglages, pickMap, reglagesSortie, reloadSaved } from './helpers.ts';

const ORIGINE = { 'Musique en course': '20', 'Musique au garage': '30', Moteur: '90', Route: '90', Animations: '30' };

async function shot(page: Page, name: string): Promise<void> {
  const path = resolve('test-results', 'volumes', `${name}.png`);
  mkdirSync(dirname(path), { recursive: true });
  await page.screenshot({ path });
}

interface RadioGardee {
  volume?: number;
  lastTrackId?: string | null;
}

/** Autoradio tel qu'écrit sur le disque : l'écriture est asynchrone, un rechargement l'interromprait. */
function radioGardee(page: Page): Promise<RadioGardee> {
  return page.evaluate(
    () =>
      new Promise<RadioGardee>((done) => {
        const open = indexedDB.open('pimpmybichon-radio-reglages');
        open.onsuccess = () => {
          const lu = open.result.transaction('kv', 'readonly').objectStore('kv').get('reglages');
          lu.onsuccess = () => {
            open.result.close();
            done((lu.result as RadioGardee | undefined) ?? {});
          };
        };
      }),
  );
}

/** Ouvre Réglages, onglet « Son », et rend le groupe des curseurs. */
async function ongletSon(page: Page) {
  await openAtelier(page, 'Réglages');
  await page.getByRole('dialog').getByRole('navigation', { name: 'Réglages' }).getByRole('button', { name: 'Son', exact: true }).click();
  return page.getByRole('dialog').getByRole('group', { name: 'Volumes' });
}

test('depuis le garage : régler les volumes, recharger, les retrouver, puis les entendre en sortie', async ({ page }) => {
  test.setTimeout(420_000);
  const erreurs: string[] = [];
  page.on('pageerror', (error) => erreurs.push(error.message));
  await openApp(page);
  let panneau = await ongletSon(page);
  const curseur = (nom: string) => panneau.getByRole('slider', { name: nom, exact: true });
  for (const [nom, valeur] of Object.entries(ORIGINE)) {
    await expect(curseur(nom), nom).toHaveValue(valeur);
    await curseur(nom).scrollIntoViewIfNeeded();
    expect((await curseur(nom).boundingBox())?.height, nom).toBeGreaterThanOrEqual(48);
  }
  await curseur('Musique en course').scrollIntoViewIfNeeded();
  await shot(page, 'garage-390');
  await panneau.getByRole('button', { name: 'Valeurs d’origine' }).scrollIntoViewIfNeeded();
  await shot(page, 'garage-390-bas');
  await curseur('Musique en course').fill('40');
  await curseur('Musique au garage').fill('90');
  await curseur('Moteur').fill('70');
  await curseur('Route').fill('50');
  await curseur('Animations').fill('10');

  // Glissé au doigt sur « Animations » : un seul son, au relâchement.
  const sons = async () => Number(await page.locator('.notif-garage').getAttribute('data-sons-demandes'));
  await curseur('Animations').scrollIntoViewIfNeeded();
  const boite = (await curseur('Animations').boundingBox())!;
  const x = (part: number) => boite.x + 14 + (boite.width - 28) * part;
  const y = boite.y + boite.height / 2;
  const avant = await sons();
  await page.mouse.move(x(0.1), y);
  await page.mouse.down();
  await page.mouse.move(x(0.6), y, { steps: 6 });
  expect(await sons(), 'pendant le glissé').toBe(avant);
  await page.mouse.up();
  await expect.poll(sons, 'au relâchement').toBe(avant + 1);
  await curseur('Animations').fill('10');

  // Le curseur « Volume » de l'autoradio est celui de « Musique au garage ».
  await page.goto('./#/radio');
  const volume = page.locator('.radio-volume input');
  await expect(volume).toHaveValue('90');
  await volume.fill('60');
  await expect.poll(async () => (await radioGardee(page)).volume).toBe(0.6);
  const dernier = (await radioGardee(page)).lastTrackId;
  expect(dernier, 'un morceau d’accueil est parti').toBeTruthy();

  // Un seul rechargement, lecture aléatoire d'origine : l'app ne rouvre pas sur le morceau qu'on vient d'entendre.
  await reloadSaved(page);
  await expect.poll(async () => (await radioGardee(page)).lastTrackId).not.toBe(dernier);
  await openApp(page);
  panneau = await ongletSon(page);
  for (const [nom, valeur] of Object.entries({ 'Musique en course': '40', 'Musique au garage': '60', Moteur: '70', Route: '50', Animations: '10' })) {
    await expect(curseur(nom), nom).toHaveValue(valeur);
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await curseur('Musique en course').scrollIntoViewIfNeeded();
  await shot(page, 'garage-844');
  await panneau.getByRole('button', { name: 'Valeurs d’origine' }).scrollIntoViewIfNeeded();
  await shot(page, 'garage-844-bas');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('dialog').getByRole('button', { name: 'Retour à l’atelier' }).click();

  await openEntry(page, ENTREE_SORTIE);
  await pickMap(page, 0, 'balade');
  await page.locator('footer.dock').getByRole('button', { name: 'Jouer', exact: true }).tap();
  await expect(page.locator(`.${DRIVE_STAGE_CLASS}`)).toHaveAttribute('data-sortie', 'prete', { timeout: 90_000 });
  const temoin = page.locator('.drive-son-etat');
  await expect(temoin).toHaveAttribute('data-radio', '0.40');
  await expect(temoin).toHaveAttribute('data-moteur-niveau', '0.70');
  await expect(temoin).toHaveAttribute('data-route', '0.50');
  await expect(temoin).toHaveAttribute('data-animations', '0.10');

  // Les mêmes curseurs dans les réglages de la sortie.
  await ouvrirReglages(page);
  panneau = reglagesSortie(page).getByRole('group', { name: 'Volumes' });
  await expect(curseur('Musique au garage')).toHaveValue('60');
  await panneau.getByRole('button', { name: 'Valeurs d’origine' }).tap();
  for (const [nom, valeur] of Object.entries(ORIGINE)) await expect(curseur(nom), nom).toHaveValue(valeur);
  await expect(temoin).toHaveAttribute('data-radio', '0.20');
  await curseur('Musique en course').scrollIntoViewIfNeeded();
  await shot(page, 'sortie-390');
  await panneau.getByRole('button', { name: 'Valeurs d’origine' }).scrollIntoViewIfNeeded();
  await shot(page, 'sortie-390-bas');
  await page.setViewportSize({ width: 844, height: 390 });
  await curseur('Musique en course').scrollIntoViewIfNeeded();
  await shot(page, 'sortie-844');
  await panneau.getByRole('button', { name: 'Valeurs d’origine' }).scrollIntoViewIfNeeded();
  await shot(page, 'sortie-844-bas');
  expect(erreurs).toEqual([]);
});
