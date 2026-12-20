/* global requestAnimationFrame, location */
// Vite en développement sur 4916. Le banc de la sortie monte le vrai moteur à temps arrêté.
// node tools/captures/comparatif/scenes.mjs avant|essai|apres [nom …]
import { chromium } from 'playwright';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

/** @type {Array<[string, string, string, number, string, string, number, number, number, string?]>} */
const vues = [
  ['sonde-port', 'monaco-ville', 'concept', 1190, 'nuit', 'pluie', 0, 0, 0, 'metallise:125a80'],
  ['sonde-ville', 'monaco-ville', 'concept', 360, 'nuit', 'pluie', 0.66, 0.24, 5.2, 'metallise:007e92'],
  ['miroir', 'monaco-ville', 'concept', 1190, 'nuit', 'pluie', 0, 0, 0, 'metallise:007e92'],
  ['miroir-roues', 'monaco-ville', 'concept', 1210, 'nuit', 'pluie', -0.85, 0.125, 4.4, 'metallise:007e92'],
  ['miroir-van', 'monaco-ville', 'van', 1221, 'jour', 'pluie', -0.93, 0.12, 6.1, 'metallise:005c72'],
  ['fourche', 'miami-beach', 'bobber', 555, 'nuit', 'sec', 2.8, 0.116, 3.04, 'metallise:872532'],
  ['embouts', 'miami-beach', 'concept', 555, 'jour', 'sec', -0.23, -0.008, 3.84, 'metallise:007e92'],
  ['poussee', 'miami-beach', 'concept', 555, 'nuit', 'sec', -0.49, 0.1, 4.96, 'metallise:007e92'],
  ['embouts-van', 'miami-beach', 'van', 554, 'jour', 'sec', -0.29, 0.089, 4.95, 'metallise:872532'],
  ['cretes', 'plateau-matheysin', 'sportive', 236, 'jour', 'sec', -0.84, 0.13, 6.4],
  ['alpages', 'plateau-matheysin', 'concept', 6230, 'jour', 'sec', -0.44, 0.16, 7.6, 'metallise:427bff'],
  ['bassin', 'monaco-ville', 'cox', 1208, 'jour', 'sec', 1.68, 0.20, 15.6, 'metallise:b42a24'],
  ['digue', 'monaco-ville', 'concept', 1220, 'aurore', 'sec', 1.77, 0.255, 10.6, 'metallise:007f8f'],
  ['jantes', 'monaco-ville', 'concept', 1190, 'jour', 'sec', -0.85, 0.125, 4.4, 'metallise:007e92'],
  ['chromes', 'monaco-ville', 'cox', 1192, 'jour', 'sec', 3.74, 0.12, 4.5, 'metallise:b42a24'],
  ['approche', 'plateau-matheysin', 'concept', 230, 'jour', 'sec', 0, 0, 0, 'metallise:007e92'],
  ['parapet', 'plateau-matheysin', 'cox', 260, 'aurore', 'sec', -1.02, 0.225, 7.8, 'metallise:b42a24'],
  ['arches', 'plateau-matheysin', 'van', 265, 'jour', 'sec', 1.26, 0.25, 16, 'metallise:007e92'],
  ['balises', 'plateau-matheysin', 'concept', 260, 'nuit', 'pluie', 0, 0, 0, 'metallise:427bff'],
  ['passerelle', 'monaco-ville', 'concept', 3850, 'jour', 'sec', 0.76, 0.24, 8.3, 'metallise:007e92'],
  ['asphalte', 'plateau-matheysin', 'concept', 230, 'jour', 'sec', 0, 0, 0, 'metallise:007e92'],
  ['averse', 'monaco-circuit', 'concept', 1470, 'jour', 'pluie', 0, 0, 0, 'metallise:007e92'],
  ['chaussees', 'miami-beach', 'cox', 560, 'aurore', 'sec', -0.65, 0.26, 7.8, 'metallise:ad1821'],
  ['zebres', 'monaco-ville', 'concept', 1208, 'jour', 'sec', -0.85, 0.35, 8.6, 'metallise:007e92'],
  ['ruban', 'plateau-matheysin', 'concept', 6300, 'nuit', 'pluie', 0, 0, 0, 'metallise:427bff'],
  ['ombrage', 'monaco-ville', 'concept', 1190, 'jour', 'sec', -0.55, 0.3, 5.5, 'metallise:007e92'],
  ['soleil', 'monaco-ville', 'cox', 1192, 'jour', 'sec', 3.74, 0.23, 5.6, 'metallise:b42a24'],
  ['tubes', 'monaco-ville', 'concept', 1150, 'nuit', 'sec', 1.0, 0.145, 5.45, 'metallise:244457'],
  ['enseigne', 'monaco-ville', 'concept', 1210, 'nuit', 'pluie', 2.4, 0.24, 5.45, 'metallise:184780'],
  ['reflets', 'monaco-ville', 'van', 1221, 'nuit', 'sec', -0.93, 0.12, 6.1, 'metallise:005c72'],
  ['passage', 'monaco-ville', 'concept', 1190, 'jour', 'sec', 0, 0, 0, 'metallise:007e92'],
  ['corniche', 'monaco-ville', 'cox', 1220, 'aurore', 'sec', 1.77, 0.255, 10.6, 'metallise:007f8f'],
  ['jardin', 'monaco-ville', 'concept', 1214, 'jour', 'sec', 1.2, 0.082, 7.8, 'metallise:ad1821'],
  ['lanternes', 'monaco-ville', 'van', 1229, 'nuit', 'pluie', 2.12, 0.09, 9.4, 'metallise:005c72'],
  ['pineraie', 'monaco-circuit', 'van', 2650, 'jour', 'sec', 2.6, 0.19, 11.6, 'metallise:005c72'],
  ['balade', 'monaco-ville', 'concept', 1190, 'jour', 'sec', 0, 0, 0, 'metallise:007e92'],
  ['marquises', 'miami-beach', 'concept', 560, 'nuit', 'pluie', -1.38, 0.084, 10.1, 'metallise:007e92'],
  ['galerie', 'miami-beach', 'cox', 543, 'aurore', 'sec', -1.98, 0.125, 8.6, 'metallise:aa2432'],
  ['arcades', 'monaco-ville', 'cox', 1208, 'nuit', 'pluie', 3.74, 0.16, 8.4, 'metallise:b42a24'],
  ['vitrines', 'monaco-ville', 'van', 1215, 'jour', 'sec', -2.29, 0.112, 8.6, 'metallise:005c72'],
  ['pavage', 'monaco-circuit', 'concept', 169, 'nuit', 'sec', 0, 0, 0, 'metallise:007e92'],
  ['calandre', 'miami-beach', 'van', 569, 'jour', 'sec', 3.46, 0.058, 4.93, 'metallise:007f8f'],
  ['hayon', 'miami-beach', 'van', 554, 'jour', 'sec', -0.25, 0.11, 4.82, 'metallise:872532'],
  ['fourgon', 'monaco-ville', 'van', 1220, 'jour', 'sec', 1.99, 0.061, 6.7, 'metallise:005c72'],
  ['phares', 'miami-beach', 'cox', 569, 'jour', 'sec', 3.42, 0.054, 3.78, 'metallise:007f8f'],
  ['poupe', 'miami-beach', 'cox', 554, 'jour', 'sec', -0.22, 0.102, 3.62, 'metallise:872532'],
  ['joncs', 'monaco-ville', 'cox', 1220, 'jour', 'sec', 1.91, 0.048, 5.2, 'metallise:005c72'],
  ['deco', 'miami-beach', 'concept', 560, 'aurore', 'sec', -1.35, 0.045, 10.1, 'metallise:007e92'],
  ['neons', 'miami-beach', 'cox', 543, 'nuit', 'pluie', -1.98, 0.058, 8.6, 'metallise:aa2432'],
  ['bitume', 'miami-beach', 'concept', 555, 'jour', 'sec', 0, 0, 0, 'metallise:007e92'],
  ['dunes', 'miami-beach', 'concept', 560, 'aurore', 'sec', 1.54, 0.12, 8.6, 'metallise:007e92'],
  ['palmiers', 'miami-beach', 'concept', 600, 'nuit', 'pluie', 2.64, 0.1, 7.2, 'candy:ff2d70'],
  ['riviera', 'monaco-ville', 'cox', 1220, 'nuit', 'pluie', 3.64, 0.12, 6.8, 'metallise:00bba8'],
  ['lacets', 'plateau-matheysin', 'concept', 6300, 'nuit', 'pluie', -0.44, 0.16, 7.6, 'metallise:427bff'],
  ['van', 'monaco-circuit', 'van', 2650, 'jour', 'sec', 2.6, 0.16, 9.2],
  ['bobber', 'miami-beach', 'bobber', 560, 'jour', 'sec', 2.05, 0.13, 4.7],
  ['sportive', 'plateau-matheysin', 'sportive', 230, 'jour', 'sec', -0.6, 0.18, 5],
  ['pilote', 'miami-beach', 'bobber', 552, 'jour', 'sec', 2.01, 0.008, 2.74],
  ['belvedere', 'monaco-ville', 'cox', 1220, 'aurore', 'sec', 1.66, 0.105, 9.4, 'metallise:007f8f'],
  ['perles', 'monaco-ville', 'cox', 1220, 'nuit', 'pluie', 2.45, 0.37, 4.65, 'metallise:007f8f'],
  ['vernis', 'miami-beach', 'concept', 577, 'aurore', 'pluie', 2.36, 0.38, 5.32, 'metallise:a33126'],
  ['palmes', 'miami-beach', 'concept', 560, 'aurore', 'sec', 1.54, 0.12, 8.6, 'metallise:007e92'],
  ['canopee', 'miami-beach', 'bobber', 613, 'jour', 'sec', 1.88, 0.033, 4.05],
  ['lagune', 'miami-beach', 'concept', 560, 'jour', 'sec', 1.54, 0.12, 8.6, 'metallise:007e92'],
  ['ocean', 'miami-beach', 'concept', 626, 'jour', 'sec', 2.26, 0.075, 7.6, 'metallise:ed6221'],
  ['embruns', 'miami-beach', 'concept', 600, 'nuit', 'pluie', 2.64, 0.1, 7.2, 'candy:ff2d70'],
  ['sillage', 'miami-beach', 'concept', 567, 'nuit', 'pluie', 0.51, 0.115, 8.6, 'metallise:007e92'],
  ['terrasses', 'monaco-ville', 'cox', 1208, 'jour', 'sec', 3.74, 0.16, 8.4, 'metallise:b42a24'],
  ['boulevard', 'monaco-ville', 'cox', 1220, 'nuit', 'pluie', 3.64, 0.12, 6.8, 'metallise:00bba8'],
  ['poursuite', 'monaco-circuit', 'concept', 1470, 'jour', 'pluie', 0, 0, 0, 'metallise:007e92'],
  ['quai', 'monaco-circuit', 'van', 2650, 'jour', 'sec', 2.6, 0.23, 12.5],
  ['versants', 'plateau-matheysin', 'sportive', 236, 'jour', 'sec', -0.84, 0.13, 6.4],
  ['promenade', 'miami-beach', 'concept', 560, 'jour', 'sec', 1.54, 0.12, 8.6, 'metallise:007e92'],
  ['avenue', 'monaco-ville', 'cox', 1208, 'jour', 'sec', 3.74, 0.16, 8.4, 'metallise:b42a24'],
];
const origine = 'http://localhost:' + (process.env.PMB_PORT ?? '4916') + '/PimpMyBichon/';
const prise = process.argv[2] ?? '';
assert.ok(['avant', 'apres', 'essai'].includes(prise));
const dossier = resolve(process.env.PMB_CAPTURES ?? 'captures/decembre');
const largeur = process.env.PMB_PORTRAIT ? 390 : 1200;
const hauteur = process.env.PMB_PORTRAIT ? 844 : 675;
mkdirSync(dossier, { recursive: true });
const args = process.env.PMB_ANGLE === 'vulkan' ? ['--enable-features=Vulkan', '--use-angle=vulkan'] :
  ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args });
