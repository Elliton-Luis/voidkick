import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SynthAudio } from '../src/audio';
import {
  isBlockWarning, resetBlockTraits, touchBlock, updateBlockTraits, WARNING_SEC,
} from '../src/blockTraits';
import { Jetpack } from '../src/jetpack';
import { ObjectiveRun } from '../src/objectiveRun';
import { createOBBBlocks, raycastOBBBlocks, updateOBBBlocksMotion } from '../src/physics';
import { PlayerController } from '../src/player';
import { BlockDef, BlockTrait, OBBBlock } from '../src/types';
import { WeaponSystem } from '../src/weapons';

const FPS = 60;
const DT = 1 / FPS;
const GRAVITY_STEP = 10.6 * DT;
/** Centro do jogador em pé sobre um topo em y = 0. */
const STANDING_Y = 0.9;

const BLINK: BlockTrait = { type: 'blink', solidSec: 2, goneSec: 1 };
const SHRINK: BlockTrait = { type: 'shrink', minScale: 0.4, period: 4 };
const CRUMBLE: BlockTrait = { type: 'crumble', holdSec: 1, goneSec: 2 };
const FLOOR: BlockDef = { pos: [0, -0.5, 0], size: [6, 1, 6] };

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const floorWith = (trait?: BlockTrait, extra: Partial<BlockDef> = {}) =>
  createOBBBlocks([{ ...FLOOR, trait, ...extra }]);

function playerAt(x: number, y: number, z: number): PlayerController {
  const player = new PlayerController();
  player.pos.set(x, y, z);
  return player;
}

/** Mesma ordem do jogo: o tempo avança, as peças mudam, o jogador se move. */
function simulate(player: PlayerController, blocks: OBBBlock[], from: number, to: number) {
  const touched: number[] = [];
  let peakSpeed = 0;
  let frame = 0;
  const frames = Math.round((to - from) * FPS);
  while (frame < frames) {
    const start = from + frame * DT;
    const time = from + ++frame * DT;
    updateBlockTraits(blocks, time);
    player.update(DT, blocks, {
      onJump: () => {},
      onSlideBoost: () => {},
      onSurfaceTouch: (_isNew, _normal, block) => {
        touched.push(block.id);
        touchBlock(block, time);
      },
    }, start);
    peakSpeed = Math.max(peakSpeed, player.vel.length());
  }
  return { touched, peakSpeed };
}

const solidAt = (blocks: OBBBlock[], time: number) => {
  updateBlockTraits(blocks, time);
  return blocks[0].isSolid;
};
const scaleAt = (blocks: OBBBlock[], time: number) => {
  updateBlockTraits(blocks, time);
  return blocks[0].scale;
};
/** Raio vertical de cima para baixo. */
const rayDown = (blocks: OBBBlock[], x = 0) => raycastOBBBlocks(at(x, 10, 0), at(0, -1, 0), 50, blocks);

describe('task 21 comp. 1: blink', () => {
  it.each([
    [0, true], [1.99, true], [2.01, false], [2.99, false], [3.01, true], [5.01, false],
  ])('em %s s o bloco sólido é %s', (time, expected) => {
    expect(solidAt(floorWith(BLINK), time)).toBe(expected);
  });

  it.each([[1.49, true], [1.51, false]])('phaseSec 0,5 adianta o ciclo: em %s s sólido é %s', (time, expected) => {
    expect(solidAt(floorWith({ ...BLINK, phaseSec: 0.5 }), time)).toBe(expected);
  });

  it('o estado depende só do stageTime, não do histórico de chamadas', () => {
    const played = floorWith(BLINK);
    [0, 0.5, 2.5, 3.5].forEach((time) => solidAt(played, time));

    expect(solidAt(played, 2.5)).toBe(solidAt(floorWith(BLINK), 2.5));
  });

  it('comp. 8: com o stageTime parado o ciclo não anda', () => {
    const blocks = floorWith(BLINK);
    const states = [1.9, 1.9, 1.9, 1.9].map((time) => solidAt(blocks, time));

    expect(states).toEqual([true, true, true, true]);
  });
});

