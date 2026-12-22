import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SynthAudio } from '../src/audio';

const schedule = vi.fn();

class FakeAudioContext {
  state = 'running';
  currentTime = 7;
  sampleRate = 100;
  destination = {};
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  createBufferSource() {
    return { connect() {}, start() {} };
  }
  createBiquadFilter() {
    return { frequency: { value: 0 }, Q: { value: 0 }, connect() {} };
  }
  createGain() {
    return { gain: { value: 0, setTargetAtTime: schedule }, connect() {} };
  }
}

// A trilha fica desligada: este arquivo conta so os agendamentos do vento.
function windOnlyAudio(): SynthAudio {
  const audio = new SynthAudio();
  audio.applySettings({ volume: 1, isMuted: false, isMusicOn: false });
  return audio;
}

function unlockedAudio(): SynthAudio {
  const audio = windOnlyAudio();
  audio.unlock();
  return audio;
}

beforeEach(() => {
  schedule.mockClear();
  vi.stubGlobal('window', { AudioContext: FakeAudioContext });
});

afterEach(() => vi.unstubAllGlobals());

describe('task 02 comp. 10: updateWind', () => {
  it('nao agenda nada antes de unlock', () => {
    windOnlyAudio().updateWind(45);

    expect(schedule).not.toHaveBeenCalled();
  });

  it('agenda o primeiro alvo depois de unlock, mesmo com alvo zero', () => {
    const audio = windOnlyAudio();
    audio.updateWind(0);
    audio.unlock();

    audio.updateWind(0);

    expect(schedule.mock.calls).toEqual([[0, 7, 0.06]]);
  });

  it('nao agenda de novo um alvo igual ao ultimo', () => {
    const audio = unlockedAudio();

    audio.updateWind(0);
    audio.updateWind(5);
    audio.updateWind(13);

    expect(schedule).toHaveBeenCalledTimes(1);
  });

  it('agenda cada mudanca de alvo, inclusive a volta a um alvo antigo', () => {
    const audio = unlockedAudio();

    audio.updateWind(45);
    audio.updateWind(45);
    audio.updateWind(29);
    audio.updateWind(45);

    const targets = schedule.mock.calls.map((call) => call[0]);
    expect(targets.length).toBe(3);
    [0.12, 0.03, 0.12].forEach((value, i) => expect(targets[i]).toBeCloseTo(value, 10));
  });
});
