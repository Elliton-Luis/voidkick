import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { computeSpawnOffset, MAX_PLAYERS } from '../src/spawnGrid';

const EDGE_MARGIN = 0.6;

const rowOf = (total: number, z: number) =>
  Array.from({ length: total }, (_, slot) => computeSpawnOffset(slot, total))
    .filter((offset) => Math.abs(offset.z - z) < 1e-9)
    .map((offset) => Number(offset.x.toFixed(3)) + 0)
    .sort((a, b) => a - b);

describe('task 06 comp. 1: largada em duas fileiras', () => {
  it('o limite de jogadores e 8', () => {
    expect(MAX_PLAYERS).toBe(8);
  });

  it('com 1 jogador o deslocamento e zero', () => {
    const offset = computeSpawnOffset(0, 1);

    expect(offset.x).toBeCloseTo(0);
    expect(offset.z).toBeCloseTo(0);
  });

  it.each<[number, number[], number[]]>([
    [2, [-0.825, 0.825], []],
    [3, [-1.65, 0, 1.65], []],
    [4, [-2.475, -0.825, 0.825, 2.475], []],
    [5, [-2.475, -0.825, 0.825, 2.475], [0]],
    [6, [-2.475, -0.825, 0.825, 2.475], [-0.825, 0.825]],
    [8, [-2.475, -0.825, 0.825, 2.475], [-2.475, -0.825, 0.825, 2.475]],
  ])('com %i jogadores cada fileira fica centralizada a 1,65', (total, front, back) => {
    expect(rowOf(total, 0)).toEqual(front);
    expect(rowOf(total, 1.8)).toEqual(back);
  });

  it('vaga 3 fica na frente e vaga 4 fica atras', () => {
    expect(computeSpawnOffset(3, 8).z).toBeCloseTo(0);
    expect(computeSpawnOffset(4, 8).z).toBeCloseTo(1.8);
  });

  it.each([
    [8, 0],
    [12, 4],
    [15, 7],
  ])('vaga %i usa a posicao da vaga %i (resto por 8)', (slot, same) => {
    expect(computeSpawnOffset(slot, 8)).toEqual(computeSpawnOffset(same, 8));
  });

  it('sao as 10 fases', () => {
    expect(LEVELS).toHaveLength(10);
  });

  it.each(LEVELS.map((level) => [level.id, level] as const))(
    '%s: toda vaga fica sobre a plataforma inicial, a 0,6 ou mais da borda',
    (_id, level) => {
      const deck = level.blocks.find((block) => block.kind === 'start')!;
      const spots = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((total) =>
        Array.from({ length: total }, (_, slot) => {
          const offset = computeSpawnOffset(slot, total);
          return { total, slot, x: level.spawnPos[0] + offset.x, z: level.spawnPos[2] + offset.z };
        })
      );

      const tooClose = spots.filter(
        (spot) =>
          Math.abs(spot.x - deck.pos[0]) > deck.size[0] / 2 - EDGE_MARGIN ||
          Math.abs(spot.z - deck.pos[2]) > deck.size[2] / 2 - EDGE_MARGIN
      );

      expect(spots).toHaveLength(36);
      expect(tooClose).toEqual([]);
    }
  );
});