describe('task 21 comp. 2: shrink', () => {
  it.each([[0, 1], [1, 0.7], [2, 0.4], [3, 0.7], [4, 1]])('em %s s a escala é %s', (time, expected) => {
    expect(scaleAt(floorWith(SHRINK), time)).toBeCloseTo(expected, 8);
  });

  it('phaseDeg 180 começa no mínimo', () => {
    expect(scaleAt(floorWith({ ...SHRINK, phaseDeg: 180 }), 0)).toBeCloseTo(0.4, 8);
  });

  it('encolhe X e Z e não muda a altura', () => {
    const blocks = floorWith(SHRINK);

    updateBlockTraits(blocks, 2);

    expect(blocks[0].halfSize.x).toBeCloseTo(1.2, 8);
    expect(blocks[0].halfSize.y).toBeCloseTo(0.5, 8);
    expect(blocks[0].halfSize.z).toBeCloseTo(1.2, 8);
  });

  it.each([[0, true], [2, false]])('o tiro usa o tamanho atual: em %s s, a 2 m do centro, acerta %s', (time, expected) => {
    const blocks = floorWith(SHRINK);
    updateBlockTraits(blocks, time);

    expect(rayDown(blocks, 2) !== null).toBe(expected);
    expect(rayDown(blocks, 1)?.point.y).toBeCloseTo(0, 6);
  });

  it('o jogador na borda cai quando o bloco encolhe', () => {
    const player = playerAt(2.5, STANDING_Y, 0);
    const blocks = floorWith(SHRINK);
    simulate(player, blocks, 0, 0.3);
    expect(player.isTouchingSurface).toBe(true);

    simulate(player, blocks, 0.3, 2.3);

    expect(player.pos.y).toBeLessThan(-1);
  });

  it('o jogador no centro segue em pé pelo ciclo inteiro', () => {
    const player = playerAt(0, STANDING_Y, 0);
    const blocks = floorWith(SHRINK);

    simulate(player, blocks, 0, 4);

    expect(player.pos.x).toBeCloseTo(0, 6);
    expect(player.pos.y).toBeCloseTo(STANDING_Y, 1);
    expect(player.isTouchingSurface).toBe(true);
  });
});

describe('task 21 comp. 3: crumble', () => {
  it('sem toque não cai', () => {
    expect(solidAt(floorWith(CRUMBLE), 100)).toBe(true);
  });

  it.each([
    [10.99, true], [11.01, false], [12.99, false], [13.01, true],
  ])('tocado em 10 s, em %s s o bloco sólido é %s', (time, expected) => {
    const blocks = floorWith(CRUMBLE);
    touchBlock(blocks[0], 10);

    expect(solidAt(blocks, time)).toBe(expected);
  });

  it('o segundo toque não reinicia a contagem', () => {
    const blocks = floorWith(CRUMBLE);
    touchBlock(blocks[0], 10);
    updateBlockTraits(blocks, 10.8);

    touchBlock(blocks[0], 10.8);

    expect(solidAt(blocks, 11.01)).toBe(false);
  });

  it('volta inteiro, sem cair de novo até outro toque', () => {
    const blocks = floorWith(CRUMBLE);
    touchBlock(blocks[0], 10);
    updateBlockTraits(blocks, 13.01);
    expect(blocks[0].touchedAt).toBeNull();
    expect(solidAt(blocks, 30)).toBe(true);

    touchBlock(blocks[0], 30);

    expect(solidAt(blocks, 31.01)).toBe(false);
  });

  it('com o jogador em cima: segura 1 s apesar do toque em todo quadro, depois ele cai', () => {
    const player = playerAt(0, STANDING_Y, 0);
    const blocks = floorWith(CRUMBLE);
    simulate(player, blocks, 0, 0.9);
    expect(player.pos.y).toBeCloseTo(STANDING_Y, 1);

    simulate(player, blocks, 0.9, 2);

    expect(player.pos.y).toBeLessThan(-1);
  });

  it('comp. 7: resetBlockTraits devolve o bloco inteiro e sem toque', () => {
    const blocks = floorWith(CRUMBLE);
    touchBlock(blocks[0], 10);
    updateBlockTraits(blocks, 11.5);

    resetBlockTraits(blocks);

    expect([blocks[0].isSolid, blocks[0].touchedAt, blocks[0].scale]).toEqual([true, null, 1]);
    expect(solidAt(blocks, 11.6)).toBe(true);
  });

  it('resetBlockTraits devolve o tamanho do shrink', () => {
    const blocks = floorWith(SHRINK);
    updateBlockTraits(blocks, 2);

    resetBlockTraits(blocks);

    expect([blocks[0].scale, blocks[0].halfSize.x]).toEqual([1, 3]);
  });
});

