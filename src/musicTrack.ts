const BEAT_SEC = 60 / 100;
const STEP_SEC = BEAT_SEC / 4;
const STEPS_PER_BAR = 16;
// Folga grande: com a aba em segundo plano o navegador só dispara o temporizador a cada 1 s.
const LOOKAHEAD_SEC = 1.6;
const TICK_MS = 250;
const START_DELAY_SEC = 0.05;
const MUSIC_GAIN = 0.35;
// Menor que START_DELAY_SEC: a trilha nova só soa depois que a antiga calou.
const FADE_OUT_SEC = 0.04;

// Am, F, C, G: baixo e três vozes, em Hz.
const BARS = [
  { bass: 55.0, chord: [220.0, 261.63, 329.63] },
  { bass: 43.65, chord: [174.61, 220.0, 261.63] },
  { bass: 65.41, chord: [261.63, 329.63, 392.0] },
  { bass: 49.0, chord: [196.0, 246.94, 293.66] },
];
const ARPEGGIO_ORDER = [0, 1, 2, 1];

interface Voices {
  output: GainNode;
  bass: BiquadFilterNode;
  pad: BiquadFilterNode;
  snare: BiquadFilterNode;
  // Cada execução tem as suas fontes: a que está saindo não se mistura com a nova.
  liveSources: Set<AudioScheduledSourceNode>;
}

/** Trilha synthwave gerada por código: um sequenciador de quatro compassos em laço. */
export class MusicTrack {
  private timer: ReturnType<typeof setInterval> | null = null;
  private voices: Voices | null = null;
  private step = 0;
  private nextStepTime = 0;

  constructor(
    private ctx: AudioContext,
    private destination: AudioNode,
    private noiseBuffer: AudioBuffer
  ) {}

  public start(): void {
    if (this.timer !== null) return;
    this.voices = this.createVoices();
    this.step = 0;
    this.nextStepTime = this.ctx.currentTime + START_DELAY_SEC;
    this.scheduleAhead();
    this.timer = setInterval(() => this.scheduleAhead(), TICK_MS);
  }

  public stop(): void {
    if (this.timer === null) return;
    clearInterval(this.timer);
    this.timer = null;
    this.fadeOut(this.voices!);
    this.voices = null;
  }

  /** A saída se desconecta quando a última fonte termina, sem temporizador. */
  private fadeOut(voices: Voices): void {
    const now = this.ctx.currentTime;
    voices.output.gain.cancelScheduledValues(now);
    voices.output.gain.setValueAtTime(MUSIC_GAIN, now);
    voices.output.gain.linearRampToValueAtTime(0, now + FADE_OUT_SEC);
    voices.liveSources.forEach((source) => source.stop(now + FADE_OUT_SEC));
  }

  private createVoices(): Voices {
    const output = this.ctx.createGain();
    output.gain.value = MUSIC_GAIN;
    output.connect(this.destination);
    const createFilter = (type: BiquadFilterType, frequency: number): BiquadFilterNode => {
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.connect(output);
      return filter;
    };
    return {
      output,
      bass: createFilter('lowpass', 420),
      pad: createFilter('lowpass', 1100),
      snare: createFilter('highpass', 1500),
      liveSources: new Set(),
    };
  }

  private scheduleAhead(): void {
    // Depois de uma pausa longa, pula o atraso em vez de tocar tudo junto.
    while (this.nextStepTime < this.ctx.currentTime) {
      this.step++;
      this.nextStepTime += STEP_SEC;
    }
    while (this.nextStepTime < this.ctx.currentTime + LOOKAHEAD_SEC) {
      this.scheduleStep(this.step, this.nextStepTime);
      this.step++;
      this.nextStepTime += STEP_SEC;
    }
  }

  private scheduleStep(step: number, time: number): void {
    const voices = this.voices!;
    const stepInBar = step % STEPS_PER_BAR;
    const { bass, chord } = BARS[Math.floor(step / STEPS_PER_BAR) % BARS.length];

    if (stepInBar === 0) {
      for (const freq of chord) {
        this.playTone('sawtooth', freq, time, STEPS_PER_BAR * STEP_SEC, 0.035, 0.3, voices.pad);
      }
    }
    if (stepInBar % 2 === 0) {
      this.playTone('sawtooth', bass, time, STEP_SEC * 1.8, 0.16, 0.01, voices.bass);
    }
    const arpeggioNote = chord[ARPEGGIO_ORDER[stepInBar % ARPEGGIO_ORDER.length]] * 2;
    this.playTone('square', arpeggioNote, time, STEP_SEC * 0.9, 0.022, 0.005, voices.output);
    if (stepInBar % 4 === 0) this.playKick(time);
    if (stepInBar % 8 === 4) this.playSnare(time);
  }

  private playTone(
    type: OscillatorType,
    frequency: number,
    time: number,
    duration: number,
    peak: number,
    attack: number,
    destination: AudioNode
  ): void {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, time);
    this.playEnveloped(osc, time, duration, peak, attack, destination);
  }

  private playKick(time: number): void {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
    this.playEnveloped(osc, time, 0.2, 0.32, 0.003, this.voices!.output);
  }

  private playSnare(time: number): void {
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    this.playEnveloped(noise, time, 0.14, 0.11, 0.002, this.voices!.snare);
  }

  private playEnveloped(
    source: AudioScheduledSourceNode,
    time: number,
    duration: number,
    peak: number,
    attack: number,
    destination: AudioNode
  ): void {
    const voices = this.voices!;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    source.connect(gain);
    gain.connect(destination);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      voices.liveSources.delete(source);
      if (this.voices !== voices && voices.liveSources.size === 0) voices.output.disconnect();
    };
    voices.liveSources.add(source);
    source.start(time);
    source.stop(time + duration + 0.01);
  }
}
