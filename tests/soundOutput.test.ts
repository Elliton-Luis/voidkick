import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SynthAudio } from '../src/audio';

interface ParamEvent {
  method: string;
  value: number;
  time: number;
  timeConstant: number;
}

function fakeParam(initial: number) {
  const events: ParamEvent[] = [];
  const add = (method: string, value: number, time: number, timeConstant = 0) => {
    events.push({ method, value, time, timeConstant });
  };
  return {
    events,
    get value() {
      return events.length ? events[events.length - 1].value : initial;
    },
    set value(next: number) {
      add('value', next, ctx.currentTime);
    },
    setValueAtTime: (v: number, t: number) => add('set', v, t),
    linearRampToValueAtTime: (v: number, t: number) => add('linear', v, t),
    exponentialRampToValueAtTime: (v: number, t: number) => add('exponential', v, t),
    setTargetAtTime: (v: number, t: number, c: number) => add('target', v, t, c),
    cancelScheduledValues: () => {},
    cancelAndHoldAtTime: () => {},
  };
}

class FakeNode {
  gain = fakeParam(1);
  frequency = fakeParam(440);
  detune = fakeParam(0);
  Q = fakeParam(1);
  pan = fakeParam(0);
  playbackRate = fakeParam(1);
  delayTime = fakeParam(0);
  threshold = fakeParam(-24);
  knee = fakeParam(30);
  ratio = fakeParam(12);
  attack = fakeParam(0.003);
  release = fakeParam(0.25);
  type = '';
  buffer: unknown = null;
  loop = false;
  outputs: unknown[] = [];
  isDisconnected = false;
  startTime: number | null = null;
  stopTime: number | null = null;
  createdAt = ctx.currentTime;
  onended: (() => void) | null = null;
  private listeners: (() => void)[] = [];
  private hasEnded = false;

  constructor(public kind: string) {}
  connect(target: unknown) {
    this.outputs.push(target);
    return target;
  }
  disconnect() {
    this.isDisconnected = true;
  }
  addEventListener(name: string, listener: () => void) {
    if (name === 'ended') this.listeners.push(listener);
  }
  start(time = ctx.currentTime) {
    this.startTime = time;
  }
  stop(time = ctx.currentTime) {
    this.stopTime = time;
  }
  setPeriodicWave() {}
  endIfDue() {
    if (this.hasEnded || this.stopTime === null || this.stopTime > ctx.currentTime) return;
    this.hasEnded = true;
    this.onended?.();
    this.listeners.forEach((listener) => listener());
  }
}

class FakeAudioContext {
  state = 'running';
  currentTime = 7;
  sampleRate = 100;
  destination = { kind: 'destination' };
  nodes: FakeNode[] = [];
  constructor() {
    ctx = this;
    contexts.push(this);
  }
  private node(kind: string) {
    const node = new FakeNode(kind);
    this.nodes.push(node);
    return node;
  }
  createGain() { return this.node('gain'); }
  createOscillator() { return this.node('oscillator'); }
  createBufferSource() { return this.node('noise'); }
  createConstantSource() { return this.node('constant'); }
  createBiquadFilter() { return this.node('filter'); }
  createDynamicsCompressor() { return this.node('compressor'); }
  createStereoPanner() { return this.node('panner'); }
  createDelay() { return this.node('delay'); }
  createWaveShaper() { return this.node('shaper'); }
  createPeriodicWave() { return {}; }
  createBuffer(_channels: number, length: number) {
    const samples = new Float32Array(length);
    return { getChannelData: () => samples };
  }
  resume() { return Promise.resolve(); }
  suspend() { return Promise.resolve(); }
}

let ctx: FakeAudioContext;
let contexts: FakeAudioContext[] = [];

const EFFECTS: ((audio: SynthAudio) => void)[] = [
  (a) => a.playSniper(),
  (a) => a.playShotgun(),
  (a) => a.playRevolver(),
  (a) => a.playPistol(),
  (a) => a.playSmg(),
  (a) => a.playHitConfirm(),
  (a) => a.playKnocked(),
  (a) => a.playCountdownBeep(true),
  (a) => a.playEmpty(),
  (a) => a.playReload(),
  (a) => a.playJump(false),
  (a) => a.playSlide(),
  (a) => a.playVictory(),
];

