import { describe, expect, it, vi } from 'vitest';
import { JET_CHARGES, JET_COOLDOWN, Jetpack } from '../src/jetpack';
import { createOBBBlocks } from '../src/physics';
import { PlayerController } from '../src/player';
import { BlockDef, OBBBlock } from '../src/types';

const callbacks = { onJump: vi.fn(), onSurfaceTouch: vi.fn(), onSlideBoost: vi.fn() };
type Key = 'forward' | 'backward' | 'left' | 'right';

// Com yaw 0, "frente" e -Z e "direita" e +X.
function airborne(velocity: [number, number, number] = [0, 0, 0], ...keys: Key[]): PlayerController {
  const player = new PlayerController();
  player.vel.set(...velocity);
  for (const key of keys) player.keys[key] = true;
  return player;
}

const block = (pos: BlockDef['pos'], size: BlockDef['size']): OBBBlock[] => createOBBBlocks([{ pos, size }]);
// O centro do jogador esta em y = 0: `top` metros abaixo dele fica o topo do chao.
const floorBelow = (top: number) => block([0, -top - 0.5, 0], [40, 1, 40]);
const horizontalSpeed = (player: PlayerController) => Math.hypot(player.vel.x, player.vel.z);

function fire(jet: Jetpack, player: PlayerController, blocks: OBBBlock[] = []): boolean {
  return jet.tryFire(player, blocks);
}

function fireTimes(times: number): Jetpack {
  const jet = new Jetpack();
  for (let i = 0; i < times; i++) {
    fire(jet, airborne());
    jet.update(JET_COOLDOWN);
  }
  return jet;
}

function expectRefused(jet: Jetpack, player: PlayerController, blocks: OBBBlock[] = []): void {
  const charges = jet.charges;
  const velocity = player.vel.toArray();

  expect(fire(jet, player, blocks)).toBe(false);

  expect(jet.charges).toBe(charges);
  expect(player.vel.toArray()).toEqual(velocity);
}

describe('task 20: jato de posicionamento, cargas e uso', () => {
  it('comp. 3: sao 3 cargas e 0,4 s de espera, e o jato comeca cheio', () => {
    const jet = new Jetpack();

    expect([JET_CHARGES, JET_COOLDOWN]).toEqual([3, 0.4]);
    expect(jet.charges).toBe(3);
    expect(jet.isCoolingDown).toBe(false);
  });

  it('comp. 1: no ar o jato sai, gasta 1 carga e mexe so na velocidade', () => {
    const jet = new Jetpack();
    const player = airborne();

    expect(fire(jet, player)).toBe(true);

    expect(jet.charges).toBe(2);
    expect(jet.isCoolingDown).toBe(true);
    expect(player.vel.y).toBeCloseTo(5, 8);
    expect(player.pos.toArray()).toEqual([0, 0, 0]);
  });

  it('comp. 3: saem 3 jatos e nao sai o quarto', () => {
    const jet = fireTimes(3);

    expect(jet.charges).toBe(0);
    expectRefused(jet, airborne());
  });

  it('comp. 3: a espera recusa o jato antes de 0,4 s e libera depois', () => {
    const jet = new Jetpack();
    fire(jet, airborne());

    jet.update(0.39);

    expect(jet.isCoolingDown).toBe(true);
    expectRefused(jet, airborne());

    jet.update(0.02);

    expect(jet.isCoolingDown).toBe(false);
    expect(fire(jet, airborne())).toBe(true);
  });

  it('comp. 3: tocar um bloco recarrega as 3 sem zerar a espera', () => {
    const jet = new Jetpack();
    fire(jet, airborne());

    expect(jet.refill()).toBe(true);

    expect(jet.charges).toBe(3);
    expect(jet.isCoolingDown).toBe(true);
    expectRefused(jet, airborne());
  });

  it('comp. 3: recarregar o jato cheio devolve false', () => {
    expect(new Jetpack().refill()).toBe(false);
  });

  it('comp. 4: a sniper zera as cargas e o toque em bloco as devolve', () => {
    const jet = new Jetpack();

    jet.drain();

    expect(jet.charges).toBe(0);
    expectRefused(jet, airborne());
    expect(jet.refill()).toBe(true);
    expect(jet.charges).toBe(3);
  });

  it('comp. 4: reset deixa o jato cheio e sem espera', () => {
    const jet = fireTimes(2);
    fire(jet, airborne());

    jet.reset();

    expect(jet.charges).toBe(3);
    expect(jet.isCoolingDown).toBe(false);
  });

  it('comp. 3: nao sai com os controles presos', () => {
    const player = airborne([0, -4, 0], 'forward');
    player.freezeControls = true;

    expectRefused(new Jetpack(), player);
  });

  it('comp. 3: nao sai com a trava balistica ativa', () => {
    const player = airborne([0, -4, 0], 'forward');
    player.ballisticLockTimer = 0.01;

    expectRefused(new Jetpack(), player);
  });
});

