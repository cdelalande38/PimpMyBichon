// Processeur audio du lecteur par cycles (./cycles.ts) : tourne dans le fil audio, à l'abri des images
// lourdes de la scène. Sortie 0 : le moteur ; sortie 1 : les pétarades. Chargé par lecteur.ts
// (`audioWorklet.addModule`), servi par l'app.

import { LecteurCycles, type BanqueCycles } from './cycles.ts';

declare const sampleRate: number;
declare function registerProcessor(nom: string, processeur: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

class ProcesseurCycles extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    const k = 'k-rate';
    return [
      { name: 'regime', defaultValue: 800, minValue: 60, maxValue: 24000, automationRate: k },
      { name: 'gaz', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: k },
      { name: 'grosseur', defaultValue: 1, minValue: 0.8, maxValue: 1.3, automationRate: k },
      { name: 'rupteur', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: k },
      { name: 'petarades', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: k },
    ];
  }

  private readonly lecteur: LecteurCycles;
  private vivant = true;

  constructor(options: { processorOptions: BanqueCycles }) {
    super();
    this.lecteur = new LecteurCycles(options.processorOptions, sampleRate);
    this.port.onmessage = () => {
      this.vivant = false;
    };
  }

  process(_entrees: Float32Array[][], sorties: Float32Array[][], p: Record<string, Float32Array>): boolean {
    const sortie = sorties[0]?.[0];
    if (sortie) this.lecteur.rendre(sortie, p.regime![0]!, p.gaz![0]!, p.grosseur![0]!, p.rupteur![0]! > 0.5, sorties[1]?.[0], p.petarades![0]!);
    return this.vivant;
  }
}

registerProcessor('pmb-cycles', ProcesseurCycles);
