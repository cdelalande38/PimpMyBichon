// Deux serveurs Vite locaux, ancienne et nouvelle version. Banc d’écoute
// du V8 avec le lecteur Web Audio du jeu. Les mesures sont imposées, sans radio.
// node tools/captures/comparatif/sons-virage.mjs 4917 4916
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  for (const [phase, port] of [['avant', process.argv[2]], ['apres', process.argv[3]]]) {
    const page = await browser.newPage();
    const base = 'http://localhost:' + port + '/PimpMyBichon/';
    await page.goto(base + 'assets/audio/engines/v8/engine.json');
    const { donnees, coups } = await page.evaluate(async (base) => {
      const { EngineSoundPlayer } = await import(base + 'src/audio/engine/lecteur.ts');
      const { LecteurBruitages, instantRepos } = await import(base + 'src/audio/sfx/route.ts');
      const regles = await import(base + 'src/audio/sfx/regles.ts');
      // Identiques positions des boucles d’ambiance et variantes de freinage.
      Math.random = () => 0.41;
      const coups = /** @type {string[]} */ ([]);
      const route = new LecteurBruitages(/** @param {string} son */ son => coups.push(son), base);
      const v8 = new EngineSoundPlayer(() => {}, base);
      if (await v8.start('v8', { demarreur: false }) !== 'ok') throw Error('V8 indisponible');
      const { ctx, sortie } = v8.audio;
      const prise = ctx.createMediaStreamDestination();
      sortie.connect(prise);
      const capture = new globalThis.MediaRecorder(prise.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 });
      const blocs = /** @type {Blob[]} */ ([]);
      capture.ondataavailable = e => blocs.push(e.data);
      const fin = new Promise(resolve => { capture.onstop = resolve; });
      const attente = /** @param {number} ms */ ms => new Promise(resolve => setTimeout(resolve, ms));
      const instant = instantRepos();
      const sol = { glisse: 0, enAppui: false, vitesseKmh: 0, abri: 0, pluie: 0, neige: 0, mouille: 0, nos: false };
      route.mettreAJour(v8.audio, true, 0.7, sol, instant, 'v8');
      for (let i = 0; i < 80 && !route.contenu; i++) await attente(100);
      if (!route.contenu) throw Error('Pneus indisponibles');
      capture.start();
      const depart = ctx.currentTime;
      for (let i = 0; i < 125; i++) {
        const t = i / 10;
        const serre = t >= 5 && t < 6.6;
        const normal = t >= 2.4 && t < 4.2;
        const angle = 0.37 * Math.max(0, Math.min(1, (t - 7.3) / 0.6, (10 - t) / 0.7));
        const frein = t >= 10.6 && t < 11.6;
        const gaz = t < 2.4 ? 0.98 : t < 7 ? 0.35 : t < 10 ? 0.87 : 0;
        const vitesse = 6 + Math.min(t, 2.4) * 5 - Math.max(0, Math.min(1, t - 10.6)) * 8;
        const rpm = 1400 + Math.min(t, 2.4) * 1400 - (t >= 2.4 ? 1650 : 0) + angle * 4200 - Math.max(0, t - 10.6) * 1050;
        v8.drive(rpm, gaz, 0.1);
        instant.vitesseKmh = sol.vitesseKmh = vitesse * 3.6;
        instant.shifting = i === 24;
        instant.frein = frein;
        instant.accel = frein ? -8 : 0;
        instant.charge = gaz;
        instant.regime = rpm / 5500;
        // La mesure globale inclut la demande au volant, même sans dérive.
        const slip = normal ? 0.48 : serre ? 0.85 : Math.min(1, angle * 3);
        sol.glisse = regles.intensiteDrift?.(angle, vitesse) ?? slip;
        sol.enAppui = regles.virageSerre?.(vitesse, serre ? 7.8 : normal ? 3 : 0, 8, angle);
        route.mettreAJour(v8.audio, true, 0.7, sol, instant, 'v8');
        await attente(1000 * (depart + (i + 1) / 10 - ctx.currentTime));
      }
      capture.stop();
      await fin;
      route.couper();
      v8.dispose();
      const donnees = await new Promise(resolve => {
        const lecteur = new globalThis.FileReader();
        lecteur.onload = () => resolve(String(lecteur.result).split(',')[1]);
        lecteur.readAsDataURL(new Blob(blocs));
      });
      return { donnees, coups };
    }, base);
    console.log(phase, coups);
    if (phase === 'apres') assert.deepEqual(coups, ['rapport', 'derapage-court', 'freinage']);
    const fichier = 'captures/decembre/' + phase + '-virages.mp3';
    writeFileSync(fichier, execFileSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-af', 'afade=t=in:d=0.1,afade=t=out:st=12:d=0.4', '-b:a', '160k', '-f', 'mp3', 'pipe:1'], { input: Buffer.from(donnees, 'base64') }));
    await page.close();
  }
} finally {
  await browser.close();
}
