import { describe, expect, it } from 'vitest';
import { loadSoundSettings, saveSoundSettings } from '../src/soundSettings';

const KEY = 'voidkick_sound';
const DEFAULTS = { volume: 1, isMuted: false, isMusicOn: true };

function fakeStorage(stored?: string): Storage {
  const items = new Map<string, string>(stored === undefined ? [] : [[KEY, stored]]);
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  } as unknown as Storage;
}

const brokenStorage = {
  getItem() {
    throw new Error('SecurityError');
  },
  setItem() {
    throw new Error('QuotaExceededError');
  },
} as unknown as Storage;

describe('task 04 comp. 1: ajustes de som', () => {
  it('sem chave gravada usa o padrao', () => {
    expect(loadSoundSettings(fakeStorage())).toEqual(DEFAULTS);
  });

  it.each(['', '{', 'abc', 'null', '5', '"texto"', '[]', '{}'])('texto %j usa o padrao', (stored) => {
    expect(loadSoundSettings(fakeStorage(stored))).toEqual(DEFAULTS);
  });

  it.each([
    ['{"volume":"0.5","isMuted":true,"isMusicOn":false}', { volume: 1, isMuted: true, isMusicOn: false }],
    ['{"volume":0.5,"isMuted":"true","isMusicOn":false}', { volume: 0.5, isMuted: false, isMusicOn: false }],
    ['{"volume":0.5,"isMuted":true,"isMusicOn":0}', { volume: 0.5, isMuted: true, isMusicOn: true }],
    ['{"volume":null}', DEFAULTS],
    ['{"isMuted":true}', { volume: 1, isMuted: true, isMusicOn: true }],
  ])('campo ausente ou de tipo errado em %s usa o padrao so daquele campo', (stored, expected) => {
    expect(loadSoundSettings(fakeStorage(stored))).toEqual(expected);
  });

  it.each([
    ['-0.5', 0],
    ['0', 0],
    ['1', 1],
    ['1.5', 1],
  ])('volume gravado %s vira %f', (volume, expected) => {
    expect(loadSoundSettings(fakeStorage(`{"volume":${volume}}`)).volume).toBe(expected);
  });

  it('volume infinito fica entre 0 e 1', () => {
    const { volume } = loadSoundSettings(fakeStorage('{"volume":1e999}'));

    expect(volume).toBeGreaterThanOrEqual(0);
    expect(volume).toBeLessThanOrEqual(1);
  });

  it('grava em JSON na chave voidkick_sound e le o mesmo', () => {
    const storage = fakeStorage();
    const settings = { volume: 0.35, isMuted: true, isMusicOn: false };

    saveSoundSettings(storage, settings);

    expect(JSON.parse(storage.getItem(KEY)!)).toEqual(settings);
    expect(loadSoundSettings(storage)).toEqual(settings);
  });

  it('erro do storage nao lanca na leitura nem na gravacao', () => {
    expect(loadSoundSettings(brokenStorage)).toEqual(DEFAULTS);
    expect(() => saveSoundSettings(brokenStorage, DEFAULTS)).not.toThrow();
  });
});
