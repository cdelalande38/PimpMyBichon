/* global requestAnimationFrame */
// Relevé réel des passes du rendu de conduite, serveur Vite local sur 4916.
// Pour relever le moteur précédent, PMB_AVANT=1 PMB_PORT=4917 sur sa copie Vite.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const b = await chromium.launch({ args: ['--enable-features=Vulkan', '--use-angle=vulkan'] });
try {
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 250)); });
  const params = new URLSearchParams({ carte: 'monaco-ville', vehicule: 'concept', qualite: 'standard', propre: '', camera: 'poursuite', s: '1190', meteo: 'pluie', moment: 'nuit' });
  await page.goto('http://localhost:' + (process.env.PMB_PORT ?? '4916') + '/PimpMyBichon/src/dev/sortie/index.html?' + params);
  await page.locator('.drive-stage[data-conducteur="assis"]').waitFor({ state: 'attached', timeout: 90000 });
  for (const s of [1190, 360]) {
    const report = await page.evaluate(async s => {
      const w = /** @type {any} */ (globalThis).pmbSortie;
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      w.postes({ garde: true });
      w.drive.setState({ camera: 'poursuite', director: false, weather: 'pluie', moment: 'nuit' });
      const fin = performance.now() + 60000;
      while (!w.pret() || Math.abs(w.debug.uniforms.pmbRain.value - 1) > 0.001) {
        if (performance.now() > fin) throw Error('Chargement incomplet');
        await frame();
      }
      w.debug.figer = true;
      w.debug.seek(s, 85);
      for (let i = 0; i < 36 || !w.pret(); i++) {
        if (performance.now() > fin) throw Error('Tronçons incomplets');
        await frame();
      }
      const { buffers } = w.mesurer();
      const [largeur, hauteur] = buffers.reflection;
      if (!largeur) throw Error('Reflet absent');
      const n = 144;
      const stats = /** @type {{face:number, miroir:boolean, cout:number, appels:number, triangles:number, filtre:boolean, gpu:number}[]} */ ([]);
      await new Promise(resolve => {
        w.debug.beforeFrame = (/** @type {any} */ gl) => {
          const info = gl.info;
          const auto = info.autoReset;
          const render = gl.render;
          const ctx = gl.getContext();
          const ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
          const q = ext && ctx.createQuery();
          const version = w.debug.scene.environment.pmremVersion;
          if (q) ctx.beginQuery(ext.TIME_ELAPSED_EXT, q);
          info.autoReset = false;
          info.reset();
          const mesure = { face: -1, miroir: false, cout: 0, appels: 0, triangles: 0, filtre: false, gpu: 0 };
          gl.render = (/** @type {unknown[]} */ ...args) => {
            const cible = gl.getRenderTarget();
            // Three emploie aussi une cible cubique interne pendant le filtrage.
            const face = cible?.texture === w.debug.scene.environment;
            const avant = info.render.calls;
            if (face) mesure.face = gl.getActiveCubeFace();
            if (cible?.width === largeur && cible?.height === hauteur) mesure.miroir = true;
            render.apply(gl, args);
            if (face) mesure.cout += info.render.calls - avant;
          };
          w.debug.afterFrame = () => {
            gl.render = render;
            info.autoReset = auto;
            mesure.filtre = w.debug.scene.environment.pmremVersion !== version;
            mesure.appels = info.render.calls;
            mesure.triangles = info.render.triangles;
            stats.push(mesure);
            if (q) {
              ctx.endQuery(ext.TIME_ELAPSED_EXT);
              const lire = () => {
                if (!ctx.getQueryParameter(q, ctx.QUERY_RESULT_AVAILABLE)) return void requestAnimationFrame(lire);
                if (!ctx.getParameter(ext.GPU_DISJOINT_EXT)) mesure.gpu = ctx.getQueryParameter(q, ctx.QUERY_RESULT) / 1e6;
                ctx.deleteQuery(q);
              };
              requestAnimationFrame(lire);
            }
            if (stats.length < n) w.debug.pas = 1 / 30;
            else {
              delete w.debug.beforeFrame;
              delete w.debug.afterFrame;
              resolve(undefined);
            }
          };
        };
      });
      for (let i=0;i<12;i++) await frame();
      return stats;
    }, s);
    const total = (/** @type {typeof report} */ lignes) => {
      const gpu = lignes.map(m => m.gpu).filter(Boolean).sort((a,b) => a-b);
      const appels = lignes.map(m => m.appels);
      return { images: lignes.length, miroirs: lignes.filter(m => m.miroir).length, filtres: lignes.filter(m => m.filtre).length, appels: +(appels.reduce((a,b)=>a+b,0)/lignes.length).toFixed(1), pic: Math.max(...appels), triangles: Math.round(lignes.reduce((a,m)=>a+m.triangles,0)/lignes.length), gpu: gpu.length, mediane: gpu[gpu.length >> 1]?.toFixed(2), p95: gpu[Math.floor(gpu.length*0.95)]?.toFixed(2) };
    };
    console.log(JSON.stringify({ s, tous: total(report), cumul: report.filter(m=>m.miroir && m.filtre).length, faces: Array.from({length:6}, (_, i)=>total(report.filter(m=>m.face===i))) }));
    assert.equal(report.filter(m=>m.miroir).length,72);
    assert.equal(report.filter(m=>m.filtre).length,24);
    for (let i = 0; i < 6; i++) assert.equal(report.filter(m => m.face === i).length, 24);
    if (!process.env.PMB_AVANT) {
      assert.ok(report.every(m => !m.miroir || !m.filtre));
      assert.ok(report.every(m => m.filtre === (m.face === 2)));
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
