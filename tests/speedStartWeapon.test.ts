import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSpeedStartWeapon, saveSpeedStartWeapon } from '../src/speedStartWeapon';
import type { WeaponId } from '../src/types';

const KEY = 'voidkick_speed_start';
const ALL: WeaponId[] = ['sniper', 'revolver', 'shotgun', 'pistol', 'smg'];

afterEach(() => vi.unstubAllGlobals());

function stubStorage(initial?: string) {
  const items = new Map<string, string>(initial === undefined ? [] : [[KEY, initial]]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  });
  return items;
}

function stubBrokenStorage() {
  const fail = () => {
    throw new Error('storage');
  };
  vi.stubGlobal('localStorage', { getItem: fail, setItem: fail });
}

describe('task 09 comp. 9: arma inicial do Speed', () => {
  it.each(ALL)('le o valor valido %s', (id) => {
    stubStorage(id);

    expect(loadSpeedStartWeapon()).toBe(id);
  });

  it('sem valor gravado usa revolver', () => {
    stubStorage();

    expect(loadSpeedStartWeapon()).toBe('revolver');
  });

  it.each(['bazooka', '', 'constructor', '"smg"', '["smg"]', '{"id":"smg"}'])('valor invalido %j usa revolver', (value) => {
    stubStorage(value);

    expect(loadSpeedStartWeapon()).toBe('revolver');
  });

  it('erro em getItem usa revolver', () => {
    stubBrokenStorage();

    expect(loadSpeedStartWeapon()).toBe('revolver');
  });

  it.each(ALL)('grava %s em voidkick_speed_start, sem outra chave', (id) => {
    const items = stubStorage();

    saveSpeedStartWeapon(id);

    expect([...items]).toEqual([[KEY, id]]);
  });

  it('erro em setItem nao propaga', () => {
    stubBrokenStorage();

    expect(() => saveSpeedStartWeapon('smg')).not.toThrow();
  });
});
