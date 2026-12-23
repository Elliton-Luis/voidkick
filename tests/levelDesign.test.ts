import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { measureSpan } from '../src/endlessExtents';
import { LEVELS } from '../src/levels';
import { ObjectiveRun } from '../src/objectiveRun';
import { createOBBBlocks, testSphereOBB, updateOBBBlocksMotion } from '../src/physics';
import { BlockDef, LevelDef, ObjectiveDef, ObjectiveKind } from '../src/types';

/** Distâncias entre blocos seguidos da rota e meta S de cada fase antes da task 23. */
const OLD = [
  { gaps: [34.2, 43, 44.2, 45.1, 20.1, 48.3, 52.2], gold: 18.5 },
  { gaps: [38, 47.5, 48.3, 42.9, 44.5, 20.2, 48.6, 63.9], gold: 23 },
  { gaps: [19.1, 16.9, 53.4, 46.8, 46, 48.4, 49.1, 47.2, 48.5], gold: 27 },
  { gaps: [41.3, 46.9, 45.4, 49.7, 49.6, 45.5, 43.3, 41.9], gold: 25.5 },
  { gaps: [38.3, 45.1, 44.3, 42.5, 41.6, 50.4, 50.2], gold: 24 },
  { gaps: [41.1, 43.1, 45.3, 44.9, 33.1, 31.4, 28.6, 25.4], gold: 26.5 },
  { gaps: [20.6, 19.6, 56.1, 47.6, 47.3, 21, 52.4, 23.5, 53.4, 49.7, 48.7], gold: 26.5 },
  { gaps: [16.7, 14.3, 46.1, 49.3, 44.9, 48.2, 49.1, 46.5, 39.2, 39.8], gold: 30 },
  { gaps: [48.5, 59.4, 58.4, 53, 52.9, 58, 59.3, 54], gold: 28.5 },
  { gaps: [21.7, 19.3, 57.5, 52.5, 51.6, 52.5, 50.3, 52.7, 50.9, 50.6, 48.5], gold: 36 },
];
/** Vãos de rampa (blocos que se juntam), pelo número da fase. */
const RAMP_GAPS: Record<number, number[]> = { 3: [0, 1], 7: [0, 1, 7], 8: [0, 1], 10: [0, 1] };
const TIMES = Array.from({ length: 40 }, (_, i) => i * 0.37);
const CASES = LEVELS.map((level, i) => [i + 1, level] as const);

const routeOf = (level: LevelDef) => level.blocks.filter((b) => !b.isShortcut && b.kind !== 'hazard');
const vector = (pos: [number, number, number]) => new THREE.Vector3(...pos);
const objectivesOf = (level: LevelDef, kind?: ObjectiveKind): ObjectiveDef[] =>
  (level.objectives ?? []).filter((o) => !kind || o.kind === kind);
const countsOf = (level: LevelDef) =>
  (['core', 'target', 'pad'] as const).map((kind) => objectivesOf(level, kind).length);
const piecesOf = (level: LevelDef): string[] =>
  level.blocks.flatMap((b) => [...(b.trait ? [b.trait.type] : []), ...(b.kind === 'hazard' ? ['hazard'] : [])]);

function gapsOf(level: LevelDef): number[] {
  const route = routeOf(level);
  return route.slice(1).map((b, i) => vector(b.pos).distanceTo(vector(route[i].pos)));
}

/** Razão entre o vão novo e o antigo, separada em vãos normais e de rampa. */
function growthOf(number: number, level: LevelDef) {
  const ratios = gapsOf(level).map((gap, i) => gap / OLD[number - 1].gaps[i]);
  const isRamp = (i: number) => RAMP_GAPS[number]?.includes(i) ?? false;
  return { normal: ratios.filter((_, i) => !isRamp(i)), ramp: ratios.filter((_, i) => isRamp(i)) };
}

/** Ponto da linha entre blocos seguidos da rota mais perto da posição. */
function nearestOnRoute(level: LevelDef, pos: [number, number, number]): THREE.Vector3 {
  const route = routeOf(level);
  const point = vector(pos);
  return route
    .slice(1)
    .map((b, i) => new THREE.Line3(vector(route[i].pos), vector(b.pos)).closestPointToPoint(point, true, new THREE.Vector3()))
    .sort((a, b) => a.distanceTo(point) - b.distanceTo(point))[0];
}

describe('task 23 comp. 1: os vãos crescem de 15% a 40%', () => {
  it('são as 10 fases', () => {
    expect(LEVELS).toHaveLength(10);
  });

  it.each(CASES)('fase %i: a rota tem os mesmos vãos e cada um cresce entre 15% e 40%', (number, level) => {
    const { normal } = growthOf(number, level);

    expect(gapsOf(level)).toHaveLength(OLD[number - 1].gaps.length);
    expect(Math.min(...normal)).toBeGreaterThan(1.14);
    expect(Math.max(...normal)).toBeLessThan(1.41);
  });

  it.each(CASES)('fase %i: os blocos de rampa continuam juntos', (number, level) => {
    expect(growthOf(number, level).ramp.filter((r) => Math.abs(r - 1) > 0.05)).toEqual([]);
  });

  it('a fase 1 cresce 15%, a 10 cresce 40% e o crescimento não diminui', () => {
    const means = CASES.map(([number, level]) => {
      const { normal } = growthOf(number, level);
      return normal.reduce((sum, r) => sum + r, 0) / normal.length;
    });

    expect(means[0]).toBeCloseTo(1.15, 2);
    expect(means[9]).toBeCloseTo(1.4, 2);
    expect(means.filter((mean, i) => i > 0 && mean < means[i - 1] - 0.01)).toEqual([]);
  });
});

