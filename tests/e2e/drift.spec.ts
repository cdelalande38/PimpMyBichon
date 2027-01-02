// Le format « Drift » (vague V, demande du 18 novembre 2026 : « le bouton de freins devrait permettre de faire des
// drifts. Les drift donnent des points ») : choisi au menu de la sortie, à côté de la balade et des courses ; en
// paysage, le bouton DRIFT de la manette, appuyé d'emblée et tenu dans un virage, manche braqué, fait glisser l'arrière
// sans couper les gaz : les points du drift en cours s'affichent, puis le score ; en portrait, le manche poussé plus
// haut que Gaz fait la même chose d'un seul pouce ; à l'arrivée, l'écran de fin donne le score à la place du
// temps, le meilleur drift ou la phrase qui dit comment faire, la médaille et les gains.
// Retour du 19 novembre 2026 : parti en direction assistée (sa préférence), le format roule en direction libre
// (le drift a sa préférence, coupée d'origine ; l'autre reste intacte) ; une ligne dit le geste jusqu'au premier drift compté ; le compteur
// ne clignote pas (il changeait d'état à chaque image le long d'un trottoir).
// Une course entière est trop longue en rendu logiciel : comme tests/e2e/courses.spec.ts, le parcours sert lui-même
// la route de Miami Beach avec le départ « Vers la 41e rue » posé au début de la longue courbe à gauche de 113 m de rayon,
// l'arrivée juste après (donnée de la carte changée dans le navigateur du test seulement ; le service worker est bloqué
// pour que la route servie passe par le réseau). L'ancien endroit, l'équerre de 18 m du bout de la route, finissait dans
// le mur avant que le drift compte, une fois sur quatre, dès que la machine était chargée.
// Appuis tactiles par le protocole du navigateur
// (plusieurs doigts à la fois). Captures de revue à la demande : PMB_CAPTURES_DRIFT=<dossier>.

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { axeManche, MANCHE, MANCHE_DRIFT } from '../../src/ui/drive/manche.ts';
import { DRIVE_STAGE_CLASS } from '../../src/drive/contrat.ts';
import { boutonsDeFin, finEnDeuxColonnes, finEnPortrait } from './fin-course.ts';
import { allerAEtape, attendreSurLaRoute, auSec, choisirCarte, choisirDepart, commencerCourse, DELAI_ROUTE, HORS_CI, ENTREE_SORTIE, fermerReglages, openApp, openEntry, ouvrirReglages, reloadSaved, waitForScene } from './helpers.ts';

const stage = (page: Page) => page.locator(`.${DRIVE_STAGE_CLASS}`);
const dock = (page: Page) => page.locator('footer.dock');
const kmh = async (page: Page) => Number(await stage(page).getAttribute('data-vitesse'));

/** Le départ déplacé (m), son arrivée, et l'élan pris avant DRIFT. */
const DEPART = { at: 3000, arrivee: 3235 };
const ELAN = 45;
/** Points affichés avant de lâcher DRIFT : relâché au premier point, le drift dure moins de 0,4 s et ne compte pas. */
const POINTS_FRANCS = 60;

const CAPTURES = process.env.PMB_CAPTURES_DRIFT;
async function shot(page: Page, name: string): Promise<void> {
  if (!CAPTURES) return;
  mkdirSync(CAPTURES, { recursive: true });
  await page.screenshot({ path: resolve(CAPTURES, `${name}.png`) });
}

/** Le véhicule du garage (le concept, une propulsion), posé dans la sauvegarde avant d'ouvrir l'app. */
async function poserVehicule(page: Page, id: string): Promise<void> {
  await page.goto('./');
  await page.evaluate(
    (id) =>
      new Promise<void>((done, fail) => {
        const open = indexedDB.open('pimpmybichon');
        open.onupgradeneeded = () => open.result.createObjectStore('kv');
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(JSON.stringify({ state: { current: id, builds: {}, recents: [] }, version: 1 }), 'pmb-builds');
          tx.oncomplete = () => {
            open.result.close();
            done();
          };
          tx.onerror = () => fail(tx.error);
        };
      }),
    id,
  );
}

interface Point {
  x: number;
  y: number;
  id: number;
}