describe('task 20: ESPACO continua a pular perto de bloco', () => {
  // Um quadro em contato com o bloco, parado.
  function touching(blocks: OBBBlock[]): PlayerController {
    const player = airborne();
    player.update(1 / 60, blocks, callbacks);
    return player;
  }

  it.each([
    ['no chao', floorBelow(0.9)],
    ['na parede', block([0.95, 0, 0], [1, 20, 20])],
  ])('comp. 1: nao sai %s', (_place, blocks) => {
    const player = touching(blocks);
    expect(player.canJumpNow()).toBe(true);

    expectRefused(new Jetpack(), player, blocks);
  });

  it('comp. 1: nao sai logo apos sair do bloco (coyote)', () => {
    const player = touching(floorBelow(0.9));
    player.update(1 / 60, [], callbacks);
    expect(player.isTouchingSurface).toBe(false);
    expect(player.canJumpNow()).toBe(true);

    expectRefused(new Jetpack(), player);
  });

  it('comp. 2: nao sai nem gasta carga se vai tocar um bloco em 0,16 s', () => {
    // A 10 m/s o jogador desce 1,6 m em 0,16 s e alcanca o topo 2,3 m abaixo.
    const player = airborne([0, -10, 0]);

    expectRefused(new Jetpack(), player, floorBelow(2.3));

    expect(player.pos.toArray()).toEqual([0, 0, 0]);
  });

  it('comp. 2: sai se o bloco esta fora do alcance de 0,16 s', () => {
    const jet = new Jetpack();

    expect(fire(jet, airborne([0, -10, 0]), floorBelow(3))).toBe(true);
    expect(jet.charges).toBe(2);
  });
});

describe('task 20: previsao contra plataforma movel', () => {
  // Parede a esquerda do jogador que, em t = 0, anda em X a `speed` m/s.
  function movingWall(faceAt: number, speed: number): OBBBlock[] {
    const travel = 20;
    return createOBBBlocks([
      {
        pos: [faceAt - 0.5, 0, 0],
        size: [1, 20, 20],
        motion: { offset: [Math.sign(speed) * travel, 0, 0], period: (Math.PI * 2 * travel) / Math.abs(speed) },
      },
    ]);
  }

  it('comp. 2: a plataforma que vem a 15 m/s e toca em menos de 0,16 s segura o jato', () => {
    expectRefused(new Jetpack(), airborne(), movingWall(-2, 15));
  });

  it('comp. 2: a plataforma que se afasta mais rapido que o jogador libera o jato', () => {
    const jet = new Jetpack();

    expect(fire(jet, airborne([-10, 0, 0]), movingWall(-1.5, -15))).toBe(true);
    expect(jet.charges).toBe(2);
  });
});

