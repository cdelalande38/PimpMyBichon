// Lecteur des sons de moteur (§ 9) : des enregistrements réels. Au ralenti, une boucle ; dans les tours,
// de vraies montées et de vrais levers de pied rejoués cycle par cycle au régime voulu (./cycles.ts, dans le
// fil audio). La voix suit la préparation du véhicule (src/data/voixMoteur.ts) : ouverture, grain, grosseur,
// galop, admission, turbo, pétarades. Aucune source synthétique (contrôle : tests/unit/sons-lecteur.test.ts
// et npm run audio:check). Rien ne tourne moteur coupé : sources arrêtées, minuterie levée, contexte
// suspendu. Contexte à part de la radio (élément audio) : les deux se mélangent sans se couper.
// shortcut: sans AudioWorklet (navigateur d'avant 2021), le ralenti seul, accordé à ± 25 % ; un repli en boucles si un tel téléphone se présente.
//
// Au garage : démarrer, ralenti tant qu'on le laisse, coup de gaz à l'appui (le régime monte tant
// qu'on appuie, retombe quand on lâche), couper. Depuis une autre scène : `drive(régime, charge,
// glissé)` (le régime glisse vers la cible en `glissé` secondes, entre deux mesures espacées),
// `setLevel(volume)` (volume d'ensemble, en rampe, sans toucher à la hauteur), démarrage sans le
// démarreur enregistré (véhicule déjà lancé).
//
// Second moteur (l'adversaire du duel, src/drive/adversaire/son.ts) : un lecteur « invité » (`hote`) joue dans
// le contexte du moteur du joueur et sort par son limiteur, sans ligne d'échappement ; son bus passe par une
// coupure des aigus et un placement gauche-droite (`placer`). Il ne suspend ni ne ferme jamais le contexte
// qu'il emprunte. Ses sons sont téléchargés et décodés pour lui (son propre cache).

import { VOIX_ORIGINE } from '../../data/voixMoteur.ts';
import { marquesCycles, type BanqueCycles } from './cycles.ts';
import urlCycles from './cycles.worklet.ts?worker&url';
import { brancherEchappement, echappementSon, type ChaineEchappement } from './echappement.ts';
import { dbToGain, galop, niveauTours, ouvertureAdmission, partCycles, plageMoteur, playbackRateFor, stepRpm, suivreCharge, suivrePression } from './mix.ts';
import { engineFileUrl, parseEngineManifest, type EngineLoop, type EngineOneShot, type EngineSoundManifest } from './manifeste.ts';

/** État du moteur, lu par l'interface et posé en attribut data-moteur. */
export type EngineState = 'coupe' | 'demarrage' | 'ralenti' | 'charge' | 'coupure';

/** Cadence de la mise à jour des gains et des accords, moteur tournant (ms). */
const TICK_MS = 40;
/** Constante de temps des rampes de gain et d'accord (s). */
const SMOOTH = 0.05;
/** Constante de temps du régime et de la charge donnés aux cycles (s) : aucune marche entre deux mises à jour. */
const SUIVI = 0.022;
/** Niveau des cycles et du ralenti dans le bus (les prises sont égalisées à la fabrication). */
const NIVEAU_CYCLES = 1.7;
const NIVEAU_RALENTI = 0.9;
/** Turbo : niveau du sifflement, et force à partir de laquelle il décharge au lever de pied. */
const NIVEAU_TURBO = 0.5;
const TURBO_DECHARGE = 0.45;
/** Bascule du démarrage vers la boucle de ralenti : au plus tard à 5 s, fondu de 1 s. */
const START_HANDOFF = 5;
const START_FADE = 1;
/** Fondu des boucles à la coupure (s). */
const STOP_FADE = 0.5;
/** Volume du bus moteur. */
const BUS_GAIN = 0.85;
/** Fondu de la coupure nette (s) : assez court pour être net, assez long pour ne pas claquer. */
const CUT_FADE = 0.04;

