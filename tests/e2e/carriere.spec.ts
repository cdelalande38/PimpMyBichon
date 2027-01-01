// Le mode carrière (vague U, 18 novembre 2026 ; src/data/carriere.ts, src/ui/carriere/) :
// - sur l'écran « Jouer », la carte « Carrière » dit le prochain rendez-vous et sa météo (le bouton rond du garage
//   est retiré, vague X) ; un appui ouvre le panneau de la carrière (il vit dans l'écran « Jouer »,
//   Carrière choisie) ; la fiche du premier
//   rendez-vous (zone, départ, météo, moment, format, objectif, prime, conseil) et « Jouer », entier,
//   en portrait comme en paysage ;
// - la sortie imposée : l'écran de route dit le rendez-vous et son objectif, les réglages ne laissent changer
//   ni la météo ni le moment ; la course finie ; l'écran de fin annonce le rendez-vous suivant, la prime
//   est dans les gains ; au garage, le rappel est passé au suivant, et le reste après un rechargement ;
// - l'échec (parcours long, PMB_CARRIERE_ECHEC=1) : un rendez-vous au bronze couru trop lentement, ce qui
//   manquait et de combien, « Retenter » repart aux feux, le rendez-vous reste le courant ;
// - « Course suivante » (lot « fin », retour du 18 novembre 2026) : un seul jeu de boutons en bas de l'écran de
//   fin ; en paysage, le résultat et les boutons à gauche, la suite à droite qui défile seule (aucune moitié
//   vide) ; « Course suivante » recharge la sortie sur le rendez-vous suivant, tout imposé, et Précédent
//   ramène au garage, pas à la course d'avant ;
// - la saison 3 : un duel (la liste, la fiche, le rival passé devant, puis gagné), un drift manqué, points comptés, et un rodéo perdu.
// Une course entière est trop longue en rendu logiciel : comme tests/e2e/courses.spec.ts, le parcours sert
// lui-même la route de la carte avec le départ du rendez-vous posé 120 m avant le bout (données servies au
// seul test ; l'app n'a aucune porte dérobée). La suite des rendez-vous est lue dans le fichier de données.
// Captures de revue à la demande : PMB_CAPTURES_CARRIERE=<dossier> (celles de l'écran de fin, PMB_CAPTURES_FIN=<dossier>).

import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { DRIVE_STAGE_CLASS } from '../../src/drive/contrat.ts';
import { boutonsDeFin, finEnDeuxColonnes, finEnPortrait } from './fin-course.ts';
import { attendreRoute, attendreSurLaRoute, backToSections, commencerCourse, DELAI_ROUTE, HORS_CI, ENTREE_SORTIE, fermerReglages, openApp, openEntry, ouvrirReglages, poserJeu as ecrireJeu, reglerSortie, reloadSaved, rentrerAuGarage, tempsDeRoute, waitForScene } from './helpers.ts';

interface Rdv {
  id: string;
  titre: string;
  carte: string;
  depart: string;
  format: string;
  meteo: string;
  moment: string;
  objectif: string;
  prime: number;
  contraintes?: string[];
  partants?: number;
  vehicule?: string;
  rivaux?: string[];
}

// Vague V : la carrière est une liste de saisons ; ces parcours éprouvent la première (ses numéros, son total).
const SAISONS = (JSON.parse(readFileSync(resolve('public/assets/carriere/carriere.json'), 'utf8')) as { saisons: { id: string; titre: string; rendezVous: Rdv[] }[] }).saisons;
const SUITE = SAISONS[0]!.rendezVous;
const CAPTURES = process.env.PMB_CAPTURES_CARRIERE;
const PAYSAGE = { width: 844, height: 390 } as const;
const PORTRAIT = { width: 390, height: 844 } as const;

const stage = (page: Page) => page.locator(`.${DRIVE_STAGE_CLASS}`);
/** La carte « Carrière » de l'écran « Jouer » : ce que portait le bouton rond du garage (le prochain rendez-vous et sa météo). */
const pastille = (page: Page) => page.locator('footer.dock').getByRole('group', { name: 'Mode' }).locator('[data-mode="carriere"]');
/** Ouvre l'écran « Jouer » (aux modes) et rend la carte « Carrière », visible en entier. */
async function carteCarriere(page: Page): Promise<Locator> {
  await openEntry(page, ENTREE_SORTIE);
  const carte = pastille(page);
  await carte.scrollIntoViewIfNeeded();
  return carte;
}
/** Le texte de la carte « Carrière » dit le prochain rendez-vous ; l'écran « Jouer » se referme ensuite sur les sections. */
async function prochainRendezVous(page: Page, texte: RegExp | string): Promise<void> {
  await expect(await carteCarriere(page)).toContainText(texte);
  await backToSections(page);
}
const compte = (page: Page) => page.getByRole('dialog', { name: 'Ton compte' });
/** Le panneau de la carrière, dans le menu de la sortie (Garage › Sortie › Carrière). */
const menuCarriere = (page: Page) => page.locator('footer.dock').getByRole('region', { name: 'Carrière', exact: true });

async function photo(page: Page, nom: string): Promise<void> {
  if (!CAPTURES) return;
  mkdirSync(CAPTURES, { recursive: true });
  await page.screenshot({ path: resolve(CAPTURES, `${nom}.png`) });
}

/** Écrit la sauvegarde du jeu (l'histoire déjà vue), puis relance l'app qui la relit. */
async function poserJeu(page: Page, etat: Record<string, unknown> = {}): Promise<void> {
  await ecrireJeu(page, etat);
  await waitForScene(page);
}

/** Sert la route de la carte du rendez-vous avec son départ posé `reste` m avant son arrivée (le bout de la route, s'il n'en a pas). */
async function departPresDuBout(page: Page, rdv: Rdv, reste = 120): Promise<void> {
  await page.route(`**/assets/maps/${rdv.carte}/route.json`, async (route) => {
    const response = await route.fetch();
    const json = (await response.json()) as { length: number; starts: { id: string; at: number; arrivee?: number }[] };
    const depart = json.starts.find((start) => start.id === rdv.depart);
    if (depart) depart.at = (depart.arrivee ?? json.length) - reste;
    await route.fulfill({ response, json });
  });
}