describe('task 21 comp. 9: aviso antes de sumir', () => {
  it('o aviso é de 0,6 s', () => {
    expect(WARNING_SEC).toBe(0.6);
  });

  it.each([[1.39, false], [1.41, true], [1.99, true], [2.5, false]])('blink em %s s: %s', (time, expected) => {
    const blocks = floorWith(BLINK);
    updateBlockTraits(blocks, time);

    expect(isBlockWarning(blocks[0], time)).toBe(expected);
  });

  it.each([[10.39, false], [10.41, true]])('crumble tocado em 10 s, em %s s: %s', (time, expected) => {
    const blocks = floorWith(CRUMBLE);
    touchBlock(blocks[0], 10);
    updateBlockTraits(blocks, time);

    expect(isBlockWarning(blocks[0], time)).toBe(expected);
  });

  it.each([
    ['crumble sem toque', CRUMBLE], ['shrink', SHRINK], ['bloco comum', undefined],
  ])('%s não avisa', (_case, trait) => {
    const blocks = floorWith(trait);
    updateBlockTraits(blocks, 1.9);

    expect(isBlockWarning(blocks[0], 1.9)).toBe(false);
  });
});

describe('task 21 comp. 4: bloco ausente', () => {
  const audio = { playRevolver: vi.fn(), playEmpty: vi.fn() } as unknown as SynthAudio;
  beforeEach(() => vi.stubGlobal('window', { innerWidth: 1366, innerHeight: 768 }));
  afterEach(() => vi.unstubAllGlobals());

  it('não para o raio', () => {
    const blocks = floorWith(BLINK);
    updateBlockTraits(blocks, 2.5);

    expect(rayDown(blocks)).toBeNull();
  });

  it.each([[1, 0], [2.5, 1]])('tiro real em %s s atrás do blink: %s acerto', (time, hits) => {
    const blocks = createOBBBlocks([{ pos: [0, 0, -10], size: [4, 4, 1], trait: BLINK }]);
    updateBlockTraits(blocks, time);
    const shooter = {
      freezeControls: false,
      kickPitch: 0,
      getAimDirection: (out: THREE.Vector3) => out.set(0, 0, -1),
      getEyePosition: (out: THREE.Vector3) => out.set(0, 0, 0),
      applyWeaponRecoil() {},
    } as unknown as PlayerController;

    const outcome = new WeaponSystem(new THREE.Scene()).fireOnce(
      shooter, new THREE.PerspectiveCamera(), blocks, audio, [{ id: 't', pos: at(0, 0, -20) }],
    );

    expect(outcome.playerHits.length).toBe(hits);
  });

  it('não colide e não conta como toque (sem recarga)', () => {
    const player = playerAt(0, STANDING_Y, 0);
    const blocks = floorWith(BLINK);

    const { touched } = simulate(player, blocks, 2.1, 2.6);

    expect(touched).toEqual([]);
    expect(player.pos.y).toBeLessThan(0);
  });

  it.each([[1, false], [2.5, true]])('jato com o chão previsto em %s s: sai %s', (time, fired) => {
    const player = playerAt(0, 0, 0);
    player.vel.set(0, -5, 0);
    const blocks = createOBBBlocks([{ pos: [0, -1.6, 0], size: [40, 1, 40], trait: BLINK }]);
    updateBlockTraits(blocks, time);

    expect(new Jetpack().tryFire(player, blocks)).toBe(fired);
  });

  it('o jogador em cima cai só pela gravidade, sem salto nem puxão', () => {
    const player = playerAt(0, STANDING_Y, 0);
    const blocks = floorWith(BLINK);
    simulate(player, blocks, 1, 2 - DT);
    expect(player.isTouchingSurface).toBe(true);
    const before = player.pos.clone();

    simulate(player, blocks, 2 + DT, 2 + 2 * DT);

    expect([player.vel.x, player.vel.z]).toEqual([0, 0]);
    expect(player.vel.y).toBeLessThan(0);
    expect(player.vel.y).toBeGreaterThanOrEqual(-GRAVITY_STEP - 0.05);
    expect(player.pos.distanceTo(before)).toBeLessThan(0.02);
  });
});

describe('task 21 comp. 5: bloco que volta com o jogador dentro', () => {
  it.each([
    ['+X', 'x', 4.5, 5.4],
    ['-X', 'x', -4.5, -5.4],
    ['+Z', 'z', 4.5, 5.4],
  ] as const)('empurra para fora pela face %s, sem passar de 12 m/s', (_face, axis, start, edge) => {
    const player = playerAt(0, 0, 0);
    player.pos[axis] = start;
    const blocks = createOBBBlocks([{ pos: [0, 0, 0], size: [10, 10, 10], trait: BLINK }]);

    const { peakSpeed } = simulate(player, blocks, 3 - 2 * DT, 3.5);

    expect(player.pos[axis] / edge).toBeGreaterThanOrEqual(0.999);
    expect(peakSpeed).toBeLessThanOrEqual(12);
  });
});

