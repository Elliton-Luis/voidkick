import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SynthAudio } from '../src/audio';
import { ObjectiveRun, TARGET_MAX_DISTANCE } from '../src/objectiveRun';
import { createOBBBlocks } from '../src/physics';
import { PlayerController as Player, type PlayerController } from '../src/player';
import { ObjectiveDef, OBBBlock, RemotePlayerTarget } from '../src/types';
import { WeaponSystem } from '../src/weapons';

const CORE: ObjectiveDef = { kind: 'core', pos: [0, 0, 0] };
const TARGET: ObjectiveDef = { kind: 'target', pos: [10, 5, -30] };
const SWAYING: ObjectiveDef = { ...TARGET, sway: { distance: 4, period: 3.5 } };

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function loaded(...defs: ObjectiveDef[]) {
  const run = new ObjectiveRun();
  run.load(defs);
  return run;
}

/** Passa pelo núcleo e derruba o alvo. */
function complete(run: ObjectiveRun) {
  run.update(at(0, 0, 1), at(0, 0, -1), 0);
  run.hitTarget(run.targets[0].id, 10);
  return run;
}

const progress = (run: ObjectiveRun) => [run.countOf('core'), run.countOf('target'), run.isComplete];
const NOTHING_DONE = [{ done: 0, total: 1 }, { done: 0, total: 1 }, false];
const ALL_DONE = [{ done: 1, total: 1 }, { done: 1, total: 1 }, true];

describe('task 18: estado dos objetivos', () => {
  it('sem objetivos está completo', () => {
    const run = loaded();

    expect([run.isComplete, run.targets.length, run.countOf('core')]).toEqual([true, 0, { done: 0, total: 0 }]);
  });

  it('load começa tudo por cumprir; o núcleo não é alvo', () => {
    const run = loaded(CORE, TARGET);

    expect(progress(run)).toEqual(NOTHING_DONE);
    expect(run.targets.length).toBe(1);
  });

  it('comp. 6: só um dos dois cumprido não abre o portal', () => {
    const run = loaded(CORE, TARGET);

    run.update(at(0, 0, 1), at(0, 0, -1), 0);

    expect(run.isComplete).toBe(false);
  });

  it('comp. 6: com os dois cumpridos está completo', () => {
    expect(progress(complete(loaded(CORE, TARGET)))).toEqual(ALL_DONE);
  });

  it('comp. 9: reset volta tudo ao começo da sala', () => {
    const run = complete(loaded(CORE, TARGET));

    run.reset();

    expect(progress(run)).toEqual(NOTHING_DONE);
    expect(run.targets.length).toBe(1);
    expect(progress(complete(run))).toEqual(ALL_DONE);
  });

  it('load de outra sala esquece o que foi cumprido', () => {
    const run = complete(loaded(CORE, TARGET));

    run.load([CORE, TARGET]);

    expect(progress(run)).toEqual(NOTHING_DONE);
  });
});

describe('task 18 comp. 7: pegar o núcleo', () => {
  it.each([
    ['a 4,99 m (task 24 comp. 1)', 4.99, true],
    ['a 5,01 m (task 24 comp. 1)', 5.01, false],
  ])('passando %s', (_case, x, expected) => {
    const run = loaded(CORE);

    expect(run.update(at(x, 0, 1), at(x, 0, -1), 0)).toBe(expected);
    expect(run.isComplete).toBe(expected);
  });

  it('a 60 m/s com quadro de 0,05 s não atravessa, mesmo com as duas pontas fora do raio', () => {
    const run = loaded(CORE);

    expect(run.update(at(4.8, 0, 2), at(4.8, 0, -2), 0)).toBe(true);
  });

  it('a reta que passaria pelo núcleo depois do fim do segmento não conta', () => {
    const run = loaded(CORE);

    expect(run.update(at(0, 0, 9), at(0, 0, 6), 0)).toBe(false);
  });

  it('parado dentro do raio pega', () => {
    expect(loaded(CORE).update(at(1, 0, 0), at(1, 0, 0), 0)).toBe(true);
  });

  it('devolve true só no quadro em que pega', () => {
    const run = loaded(CORE);
    run.update(at(0, 0, 1), at(0, 0, -1), 0);

    expect(run.update(at(0, 0, -1), at(0, 0, 1), 0.05)).toBe(false);
  });
});

