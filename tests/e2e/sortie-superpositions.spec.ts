// Essai du 23 décembre 2026 : « certains écrans étaient superposés (test en vue paysage) […] c'est la notif au
// centre ». Pendant qu'on roule, les éléments du haut et l'indication jaune ne se recouvrent pas, aux tailles d'un
// téléphone couché ou debout. L'indication et le temps du tour sont forcés : ils ne durent que quelques secondes.
import { expect, test } from '@playwright/test';
import { DRIVE_STAGE_CLASS } from '../../src/drive/contrat.ts';
import { auSec, commencerCourse, DELAI_ROUTE, ENTREE_SORTIE, openApp, openEntry, pickMap, waitForScene } from './helpers.ts';

const TAILLES = [[844, 390], [780, 360], [740, 330], [390, 844], [844, 390, 'tres-grand'], [740, 330, 'tres-grand'], [360, 780]] as const;
const ELEMENTS = ['.drive-where', '.drive-freinage', '.drive-chrono', '.drive-chrono-tour', '.duel-position', '.drive-drift-en-cours', '.drive-drift-score', '.minicarte', '.drive-dial', '.drive-reglages-btn', '.drive-pause', '.drive-nos', '.drive-drift-btn', '.drive-pave-btn', '.drive-amorce-rond', '.drive-amorce b', '.drive-amorce small', '.rodeo-ecart', '.rodeo-reste', '.rodeo-annonce', '.rodeo-rapport', '.drive-feux', '.tuto-aide'];

for (const mode of ['drift', 'duel', 'rodeo'] as const) {
  test(`${mode} : rien ne se recouvre pendant qu’on roule, couché comme debout`, async ({ page }) => {
    test.setTimeout(300_000);
    await openApp(page);
    await waitForScene(page);
    await openEntry(page, ENTREE_SORTIE);
    await pickMap(page, 0, mode);
    await auSec(page);
    await page.locator('footer.dock').getByRole('button', { name: 'Jouer', exact: true }).tap();
    await expect(page.locator(`.${DRIVE_STAGE_CLASS}`)).toHaveAttribute('data-sortie', 'prete', { timeout: DELAI_ROUTE });
    await commencerCourse(page, { parti: true });
    // Le chrono prend la place des feux une fois qu'ils sont éteints : mesurer après.
    if (mode !== 'rodeo') await expect(page.locator('.drive-feux')).toHaveAttribute('data-visible', 'non', { timeout: DELAI_ROUTE });
    // Aucune aide ne reste après le départ.
    if (mode === 'rodeo') await expect(page.locator('.rodeo-annonce[data-note="conseil"]:not(:empty)')).toHaveCount(0, { timeout: 3_000 });
    for (const [width, height, texte = 'normal'] of TAILLES) {
      await page.setViewportSize({ width, height });
      await page.evaluate((t) => { document.documentElement.dataset.text = t; }, texte);
      await page.waitForTimeout(500);
      const croises = await page.evaluate(([elements, duel]) => {
        const haut = document.querySelector('.drive-top');
        if (!haut) return ['bandeau absent'];
        // En rodéo, pas de conseil de freinage : le plus long conseil, dans son style, le plus grand écart.
        const annonce = document.querySelector<HTMLElement>('.rodeo-annonce');
        if (annonce) {
          annonce.textContent = 'Appuie sur Gaz au deuxième feu rouge, et ne lâche plus';
          annonce.dataset.note = 'conseil';
          document.querySelector('.rodeo-ecart b')!.textContent = '2e';
          document.querySelector('.rodeo-ecart span')!.textContent = '12,3 s derrière';
          document.querySelector('.rodeo-reste b')!.textContent = '1000';
        } else if (!document.querySelector('.drive-freinage')) haut.insertAdjacentHTML('beforeend', '<div class="drive-freinage">Relâche les gaz<strong>puis réaccélère</strong></div>');
        // Un drift se court en un tour : pas de temps de tour.
        const tour = duel ? document.querySelector<HTMLElement>('.drive-chrono-tour') : null;
        if (tour) {
          tour.textContent = 'Tour 1 : 1:02.4';
          tour.dataset.visible = 'oui';
          tour.style.transition = 'none';
        }
        // Un grand drift en cours : cinq chiffres, le multiplicateur, le score à six chiffres.
        const drift = document.querySelector<HTMLElement>('.drive-drift');
        if (drift) {
          drift.dataset.etat = 'glisse';
          drift.querySelector('.drive-drift-points')!.textContent = '15 270';
          drift.querySelector('.drive-drift-mult')!.textContent = '×4';
          drift.querySelector('.drive-drift-score b')!.textContent = '115 270';
        }
        const sortis = [...document.querySelectorAll('.drive-drift-valeur > *, .drive-drift-score, .rodeo-annonce, .rodeo-ecart, .rodeo-reste')]
          .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < 0 || r.right > innerWidth); })
          .map((e) => `${e.className} hors de l’écran`);
        const vus = elements.flatMap((nom) => [...document.querySelectorAll<HTMLElement>(nom)].map((e) => ({ nom, e, r: e.getBoundingClientRect() })))
          .filter(({ e, r }) => r.width > 2 && e.checkVisibility() && (!e.matches('.duel-position, .drive-chrono-tour, .drive-feux') || Number(getComputedStyle(e).opacity) > 0.5));
        return sortis.concat(vus.flatMap((a, i) => vus.slice(i + 1).flatMap((b) => {
          if (a.e.contains(b.e) || b.e.contains(a.e)) return [];
          const l = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
          const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
          return l > 2 && h > 2 ? [`${a.nom} × ${b.nom} (${Math.round(l)} × ${Math.round(h)})`] : [];
        })));
      }, [ELEMENTS, mode === 'duel'] as const);
      if (process.env.PMB_CAPTURES_SUPERPOSITIONS) await page.screenshot({ path: `${process.env.PMB_CAPTURES_SUPERPOSITIONS}/${mode}-${width}x${height}-${texte}.png` });
      expect.soft(croises, `${mode} en ${width} × ${height}, texte ${texte}`).toEqual([]);
    }
  });
}
