// L'histoire de la carrière (demande du 25 décembre 2026 ; src/ui/histoire/) :
// - l'intro, à la première ouverture de la carrière : elle se passe dès sa première image, laisse la place à
//   l'ouverture de la saison, ne revient pas après un rechargement, et se revoit à la demande ;
// - sur la fiche, le mot d'avant ; à l'écran de fin, le mot d'après et la lettre gagnée au premier passage réussi, une
//   phrase pour un échec ; la saison bouclée ramène au panneau, qui joue sa fin puis l'ouverture de la suivante ;
// - « moins de mouvement » : six tableaux fixes, avancés à la main.
// Comme tests/e2e/carriere.spec.ts, une course est raccourcie en servant la route avec le départ rapproché du bout.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { attendreSurLaRoute, commencerCourse, DELAI_ROUTE, ENTREE_SORTIE, HISTOIRE_VUE, HORS_CI, openApp, openEntry, poserJeu, reglerSortie, reloadSaved, waitForScene } from './helpers.ts';

interface Mot {
  texte: string;
}
const lire = <T>(fichier: string) => JSON.parse(readFileSync(resolve('public/assets/carriere', fichier), 'utf8')) as T;
const SAISONS = lire<{ saisons: { id: string; rendezVous: { id: string; carte: string; depart: string; format: string; objectif: string; meteo: string; contraintes?: string[] }[] }[] }>('carriere.json').saisons;
const HISTOIRE = lire<{ intro: Mot[]; saisons: Record<string, { ouverture: Mot[]; fin: Mot[] }>; rendezVous: Record<string, { avant: Mot; apres: Mot }>; rates: Mot[] }>('histoire.json');
const [S1, S2] = SAISONS as [(typeof SAISONS)[number], (typeof SAISONS)[number]];
const LETTRES = [...'PIMPMYBICHON'];

const intro = (page: Page) => page.getByRole('dialog', { name: 'L’intro de la carrière' });
const ouverture = (page: Page) => page.getByRole('dialog', { name: 'Ouverture de la saison' });
const finDeSaison = (page: Page) => page.getByRole('dialog', { name: 'Fin de la saison' });
const scenes = (page: Page) => page.locator('dialog.scene');
const panneau = (page: Page) => page.locator('footer.dock').getByRole('region', { name: 'Carrière', exact: true });
const passer = (page: Page) => scenes(page).getByRole('button', { name: 'Passer' });

async function ouvrirCarriere(page: Page): Promise<void> {
  await openEntry(page, ENTREE_SORTIE);
  const carte = page.locator('footer.dock').getByRole('group', { name: 'Mode' }).locator('[data-mode="carriere"]');
  await carte.scrollIntoViewIfNeeded();
  await carte.tap();
}

/** Les `n` premiers rendez-vous de la première saison réussis, l'histoire vue comme `histoire` le dit. */
async function poser(page: Page, n: number, histoire: Record<string, true> = HISTOIRE_VUE): Promise<void> {
  const resultats = Object.fromEntries(S1.rendezVous.slice(0, n).map((r) => [r.id, { reussi: true, essais: 1, meilleurTemps: 60, medaille: null }]));
  await poserJeu(page, { solde: 500, articles: {}, hautsFaits: {}, cumuls: {}, carriere: { resultats }, histoire });
  await waitForScene(page);
}

/** Sert la route du rendez-vous avec son départ posé `reste` m avant son arrivée. */
async function departPresDuBout(page: Page, rdv: (typeof S1.rendezVous)[number], reste = 120): Promise<void> {
  await page.route(`**/assets/maps/${rdv.carte}/route.json`, async (route) => {
    const response = await route.fetch();
    const json = (await response.json()) as { length: number; starts: { id: string; at: number; arrivee?: number }[] };
    const depart = json.starts.find((start) => start.id === rdv.depart);
    if (!depart) throw new Error(`départ « ${rdv.depart} » introuvable`);
    depart.at = (depart.arrivee ?? json.length) - reste;
    await route.fulfill({ response, json });
  });
}

