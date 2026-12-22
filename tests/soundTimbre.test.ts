import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SynthAudio } from '../src/audio';

const log: string[] = [];
const param = (name: string) => ({
  set value(v: number) { log.push(`${name}=${v}`); },
  setValueAtTime: (v: number, t: number) => log.push(`${name} set ${+v.toFixed(3)}@${+t.toFixed(3)}`),
  exponentialRampToValueAtTime: (v: number, t: number) => log.push(`${name} exp ${v}@${+t.toFixed(3)}`),
});

const node = (kind: string) => ({
  set type(v: string) { log.push(`${kind} ${v}`); },
  gain: param('gain'),
  frequency: param('freq'),
  Q: param('q'),
  connect() {},
  start: (t = 0) => log.push(`${kind} start ${+t.toFixed(3)}`),
  stop: (t: number) => log.push(`${kind} stop ${+t.toFixed(3)}`),
});

class FakeAudioContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 100;
  destination = {};
  createBuffer = (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
  createBufferSource = () => node('noise');
  createOscillator = () => node('osc');
  createBiquadFilter = () => node('filter');
  createGain = () => node('gain');
}

beforeEach(() => {
  vi.stubGlobal('window', { AudioContext: FakeAudioContext });
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const EFFECTS: [string, (audio: SynthAudio) => void][] = [
  ['sniper', (a) => a.playSniper()],
  ['shotgun', (a) => a.playShotgun()],
  ['revolver', (a) => a.playRevolver()],
  ['pistol', (a) => a.playPistol()],
  ['smg', (a) => a.playSmg()],
  ['hitConfirm', (a) => a.playHitConfirm()],
  ['knocked', (a) => a.playKnocked()],
  ['countdown', (a) => a.playCountdownBeep(false)],
  ['go', (a) => a.playCountdownBeep(true)],
  ['empty', (a) => a.playEmpty()],
  ['reload', (a) => a.playReload()],
  ['jump', (a) => a.playJump(false)],
  ['wallJump', (a) => a.playJump(true)],
  ['slide', (a) => a.playSlide()],
  ['victory', (a) => a.playVictory()],
];

describe('task 04 Nunca: o timbre dos efeitos e o de antes', () => {
  it.each(EFFECTS)('efeito %s', (_name, play) => {
    const audio = new SynthAudio();
    audio.applySettings({ volume: 1, isMuted: false, isMusicOn: false });
    audio.unlock();
    log.length = 0;

    play(audio);

    expect(log.join('; ')).toMatchSnapshot();
  });
});