describe('task 21 comp. 6: hazard', () => {
  const hazard = (extra: Partial<BlockDef> = {}) => floorWith(undefined, { kind: 'hazard', ...extra });

  it('para o raio como um bloco', () => {
    expect(rayDown(hazard())?.block.kind).toBe('hazard');
  });

  it('pode ter motion', () => {
    const blocks = hazard({ motion: { offset: [8, 0, 0], period: 4 } });

    updateOBBBlocksMotion(blocks, 1);

    expect(blocks[0].pos.x).toBeCloseTo(8, 8);
    expect(rayDown(blocks, 8)).not.toBeNull();
    expect(rayDown(blocks, 0)).toBeNull();
  });
});

describe('task 21 comp. 7: trait junto com motion', () => {
  const MOVING: Partial<BlockDef> = { motion: { offset: [6, 0, 0], period: 8 } };

  it('o shrink que se move segue a rota e encolhe', () => {
    const blocks = floorWith(SHRINK, MOVING);

    updateOBBBlocksMotion(blocks, 2);
    updateBlockTraits(blocks, 2);

    expect(blocks[0].pos.x).toBeCloseTo(6, 8);
    expect(blocks[0].halfSize.x).toBeCloseTo(1.2, 8);
  });

  it('o blink que se move carrega o jogador e, ao sumir, não dá puxão', () => {
    const player = playerAt(0, STANDING_Y, 0);
    const blocks = floorWith(BLINK, MOVING);
    simulate(player, blocks, 0, 2 - DT);
    expect(player.pos.x).toBeGreaterThan(4);
    const speed = player.vel.x;
    const x = player.pos.x;

    simulate(player, blocks, 2 + DT, 2 + 2 * DT);

    expect(speed).toBeGreaterThan(0);
    expect(Math.abs(player.vel.x - speed)).toBeLessThan(0.2);
    expect(Math.abs(player.pos.x - x - speed * DT)).toBeLessThan(0.02);
    expect(player.vel.y).toBeLessThan(0);
  });
});

describe('task 21 nunca: blocos sem trait se comportam como antes', () => {
  // Valores gravados com o código anterior à task.
  const BEFORE = [
    [0, 0.9, -2.93307, 0, 0, -10.5],
    [0, 2.094493, -6.633976, 0, 7.71, -11.805546],
    [0, 4.068243, -10.534935, 0, 4.176667, -11.610498],
    [0, 4.864215, -11.08, 0, 0.643333, 0],
    [0, 4.48241, -11.08, 0, -2.89, 0],
    [0, 3.186026, -11.08, 0, -4.280959, 0],
  ];

  it('corrida, pulo, rampa e parede dão a mesma trajetória', () => {
    const blocks = createOBBBlocks([
      { pos: [0, -0.5, 0], size: [8, 1, 8] },
      { pos: [0, 2, -12], size: [8, 8, 1], kind: 'wall' },
      { pos: [0, -1.5, -7], size: [6, 1, 6], rot: [15, 0, 0], kind: 'angled' },
      { pos: [6, -0.5, -4], size: [4, 1, 4], motion: { offset: [3, 0, 0], period: 4 } },
    ]);
    const player = playerAt(0, STANDING_Y, 0);
    player.keys.forward = true;
    const callbacks = { onJump() {}, onSurfaceTouch() {}, onSlideBoost() {} };

    const samples = Array.from({ length: 120 }, (_, i) => {
      if (i === 30) player.queueJump();
      updateBlockTraits(blocks, (i + 1) / 60);
      player.update(1 / 60, blocks, callbacks, i / 60);
      return [...player.pos.toArray(), ...player.vel.toArray()].map((v) => +v.toFixed(6) + 0);
    }).filter((_, i) => (i + 1) % 20 === 0);

    expect(samples).toEqual(BEFORE);
  });
});

