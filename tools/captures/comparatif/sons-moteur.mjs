// Vite local. Même accélération, passage et lever de pied sur les cinq jeux de prises.
// node tools/captures/comparatif/sons-moteur.mjs avant 4916
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const phase = process.argv[2] ?? '';
assert.ok(['avant', 'apres', 'essai'].includes(phase));
const base = 'http://localhost:' + (process.argv[3] ?? 4916) + '/PimpMyBichon/';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  await page.goto(base + 'assets/audio/engines/v8/engine.json');
  for (const famille of ['diesel-turbo', 'v8', 'quatre-a-plat', 'bicylindre-v', 'quatre-en-ligne-moto']) {
    const fichier = 'captures/decembre/' + phase + '-moteur-' + famille + '.mp3';
    if (phase === 'avant' && existsSync(fichier)) continue;
    const donnees = await page.evaluate(async ({ base, famille }) => {
      const { EngineSoundPlayer } = await import(base + 'src/audio/engine/lecteur.ts');
      const moteur = new EngineSoundPlayer(() => {}, base);
      if (await moteur.start(famille, { demarreur: false }) !== 'ok') throw Error(famille);
      const { ctx, sortie } = moteur.audio;
      const prise = ctx.createMediaStreamDestination();
      sortie.connect(prise);
      const capture = new globalThis.MediaRecorder(prise.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 });
      const blocs = /** @type {Blob[]} */ ([]);
      capture.ondataavailable = e => blocs.push(e.data);
      const fin = new Promise(resolve => { capture.onstop = resolve; });
      const { min, max } = moteur.range;
      capture.start();
      const depart = ctx.currentTime;
      for (let i = 0; i < 160; i++) {
        const t = i / 20;
        const gaz = t >= 1 && t < 3.5 || t >= 3.75 && t < 5.5;
        const regime = t < 1 ? 0 : t < 3.5 ? (t - 1) * 0.34 : t < 3.75 ? 0.85 - (t - 3.5) * 1.4
          : t < 5.5 ? 0.5 + (t - 3.75) * 0.2 : 0.85 - (t - 5.5) * 0.3;
        moteur.drive(min + (max - min) * regime, gaz ? 1 : 0, 0.05);
        await new Promise(resolve => setTimeout(resolve, 1000 * (depart + (i + 1) / 20 - ctx.currentTime)));
      }
      capture.stop();
      await fin;
      moteur.dispose();
      return new Promise(resolve => {
        const lecteur = new globalThis.FileReader();
        lecteur.onload = () => resolve(String(lecteur.result).split(',')[1]);
        lecteur.readAsDataURL(new Blob(blocs));
      });
    }, { base, famille });
    writeFileSync(fichier, execFileSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-af', 'afade=t=in:d=0.1,afade=t=out:st=7.6:d=0.35', '-b:a', '160k', '-f', 'mp3', 'pipe:1'], { input: Buffer.from(donnees, 'base64') }));
    console.log(fichier);
  }
} finally {
  await browser.close();
}