/** Plusieurs doigts à la fois, par le protocole du navigateur (comme tests/e2e/sortie-pilotage.spec.ts). */
class Doigts {
  private points = new Map<number, Point>();
  private cdp: CDPSession;
  constructor(cdp: CDPSession) {
    this.cdp = cdp;
  }
  private list() {
    return [...this.points.values()].map(({ x, y, id }) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 }));
  }
  async poser(id: number, x: number, y: number): Promise<void> {
    this.points.set(id, { x, y, id });
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: this.list() });
  }
  async glisser(id: number, x: number, y: number, pas = 5): Promise<void> {
    const from = this.points.get(id);
    if (!from) throw new Error(`doigt ${id} absent`);
    for (let i = 1; i <= pas; i += 1) {
      this.points.set(id, { id, x: from.x + ((x - from.x) * i) / pas, y: from.y + ((y - from.y) * i) / pas });
      await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: this.list() });
    }
  }
  async lever(id: number): Promise<void> {
    const point = this.points.get(id);
    if (!point) return;
    this.points.delete(id);
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ ...point, radiusX: 4, radiusY: 4, force: 1 }] });
  }
  async toutLever(): Promise<void> {
    this.points.clear();
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}

async function centre(page: Page, selector: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`${selector} introuvable`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Relève, sur le compteur du drift, les points les plus hauts, les états vus (glisse, compte, perdu) et la première note de virage, et si le bouton DRIFT a dit la glisse, plein gaz. */
async function suivreCompteur(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __drift: { points: number; etats: string[]; bouton: boolean; note: string } };
    w.__drift = { points: 0, etats: [], bouton: false, note: '' };
    const el = document.querySelector<HTMLElement>('.drive-drift');
    if (!el) return;
    // Le bouton dit la glisse, et DRIFT seul vaut plein gaz : le pavé GAZ s'allume sans doigt dessus.
    const auBouton = () => {
      if (document.querySelector<HTMLElement>('.drive-drift-btn')?.dataset.drift === 'glisse' && document.querySelector<HTMLElement>('.drive-pave-gaz')?.dataset.appui === 'true') w.__drift.bouton = true;
    };
    new MutationObserver(() => {
      auBouton();
      w.__drift.points = Math.max(w.__drift.points, Number(el.dataset.points) || 0);
      w.__drift.note ||= el.dataset.note ?? '';
      const etat = el.dataset.etat ?? '';
      if (!w.__drift.etats.includes(etat)) w.__drift.etats.push(etat);
    }).observe(el, { attributes: true, attributeFilter: ['data-points', 'data-etat', 'data-note'] });
  });
}
const compteur = (page: Page) => page.evaluate(() => (window as unknown as { __drift: { points: number; etats: string[]; bouton: boolean; note: string } }).__drift);

/**
 * Direction libre : le pouce de la main gauche, tenu image par image DANS la page (sur une machine chargée, un aller-retour
 * du test prend une demi-seconde de route : la correction arrivait trop tard et finissait dans le mur). Le premier doigt
 * posé après l'appel tient le manche, base en x0, y0 : il ramène la voiture dans l'axe, d'après le cap (°, positif à
 * gauche, glisse comprise) et l'écart à l'axe (m, positif à gauche) que publie la zone des gestes. Un doigt posé sur
 * DRIFT : le manche reste un peu à gauche, vers le virage, jusqu'à `POINTS_FRANCS` ; puis ce doigt-là se lève tout seul.
 */
async function tenirLeManche(page: Page, x0: number, y0: number): Promise<void> {
  // La course du pouce pour chaque centième de braquage : courbe progressive et zone morte à l'envers.
  const courses = Array.from({ length: 101 }, (_, i) => {
    let bas = 0, haut = 1;
    for (let k = 0; k < 10; k++) {
      const milieu = (bas + haut) / 2;
      if (axeManche(milieu) < i / 100) bas = milieu;
      else haut = milieu;
    }
    return i < 5 ? 0 : haut * MANCHE.rayon;
  });
  await page.evaluate(
    ({ x0, y0, courses, francs }) => {
      const zone = document.querySelector<HTMLElement>('.drive-mid')!;
      const compteur = document.querySelector<HTMLElement>('.drive-drift')!;
      let manche = -1;
      let drift: { cible: EventTarget; id: number } | null = null;
      const envoyer = (cible: EventTarget, type: string, id: number, x = 0) =>
        cible.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: id, clientX: x, clientY: y0 }));
      window.addEventListener('pointerdown', (e) => {
        if (manche < 0) manche = e.pointerId;
        else if ((e.target as Element).closest('.drive-drift-btn')) drift = { cible: e.target!, id: e.pointerId };
      }, true);
      window.addEventListener('pointerup', (e) => {
        if (e.pointerId === manche && e.isTrusted) manche = -2;
      }, true);
      const image = () => {
        if (manche === -2) return;
        if (drift && Number(compteur.dataset.points) >= francs) {
          envoyer(drift.cible, 'pointerup', drift.id);
          drift = null;
        }
        const braquage = drift ? -0.24 : Math.max(-1, Math.min(1, 0.04 * (Number(zone.dataset.cap) || 0) + 0.2 * (Number(zone.dataset.ecart) || 0)));
        if (manche >= 0) envoyer(zone, 'pointermove', manche, x0 + Math.sign(braquage) * courses[Math.round(Math.abs(braquage) * 100)]!);
        requestAnimationFrame(image);
      };
      image();
    },
    { x0, y0, courses, francs: POINTS_FRANCS },
  );
}