const settings = (changes: Partial<{ volume: number; isMuted: boolean; isMusicOn: boolean }> = {}) => ({
  volume: 1,
  isMuted: false,
  isMusicOn: true,
  ...changes,
});
const silentMusic = (changes = {}) => settings({ isMusicOn: false, ...changes });

function masterGain(): FakeNode {
  const last = ctx.nodes.filter((n) => n.outputs.includes(ctx.destination));
  expect(last.map((n) => n.kind)).toEqual(['gain']);
  return last[0];
}

function reaches(node: unknown, target: unknown, seen = new Set<unknown>()): boolean {
  if (node === target) return true;
  if (!(node instanceof FakeNode) || seen.has(node)) return false;
  seen.add(node);
  return node.outputs.some((next) => reaches(next, target, seen));
}

function started(): FakeNode[] {
  return ctx.nodes.filter((n) => n.startTime !== null);
}

// Anda o relogio do audio e os temporizadores juntos.
function run(seconds: number, step = 0.05): void {
  for (let i = 0; i < Math.round(seconds / step); i++) {
    ctx.currentTime += step;
    vi.advanceTimersByTime(step * 1000);
    ctx.nodes.forEach((n) => n.endIfDue());
  }
}

function unlocked(initial = settings()): SynthAudio {
  const audio = new SynthAudio();
  audio.unlock();
  audio.applySettings(initial);
  return audio;
}

