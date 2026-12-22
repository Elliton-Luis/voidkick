import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SynthAudio } from '../src/audio';
import {
  DEFAULT_ENDLESS_LOADOUT, ENDLESS_LOADOUT_STORAGE_KEY, equipEndlessWeapon,
  isEndlessLoadout, loadEndlessLoadout, saveEndlessLoadout,
} from '../src/endlessLoadout';
import type { PlayerController } from '../src/player';
import type { GameMode, WeaponId } from '../src/types';
import { WeaponSystem } from '../src/weapons';

const KEY = 'voidkick_endless_loadout';
const ALL: WeaponId[] = ['sniper', 'revolver', 'shotgun', 'pistol', 'smg'];
const VALID_PAIRS: [WeaponId, WeaponId][] = [
  ['sniper', 'pistol'], ['pistol', 'sniper'],
  ['revolver', 'shotgun'], ['shotgun', 'revolver'],
  ['revolver', 'pistol'], ['pistol', 'revolver'],
  ['revolver', 'smg'], ['smg', 'revolver'],
  ['shotgun', 'pistol'], ['pistol', 'shotgun'],
  ['shotgun', 'smg'], ['smg', 'shotgun'],
  ['pistol', 'smg'], ['smg', 'pistol'],
];
const EVERY_CLICK = VALID_PAIRS.flatMap((pair) => ALL.map((clicked) => ({ pair, clicked })));

function memoryStorage(saved?: string) {
  const values = new Map<string, string>(saved === undefined ? [] : [[KEY, saved]]);
  return {
    values,
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => void values.set(key, value)),
  };
}

const failing = () => {
  throw new Error('storage bloqueado');
};

afterEach(() => vi.unstubAllGlobals());

describe('task 15: constantes', () => {
  it('a chave e a dupla padrao', () => {
    expect(ENDLESS_LOADOUT_STORAGE_KEY).toBe(KEY);
    expect(DEFAULT_ENDLESS_LOADOUT).toEqual(['revolver', 'pistol']);
  });
});

describe('task 15 comp. 1: duplas validas', () => {
  it.each(VALID_PAIRS)('%s + %s vale', (first, second) => {
    expect(isEndlessLoadout([first, second])).toBe(true);
  });

  it.each([
    ['sniper sem pistola', ['sniper', 'revolver']],
    ['sniper sem pistola, no segundo lugar', ['smg', 'sniper']],
    ['sniper com escopeta', ['sniper', 'shotgun']],
    ['arma repetida', ['pistol', 'pistol']],
    ['sniper repetido', ['sniper', 'sniper']],
    ['vazia', []],
    ['uma arma', ['pistol']],
    ['tres armas', ['sniper', 'pistol', 'smg']],
    ['arma desconhecida', ['pistol', 'bazuca']],
    ['nao e lista', 'pistol,smg'],
    ['objeto', { 0: 'pistol', 1: 'smg', length: 2 }],
    ['null', null],
    ['undefined', undefined],
  ])('recusa: %s', (_case, value) => {
    expect(isEndlessLoadout(value)).toBe(false);
  });
});

describe('task 15 comp. 2: equipEndlessWeapon', () => {
  it.each([
    [['revolver', 'pistol'], 'revolver'],
    [['revolver', 'pistol'], 'pistol'],
    [['pistol', 'sniper'], 'sniper'],
    [['sniper', 'pistol'], 'pistol'],
  ] as const)('arma ja equipada: %j com %s nao muda', (pair, clicked) => {
    expect(equipEndlessWeapon(pair, clicked)).toEqual(pair);
  });

  it.each([
    [['revolver', 'pistol']],
    [['pistol', 'smg']],
    [['shotgun', 'smg']],
  ] as const)('sniper sobre %j vira sniper + pistola', (pair) => {
    expect(equipEndlessWeapon(pair, 'sniper')).toEqual(['sniper', 'pistol']);
  });

  it.each([
    [['sniper', 'pistol'], 'revolver'],
    [['pistol', 'sniper'], 'shotgun'],
    [['sniper', 'pistol'], 'smg'],
  ] as const)('com sniper em %j, clicar %s tira o sniper', (pair, clicked) => {
    expect(equipEndlessWeapon(pair, clicked)).toEqual(['pistol', clicked]);
  });

  it.each([
    [['revolver', 'pistol'], 'shotgun', ['pistol', 'shotgun']],
    [['pistol', 'shotgun'], 'smg', ['shotgun', 'smg']],
    [['shotgun', 'smg'], 'pistol', ['smg', 'pistol']],
  ] as const)('sem sniper, %j com %s vira %j', (pair, clicked, expected) => {
    expect(equipEndlessWeapon(pair, clicked)).toEqual(expected);
  });

  it.each(EVERY_CLICK)('de $pair, clicar $clicked da uma dupla valida com a clicada', ({ pair, clicked }) => {
    const current = [...pair];

    const result = equipEndlessWeapon(current, clicked);

    expect(VALID_PAIRS).toContainEqual(result);
    expect(result).toContain(clicked);
    expect(current).toEqual(pair);
  });
});

