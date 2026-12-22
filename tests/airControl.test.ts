import { describe, expect, it, vi } from 'vitest';
import { createOBBBlocks } from '../src/physics';
import { PlayerController } from '../src/player';
import { GameMode } from '../src/types';

const DEG = Math.PI / 180;
const callbacks = { onJump: vi.fn(), onSurfaceTouch: vi.fn(), onSlideBoost: vi.fn() };
type Key = 'forward' | 'left' | 'right';

// Com yaw 0, "frente" e -Z. O angulo e o da velocidade em relacao a frente, positivo para +X.
function flying(speed: number, angleDeg: number, key: Key | null = 'forward', mode: GameMode = 'contest') {
  const player = new PlayerController();
  player.mode = mode;
  player.vel.set(speed * Math.sin(angleDeg * DEG), 0, -speed * Math.cos(angleDeg * DEG));
  if (key) player.keys[key] = true;
  return player;
}

function fly(player: PlayerController, seconds: number, fps = 60): PlayerController {
  for (let i = 0; i < Math.round(seconds * fps); i++) player.update(1 / fps, [], callbacks);
  return player;
}

const angleOf = (p: PlayerController) => Math.atan2(p.vel.x, -p.vel.z) / DEG;
const speedOf = (p: PlayerController) => Math.hypot(p.vel.x, p.vel.z);

// Um quadro esperado: arrasto, giro, depois aceleracao na frente.
function expected(speed: number, angleDeg: number, turnDeg: number, accel: number, drag = 0.05, dt = 1 / 60) {
  const after = speed / (1 + drag * dt);
  const angle = (angleDeg - turnDeg) * DEG;
  return [after * Math.sin(angle), -after * Math.cos(angle) - accel];
}

function expectHorizontal(player: PlayerController, [x, z]: number[]): void {
  expect(player.vel.x).toBeCloseTo(x, 8);
  expect(player.vel.z).toBeCloseTo(z, 8);
}

