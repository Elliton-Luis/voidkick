import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { computeCheckpoints, computeRouteArrows } from '../src/routeGuide';
import { BlockDef } from '../src/types';
import { isIsland } from './islands';

const block = (x: number, extra: Partial<BlockDef> = {}): BlockDef => ({ pos: [x, 0, 0], size: [8, 2, 8], ...extra });
const moving = { motion: { offset: [1, 0, 0] as [number, number, number], period: 4 } };
const line = (changes: Record<number, Partial<BlockDef>> = {}): BlockDef[] =>
  Array.from({ length: 10 }, (_, i) =>
    block(i * 10, { kind: i === 0 ? 'start' : i === 9 ? 'goal' : 'normal', ...changes[i] }),
  );
const ringXs = (blocks: BlockDef[]) => computeCheckpoints(blocks).map((p) => p[0]).sort((a, b) => a - b);
/** Saltos de mais de 45 m na rota, contados aqui sem usar o módulo testado. */
const countLongLeaps = (blocks: BlockDef[]) =>
  blocks
    .filter((b) => !b.isShortcut && b.kind !== 'hazard')
    .filter((b, i, route) => i > 0 && Math.hypot(...b.pos.map((v, k) => v - route[i - 1].pos[k])) > 45).length;
function expectVector(actual: number[], expected: number[]): void {
  expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, 6));
}

describe('task 07 comp. 7: setas', () => {
  it.each([0, 1])('com %i bloco nao ha seta', (count) => {
    expect(computeRouteArrows([block(0)].slice(0, count))).toEqual([]);
  });

  it.each([44, 45])('centros a %f m nao geram seta', (distance) => {
    expect(computeRouteArrows([block(0), block(distance)])).toEqual([]);
  });

  it('acima de 45 m saem 3 setas a 30, 40 e 50%, 5 m acima, apontando para o proximo', () => {
    const arrows = computeRouteArrows([
      { pos: [0, 0, 0], size: [8, 2, 8] },
      { pos: [0, 30, -40], size: [8, 2, 8] },
    ]);

    expect(arrows.length).toBe(3);
    [0.3, 0.4, 0.5].forEach((part, i) => {
      expectVector(arrows[i].position, [0, 30 * part + 5, -40 * part]);
      const length = Math.hypot(...arrows[i].direction);
      expectVector(arrows[i].direction.map((v) => v / length), [0, 0.6, -0.8]);
    });
  });

  it('45,01 m ja gera seta', () => {
    expect(computeRouteArrows([block(0), block(45.01)]).length).toBe(3);
  });

  it('o atalho fica fora da rota', () => {
    expect(computeRouteArrows([block(0), block(500, { isShortcut: true }), block(40)])).toEqual([]);
  });

  it('comp. 6: so os 3 blocos do atalho da fase 5 tem isShortcut', () => {
    const marked = LEVELS.flatMap((level) => level.blocks.filter((b) => b.isShortcut && !isIsland(b)).map(() => level.id));

    expect(marked).toEqual(['lvl_5', 'lvl_5', 'lvl_5']);
  });

  it('task 24 comp. 9: nenhuma fase ganha seta nem anel por causa das ilhas', () => {
    const without = LEVELS.map((level) => level.blocks.filter((b) => !isIsland(b)));

    expect(without.map((blocks, i) => LEVELS[i].blocks.length - blocks.length)).not.toContain(0);
    expect(LEVELS.map((level) => computeRouteArrows(level.blocks))).toEqual(without.map(computeRouteArrows));
    expect(LEVELS.map((level) => computeCheckpoints(level.blocks))).toEqual(without.map(computeCheckpoints));
  });

  it('task 23: a barreira fica fora da rota, sem seta nem anel', () => {
    const barrier = block(500, { kind: 'hazard' });
    const blocks = [...line().slice(0, 5), barrier, ...line().slice(5)];

    expect(computeRouteArrows(blocks)).toEqual(computeRouteArrows(line()));
    expect(computeCheckpoints(blocks)).toEqual(computeCheckpoints(line()));
  });

  // Os numeros de antes da task 23: com vaos maiores, nenhuma fase perde salto longo.
  it.each([3, 4, 7, 5, 3, 1, 7, 5, 8, 9].map((before, index) => [index, before]))(
    'fase real de indice %i tem 3 setas por salto longo, com %i saltos ou mais',
    (index, before) => {
      const { blocks } = LEVELS[index];

      expect(computeRouteArrows(blocks).length).toBe(countLongLeaps(blocks) * 3);
      expect(countLongLeaps(blocks)).toBeGreaterThanOrEqual(before);
    },
  );
});

describe('task 07 comp. 8: marcos', () => {
  it('2 aneis nos blocos a 1/3 e 2/3 da rota, 2,6 m acima do topo', () => {
    const rings = computeCheckpoints(line()).sort((a, b) => a[0] - b[0]);

    expect(rings.length).toBe(2);
    expectVector(rings[0], [30, 3.6, 0]);
    expectVector(rings[1], [60, 3.6, 0]);
  });

  it.each([
    ['com movimento', moving],
    ['parede', { kind: 'wall' as const }],
    ['start', { kind: 'start' as const }],
    ['goal', { kind: 'goal' as const }],
  ])('bloco %s nunca recebe anel', (_name, change) => {
    const xs = ringXs(line({ 3: change, 4: change }));

    expect(xs).toEqual([20, 60]);
  });

  it('o atalho nunca recebe anel nem conta na rota', () => {
    const blocks = line();
    blocks.splice(4, 0, block(31, { isShortcut: true }));
    blocks.splice(8, 0, block(61, { isShortcut: true }));

    expect(ringXs(blocks)).toEqual([30, 60]);
  });

  it('com um so bloco possivel sai 1 anel', () => {
    expect(ringXs([block(0, { kind: 'start' }), block(10), block(20, { kind: 'goal' })])).toEqual([10]);
  });

  it('sem bloco possivel nao ha anel', () => {
    expect(computeCheckpoints([block(0, { kind: 'start' }), block(10, { kind: 'goal' })])).toEqual([]);
    expect(computeCheckpoints([])).toEqual([]);
  });

  it('dois blocos possiveis no comeco recebem um anel cada, sem repetir', () => {
    const blocks = line();
    for (let i = 3; i < 9; i++) blocks[i] = { ...blocks[i], kind: 'wall' };

    expect(ringXs(blocks)).toEqual([10, 20]);
  });

  it.each([
    [0, 2],
    [1, 2],
    [2, 2],
    [3, 2],
    [4, 2],
    [5, 2],
    [6, 2],
    [7, 2],
    [8, 1],
    [9, 2],
  ])('fase real de indice %i tem %i aneis sobre blocos diferentes da rota parada', (index, count) => {
    const eligible = LEVELS[index].blocks.filter(
      (b) =>
        !b.motion &&
        !['start', 'goal', 'wall', 'moving', 'hazard'].includes(b.kind ?? 'normal') &&
        !b.isShortcut,
    );

    const rings = computeCheckpoints(LEVELS[index].blocks);

    const under = rings.map((ring) =>
      eligible.find(
        (b) =>
          Math.hypot(ring[0] - b.pos[0], ring[2] - b.pos[2]) < Math.max(...b.size) / 2 && ring[1] >= b.pos[1] + 2.6,
      ),
    );
    expect(rings.length).toBe(count);
    expect(under).not.toContain(undefined);
    expect(new Set(under).size).toBe(count);
  });
});
