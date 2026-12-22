import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SynthAudio } from '../src/audio';
import { ObjectiveRun, TARGET_MAX_DISTANCE } from '../src/objectiveRun';
import { createOBBBlocks } from '../src/physics';
import type { PlayerController } from '../src/player';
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
    ['a 2,59 m', 2.59, true],
    ['a 2,61 m', 2.61, false],
  ])('passando %s', (_case, x, expected) => {
    const run = loaded(CORE);

    expect(run.update(at(x, 0, 1), at(x, 0, -1), 0)).toBe(expected);
    expect(run.isComplete).toBe(expected);
  });

  it('a 60 m/s com quadro de 0,05 s não atravessa, mesmo com as duas pontas fora do raio', () => {
    const run = loaded(CORE);

    expect(run.update(at(2.5, 0, 1.5), at(2.5, 0, -1.5), 0)).toBe(true);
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