describe('task 15 comp. 3: leitura e gravacao', () => {
  it.each(VALID_PAIRS)('grava e le %s + %s', (first, second) => {
    const storage = memoryStorage();

    saveEndlessLoadout([first, second], storage);

    expect(JSON.parse(storage.values.get(KEY)!)).toEqual([first, second]);
    expect(loadEndlessLoadout(storage)).toEqual([first, second]);
  });

  it('gravar nao toca nas armas do Contest', () => {
    const storage = memoryStorage();
    storage.values.set('void_recoil_loadout', '["sniper","shotgun"]');

    saveEndlessLoadout(['shotgun', 'smg'], storage);

    expect(storage.values.get('void_recoil_loadout')).toBe('["sniper","shotgun"]');
  });

  it('sem nada gravado da o padrao, mesmo com armas do Contest gravadas', () => {
    const storage = memoryStorage();
    storage.values.set('void_recoil_loadout', '["sniper","shotgun"]');

    expect(loadEndlessLoadout(storage)).toEqual(['revolver', 'pistol']);
  });

  it.each([
    '',
    'sniper,pistol',
    '["smg",',
    'null',
    '42',
    '"pistol"',
    '{"0":"smg","1":"pistol","length":2}',
    '[]',
    '["smg"]',
    '["smg","pistol","shotgun"]',
    '["smg","smg"]',
    '["smg","bazuca"]',
    '["smg",null]',
    '["sniper","revolver"]',
    '["shotgun","sniper"]',
  ])('gravado %j da o padrao', (saved) => {
    expect(loadEndlessLoadout(memoryStorage(saved))).toEqual(['revolver', 'pistol']);
  });

  it('erro na leitura da o padrao', () => {
    const storage = { ...memoryStorage(), getItem: vi.fn(failing) };

    expect(loadEndlessLoadout(storage)).toEqual(['revolver', 'pistol']);
  });

  it('erro na escrita nao derruba o jogo', () => {
    const storage = { ...memoryStorage(), setItem: vi.fn(failing) };

    expect(() => saveEndlessLoadout(['shotgun', 'smg'], storage)).not.toThrow();
  });

  it('sem storage no argumento usa o localStorage', () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);

    saveEndlessLoadout(['shotgun', 'smg']);

    expect(loadEndlessLoadout()).toEqual(['shotgun', 'smg']);
    expect(storage.values.get(KEY)).toBeDefined();
  });
});

const FULL = { sniper: 1, revolver: 1, shotgun: 2, pistol: 10, smg: 16 };
const EMPTY = { sniper: 0, revolver: 0, shotgun: 0, pistol: 0, smg: 0 };

const audio = {
  playReload() {},
  playEmpty() {},
  playSniper() {},
  playRevolver() {},
  playShotgun() {},
  playPistol() {},
  playSmg() {},
} as unknown as SynthAudio;

const player = {
  freezeControls: false,
  kickPitch: 0,
  cameraRoll: 0,
  isTouchingSurface: false,
  isSliding: false,
  vel: new THREE.Vector3(),
  getAimDirection: (out: THREE.Vector3) => out.set(0, 0, -1),
  getEyePosition: (out: THREE.Vector3) => out.set(0, 0, 0),
  applyWeaponRecoil() {},
} as unknown as PlayerController;