/** La commande tient dans l'écran et offre 48 px au doigt. */
async function entiere(page: Page, commande: Locator, nom: string): Promise<void> {
  const boite = await commande.boundingBox();
  const vue = page.viewportSize();
  expect(boite, nom).not.toBeNull();
  if (!boite || !vue) return;
  expect(boite.height, `hauteur de « ${nom} »`).toBeGreaterThanOrEqual(48);
  expect(boite.width, `largeur de « ${nom} »`).toBeGreaterThanOrEqual(48);
  expect(boite.y, `« ${nom} » sous le haut`).toBeGreaterThanOrEqual(0);
  expect(boite.y + boite.height, `« ${nom} » au-dessus du bas`).toBeLessThanOrEqual(vue.height + 0.5);
  expect(boite.x + boite.width, `« ${nom} » dans la largeur`).toBeLessThanOrEqual(vue.width + 0.5);
  // Entière aussi dans les zones qui défilent autour d'elle (rien de rogné), et rien posé dessus.
  const rognee = await commande.evaluate((el) => {
    const r = el.getBoundingClientRect();
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (getComputedStyle(p).overflowY === 'visible') continue;
      const c = p.getBoundingClientRect();
      if (r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5) return `rognée par ${p.className || p.tagName}`;
    }
    for (const y of [r.top + 3, r.bottom - 3]) {
      const dessus = document.elementFromPoint(r.left + r.width / 2, y);
      if (!dessus || !el.contains(dessus)) return `couverte par ${dessus?.className || dessus?.tagName}`;
    }
    return '';
  });
  expect(rognee, nom).toBe('');
}

/** Le manche tenu vers le haut (direction assistée) : la route suit jusqu'au bout ; rend de quoi le lâcher. */
async function tenirLeGaz(page: Page): Promise<() => Promise<void>> {
  const zone = page.locator('.drive-mid');
  const box = await zone.boundingBox();
  if (!box) throw new Error('zone des gestes introuvable');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.6);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.6 - 70, { steps: 4 });
  return () => page.mouse.up();
}

/** « Rentrer au garage préparer le véhicule », puis la confirmation éventuelle. */
async function rentrerPreparer(page: Page): Promise<void> {
  await page.locator('.fin-course-actes').getByRole('button', { name: 'Rentrer au garage préparer le véhicule' }).tap();
  const question = page.getByRole('dialog', { name: 'Rentrer au garage ?' });
  const garage = page.getByRole('heading', { level: 1, name: 'PimpMyBichon' });
  await expect(question.or(garage)).toBeVisible();
  if (await question.isVisible()) await question.getByRole('button', { name: 'Rentrer', exact: true }).tap();
  await expect(stage(page)).toHaveCount(0);
}