/** La direction assistée préférée, posée dans la sauvegarde de l'app ouverte (comme tests/e2e/entree-sortie.spec.ts), puis relue. */
async function preferer(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((done, fail) => {
        const open = indexedDB.open('pimpmybichon');
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(JSON.stringify({ state: { direction: 'assistee' }, version: 3 }), 'pmb-sortie');
          tx.oncomplete = () => {
            open.result.close();
            done();
          };
          tx.onerror = () => fail(tx.error);
        };
      }),
  );
  await reloadSaved(page);
}

/** La direction préférée, lue dans la sauvegarde. */
const directionGardee = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string>((done, fail) => {
        const open = indexedDB.open('pimpmybichon');
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const get = open.result.transaction('kv', 'readonly').objectStore('kv').get('pmb-sortie');
          get.onsuccess = () => {
            open.result.close();
            done((JSON.parse(String(get.result)) as { state: { direction: string } }).state.direction);
          };
          get.onerror = () => fail(get.error);
        };
      }),
  );

test.describe('format « Drift »', () => {
  test.use({ serviceWorkers: 'block' });

  test('en direction libre d’office, DRIFT tenu dans un virage : la glisse part, les points s’affichent ; à l’arrivée, le score', async ({ page }) => {
    test.skip(...HORS_CI);
    // En rendu logiciel de CI (une image par seconde), la route passe les dix minutes : quinze.
    test.setTimeout(900_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/assets/maps/miami-beach/route.json', async (route) => {
      const response = await route.fetch();
      const json = (await response.json()) as { starts: { id: string; at: number; arrivee?: number }[] };
      const nord = json.starts.find((start) => start.id === 'nord');
      if (nord) Object.assign(nord, DEPART);
      await route.fulfill({ response, json });
    });
    await poserVehicule(page, 'concept');
    await openApp(page);
    await waitForScene(page);
    await preferer(page);
    await waitForScene(page);
    expect(await directionGardee(page)).toBe('assistee');
    await openEntry(page, ENTREE_SORTIE);
    await choisirCarte(page, 'Miami Beach', 'drift');
    // Trop peu de virages : grisé en drift, avec la raison.
    await allerAEtape(page, 'section');
    const frontDeMer = dock(page).getByRole('group', { name: 'Section' }).getByRole('button', { name: /Front de mer/ });
    await expect(frontDeMer).toBeDisabled();
    await expect(frontDeMer).toContainText('Pas assez de virages');
    await choisirDepart(page, /Vers la 41e rue/);
    // Le mode « Drift », une carte de l'écran « Jouer » (vague X) : pas de nombre de tours, « Jouer » le redit.
    await expect(dock(page).getByRole('group', { name: 'Nombre de tours' })).toHaveCount(0);
    expect((await dock(page).getByRole('button', { name: 'Jouer', exact: true }).boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(48);
    await expect(dock(page).getByRole('button', { name: 'Jouer', exact: true })).toContainText('Drift');
    await shot(page, '01-menu-format-drift-390x844');
    if (CAPTURES) {
      await page.setViewportSize({ width: 844, height: 390 });
      await dock(page).getByRole('button', { name: 'Jouer', exact: true }).scrollIntoViewIfNeeded();
      await shot(page, '01b-menu-format-drift-844x390');
      await page.setViewportSize({ width: 390, height: 844 });
    }
    await auSec(page);
    await dock(page).getByRole('button', { name: 'Jouer', exact: true }).tap();
    await expect(stage(page)).toHaveAttribute('data-sortie', 'prete', { timeout: DELAI_ROUTE });

    const abscisse = async () => Number(await stage(page).getAttribute('data-s'));
    const entree = (await abscisse()) + ELAN;
    await expect(page.locator('.drive-drift-aide')).toBeVisible();
    const carte = await page.locator('.drive-minicarte-place').boundingBox();
    const aide = await page.locator('.drive-drift-aide').boundingBox();
    expect(carte && aide && carte.x + carte.width < aide.x).toBe(true);
    await shot(page, '01a-ligne-d-aide-390x844');
    // Couché aussi, tout de suite : elle s'efface trois secondes après le vert, vite passées sur une machine chargée.
    const affichage = page.locator('.drive-drift');
    await expect(affichage).toHaveAttribute('data-score', '0');
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(affichage.locator('.drive-drift-aide')).toBeVisible();
    await expect(affichage.locator('.drive-drift-aide')).toContainText('DRIFT');
    await shot(page, '01c-ligne-d-aide-844x390');
    await page.setViewportSize({ width: 390, height: 844 });
    // En portrait, sur la grille : un seul pouce, le manche poussé plus haut que Gaz tient DRIFT, plein gaz, et garde la direction.
    const pouce = new Doigts(await page.context().newCDPSession(page));
    const manche = page.locator('.drive-manche');
    // La zone des gestes se remonte quand le téléphone se redresse : mesurer jusqu'à tenir la nouvelle.
    let haut = { x: 0, y: 0, width: 0, height: 0 };
    await expect(async () => {
      const zone = await page.locator(".drive-mid[data-commande='manche']").boundingBox();
      if (!zone || zone.width > 390) throw new Error('zone des gestes introuvable');
      haut = zone;
    }).toPass();
    const px = haut.x + haut.width / 2;
    const py = haut.y + haut.height * 0.75;
    await pouce.poser(1, px, py);
    await pouce.glisser(1, px, py - MANCHE.rayon);
    await expect(manche).toHaveAttribute('data-gaz', '1.00');
    await expect(manche).toHaveAttribute('data-drift', 'false');
    await pouce.glisser(1, px - 40, py - MANCHE.rayon * (MANCHE_DRIFT.prend + 0.1));
    await expect(manche).toHaveAttribute('data-drift', 'true');
    await expect(manche).toHaveAttribute('data-gaz', '1.00');
    expect(Number(await manche.getAttribute('data-placement'))).toBeLessThan(-0.3);
    await shot(page, '01d-drift-au-manche-390x844');
    await pouce.toutLever();
    await expect(manche).toHaveAttribute('data-drift', 'false');

    // Téléphone couché : la manette (manche à gauche, GAZ, FREIN et NOS à droite). Sa préférence est l'assistée : le
    // drift a la sienne, coupée d'origine, qu'il peut remettre.
    await page.setViewportSize({ width: 844, height: 390 });
    const panneau = await ouvrirReglages(page);
    const direction = panneau.getByRole('group', { name: 'Conduite assistée' });
    await expect(direction.getByRole('button', { name: 'Non', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(direction.getByRole('button', { name: 'Oui', exact: true })).toBeEnabled();
    await expect(panneau).toContainText('Au drift, ce réglage est à part');
    // Le téléphone vibre à chaque drift, et ce réglage le coupe.
    await expect(panneau.getByRole('button', { name: 'Vibrations' })).toHaveAttribute('aria-pressed', 'true');
    await fermerReglages(page);
    await commencerCourse(page, { parti: true });
    await expect(affichage).toHaveAttribute('data-etat', 'non');
    // Machine chargée : le vert a pu tomber pendant l'essai de DRIFT au manche, et quelques points avec.
    const depart = Number(await affichage.getAttribute('data-score'));
    // La prochaine médaille et ce qui manque.
    await expect(affichage.locator('.drive-drift-score')).toContainText(/Encore [\d\s\u202f]+ pour le bronze/);
    await expect(page.getByRole('button', { name: 'Drift', exact: true })).toBeVisible();
    await suivreCompteur(page);

    const doigts = new Doigts(await page.context().newCDPSession(page));
    const gaz = await centre(page, '.drive-pave-gaz');
    const drift = await centre(page, '.drive-drift-btn');
    // Dès les premiers mètres, la météo de la course est figée : le choix grisé, et la raison.
    const ligne = entree - ELAN;
    await doigts.poser(2, gaz.x, gaz.y);
    await attendreSurLaRoute(page, 'premiers mètres', abscisse, (s) => s > ligne + 1.5, { secondes: 8, horloge: 120_000, intervalle: 50 });
    await doigts.lever(2);
    const enCourse = await ouvrirReglages(page);
    for (const nom of ['Sec', 'Pluie', 'Neige']) await expect(enCourse.getByRole('group', { name: 'Météo' }).getByRole('button', { name: nom, exact: true })).toBeDisabled();
    await expect(enCourse).toContainText('la médaille se joue sous cette météo');
    if (CAPTURES) await enCourse.getByText('la médaille se joue sous cette météo').scrollIntoViewIfNeeded();
    await shot(page, '01e-meteo-figee-844x390');
    await fermerReglages(page);
    // GAZ tenu (levé au-dessus de 45 km/h) jusqu'à l'élan voulu, le manche tenu pour rester dans l'axe.
    const mid = await page.locator('.drive-mid').boundingBox();
    if (!mid) throw new Error('zone des gestes introuvable');
    const x0 = mid.x + 150;
    const y0 = mid.y + mid.height * 0.55;
    await tenirLeManche(page, x0, y0);
    await doigts.poser(1, x0, y0);
    let gazTenu = false;
    await attendreSurLaRoute(
      page,
      'entrée du virage',
      async () => {
        const vite = (await kmh(page)) >= 45;
        if (vite && gazTenu) await doigts.lever(2);
        if (!vite && !gazTenu) await doigts.poser(2, gaz.x, gaz.y);
        gazTenu = !vite;
        return abscisse();
      },
      (s) => s >= entree,
      { secondes: 25, horloge: 240_000, intervalle: 100 },
    );
    await doigts.lever(2);
    // Le pouce posé directement sur DRIFT et gardé, le manche à gauche : plein gaz sans toucher GAZ.
    await doigts.poser(2, drift.x, drift.y);
    // La glisse part, le virage la paie : les points du drift en cours à l'écran.
    await attendreSurLaRoute(
      page,
      'points du drift',
      () => compteur(page),
      (c) => c.points >= POINTS_FRANCS,
      { secondes: 5, horloge: 120_000, intervalle: 50 },
    );
    // Tourner l’écran relâche les deux doigts. Contrôler le portrait
    // avant les appuis et à l’arrivée, garder la manette pendant la glisse.
    await shot(page, '02-drift-en-cours-844x390');
    // DRIFT relâché, GAZ repris, l'axe tenu : la caisse se remet droite, le drift compte, le score monte.
    const fin = page.locator('.fin-course');
    await doigts.lever(2);
    await doigts.poser(2, gaz.x, gaz.y);
    await attendreSurLaRoute(
      page,
      'score',
      async () => {
        // L'arrivée est proche : sur une machine lente, l'arrivée peut compter le drift la première.
        return (await fin.isVisible()) || Number(await affichage.getAttribute('data-score')) > depart;
      },
      (compte) => compte,
      { secondes: 8, horloge: 240_000, intervalle: 100 },
    );
    const vu = await compteur(page);
    expect(vu.etats).toContain('glisse');
    expect(vu.bouton).toBe(true);

    // GAZ tenu jusqu'à l'arrivée : l'écran de fin, le score à la place du temps.
    await attendreSurLaRoute(
      page,
      'écran de fin',
      () => fin.isVisible(),
      (vu) => vu,
      { secondes: 60, horloge: 600_000, intervalle: 250 },
    );
    await doigts.toutLever();
    // Pas de clignotement : quelques changements d'affichage pour tout le parcours, pas un par image.
    expect(Number(await affichage.getAttribute('data-changements'))).toBeLessThanOrEqual(12);
    await expect(fin).toContainText('Drift');
    const score = Number(await fin.locator('.fin-course-temps').getAttribute('data-score'));
    expect(score).toBeGreaterThan(0);
    await expect(fin.locator('.fin-course-temps')).toHaveText(/^[\d\s ]+ points$/);
    await expect(fin.locator('.fin-course-record')).toContainText('Meilleur drift');
    // Les virages notés : la longue courbe à gauche, sa note tombée à la sortie, puis le début du suivant coupé par l'arrivée.
    const { note } = await compteur(page);
    expect(note).toMatch(/^(rate|correct|propre|enorme)$/);
    await expect(fin.locator('.virages-fin li')).toHaveCount(2);
    await expect(fin.locator('.virages-fin li').first()).toHaveAttribute('data-note', note);
    await expect(fin.locator('.virages-fin-phrase')).toHaveText(/t’attend\s: .+\.$|^Rien à redire/);
    await expect(fin.locator('.fin-course-gains')).toContainText('Parcours de drift fini');
    await expect(fin.locator('.fin-course-debloque')).toContainText('Premières glisses');
    await boutonsDeFin(page, ['Rejouer', 'Rentrer au garage']);
    await finEnDeuxColonnes(page, 'drift-844x390');
    await shot(page, '04-fin-drift-844x390');
    await page.setViewportSize({ width: 390, height: 844 });
    await finEnPortrait(page, 'drift-390x844');
    await shot(page, '05-fin-drift-390x844');
    await fin.getByRole('button', { name: 'Rentrer au garage' }).tap();
    await expect(stage(page)).toHaveCount(0, { timeout: DELAI_ROUTE });
    // Sa préférence n'a pas bougé : l'assistée revient hors du drift.
    expect(await directionGardee(page)).toBe('assistee');
    expect(errors).toEqual([]);
  });
});