/** Um quadro por vez, guardando o que o jogo recebe. */
function play(player: PlayerController, blocks: OBBBlock[], from: number, to: number) {
  const seen = { touched: new Set<number>(), contacted: new Set<number>(), jumps: 0, hazard: false };
  Array.from({ length: Math.round((to - from) * FPS) }, (_, i) => {
    const time = from + (i + 1) * DT;
    updateBlockTraits(blocks, time);
    player.update(DT, blocks, {
      onJump: () => { seen.jumps++; },
      onSlideBoost: () => {},
      onBlockContact: (block) => { seen.contacted.add(block.id); },
      onSurfaceTouch: (_isNew, _normal, block) => {
        seen.touched.add(block.id);
        touchBlock(block, time);
      },
    }, from + i * DT);
    seen.hazard ||= player.hasTouchedHazard;
  });
  return seen;
}

describe('task 21 comp. 6: o toque na barreira', () => {
  const barrier = () => createOBBBlocks([{ ...FLOOR, kind: 'hazard' }]);

  it('marca hasTouchedHazard e não gera onSurfaceTouch (não recarrega)', () => {
    const seen = play(playerAt(0, STANDING_Y, 0), barrier(), 0, 0.2);

    expect([seen.hazard, [...seen.touched], [...seen.contacted]]).toEqual([true, [], []]);
  });

  it('bloco comum não marca hasTouchedHazard', () => {
    const seen = play(playerAt(0, STANDING_Y, 0), floorWith(), 0, 0.2);

    expect([seen.hazard, [...seen.touched]]).toEqual([false, [0]]);
  });

  it('não permite pulo', () => {
    const player = playerAt(0, STANDING_Y, 0);
    const blocks = barrier();
    play(player, blocks, 0, 2 * DT);
    player.queueJump();

    const seen = play(player, blocks, 2 * DT, 0.2);

    expect(seen.jumps).toBe(0);
  });

  it('não conta como toque previsto do jato', () => {
    const player = playerAt(0, 0, 0);
    player.vel.set(0, -5, 0);
    const blocks = createOBBBlocks([{ pos: [0, -1.6, 0], size: [40, 1, 40], kind: 'hazard' }]);

    expect(new Jetpack().tryFire(player, blocks)).toBe(true);
  });
});

describe('task 21: encostar na lateral de outro bloco, em pé no chão', () => {
  const corner = () => createOBBBlocks([
    { pos: [0, -0.5, 0], size: [10, 1, 10] },
    { pos: [1.5, 1.5, 0], size: [1, 3, 4], trait: CRUMBLE },
  ]);

  it('o toque na lateral começa o crumble', () => {
    const blocks = corner();

    play(playerAt(0.55, STANDING_Y, 0), blocks, 0, 1.2);

    expect([blocks[0].isSolid, blocks[1].isSolid]).toEqual([true, false]);
  });

  it('o toque na lateral é informado, e cumpre um pad', () => {
    const run = new ObjectiveRun();
    run.load([{ kind: 'pad', pos: [1.5, 1.5, 0], blockIndex: 1 }]);

    const seen = play(playerAt(0.55, STANDING_Y, 0), corner(), 0, 0.3);
    seen.contacted.forEach((id) => run.touchBlock(id));

    expect([...seen.contacted].sort()).toEqual([0, 1]);
    expect(run.countOf('pad').done).toBe(1);
  });
});

describe('task 21 comp. 5: bloco que volta com o jogador em plataforma móvel', () => {
  // Ausente até 3 s; nesse instante a plataforma anda a -8,4 m/s.
  const RETURNS_AT_3: BlockTrait = { type: 'blink', solidSec: 1, goneSec: 9, phaseSec: 7 };

  it.each([['-X', 4.5], ['+X', -4.5]])('empurrado pela face %s não passa de 12 m/s no mundo', (_face, shift) => {
    const blocks = createOBBBlocks([
      { pos: [0, -0.5, 0], size: [30, 1, 30], motion: { offset: [8, 0, 0], period: 6 } },
      { pos: [0, -50, 0], size: [10, 4, 10], trait: RETURNS_AT_3 },
    ]);
    const player = playerAt(0, STANDING_Y, 0);
    play(player, blocks, 0, 3 - 2 * DT);
    blocks[1].pos.set(player.pos.x + shift, player.pos.y, player.pos.z);

    const speeds = Array.from({ length: 30 }, (_, i) => {
      play(player, blocks, 3 - 2 * DT + i * DT, 3 - DT + i * DT);
      return player.vel.length();
    });

    expect(Math.max(...speeds)).toBeLessThanOrEqual(12);
    expect(Math.abs(player.pos.x - blocks[1].pos.x)).toBeGreaterThan(5);
  });
});
