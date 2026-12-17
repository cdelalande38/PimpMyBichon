// Les deux prises de conduite.mjs partagent les mêmes commandes à 24 Hz.
// node tools/captures/comparatif/film.mjs [--dry-run]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const cwd = 'captures/decembre';
const sec = (/** @type {number} */ image) => '0:00:0' + (Math.floor((image * 100) / 24) / 100).toFixed(2);
let ass = `[Script Info]
ScriptType: v4.00+
PlayResX: 1536
PlayResY: 616
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Trace,DejaVu Sans,32,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
/** @param {number} a @param {number} b @param {number} x @param {number} y @param {number} taille @param {string} texte @param {string} [couleur] */
function ligne(a, b, x, y, taille, texte, couleur = 'FFFFFF') {
  ass += 'Dialogue: 0,' + sec(a) + ',' + sec(b) + ',Trace,,0,0,0,,{\\pos(' + x + ',' + y + ')\\fs' + taille + '\\c&H' + couleur + '&}' + texte + '\n';
}
const or = '40CCFF';
/** @type {string[]} */
const sources = [];
const essai = process.argv.includes('--dry-run');
for (const [n, auto, nom, repere] of /** @type {const} */ ([
  [0, 'concept', 'Coupé de nuit', 40],
  [1, 'van', 'Van de jour', 42],
])) {
  const debut = n * 96;
  ligne(debut, debut + 96, 768, 38, 27, 'MONACO    /    ' + nom.toUpperCase());
  const prises = ['avant', 'apres'].map((phase, k) => {
    sources.push('-framerate', '24', '-i', 'conduite/' + phase + '/' + auto + '-%d.png');
    const base = cwd + '/conduite/' + phase + '/' + auto;
    const sortie = cwd + '/' + phase + '-contact-' + auto + '-pc.png';
    if (!essai && (phase === 'apres' || !existsSync(sortie))) copyFileSync(base + '-' + repere + '.png', sortie);
    const mesures = JSON.parse(readFileSync(base + '.json', 'utf8'));
    assert.equal(mesures.length, 96);
    const x = 384 + 768 * k;
    ligne(debut, debut + 96, x, 38, 34, k ? 'APRÈS' : 'AVANT', k ? or : 'E8E4E2');
    for (let i = 0; i < 96; i++) {
      const m = mesures[i];
      ligne(debut + i, debut + i + 1, x - 197, 546, 47, Math.round(m.kmh) + ' km/h', k ? or : 'FFFFFF');
      ligne(debut + i, debut + i + 1, x + 160, 546, 26, m.contact ? 'CONTACT' : 'SUR LA PISTE', m.contact ? '7098FF' : 'C9BEB8');
    }
    const max = Math.max(...mesures.slice(0, 22).map((/** @type {{roulis:number}} */ m) => Math.abs(m.roulis)));
    ligne(debut, debut + 96, x, 592, 22, 'Roulis maximal sur les deux corrections initiales   ' + max.toFixed(2).replace('.', ',') + '°', 'DAD2CE');
    return mesures;
  });
  assert.deepEqual(
    prises[0].map((/** @type {{steer:number}} */ m) => m.steer),
    prises[1].map((/** @type {{steer:number}} */ m) => m.steer),
  );
}
const args = [
  '-loglevel',
  'error',
  ...sources,
  '-filter_complex_threads',
  '2',
  '-filter_complex',
  '[0:v][1:v]hstack[a];[2:v][3:v]hstack[b];[a][b]concat=n=2:v=1:a=0,pad=1536:616:0:76:color=0x100f19,drawbox=x=766:y=76:w=4:h=432:c=0x100f19:t=fill,ass=conduite/mesures.ass,format=yuv420p',
  '-an',
  '-c:v',
  'libx264',
  '-threads',
  '3',
  '-crf',
  '17',
  '-movflags',
  '+faststart',
  '-y',
  'conduite.mp4',
];
if (essai) console.log(JSON.stringify({ cwd, args }));
else {
  writeFileSync(cwd + '/conduite/mesures.ass', ass);
  execFileSync('ffmpeg', args, { cwd, stdio: 'inherit' });
}