describe('task 20: forca do jato', () => {
  it.each([
    ['frente', 'forward', 0, -6],
    ['tras', 'backward', 0, 6],
    ['direita', 'right', 6, 0],
    ['esquerda', 'left', -6, 0],
  ] as const)('comp. 5: parado, a tecla de %s soma 6 m/s e 2 m/s para cima', (_name, key, x, z) => {
    const player = airborne([0, 0, 0], key);

    player.applyJet();

    expect(player.vel.x).toBeCloseTo(x, 8);
    expect(player.vel.y).toBeCloseTo(2, 8);
    expect(player.vel.z).toBeCloseTo(z, 8);
  });

  it('comp. 5: a tecla vale pelo yaw atual', () => {
    const player = airborne([0, 0, 0], 'forward');
    player.yaw = -Math.PI / 2;

    player.applyJet();

    expect(player.vel.x).toBeCloseTo(6, 8);
    expect(player.vel.z).toBeCloseTo(0, 8);
  });

  it('comp. 5: duas teclas somam 6 m/s na diagonal', () => {
    const player = airborne([0, 0, 0], 'forward', 'right');

    player.applyJet();

    expect(player.vel.x).toBeCloseTo(6 / Math.SQRT2, 8);
    expect(player.vel.z).toBeCloseTo(-6 / Math.SQRT2, 8);
  });

  it('comp. 5: o jogador lento chega no maximo a 12 m/s na horizontal', () => {
    const player = airborne([0, 0, -10], 'forward');

    player.applyJet();

    expect(player.vel.z).toBeCloseTo(-12, 8);
  });

  it('comp. 5: a 40 m/s o jato nao acelera na mesma direcao', () => {
    const player = airborne([0, 0, -40], 'forward');

    player.applyJet();

    expect(player.vel.x).toBeCloseTo(0, 8);
    expect(player.vel.z).toBeCloseTo(-40, 8);
  });

  it('comp. 5: a 40 m/s o jato muda a direcao sem ganhar velocidade', () => {
    const player = airborne([0, 0, -40], 'right');

    player.applyJet();

    expect(horizontalSpeed(player)).toBeCloseTo(40, 8);
    expect(Math.atan2(player.vel.x, -player.vel.z)).toBeCloseTo(Math.atan2(6, 40), 8);
  });

  it('comp. 5: a tecla contra o movimento freia o jogador rapido', () => {
    const player = airborne([0, 0, -40], 'backward');

    player.applyJet();

    expect(player.vel.z).toBeCloseTo(-34, 8);
  });

  it.each([
    ['com tecla', 'forward', -3],
    ['sem tecla', null, 0],
  ] as const)('comp. 5 e 6: %s, corta a queda de 10 m/s pela metade antes de somar', (_name, key, vertical) => {
    const player = airborne([0, -10, 0], ...(key ? [key] : []));

    player.applyJet();

    expect(player.vel.y).toBeCloseTo(vertical, 8);
  });

  it('comp. 6: sem WASD a horizontal nao muda', () => {
    const player = airborne([7, 0, -30]);

    player.applyJet();

    expect(player.vel.toArray()).toEqual([7, 5, -30]);
  });

  it.each([
    ['com tecla', 'forward', 8, 9.3],
    ['sem tecla', null, 8, 9.3],
    ['sem tecla', null, 15, 15],
    ['com tecla', 'forward', 15, 15],
  ] as const)('comp. 7: %s, subindo a %s m/s a subida final respeita o teto', (_name, key, before, after) => {
    const player = airborne([0, before, 0], ...(key ? [key] : []));

    player.applyJet();

    expect(player.vel.y).toBeCloseTo(after, 8);
  });

  it('comp. 3 e 7: 3 jatos sem teclas apos um pulo nunca passam de 9,3 m/s', () => {
    const jet = new Jetpack();
    const player = airborne([0, 9.3, 0]);
    const climbs: number[] = [];

    for (let shot = 0; shot < 3; shot++) {
      fire(jet, player);
      climbs.push(player.vel.y);
      for (let frame = 0; frame < 25; frame++) {
        player.update(1 / 60, [], callbacks);
        jet.update(1 / 60);
      }
    }

    expect(climbs).toEqual([9.3, 9.3, 9.3]);
    expect(jet.charges).toBe(0);
    expectRefused(jet, player);
  });
});