describe('task 18 comp. 8: acertar o alvo', () => {
  it('a distância máxima é 45 m', () => {
    expect(TARGET_MAX_DISTANCE).toBe(45);
  });

  it('a 45 m cai e sai da lista de alvos', () => {
    const run = loaded(TARGET);

    expect(run.hitTarget(run.targets[0].id, 45)).toBe('done');
    expect([run.targets.length, run.isComplete]).toEqual([0, true]);
  });

  it('a 45,01 m não cai', () => {
    const run = loaded(TARGET);

    expect(run.hitTarget(run.targets[0].id, 45.01)).toBe('far');
    expect([run.targets.length, run.isComplete]).toEqual([1, false]);
  });

  it('id desconhecido ou alvo já caído é ignorado', () => {
    const run = loaded(TARGET);
    const { id } = run.targets[0];

    expect(run.hitTarget('outro', 10)).toBe('ignored');
    run.hitTarget(id, 10);
    expect(run.hitTarget(id, 10)).toBe('ignored');
    expect(run.countOf('target')).toEqual({ done: 1, total: 1 });
  });

  it('usa scale 1,6', () => {
    expect(loaded(TARGET).targets[0].scale).toBe(1.6);
  });

  it('o array de alvos é o mesmo enquanto nada muda', () => {
    const run = loaded(SWAYING);
    const before = run.targets;

    run.update(at(50, 0, 0), at(50, 0, 0), 1);

    expect(run.targets).toBe(before);
  });
});

describe('task 18 comp. 5: sway pelo stageTime', () => {
  const xAt = (run: ObjectiveRun, time: number) => {
    run.update(at(50, 0, 0), at(50, 0, 0), time);
    return run.targets[0].pos.x;
  };

  it('vai até 4 m para cada lado, só em X', () => {
    const run = loaded(SWAYING);

    const xs = Array.from({ length: 351 }, (_, i) => xAt(run, i * 0.01));

    expect(Math.min(...xs)).toBeCloseTo(6, 2);
    expect(Math.max(...xs)).toBeCloseTo(14, 2);
    expect([run.targets[0].pos.y, run.targets[0].pos.z]).toEqual([5, -30]);
  });

  it('repete a cada 3,5 s', () => {
    const run = loaded(SWAYING);

    expect(xAt(run, 1.1 + 3.5)).toBeCloseTo(xAt(run, 1.1), 8);
  });

  it('sem sway fica parado', () => {
    const run = loaded(TARGET);

    expect([xAt(run, 0.9), xAt(run, 2.2)]).toEqual([10, 10]);
  });
});

describe('task 18 comp. 8: o tiro real no alvo', () => {
  const aim = new THREE.Vector3(0, 0, -1);
  const audio = { playRevolver: vi.fn(), playEmpty: vi.fn() } as unknown as SynthAudio;
  const player = {
    freezeControls: false,
    kickPitch: 0,
    getAimDirection: (out: THREE.Vector3) => out.copy(aim),
    getEyePosition: (out: THREE.Vector3) => out.set(0, 0, 0),
    applyWeaponRecoil() {},
  } as unknown as PlayerController;

  beforeEach(() => vi.stubGlobal('window', { innerWidth: 1366, innerHeight: 768 }));
  afterEach(() => vi.unstubAllGlobals());

  const shoot = (targets: RemotePlayerTarget[], blocks: OBBBlock[] = []) =>
    new WeaponSystem(new THREE.Scene()).fireOnce(player, new THREE.PerspectiveCamera(), blocks, audio, targets)
      .playerHits;

  it.each([
    ['sem scale, 0,71 m ao lado', undefined, 0.71, 0, 1],
    ['sem scale, 0,73 m ao lado', undefined, 0.73, 0, 0],
    ['sem scale, 1,69 m acima', undefined, 0, 1.69, 1],
    ['sem scale, 1,71 m acima', undefined, 0, 1.71, 0],
    ['scale 1,6, 1,14 m ao lado', 1.6, 1.14, 0, 1],
    ['scale 1,6, 1,17 m ao lado', 1.6, 1.17, 0, 0],
    ['scale 1,6, 2,70 m acima', 1.6, 0, 2.7, 1],
    ['scale 1,6, 2,74 m acima', 1.6, 0, 2.74, 0],
  ])('%s', (_case, scale, x, y, hits) => {
    expect(shoot([{ id: 't', pos: at(x, y, -20), scale }]).length).toBe(hits);
  });

  it('bloco na frente protege o alvo com scale', () => {
    const blocks = createOBBBlocks([{ pos: [0, 0, -10], size: [4, 4, 1] }]);

    expect(shoot([{ id: 't', pos: at(0, 0, -20), scale: 1.6 }], blocks)).toEqual([]);
  });

  it.each([
    [44, 'done'],
    [60, 'far'],
  ])('tiro no alvo a %i m: %s', (distance, expected) => {
    const run = loaded({ kind: 'target', pos: [0, 0, -distance] });

    const [hit] = shoot(run.targets);

    expect(run.hitTarget(hit.targetId, hit.distance)).toBe(expected);
  });
});

const pad = (blockIndex: number): ObjectiveDef => ({ kind: 'pad', pos: [blockIndex * 20, 0, 50], blockIndex });
const many = (kind: 'core' | 'target', count: number) =>
  Array.from({ length: count }, (_, i): ObjectiveDef => ({ kind, pos: [i * 20, 0, kind === 'core' ? 0 : -30] }));