/** Court jusqu'à l'écran de fin ; `perdu` : reste sur la ligne jusqu'à ce que le rival ait passé l'arrivée. */
async function rouler(page: Page, perdu = false): Promise<void> {
  await expect(page.locator('.drive-stage')).toHaveAttribute('data-sortie', 'prete', { timeout: DELAI_ROUTE });
  await reglerSortie(page, 'Conduite assistée', 'Oui');
  await commencerCourse(page, { parti: true });
  if (perdu) {
    const echec = page.locator('.drive-echec');
    await attendreSurLaRoute(page, 'rival arrivé', () => echec.isVisible(), (vu) => vu, { secondes: 60, horloge: 300_000, intervalle: 300 });
  }
  const box = await page.locator('.drive-mid').boundingBox();
  if (!box) throw new Error('zone des gestes introuvable');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.6);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.6 - 70, { steps: 4 });
  const fin = page.locator('.fin-course');
  await attendreSurLaRoute(page, 'écran de fin', () => fin.isVisible(), (vu) => vu, { secondes: 60, horloge: 480_000, intervalle: 500 });
  await page.mouse.up();
}

test.describe('l’histoire de la carrière', () => {
  test.use({ serviceWorkers: 'block' });

  test('l’intro se joue une fois, se passe, laisse l’ouverture, ne revient pas, et se revoit', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // La configuration des parcours demande « moins de mouvement ».
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openApp(page);
    await waitForScene(page);
    await ouvrirCarriere(page);

    // Dès la première image : « Passer », en haut à droite, 48 px, et le premier texte.
    await expect(intro(page)).toBeVisible();
    await expect(intro(page)).toContainText(HISTOIRE.intro[0]!.texte);
    const boite = (await passer(page).boundingBox())!;
    expect(boite.height).toBeGreaterThanOrEqual(48);
    expect(boite.x + boite.width).toBeGreaterThan(330);
    expect(boite.y).toBeLessThan(60);
    // Elle avance seule.
    await expect(intro(page)).toContainText(HISTOIRE.intro[1]!.texte, { timeout: 15_000 });
    // Le rideau de fer s'entend en montant (témoin de src/ui/jeu/AnnoncesJeu.tsx).
    await expect(page.locator('.notif-garage')).toHaveAttribute('data-son-dernier', 'rideau');
    await passer(page).tap();

    // L'ouverture de la saison : « Suivant », un appui n'importe où, la flèche droite ; puis le panneau.
    const tableaux = HISTOIRE.saisons[S1.id]!.ouverture;
    await expect(ouverture(page)).toContainText(tableaux[0]!.texte);
    await expect(ouverture(page).locator('.tuto-points li')).toHaveCount(tableaux.length);
    await page.waitForTimeout(500);
    await ouverture(page).getByRole('button', { name: 'Suivant' }).tap();
    await expect(ouverture(page)).toContainText(tableaux[1]!.texte);
    if (tableaux.length > 2) {
      await page.touchscreen.tap(120, 200);
      await expect(ouverture(page)).toContainText(tableaux[2]!.texte);
    }
    for (let i = 3; i < tableaux.length; i += 1) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(scenes(page)).toHaveCount(0);

    // Le panneau : l'enseigne, une lettre par rendez-vous, et le mot d'avant.
    await expect(panneau(page).locator('[data-enseigne] li')).toHaveCount(LETTRES.length);
    await expect(panneau(page).locator('.carriere-fiche .bulle')).toContainText(HISTOIRE.rendezVous[S1.rendezVous[0]!.id]!.avant.texte);

    // Vues : ni l'une ni l'autre ne revient après un rechargement.
    await reloadSaved(page);
    await waitForScene(page);
    await ouvrirCarriere(page);
    await expect(panneau(page)).toBeVisible();
    await expect(scenes(page)).toHaveCount(0);

    // À la demande ; Échap la passe, et rien ne s'enchaîne.
    const revoir = panneau(page).getByRole('button', { name: 'Revoir l’intro' });
    await revoir.scrollIntoViewIfNeeded();
    await revoir.tap();
    await expect(intro(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(scenes(page)).toHaveCount(0);
    await expect(panneau(page)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('« moins de mouvement » : six tableaux fixes, avancés à la main', async ({ page }) => {
    test.setTimeout(180_000);
    await openApp(page);
    await waitForScene(page);
    await ouvrirCarriere(page);
    for (const [i, { texte }] of HISTOIRE.intro.entries()) {
      await expect(intro(page)).toContainText(texte);
      await page.waitForTimeout(i === 0 ? 4000 : 0);
      await expect(intro(page)).toContainText(texte);
      await intro(page).getByRole('button', { name: i === HISTOIRE.intro.length - 1 ? 'C’est parti' : 'Suivant' }).tap();
    }
    await expect(ouverture(page)).toBeVisible();
  });

  test('après un succès : le mot de la bande et la lettre gagnée ; au retour, elle est allumée', async ({ page }) => {
    test.skip(...HORS_CI);
    test.setTimeout(600_000);
    const rdv = S1.rendezVous[0]!;
    await departPresDuBout(page, rdv);
    await openApp(page);
    await waitForScene(page);
    await poser(page, 0);
    await ouvrirCarriere(page);
    await expect(panneau(page).locator('.carriere-fiche .bulle')).toContainText(HISTOIRE.rendezVous[rdv.id]!.avant.texte);
    await panneau(page).getByRole('button', { name: 'Jouer', exact: true }).tap();
    // Rien ne parle pendant la course.
    await expect(page.locator('.drive-stage .bulle')).toHaveCount(0);
    await rouler(page);

    const fin = page.locator('.fin-course');
    await expect(fin.locator('.fin-histoire .bulle')).toContainText(HISTOIRE.rendezVous[rdv.id]!.apres.texte);
    await expect(fin.getByRole('img', { name: `Lettre gagnée : ${LETTRES[0]}` })).toBeVisible();
    await fin.getByRole('button', { name: /^Rentrer au garage/ }).tap();
    const question = page.getByRole('dialog', { name: 'Rentrer au garage ?' });
    await expect(question.or(page.getByRole('heading', { level: 1, name: 'PimpMyBichon' }))).toBeVisible();
    if (await question.isVisible()) await question.getByRole('button', { name: 'Rentrer', exact: true }).tap();
    await ouvrirCarriere(page);
    await expect(panneau(page).locator('[data-enseigne] li[data-etat="reussi"]')).toHaveCount(1);
    await expect(scenes(page)).toHaveCount(0);
  });

  test('la saison bouclée joue sa fin, puis l’ouverture de la suivante, une seule fois ; les deux se revoient', async ({ page }) => {
    test.setTimeout(240_000);
    await openApp(page);
    await waitForScene(page);
    await poser(page, S1.rendezVous.length, { intro: true, [`ouverture:${S1.id}`]: true });
    await ouvrirCarriere(page);
    await expect(finDeSaison(page)).toContainText(HISTOIRE.saisons[S1.id]!.fin[0]!.texte, { timeout: 60_000 });
    await passer(page).tap();
    await expect(ouverture(page)).toContainText(HISTOIRE.saisons[S2.id]!.ouverture[0]!.texte);
    await passer(page).tap();
    await expect(scenes(page)).toHaveCount(0);
    await expect(panneau(page).locator('.carriere-surtitre')).toHaveText(`Saison 2 · 1 sur ${S2.rendezVous.length}`);

    const saisons = panneau(page).getByRole('region', { name: 'Les saisons' });
    await saisons.getByRole('button', { name: /^Les saisons/ }).tap();
    await saisons.getByRole('button', { name: /Saison 1/ }).tap();
    const page1 = page.locator('footer.dock').getByRole('region', { name: 'Carrière, saison 1' });
    for (const [nom, scene] of [['Revoir la fin', finDeSaison(page)], ['Revoir l’ouverture', ouverture(page)]] as const) {
      await page1.getByRole('button', { name: nom }).tap();
      await expect(scene).toBeVisible();
      await passer(page).tap();
      await expect(scenes(page)).toHaveCount(0);
    }
  });

  test('après un échec : une phrase, la même tant que l’écran reste ouvert, pas de lettre', async ({ page }) => {
    test.skip(...HORS_CI);
    test.setTimeout(600_000);
    // Le premier duel de la carrière : le départ est rapproché du bout, on ne part qu'une fois le rival arrivé.
    const saison = SAISONS.find((s) => s.rendezVous.some((r) => r.objectif === 'devant' && r.format === 'tour1'))!;
    const rdv = saison.rendezVous.find((r) => r.objectif === 'devant' && r.format === 'tour1')!;
    const liste = SAISONS.flatMap((s) => s.rendezVous);
    await departPresDuBout(page, rdv);
    await openApp(page);
    await waitForScene(page);
    const resultats = Object.fromEntries(liste.slice(0, liste.indexOf(rdv)).map((r) => [r.id, { reussi: true, essais: 1, meilleurTemps: 60, medaille: 'argent' }]));
    await poserJeu(page, { solde: 500, articles: {}, hautsFaits: {}, cumuls: {}, carriere: { resultats } });
    await waitForScene(page);
    await ouvrirCarriere(page);
    await panneau(page).getByRole('button', { name: 'Jouer', exact: true }).tap();
    await rouler(page, true);
    const mot = page.locator('.fin-histoire');
    const texte = await mot.locator('.bulle-texte, .bulle-narrateur').innerText();
    expect(HISTOIRE.rates.map((r) => r.texte)).toContain(texte);
    await expect(mot).not.toHaveAttribute('data-lettre');
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(mot).toContainText(texte);
  });
});