describe('task 23 comp. 2: objetivos por fase', () => {
  it('a fase 1 tem 2 núcleos, 1 alvo e 1 marco; a 10 tem 7, 4 e 4', () => {
    expect([countsOf(LEVELS[0]), countsOf(LEVELS[9])]).toEqual([[2, 1, 1], [7, 4, 4]]);
  });

  it.each([0, 1, 2])('a quantidade do tipo %i não diminui de uma fase para a outra', (kind) => {
    const counts = LEVELS.map((level) => countsOf(level)[kind]);

    expect(counts).toEqual([...counts].sort((a, b) => a - b));
  });

  it.each(CASES)('fase %i: os núcleos ficam de 8 a 18 m fora da linha entre blocos', (_n, level) => {
    const distances = objectivesOf(level, 'core').map((o) => vector(o.pos).distanceTo(nearestOnRoute(level, o.pos)));

    expect(distances.filter((d) => d < 7.9 || d > 18.1)).toEqual([]);
  });

  it.each(CASES)('fase %i: há núcleo acima e abaixo da rota', (_n, level) => {
    const heights = objectivesOf(level, 'core').map((o) => o.pos[1] - nearestOnRoute(level, o.pos).y);

    expect(heights.some((h) => h > 0)).toBe(true);
    expect(heights.some((h) => h < 0)).toBe(true);
  });

  it.each(CASES)('fase %i: cada marco é o centro do bloco apontado, que não é blink nem barreira', (_n, level) => {
    const wrong = objectivesOf(level, 'pad').filter((o) => {
      const block = level.blocks[o.blockIndex ?? -1];
      return (
        !block || ['start', 'goal', 'hazard'].includes(block.kind ?? 'normal') ||
        block.trait?.type === 'blink' || String(block.pos) !== String(o.pos)
      );
    });
    const indices = objectivesOf(level, 'pad').map((o) => o.blockIndex);

    expect(wrong).toEqual([]);
    expect(new Set(indices).size).toBe(indices.length);
  });

  it.each(CASES.slice(1))('fase %i: há marco na primeira e na segunda metade da rota', (_n, level) => {
    const route = routeOf(level);
    const places = objectivesOf(level, 'pad')
      .map((o) => route.indexOf(level.blocks[o.blockIndex!]) / (route.length - 1));

    expect(places.some((p) => p >= 0 && p <= 0.5)).toBe(true);
    expect(places.some((p) => p >= 0.5)).toBe(true);
  });
});

describe('task 23 comp. 3 e 4: peças', () => {
  it('a fase 1 tem 1 peça e a 10 tem pelo menos 5', () => {
    expect(piecesOf(LEVELS[0])).toHaveLength(1);
    expect(piecesOf(LEVELS[9]).length).toBeGreaterThanOrEqual(5);
  });

  it.each(['blink', 'shrink', 'crumble', 'hazard'])('%s aparece sozinho na primeira fase em que entra', (piece) => {
    const first = LEVELS.find((level) => piecesOf(level).includes(piece))!;

    expect([...new Set(piecesOf(first))]).toEqual([piece]);
  });

  it('não há barreira antes da fase 4', () => {
    expect(LEVELS.slice(0, 3).flatMap(piecesOf)).not.toContain('hazard');
  });

  it.each(CASES)('fase %i: cada barreira fica entre dois blocos ou na altura do portal', (_n, level) => {
    const route = routeOf(level);
    const astray = level.blocks.filter((barrier) => {
      if (barrier.kind !== 'hazard') return false;
      const between = route.slice(1).some((b, i) => {
        const along = new THREE.Line3(vector(route[i].pos), vector(b.pos)).closestPointToPointParameter(vector(barrier.pos), false);
        return along > 0 && along < 1 && vector(barrier.pos).distanceTo(nearestOnRoute(level, barrier.pos)) < 20;
      });
      return !between && Math.abs(barrier.pos[1] - level.goalPos[1]) > 6;
    });

    expect(astray).toEqual([]);
  });

  it.each(CASES)('fase %i: uma largada, primeira da lista, e uma chegada, sem peça', (_n, level) => {
    const marked = level.blocks.filter((b) => b.kind === 'start' || b.kind === 'goal');

    expect(marked.map((b) => b.kind)).toEqual(['start', 'goal']);
    expect(level.blocks[0]).toBe(marked[0]);
    expect(marked.filter((b) => b.trait)).toEqual([]);
  });

  it.each(CASES)('fase %i: a chegada é o último bloco da lista', (_n, level) => {
    expect(level.blocks.at(-1)!.kind).toBe('goal');
  });

  it.each(CASES)('fase %i: o nascimento fica sobre a largada e o portal sobre a chegada', (_n, level) => {
    const over = (pos: [number, number, number], block: BlockDef) =>
      Math.abs(pos[0] - block.pos[0]) <= block.size[0] / 2 &&
      Math.abs(pos[2] - block.pos[2]) <= block.size[2] / 2 &&
      pos[1] > block.pos[1];

    expect(over(level.spawnPos, level.blocks[0])).toBe(true);
    expect(over(level.goalPos, level.blocks.find((b) => b.kind === 'goal')!)).toBe(true);
  });
});

