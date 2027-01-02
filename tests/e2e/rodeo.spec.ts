// Le mode « Rodéo » (src/data/rodeo.ts, src/drive/adversaire/rodeo.ts, src/ui/drive/Rodeo.tsx) : au menu, trois écrans
// (le mode, le lieu, la ligne droite avec l'adversaire et la difficulté) et seulement les cartes qui ont une ligne droite ;
// en course, trois boutons, le régime, l'écart, la distance et le verdict ; gagné contre le plus lent en passant ses
// rapports, perdu contre la plus vive sans les passer ; « Revanche » repart aux feux sans rien recharger.
// Un robot dans la page passe les rapports quand le témoin s'allume : à une image par seconde (rendu logiciel de la CI),
// un doigt piloté d'ici arriverait trop tard. Le premier passage, lui, se fait au doigt, GAZ tenu.
// Captures de revue à la demande : PMB_CAPTURES_RODEO=<dossier>.

import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { DRIVE_STAGE_CLASS } from '../../src/drive/contrat.ts';
import { allerAEtape, attendreSurLaRoute, cartesDuMenu, choisirMode, choisirCarte, choisirDepart, commencerCourse, DELAI_ROUTE, ENTREE_SORTIE, etapeSortie, openApp, openEntry, waitForScene, HORS_CI } from './helpers.ts';

const CAPTURES = process.env.PMB_CAPTURES_RODEO;
const PAYSAGE = { width: 844, height: 390 } as const;
const PORTRAIT = { width: 390, height: 844 } as const;
const stage = (page: Page) => page.locator(`.${DRIVE_STAGE_CLASS}`);
const dock = (page: Page) => page.locator('footer.dock');

async function photo(page: Page, nom: string): Promise<void> {
  if (!CAPTURES) return;
  mkdirSync(CAPTURES, { recursive: true });
  await page.screenshot({ path: resolve(CAPTURES, `${nom}.png`) });
}

/** Lieux du catalogue dont une carte déclare une ligne droite. */
function lieuxDeRodeo(): string[] {
  const avec = cartesDuMenu().filter((carte) => {
    const fichier = resolve('public', 'assets', 'maps', carte.id, 'map.json');
    return existsSync(fichier) && 'droites' in (JSON.parse(readFileSync(fichier, 'utf8')) as object);
  });
  return [...new Set(avec.map((carte) => carte.zone))];
}

/** Le bouton rond tient dans l'écran, offre 48 px au doigt, et rien n'est posé dessus (une fois l'écran remis en place : la CI le tourne à une image par seconde). */
async function auPouce(page: Page, nom: string): Promise<void> {
  const bouton = page.getByRole('button', { name: nom, exact: true });
  const vue = page.viewportSize()!;
  await expect(async () => {
    const b = (await bouton.boundingBox())!;
    expect(Math.min(b.width, b.height), nom).toBeGreaterThanOrEqual(48);
    expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= vue.width && b.y + b.height <= vue.height, `« ${nom} » dans l’écran`).toBe(true);
    expect(await bouton.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x!, y!)), [b.x + b.width / 2, b.y + b.height / 2]), `« ${nom} » dégagé`).toBe(true);
  }).toPass({ timeout: 15_000 });
}

/** Deux doigts, de vrais événements tactiles : GAZ tenu, puis RAPPORT touché. */
async function rapportAuDoigt(page: Page): Promise<() => Promise<void>> {
  const cdp = await page.context().newCDPSession(page);
  const centre = async (sel: string, id: number) => {
    const b = (await page.locator(sel).boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, id };
  };
  const gaz = await centre('.rodeo-pave .drive-pave-gaz', 1);
  const rapport = await centre('.rodeo-rapport', 2);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gaz] });
  await expect(page.locator('.drive-pave-gaz')).toHaveAttribute('data-appui', 'true');
  // Le pouce déborde du bouton : les gaz restent, « et ne lâche plus ».
  gaz.x += 90;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [gaz] });
  await expect(page.locator('.drive-dial')).toHaveAttribute('data-temoin', 'true', { timeout: DELAI_ROUTE });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gaz, rapport] });
  // Le protocole lit la liste des doigts posés : celui qui n'y est plus est levé.
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [gaz] });
  await expect(page.locator('.drive-dial')).toHaveAttribute('data-rapport', /^[2-9]$/, { timeout: DELAI_ROUTE });
  await expect(page.locator('.drive-pave-gaz')).toHaveAttribute('data-appui', 'true');
  return () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).then(() => undefined);
}