beforeEach(() => {
  vi.useFakeTimers();
  contexts = [];
  ctx = { currentTime: 0 } as FakeAudioContext;
  vi.stubGlobal('window', {
    AudioContext: FakeAudioContext,
    setInterval: (...args: Parameters<typeof setInterval>) => setInterval(...args),
    clearInterval: (id: ReturnType<typeof setInterval>) => clearInterval(id),
    setTimeout: (...args: Parameters<typeof setTimeout>) => setTimeout(...args),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  });
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('fetch', () => {
    throw new Error('task 04: nenhum arquivo de audio');
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('task 04 comp. 2: ganho geral', () => {
  it('todo efeito, o vento e a trilha passam pelo mesmo ganho', () => {
    const audio = unlocked();
    EFFECTS.forEach((play) => play(audio));
    run(3);

    const master = masterGain();

    expect(started().filter((n) => !reaches(n, master))).toEqual([]);
    expect(master.gain.value).toBe(1);
  });

  it.each([
    ['mudo', { isMuted: true }],
    ['volume 0', { volume: 0 }],
  ])('%s zera o ganho com rampa de no maximo 50 ms, e a volta restaura 1', (_name, change) => {
    const audio = unlocked(silentMusic());
    const master = masterGain();
    ctx.currentTime = 20;

    audio.applySettings(silentMusic(change));

    const last = master.gain.events[master.gain.events.length - 1];
    expect(last.value).toBe(0);
    if (last.method === 'target') expect(last.timeConstant).toBeLessThanOrEqual(0.017);
    expect(last.time).toBeLessThanOrEqual(20.05 + 1e-9);
    ctx.currentTime = 21;
    audio.applySettings(silentMusic());
    expect(master.gain.value).toBe(1);
  });

  it('volume menor da um ganho menor', () => {
    const audio = unlocked(silentMusic({ volume: 0.3 }));
    const low = masterGain().gain.value;

    audio.applySettings(silentMusic({ volume: 0.7 }));

    expect(low).toBeGreaterThan(0);
    expect(masterGain().gain.value).toBeGreaterThan(low);
    expect(masterGain().gain.value).toBeLessThan(1);
  });
});

describe('task 04 comp. 3: ajustes antes do gesto', () => {
  it('applySettings antes de unlock nao cria AudioContext nem temporizador', () => {
    new SynthAudio().applySettings(settings());

    expect(contexts.length).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ['mudo', { isMuted: true }, 0],
    ['volume 0', { volume: 0 }, 0],
    ['volume 1', {}, 1],
  ])('o ajuste guardado (%s) vale quando o audio abre', (_name, change, expected) => {
    const audio = new SynthAudio();
    audio.applySettings(settings(change));

    audio.unlock();

    expect(masterGain().gain.value).toBe(expected);
  });

  it('a musica ligada antes do gesto comeca no unlock', () => {
    const audio = new SynthAudio();
    audio.applySettings(settings());

    audio.unlock();
    run(5);

    expect(vi.getTimerCount()).toBeGreaterThan(0);
    expect(started().length).toBeGreaterThan(10);
  });
});

describe('task 04 comp. 4 a 6: trilha', () => {
  it('comp. 4: notas na grade de semicolcheia a 100 BPM, sem buraco em 60 s', () => {
    unlocked();
    run(60);

    const times = [...new Set(started().filter((n) => !n.loop).map((n) => n.startTime!))].sort((a, b) => a - b);

    const sixteenth = 60 / 100 / 4;
    for (const time of times) {
      const steps = (time - times[0]) / sixteenth;
      expect(Math.abs(steps - Math.round(steps)) * sixteenth).toBeLessThan(0.005);
    }
    const gaps = times.slice(1).map((time, i) => time - times[i]);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(0.6 + 1e-6);
    expect(times[times.length - 1] - times[0]).toBeGreaterThan(59);
  });

  it('comp. 6: temporizador atrasado em 1,2 s nao deixa nota atrasada nem buraco', () => {
    unlocked();
    run(24, 1.2);

    const notes = started().filter((n) => !n.loop);

    expect(notes.filter((n) => n.startTime! < n.createdAt - 1e-6)).toEqual([]);
    const times = notes.map((n) => n.startTime!).sort((a, b) => a - b);
    expect(Math.max(...times.slice(1).map((time, i) => time - times[i]))).toBeLessThanOrEqual(0.6 + 1e-6);
  });

  it('comp. 6: cada nota tem fim marcado e e solta depois dele', () => {
    unlocked();
    run(20);

    const notes = started().filter((n) => !n.loop);
    const finished = notes.filter((n) => n.stopTime !== null && n.stopTime < ctx.currentTime - 0.1);

    expect(notes.filter((n) => n.stopTime === null)).toEqual([]);
    expect(finished.length).toBeGreaterThan(10);
    const released = (n: FakeNode): boolean =>
      n.isDisconnected || n.outputs.some((o) => o instanceof FakeNode && released(o));
    expect(finished.filter((n) => !released(n))).toEqual([]);
  });

  it.each([
    ['musica desligada', { isMusicOn: false }],
    ['mudo', { isMuted: true }],
  ])('comp. 5: com %s nao ha temporizador nem nota nova, e ao voltar recomeca', (_name, change) => {
    const audio = unlocked();
    run(3);

    audio.applySettings(settings(change));
    const before = started().length;
    run(5);

    expect(vi.getTimerCount()).toBe(0);
    expect(started().length).toBe(before);
    audio.applySettings(settings());
    run(3);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    expect(started().length).toBeGreaterThan(before);
  });

  it('comp. 5: repetir applySettings e unlock nunca cria um segundo sequenciador', () => {
    unlocked();
    const singleTimers = vi.getTimerCount();
    run(10);
    const singleNotes = started().length;
    vi.clearAllTimers();

    const audio = unlocked();
    for (let i = 0; i < 5; i++) {
      audio.applySettings(settings({ volume: 0.5 }));
      audio.unlock();
      audio.applySettings(settings());
    }

    expect(vi.getTimerCount()).toBe(singleTimers);
    run(10);
    expect(started().length).toBe(singleNotes);
  });

  it('comp. 5: desligar e ligar sem pausa deixa um so temporizador', () => {
    const audio = unlocked();
    const singleTimers = vi.getTimerCount();

    for (let i = 0; i < 5; i++) {
      audio.applySettings(silentMusic());
      audio.applySettings(settings());
    }

    expect(vi.getTimerCount()).toBe(singleTimers);
  });
});