interface LoopVoice {
  loop: EngineLoop;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/** Le moteur dans les tours : le lecteur par cycles et son gain. */
interface CyclesVoice {
  node: AudioWorkletNode;
  gain: GainNode;
}

interface Loaded {
  manifest: EngineSoundManifest;
  buffers: Map<string, AudioBuffer>;
  /** Banque de cycles prête à jouer ; absente : le ralenti seul. */
  banque?: BanqueCycles;
  plage: { min: number; max: number };
}

/** Le lecteur par cycles se charge une fois par contexte audio (l'adversaire partage celui du joueur). */
const modules = new WeakMap<BaseAudioContext, Promise<void>>();
function moduleCycles(ctx: BaseAudioContext): Promise<void> {
  const connu = modules.get(ctx);
  if (connu) return connu;
  const charge = ctx.audioWorklet ? ctx.audioWorklet.addModule(urlCycles) : Promise.reject(new Error('sans AudioWorklet'));
  modules.set(ctx, charge);
  charge.catch(() => modules.delete(ctx));
  return charge;
}

export class EngineSoundPlayer {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  /** Grondement d'admission (cloche du médium, à l'accélération). */
  private corps: BiquadFilterNode | null = null;
  private admission: BiquadFilterNode | null = null;
  /** Sortie commune (limiteur vers les haut-parleurs) : le moteur et les bruitages de route y passent. */
  private master: DynamicsCompressorNode | null = null;
  /** Ligne d'échappement entre le bus et le limiteur (./echappement.ts). */
  private exhaust: ChaineEchappement | null = null;
  private readonly cache = new Map<string, Promise<Loaded | null>>();
  private current: Loaded | null = null;
  /** Boucles de ralenti : celle d'origine, et celle du moteur préparé quand la famille en a une. */
  private voices: LoopVoice[] = [];
  private cycles: CyclesVoice | null = null;
  private turbo: LoopVoice | null = null;
  /** Pression du turbo, de 0 à 1. */
  private pression = 0;
  /** Sons ponctuels en cours et leur gain. */
  private readonly shots = new Map<AudioBufferSourceNode, GainNode>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private timeouts: ReturnType<typeof setTimeout>[] = [];
  private rpm = 0;
  private pressed = false;
  private loadLevel = 0.3;
  /** Pilotage externe : régime visé, charge, et glissé depuis `from` à partir de `at` (temps du contexte) en `glide` s. */
  private external: { rpm: number; load: number; from: number; at: number; glide: number; rupteur: boolean } | null = null;
  /** Volume d'ensemble, de 0 à 1 (le curseur « Moteur »). */
  private level = 1;
  private state: EngineState = 'coupe';
  /** Change à chaque coupure : une étape asynchrone d'un démarrage abandonné s'arrête là. */
  private run = 0;

  private readonly onState: (state: EngineState) => void;
  private readonly base: string;
  /** Lecteur invité : le contexte et la sortie du moteur du joueur (null tant qu'il n'est pas né). */
  private readonly hote: (() => { ctx: AudioContext; sortie: AudioNode } | null) | null;
  /** Invité : coupure des aigus et placement gauche-droite, entre son bus et la sortie de l'hôte. */
  private voile: BiquadFilterNode | null = null;
  private place: StereoPannerNode | null = null;
  /** Invité : taux de lecture d'ensemble (effet d'approche et d'éloignement), 1 : aucun. */
  private pitch = 1;

  constructor(onState: (state: EngineState) => void, base: string = import.meta.env.BASE_URL, hote: (() => { ctx: AudioContext; sortie: AudioNode } | null) | null = null) {
    this.onState = onState;
    this.base = base;
    this.hote = hote;
  }

  get engineState(): EngineState {
    return this.state;
  }

  private setState(state: EngineState): void {
    if (this.state === state) return;
    this.state = state;
    this.onState(state);
  }

