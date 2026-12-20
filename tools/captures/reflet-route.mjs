/* global requestAnimationFrame */
// Vite local sur 4916. Deux passages sur la même portion du port avec le vrai pilote.
// Le compteur de la caméra principale seul ignore le coût des reflets, de la sonde et des effets.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ args: ['--enable-features=Vulkan', '--use-angle=vulkan'] });
try {
  for (const meteo of ['sec', 'pluie']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const erreurs = /** @type {string[]} */ ([]);
    page.on('pageerror', e => erreurs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') erreurs.push(m.text().slice(0, 250)); });
    const params = new URLSearchParams({ carte: 'monaco-ville', vehicule: 'concept', qualite: 'standard', propre: '', camera: 'poursuite', s: '1190', meteo, moment: 'nuit' });
    await page.goto('http://localhost:' + (process.env.PMB_PORT ?? '4916') + '/PimpMyBichon/src/dev/sortie/index.html?' + params);
    await page.locator('.drive-stage[data-conducteur="assis"]').waitFor({ state: 'attached', timeout: 90000 });
    const mesures = await page.evaluate(async meteo => {
      const w = /** @type {any} */ (globalThis).pmbSortie;
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      w.postes({ garde: true });
      w.drive.setState({ camera: 'poursuite', director: false, weather: meteo, moment: 'nuit' });
      const fin = performance.now() + 60000;
      while (!w.pret() || Math.abs(w.debug.uniforms.pmbRain.value - (meteo === 'pluie' ? 1 : 0)) > 0.001) {
        if (performance.now() > fin) throw Error('Chargement incomplet');
        await frame();
      }
      w.debug.figer = true;
      const releves = [];
      for (const complet of meteo === 'sec' ? [false] : [true, false]) {
        w.postes({ garde: true, refletVoiture: complet });
        w.debug.seek(1190, 85);
        for (let i = 0; i < 18 || !w.pret(); i++) {
          if (performance.now() > fin) throw Error('Tronçons incomplets');
          await frame();
        }
        const { total, buffers } = w.mesurer();
        const [largeur, hauteur] = buffers.reflection;
        if ((largeur > 0) !== (meteo === 'pluie')) throw Error('Reflet inattendu ou garde de cadence déjà active');
        // Temps GPU sur un cadrage fixe, indépendant de la synchronisation verticale.
        const gpu = await w.gpu(96);
        // On compte un cycle entier de six faces de sonde, répété douze fois.
        const n = 72;
        let appels = 0, triangles = 0, miroirs = 0, cout = 0, debut = 0;
        /** @type {number[]} */
        const durees = [];
        await new Promise(resolve => {
          /** @param {any} gl */
          w.debug.beforeFrame = gl => {
            const info = gl.info;
            const auto = info.autoReset;
            const render = gl.render;
            info.autoReset = false;
            info.reset();
            gl.render = (/** @type {unknown[]} */ ...args) => {
              const cible = gl.getRenderTarget();
              const miroir = largeur && cible?.width === largeur && cible?.height === hauteur;
              const avant = info.render.calls;
              render.apply(gl, args);
              if (miroir) {
                miroirs++;
                cout += info.render.calls - avant;
              }
            };
            w.debug.afterFrame = () => {
              gl.render = render;
              info.autoReset = auto;
              const maintenant = performance.now();
              if (debut) {
                durees.push(maintenant - debut);
                appels += info.render.calls;
                triangles += info.render.triangles;
              } else {
                miroirs = cout = 0;
              }
              debut = maintenant;
              if (durees.length < n) w.debug.pas = 1 / 30;
              else {
                delete w.debug.beforeFrame;
                delete w.debug.afterFrame;
                resolve(undefined);
              }
            };
          };
        });
        durees.sort((a, b) => a - b);
        releves.push({ meteo, complet, total, gpu, miroirs, appelsMiroir: cout / Math.max(1, miroirs),
          appels: appels / n, triangles: Math.round(triangles / n), medianeMs: durees[n / 2], p95Ms: durees[Math.floor(n * 0.95)] });
      }
      return releves;
    }, meteo);
    console.log(JSON.stringify(mesures));
    assert.deepEqual(erreurs, []);
    const [ancien, actuel] = mesures;
    assert.ok(ancien);
    if (meteo === 'pluie') {
      assert.ok(actuel);
      assert.equal(actuel.miroirs, 36);
      assert.equal(ancien.miroirs, actuel.miroirs);
      assert.deepEqual(actuel.total, ancien.total);
      assert.ok(actuel.appelsMiroir < ancien.appelsMiroir && actuel.triangles < ancien.triangles);
    } else assert.equal(ancien.miroirs, 0);
    await page.close();
  }
} finally {
  await browser.close();
}
