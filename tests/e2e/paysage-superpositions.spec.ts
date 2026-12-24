import { expect, test, type Page } from '@playwright/test';
import { allerALaCarte, backToSections, cartesDuMenu, ENTREE_SORTIE, openApp, openEntry, waitForScene } from './helpers.ts';

// Le garage couché, au pire des cas (740 × 330, barres du navigateur visibles, texte très grand) : rien ne se
// recouvre ni ne déborde, là où cela s'est produit (retour du 23 décembre 2026). La route a son parcours :
// sortie-superpositions.spec.ts.

test.use({ viewport: { width: 740, height: 330 } });

const texteTresGrand = (page: Page) => page.evaluate(() => { document.documentElement.dataset.text = 'tres-grand'; });

/** Paires de boîtes visibles qui se croisent, et boîtes dont le contenu dépasse. */
async function defauts(page: Page, selecteur: string): Promise<string[]> {
  return page.evaluate((s) => {
    const boites = [...document.querySelectorAll<HTMLElement>(s)]
      .map((e) => ({ e, r: e.getBoundingClientRect(), nom: `${e.className} « ${(e.textContent ?? '').slice(0, 20)} »` }))
      .filter((b) => b.r.width > 0 && b.r.height > 0);
    return boites.flatMap((a, i) => [
      ...(a.e.scrollWidth > a.e.clientWidth + 1 || a.e.scrollHeight > a.e.clientHeight + 1 ? [`${a.nom} déborde`] : []),
      ...boites.slice(i + 1).flatMap((b) => {
        const l = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        return l > 1 && h > 1 ? [`${a.nom} × ${b.nom}`] : [];
      }),
    ]);
  }, selecteur);
}

test('garage couché : modes, départ choisi, intérieur, photo et aide ne se recouvrent pas', async ({ page }) => {
  test.setTimeout(300_000);
  await openApp(page);
  await waitForScene(page);
  await texteTresGrand(page);
  const dock = page.locator('footer.dock');

  await openEntry(page, ENTREE_SORTIE);
  expect.soft(await defauts(page, '.jouer-modes > *'), 'les cartes des modes').toEqual([]);

  // Le dernier départ choisi est à l'écran quand on revient aux réglages.
  const carte = cartesDuMenu()[0]!;
  await allerALaCarte(page, carte);
  const departs = dock.getByRole('group', { name: 'Départ' }).getByRole('button');
  await departs.last().tap();
  await dock.getByRole('button', { name: 'Retour', exact: true }).tap();
  await allerALaCarte(page, carte);
  await expect.poll(() => dock.locator('.entree-corps').evaluate((corps) => {
    const choisi = corps.querySelector('.entree-departs [aria-pressed="true"]')!.getBoundingClientRect();
    return Math.round(choisi.bottom - corps.getBoundingClientRect().bottom);
  }), { message: 'le départ choisi est visible' }).toBeLessThanOrEqual(1);

  await backToSections(page);
  await openEntry(page, 'Véhicule');
  await dock.locator('[data-vehicle="van"]').tap();
  await openEntry(page, 'Intérieur');
  await expect(dock.locator('.habitacle-head')).toBeVisible();
  expect.soft(await defauts(page, '.habitacle-head button'), 'les volets de l’intérieur').toEqual([]);

  await backToSections(page);
  await openEntry(page, 'Peinture');
  await dock.getByRole('group', { name: 'Zones' }).locator('.paint-zone').first().tap();
  await dock.getByRole('button', { name: 'Autre couleur' }).tap();
  const fermer = dock.locator('.paint-picker-head button');
  await expect(fermer).toBeVisible();
  const boite = (await fermer.boundingBox())!;
  expect.soft(boite.x + boite.width, '« C’est bon » reste dans l’écran').toBeLessThanOrEqual(740);
  if (process.env.PMB_CAPTURES_SUPERPOSITIONS) await page.screenshot({ path: `${process.env.PMB_CAPTURES_SUPERPOSITIONS}/nuancier.png` });

  await page.goto('./#/photo');
  await expect(page.locator('.photo-bar')).toBeVisible();
  await texteTresGrand(page);
  expect.soft(await defauts(page, '.photo-bar .btn'), 'la barre photo').toEqual([]);

  // Le « ? » d'un panneau défile avec son titre : jamais posé sur ce qui passe dessous.
  await page.goto('./#/reglages');
  await texteTresGrand(page);
  await expect(page.locator('dialog[open] .card-scroll > .tuto-aide-panneau')).toBeVisible();
});
