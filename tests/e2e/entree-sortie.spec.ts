// L'écran « Jouer » (vague X, 21 novembre 2026 ; avant : le menu « Sortie » des vagues U et V) : les modes en
// cartes, puis le lieu, son circuit, la section, les règles du mode et la météo, une étape à la fois, en plein écran
// (2 janvier 2027) ; le fil ramène à une étape passée ; « Retour » et Échap remontent d'UNE étape ; « Jouer » (le bouton du garage) est visible à
// toute profondeur du menu ; « Jouer » (à la météo) est toujours entier, à 48 px au moins, sous le pouce, en
// portrait comme en paysage, en texte grand et très grand, et redit le mode choisi. « Continuer » reprend la
// dernière sortie. Captures de revue (chaque étape, 390 × 844, 844 × 390 et 1366 × 768) : PMB_CAPTURES_ENTREE=1,
// dans captures/vague-x-jouer/.

import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { allerAEtape, attendreRoute, backToSections, cartesDuMenu, choisirMode, DELAI_ROUTE, ENTREE_SORTIE, entreeSortie, etapePrecedente, etapeSortie, openApp, openEntry, pickMap, poserJeu, quick, reloadSaved, waitForScene } from './helpers.ts';

const CAPTURES = Boolean(process.env.PMB_CAPTURES_ENTREE);
const dock = (page: Page) => page.locator('footer.dock');
const sortir = (page: Page) => dock(page).getByRole('button', { name: 'Jouer', exact: true });
const ici = (page: Page) => dock(page).locator('.dock-crumb-here');

async function shot(page: Page, name: string): Promise<void> {
  if (!CAPTURES) return;
  const path = resolve('captures', 'vague-x-jouer', `${name}.png`);
  mkdirSync(dirname(path), { recursive: true });
  // Le temps que la scène du garage se recadre sous le menu.
  await page.waitForTimeout(600);
  await page.screenshot({ path });
}

/** Les lieux du catalogue : un lieu à plusieurs circuits, un lieu à un seul. */
function lieux() {
  const cartes = cartesDuMenu();
  const parLieu = new Map<string, typeof cartes>();
  for (const carte of cartes) parLieu.set(carte.zone, [...(parLieu.get(carte.zone) ?? []), carte]);
  const plusieurs = [...parLieu.values()].find((list) => list.length > 1);
  const seul = [...parLieu.values()].find((list) => list.length === 1);
  if (!plusieurs || !seul) throw new Error('il faut un lieu à plusieurs circuits et un lieu à un seul');
  return { plusieurs, seul };
}

/**
 * « Jouer » est entier à l'écran et dans le menu, rien ne le recouvre (coins et centre), à 48 px au
 * moins, hors de toute rangée qui défile, et sous le pouce (en bas du menu).
 */