/** Le robot : un seul appui sur le gaz, au deuxième feu rouge, tenu ; E quand le témoin s'allume, Espace dans le bleu (deux fois). */
async function robot(page: Page): Promise<void> {
  await page.evaluate(() => {
    const touche = (code: string) => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true, cancelable: true }));
    };
    let vu = '';
    let envois = 0;
    let dernierEnvoi = 0;
    let gaz = false;
    const image = () => {
      const cadran = document.querySelector<HTMLElement>('.drive-dial');
      const pave = document.querySelector<HTMLElement>('.rodeo-pave');
      if (cadran && pave) {
        if (!gaz && document.querySelectorAll('.drive-feux i:not([data-feu="eteint"])').length >= 2) {
          gaz = true;
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', key: 'ArrowUp', bubbles: true, cancelable: true }));
        }
        const rapport = cadran.dataset.rapport ?? '';
        if (cadran.dataset.temoin === 'true' && cadran.dataset.passage === 'false' && cadran.dataset.tenu === 'false' && rapport !== vu) {
          vu = rapport;
          touche('KeyE');
        } else if (pave.dataset.envoi === 'oui' && envois < 2 && performance.now() - dernierEnvoi > 1500) {
          envois += 1;
          dernierEnvoi = performance.now();
          touche('Space');
        }
      }
      if (document.querySelector('.fin-course')) {
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp', key: 'ArrowUp', bubbles: true, cancelable: true }));
        return;
      }
      requestAnimationFrame(image);
    };
    requestAnimationFrame(image);
  });
}

/** Aux réglages : l'adversaire, la difficulté. */
async function contre(page: Page, adversaire: string, niveau: string): Promise<void> {
  await allerAEtape(page, 'regles');
  for (const [groupe, choix] of [['Adversaire', `[data-adversaire="${adversaire}"]`], ['Difficulté', `[data-niveau="${niveau}"]`]] as const) {
    const bouton = dock(page).getByRole('group', { name: groupe }).locator(choix);
    await bouton.tap();
    await expect(bouton).toHaveAttribute('aria-pressed', 'true');
  }
  await allerAEtape(page, 'meteo');
}

async function partir(page: Page): Promise<void> {
  await dock(page).getByRole('button', { name: 'Jouer', exact: true }).tap();
  await expect(stage(page)).toHaveAttribute('data-sortie', 'prete', { timeout: DELAI_ROUTE });
  await commencerCourse(page);
}

const arrivee = (page: Page) => attendreSurLaRoute(page, 'écran de fin', () => page.locator('.fin-course').isVisible(), (vu) => vu, { secondes: 75, horloge: 300_000, intervalle: 400 });