const camera = new THREE.PerspectiveCamera();

function createWeapons(mode: GameMode, loadout: WeaponId[] = ['revolver', 'pistol']) {
  vi.stubGlobal('window', { innerWidth: 1366, innerHeight: 768 });
  const weapons = new WeaponSystem(new THREE.Scene(), loadout);
  weapons.setMode(mode);
  return weapons;
}

/** Corrida do Infinito: Speed com as armas liberadas e tudo cheio. */
function createPair(pair: WeaponId[]) {
  const weapons = createWeapons('speed');
  weapons.setSpeedWeapons(pair);
  weapons.reset();
  return weapons;
}

// Espera o saque, atira e passa o bloqueio de recarga (0,14 s).
function fireHeld(weapons: WeaponSystem) {
  for (let i = 0; i < 2; i++) weapons.update(0.05, player, camera, [], audio, [], () => {});
  expect(weapons.fireOnce(player, camera, [], audio).fired).toBe(true);
  for (let i = 0; i < 20; i++) weapons.update(0.05, player, camera, [], audio, [], () => {});
}

function readShots(weapons: WeaponSystem) {
  return Object.fromEntries(ALL.map((id) => [id, weapons.getAvailableShots(id)]));
}

describe('task 15 comp. 4a: armas liberadas no Speed', () => {
  it.each([
    [['shotgun', 'smg']],
    [['smg', 'shotgun']],
    [['sniper', 'pistol']],
  ] as WeaponId[][][])('usableWeapons devolve so %j, na ordem dada', (pair) => {
    expect(createPair(pair).usableWeapons).toEqual(pair);
  });

  it('comp. 6: os slots das teclas 3 a 5 nao fazem nada', () => {
    const weapons = createPair(['revolver', 'smg']);

    const results = [2, 3, 4].map((slot) => weapons.switchLoadoutSlot(slot));

    expect(results).toEqual([false, false, false]);
    expect(weapons.currentWeapon).toBe('revolver');
  });

  it.each([1, -1] as const)('comp. 6: a roda com passo %i alterna entre as 2', (step) => {
    const weapons = createPair(['revolver', 'smg']);

    weapons.switchLoadoutSlot(undefined, step);
    expect(weapons.currentWeapon).toBe('smg');
    weapons.switchLoadoutSlot(undefined, step);

    expect(weapons.currentWeapon).toBe('revolver');
  });

  it.each([
    ['liberada', 'smg', ['shotgun', 'smg'], 'smg'],
    ['fora da lista', 'revolver', ['shotgun', 'smg'], 'shotgun'],
  ] as [string, WeaponId, WeaponId[], WeaponId][])(
    'reset com a arma inicial %s (%s) em %j poe %s na mao',
    (_case, start, pair, expected) => {
      const weapons = createPair(pair);
      weapons.setSpeedStartWeapon(start);

      weapons.reset();

      expect(weapons.currentWeapon).toBe(expected);
    }
  );
});