async function sortirEntier(page: Page, quoi: string): Promise<void> {
  const bouton = sortir(page);
  await expect(bouton, quoi).toBeVisible();
  const vue = page.viewportSize();
  const box = await bouton.boundingBox();
  const menu = await dock(page).boundingBox();
  if (!vue || !box || !menu) throw new Error(`${quoi} : pas de boîte`);
  expect(box.height, `${quoi} : hauteur`).toBeGreaterThanOrEqual(47.5);
  expect(box.width, `${quoi} : largeur`).toBeGreaterThanOrEqual(47.5);
  expect(box.x, `${quoi} : bord gauche`).toBeGreaterThanOrEqual(-0.5);
  expect(box.y, `${quoi} : bord haut`).toBeGreaterThanOrEqual(-0.5);
  expect(box.x + box.width, `${quoi} : bord droit dans l'écran`).toBeLessThanOrEqual(vue.width + 0.5);
  expect(box.y + box.height, `${quoi} : bord bas dans l'écran`).toBeLessThanOrEqual(vue.height + 0.5);
  expect(box.x, `${quoi} : dans le menu`).toBeGreaterThanOrEqual(menu.x - 0.5);
  expect(box.x + box.width, `${quoi} : dans le menu`).toBeLessThanOrEqual(menu.x + menu.width + 0.5);
  // Sur toute la largeur du menu (moins ses marges), collé en bas : sous le pouce.
  expect(box.width, `${quoi} : toute la largeur du menu`).toBeGreaterThan(menu.width * 0.8);
  expect(menu.y + menu.height - (box.y + box.height), `${quoi} : collé en bas du menu`).toBeLessThan(40);
  // Un panneau qui finit de se refermer peut passer dessus un instant : on relit jusqu'à ce qu'il soit parti.
  const lire = () => bouton.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const points = [
      [rect.left + 3, rect.top + 3],
      [rect.right - 3, rect.top + 3],
      [rect.left + 3, rect.bottom - 3],
      [rect.right - 3, rect.bottom - 3],
      [(rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2],
    ];
    const recouvert = points
      .map(([x, y]) => [x ?? 0, y ?? 0, document.elementFromPoint(x ?? 0, y ?? 0)] as const)
      .filter(([, , top]) => !top || !(top === element || element.contains(top)))
      .map(([x, y, top]) => `${Math.round(x)},${Math.round(y)} : ${top ? `${top.tagName}.${String(top.className)}` : 'rien'}`);
    const rangee = element.closest('.chips, .entree-corps') !== null;
    const label = element.querySelector('span');
    const coupe = label ? label.scrollWidth > label.clientWidth + 1 || label.getBoundingClientRect().right > rect.right + 0.5 : true;
    return { recouvert, rangee, coupe };
  });
  await expect.poll(async () => (await lire()).recouvert, { message: `${quoi} : rien ne le recouvre`, timeout: 5_000 }).toEqual([]);
  const libre = await lire();
  expect(libre.rangee, `${quoi} : jamais dans ce qui défile`).toBe(false);
  expect(libre.coupe, `${quoi} : le mot n'est pas coupé`).toBe(false);
}

/** L'écran « Jouer » couvre tout, sauf l'aide : le garage n'est plus visible ni touchable. */
async function pleinEcran(page: Page): Promise<void> {
  const vue = page.viewportSize()!;
  expect(await dock(page).boundingBox()).toEqual({ x: 0, y: 0, ...vue });
  await expect(quick(page).getByRole('button')).toHaveCount(0);
}

/** Toute commande visible du menu offre 48 px au doigt. */
async function commandesA48(page: Page, quoi: string): Promise<void> {
  const petites = await page.evaluate(() => {
    const out: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>('footer.dock button')) {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) continue;
      if (rect.width < 47.5 || rect.height < 47.5) out.push(`${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 30)} ${Math.round(rect.width)}×${Math.round(rect.height)}`);
    }
    return out;
  });
  expect(petites, `${quoi} : 48 px`).toEqual([]);
}

async function setTextSize(page: Page, size: 'Normal' | 'Grand' | 'Très grand'): Promise<void> {
  await quick(page).getByRole('button', { name: 'Atelier', exact: true }).tap();
  const dialog = page.getByRole('dialog', { name: 'Réglages' });
  await dialog.getByRole('button', { name: 'Texte' }).click();
  await dialog.getByRole('button', { name: new RegExp(`^${size}`) }).click();
  await dialog.getByRole('button', { name: 'Retour à l’atelier' }).click();
  await expect(dialog).toBeHidden();
}

/** Tous les lieux entiers sans défiler, et aucun tracé posé sur le nom de son lieu. */
async function lieuxEntiers(page: Page, quoi: string): Promise<void> {
  const boutons = dock(page).getByRole('group', { name: 'Lieu' }).getByRole('button');
  await expect(boutons.last(), quoi).toBeInViewport({ ratio: 0.99 });
  const couverts = await boutons.evaluateAll((all) => all.filter((bouton) => {
    const trace = bouton.querySelector('.picto-carte')?.getBoundingClientRect();
    const nom = document.createRange();
    nom.selectNodeContents(bouton.querySelector('.parcours-texte b')!);
    return trace && [...nom.getClientRects()].some((r) => r.left < trace.right && r.right > trace.left && r.top < trace.bottom && r.bottom > trace.top);
  }).map((bouton) => bouton.textContent));
  expect(couverts, `${quoi} : tracé sur le nom`).toEqual([]);
}

