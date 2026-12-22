import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SynthAudio } from '../src/audio';
import type { PlayerController } from '../src/player';
import type { WeaponId } from '../src/types';
import { FireOutcome, WEAPON_SPECS, WeaponSystem } from '../src/weapons';

const COOLDOWNS: [WeaponId, number][] = [
  ['sniper', 1.5], ['revolver', 0.9], ['shotgun', 0.6], ['pistol', 0.35], ['smg', 0.1],
];

const aim = new THREE.Vector3();
const audio = {
  playReload: vi.fn(), playEmpty: vi.fn(), playSniper: vi.fn(), playRevolver: vi.fn(),
  playShotgun: vi.fn(), playPistol: vi.fn(), playSmg: vi.fn(),
};
const sound = audio as unknown as SynthAudio;

const player = {
  freezeControls: false,
  kickPitch: 0,
  cameraRoll: 0,
  isTouchingSurface: false,
  isSliding: false,
  vel: new THREE.Vector3(),
  getAimDirection: (out: THREE.Vector3) => out.copy(aim),
  getEyePosition: (out: THREE.Vector3) => out.set(0, 0, 0),
  applyWeaponRecoil() {},
} as unknown as PlayerController;

const camera = new THREE.PerspectiveCamera();

beforeEach(() => {
  vi.stubGlobal('window', { innerWidth: 1366, innerHeight: 768 });
  aim.set(0, 0, -1);
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllGlobals());

/** Speed (municao separada) com a arma pedida na mao e sem espera. */
function hold(id: WeaponId) {
  const weapons = new WeaponSystem(new THREE.Scene());
  weapons.setMode('speed');
  weapons.setSpeedStartWeapon(id);
  weapons.reset();
  return weapons;
}

/** Avanca o tempo em passos de no maximo 0,01 s e devolve os tiros que o update disparou. */
function advance(weapons: WeaponSystem, seconds: number) {
  const fired: FireOutcome[] = [];
  const steps = Math.round(seconds / 0.01);
  for (let i = 0; i < steps; i++) {
    weapons.update(0.01, player, camera, [], sound, [], (outcome) => fired.push(outcome));
  }
  return fired;
}

const click = (weapons: WeaponSystem) => weapons.fireOnce(player, camera, [], sound);

function refill(weapons: WeaponSystem) {
  for (const id of Object.keys(WEAPON_SPECS) as WeaponId[]) {
    weapons.independentAmmo[id] = WEAPON_SPECS[id].maxAmmo;
  }
}

/** Atira e repoe a municao: daqui em diante so a espera segura o tiro. */
function shoot(weapons: WeaponSystem) {
  expect(click(weapons).fired).toBe(true);
  refill(weapons);
}

function switchTo(weapons: WeaponSystem, id: WeaponId) {
  expect(weapons.switchLoadoutSlot(weapons.usableWeapons.indexOf(id))).toBe(true);
}

describe('task 17 comp. 1: espera por arma', () => {
  it.each(COOLDOWNS)('%s espera %d s', (id, cooldown) => {
    expect(WEAPON_SPECS[id].cooldown).toBe(cooldown);
  });

  it.each(COOLDOWNS)('%s nao atira antes de %d s', (id, cooldown) => {
    const weapons = hold(id);
    shoot(weapons);
    advance(weapons, cooldown - 0.02);

    expect(click(weapons).fired).toBe(false);
  });

  it.each(COOLDOWNS)('%s atira depois de %d s', (id, cooldown) => {
    const weapons = hold(id);
    shoot(weapons);
    advance(weapons, cooldown + 0.02);

    expect(click(weapons).fired).toBe(true);
  });

  it.each(['contest', 'multiplayer'] as const)('vale no %s', (mode) => {
    const weapons = new WeaponSystem(new THREE.Scene(), ['pistol', 'smg']);
    weapons.setMode(mode);
    expect(click(weapons).fired).toBe(true);
    advance(weapons, 0.2);

    expect(click(weapons).fired).toBe(false);
  });

  it('clicar sem parar a pistola por 2 s da 6 tiros', () => {
    const weapons = hold('pistol');
    let shots = 0;
    for (let i = 0; i < 200; i++) {
      if (click(weapons).fired) shots++;
      shots += advance(weapons, 0.01).length;
    }

    expect(shots).toBe(6);
  });
});

describe('task 17 comp. 2: cada arma tem a sua espera', () => {
  it('atirar com uma nao impoe a espera dela a outra', () => {
    const weapons = hold('sniper');
    shoot(weapons);
    switchTo(weapons, 'pistol');
    advance(weapons, 0.08);

    expect(click(weapons).fired).toBe(true);
  });

  it.each(COOLDOWNS.filter(([id]) => id !== 'smg'))(
    'ir e voltar nao encurta a espera da %s (%d s)',
    (id, cooldown) => {
      const weapons = hold(id);
      shoot(weapons);
      switchTo(weapons, 'smg');
      switchTo(weapons, id);
      advance(weapons, cooldown - 0.02);

      expect(click(weapons).fired).toBe(false);
    }
  );

  it('a arma guardada continua a contar a espera', () => {
    const weapons = hold('sniper');
    shoot(weapons);
    switchTo(weapons, 'pistol');
    advance(weapons, 1.44);
    switchTo(weapons, 'sniper');
    advance(weapons, 0.08);

    expect(click(weapons).fired).toBe(true);
  });

  it('alternar duas armas nao passa do limite de cada uma em 2 s', () => {
    const weapons = hold('revolver');
    const shots: Partial<Record<WeaponId, number>> = { revolver: 0, pistol: 0 };
    for (let i = 0; i < 20; i++) {
      const id = weapons.currentWeapon;
      if (click(weapons).fired) shots[id]!++;
      refill(weapons);
      advance(weapons, 0.1);
      switchTo(weapons, id === 'revolver' ? 'pistol' : 'revolver');
      refill(weapons);
    }

    expect(shots.revolver).toBeLessThanOrEqual(3);
    expect(shots.pistol).toBeLessThanOrEqual(6);
  });
});

describe('task 17 comp. 3: saque de 0,06 s', () => {
  it.each([
    [0.04, false],
    [0.08, true],
  ])('%d s depois da troca, o tiro sai: %s', (seconds, fired) => {
    const weapons = hold('revolver');
    switchTo(weapons, 'pistol');
    advance(weapons, seconds);

    expect(click(weapons).fired).toBe(fired);
  });
});

describe('task 17 comp. 4: recarga, reset e setSpeedWeapons', () => {
  it('a recarga no toque nao zera a espera', () => {
    const weapons = hold('revolver');
    expect(click(weapons).fired).toBe(true);
    advance(weapons, 0.2);

    expect(weapons.tryTouchReload(sound)).toBe(true);

    expect(weapons.getAvailableShots('revolver')).toBe(1);
    expect(click(weapons).fired).toBe(false);
  });

  it('reset zera a espera da arma da mao', () => {
    const weapons = hold('sniper');
    shoot(weapons);

    weapons.reset();

    expect(click(weapons).fired).toBe(true);
  });

  it('reset zera a espera da arma guardada', () => {
    const weapons = hold('revolver');
    shoot(weapons);
    switchTo(weapons, 'sniper');
    advance(weapons, 0.08);
    shoot(weapons);

    weapons.reset();
    switchTo(weapons, 'sniper');
    advance(weapons, 0.08);

    expect(click(weapons).fired).toBe(true);
  });

  it('a arma que sai e volta por setSpeedWeapons mantem a espera que faltava', () => {
    const weapons = hold('revolver');
    shoot(weapons);

    weapons.setSpeedWeapons(['pistol', 'smg']);
    weapons.setSpeedWeapons(['revolver', 'pistol']);
    refill(weapons);
    if (weapons.currentWeapon !== 'revolver') switchTo(weapons, 'revolver');
    advance(weapons, 0.2);

    expect(click(weapons).fired).toBe(false);
  });

  it('setSpeedWeapons nao muda a espera da arma da mao', () => {
    const weapons = hold('revolver');
    shoot(weapons);

    weapons.setSpeedWeapons(['revolver', 'pistol']);
    advance(weapons, 0.2);

    expect(click(weapons).fired).toBe(false);
  });
});

describe('task 17 comp. 5: clique adiantado', () => {
  /** Revolver (0,9 s) com um tiro dado e um segundo clique `at` segundos depois. */
  function clickAt(at: number) {
    const weapons = hold('revolver');
    shoot(weapons);
    advance(weapons, at);
    expect(click(weapons).fired).toBe(false);
    return weapons;
  }

  it('a 0,10 s do fim, o tiro sai sozinho, uma vez, so quando a espera acaba', () => {
    const weapons = clickAt(0.8);
    click(weapons);

    expect(advance(weapons, 0.08)).toHaveLength(0);
    expect(advance(weapons, 0.04)).toHaveLength(1);
    refill(weapons);
    expect(advance(weapons, 2)).toHaveLength(0);
  });

  it('a 0,14 s do fim, o clique se perde', () => {
    const weapons = clickAt(0.76);

    expect(advance(weapons, 1)).toHaveLength(0);
  });

  it('o tiro usa a mira do momento do tiro', () => {
    const weapons = clickAt(0.8);
    aim.set(1, 0, 0);

    const [outcome] = advance(weapons, 0.2);

    expect(outcome.traces[0].end).toEqual([260, 0, 0]);
  });

  it('trocar de arma apaga o clique, mesmo que volte antes do fim', () => {
    const weapons = clickAt(0.8);
    switchTo(weapons, 'pistol');
    switchTo(weapons, 'revolver');

    expect(advance(weapons, 1)).toHaveLength(0);
  });

  it('o clique nao passa para a arma que entra', () => {
    const weapons = clickAt(0.8);
    switchTo(weapons, 'pistol');

    expect(advance(weapons, 1)).toHaveLength(0);
  });

  it('reset apaga o clique', () => {
    const weapons = clickAt(0.8);
    weapons.reset();

    expect(advance(weapons, 1)).toHaveLength(0);
  });

  it('cancelQueuedShot (pausa ou fim) apaga o clique, sem tiro nem gasto', () => {
    const weapons = clickAt(0.8);

    weapons.cancelQueuedShot();

    expect(advance(weapons, 1)).toHaveLength(0);
    expect(weapons.getAvailableShots('revolver')).toBe(1);
  });

  it('cancelQueuedShot nao encurta a espera', () => {
    const weapons = clickAt(0.5);

    weapons.cancelQueuedShot();
    advance(weapons, 0.2);

    expect(weapons.isCoolingDown).toBe(true);
    expect(click(weapons).fired).toBe(false);
  });

  it('depois de cancelQueuedShot, um clique novo atira', () => {
    const weapons = clickAt(0.8);
    weapons.cancelQueuedShot();
    advance(weapons, 0.2);

    expect(click(weapons).fired).toBe(true);
  });

  it('sem municao o clique nao fica guardado', () => {
    const weapons = hold('revolver');
    click(weapons);
    advance(weapons, 0.8);
    click(weapons);
    refill(weapons);

    expect(advance(weapons, 1)).toHaveLength(0);
  });

  it('sem municao e sem espera, o clique toca o som de vazio', () => {
    const weapons = hold('revolver');
    click(weapons);
    advance(weapons, 1);

    expect(click(weapons).fired).toBe(false);

    expect(audio.playEmpty).toHaveBeenCalledTimes(1);
  });

  it('a arma automatica nao guarda o clique', () => {
    const weapons = hold('smg');
    shoot(weapons);
    advance(weapons, 0.05);
    click(weapons);

    expect(advance(weapons, 1)).toHaveLength(0);
  });
});

describe('task 17 comp. 6: tiro bloqueado e tiro adiantado', () => {
  it('o bloqueado nao gasta municao, nao toca som e nao devolve tiro', () => {
    const weapons = hold('pistol');
    click(weapons);
    advance(weapons, 0.1);

    const outcome = click(weapons);

    expect(outcome).toEqual({ fired: false, traces: [], playerHits: [] });
    expect(weapons.getAvailableShots('pistol')).toBe(9);
    expect(audio.playPistol).toHaveBeenCalledTimes(1);
    expect(audio.playEmpty).not.toHaveBeenCalled();
  });

  it('o tiro adiantado passa pelo onFired, com municao e som de um tiro', () => {
    const weapons = hold('pistol');
    click(weapons);
    advance(weapons, 0.28);
    click(weapons);

    const fired = advance(weapons, 0.2);

    expect(fired).toHaveLength(1);
    expect(fired[0].fired).toBe(true);
    expect(fired[0].traces.map((trace) => trace.weapon)).toEqual(['pistol']);
    expect(weapons.getAvailableShots('pistol')).toBe(8);
    expect(audio.playPistol).toHaveBeenCalledTimes(2);
  });
});

describe('task 17 comp. 7: SMG com o gatilho preso', () => {
  it('atira a cada 0,1 s', () => {
    const weapons = hold('smg');
    click(weapons);
    weapons.isTriggerHeld = true;
    const times = [0];
    for (let step = 1; step <= 200; step++) {
      weapons.update(0.005, player, camera, [], sound, [], () => times.push(step * 0.005));
    }
    const gaps = times.slice(1).map((time, i) => time - times[i]);

    expect(gaps.length).toBeGreaterThanOrEqual(9);
    expect(Math.min(...gaps)).toBeGreaterThan(0.099);
    expect(Math.max(...gaps)).toBeLessThan(0.106);
  });
});

describe('task 17 comp. 8: isCoolingDown', () => {
  it('e falso com a arma pronta', () => {
    expect(hold('revolver').isCoolingDown).toBe(false);
  });

  it.each([
    [0.88, true],
    [0.92, false],
  ])('%d s depois do tiro do revolver e %s', (seconds, coolingDown) => {
    const weapons = hold('revolver');
    shoot(weapons);
    advance(weapons, seconds);

    expect(weapons.isCoolingDown).toBe(coolingDown);
  });

  it('segue a arma da mao', () => {
    const weapons = hold('sniper');
    shoot(weapons);
    switchTo(weapons, 'pistol');
    advance(weapons, 0.08);
    expect(weapons.isCoolingDown).toBe(false);

    switchTo(weapons, 'sniper');
    advance(weapons, 0.08);

    expect(weapons.isCoolingDown).toBe(true);
  });
});
