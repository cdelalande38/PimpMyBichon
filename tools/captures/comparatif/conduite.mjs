/* global location */
// Deux passages manuels au pas fixe. Le moteur, les glissières et le pilote sont ceux du jeu.
// PMB_ANGLE=vulkan node tools/captures/comparatif/conduite.mjs avant|apres|essai
import { chromium } from 'playwright';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const phase = process.argv[2] ?? '';
assert.ok(['avant', 'apres', 'essai'].includes(phase));
const root = resolve('captures/decembre');
const dir = resolve(root, 'conduite', phase);
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  args:
    process.env.PMB_ANGLE === 'vulkan'
      ? ['--enable-features=Vulkan', '--use-angle=vulkan']
      : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  for (const [vehicule, s, moment] of /** @type {const} */ ([
    ['concept', 120, 'nuit'],
    ['van', 380, 'jour'],
  ])) {
    const fichier = resolve(dir, vehicule + '.json');
    if (phase === 'avant' && existsSync(fichier)) continue;
    const page = await browser.newPage({ viewport: { width: 768, height: 432 }, locale: 'fr-FR' });
    /** @type {string[]} */
    const erreurs = [];
    page.on('pageerror', (e) => erreurs.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') {
        console.error(m.text().slice(0, 480));
        erreurs.push(m.text());
      }
    });
    const params = new URLSearchParams({
      carte: 'monaco-circuit',
      vehicule,
      qualite: 'standard',
      propre: '',
      camera: 'poursuite',
      moment,
      meteo: 'sec',
    });
    await page.goto('http://localhost:' + (process.env.PMB_PORT ?? 4916) + '/PimpMyBichon/src/dev/sortie/index.html?' + params);
    await page.locator('.drive-stage[data-conducteur="assis"]').waitFor({ state: 'attached', timeout: 90000 });
    await page.evaluate(
      async ({ s, moment }) => {
        const w = /** @type {any} */ (globalThis).pmbSortie;
        w.drive.setState({ camera: 'poursuite', director: false, weather: 'sec', moment });
        const { livePilot } = await import(new URL('../../state/drive.ts', location.href).href);
        w.debug.seek(s);
        w.debug.figer = true;
        const p = livePilot.current;
        p.reset(s);
        p.motion.speed = 25;
        p.motion.offset = 0;
        w.piloteTest = p;
      },
      { s, moment },
    );
    await page.waitForFunction(() => /** @type {any} */ (globalThis).pmbSortie.pret(), null, { timeout: 90000 });
    const mesures = [];
    for (let i = 0; i < 96; i++) {
      const { png, ...m } = await page.evaluate(async (i) => {
        const w = /** @type {any} */ (globalThis).pmbSortie;
        const pilote = w.piloteTest;
        const steer = i < 5 ? 0.16 : i < 11 ? -0.16 : 0;
        w.drive.setState({ input: { auto: false, assist: false, brake: 0, throttle: 0.55, lane: 0, steer } });
        const png = await new Promise(
          /** @param {(png:string)=>void} resolve */ (resolve) => {
            w.debug.pas = 1 / 24;
            w.debug.afterFrame = (/** @type {{domElement:HTMLCanvasElement}} */ gl) => {
              delete w.debug.afterFrame;
              resolve(gl.domElement.toDataURL('image/png'));
            };
          },
        );
        const m = pilote.motion;
        return {
          png,
          steer,
          s: m.s,
          kmh: m.speed * 3.6,
          roulis: (m.roll * 180) / Math.PI,
          cap: (m.travelYaw * 180) / Math.PI,
          contact: pilote.contact,
        };
      }, i);
      if (i === 42 && phase !== 'avant') {
        const cout = await page.evaluate(() => {
          const w = /** @type {any} */ (globalThis).pmbSortie;
          const effet = w.debug.scene.getObjectByName('etincelles_bord');
          if (!effet?.visible) throw Error('Gerbe absente au contact');
          const actif = w.mesurer().total;
          effet.visible = false;
          const inactif = w.mesurer().total;
          effet.visible = true;
          return { appels: actif.calls - inactif.calls, triangles: actif.triangles - inactif.triangles };
        });
        console.log(vehicule, cout);
        assert.equal(cout.appels, 1);
      }
      mesures.push(m);
      writeFileSync(resolve(dir, vehicule + '-' + i + '.png'), Buffer.from(png.split(',')[1] ?? '', 'base64'));
    }
    assert.deepEqual(erreurs, []);
    const debut = mesures.findIndex((m) => m.contact);
    console.log(
      vehicule,
      debut,
      mesures[debut],
      'minimum',
      Math.min(...mesures.map((m) => m.kmh)),
      'roulis',
      Math.max(...mesures.slice(0, 22).map((m) => Math.abs(m.roulis))),
    );
    assert.ok(debut > 0);
    writeFileSync(fichier, JSON.stringify(mesures));
    await page.close();
  }
} finally {
  await browser.close();
}
