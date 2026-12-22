import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SynthAudio } from '../src/audio';
import type { PlayerController } from '../src/player';
import type { GameMode, WeaponId } from '../src/types';
import { WeaponSystem } from '../src/weapons';

const ALL: WeaponId[] = ['sniper', 'revolver', 'shotgun', 'pistol', 'smg'];
const FULL = { sniper: 1, revolver: 1, shotgun: 2, pistol: 10, smg: 16 };
const EMPTY = { sniper: 0, revolver: 0, shotgun: 0, pistol: 0, smg: 0 };
const SHARED_MODES: GameMode[] = ['contest', 'multiplayer'];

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
  const weapons = new WeaponSystem(new THREE.Scene(), loadout);
  weapons.setMode(mode);
  return weapons;
}

// Passa o saque, o intervalo entre tiros das armas usadas e do bloqueio de recarga (0,14 s).
function waitAfterShot(weapons: WeaponSystem) {
  for (let i = 0; i < 20; i++) weapons.update(0.05, player, camera, [], audio, [], () => {});
}

function fireWeapon(weapons: WeaponSystem, id: WeaponId) {
  weapons.switchLoadoutSlot(weapons.usableWeapons.indexOf(id));
  expect(weapons.currentWeapon).toBe(id);
  waitAfterShot(weapons); // saque da troca
  expect(weapons.fireOnce(player, camera, [], audio).fired).toBe(true);
  waitAfterShot(weapons);
}

function readShots(weapons: WeaponSystem) {
  return Object.fromEntries(ALL.map((id) => [id, weapons.getAvailableShots(id)]));
}

