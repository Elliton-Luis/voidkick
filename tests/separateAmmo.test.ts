import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SynthAudio } from '../src/audio';
import type { PlayerController } from '../src/player';
import type { GameMode, WeaponId } from '../src/types';
import { WeaponSystem } from '../src/weapons';

const FULL = { sniper: 1, revolver: 1, shotgun: 2, pistol: 10, smg: 16 };

const PAIRS: [GameMode, WeaponId, WeaponId][] = [
  ['contest', 'revolver', 'pistol'],
  ['contest', 'shotgun', 'smg'],
  ['multiplayer', 'pistol', 'shotgun'],
  ['multiplayer', 'smg', 'revolver'],
];

beforeEach(() => vi.stubGlobal('window', { innerWidth: 1366, innerHeight: 768 }));
afterEach(() => vi.unstubAllGlobals());

const audio = {
  playReload() {},
  playEmpty() {},
  playSniper() {},
  playRevolver() {},
  playShotgun() {},
  playPistol() {},
  playSmg() {},
} as unknown as SynthAudio;

const applyWeaponRecoil = vi.fn();
const player = {
  freezeControls: false,
  kickPitch: 0,
  cameraRoll: 0,
  isTouchingSurface: false,
  isSliding: false,
  vel: new THREE.Vector3(),
  getAimDirection: (out: THREE.Vector3) => out.set(0, 0, -1),
  getEyePosition: (out: THREE.Vector3) => out.set(0, 0, 0),
  applyWeaponRecoil,
} as unknown as PlayerController;

const camera = new THREE.PerspectiveCamera();

function createWeapons(mode: GameMode, loadout: WeaponId[]) {
  const weapons = new WeaponSystem(new THREE.Scene(), loadout);
  weapons.setMode(mode);
  return weapons;
}

function wait(weapons: WeaponSystem, seconds: number) {
  for (let i = 0; i < Math.round(seconds / 0.01); i++) {
    weapons.update(0.01, player, camera, [], audio, [], () => {});
  }
}

const shoot = (weapons: WeaponSystem) => expect(weapons.fireOnce(player, camera, [], audio).fired).toBe(true);
const shots = (weapons: WeaponSystem, ids: WeaponId[]) => ids.map((id) => weapons.getAvailableShots(id));

/** Atira uma vez com cada uma das duas armas e passa do bloqueio de recarga. */
function shootBoth(weapons: WeaponSystem) {
  shoot(weapons);
  wait(weapons, 0.2);
  weapons.switchLoadoutSlot(1);
  wait(weapons, 0.1);
  shoot(weapons);
  wait(weapons, 0.2);
}

describe('task 19 comp. 1: municao separada', () => {
  it.each(PAIRS)('no %s, atirar com %s nao tira tiro de %s', (mode, first, second) => {
    const weapons = createWeapons(mode, [first, second]);

    shoot(weapons);

    expect(shots(weapons, [first, second])).toEqual([FULL[first] - 1, FULL[second]]);
  });

  it.each(PAIRS)('no %s, cada arma gasta um tiro da propria municao (%s e %s)', (mode, first, second) => {
    const weapons = createWeapons(mode, [first, second]);

    shootBoth(weapons);

    expect(shots(weapons, [first, second])).toEqual([FULL[first] - 1, FULL[second] - 1]);
  });

  it.each(['contest', 'multiplayer'] as const)('no %s, a arma vazia nao atira e a outra atira', (mode) => {
    const weapons = createWeapons(mode, ['revolver', 'pistol']);
    shoot(weapons);
    wait(weapons, 1);
    expect(weapons.fireOnce(player, camera, [], audio).fired).toBe(false);

    weapons.switchLoadoutSlot(1);
    wait(weapons, 0.1);

    shoot(weapons);
  });
});

describe('task 19 comp. 2: recarga no toque', () => {
  it.each(PAIRS)('no %s, um toque recarrega %s e %s', (mode, first, second) => {
    const weapons = createWeapons(mode, [first, second]);
    shootBoth(weapons);

    expect(weapons.tryTouchReload(audio)).toBe(true);

    expect(shots(weapons, [first, second])).toEqual([FULL[first], FULL[second]]);
  });

  it.each(['contest', 'multiplayer'] as const)('no %s, a arma guardada gasta tambem recarrega', (mode) => {
    const weapons = createWeapons(mode, ['shotgun', 'pistol']);
    shoot(weapons);
    weapons.switchLoadoutSlot(1);
    wait(weapons, 0.2);

    expect(weapons.tryTouchReload(audio)).toBe(true);

    expect(shots(weapons, ['shotgun', 'pistol'])).toEqual([2, 10]);
  });

  it.each(['contest', 'multiplayer'] as const)('no %s, o toque so recarrega 0,14 s depois do tiro', (mode) => {
    const weapons = createWeapons(mode, ['shotgun', 'smg']);
    shoot(weapons);
    wait(weapons, 0.12);
    expect(weapons.tryTouchReload(audio)).toBe(false);

    wait(weapons, 0.04);

    expect(weapons.tryTouchReload(audio)).toBe(true);
  });
});

describe('task 19 comp. 3: sniper esvazia tudo', () => {
  it.each(['contest', 'speed', 'multiplayer'] as const)('no %s, o tiro de sniper zera as 5 armas', (mode) => {
    const weapons = createWeapons(mode, ['sniper', 'smg']);
    if (mode === 'speed') weapons.setSpeedStartWeapon('sniper');
    weapons.reset();

    shoot(weapons);

    expect(shots(weapons, ['sniper', 'revolver', 'shotgun', 'pistol', 'smg'])).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('task 19 comp. 4: 2 armas e recuo normal', () => {
  it.each(['contest', 'multiplayer'] as const)('o %s continua com 2 armas', (mode) => {
    const weapons = createWeapons(mode, ['sniper', 'shotgun', 'smg']);

    expect(weapons.usableWeapons).toEqual(['sniper', 'shotgun']);
  });

  it.each([
    ['contest', 'sniper', 43.5, 0.96, 30],
    ['contest', 'revolver', 19.8, 0.86, 0],
    ['contest', 'shotgun', 11.2, 0.72, 0],
    ['contest', 'pistol', 4.8, 0.48, 0],
    ['contest', 'smg', 1.15, 0.08, 0],
    ['multiplayer', 'revolver', 19.8, 0.86, 0],
    ['multiplayer', 'pistol', 4.8, 0.48, 0],
  ] as const)('no %s, o recuo da %s e %f, sem os +35%% do speed', (mode, id, impulse, save, lock) => {
    const weapons = createWeapons(mode, [id]);
    applyWeaponRecoil.mockClear();

    shoot(weapons);

    expect(applyWeaponRecoil.mock.calls[0].slice(1)).toEqual([impulse, save, lock]);
  });
});