const mode = (page: Page, id: string) => dock(page).getByRole('group', { name: 'Mode' }).locator(`[data-mode="${id}"]`);

test.describe('écran Jouer', () => {
  test.setTimeout(240_000);

  test('portrait : les modes en cartes, une étape à la fois, le titre, « Retour » d’une étape, « Jouer » entier et qui redit le mode', { tag: '@essentiel' }, async ({ page }) => {
    const { plusieurs, seul } = lieux();
    const multi = plusieurs[plusieurs.length - 1]!;
    await openApp(page);
    await waitForScene(page);
    await poserJeu(page);
    await waitForScene(page);
    await openEntry(page, ENTREE_SORTIE);
    const entree = entreeSortie(page);

    // 1. Les modes, seuls : une carte chacun, pas de « Continuer » sur une sauvegarde neuve.
    await expect(entree).toHaveAttribute('data-etape', 'mode');
    await expect(ici(page)).toHaveText('Choisis ta course');
    await pleinEcran(page);
    await expect(dock(page).getByRole('group', { name: 'Mode' }).locator('[data-mode]')).toHaveCount(7);
    for (const id of ['carriere', 'course', 'chrono', 'duel', 'drift', 'rodeo', 'balade']) await expect(mode(page, id)).toBeVisible();
    await expect(mode(page, 'continuer')).toHaveCount(0);
    await expect(dock(page).getByRole('group', { name: 'Lieu' })).toHaveCount(0);
    await expect(sortir(page)).toHaveCount(0);
    await commandesA48(page, 'modes');
    await shot(page, 'portrait-1-modes');

    // Carrière : son panneau (la fiche du prochain rendez-vous), et « Retour » ramène aux modes.
    await mode(page, 'carriere').tap();
    await expect(entree).toHaveAttribute('data-etape', 'carriere');
    await expect(ici(page)).toHaveText('Carrière');
    await expect(dock(page).getByRole('group', { name: 'Mode' })).toHaveCount(0);
    await shot(page, 'portrait-1b-carriere');
    await etapePrecedente(page);
    await expect(entree).toHaveAttribute('data-etape', 'mode');

    // 2. Le lieu : les lieux seulement.
    await mode(page, 'chrono').tap();
    await expect(entree).toHaveAttribute('data-etape', 'zone');
    await expect(ici(page)).toHaveText('Choisis ton lieu');
    await expect(dock(page).getByRole('group', { name: 'Mode' })).toHaveCount(0);
    const lieuxDuMenu = dock(page).getByRole('group', { name: 'Lieu' });
    await expect(lieuxDuMenu.getByRole('button')).toHaveCount(new Set(cartesDuMenu().map((carte) => carte.zone)).size);
    await expect(entree.locator('.entree-rappel')).toContainText('Contre la montre');
    await lieuxEntiers(page, 'portrait');
    await commandesA48(page, 'lieu');
    await shot(page, 'portrait-2-lieu');

    // 3. Le circuit d'un lieu qui en a plusieurs : ses circuits, et seulement eux ; plus de lieux.
    await lieuxDuMenu.locator(`[data-zone="${multi.zone}"]`).tap();
    await expect(entree).toHaveAttribute('data-etape', 'circuit');
    await expect(ici(page)).toHaveText('Choisis ton circuit');
    await expect(dock(page).getByRole('group', { name: 'Lieu' })).toHaveCount(0);
    const circuits = dock(page).getByRole('group', { name: 'Circuit' });
    await expect(circuits.getByRole('button')).toHaveCount(plusieurs.length);
    await expect(circuits.locator('svg.picto-carte')).toHaveCount(plusieurs.length);
    await expect(entree.locator('.entree-rappel')).toContainText(multi.lieu);
    await commandesA48(page, 'circuit');
    await shot(page, 'portrait-3-circuit');

    // « Retour » remonte d'une étape (le lieu), pas aux modes ; on redescend.
    await etapePrecedente(page);
    await expect(entree).toHaveAttribute('data-etape', 'zone');
    await lieuxDuMenu.locator(`[data-zone="${multi.zone}"]`).tap();
    await circuits.locator(`[data-carte="${multi.id}"]`).tap();

    // 4. La section : chaque morceau de route, son tracé et sa longueur ; un appui passe à la suite.
    await expect(entree).toHaveAttribute('data-etape', 'section');
    await expect(ici(page)).toHaveText('Choisis ta section');
    await expect(dock(page).getByRole('group', { name: 'Circuit' })).toHaveCount(0);
    await expect(sortir(page)).toHaveCount(0);
    const sections = dock(page).getByRole('group', { name: 'Section' }).getByRole('button');
    await expect(sections.nth(1)).toBeVisible({ timeout: 30_000 });
    await expect(sections.locator('svg')).toHaveCount(await sections.count());
    await expect(sections.nth(1)).toContainText('km');
    const nomSection = ((await sections.nth(1).locator('b').textContent()) ?? '').trim();
    await commandesA48(page, 'section');
    await shot(page, 'portrait-4-section');
    await sections.nth(1).tap();

    // 5. La météo et le moment, le résumé de la course, « Jouer » qui redit le mode et ce qu'il rapporte.
    await allerAEtape(page, 'meteo');
    await expect(ici(page)).toHaveText('Choisis la météo');
    await expect(entree.locator('.entree-rappel')).toContainText(`${multi.lieu} › ${multi.circuit} › ${nomSection}`);
    await expect(entree.locator('.plan-depart')).toContainText('km');
    for (const nom of ['Météo', 'Moment']) await expect(dock(page).getByRole('group', { name: nom }).getByRole('button')).toHaveCount(3);
    await expect(dock(page).locator(`.drive-credits[data-credits="${multi.id}"]`)).toContainText('Licence');
    await expect(sortir(page)).toContainText('Contre la montre, 1 tour');
    await expect(sortir(page)).toContainText('dollars');
    await sortirEntier(page, 'portrait');
    await commandesA48(page, 'météo');
    await shot(page, 'portrait-5-meteo');

    // Le fil : revenir à la section d'un appui la montre pressée ; une étape à venir ne se touche pas.
    await entree.locator('[data-pas="section"]').tap();
    await expect(entree).toHaveAttribute('data-etape', 'section');
    await expect(sections.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(entree.locator('[data-pas="meteo"]')).toBeDisabled();
    await entree.locator('[data-pas="mode"]').tap();
    await expect(entree).toHaveAttribute('data-etape', 'mode');

    // Les règles suivent le mode : l'étape des pilotes en duel seulement ; un lieu à un seul circuit saute l'étape du circuit.
    for (const [id, dit] of [
      ['balade', 'sans gain'],
      ['drift', 'Drift'],
      ['duel', 'Duel'],
    ] as const) {
      await choisirMode(page, id);
      await dock(page).getByRole('group', { name: 'Lieu' }).locator(`[data-zone="${seul[0]!.zone}"]`).tap();
      await expect(entree).toHaveAttribute('data-etape', 'section');
      await expect(entree.locator('[data-pas="regles"]')).toHaveCount(id === 'duel' ? 1 : 0);
      if (id === 'duel') {
        await allerAEtape(page, 'regles');
        await expect(ici(page)).toHaveText('Choisis ton adversaire');
        await expect(dock(page).getByRole('group', { name: 'Adversaire' })).toBeVisible();
        await commandesA48(page, 'pilotes');
      }
      await allerAEtape(page, 'meteo');
      await expect(sortir(page)).toContainText(dit);
      await sortirEntier(page, `portrait ${id}`);
    }

    // « Retour » remonte une étape à la fois.
    for (const etape of ['regles', 'section', 'zone']) {
      await etapePrecedente(page);
      await expect(entree).toHaveAttribute('data-etape', etape);
    }

    // Échap remonte d'une étape, comme « Retour ».
    await page.keyboard.press('Escape');
    await expect(entree).toHaveAttribute('data-etape', 'mode');

    // « Continuer » : la dernière sortie, un appui, droit à la météo ; « Retour » remonte étape par étape.
    await pickMap(page, cartesDuMenu().findIndex((carte) => carte.id === multi.id));
    await backToSections(page);
    await openEntry(page, ENTREE_SORTIE);
    await expect(entree).toHaveAttribute('data-etape', 'mode');
    await expect(mode(page, 'continuer')).toContainText(`${multi.lieu} › ${multi.circuit}`);
    await shot(page, 'portrait-6-continuer');
    await mode(page, 'continuer').tap();
    await expect(entree).toHaveAttribute('data-etape', 'meteo');
    await expect(dock(page).locator(`.drive-credits[data-credits="${multi.id}"]`)).toBeAttached();
    await entree.locator('[data-pas="section"]').tap();
    await etapePrecedente(page);
    await expect(entree).toHaveAttribute('data-etape', 'circuit');
    await etapePrecedente(page);
    await expect(entree).toHaveAttribute('data-etape', 'zone');
  });

  test('« Jouer » est visible à toute profondeur du menu, le bouton rond de la carrière n’existe plus, Garage n’a plus « Sortie »', { tag: '@essentiel' }, async ({ page }) => {
    await openApp(page);
    await waitForScene(page);
    await expect(page.getByRole('button', { name: /^Carrière : prochain rendez-vous/ })).toHaveCount(0);
    await expect(quick(page).getByRole('button')).not.toHaveCount(0);
    const jouer = dock(page).getByRole('button', { name: 'Jouer', exact: true });
    // Aux sections, dans une section, dans un contenu, dans un sous-niveau (Peinture : une zone), menu fermé.
    await expect(jouer).toBeVisible();
    await openEntry(page, 'Peinture');
    await expect(jouer).toBeVisible();
    await dock(page).locator('.dock-tab[data-onglet="peinture"] button').first().tap();
    await expect(jouer).toBeVisible();
    const box = await jouer.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(47.5);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(47.5);
    // Il ne recouvre ni « Retour » ni la croix.
    for (const nom of ['Retour', 'Fermer le menu']) {
      const autre = await dock(page).getByRole('button', { name: nom, exact: true }).boundingBox();
      if (!box || !autre) throw new Error(`${nom} : pas de boîte`);
      expect(box.x + box.width <= autre.x + 0.5 || autre.x + autre.width <= box.x + 0.5 || box.y + box.height <= autre.y + 0.5 || autre.y + autre.height <= box.y + 0.5, `Jouer recouvre ${nom}`).toBe(true);
    }
    await jouer.tap();
    await expect(entreeSortie(page)).toHaveAttribute('data-etape', 'mode');
    await expect(dock(page).getByRole('button', { name: 'Jouer', exact: true })).toHaveCount(0);
    await shot(page, 'portrait-0-jouer-depuis-peinture');
    // L'ambiance, droit à son contenu.
    await backToSections(page);
    await dock(page).getByRole('navigation', { name: 'Onglets de l’atelier' }).getByRole('button', { name: 'Ambiance', exact: true }).tap();
    await expect(dock(page).locator('.dock-tab[data-onglet="ambiance"]')).toBeVisible();
    await expect(dock(page).locator('.drive-entry')).toHaveCount(0);
    await expect(dock(page).getByRole('button', { name: 'Jouer', exact: true })).toBeVisible();
    await shot(page, 'portrait-0-garage-sans-bouton-rond');
    // Menu fermé : « Jouer » reste à côté de « Personnaliser ».
    await dock(page).getByRole('button', { name: 'Fermer le menu' }).tap();
    await expect(dock(page).getByRole('button', { name: 'Personnaliser' })).toBeVisible();
    await expect(dock(page).getByRole('button', { name: 'Jouer', exact: true })).toBeVisible();
  });

  test('une première course libre : sept appuis au plus, et la grille tout de suite (plus d’aperçu)', { tag: '@essentiel' }, async ({ page }) => {
    test.setTimeout(360_000);
    const carte = cartesDuMenu()[0]!;
    const plusieurs = cartesDuMenu().filter((autre) => autre.zone === carte.zone).length > 1;
    await openApp(page);
    await waitForScene(page);
    let appuis = 0;
    await dock(page).getByRole('button', { name: 'Jouer', exact: true }).tap();
    appuis += 1;
    await mode(page, 'chrono').tap();
    appuis += 1;
    await dock(page).getByRole('group', { name: 'Lieu' }).locator(`[data-zone="${carte.zone}"]`).tap();
    appuis += 1;
    if (plusieurs) {
      await dock(page).getByRole('group', { name: 'Circuit' }).locator(`[data-carte="${carte.id}"]`).tap();
      appuis += 1;
    }
    // La section, puis le nombre de tours si elle se court en boucle.
    while ((await etapeSortie(page)) !== 'meteo') {
      const ici = await etapeSortie(page);
      await entreeSortie(page).locator('.section-carte[aria-pressed="true"], .drive-formats [aria-pressed="true"]').tap();
      await expect(entreeSortie(page)).not.toHaveAttribute('data-etape', ici);
      appuis += 1;
    }
    await sortir(page).tap();
    appuis += 1;
    test.info().annotations.push({ type: 'appuis', description: `${appuis} appuis avant les feux (le rapport en comptait jusqu'à 7)` });
    expect(appuis).toBeLessThanOrEqual(7);
    await attendreRoute(page);
    // Pas d'aperçu : la conduite est déjà à la main, aux feux.
    await expect(page.locator('.drive-invite')).toHaveCount(0);
    await expect(page.locator('.drive-mid')).toHaveAttribute('data-conduite', 'main');
    await expect(page.locator('.drive-stage')).toHaveAttribute('data-depart', /^(attente|feux|parti)$/, { timeout: DELAI_ROUTE });
  });

  test('l’aperçu reste en balade, et seulement là', async ({ page }) => {
    test.setTimeout(360_000);
    await openApp(page);
    await waitForScene(page);
    await openEntry(page, ENTREE_SORTIE);
    await pickMap(page, 0, 'balade');
    await sortir(page).tap();
    await expect(page.locator('.drive-invite')).toHaveText('Touche l’écran pour commencer', { timeout: DELAI_ROUTE });
    await expect(page.locator('.drive-mid')).toHaveAttribute('data-conduite', 'auto');
  });

  test('« Entrée » lance depuis la météo', async ({ page }) => {
    test.setTimeout(360_000);
    await openApp(page);
    await waitForScene(page);
    await openEntry(page, ENTREE_SORTIE);
    await pickMap(page);
    await page.keyboard.press('Enter');
    await expect(page.locator('.drive-stage')).toBeVisible({ timeout: DELAI_ROUTE });
  });

  test('la dernière sortie est gardée : « Continuer » la reprend', async ({ page }) => {
    const cartes = cartesDuMenu();
    const derniere = cartes[cartes.length - 1]!;
    await openApp(page);
    await waitForScene(page);
    await page.evaluate(
      (value) =>
        new Promise<void>((done, fail) => {
          const open = indexedDB.open('pimpmybichon');
          open.onupgradeneeded = () => open.result.createObjectStore('kv');
          open.onerror = () => fail(open.error);
          open.onsuccess = () => {
            const transaction = open.result.transaction('kv', 'readwrite');
            transaction.objectStore('kv').put(JSON.stringify({ state: value, version: 3 }), 'pmb-sortie');
            transaction.oncomplete = () => done();
            transaction.onerror = () => fail(transaction.error);
          };
        }),
      { weather: 'sec', format: 'balade', derniere: { map: derniere.id, start: null } },
    );
    await reloadSaved(page);
    await waitForScene(page);
    await openEntry(page, ENTREE_SORTIE);
    // L'écran s'ouvre sur les modes ; « Continuer » y mène d'un appui.
    await expect(entreeSortie(page)).toHaveAttribute('data-etape', 'mode');
    await mode(page, 'continuer').tap();
    await expect(entreeSortie(page)).toHaveAttribute('data-etape', 'meteo');
    await expect(dock(page).locator(`.drive-credits[data-credits="${derniere.id}"]`)).toBeAttached();
    // Un choix fait exprès en version 2 (la balade) est respecté.
    await expect(sortir(page)).toContainText('Balade');
  });

  test.describe('route longue à lire', () => {
    test.use({ serviceWorkers: 'block' });

    test('les choix attendent la route et arrivent ensemble : rien ne bouge sous le doigt', async ({ page }) => {
      let servir = (): void => {};
      const lue = new Promise<void>((ok) => {
        servir = ok;
      });
      await page.route(`**/assets/maps/${cartesDuMenu()[0]!.id}/route.json`, async (route) => {
        await lue;
        await route.continue();
      });
      await openApp(page);
      await openEntry(page, ENTREE_SORTIE);
      const carte = cartesDuMenu()[0]!;
      await choisirMode(page, 'chrono');
      await dock(page).getByRole('group', { name: 'Lieu' }).locator(`[data-zone="${carte.zone}"]`).tap();
      if ((await etapeSortie(page)) === 'circuit') await dock(page).locator(`[data-carte="${carte.id}"]`).tap();
      await expect(entreeSortie(page)).toHaveAttribute('data-etape', 'section');
      await expect(dock(page).locator('.plan-attente')).toHaveText('Le circuit arrive…');
      await expect(dock(page).locator('.section-carte')).toHaveCount(0);
      servir();
      await expect(dock(page).locator('.section-carte svg').first()).toBeVisible();
      await expect(dock(page).locator('.plan-attente')).toHaveCount(0);
    });
  });

  test.describe('dix sections sur une carte', () => {
    // La route servie par le parcours doit passer par le réseau de la page, pas par le service worker.
    test.use({ serviceWorkers: 'block' });

    test('chaque nom entier, à 48 px, en portrait comme en paysage ; « Jouer » entier dessous', async ({ page }) => {
      const cartes = cartesDuMenu();
      // Les dix noms les plus longs du catalogue, avec leurs vraies longueurs de course.
      const depart = (file: string) => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { starts: { label: string }[] }).starts.map((start) => start.label) : []);
      const noms = cartes.flatMap((carte) => depart(resolve('public', 'assets', 'maps', carte.id, 'route.json'))).sort((a, b) => b.length - a.length).slice(0, 10);
      expect(noms).toHaveLength(10);
      await page.route(`**/assets/maps/${cartes[0]!.id}/route.json`, async (route) => {
        const response = await route.fetch();
        const json = (await response.json()) as { length: number; starts: object[] };
        json.starts = noms.map((label, i) => ({ id: `d${i}`, label, at: i * 40, ...(i % 2 ? { arrivee: i * 40 + 1000 + i * 90 } : {}) }));
        await route.fulfill({ response, json });
      });
      await openApp(page);
      await waitForScene(page);
      await openEntry(page, ENTREE_SORTIE);
      await pickMap(page);
      const sections = dock(page).getByRole('group', { name: 'Section' }).getByRole('button');
      for (const vue of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
        const nom = `dix-sections-${vue.width}x${vue.height}`;
        await page.setViewportSize(vue);
        await allerAEtape(page, 'section');
        await expect(sections).toHaveCount(10);
        await shot(page, `${nom}-haut`);
        for (const bouton of await sections.all()) {
          await bouton.scrollIntoViewIfNeeded();
          const quoi = `${nom} ${(await bouton.textContent()) ?? ''}`;
          expect((await bouton.boundingBox())?.height ?? 0, quoi).toBeGreaterThanOrEqual(47.5);
          const coupes = await bouton.evaluate((el) => [...el.querySelectorAll('b, small')].filter((t) => t.scrollWidth > t.clientWidth + 1).length + Number(el.scrollHeight > el.clientHeight + 1));
          expect(coupes, `${quoi} : nom et distance entiers`).toBe(0);
        }
        await shot(page, `${nom}-bas`);
        await sections.last().tap();
        await allerAEtape(page, 'meteo');
        await expect(dock(page).locator('.plan-depart')).toContainText('1,8 km');
        await sortirEntier(page, nom);
      }
    });
  });

  for (const vue of [
    { width: 844, height: 390 },
    { width: 915, height: 412 },
  ]) {
    test.describe(`paysage ${vue.width} × ${vue.height}`, () => {
      test.use({ viewport: vue });

      test('chaque étape seule à l’écran ; « Jouer » entier en texte normal, grand et très grand', { tag: '@essentiel' }, async ({ page }) => {
        test.setTimeout(360_000);
        const { plusieurs } = lieux();
        const multi = plusieurs[plusieurs.length - 1]!;
        const nom = `paysage-${vue.width}`;
        await openApp(page);
        await waitForScene(page);
        await openEntry(page, ENTREE_SORTIE);
        const entree = entreeSortie(page);
        await expect(entree).toHaveAttribute('data-etape', 'mode');
        await commandesA48(page, `${nom} modes`);
        if (vue.width === 844) await shot(page, `${nom}-1-modes`);
        await mode(page, 'chrono').tap();
        await expect(entree).toHaveAttribute('data-etape', 'zone');
        await commandesA48(page, `${nom} lieu`);
        await lieuxEntiers(page, nom);
        if (vue.width === 844) await shot(page, `${nom}-2-lieu`);
        await dock(page).getByRole('group', { name: 'Lieu' }).locator(`[data-zone="${multi.zone}"]`).tap();
        await expect(entree).toHaveAttribute('data-etape', 'circuit');
        await expect(dock(page).getByRole('group', { name: 'Lieu' })).toHaveCount(0);
        if (vue.width === 844) await shot(page, `${nom}-3-circuit`);
        await dock(page).getByRole('group', { name: 'Circuit' }).locator(`[data-carte="${multi.id}"]`).tap();
        await expect(entree).toHaveAttribute('data-etape', 'section');
        await expect(dock(page).getByRole('group', { name: 'Section' }).getByRole('button').first()).toBeVisible({ timeout: 30_000 });
        await commandesA48(page, `${nom} section`);
        await shot(page, `${nom}-4-section`);
        await allerAEtape(page, 'meteo');
        await sortirEntier(page, `${nom} texte normal`);
        await commandesA48(page, `${nom} météo`);
        await shot(page, `${nom}-5-meteo`);
        for (const size of ['Grand', 'Très grand'] as const) {
          await backToSections(page);
          await setTextSize(page, size);
          await openEntry(page, ENTREE_SORTIE);
          await mode(page, 'continuer').tap();
          await expect(entree).toHaveAttribute('data-etape', 'meteo');
          await sortirEntier(page, `${nom} texte ${size}`);
          await expect(sortir(page)).toContainText('Contre la montre, 1 tour');
          if (size === 'Très grand') await shot(page, `${nom}-6-meteo-tres-grand`);
        }
      });
    });
  }

  test('portrait, texte très grand : « Jouer » entier à la météo', async ({ page }) => {
    await openApp(page);
    await waitForScene(page);
    await setTextSize(page, 'Très grand');
    await openEntry(page, ENTREE_SORTIE);
    await pickMap(page);
    await sortirEntier(page, 'portrait très grand');
    await commandesA48(page, 'portrait très grand');
    await shot(page, 'portrait-7-meteo-tres-grand');
  });
});