describe('task 15 comp. 4: trocar nao da tiro de graca', () => {
  it('a arma que entra vem com 0 e a que fica mantem a municao', () => {
    const weapons = createPair(['revolver', 'pistol']);
    weapons.switchLoadoutSlot(1);
    fireHeld(weapons);

    weapons.setSpeedWeapons(['pistol', 'shotgun']);

    expect(weapons.getAvailableShots('pistol')).toBe(9);
    expect(weapons.getAvailableShots('shotgun')).toBe(0);
  });

  it.each([
    ['gasta', ['pistol', 'shotgun'], 'revolver'],
    ['cheia', ['revolver', 'shotgun'], 'pistol'],
  ] as [string, WeaponId[], WeaponId][])('a arma que saiu %s e voltou entra com 0', (_case, without, removed) => {
    const weapons = createPair(['revolver', 'pistol']);
    fireHeld(weapons);
    
    weapons.setSpeedWeapons(without);
    weapons.setSpeedWeapons(['revolver', 'pistol']);

    expect(weapons.getAvailableShots(removed)).toBe(0);
  });

  it('a mao nao muda quando a arma dela continua, mesmo em outra posicao', () => {
    const weapons = createPair(['revolver', 'pistol']);
    weapons.switchLoadoutSlot(1);

    weapons.setSpeedWeapons(['pistol', 'shotgun']);

    expect(weapons.currentWeapon).toBe('pistol');
  });

  it.each([
    [['pistol', 'shotgun'], 'shotgun'],
    [['smg', 'pistol'], 'smg'],
  ] as [WeaponId[], WeaponId][])('a arma da mao saiu: em %j a mao fica com %s, que entrou', (next, entered) => {
    const weapons = createPair(['revolver', 'pistol']);

    weapons.setSpeedWeapons(next);

    expect(weapons.currentWeapon).toBe(entered);
  });

  it('o toque num bloco recarrega as duas', () => {
    const weapons = createPair(['revolver', 'pistol']);
    weapons.switchLoadoutSlot(1);
    fireHeld(weapons);
    weapons.setSpeedWeapons(['pistol', 'shotgun']);

    expect(weapons.tryTouchReload(audio)).toBe(true);

    expect(weapons.getAvailableShots('pistol')).toBe(10);
    expect(weapons.getAvailableShots('shotgun')).toBe(2);
  });

  it('o toque recarrega quando so a arma que entrou esta vazia', () => {
    const weapons = createPair(['revolver', 'pistol']);
    weapons.setSpeedWeapons(['revolver', 'shotgun']);

    expect(weapons.tryTouchReload(audio)).toBe(true);

    expect(weapons.getAvailableShots('shotgun')).toBe(2);
  });

  it('reset enche as duas', () => {
    const weapons = createPair(['revolver', 'pistol']);
    fireHeld(weapons);
    weapons.setSpeedWeapons(['revolver', 'shotgun']);

    weapons.reset();

    expect(weapons.getAvailableShots('revolver')).toBe(1);
    expect(weapons.getAvailableShots('shotgun')).toBe(2);
  });

  it('o sniper continua a esvaziar as duas', () => {
    const weapons = createPair(['sniper', 'pistol']);

    fireHeld(weapons);

    expect(readShots(weapons)).toMatchObject({ sniper: 0, pistol: 0 });
  });
});

describe('task 15 comp. 7: null e os outros modos', () => {
  it('null devolve as 5 do Speed, cheias, com a arma inicial e municao separada', () => {
    const weapons = createPair(['shotgun', 'pistol']);
    weapons.setSpeedWeapons(null);
    weapons.setSpeedStartWeapon('smg');

    weapons.reset();

    expect(weapons.usableWeapons).toEqual(ALL);
    expect(readShots(weapons)).toEqual(FULL);
    expect(weapons.currentWeapon).toBe('smg');
    fireHeld(weapons);
    expect(readShots(weapons)).toEqual({ ...FULL, smg: 15 });
  });

  it('null depois de um par: o sniper do Speed esvazia as 5', () => {
    const weapons = createPair(['sniper', 'pistol']);
    weapons.setSpeedWeapons(null);
    weapons.reset();
    weapons.switchLoadoutSlot(0);

    fireHeld(weapons);

    expect(readShots(weapons)).toEqual(EMPTY);
  });

  it('o par do Infinito nao muda o loadout', () => {
    const weapons = createPair(['shotgun', 'smg']);

    weapons.setSpeedWeapons(null);
    weapons.setMode('contest');

    expect(weapons.loadout).toEqual(['revolver', 'pistol']);
    expect(weapons.usableWeapons).toEqual(['revolver', 'pistol']);
  });

  it.each(['contest', 'multiplayer'] as const)('no %s setSpeedWeapons nao muda nada', (mode) => {
    const weapons = createWeapons(mode);
    weapons.switchLoadoutSlot(1);
    fireHeld(weapons);
    const before = readShots(weapons);

    weapons.setSpeedWeapons(['shotgun', 'smg']);

    expect(weapons.usableWeapons).toEqual(['revolver', 'pistol']);
    expect(weapons.loadout).toEqual(['revolver', 'pistol']);
    expect(weapons.currentWeapon).toBe('pistol');
    expect(readShots(weapons)).toEqual(before);
  });
});
