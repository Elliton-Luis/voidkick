import { describe, expect, it } from 'vitest';
import {
  GHOST_MAX_SEC,
  GHOST_SAMPLE_INTERVAL_SEC,
  GhostPlayback,
  GhostPose,
  GhostRecorder,
  loadGhost,
  saveGhost,
} from '../src/ghostRecording';

const STEP = 1 / 15;
const pose = (x = 0, y = 0, z = 0, yaw = 0): GhostPose => ({ x, y, z, yaw });
const path = (t: number) => pose(-74 + 9 * t, 87 - 3 * t, -478 + 21 * t, 37 + 2.5 * t);

function record(durationSec: number, at: (t: number) => GhostPose = path): string | null {
  const recorder = new GhostRecorder();
  recorder.reset();
  const samples = Math.ceil(durationSec / STEP - 1e-6);
  for (let k = 0; k < samples; k++) recorder.record(k * STEP, at(k * STEP));
  return recorder.finish(durationSec, at(durationSec));
}

function decode(text: string | null): GhostPlayback {
  expect(text).not.toBeNull();
  const playback = GhostPlayback.decode(text!);
  expect(playback).not.toBeNull();
  return playback!;
}

function yawDistance(a: number, b: number): number {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

function expectPose(actual: GhostPose | null, expected: GhostPose): void {
  expect(actual).not.toBeNull();
  expect(Math.abs(actual!.x - expected.x)).toBeLessThanOrEqual(0.02);
  expect(Math.abs(actual!.y - expected.y)).toBeLessThanOrEqual(0.02);
  expect(Math.abs(actual!.z - expected.z)).toBeLessThanOrEqual(0.02);
  expect(yawDistance(actual!.yaw, expected.yaw)).toBeLessThanOrEqual(0.001);
}

function fakeStorage() {
  const items = new Map<string, string>();
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  } as unknown as Storage;
  return { items, storage };
}

const fail = () => {
  throw new Error('QuotaExceededError');
};

describe('task 05: gravacao e leitura', () => {
  it('expoe o intervalo de 1/15 s e o limite de 180 s', () => {
    expect([GHOST_SAMPLE_INTERVAL_SEC, GHOST_MAX_SEC]).toEqual([1 / 15, 180]);
  });

  it('comp. 1: ida e volta guarda cada amostra com erro de ate 0,02 m e 0,001 rad', () => {
    const playback = decode(record(20));

    for (const k of [0, 1, 2, 75, 150, 299]) expectPose(playback.sample(k * STEP), path(k * STEP));
  });

  it('comp. 1: finish guarda o tempo e a posicao finais', () => {
    const playback = decode(record(7.345));

    expect(playback.durationSec).toBeCloseTo(7.345, 2);
    expectPose(playback.sample(playback.durationSec), path(7.345));
  });

  it('comp. 1: quadro longo nao desloca o tempo das amostras seguintes', () => {
    const recorder = new GhostRecorder();
    recorder.record(0, path(0));
    for (let k = 15; k < 45; k++) recorder.record(k * STEP, path(k * STEP));

    const playback = decode(recorder.finish(3, path(3)));

    for (const k of [15, 30, 44]) expectPose(playback.sample(k * STEP), path(k * STEP));
  });

  it('reset descarta a corrida anterior', () => {
    const recorder = new GhostRecorder();
    for (let k = 0; k < 90; k++) recorder.record(k * STEP, pose(500, 500, 500));
    recorder.reset();
    for (let k = 0; k < 15; k++) recorder.record(k * STEP, pose(1, 2, 3));

    const playback = decode(recorder.finish(1, pose(1, 2, 3)));

    expect(playback.durationSec).toBeCloseTo(1, 2);
    expectPose(playback.sample(0.5), pose(1, 2, 3));
  });

  it('comp. 2: corrida de 180 s e gravada', () => {
    expect(decode(record(180)).durationSec).toBeCloseTo(180, 2);
  });

  it('comp. 2: corrida acima de 180 s devolve null', () => {
    expect(record(180.01)).toBeNull();
  });

  it('comp. 3: corrida de 60 s rapida e irregular cabe em 12 KB', () => {
    const text = record(60, (t) =>
      pose(200 * Math.sin(t), 90 * Math.sin(1.7 * t), -8 * t + 30 * Math.sin(3 * t), 11 * t + Math.sin(5 * t)),
    );

    expect(Buffer.byteLength(text!, 'utf8')).toBeLessThanOrEqual(12 * 1024);
  });
});