try {
  for (const [nom, carte, vehicule, s, reference, meteo, yaw, pitch, distance, peinture] of vues) {
    if (process.argv.length > 3 && !process.argv.slice(3).includes(nom)) continue;
    const moment = prise !== 'avant' && ['lagune', 'ocean'].includes(nom) ? 'aurore' : reference;
    const fichier = resolve(dossier, prise + '-' + nom + (process.env.PMB_PORTRAIT ? '-portrait.png' : '-pc.png'));
    if (prise === 'avant' && existsSync(fichier)) continue;
    const page = await browser.newPage({ viewport: { width: 384, height: 216 }, locale: 'fr-FR' });
    /** @type {string[]} */
    const erreurs = [];
    page.on('pageerror', (e) => { erreurs.push(e.message); console.error(nom, e.message); });
    page.on('requestfailed', (r) => console.error(nom, r.url(), r.failure()));
    page.on('console', (m) => {
      if (m.type() === 'error') {
        erreurs.push(m.text());
        console.error(nom, m.text().slice(0, 1000));
      }
    });
    const params = new URLSearchParams({ carte, vehicule, qualite: process.env.PMB_QUALITE ?? 'max', propre: '', camera: 'orbite', moment, meteo, peinture: peinture ?? '' });
    await page.goto(origine + 'src/dev/sortie/index.html?' + params, { timeout: 90000 });
    await page.locator('body[data-sortie-prete],body[data-sortie-erreur]').waitFor({ state: 'attached', timeout: 120000 });
    if (await page.getAttribute('body', 'data-sortie-erreur')) throw Error(await page.locator('body').innerText());
    console.log(nom, 'scène chargée');
    await page.locator('.drive-stage[data-conducteur="assis"]').waitFor({ state: 'attached', timeout: 120000 });
    console.log(nom, 'pilote à bord');
    await page.evaluate(
      async (p) => {
        const w = /** @type {any} */ (globalThis).pmbSortie;
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
        w.postes({ gouttes: true, garde: true });
        if (p.peinture) w.peindre(...p.peinture.split(':'));
        w.drive.setState({ camera: 'orbite', moment: p.moment, weather: p.meteo });
        w.drive.getState().setOrbit(p.orbite);
        const debut = performance.now();
        while (
          Math.abs(w.debug.uniforms.pmbJour.value - (p.moment === 'nuit' ? 0 : 1)) > 0.001 ||
          Math.abs(w.debug.uniforms.pmbRain.value - (p.meteo === 'pluie' ? 1 : 0)) > 0.001
        ) {
          if (performance.now() - debut > 60000) throw Error('Météo inattendue');
          await frame();
        }
        w.debug.seek(p.s);
        w.debug.figer = true;
        const limite = performance.now() + 90000;
        for (let i = 0; i < 3 || !w.pret(); i++) {
          if (performance.now() > limite) throw Error('Chargement incomplet');
          await frame();
        }
        // Un cycle de sonde complet après le chargement du dernier tronçon.
        for (let i = 0; i < 10; i++) await frame();
      },
      { s, peinture, moment, meteo, orbite: { yaw, pitch, distance } },
    );
    if (nom === 'fourche') {
      // Braquer au pas à l’arrêt sur le banc. La fourche et les roues sont posées par le moteur.
      await page.evaluate(async (id) => {
        const { useBuilds } = await import(new URL('../../state/builds.ts', location.href).href);
        const { livePilot } = await import(new URL('../../state/drive.ts', location.href).href);
        useBuilds.getState().setPart(id, 'neon_roues', 'fixe');
        Object.defineProperty(livePilot.current.motion, 'steer', { get: () => 0.4, set: () => {} });
      }, vehicule);
      await page.locator('.drive-stage[data-neons*="roues"]').waitFor({ timeout: 10000 });
    }
    if (nom === 'poussee') {
      // Même instant du jet dans les deux prises, indépendamment du temps de chargement.
      await page.evaluate(async () => {
        const { liveNos } = await import(new URL('../../data/nos.ts', location.href).href);
        Object.defineProperty(liveNos, 'force', { get: () => 1, set: () => {} });
        const w = /** @type {any} */ (globalThis).pmbSortie;
        const jet = w.debug.scene.getObjectByName('nos_dard');
        const temps = jet.material.uniforms.uTemps;
        Object.defineProperty(temps, 'value', { get: () => 0.32, set: () => {} });
      });
      await page.locator('.drive-stage[data-nos-flamme="oui"]').waitFor({ timeout: 5000 });
    }
    if (['sonde-port', 'miroir', 'poursuite', 'bitume', 'pavage', 'balade', 'passage', 'approche', 'balises', 'asphalte', 'averse', 'ruban'].includes(nom)) {
      // La caméra dépend des secondes précédentes. Rejouer l’approche du
      // virage à 30 Hz avec le vrai pilote et son rail, décor déjà chargé.
      const distance = await page.evaluate(async (point) => {
        const w = /** @type {any} */ (globalThis).pmbSortie;
        const moduleDuJeu = (/** @type {string} */ chemin) => import(new URL('../../' + chemin, location.href).href);
        const { livePilot } = await moduleDuJeu('state/drive.ts');
        const { createPose } = await moduleDuJeu('drive/rail.ts');
        const { chase, followChase } = await moduleDuJeu('drive/cameras.ts');
        w.drive.setState({ camera: 'poursuite', director: false });
        w.debug.seek(point - 40);
        const pilote = livePilot.current;
        const pose = createPose();
        const horloge = chase.time;
        chase.time = Number.NaN;
        for (let i = 0; i < 600 && pilote.motion.s < point; i++) {
          const m = pilote.step(1 / 30, w.drive.getState().input, 'car');
          pilote.rail.poseAt(m.s, pose);
          followChase({ heading: pose.heading + (m.yaw ?? 0) }, m, pilote.rail, i / 30);
        }
        chase.time = horloge;
        return pilote.motion.s;
      }, s);
      assert.ok(Math.abs(distance - s) < 0.5, 'Point de comparaison en poursuite');
      console.log(nom, 'virage à', distance);
    }
    await page.setViewportSize({ width: largeur, height: hauteur });
    // Après le changement de caméra, laisser la sonde terminer le cycle
    // en cours et en refaire deux dans le cadrage définitif.
    if (nom.startsWith('sonde-')) await page.evaluate(async () => {
      for (let i = 0; i < 18; i++) await new Promise(resolve => requestAnimationFrame(resolve));
    });
    // Lire l'image juste après la passe finale, avant que WebGL efface son tampon.
    const { mesures, png } = await page.evaluate(async ({ largeur, hauteur }) => {
      const w = /** @type {any} */ (globalThis).pmbSortie;
      const png = await new Promise(
        /** @param {(png:string) => void} resolve */ (resolve, reject) => {
          let n = 0;
          const attente = setTimeout(() => reject(Error('Le rendu tarde à arriver')), 120000);
          w.debug.afterFrame = (/** @type {{domElement:HTMLCanvasElement}} */ gl) => {
            if (gl.domElement.width !== largeur || gl.domElement.height !== hauteur || ++n < 4) return;
            delete w.debug.afterFrame;
            clearTimeout(attente);
            resolve(gl.domElement.toDataURL('image/png'));
          };
        },
      );
      return { mesures: w.mesurer(), png };
    }, { largeur, hauteur });
    assert.equal(mesures.wheels, ['bobber', 'sportive'].includes(vehicule) ? 2 : 4, nom + ' roues');
    assert.equal(await page.getAttribute('.drive-stage', 'data-conducteur'), 'assis');
    const pixels = Buffer.from(png.split(',')[1] ?? '', 'base64');
    assert.equal(pixels.readUInt32BE(16), largeur);
    assert.equal(pixels.readUInt32BE(20), hauteur);
    assert.deepEqual(erreurs, []);
    assert.ok(mesures.total.triangles > mesures.decor.triangles);
    writeFileSync(fichier, pixels, { flag: prise === 'avant' ? 'wx' : 'w' });
    console.log(nom, JSON.stringify(mesures));
    await page.close();
  }
} finally {
  await browser.close();
}