test.describe('carrière : des rendez-vous imposés, annoncés à l’avance', () => {
  // La route servie par le parcours doit passer par le réseau de la page, pas par le service worker.
  test.use({ serviceWorkers: 'block' });

  test('premier rendez-vous : panneau, sortie imposée, course finie, annonce du suivant, rappel au garage gardé au rechargement', async ({ page }) => {
    test.skip(...HORS_CI);
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const [premier, second] = SUITE;
    if (!premier || !second) throw new Error('carrière vide');
    await departPresDuBout(page, premier, 60);
    await openApp(page);
    await waitForScene(page);
    await poserJeu(page);

    // Au garage : plus de bouton rond de la carrière ; sur l'écran « Jouer », sa carte dit le prochain rendez-vous.
    await expect(page.getByRole('button', { name: /^Carrière : prochain rendez-vous/ })).toHaveCount(0);
    const carte = await carteCarriere(page);
    await expect(carte).toContainText(`Rendez-vous 1 sur ${SUITE.length} · ${premier.titre}`);
    await expect(carte.locator('.drive-icon')).toHaveCount(1);
    await entiere(page, carte, 'carte Carrière');
    await photo(page, '01-jouer-carte-carriere-portrait');

    // Un appui ouvre la carrière : l'écran « Jouer », à l'étape de la carrière.
    await carte.tap();
    await expect(page.locator('footer.dock .drive-entry')).toHaveAttribute('data-etape', 'carriere');
    const panneau = menuCarriere(page);
    await expect(panneau).toBeVisible();
    const fiche = panneau.locator(`.carriere-fiche[data-rendez-vous="${premier.id}"]`);
    await expect(fiche).toContainText(`Rendez-vous 1 sur ${SUITE.length}`);
    await expect(fiche).toContainText(premier.titre);
    await expect(fiche.locator('.carriere-fiche-depart')).not.toHaveText(/…|indisponible/);
    await expect(fiche).toContainText(premier.meteo === 'sec' ? 'Au sec' : premier.meteo === 'pluie' ? 'Sous la pluie' : 'Sous la neige');
    await expect(fiche).toContainText(premier.moment === 'jour' ? 'De jour' : 'De nuit');
    await expect(fiche).toContainText(premier.format === 'tour1' ? 'Contre la montre, 1 tour' : 'Contre la montre, 3 tours');
    await expect(fiche).toContainText(premier.objectif === 'finir' ? 'Finir la course' : 'Le bronze au moins');
    await expect(fiche).toContainText(`${premier.prime} $`);
    await expect(fiche.locator('.carriere-fiche-conseil')).not.toBeEmpty();
    // Rien à choisir : ni météo, ni moment, ni format.
    await expect(panneau.getByRole('group')).toHaveCount(0);
    const sortir = panneau.getByRole('button', { name: 'Jouer', exact: true });
    await entiere(page, sortir, 'Jouer (portrait)');
    await photo(page, '02-panneau-portrait');

    // Paysage : le menu est une colonne étroite à droite ; « Jouer » y reste entier.
    await page.setViewportSize(PAYSAGE);
    await expect(panneau).toBeVisible();
    await entiere(page, sortir, 'Jouer (paysage)');
    await photo(page, '03-panneau-paysage');
    await page.setViewportSize(PORTRAIT);

    // La sortie, tout imposé.
    await sortir.tap();
    await expect(stage(page)).toHaveAttribute('data-sortie', 'prete', { timeout: DELAI_ROUTE });
    const etiquette = page.locator('.drive-rendez-vous');
    await expect(etiquette).toContainText(`Rendez-vous 1 sur ${SUITE.length}`);
    await expect(etiquette).toContainText(premier.objectif === 'finir' ? 'Objectif : finir' : 'Objectif : bronze');
    const reglages = await ouvrirReglages(page);
    for (const groupe of ['Météo', 'Moment']) {
      const puces = reglages.getByRole('group', { name: groupe }).getByRole('button');
      await expect(puces.first()).toBeDisabled();
      await expect(reglages.getByRole('group', { name: groupe }).locator('[aria-pressed="true"]')).toHaveCount(1);
    }
    await expect(reglages.getByText(`imposé par le rendez-vous 1`)).toBeVisible();
    await fermerReglages(page);
    await reglerSortie(page, 'Conduite assistée', 'Oui');

    // La course, jusqu'à la ligne.
    await commencerCourse(page, { parti: true });
    await expect(page.locator('.drive-chrono')).toHaveAttribute('data-tour', /Tour 1\//);
    const lacher = await tenirLeGaz(page);
    const fin = page.locator('.fin-course');
    await attendreSurLaRoute(page, 'écran de fin', () => fin.isVisible(), (vu) => vu, { secondes: 60, horloge: 480_000, intervalle: 500 });
    await lacher();
    const bloc = fin.locator('.carriere-fin');
    await expect(bloc).toHaveAttribute('data-verdict', 'reussi');
    await expect(bloc.getByRole('heading', { name: 'Rendez-vous 1 réussi' })).toBeVisible();
    await expect(fin.locator('.fin-course-gains')).toContainText('Prime du rendez-vous 1');
    await expect(fin.locator('.fin-course-gains')).toContainText(`+ ${premier.prime} $`);
    await expect(bloc).toContainText('Prochain rendez-vous');
    await expect(bloc.locator(`.carriere-fiche[data-rendez-vous="${second.id}"]`)).toContainText(second.titre);
    // Un seul jeu de boutons : « Course suivante » (qui dit lequel), « Rejouer », « Rentrer au garage préparer le véhicule ».
    await boutonsDeFin(page, [new RegExp(`^Course suivante Rendez-vous 2 · `), 'Rejouer', 'Rentrer au garage préparer le véhicule']);
    await expect(fin.getByRole('button', { name: 'Retenter' })).toHaveCount(0);
    const rentrer = fin.getByRole('button', { name: 'Rentrer au garage préparer le véhicule' });
    await entiere(page, rentrer, 'Rentrer au garage préparer le véhicule');
    await bloc.scrollIntoViewIfNeeded();
    await photo(page, '04-fin-annonce-portrait');
    await page.setViewportSize(PAYSAGE);
    await bloc.scrollIntoViewIfNeeded();
    await photo(page, '05-fin-annonce-paysage');
    await page.setViewportSize(PORTRAIT);

    // Au garage : le rappel est passé au suivant, sans bandeau sur la scène.
    await rentrerPreparer(page);
    await prochainRendezVous(page, `Rendez-vous 2 sur ${SUITE.length} · ${second.titre}`);
    await page.getByRole('button', { name: /Ton solde/ }).tap();
    const rappel = compte(page).locator('.carriere-rappel');
    await expect(rappel).toContainText(`Prochain rendez-vous : 2 sur ${SUITE.length}, ${second.titre}`);
    await photo(page, '06-rappel-jeu-portrait');
    await page.setViewportSize(PAYSAGE);
    await photo(page, '07-rappel-jeu-paysage');
    await page.setViewportSize(PORTRAIT);
    await compte(page).getByRole('button', { name: 'Retour à l’atelier' }).tap();
    await expect(compte(page)).toHaveCount(0);

    // Rechargement : la progression est gardée.
    await reloadSaved(page);
    await waitForScene(page);
    const gardee = await carteCarriere(page);
    await expect(gardee).toContainText(`Rendez-vous 2 sur ${SUITE.length}`);
    await entiere(page, gardee, 'carte Carrière (portrait)');
    await page.setViewportSize(PAYSAGE);
    await (await carteCarriere(page)).scrollIntoViewIfNeeded();
    await entiere(page, pastille(page), 'carte Carrière (paysage)');
    await photo(page, '08-jouer-carte-carriere-paysage');
    expect(errors).toEqual([]);
  });

  test('objectif manqué : ce qui manquait et de combien, « Retenter » repart aux feux, le rendez-vous reste le courant', async ({ page }) => {
    // Il faut rester plus longtemps que le temps du bronze (plus d'une minute et demie de route) : long en
    // rendu logiciel. Hors de la passe courante et de la CI. Le 18 novembre 2026, sur un poste chargé par
    // plusieurs agents, la scène n'a avancé que de 22 s de route en 15 min : à lancer sur une machine calme.
    test.skip(!process.env.PMB_CARRIERE_ECHEC, 'parcours long : PMB_CARRIERE_ECHEC=1 pour le lancer');
    test.setTimeout(1_200_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // Le premier rendez-vous au bronze, au sec, sur une route ouverte (le départ peut se rapprocher du bout).
    const index = SUITE.findIndex((r) => r.objectif === 'bronze' && r.meteo === 'sec' && r.format === 'tour1');
    const rdv = SUITE[index];
    if (!rdv) throw new Error('aucun rendez-vous au bronze, au sec, en un tour');
    const numero = index + 1;
    await departPresDuBout(page, rdv);
    await openApp(page);
    await waitForScene(page);
    const reussis = Object.fromEntries(SUITE.slice(0, index).map((r) => [r.id, { reussi: true, essais: 1, meilleurTemps: 60, medaille: null }]));
    await poserJeu(page, { solde: 500, articles: {}, hautsFaits: {}, cumuls: {}, carriere: { resultats: reussis } });
    await (await carteCarriere(page)).tap();
    await expect(pastille(page)).toHaveCount(0);
    await menuCarriere(page).getByRole('button', { name: 'Jouer', exact: true }).tap();
    await expect(stage(page)).toHaveAttribute('data-sortie', 'prete', { timeout: DELAI_ROUTE });
    const objectif = (await page.locator('.drive-rendez-vous small').textContent()) ?? '';
    const lu = /sous (\d+):(\d\d\.\d)/.exec(objectif);
    expect(lu, objectif).not.toBeNull();
    const seuil = Number(lu?.[1]) * 60 + Number(lu?.[2]);
    await reglerSortie(page, 'Conduite assistée', 'Oui');
    await commencerCourse(page, { parti: true });
    // Arrêté sur la ligne, le temps de dépasser le bronze ; puis jusqu'au bout.
    await attendreSurLaRoute(page, 'temps du bronze dépassé', () => tempsDeRoute(page), (t) => t > seuil + 3, { secondes: seuil + 30, horloge: 900_000, intervalle: 1000 });
    await expect(page.locator('.drive-echec [role="alert"]')).toContainText('Temps dépassé');
    await expect(page.locator('.drive-echec').getByRole('button', { name: 'Retenter' })).toBeVisible();
    const lacher = await tenirLeGaz(page);
    const fin = page.locator('.fin-course');
    await attendreSurLaRoute(page, 'écran de fin', () => fin.isVisible(), (vu) => vu, { secondes: 60, horloge: 480_000, intervalle: 500 });
    await lacher();
    const bloc = fin.locator('.carriere-fin');
    await expect(bloc).toHaveAttribute('data-verdict', 'manque');
    await expect(bloc.getByRole('heading', { name: `Rendez-vous ${numero} manqué` })).toBeVisible();
    await expect(bloc).toContainText(/Il fallait le bronze, sous \d+:\d\d\.\d\. Tu as mis \d+:\d\d\.\d : \d+,\d s de trop\./);
    await expect(fin.locator('.fin-course-gains')).not.toContainText('Prime du rendez-vous');
    await boutonsDeFin(page, ['Retenter', 'Rentrer au garage préparer le véhicule']);
    const retenter = fin.getByRole('button', { name: 'Retenter' });
    await entiere(page, retenter, 'Retenter');
    await photo(page, '09-fin-manque-portrait');
    await finEnPortrait(page, 'manque-390x844');
    await page.setViewportSize(PAYSAGE);
    await finEnDeuxColonnes(page, 'manque-844x390');
    await page.setViewportSize(PORTRAIT);
    // Retenter : mêmes conditions imposées, retour sur la ligne, aux feux.
    await retenter.tap();
    await expect(fin).toHaveCount(0);
    await expect(stage(page)).toHaveAttribute('data-depart', /^(attente|feux)$/, { timeout: DELAI_ROUTE });
    await expect(page.locator('.drive-rendez-vous')).toContainText(`Rendez-vous ${numero} sur ${SUITE.length}`);
    // Rentrer : le rendez-vous reste le courant (rien de perdu).
    await rentrerAuGarage(page);
    await expect(stage(page)).toHaveCount(0);
    await prochainRendezVous(page, `Rendez-vous ${numero} sur ${SUITE.length}`);
    expect(errors).toEqual([]);
  });
  test('« Course suivante » : la sortie se recharge sur le rendez-vous suivant, tout imposé ; Précédent ramène au garage', async ({ page }) => {
    test.skip(...HORS_CI);
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // Un rendez-vous en un tour sur une route ouverte (le départ peut se rapprocher du bout), suivi d'un rendez-vous sur
    // une autre carte, sous une autre météo ou à un autre moment ; la carte suivante la plus courte d'abord.
    const boucle = (carte: string) => (JSON.parse(readFileSync(resolve('public/assets/maps', carte, 'route.json'), 'utf8')) as { loop?: boolean; length: number });
    const candidats = SUITE.map((rdv, i) => ({ rdv, i, suivant: SUITE[i + 1] }))
      .filter((c): c is { rdv: Rdv; i: number; suivant: Rdv } => c.suivant !== undefined && c.rdv.format === 'tour1' && !boucle(c.rdv.carte).loop && c.suivant.carte !== c.rdv.carte && (c.suivant.meteo !== c.rdv.meteo || c.suivant.moment !== c.rdv.moment))
      .sort((a, b) => boucle(a.suivant.carte).length - boucle(b.suivant.carte).length);
    const choisi = candidats[0];
    if (!choisi) throw new Error('aucun rendez-vous suivi d’un autre, sur une autre carte, sous d’autres conditions');
    const { rdv, i, suivant } = choisi;
    await departPresDuBout(page, rdv);
    await openApp(page);
    await waitForScene(page);
    const reussis = Object.fromEntries(SUITE.slice(0, i).map((r) => [r.id, { reussi: true, essais: 1, meilleurTemps: 60, medaille: null }]));
    await poserJeu(page, { solde: 500, articles: {}, hautsFaits: {}, cumuls: {}, carriere: { resultats: reussis } });
    await (await carteCarriere(page)).tap();
    await menuCarriere(page).getByRole('button', { name: 'Jouer', exact: true }).tap();
    await expect(stage(page)).toHaveAttribute('data-carte', rdv.carte);
    await expect(stage(page)).toHaveAttribute('data-sortie', 'prete', { timeout: DELAI_ROUTE });
    await reglerSortie(page, 'Conduite assistée', 'Oui');
    await commencerCourse(page, { parti: true });
    const lacher = await tenirLeGaz(page);
    const fin = page.locator('.fin-course');
    await attendreSurLaRoute(page, 'écran de fin', () => fin.isVisible(), (vu) => vu, { secondes: 60, horloge: 480_000, intervalle: 500 });
    await lacher();
    await expect(fin.locator('.carriere-fin')).toHaveAttribute('data-verdict', 'reussi');

    // Un seul jeu de boutons ; « Course suivante » dit lequel.
    await boutonsDeFin(page, [new RegExp(`^Course suivante Rendez-vous ${i + 2} · `), 'Rejouer', 'Rentrer au garage préparer le véhicule']);
    await finEnPortrait(page, 'reussi-390x844');
    await page.setViewportSize(PAYSAGE);
    await finEnDeuxColonnes(page, 'reussi-844x390');
    // Revue à la demande (chaque taille redessine la scène en rendu logiciel : trop long pour la passe courante) :
    // les autres téléphones, et le texte très grand en paysage, où rien ne doit passer derrière les boutons.
    if (process.env.PMB_CAPTURES_FIN) {
      for (const vue of [{ width: 360, height: 780 }]) {
        await page.setViewportSize(vue);
        await finEnPortrait(page, `reussi-${vue.width}x${vue.height}`);
      }
      for (const vue of [{ width: 915, height: 412 }, { width: 780, height: 360 }]) {
        await page.setViewportSize(vue);
        await finEnDeuxColonnes(page, `reussi-${vue.width}x${vue.height}`);
      }
      const taille = await page.evaluate(() => document.documentElement.dataset.text ?? '');
      await page.evaluate(() => (document.documentElement.dataset.text = 'tres-grand'));
      await page.setViewportSize(PAYSAGE);
      await finEnDeuxColonnes(page, 'reussi-844x390-tres-grand');
      await page.evaluate((t) => (document.documentElement.dataset.text = t), taille);
    }
    await page.setViewportSize(PORTRAIT);

    // « Course suivante » : la sortie se recharge sur la carte du rendez-vous suivant, tout imposé, sans passer par le garage.
    await fin.getByRole('button', { name: /^Course suivante/ }).tap();
    await expect(fin).toHaveCount(0);
    await expect(stage(page)).toHaveAttribute('data-carte', suivant.carte, { timeout: 60_000 });
    await expect(page).toHaveURL(/#\/sortie$/);
    await expect(stage(page)).toHaveAttribute('data-sortie', 'prete', { timeout: DELAI_ROUTE });
    await expect(stage(page)).toHaveAttribute('data-meteo', suivant.meteo);
    // Un rendez-vous est une course : droit sur la grille, sans aperçu (vague X).
    await attendreRoute(page);
    await expect(page.locator('.drive-rendez-vous')).toContainText(`Rendez-vous ${i + 2} sur ${SUITE.length}`);
    const reglages = await ouvrirReglages(page);
    const meteo = { sec: 'Sec', pluie: 'Pluie', neige: 'Neige' }[suivant.meteo] ?? suivant.meteo;
    const moment = suivant.moment === 'jour' ? 'Jour' : 'Nuit';
    for (const [groupe, attendu] of [['Météo', meteo], ['Moment', moment]] as const) {
      await expect(reglages.getByRole('group', { name: groupe }).getByRole('button').first()).toBeDisabled();
      await expect(reglages.getByRole('group', { name: groupe }).locator('[aria-pressed="true"]')).toHaveText(new RegExp(attendu));
    }
    await expect(reglages.getByText(`imposé par le rendez-vous ${i + 2}`)).toBeVisible();
    await fermerReglages(page);

    // Précédent : la question habituelle, puis le garage ; jamais la course d'avant.
    await page.goBack();
    const question = page.getByRole('dialog', { name: 'Rentrer au garage ?' });
    await expect(question).toBeVisible();
    await question.getByRole('button', { name: 'Rentrer', exact: true }).tap();
    await expect(page.getByRole('heading', { level: 1, name: 'PimpMyBichon' })).toBeVisible();
    await expect(stage(page)).toHaveCount(0);
    expect(new URL(page.url()).hash).toBe('');
    await prochainRendezVous(page, `Rendez-vous ${i + 2} sur ${SUITE.length}`);
    expect(errors).toEqual([]);
  });
});

// Vague V, les saisons : une sauvegarde d'avant les saisons (les douze rendez-vous bouclés, comme celle du
// commanditaire) retrouve sa saison 1 bouclée, médailles et records compris, et démarre la saison 2.
// L'annonce de fin de saison n'a pas de parcours : les deux finales de saison sont des courses de trois tours
// sur une boucle (le départ ne s'y rapproche pas du bout) ; elle est éprouvée sans navigateur
// (tests/unit/carriere-saisons.test.ts).
test.describe('carrière : les saisons', () => {
  test.use({ serviceWorkers: 'block' });

  test('une épreuve à moto propose les motos et garde le même objectif de la fiche à la grille', async ({ page }) => {
    test.setTimeout(300_000);
    const liste = SAISONS.flatMap((saison) => saison.rendezVous);
    const index = liste.findIndex((r) => r.contraintes?.includes('moto'));
    const rdv = liste[index];
    if (!rdv) throw new Error('Épreuve à moto absente');
    await openApp(page);
    await waitForScene(page);
    const resultats = Object.fromEntries(liste.slice(0, index).map((r) => [r.id, { reussi: true, essais: 1, meilleurTemps: 120, medaille: 'argent' }]));
    await poserJeu(page, { solde: 900, articles: {}, hautsFaits: {}, cumuls: {}, carriere: { resultats } });
    await (await carteCarriere(page)).tap();
    const panneau = menuCarriere(page);
    const choix = panneau.getByRole('group', { name: 'Choisis une moto' });
    const jouer = panneau.getByRole('button', { name: 'Jouer', exact: true });
    const temps = panneau.locator('[data-objectif] small');
    await expect(choix).toBeVisible();
    await expect(jouer).toHaveCount(0);
    await expect(temps).toHaveCount(0);
    await expect(panneau).toContainText(rdv.titre);
    await panneau.locator('.carriere-fiche-titre').tap();
    await page.keyboard.press('Enter');
    await expect(stage(page)).toHaveCount(0);
    await expect(choix.getByRole('button').first()).toBeFocused();
    await choix.getByRole('button', { name: 'La sportive' }).tap();
    await expect(jouer).toBeVisible();
    await expect(choix).toHaveCount(0);
    await expect(panneau.locator('.carriere-fiche-alerte')).toHaveCount(0);
    const cible = (await temps.innerText()).match(/\d+:\d\d\.\d/)?.[0];
    if (!cible) throw new Error('Temps de référence de la moto absent');
    await jouer.tap();
    await attendreRoute(page);
    await expect(page.locator('.drive-rendez-vous')).toContainText(cible);
    await expect(page.locator('.drive-rendez-vous')).toContainText('à moto');
    await expect(stage(page)).toHaveAttribute('data-meteo', rdv.meteo);
  });

  test('une course à véhicule imposé ne propose que lui, et sa grille porte le rival nommé en tête', async ({ page }) => {
    test.setTimeout(600_000);
    const liste = SAISONS.flatMap((saison) => saison.rendezVous);
    const index = liste.findIndex((r) => r.vehicule && r.rivaux && r.partants);
    const rdv = liste[index];
    if (!rdv?.vehicule || !rdv.rivaux) throw new Error('Course à véhicule imposé absente');
    const { adversaires } = JSON.parse(readFileSync(resolve('public/assets/adversaires/adversaires.json'), 'utf8')) as { adversaires: { id: string; nom: string }[] };
    await openApp(page);
    await waitForScene(page);
    const resultats = Object.fromEntries(liste.slice(0, index).map((r) => [r.id, { reussi: true, essais: 1, meilleurTemps: 120, medaille: 'argent' }]));
    await poserJeu(page, { solde: 900, articles: {}, hautsFaits: {}, cumuls: {}, carriere: { resultats } });
    await (await carteCarriere(page)).tap();
    const panneau = menuCarriere(page);
    const choix = panneau.getByRole('group', { name: /^Prends .+ pour cette épreuve/ });
    await expect(choix.getByRole('button')).toHaveCount(1);
    await expect(panneau.locator('[data-contrainte="vehicule"]')).toHaveText(/^Avec l/);
    await photo(page, 'vehicule-impose');
    await choix.locator(`[data-vehicle="${rdv.vehicule}"]`).tap();
    await expect(choix).toHaveCount(0);
    await photo(page, 'vehicule-pris');
    await panneau.getByRole('button', { name: 'Jouer', exact: true }).tap();
    await attendreRoute(page);
    const grille = page.locator('.peloton-grille li');
    await expect(grille).toHaveCount(rdv.partants ?? 0, { timeout: DELAI_ROUTE });
    await expect(grille.first()).toContainText(adversaires.find((a) => a.id === rdv.rivaux?.[0])?.nom ?? 'rival absent');
    await photo(page, 'grille-imposee');
    await page.setViewportSize(PAYSAGE);
    // Couché, la liste reste dans le haut de l'écran : le pouce gauche a tout le bas.
    const box = await page.locator('.peloton-grille').boundingBox();
    expect((box?.y ?? 390) + (box?.height ?? 0)).toBeLessThan(PAYSAGE.height / 2);
    await photo(page, 'grille-imposee-paysage');
  });

  test('saison 1 bouclée : la saison 2 s’ouvre, sa fiche dit l’objectif et la contrainte, la saison 1 se revoit, la sortie impose tout', async ({ page }) => {
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const S2 = SAISONS[1]?.rendezVous ?? [];
    const premier = S2[0];
    if (!premier) throw new Error('pas de saison 2');
    await openApp(page);
    await waitForScene(page);
    const medailles = ['or', 'argent', 'bronze', null] as const;
    const resultats = Object.fromEntries(SUITE.map((r, i) => [r.id, { reussi: true, essais: 2, meilleurTemps: 40 + i, medaille: medailles[i % 4] }]));
    await poserJeu(page, { solde: 900, articles: {}, hautsFaits: { 'carriere-bouclee': true }, cumuls: {}, carriere: { resultats } });

    // Sur l'écran « Jouer », la carte « Carrière » annonce le premier rendez-vous de la saison 2.
    const carteS2 = await carteCarriere(page);
    await expect(carteS2).toContainText(`Rendez-vous 1 sur ${S2.length} (saison 2) · ${premier.titre}`);
    await carteS2.tap();
    const panneau = menuCarriere(page);
    await expect(panneau.locator('.carriere-surtitre')).toHaveText(`Saison 2 · 1 sur ${S2.length}`);
    const fiche = panneau.locator(`.carriere-fiche[data-rendez-vous="${premier.id}"]`);
    await expect(fiche).toContainText(`Saison 2 · rendez-vous 1 sur ${S2.length}`);
    await expect(fiche.locator('[data-contrainte]')).toHaveText(['Sans NOS']);
    await expect(fiche).toContainText(/L’argent au moins : sous \d+:\d\d\.\d/);
    const sortir = panneau.getByRole('button', { name: 'Jouer', exact: true });
    await entiere(page, sortir, 'Jouer (saison 2, portrait)');
    await photo(page, '10-saison2-fiche-portrait');
    await page.setViewportSize(PAYSAGE);
    await entiere(page, sortir, 'Jouer (saison 2, paysage)');
    await photo(page, '11-saison2-fiche-paysage');
    // La liste des saisons, sous la fiche : la saison 1 bouclée, la 2 en cours.
    // Repliée sous la fiche (vague X) : un appui sur « Les saisons » déplie la liste.
    const saisons = panneau.getByRole('region', { name: 'Les saisons' });
    await saisons.scrollIntoViewIfNeeded();
    await saisons.getByRole('button', { name: /^Les saisons/ }).tap();
    await expect(saisons.locator('[data-etat="bouclee"]')).toContainText('Saison 1 · L’échauffement');
    await expect(saisons.locator('[data-etat="en-cours"]')).toContainText(`Saison 2 · ${SAISONS[1]!.titre}`);
    await photo(page, '12-saisons-paysage');
    await page.setViewportSize(PORTRAIT);
    await saisons.scrollIntoViewIfNeeded();
    await photo(page, '13-saisons-portrait');

    // Revoir la saison 1 : la saison, puis un rendez-vous, puis sa fiche et « Rejouer ».
    await saisons.getByRole('button', { name: /Saison 1/ }).tap();
    const vueSaison = page.locator('footer.dock').getByRole('region', { name: 'Carrière, saison 1' });
    await expect(vueSaison.locator('.carriere-ligne[data-etat="reussi"]')).toHaveCount(SUITE.length);
    await expect(vueSaison.locator('[data-medaille="or"]')).toHaveCount(3);
    await entiere(page, vueSaison.locator('.carriere-ligne').first(), 'rangée d’un rendez-vous');
    await photo(page, '14-saison1-bouclee-portrait');
    await page.setViewportSize(PAYSAGE);
    await photo(page, '15-saison1-bouclee-paysage');
    await page.setViewportSize(PORTRAIT);
    await vueSaison.locator(`[data-rendez-vous="${SUITE[0]!.id}"]`).tap();
    await expect(vueSaison.locator('.carriere-resultat')).toContainText('Réussi, or');
    await entiere(page, vueSaison.getByRole('button', { name: 'Rejouer', exact: true }), 'Rejouer');
    // « Retour » remonte d'un niveau à la fois : la saison, puis l'accueil de la carrière.
    await page.locator('footer.dock .dock-back').tap();
    await expect(vueSaison.locator('.carriere-ligne')).toHaveCount(SUITE.length);
    await page.locator('footer.dock .dock-back').tap();
    await expect(panneau.locator('.carriere-surtitre')).toHaveText(`Saison 2 · 1 sur ${S2.length}`);

    // La sortie du premier rendez-vous de la saison 2 : tout imposé, la contrainte rappelée sur la route.
    await panneau.getByRole('button', { name: 'Jouer', exact: true }).tap();
    await expect(stage(page)).toHaveAttribute('data-carte', premier.carte);
    await expect(stage(page)).toHaveAttribute('data-sortie', 'prete', { timeout: DELAI_ROUTE });
    await expect(stage(page)).toHaveAttribute('data-meteo', premier.meteo);
    const etiquette = page.locator('.drive-rendez-vous');
    await expect(etiquette).toContainText(`Saison 2 · rendez-vous 1 sur ${S2.length}`);
    await expect(etiquette).toContainText(/Objectif : argent, sous \d+:\d\d\.\d · sans NOS/);
    await expect(page.getByRole('button', { name: 'NOS', exact: true })).toHaveCount(0);
    await page.setViewportSize(PAYSAGE);
    await expect(page.locator('.drive-pave')).toBeVisible();
    await expect(page.getByRole('button', { name: 'NOS', exact: true })).toHaveCount(0);
    await page.setViewportSize(PORTRAIT);
    const reglages = await ouvrirReglages(page);
    for (const groupe of ['Météo', 'Moment']) await expect(reglages.getByRole('group', { name: groupe }).getByRole('button').first()).toBeDisabled();
    await expect(reglages.getByText('imposé par le rendez-vous 1')).toBeVisible();
    await fermerReglages(page);
    await rentrerAuGarage(page);
    await expect(stage(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

// La saison 3 : drift, duel et rodéo entrent dans la carrière. Les rendez-vous sont pris dans les données : le premier duel,
// le premier drift ; aucune épreuve nommée ici.
test.describe('carrière, saison 3 : drift, duel et rodéo', () => {
  test.use({ serviceWorkers: 'block' });
  const S3 = SAISONS[2]!.rendezVous;
  const avant = [...SAISONS[0]!.rendezVous, ...SAISONS[1]!.rendezVous];

  /** La sauvegarde où ce rendez-vous de la saison 3 est le courant, puis sa fiche à l'écran. */
  async function ouvrir(page: Page, rdv: Rdv, reste?: number): Promise<Locator> {
    await departPresDuBout(page, rdv, reste);
    await openApp(page);
    await waitForScene(page);
    const faits = [...avant, ...S3.slice(0, S3.indexOf(rdv))];
    await poserJeu(page, { solde: 500, articles: {}, hautsFaits: {}, cumuls: {}, carriere: { resultats: Object.fromEntries(faits.map((r) => [r.id, { reussi: true, essais: 1, meilleurTemps: 60, medaille: 'argent', ...(r.format === 'drift' ? { meilleurScore: 12450 } : {}) }])) } });
    await (await carteCarriere(page)).tap();
    return menuCarriere(page);
  }

  /** « Jouer », la grille prête, la course partie. */
  async function partir(page: Page, panneau: Locator): Promise<void> {
    await panneau.getByRole('button', { name: 'Jouer', exact: true }).tap();
    await expect(stage(page)).toHaveAttribute('data-sortie', 'prete', { timeout: DELAI_ROUTE });
  }

  /** Une photo dans chaque sens (`vers` : ce qu'on y amène à l'écran) ; revient en portrait. */
  async function deuxSens(page: Page, nom: string, vers?: Locator): Promise<void> {
    if (!CAPTURES) return;
    await vers?.scrollIntoViewIfNeeded();
    await photo(page, `${nom}-390x844`);
    await page.setViewportSize(PAYSAGE);
    await page.waitForTimeout(400);
    await vers?.scrollIntoViewIfNeeded();
    await photo(page, `${nom}-844x390`);
    await page.setViewportSize(PORTRAIT);
    await page.waitForTimeout(400);
  }

  test('un duel : la fiche nomme le rival ; il passe la ligne le premier, manqué ; « Retenter », devant lui, réussi', async ({ page }) => {
    test.skip(...HORS_CI);
    test.setTimeout(900_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const rdv = S3.find((r) => r.format === 'tour1' && r.objectif === 'devant')!;
    const numero = S3.indexOf(rdv) + 1;
    // De quoi remonter le rival : sur 120 m, le retard du premier geste ne se rattrape pas.
    const panneau = await ouvrir(page, rdv, 500);
    const fiche = panneau.locator(`.carriere-fiche[data-rendez-vous="${rdv.id}"]`);
    await expect(fiche.locator('[data-format]')).toHaveText('Duel');
    await expect(fiche.locator('[data-objectif]')).toHaveText(/^Finir devant .+, en Facile$/);
    const rival = /Finir devant (.+), en Facile/.exec(await fiche.locator('[data-objectif]').innerText())![1]!;
    await entiere(page, panneau.getByRole('button', { name: 'Jouer', exact: true }), 'Jouer');
    await deuxSens(page, 's3-01-fiche-duel');
    const saisons = panneau.getByRole('region', { name: 'Les saisons' });
    await saisons.scrollIntoViewIfNeeded();
    await saisons.getByRole('button', { name: /^Les saisons/ }).tap();
    await saisons.getByRole('button', { name: /Saison 3/ }).tap();
    const liste = page.locator('footer.dock').getByRole('region', { name: 'Carrière, saison 3' });
    await expect(liste.locator('.carriere-ligne')).toHaveCount(S3.length);
    await expect(liste.locator(`[data-rendez-vous="${rdv.id}"]`)).toContainText('Duel · À faire maintenant');
    await expect(liste.locator('.carriere-ligne', { hasText: 'Drift · Réussi' }).first()).toContainText(/record 12\s450 points/);
    await deuxSens(page, 's3-02-liste');
    await page.locator('footer.dock .dock-back').tap();

    await partir(page, panneau);
    await reglerSortie(page, 'Conduite assistée', 'Oui');
    const etiquette = page.locator('.drive-rendez-vous');
    await expect(etiquette).toContainText(`Saison 3 · rendez-vous ${numero} sur ${S3.length}`);
    await expect(etiquette).toContainText(`Objectif : devant ${rival}, en Facile`);
    await commencerCourse(page, { parti: true });
    await deuxSens(page, 's3-03-route-duel');
    // Resté sur la ligne : le rival passe l'arrivée, l'objectif est raté et l'écran dit pourquoi.
    const rate = page.locator('.drive-echec');
    await attendreSurLaRoute(page, 'rival arrivé', () => rate.isVisible(), (vu) => vu, { secondes: 60, horloge: 300_000, intervalle: 300 });
    await expect(rate.locator('[role="alert"]')).toContainText(`${rival} a fini devant`);
    await deuxSens(page, 's3-04-devance');
    const fin = page.locator('.fin-course');
    let lacher = await tenirLeGaz(page);
    await attendreSurLaRoute(page, 'écran de fin', () => fin.isVisible(), (vu) => vu, { secondes: 60, horloge: 300_000, intervalle: 300 });
    await lacher();
    await expect(fin.locator('.carriere-fin')).toHaveAttribute('data-verdict', 'manque');
    await expect(fin.locator('.carriere-fin')).toContainText(new RegExp(`Il fallait finir devant : ${rival} a passé la ligne [\\d,]+ s avant toi\\.`));
    await boutonsDeFin(page, ['Retenter', 'Rentrer au garage préparer le véhicule']);
    await deuxSens(page, 's3-05-duel-manque', fin.locator('.carriere-fin'));
    await fin.getByRole('button', { name: 'Retenter' }).tap();
    await expect(fin).toHaveCount(0);
    // Les gaz tenus dès les feux, comme un joueur.
    await expect(stage(page)).toHaveAttribute('data-depart', /^(attente|feux|parti)$/, { timeout: DELAI_ROUTE });
    lacher = await tenirLeGaz(page);
    await attendreSurLaRoute(page, 'écran de fin', () => fin.isVisible(), (vu) => vu, { secondes: 60, horloge: 300_000, intervalle: 300 });
    await lacher();
    await expect(fin.locator('.carriere-fin')).toHaveAttribute('data-verdict', 'reussi');
    await expect(fin.locator('.duel-verdict')).toHaveAttribute('data-duel', 'gagne');
    await expect(fin.locator('.fin-course-gains')).toContainText(`+ ${rdv.prime} $`);
    await boutonsDeFin(page, [new RegExp(`^Course suivante Saison 3 · rendez-vous ${numero + 1} · |^Course suivante Rendez-vous ${numero + 1} · `), 'Rejouer', 'Rentrer au garage préparer le véhicule']);
    await deuxSens(page, 's3-06-duel-reussi', fin.locator('.carriere-fin'));
    expect(errors).toEqual([]);
  });

  test('un drift : l’objectif en points de la fiche à la route ; arrivé sans glisse, il dit les points qui manquent', async ({ page }) => {
    test.skip(...HORS_CI);
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const rdv = S3.find((r) => r.format === 'drift')!;
    const panneau = await ouvrir(page, rdv);
    const fiche = panneau.locator(`.carriere-fiche[data-rendez-vous="${rdv.id}"]`);
    await expect(fiche.locator('[data-format]')).toHaveText('Drift');
    const cible = /: ([\d\s]+ points)$/.exec(await fiche.locator('[data-objectif]').innerText())?.[1];
    expect(cible, 'le score visé').toBeTruthy();
    await deuxSens(page, 's3-07-fiche-drift');
    await partir(page, panneau);
    await expect(page.locator('.drive-rendez-vous')).toContainText(cible!);
    await commencerCourse(page, { parti: true });
    await deuxSens(page, 's3-08-route-drift');
    const fin = page.locator('.fin-course');
    const lacher = await tenirLeGaz(page);
    await attendreSurLaRoute(page, 'écran de fin', () => fin.isVisible(), (vu) => vu, { secondes: 90, horloge: 400_000, intervalle: 300 });
    await lacher();
    await expect(fin.locator('.carriere-fin')).toHaveAttribute('data-verdict', 'manque');
    await expect(fin.locator('.carriere-fin')).toContainText(/Il fallait le bronze, à [\d\s]+ points\. Il te manquait [\d\s]+ points\./);
    await deuxSens(page, 's3-09-drift-manque', fin.locator('.carriere-fin'));
    expect(errors).toEqual([]);
  });

  test('un rodéo : la ligne droite imposée, le gaz tenu sans passer ses rapports : le rival est devant, de combien', async ({ page }) => {
    test.skip(...HORS_CI);
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const rdv = S3.find((r) => r.format === 'rodeo')!;
    const panneau = await ouvrir(page, rdv);
    const fiche = panneau.locator(`.carriere-fiche[data-rendez-vous="${rdv.id}"]`);
    await expect(fiche.locator('[data-format]')).toHaveText('Rodéo');
    await expect(fiche.locator('.carriere-fiche-depart')).toContainText(/ m$/);
    await partir(page, panneau);
    await expect(page.locator('.rodeo-pave')).toBeVisible();
    await commencerCourse(page);
    await page.keyboard.down('ArrowUp');
    const fin = page.locator('.fin-course');
    await attendreSurLaRoute(page, 'écran de fin', () => fin.isVisible(), (vu) => vu, { secondes: 75, horloge: 300_000, intervalle: 400 });
    await page.keyboard.up('ArrowUp');
    await expect(fin.locator('.carriere-fin')).toHaveAttribute('data-verdict', 'manque');
    await expect(fin.locator('.carriere-fin')).toContainText(/Il fallait finir devant : .+ a passé la ligne \d+,\d\d s avant toi\./);
    await deuxSens(page, 's3-10-rodeo-manque', fin.locator('.carriere-fin'));
    expect(errors).toEqual([]);
  });
});