describe('task 23: nada encosta em nada e nada fica abaixo do vazio', () => {
  it.each(CASES)('fase %i: nenhum núcleo ou alvo entra em bloco ou barreira, com movimento', (_n, level) => {
    // Sem as peças: `blink` sempre presente e `shrink` no tamanho inteiro.
    const blocks = createOBBBlocks(level.blocks.map((b) => ({ ...b, trait: undefined })));
    const normal = new THREE.Vector3();
    const hits = new Set<string>();
    for (const time of TIMES) {
      updateOBBBlocksMotion(blocks, time);
      for (const { kind, pos, sway } of objectivesOf(level).filter((o) => o.kind !== 'pad')) {
        const offsets = sway ? [-sway.distance, 0, sway.distance] : [0];
        // O alvo é uma cápsula (scale 1,6); o núcleo, uma esfera pequena.
        const halfHeight = kind === 'target' ? 0.98 * 1.6 : 0;
        const radius = kind === 'target' ? 0.72 * 1.6 : 1;
        for (const dx of offsets)
          for (const step of [-1, 0, 1]) {
            const point = new THREE.Vector3(pos[0] + dx, pos[1] + step * halfHeight, pos[2]);
            if (blocks.some((b) => testSphereOBB(point, radius, 0, b, normal) !== null)) hits.add(`${kind} ${pos}`);
          }
      }
    }

    expect([...hits]).toEqual([]);
  });

  it.each(CASES)('fase %i: voidY fica abaixo de todo bloco e objetivo', (_n, level) => {
    const lowestObjective = Math.min(...objectivesOf(level).map((o) => o.pos[1] - 3));

    expect(level.voidY).toBeLessThan(measureSpan(level.blocks, 1).min);
    expect(level.voidY).toBeLessThan(lowestObjective);
  });
});

/** Arredondamento da meta (0,5 s) e a escolha de onde desviar para cada núcleo. */
const GOLD_SLACK_SEC = 1;

/** Comprimento da rota com o desvio por cada núcleo, inserido no trecho mais próximo. */
function lengthThroughCores(level: LevelDef): number {
  const route = routeOf(level).map((b) => vector(b.pos));
  const detours = objectivesOf(level, 'core').map(({ pos }) => {
    const point = vector(pos);
    return route
      .slice(1)
      .map((end, segment) => {
        const line = new THREE.Line3(route[segment], end);
        const along = line.closestPointToPointParameter(point, true);
        return { segment, along, point, distance: line.at(along, new THREE.Vector3()).distanceTo(point) };
      })
      .sort((a, b) => a.distance - b.distance)[0];
  });
  const path = route.flatMap((start, segment) => [
    start,
    ...detours.filter((d) => d.segment === segment).sort((a, b) => a.along - b.along).map((d) => d.point),
  ]);
  return path.slice(1).reduce((sum, point, i) => sum + point.distanceTo(path[i]), 0);
}

describe('task 23 comp. 6: metas', () => {
  it.each(CASES)('fase %i: S < A < B, e a meta S cresce mais que 1 s por marco', (number, level) => {
    const { gold, silver, bronze } = level.medals;

    expect(gold).toBeLessThan(silver);
    expect(silver).toBeLessThan(bronze);
    expect(gold).toBeGreaterThan(OLD[number - 1].gold + objectivesOf(level, 'pad').length);
  });

  it.each(CASES)('fase %i: a meta S não passa da distância na velocidade antiga, mais 1 s por marco', (number, level) => {
    const old = OLD[number - 1];
    const oldSpeed = old.gaps.reduce((sum, gap) => sum + gap, 0) / old.gold;

    const limit = lengthThroughCores(level) / oldSpeed + objectivesOf(level, 'pad').length;

    expect(level.medals.gold).toBeLessThanOrEqual(limit + GOLD_SLACK_SEC);
  });
});

describe('task 23: o voo direto não vence', () => {
  it.each(CASES)('fase %i: a reta da largada ao portal deixa objetivos por cumprir', (_n, level) => {
    const run = new ObjectiveRun();
    run.load(level.objectives ?? []);
    const from = vector(level.spawnPos);
    const to = vector(level.goalPos);

    run.update(from, to, 0);

    expect(run.isComplete).toBe(false);
    expect(run.countOf('core').done).toBeLessThan(run.countOf('core').total);
    expect(run.countOf('pad').done).toBe(0);
  });
});