describe('task 05 comp. 5: interpolacao', () => {
  it('interpola a posicao entre duas amostras', () => {
    const playback = decode(record(1, (t) => pose(15 * t, -30 * t, 45 * t)));

    expectPose(playback.sample(4.5 * STEP), pose(4.5, -9, 13.5));
  });

  it('interpola o yaw pelo caminho mais curto', () => {
    const recorder = new GhostRecorder();
    recorder.record(0, pose(0, 0, 0, 3.1));
    recorder.record(STEP, pose(0, 0, 0, -3.1));

    const playback = decode(recorder.finish(2 * STEP, pose(0, 0, 0, -3.1)));

    expect(yawDistance(playback.sample(STEP / 2)!.yaw, Math.PI)).toBeLessThanOrEqual(0.002);
  });

  it('antes de 0 da a primeira posicao, e depois do fim da null', () => {
    const playback = decode(record(2));

    expectPose(playback.sample(-1), path(0));
    expect(playback.sample(playback.durationSec + 0.01)).toBeNull();
  });
});

describe('task 05 comp. 4: texto invalido', () => {
  const valid = () => record(5)!;

  it.each(['', ' ', 'abc', 'null', '{}', '[]', '{"__proto__":1}', 'NaN', '!!!!', 'é💥', 'A'.repeat(200000)])(
    'texto hostil %#: decode devolve null sem lancar',
    (text) => {
      expect(GhostPlayback.decode(text)).toBeNull();
    },
  );

  it.each([
    ['cortado na metade', (t: string) => t.slice(0, Math.floor(t.length / 2))],
    ['sem os ultimos 8 caracteres', (t: string) => t.slice(0, -8)],
    ['so com o comeco', (t: string) => t.slice(0, 6)],
    ['com lixo no comeco', (t: string) => `#${t}`],
  ])('texto valido %s devolve null', (_name, damage) => {
    expect(GhostPlayback.decode(damage(valid()))).toBeNull();
  });
});

const NEW_KEY = (rest: string) => new RegExp(`^voidkick_ghost_v(?!1_)\\d+_${rest}$`);

describe('task 05 comp. 6: gravacao no storage', () => {
  it('grava por modo e fase e le de volta, sem misturar', () => {
    const { items, storage } = fakeStorage();
    const text = record(2)!;

    saveGhost(storage, 'contest', 'lvl_1', text);

    expect([...items.keys()]).toEqual([expect.stringMatching(NEW_KEY('contest_lvl_1'))]);
    expect(loadGhost(storage, 'contest', 'lvl_1')!.durationSec).toBeCloseTo(2, 2);
    expect(loadGhost(storage, 'speed', 'lvl_1')).toBeNull();
    expect(loadGhost(storage, 'contest', 'lvl_2')).toBeNull();
  });

  it('saveGhost com null apaga so aquela chave', () => {
    const { items, storage } = fakeStorage();
    saveGhost(storage, 'contest', 'lvl_1', record(1));
    saveGhost(storage, 'speed', 'lvl_1', record(1));

    saveGhost(storage, 'contest', 'lvl_1', null);

    expect([...items.keys()]).toEqual([expect.stringMatching(NEW_KEY('speed_lvl_1'))]);
  });

  it('gravacao que falha apaga o fantasma antigo', () => {
    const { items, storage } = fakeStorage();
    saveGhost(storage, 'speed', 'lvl_3', record(1));
    storage.setItem = fail;

    saveGhost(storage, 'speed', 'lvl_3', record(2));

    expect(items.size).toBe(0);
  });

  it('texto invalido gravado nao vira fantasma', () => {
    const { items, storage } = fakeStorage();
    saveGhost(storage, 'speed', 'lvl_3', record(1));
    items.set([...items.keys()][0], '{lixo');

    expect(loadGhost(storage, 'speed', 'lvl_3')).toBeNull();
  });

  it('storage que lanca em tudo nao lanca para fora', () => {
    const broken = { getItem: fail, setItem: fail, removeItem: fail } as unknown as Storage;

    expect(loadGhost(broken, 'contest', 'lvl_1')).toBeNull();
    expect(() => saveGhost(broken, 'contest', 'lvl_1', 'x')).not.toThrow();
    expect(() => saveGhost(broken, 'contest', 'lvl_1', null)).not.toThrow();
  });
});

describe('task 23 comp. 7: o fantasma recomeca em chave nova', () => {
  it('o fantasma antigo nao e lido e fica gravado como estava', () => {
    const { items, storage } = fakeStorage();
    items.set('voidkick_ghost_v1_speed_lvl_1', record(1)!);
    const old = items.get('voidkick_ghost_v1_speed_lvl_1');

    const loaded = loadGhost(storage, 'speed', 'lvl_1');
    saveGhost(storage, 'speed', 'lvl_1', record(2));

    expect(loaded).toBeNull();
    expect(items.get('voidkick_ghost_v1_speed_lvl_1')).toBe(old);
    expect(items.size).toBe(2);
  });
});