describe('task 09: armas no modo Speed', () => {
  it('comp. 1: speed tem as 5 armas nos slots 0 a 4, na ordem, com municao cheia', () => {
    const weapons = createWeapons('speed');

    expect(weapons.usableWeapons).toEqual(ALL);
    expect(readShots(weapons)).toEqual(FULL);
    ALL.forEach((id, slot) => {
      weapons.switchLoadoutSlot(slot);
      expect(weapons.currentWeapon).toBe(id);
    });
  });

  it('comp. 1: cada arma do speed gasta so a propria municao', () => {
    const weapons = createWeapons('speed');

    fireWeapon(weapons, 'shotgun');
    fireWeapon(weapons, 'smg');

    expect(readShots(weapons)).toEqual({ ...FULL, shotgun: 1, smg: 15 });
  });

  it('comp. 1: as 5 continuam disponiveis depois de gastar e recarregar', () => {
    const weapons = createWeapons('speed');
    fireWeapon(weapons, 'revolver');

    weapons.tryTouchReload(audio);

    expect(weapons.usableWeapons).toEqual(ALL);
  });

  it.each(SHARED_MODES)('comp. 2: %s usa so o loadout, com carga compartilhada e a mesma arma inicial', (mode) => {
    const weapons = createWeapons(mode, ['shotgun', 'smg']);

    expect(weapons.usableWeapons).toEqual(['shotgun', 'smg']);
    expect(weapons.currentWeapon).toBe('shotgun');
    fireWeapon(weapons, 'shotgun');
    expect(readShots(weapons)).toEqual({ sniper: 0, revolver: 0, shotgun: 1, pistol: 5, smg: 8 });
  });

  it.each(SHARED_MODES)('comp. 2: %s aceita no maximo 2 armas, no construtor e em setLoadout', (mode) => {
    const weapons = createWeapons(mode, ['sniper', 'shotgun', 'smg']);
    expect(weapons.usableWeapons).toEqual(['sniper', 'shotgun']);

    weapons.setLoadout(['pistol', 'smg', 'revolver']);

    expect(weapons.usableWeapons).toEqual(['pistol', 'smg']);
    expect(weapons.currentWeapon).toBe('pistol');
  });

  it.each(SHARED_MODES)('comp. 2: %s recarrega so quando a carga foi gasta', (mode) => {
    const weapons = createWeapons(mode);
    expect(weapons.tryTouchReload(audio)).toBe(false);
    fireWeapon(weapons, 'pistol');

    expect(weapons.tryTouchReload(audio)).toBe(true);

    expect(readShots(weapons)).toEqual(FULL);
  });

  it.each(SHARED_MODES)('comp. 2: %s volta para loadout[0] no reset, com outra arma inicial no speed', (mode) => {
    const weapons = createWeapons(mode, ['shotgun', 'pistol']);
    weapons.setSpeedStartWeapon('smg');
    weapons.switchLoadoutSlot(1);

    weapons.reset();

    expect(weapons.currentWeapon).toBe('shotgun');
  });

  it('comp. 3: entrar, jogar e sair do speed nao muda o loadout', () => {
    const weapons = createWeapons('contest', ['shotgun', 'pistol']);

    weapons.setMode('speed');
    weapons.setSpeedStartWeapon('sniper');
    weapons.reset();
    fireWeapon(weapons, 'smg');
    weapons.switchLoadoutSlot(undefined, -1);
    weapons.tryTouchReload(audio);
    expect(weapons.loadout).toEqual(['shotgun', 'pistol']);
    weapons.setMode('contest');

    expect(weapons.loadout).toEqual(['shotgun', 'pistol']);
    expect(weapons.usableWeapons).toEqual(['shotgun', 'pistol']);
  });

  it('comp. 4: reset no speed poe o revolver na mao por padrao, mesmo fora do loadout', () => {
    const weapons = createWeapons('speed', ['shotgun', 'smg']);
    weapons.switchLoadoutSlot(4);

    weapons.reset();

    expect(weapons.currentWeapon).toBe('revolver');
  });

  it.each(ALL)('comp. 4: reset no speed poe na mao a arma inicial escolhida (%s)', (id) => {
    const weapons = createWeapons('speed');
    weapons.setSpeedStartWeapon(id);
    weapons.switchLoadoutSlot(undefined, 1);

    weapons.reset();

    expect(weapons.currentWeapon).toBe(id);
  });

  it.each([
    ['speed', 'contest'],
    ['speed', 'multiplayer'],
    ['contest', 'speed'],
    ['multiplayer', 'speed'],
    ['contest', 'multiplayer'],
    ['multiplayer', 'contest'],
  ] as const)('comp. 4: trocar de %s para %s poe na mao uma arma do modo novo', (from, to) => {
    const weapons = createWeapons(from, ['shotgun', 'pistol']);
    // no speed, o slot 4 e a smg, que esta fora do loadout
    weapons.switchLoadoutSlot(from === 'speed' ? 4 : 1);

    weapons.setMode(to);

    expect(weapons.usableWeapons).toContain(weapons.currentWeapon);
  });

  it.each(ALL)('comp. 5: speed recarrega as 5 quando so a arma %s gastou', (id) => {
    // loadout de outras duas armas, para cobrir armas dentro e fora dele
    const weapons = createWeapons('speed', ['revolver', 'pistol']);
    weapons.independentAmmo[id] -= 1;

    expect(weapons.tryTouchReload(audio)).toBe(true);

    expect(readShots(weapons)).toEqual(FULL);
  });

  it('comp. 5: speed com as 5 cheias nao recarrega', () => {
    const weapons = createWeapons('speed');

    expect(weapons.tryTouchReload(audio)).toBe(false);
  });

  it('comp. 5: um toque recarrega todas as armas gastas no speed', () => {
    const weapons = createWeapons('speed');
    fireWeapon(weapons, 'sniper');

    expect(weapons.tryTouchReload(audio)).toBe(true);

    expect(readShots(weapons)).toEqual(FULL);
  });

  it.each(['contest', 'speed', 'multiplayer'] as const)('comp. 6: sniper esvazia todas as armas no %s', (mode) => {
    const weapons = createWeapons(mode, ['sniper', 'pistol']);

    fireWeapon(weapons, 'sniper');

    expect(readShots(weapons)).toEqual(EMPTY);
  });

  it.each([
    [0, 1, 1],
    [4, 1, 0],
    [0, -1, 4],
    [4, -1, 3],
  ] as const)('comp. 7: no speed, do slot %i com passo %i vai ao slot %i', (from, step, to) => {
    const weapons = createWeapons('speed');
    weapons.switchLoadoutSlot(from);
    expect(weapons.currentWeapon).toBe(ALL[from]);

    expect(weapons.switchLoadoutSlot(undefined, step)).toBe(true);

    expect(weapons.currentWeapon).toBe(ALL[to]);
  });

  it('comp. 7: sem passo, a troca avanca uma arma', () => {
    const weapons = createWeapons('speed');

    weapons.switchLoadoutSlot();

    expect(weapons.currentWeapon).toBe('shotgun');
  });

  it.each([1, -1] as const)('comp. 7: no contest, passo %i alterna entre as 2 armas', (step) => {
    const weapons = createWeapons('contest');

    weapons.switchLoadoutSlot(undefined, step);
    expect(weapons.currentWeapon).toBe('pistol');
    weapons.switchLoadoutSlot(undefined, step);

    expect(weapons.currentWeapon).toBe('revolver');
  });

  it.each([1, -1] as const)('comp. 7: com uma arma no loadout, passo %i nao troca', (step) => {
    const weapons = createWeapons('contest', ['smg']);

    expect(weapons.switchLoadoutSlot(undefined, step)).toBe(false);
    expect(weapons.currentWeapon).toBe('smg');
  });

  it.each([
    ['speed', -1],
    ['speed', 5],
    ['contest', -1],
    ['contest', 2],
    ['contest', 4],
    ['multiplayer', 2],
  ] as const)('comp. 7: no %s, o slot %i nao existe e nada muda', (mode, slot) => {
    const weapons = createWeapons(mode);

    expect(weapons.switchLoadoutSlot(slot)).toBe(false);
    expect(weapons.currentWeapon).toBe('revolver');
  });
});