describe('tasks 08, 16 e 19: controle no ar', () => {
  it('task 19 comp. 8: a aceleracao no ar e 70', () => {
    const player = flying(0, 0);

    player.update(0.01, [], callbacks);

    expect(player.vel.z).toBeCloseTo(-0.7, 8);
  });

  it.each(['contest', 'speed', 'multiplayer'] as const)('comp. 2 e 6: (task 19 comp. 7): no modo %s gira 150 graus por segundo', (mode) => {
    const player = fly(flying(40, 70, 'forward', mode), 0.4);

    expect(angleOf(player)).toBeCloseTo(10, 1);
  });

  it.each([
    ['direita', 10],
    ['esquerda', -10],
  ])('comp. 2: pela %s o giro para na direcao pedida, sem passar', (_side, start) => {
    const player = fly(flying(20, start), 1);

    expect(angleOf(player)).toBeCloseTo(0, 6);
  });

  it('comp. 2: gira tambem para uma tecla lateral', () => {
    const player = fly(flying(40, 20, 'right'), 0.2);

    expect(angleOf(player)).toBeCloseTo(50, 1);
  });

  it('comp. 2 e Nunca: o giro mantem a velocidade horizontal e nao muda a queda', () => {
    const steered = fly(flying(40, 70), 0.5);
    const free = fly(flying(40, 70, null), 0.5);

    expect(speedOf(steered)).toBeCloseTo(speedOf(free), 8);
    expect(steered.vel.y).toBe(free.vel.y);
  });

  it('comp. 2: com 10,4 m/s nao ha giro, so a aceleracao', () => {
    const player = fly(flying(10.4, 60), 1 / 60);

    expectHorizontal(player, expected(10.4, 60, 0, 70 / 60));
  });

  it('comp. 2 e 4: com 10,6 m/s gira antes de acelerar', () => {
    const player = fly(flying(10.6, 60), 1 / 60);

    expectHorizontal(player, expected(10.6, 60, 150 / 60, 70 / 60));
  });

  it.each([
    [151, 150 / 60],
    [164, 150 / 60],
    [166, 0],
    [180, 0],
  ])('comp. 3 (task 19 comp. 9): a %i graus o giro do quadro e de %f grau', (angle, turn) => {
    const player = fly(flying(20, angle), 1 / 60);

    expectHorizontal(player, expected(20, angle, turn, 70 / 60));
  });

  it('comp. 5: na trava balistica nao ha giro e a aceleracao e 27 x 0,06', () => {
    const player = flying(20, 90);
    player.ballisticLockTimer = 1;

    fly(player, 1 / 60);

    expectHorizontal(player, expected(20, 90, 0, (27 * 0.06) / 60, 0.008));
  });

  it('comp. 6: sem tecla a trajetoria so tem o arrasto de hoje', () => {
    const player = fly(flying(20, 60, null), 1 / 60);

    expectHorizontal(player, expected(20, 60, 0, 0));
  });

  it.each([30, 60, 144])('comp. 7 (T-16 comp. 4): a %i fps gira 60 graus em 0,4 s', (fps) => {
    const player = fly(flying(40, 70), 0.4, fps);

    expect(Math.abs(angleOf(player) - 10)).toBeLessThanOrEqual(1);
  });

  // A 4000 m/s, no speed, a aceleracao no ar quase nao muda o angulo: a medida e so do giro.
  it.each([30, 60, 144])('task 19 comp. 10: a %i fps gira 150 graus em 1 s, partindo de 160', (fps) => {
    const player = fly(flying(4000, 160, 'forward', 'speed'), 1, fps);

    expect(Math.abs(angleOf(player) - 10)).toBeLessThanOrEqual(1);
  });

  it.each([
    ['frente', ['forward']],
    ['direita', ['right']],
    ['frente e direita', ['forward', 'right']],
  ] as [string, Key[]][])('T-16 Nunca: de 0, com %s, nao passa de 10,5 m/s', (_name, keys) => {
    const player = flying(0, 0, null);
    for (const key of keys) player.keys[key] = true;
    let fastest = 0;

    for (let frame = 0; frame < 180; frame++) {
      player.update(1 / 60, [], callbacks);
      fastest = Math.max(fastest, speedOf(player));
    }

    expect(fastest).toBeGreaterThan(10.4);
    expect(fastest).toBeLessThanOrEqual(10.5 + 1e-9);
  });
});

describe('task 19 comp. 4: velocidade controlada', () => {
  // Acima de 26 m/s o contest soma (v - 26) x 0,032 ao arrasto de 0,05.
  it('no contest, a 40 m/s o arrasto e maior', () => {
    const player = fly(flying(40, 0, null), 1 / 60);

    expect(speedOf(player)).toBeCloseTo(40 / (1 + (0.05 + 14 * 0.032) / 60), 8);
  });
});

describe('task 08 comp. 8: em contato com parede', () => {
  // Numeros tirados do player.ts anterior a task: velocidade apos 1 e apos 30 quadros.
  it.each([
    [8, [0.3181980515, -0.3533333333, -8.3048813664], [0, -4.188541990165, -14.836199774432]],
    [20, [0, -0.3533333333, -19.9667082871], [0, -4.188541990165, -19.490159518777]],
  ])('a %i m/s nao gira e acelera como antes', (speed, first, last) => {
    const wall = createOBBBlocks([{ pos: [1.45, 0, 0], size: [2, 40, 200], kind: 'wall' }]);
    const player = new PlayerController();
    player.vel.set(0, 0, -speed);
    player.update(1 / 60, wall, callbacks); // encosta na parede antes de apertar as teclas
    player.keys.forward = true;
    player.keys.right = true;

    player.update(1 / 60, wall, callbacks);
    const afterFirst = player.vel.toArray();
    for (let i = 1; i < 30; i++) player.update(1 / 60, wall, callbacks);

    expect(player.isTouchingSurface).toBe(true);
    first.forEach((value, i) => expect(afterFirst[i]).toBeCloseTo(value, 8));
    last.forEach((value, i) => expect(player.vel.toArray()[i]).toBeCloseTo(value, 8));
  });
});