  /** Contexte audio, créé au premier geste (le navigateur l'exige), repris s'il dormait. */
  private context(): AudioContext {
    const hote = this.ctx ? null : this.hote?.();
    if (hote) {
      const bus = hote.ctx.createGain();
      bus.gain.value = BUS_GAIN * this.level;
      const voile = hote.ctx.createBiquadFilter();
      voile.type = 'lowpass';
      voile.frequency.value = 20000;
      const place = hote.ctx.createStereoPanner();
      bus.connect(voile).connect(place).connect(hote.sortie);
      this.ctx = hote.ctx;
      this.bus = bus;
      this.voile = voile;
      this.place = place;
    }
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 4;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.2;
      const bus = ctx.createGain();
      bus.gain.value = BUS_GAIN * this.level;
      // Seul le moteur qui tourne passe par l’admission. Démarreur, coupure et pétarades restent intacts.
      this.admission = ctx.createBiquadFilter();
      this.admission.type = 'lowpass';
      this.admission.Q.value = -3;
      this.admission.frequency.value = 20000;
      this.corps = ctx.createBiquadFilter();
      this.corps.type = 'peaking';
      this.corps.Q.value = 0.8;
      this.admission.connect(this.corps).connect(bus);
      // Le bus passe par la ligne d'échappement choisie (égalisation, saturation douce), puis le limiteur.
      this.exhaust = brancherEchappement(ctx, bus, limiter);
      limiter.connect(ctx.destination);
      this.ctx = ctx;
      this.bus = bus;
      this.master = limiter;
    }
    return this.ctx;
  }

  /**
   * Contexte audio et sortie commune, une fois le contexte né (premier démarrage) : les bruitages
   * de route (src/audio/sfx/) s'y branchent, à côté du bus du moteur. Null avant.
   */
  get audio(): { ctx: AudioContext; sortie: AudioNode } | null {
    return this.ctx && this.master ? { ctx: this.ctx, sortie: this.master } : null;
  }

  /** Télécharge le manifeste et les sons d'une famille (une fois), puis les décode. */
  private load(famille: string): Promise<Loaded | null> {
    const known = this.cache.get(famille);
    if (known) return known;
    const ctx = this.context();
    const pending = (async () => {
      const response = await fetch(engineFileUrl(this.base, famille, 'engine.json'));
      if (!response.ok) throw new Error(`engine.json : ${response.status}`);
      const parsed = parseEngineManifest(await response.json());
      if ('problems' in parsed) throw new Error(parsed.problems.join(' ; '));
      const manifest = parsed.manifest;
      const files = new Map<string, string | undefined>([
        ...manifest.boucles.map((loop) => [loop.fichier, loop.empreinte] as const),
        ...manifest.ponctuels
          .filter((shot) => ['start', 'stop', 'decharge'].includes(shot.emplacement))
          .map((shot) => [shot.fichier, shot.empreinte] as const),
        ...(manifest.cycles ? [[manifest.cycles.fichier, manifest.cycles.empreinte] as const] : []),
      ]);
      const buffers = new Map<string, AudioBuffer>();
      // Une prise manquante (démarreur, coupure…) ne doit pas rendre le véhicule muet.
      const [pret] = await Promise.allSettled([
        moduleCycles(ctx),
        ...[...files].map(async ([file, empreinte]) => {
          const res = await fetch(engineFileUrl(this.base, famille, file, empreinte));
          if (!res.ok) throw new Error(`${file} : ${res.status}`);
          buffers.set(file, await ctx.decodeAudioData(await res.arrayBuffer()));
        }),
      ]);
      if (!manifest.boucles.some((loop) => buffers.has(loop.fichier))) throw new Error('Aucune boucle moteur lisible');
      // Réessayer les prises absentes au prochain démarrage.
      if (buffers.size < files.size) this.cache.delete(famille);
      const son = manifest.cycles && buffers.get(manifest.cycles.fichier);
      if (!manifest.cycles || !son || pret?.status !== 'fulfilled') return { manifest, buffers, plage: plageMoteur(manifest.ralenti) };
      // Les marques du manifeste sont à 48 kHz ; le tampon est à la cadence du téléphone.
      const { segments, petards = [] } = manifest.cycles;
      const banque: BanqueCycles = {
        son: son.getChannelData(0),
        segments: segments.map(({ couche, depart, regimes }) => ({ couche, marques: marquesCycles(depart, regimes, son.sampleRate) })),
        petards: petards.map(([debut, longueur]) => [(debut * son.sampleRate) / 48000, (longueur * son.sampleRate) / 48000] as const),
      };
      return { manifest, buffers, banque, plage: plageMoteur(manifest.ralenti, segments) };
    })();
    // Un échec (hors ligne à la première écoute) n'est pas gardé : on pourra réessayer.
    pending.catch(() => this.cache.delete(famille));
    this.cache.set(famille, pending);
    return pending;
  }