test.describe('rodéo : une ligne droite, côte à côte, boîte à la main', () => {
  test.use({ serviceWorkers: 'block' });

  test('trois écrans, la course gagnée en passant ses rapports, le détail, la revanche sans recharger', async ({ page }) => {
    test.skip(...HORS_CI);
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openApp(page);
    await waitForScene(page);
    await openEntry(page, ENTREE_SORTIE);
    await choisirMode(page, 'rodeo');
    // Écran 2 : les lieux qui ont une ligne droite, et eux seuls. Écran 3 : ses lignes droites.
    const lieux = lieuxDeRodeo();
    const boutons = dock(page).getByRole('group', { name: 'Lieu' }).getByRole('button');
    await expect(boutons).toHaveCount(lieux.length);
    expect(lieux.length).toBeLessThan(new Set(cartesDuMenu().map((c) => c.zone)).size);
    await dock(page).locator('[data-zone="miami"]').tap();
    expect(await etapeSortie(page)).toBe('section');
    const departs = dock(page).getByRole('group', { name: 'Section' }).getByRole('button');
    await expect(departs).toHaveCount(2);
    await expect(departs.nth(0)).toContainText('400 m');
    await expect(departs.nth(1)).toContainText(`${(1000).toLocaleString('fr-FR')} m`);
    await contre(page, 'dede', 'facile');
    // Le sec d'origine, pas la pluie des autres modes.
    await expect(dock(page).locator('[data-ciel="sec"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(dock(page).locator('#sortie-go-format')).toContainText('Rodéo contre Dédé Pépère, facile : 400 m');
    await photo(page, '01-menu-portrait');
    await page.setViewportSize(PAYSAGE);
    await photo(page, '01-menu-paysage');

    await partir(page);
    // Rien d'autre à l'écran que ce qui sert.
    for (const absent of ['.minicarte', '.drive-map', '.drive-chrono', '.radio-quick', '.drive-reglages-btn', '.drive-manche', '.drive-drift-btn', '.drive-amorce', '.duel-position'])
      await expect(page.locator(`.drive-top ${absent}, .drive-mid ${absent}`), absent).toHaveCount(0);
    for (const taille of [PORTRAIT, PAYSAGE]) {
      await page.setViewportSize(taille);
      for (const nom of ['Gaz', 'NOS', 'Rapport suivant', 'Pause']) await auPouce(page, nom);
      expect((await page.locator('.rodeo-rapport').boundingBox())!.width).toBeGreaterThanOrEqual(96);
    }
    await expect(stage(page)).toHaveAttribute('data-depart', 'parti', { timeout: DELAI_ROUTE });
    const lacher = await rapportAuDoigt(page);
    await robot(page);
    await expect(page.locator('.rodeo-reste')).toHaveText(/^\d+ m$/);
    await expect(page.locator('.rodeo-ecart')).toHaveText(/^(1er|2e)\d+,\d s (devant|derrière)$/);
    // Chacun sa voie.
    expect(Math.abs(Number(await stage(page).getAttribute('data-duel-cote')))).toBeGreaterThan(3);
    await arrivee(page);
    await lacher();
    const fin = page.locator('.fin-course');
    await expect(fin.locator('.duel-verdict')).toHaveAttribute('data-duel', 'gagne');
    await expect(fin.locator('.duel-verdict')).toContainText('Rodéo gagné');
    await expect(fin.locator('.rodeo-detail')).toContainText(/\d+ km\/h sur la ligne · Départ .+ · Passages : \d+ parfaits?.* · NOS ×\d/);
    await fin.locator('.fin-course-defile').click();
    await expect(fin.locator('.fin-course-gains')).toContainText('Rodéo gagné contre');

    // Revanche, en un geste : aux feux, sans relire la carte (les tronçons libérés en route reviennent, comme partout).
    const lues: string[] = [];
    page.on('request', (request) => { if (/\/assets\/maps\/.*\.json/.test(request.url())) lues.push(request.url()); });
    const debut = Date.now();
    await fin.locator('.fin-course-actes').getByRole('button', { name: 'Revanche' }).tap();
    await expect(fin).toHaveCount(0);
    await expect(stage(page)).toHaveAttribute('data-depart', /^(feux|parti)$/, { timeout: DELAI_ROUTE });
    // Un seul geste, au deuxième feu rouge : le départ est parfait.
    await robot(page);
    await expect(page.locator('.rodeo-annonce')).toHaveText('Appuie sur Gaz au deuxième feu rouge, et ne lâche plus');
    await expect(stage(page)).toHaveAttribute('data-duel-verdict', 'non', { timeout: DELAI_ROUTE });
    await expect(page.locator('.rodeo-annonce')).toHaveText('Départ parfait', { timeout: DELAI_ROUTE });
    test.info().annotations.push({ type: 'revanche au vert', description: `${((Date.now() - debut) / 1000).toFixed(1)} s` });
    console.log(`revanche au vert en ${((Date.now() - debut) / 1000).toFixed(1)} s`);
    expect(lues).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('sans passer ses rapports, parti trop tôt : perdu, et l’écran dit pourquoi ; le record reste au menu', async ({ page }) => {
    test.skip(...HORS_CI);
    test.setTimeout(600_000);
    await openApp(page);
    await waitForScene(page);
    await openEntry(page, ENTREE_SORTIE);
    await choisirCarte(page, /Miami/, 'rodeo');
    await contre(page, 'comete', 'difficile');
    await partir(page);
    await expect(stage(page)).toHaveAttribute('data-depart', 'feux', { timeout: DELAI_ROUTE });
    await page.keyboard.press('KeyE');
    const annonce = page.locator('.rodeo-annonce');
    await expect(annonce).toHaveText(/Faux départ/);
    await photo(page, '09-faux-depart-portrait');
    await page.keyboard.down('ArrowUp');
    // Resté dans le rouge, la boîte finit par passer seule.
    await expect(annonce).toHaveText(/la boîte passe seule/, { timeout: DELAI_ROUTE });
    await arrivee(page);
    await page.keyboard.up('ArrowUp');
    const fin = page.locator('.fin-course');
    await expect(fin.locator('.duel-verdict')).toHaveAttribute('data-duel', 'perdu');
    await expect(fin.locator('.duel-verdict')).toContainText(/passe la ligne \d+,\d\d s avant toi/);
    await expect(fin.locator('.rodeo-detail')).toContainText('parti trop tôt');
    await expect(fin.locator('.rodeo-detail')).toHaveAttribute('data-parfaits', '0');
    await photo(page, '10-fin-perdue-portrait');
    await fin.locator('.fin-course-defile').click();
    await fin.getByRole('button', { name: /garage/i }).tap();
    await openEntry(page, ENTREE_SORTIE);
    await choisirCarte(page, /Miami/, 'rodeo');
    await expect(dock(page).locator('.plan-record')).toContainText(/Ton record\d+,\d\d s/);
    // Dans un autre mode, ni ligne droite ni sec : ses départs et sa pluie à lui.
    await choisirCarte(page, /Miami/, 'chrono');
    await expect(dock(page).locator('[data-ciel="pluie"]')).toHaveAttribute('aria-pressed', 'true');
    await allerAEtape(page, 'section');
    await expect(dock(page).getByRole('group', { name: 'Section' })).not.toContainText('400 m');
  });

  // Sur demande (PMB_CAPTURES_RODEO) : le départ, le passage, le NOS et l'arrivée, couché et debout, avec le mouvement.
  for (const [sens, taille] of [['paysage', PAYSAGE], ['portrait', PORTRAIT]] as const) {
    test(`captures en ${sens}`, async ({ page }) => {
      test.skip(!CAPTURES, 'captures de revue sur demande (PMB_CAPTURES_RODEO)');
      test.setTimeout(400_000);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.setViewportSize(PORTRAIT);
      await openApp(page);
      await waitForScene(page);
      await openEntry(page, ENTREE_SORTIE);
      await choisirCarte(page, /Miami/, 'rodeo');
      if (process.env.PMB_RODEO_DEPART) await choisirDepart(page, new RegExp(process.env.PMB_RODEO_DEPART));
      await contre(page, process.env.PMB_RODEO_ADVERSAIRE ?? 'nova', 'normal');
      await page.setViewportSize(taille);
      // Avant les feux : il attend le deuxième.
      await robot(page);
      await partir(page);
      for (const [n, feu] of [[1, 'rouge'], [2, 'rouge'], [3, 'vert']] as const) {
        await page.waitForFunction((allumes) => document.querySelectorAll('.drive-feux i:not([data-feu="eteint"])').length >= allumes, n, { timeout: DELAI_ROUTE });
        await photo(page, `02-feu-${n}-${feu}-${sens}`);
      }
      await expect(stage(page)).toHaveAttribute('data-depart', 'parti', { timeout: DELAI_ROUTE });
      await page.waitForTimeout(400);
      await photo(page, `03-lance-${sens}`);
      await page.waitForFunction(() => /arfait|orrect|até/.test(document.querySelector('.rodeo-annonce')?.textContent ?? '') && Number(document.querySelector<HTMLElement>('.drive-dial')?.dataset.rapport) >= 2, null, { timeout: 60_000 });
      await photo(page, `04-passage-${sens}`);
      await page.waitForFunction(() => document.querySelector<HTMLElement>('.drive-dial')?.dataset.nos === 'true', null, { timeout: 60_000 });
      await page.waitForTimeout(500);
      await photo(page, `05-nos-${sens}`);
      await page.waitForFunction(() => Number.parseInt(document.querySelector('.rodeo-reste')?.textContent ?? '999', 10) <= 120, null, { timeout: 60_000 });
      await photo(page, `06-fin-de-ligne-${sens}`);
      await arrivee(page);
      await page.waitForTimeout(300);
      await photo(page, `07-arrivee-${sens}`);
      await page.waitForTimeout(3500);
      await photo(page, `08-apres-la-ligne-${sens}`);
    });
  }
});