describe('task 22 comp. 1: vários de cada tipo', () => {
  const full = () => loaded(pad(0), ...many('target', 5), ...many('core', 8), pad(1), pad(2), pad(3));
  const counts = (run: ObjectiveRun) => (['core', 'target', 'pad'] as const).map((kind) => run.countOf(kind));
  const takeCores = (run: ObjectiveRun, indexes: number[]) =>
    indexes.forEach((i) => run.update(at(i * 20, 0, 1), at(i * 20, 0, -1), 0));
  const hitAll = (run: ObjectiveRun) => [...run.targets].forEach((target) => run.hitTarget(target.id, 10));

  it('8 núcleos, 5 alvos e 4 marcos em qualquer ordem; só o último completa', () => {
    const run = full();
    run.touchBlock(3);
    takeCores(run, [7, 0, 1, 2, 3, 4, 5, 6]);
    hitAll(run);
    run.touchBlock(1);
    run.touchBlock(0);
    expect(run.isComplete).toBe(false);

    run.touchBlock(2);

    expect(run.isComplete).toBe(true);
    expect(counts(run)).toEqual([{ done: 8, total: 8 }, { done: 5, total: 5 }, { done: 4, total: 4 }]);
  });

  it('pegar um núcleo não pega os outros', () => {
    const run = full();

    takeCores(run, [3]);

    expect(run.countOf('core')).toEqual({ done: 1, total: 8 });
  });

  it('derrubar um alvo deixa os outros 4 vivos', () => {
    const run = full();

    run.hitTarget(run.targets[2].id, 10);

    expect(run.targets.length).toBe(4);
    expect(new Set(run.targets.map((target) => target.id)).size).toBe(4);
  });

  it('comp. 5: o progresso fica sem reset (queda no multiplayer) e a largada zera', () => {
    const run = full();
    takeCores(run, [0]);
    run.hitTarget(run.targets[0].id, 10);
    run.touchBlock(0);

    run.update(at(500, -40, 0), at(500, -40, 0), 5);
    expect(counts(run).map((count) => count.done)).toEqual([1, 1, 1]);
    run.reset();

    expect(counts(run).map((count) => count.done)).toEqual([0, 0, 0]);
  });
});

describe('task 22 comp. 2: marco', () => {
  it('passar pelo centro do bloco não cumpre', () => {
    const run = loaded(pad(0));

    run.update(at(0, 0, 51), at(0, 0, 49), 0);

    expect([run.isComplete, run.countOf('pad')]).toEqual([false, { done: 0, total: 1 }]);
  });

  it('só o toque no bloco dele cumpre, e devolve true uma vez', () => {
    const run = loaded(pad(2));

    expect([run.touchBlock(1), run.touchBlock(2), run.touchBlock(2)]).toEqual([false, true, false]);
    expect(run.isComplete).toBe(true);
  });

  it('sem marcos, tocar um bloco não faz nada', () => {
    expect(loaded(CORE).touchBlock(0)).toBe(false);
  });

  it.each([
    ['em pé no bloco que se move', 0.9, 1],
    ['voando 4 m acima', 5, 0],
  ])('com o jogador real %s: %s marco', (_case, height, done) => {
    const blocks = createOBBBlocks([{ pos: [0, -0.5, 0], size: [6, 1, 6], motion: { offset: [2, 0, 0], period: 8 } }]);
    const run = loaded({ kind: 'pad', pos: [0, -0.5, 0], blockIndex: 0 });
    const player = new Player();
    player.pos.set(0, height, 0);

    Array.from({ length: 20 }, (_, i) =>
      player.update(1 / 60, blocks, {
        onJump() {},
        onSlideBoost() {},
        onSurfaceTouch: (_isNew, _normal, block) => { run.touchBlock(block.id); },
      }, i / 60),
    );

    expect(run.countOf('pad').done).toBe(done);
  });
});

describe('task 24: tocar a ilha pega o núcleo dela', () => {
  const onIsland = (x: number, blockIndex: number): ObjectiveDef => ({ kind: 'core', pos: [x, 0, 0], blockIndex });
  const done = (run: ObjectiveRun) => run.states.map((state) => state.isDone);

  it('o toque cumpre o núcleo daquela ilha e só ele, uma vez, mesmo fora do raio', () => {
    const run = loaded(onIsland(0, 4), onIsland(30, 7), CORE);

    const results = [run.touchBlock(7), run.touchBlock(7)];

    expect(results).toEqual([true, false]);
    expect(done(run)).toEqual([false, true, false]);
    expect(run.pickedCorePosition.toArray()).toEqual([30, 0, 0]);
  });

  it('núcleo sem blockIndex só pelo raio', () => {
    const run = loaded(CORE);

    expect([0, 1, 2].map((index) => run.touchBlock(index))).toEqual([false, false, false]);
    expect(run.update(at(0, 0, 1), at(0, 0, -1), 0)).toBe(true);
  });

  it('núcleo de ilha também sai pelo raio, e o toque depois não repete', () => {
    const run = loaded(onIsland(0, 4));

    expect([run.update(at(0, 0, 1), at(0, 0, -1), 0), run.touchBlock(4)]).toEqual([true, false]);
  });
});