  /**
   * Démarre le moteur de la famille : démarrage enregistré, puis ralenti en boucle. Rend « echec »
   * si les sons n'ont pas pu être chargés (le moteur reste coupé, muet), « annule » si l'on a coupé
   * pendant le chargement. `demarreur` faux : sans le démarrage enregistré, les boucles entrent en
   * fondu (moteur remis en marche véhicule lancé).
   */
  async start(famille: string, options: { demarreur?: boolean } = {}): Promise<'ok' | 'echec' | 'annule'> {
    if (this.state !== 'coupe') return 'ok';
    // Invité sans hôte né : muet.
    if (this.hote && !this.ctx && !this.hote()) return 'echec';
    const ctx = this.context();
    const run = ++this.run;
    this.setState('demarrage');
    if (!this.hote) void ctx.resume();
    let loaded: Loaded | null;
    try {
      loaded = await this.load(famille);
    } catch {
      loaded = null;
    }
    if (run !== this.run) return 'annule';
    if (!loaded) {
      this.cleanup();
      return 'echec';
    }
    if (!this.hote) await ctx.resume().catch(() => undefined);
    if (run !== this.run) return 'annule';
    this.current = loaded;
    const { manifest, buffers } = loaded;
    const now = ctx.currentTime + 0.02;
    const start = options.demarreur === false ? undefined : this.pick('start');
    let handoff = 0;
    if (start) {
      const length = buffers.get(start.fichier)?.duration ?? start.duree;
      handoff = Math.max(0, Math.min(START_HANDOFF, length - START_FADE - 0.1));
      const voice = this.playShot(start, now);
      voice?.gain.gain.setValueAtTime(voice.gain.gain.value, now + handoff);
      voice?.gain.gain.linearRampToValueAtTime(0, now + handoff + START_FADE);
      voice?.source.stop(now + handoff + START_FADE + 0.05);
    }
    this.loadLevel = 0.2;
    this.pression = 0;
    this.rpm = manifest.ralenti;
    this.pressed = false;
    const boucler = (loop: EngineLoop, sortie: AudioNode | null): LoopVoice[] => {
      const buffer = buffers.get(loop.fichier);
      if (!buffer || !sortie) return [];
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = loop.boucle[0];
      // Une boucle qui finit à 2 ms du bout du fichier va jusqu'au bout : c'est là que la fabrication l'a raccordée.
      source.loopEnd = buffer.duration - loop.boucle[1] < 0.002 ? buffer.duration : loop.boucle[1];
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(sortie);
      source.start(now + handoff, loop.boucle[0]);
      return [{ loop, source, gain }];
    };
    const moteur = this.admission ?? this.bus;
    this.voices = manifest.boucles.filter((loop) => loop.emplacement !== 'turbo').flatMap((loop) => boucler(loop, moteur));
    this.turbo = manifest.boucles.filter((loop) => loop.emplacement === 'turbo').flatMap((loop) => boucler(loop, this.bus))[0] ?? null;
    if (loaded.banque && moteur && this.bus) {
      const node = new AudioWorkletNode(ctx, 'pmb-cycles', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [1, 1], processorOptions: loaded.banque });
      const gain = ctx.createGain();
      gain.gain.value = 0;
      node.connect(gain, 0).connect(moteur);
      node.connect(this.bus, 1);
      this.cycles = { node, gain };
    }
    this.later(() => {
      if (run !== this.run) return;
      this.timer = setInterval(() => this.tick(), TICK_MS);
      this.tick(start ? START_FADE : 0.25);
      this.later(() => {
        if (run === this.run && this.state === 'demarrage') this.setState('ralenti');
      }, START_FADE * 1000);
    }, handoff * 1000);
    return 'ok';
  }

  /** Coup de gaz du garage : appui (vrai) et relâche (faux). */
  throttle(on: boolean): void {
    if (on === this.pressed) return;
    this.pressed = on;
  }

  /**
   * Pilotage depuis une autre scène (sortie de nuit) : régime en tr/min et charge de 0 à 1. `null`
   * rend la main au garage (ralenti et coup de gaz). `glide` : le régime glisse en ligne droite
   * vers la cible en tant de secondes (mesures espacées), au lieu d'y sauter. `rupteur` : le moteur
   * tape dedans, l'allumage saute.
   */
  drive(rpm: number | null, load = 0.5, glide = 0, rupteur = false): void {
    if (rpm === null || !Number.isFinite(rpm)) {
      this.external = null;
      return;
    }
    const now = this.ctx?.currentTime ?? 0;
    const from = this.external ? this.externalRpm(now) : this.rpm;
    this.external = { rpm, load, from, at: now, glide: Number.isFinite(glide) ? Math.max(0, glide) : 0, rupteur };
  }

  /** Régime piloté à l'instant `now`, au fil du glissé. */
  private externalRpm(now: number): number {
    const external = this.external;
    if (!external) return this.rpm;
    if (!(external.glide > 0)) return external.rpm;
    const t = Math.min(1, Math.max(0, (now - external.at) / external.glide));
    return external.from + (external.rpm - external.from) * t;
  }

  /** Volume d'ensemble du moteur, de 0 à 1 (le curseur « Moteur »), en rampe de `ramp` secondes : la hauteur ne change pas. */
  setLevel(level: number, ramp = 0.25): void {
    this.level = Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 1;
    const ctx = this.ctx;
    const bus = this.bus;
    if (!ctx || !bus) return;
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(bus.gain.value, now);
    bus.gain.linearRampToValueAtTime(BUS_GAIN * this.level, now + Math.max(0.01, ramp));
  }

  /**
   * Invité : placement gauche-droite (`pan`, de −1 à gauche à 1 à droite) et coupure des aigus (`coupure`, Hz),
   * en rampe de `ramp` secondes. Sans effet sur le moteur du joueur.
   */
  placer(pan: number, coupure: number, ramp = 0.1): void {
    const ctx = this.ctx;
    if (!ctx || !this.place || !this.voile) return;
    const tau = Math.max(0.01, ramp) / 3;
    this.place.pan.setTargetAtTime(Number.isFinite(pan) ? Math.min(1, Math.max(-1, pan)) : 0, ctx.currentTime, tau);
    this.voile.frequency.setTargetAtTime(Number.isFinite(coupure) ? Math.min(20000, Math.max(100, coupure)) : 20000, ctx.currentTime, tau);
  }

  /** Invité : hauteur d'ensemble (1 : telle quelle), bornée à 0,8-1,25 ; relue au pas suivant, qui la lisse. */
  setPitch(ratio: number): void {
    this.pitch = Number.isFinite(ratio) ? Math.min(1.25, Math.max(0.8, ratio)) : 1;
  }

  /** Plage de régime jouable du jeu chargé (ralenti, plus haut cycle enregistré), ou null. */
  get range(): { min: number; max: number } | null {
    return this.current?.plage ?? null;
  }

  /** Ce qui sonne en continu : ralentis, cycles, turbo. */
  private tenus(): { gain: GainNode; source?: AudioBufferSourceNode; node?: AudioWorkletNode }[] {
    return [...this.voices, ...(this.turbo ? [this.turbo] : []), ...(this.cycles ? [this.cycles] : [])];
  }

  /** Débranche le lecteur par cycles, une fois son fondu fini. */
  private lacher(node: AudioWorkletNode, gain: GainNode): void {
    node.port.postMessage('fin');
    node.disconnect();
    gain.disconnect();
  }

  /**
   * Coupe le moteur. `withSound` : la coupure enregistrée se joue (geste « Couper ») ; sinon tout
   * s'arrête aussitôt (changement de véhicule, page en arrière-plan).
   */
  stop(withSound = true): void {
    if (this.state === 'coupe' || this.state === 'coupure') {
      if (!withSound && this.state === 'coupure') this.cleanup();
      return;
    }
    const ctx = this.ctx;
    const stop = withSound ? this.pick('stop') : undefined;
    if (!ctx || !stop || this.state === 'demarrage' || ctx.state !== 'running') {
      this.cleanup();
      return;
    }
    const run = ++this.run;
    this.setState('coupure');
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    const now = ctx.currentTime;
    for (const { gain, source, node } of this.tenus()) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + STOP_FADE);
      source?.stop(now + STOP_FADE + 0.05);
      if (node) setTimeout(() => this.lacher(node, gain), (STOP_FADE + 0.05) * 1000);
    }
    this.voices = [];
    this.turbo = null;
    this.cycles = null;
    const shot = this.playShot(stop, now, STOP_FADE);
    const length = shot?.source.buffer?.duration ?? stop.duree;
    this.later(() => {
      if (run === this.run) this.cleanup();
    }, (length + 0.1) * 1000);
  }

  /**
   * Arrête tout, sans bruit : sources (après un fondu de CUT_FADE s, contre le claquement),
   * minuteries, contexte suspendu.
   */
  private cleanup(): void {
    this.run += 1;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    for (const id of this.timeouts) clearTimeout(id);
    this.timeouts = [];
    const ctx = this.ctx;
    const live = ctx !== null && ctx.state === 'running';
    const now = ctx?.currentTime ?? 0;
    const fadeOut = (gain: GainNode, source?: AudioBufferSourceNode) => {
      if (live) {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + CUT_FADE);
      }
      try {
        source?.stop(live ? now + CUT_FADE + 0.01 : undefined);
      } catch {
        // déjà arrêtée
      }
    };
    for (const { gain, source, node } of this.tenus()) {
      fadeOut(gain, source);
      const release = () => {
        source?.disconnect();
        if (node) this.lacher(node, gain);
        else gain.disconnect();
      };
      if (!live) release();
      else if (source) source.onended = release;
      else setTimeout(release, (CUT_FADE + 0.02) * 1000);
    }
    this.voices = [];
    this.turbo = null;
    this.cycles = null;
    for (const [shot, gain] of this.shots) {
      fadeOut(gain, shot);
      if (!live) shot.disconnect();
    }
    this.shots.clear();
    this.pressed = false;
    this.external = null;
    if (ctx && live && !this.hote) {
      // Suspendu après le fondu, sauf si l'on a redémarré entre-temps (jamais le contexte emprunté d'un invité).
      const run = this.run;
      this.later(() => {
        if (run === this.run && this.ctx === ctx && ctx.state === 'running') void ctx.suspend();
      }, (CUT_FADE + 0.05) * 1000);
    }
    this.setState('coupe');
  }

  /** Libère le contexte (fin de vie de l'app ou des tests). */
  dispose(): void {
    this.cleanup();
    if (this.hote) {
      // Invité : on se débranche de l'hôte, son contexte reste à lui.
      this.bus?.disconnect();
      this.voile?.disconnect();
      this.place?.disconnect();
      this.voile = null;
      this.place = null;
    } else void this.ctx?.close();
    this.ctx = null;
    this.bus = null;
    this.admission = null;
    this.corps = null;
    this.master = null;
    this.exhaust = null;
    this.cache.clear();
  }

  private later(fn: () => void, ms: number): void {
    const id = setTimeout(() => {
      this.timeouts = this.timeouts.filter((item) => item !== id);
      fn();
    }, ms);
    this.timeouts.push(id);
  }

  /** Un son ponctuel de l'emplacement, au hasard parmi ses variantes. */
  private pick(emplacement: string): EngineOneShot | undefined {
    const list = this.current?.manifest.ponctuels.filter((shot) => shot.emplacement === emplacement && this.current?.buffers.has(shot.fichier)) ?? [];
    return list[Math.floor(Math.random() * list.length)];
  }

  private playShot(shot: EngineOneShot, when: number, fadeIn = 0): { source: AudioBufferSourceNode; gain: GainNode } | null {
    const ctx = this.ctx;
    const buffer = this.current?.buffers.get(shot.fichier);
    if (!ctx || !buffer || !this.bus) return null;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    const level = dbToGain(shot.gain);
    if (fadeIn > 0) {
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(level, when + fadeIn);
    } else {
      gain.gain.value = level;
    }
    source.connect(gain).connect(this.bus);
    this.shots.set(source, gain);
    source.onended = () => {
      this.shots.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    source.start(when);
    return { source, gain };
  }

  /** Met à jour le régime, puis ce que joue chaque voix : ralenti, cycles, turbo, filtres. */
  private tick(smooth = SMOOTH): void {
    const ctx = this.ctx;
    const loaded = this.current;
    if (!ctx || !loaded || this.voices.length === 0) return;
    this.exhaust?.suivre();
    const { manifest, plage } = loaded;
    // L'adversaire garde la voix d'origine : on ne connaît pas ses pièces.
    const voix = this.hote ? VOIX_ORIGINE : echappementSon.voix;
    const now = ctx.currentTime;
    let load: number;
    let rupteur: boolean;
    if (this.external) {
      this.rpm = Math.min(plage.max, Math.max(plage.min * 0.75, this.externalRpm(now)));
      load = this.external.load;
      rupteur = this.external.rupteur;
    } else {
      this.rpm = stepRpm(this.rpm, this.pressed, plage, TICK_MS / 1000);
      load = this.pressed ? 1 : this.rpm > manifest.ralenti * 1.15 ? 0 : 0.2;
      rupteur = this.pressed && this.rpm >= plage.max;
    }
    this.loadLevel = suivreCharge(this.loadLevel, load);
    const tours = this.rpm / plage.max;
    this.admission?.frequency.setTargetAtTime(ouvertureAdmission(this.loadLevel, tours, voix.ouverture), now, 0.03);
    // Filtre libre, cornets : l'admission gronde quand on ouvre.
    this.corps?.frequency.setTargetAtTime(200 + 160 * tours, now, 0.055);
    this.corps?.gain.setTargetAtTime(7 * voix.souffle * this.loadLevel, now, 0.04);
    const cycles = this.cycles ? partCycles(this.rpm, manifest.ralenti) : 0;
    if (this.cycles) {
      const { node, gain } = this.cycles;
      const regler = (nom: string, valeur: number, tau: number) => node.parameters.get(nom)?.setTargetAtTime(valeur, now, tau);
      regler('regime', this.rpm * this.pitch, SUIVI);
      regler('gaz', load, SUIVI);
      regler('grosseur', voix.grosseur / this.pitch, 0.1);
      regler('petarades', voix.petarades, 0.1);
      node.parameters.get('rupteur')?.setValueAtTime(rupteur ? 1 : 0, now);
      gain.gain.setTargetAtTime(NIVEAU_CYCLES * dbToGain(niveauTours(tours)) * cycles, now, 0.03);
    }
    // Ralenti : d'origine ou préparé selon les cames ; sans prise préparée, la boucle galope.
    const prepare = this.voices.some(({ loop }) => loop.emplacement === 'idle_prepare') ? voix.cames : 0;
    const allure = prepare > 0 ? 0 : voix.cames * galop(now);
    for (const { loop, source, gain } of this.voices) {
      const part = loop.emplacement === 'idle_prepare' ? Math.sin((prepare * Math.PI) / 2) : Math.cos((prepare * Math.PI) / 2);
      gain.gain.setTargetAtTime(NIVEAU_RALENTI * dbToGain(loop.gain) * part * (1 - cycles) * (1 + 0.35 * allure), now, smooth);
      source.playbackRate.setTargetAtTime(playbackRateFor(this.rpm * (1 + 0.05 * allure), loop.regime) * this.pitch, now, smooth);
    }
    if (this.turbo) {
      const avant = this.pression;
      this.pression = suivrePression(avant, load, tours);
      this.turbo.gain.gain.setTargetAtTime(NIVEAU_TURBO * dbToGain(this.turbo.loop.gain) * voix.turbo * this.pression ** 2, now, 0.05);
      this.turbo.source.playbackRate.setTargetAtTime(0.6 + 0.7 * this.pression, now, 0.05);
      // Lever de pied, turbo en pression : la soupape de décharge souffle, une fois.
      if (voix.turbo >= TURBO_DECHARGE && avant > 0.5 && this.pression <= 0.5 && load < 0.3) {
        const decharge = this.pick('decharge');
        if (decharge) this.playShot(decharge, now)?.gain.gain.setValueAtTime(dbToGain(decharge.gain) * voix.turbo, now);
      }
    }
    if (this.state === 'ralenti' || this.state === 'charge') {
      const pousse = this.pressed || this.rpm > manifest.ralenti * 1.15 || (this.external !== null && this.external.load > 0.35);
      this.setState(pousse ? 'charge' : 'ralenti');
    }
  }
}
