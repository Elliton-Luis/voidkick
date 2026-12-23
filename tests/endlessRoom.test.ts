import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { EndlessRoom, generateEndlessRoom } from '../src/endlessRoom';
import { ShapeId } from '../src/endlessShapes';
import { createOBBBlocks, updateSingleOBBMotion } from '../src/physics';
import { BlockDef } from '../src/types';

const SEEDS = [0, 1, 2, 3, 42, 999, 123456789, 4294967295];
const ROOMS = [1, 2, 3, 4, 6, 7, 8, 11, 16, 19, 21, 22, 60, 112, 10000];
const UNLOCK: Record<ShapeId, number> = {
  platform: 1, tilted: 1, ramp: 1, ferry: 2, wall: 3, piston: 4, train: 6, turbine: 8,
};
const ALL_SHAPES = Object.keys(UNLOCK) as ShapeId[];
// Folga para o arredondamento em 0,01 e para a amostragem do giro.
const TOLERANCE = 0.05;

interface Sample { seed: number; number: number; room: EndlessRoom; }
const samples: Sample[] = SEEDS.flatMap((seed) =>
  ROOMS.map((number) => ({ seed, number, room: generateEndlessRoom(seed, number) })),
);
const manyRooms = (number: number, count = 200) =>
  Array.from({ length: count }, (_, seed) => generateEndlessRoom(seed, number));

const difficulty = (number: number) => Math.min(1, (number - 1) / 20);
const label = (s: Sample) => `seed ${s.seed} sala ${s.number}`;

/** Largada, formatos e chegada, sem as barreiras nem as ilhas. */
const routeOf = (room: EndlessRoom): BlockDef[] => room.level.blocks.filter((b) => b.kind !== 'hazard' && !b.isShortcut);

/** Blocos de cada formato, na ordem da rota; a rampa tem 2 blocos. */
function shapeGroups(room: EndlessRoom): { shape: ShapeId; blocks: BlockDef[] }[] {
  let next = 1;
  return room.shapes.map((shape) => {
    const count = shape === 'ramp' ? 2 : 1;
    const blocks = routeOf(room).slice(next, next + count);
    next += count;
    return { shape, blocks };
  });
}

/** Extensao maxima do bloco em um eixo do mundo, com rotacao, oscilacao e giro. */
function extent(def: BlockDef, axis: 1 | 2): [number, number] {
  // Sem a peça: o `shrink` conta no tamanho inteiro.
  const block = createOBBBlocks([{ ...def, trait: undefined }])[0];
  const spin = def.motion?.spinDeg;
  const rate = spin ? Math.min(...spin.map(Math.abs).filter((v) => v > 0)) : 0;
  const steps = rate ? 1440 : 1;
  const matrix = new THREE.Matrix4();
  let half = 0;
  for (let i = 0; i < steps; i++) {
    if (rate) updateSingleOBBMotion(block, ((360 / rate) * i) / steps);
    const e = matrix.makeRotationFromQuaternion(block.quat).elements;
    const reach =
      Math.abs(e[axis]) * block.halfSize.x +
      Math.abs(e[4 + axis]) * block.halfSize.y +
      Math.abs(e[8 + axis]) * block.halfSize.z;
    half = Math.max(half, reach);
  }
  const sway = Math.abs(def.motion?.offset?.[axis] ?? 0);
  return [def.pos[axis] - sway - half, def.pos[axis] + sway + half];
}

function zRange(blocks: BlockDef[]): [number, number] {
  const ranges = blocks.map((b) => extent(b, 2));
  return [Math.min(...ranges.map((r) => r[0])), Math.max(...ranges.map((r) => r[1]))];
}

const numbersOf = (room: EndlessRoom): number[] => {
  const found: number[] = [];
  const walk = (value: unknown) => {
    if (typeof value === 'number') found.push(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  walk(room);
  return found;
};

afterEach(() => vi.restoreAllMocks());

describe('task 11: determinismo (comp. 1)', () => {
  it('a mesma seed e o mesmo numero dao a mesma sala, sem Math.random nem relogio', () => {
    vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Math.random');
    });
    vi.spyOn(Date, 'now').mockImplementation(() => {
      throw new Error('Date.now');
    });

    for (const s of samples) expect(generateEndlessRoom(s.seed, s.number), label(s)).toEqual(s.room);
  });

  it('seeds diferentes e numeros diferentes dao salas diferentes', () => {
    const layouts = [1, 2, 3, 4].flatMap((seed) =>
      Array.from({ length: 30 }, (_, i) => JSON.stringify(generateEndlessRoom(seed, i + 1).level.blocks)),
    );

    expect(new Set(layouts).size).toBe(layouts.length);
  });

  it('toda posicao, medida e rotacao sai arredondada em 0,01', () => {
    for (const s of samples) {
      const values = s.room.level.blocks.flatMap((b) => [...b.pos, ...b.size, ...(b.rot ?? [])]);
      const loose = values.filter((v) => Math.abs(v * 100 - Math.round(v * 100)) > 1e-6);
      expect(loose, label(s)).toEqual([]);
    }
  });
});

describe('task 11: quantidade, inicio, chegada e textos (comp. 3, 4, 5, 13, 14)', () => {
  it.each([
    [1, 4], [3, 4], [4, 5], [6, 5], [7, 6], [13, 8], [15, 8], [16, 9], [19, 9], [10000, 9],
  ])('a sala %i tem %i formatos', (number, hops) => {
    const room = generateEndlessRoom(5, number);

    expect(room.hopCount).toBe(hops);
    expect(room.shapes).toHaveLength(hops);
    expect(routeOf(room)).toHaveLength(2 + hops + room.shapes.filter((s) => s === 'ramp').length);
  });

  it('o primeiro bloco e o inicio padrao', () => {
    for (const s of samples) {
      const start = s.room.level.blocks[0];
      expect(start.kind).toBe('start');
      expect(start.pos).toEqual([0, 0, 0]);
      expect(start.size).toEqual([11, 1.8, 16]);
      expect((start.rot ?? [0, 0, 0]).every((v) => v === 0)).toBe(true);
      expect(s.room.level.spawnPos).toEqual([0, 2.1, 4]);
      expect(s.room.level.spawnYawDeg).toBe(0);
    }
  });

  it('o ultimo bloco e a chegada, com o portal 3,4 acima do centro', () => {
    for (const s of samples) {
      const goal = s.room.level.blocks.at(-1)!;
      expect(goal.kind).toBe('goal');
      expect(goal.size).toEqual([14, 2, 14]);
      expect((goal.rot ?? [0, 0, 0]).every((v) => v === 0)).toBe(true);
      expect(goal.motion).toBeUndefined();
      expect(s.room.level.goalPos[0]).toBeCloseTo(goal.pos[0], 6);
      expect(s.room.level.goalPos[1]).toBeCloseTo(goal.pos[1] + 3.4, 6);
      expect(s.room.level.goalPos[2]).toBeCloseTo(goal.pos[2], 6);
      expect(s.room.level.goalRadius).toBe(4);
    }
  });

  it('voidY fica 26 abaixo do ponto mais baixo de qualquer bloco', () => {
    for (const s of samples) {
      const lowest = Math.min(...s.room.level.blocks.map((b) => extent(b, 1)[0]));
      expect(Math.abs(s.room.level.voidY - (lowest - 26)), label(s)).toBeLessThanOrEqual(TOLERANCE);
    }
  });

  it.each([
    [1, '01'], [7, '07'], [12, '12'], [112, '112'],
  ])('os textos da sala %i usam o codigo %s', (number, code) => {
    const { level } = generateEndlessRoom(9, number);

    expect(level).toMatchObject({ id: 'endless', index: -1, code, name: 'SALA INFINITA', description: '' });
    expect(level.medals).toEqual({ gold: 0, silver: 0, bronze: 0 });
  });
});

describe('task 11: formatos (comp. 6, 7, 8)', () => {
  it('so usa formato ja liberado e nunca repete em seguida', () => {
    for (const number of [1, 2, 3, 4, 5, 6, 7, 8, 60]) {
      for (const room of manyRooms(number)) {
        expect(room.shapes.filter((shape) => !(UNLOCK[shape] <= number)), `sala ${number}`).toEqual([]);
        expect(room.shapes.filter((shape, i) => shape === room.shapes[i - 1])).toEqual([]);
      }
    }
  });

  it.each(ALL_SHAPES)('%s aparece na sala em que e liberado', (shape) => {
    expect(manyRooms(UNLOCK[shape]).some((room) => room.shapes.includes(shape))).toBe(true);
  });

  const groups = manyRooms(60).flatMap(shapeGroups);
  const of = (shape: ShapeId) => groups.filter((g) => g.shape === shape).map((g) => g.blocks);

  it('platform e um bloco normal parado', () => {
    for (const [block] of of('platform')) {
      expect(block.kind).toBe('normal');
      expect(block.motion).toBeUndefined();
    }
  });

  it('tilted e um bloco angled com rolagem de 14 a 38 graus, para os dois lados', () => {
    const rolls = of('tilted').map(([block]) => block.rot![2]);

    expect(of('tilted').every(([b]) => b.kind === 'angled' && !b.motion)).toBe(true);
    expect(rolls.every((r) => Math.abs(r) >= 14 && Math.abs(r) <= 38)).toBe(true);
    expect(rolls.some((r) => r > 0) && rolls.some((r) => r < 0)).toBe(true);
  });

  it('ramp sao 2 blocos angled: descida e depois subida', () => {
    for (const [down, up] of of('ramp')) {
      expect([down.kind, up.kind]).toEqual(['angled', 'angled']);
      expect(down.rot![0]).toBeLessThan(0);
      expect(up.rot![0]).toBeGreaterThan(0);
      expect(up.pos[2]).toBeLessThan(down.pos[2]);
    }
  });

  it('wall e um bloco wall parado, fino e alto', () => {
    for (const [block] of of('wall')) {
      expect(block.kind).toBe('wall');
      expect(block.motion).toBeUndefined();
      expect(block.size[1]).toBeGreaterThan(block.size[0] * 2);
    }
  });

  it.each([
    ['ferry', 0], ['piston', 1], ['train', 2],
  ] as const)('%s e um bloco moving que oscila principalmente no eixo %i', (shape, axis) => {
    for (const [block] of of(shape)) {
      const sway = (block.motion?.offset ?? [0, 0, 0]).map(Math.abs);
      expect(block.kind).toBe('moving');
      expect(sway[axis]).toBeGreaterThan(0);
      expect(sway[axis]).toBe(Math.max(...sway));
    }
  });

  it('train e um bloco longo', () => {
    expect(of('train').every(([b]) => b.size[2] > b.size[0])).toBe(true);
  });

  it('turbine e um bloco que gira, sem oscilar', () => {
    for (const [block] of of('turbine')) {
      expect(block.motion?.spinDeg?.some((v) => v !== 0)).toBe(true);
      expect((block.motion?.offset ?? [0, 0, 0]).every((v) => v === 0)).toBe(true);
    }
  });

  it.each(ALL_SHAPES)('%s: X e Z variam dentro de 0,8 a 1,25 da base, e Y so varia no wall', (shape) => {
    const blocks = of(shape);
    for (let part = 0; part < blocks[0].length; part++) {
      for (const axis of [0, 2]) {
        const sizes = blocks.map((b) => b[part].size[axis]);
        const spread = Math.max(...sizes) / Math.min(...sizes);
        expect(spread, `eixo ${axis}`).toBeGreaterThan(1.2);
        expect(spread, `eixo ${axis}`).toBeLessThanOrEqual(1.25 / 0.8 + 0.01);
      }
      if (shape !== 'wall') expect(new Set(blocks.map((b) => b[part].size[1])).size).toBe(1);
    }
  });
});

describe('task 11: limites da rota (comp. 2, 9, 10, 11 e Nunca)', () => {
  it('o vao em Z do inicio ate a chegada fica na faixa da dificuldade', () => {
    const wrong: string[] = [];
    for (const s of samples) {
      const d = difficulty(s.number);
      const route = [
        { shape: 'start', blocks: [s.room.level.blocks[0]] },
        ...shapeGroups(s.room),
        { shape: 'goal', blocks: [s.room.level.blocks.at(-1)!] },
      ];
      for (let i = 1; i < route.length; i++) {
        const gap = zRange(route[i - 1].blocks)[0] - zRange(route[i].blocks)[1];
        if (gap < 18 + 18 * d - TOLERANCE || gap > 26 + 24 * d + TOLERANCE) {
          wrong.push(`${label(s)} ${route[i - 1].shape}->${route[i].shape}: ${gap.toFixed(2)}`);
        }
      }
    }

    expect(wrong).toEqual([]);
  });

  it('cada formato e a chegada ficam a ate m x 24 da linha central em X', () => {
    for (const s of samples) {
      const limit = (0.2 + 0.3 * difficulty(s.number)) * 24 + 0.01;
      const bases = [...shapeGroups(s.room).map((g) => g.blocks[0]), s.room.level.blocks.at(-1)!];
      expect(Math.max(...bases.map((b) => Math.abs(b.pos[0]))), label(s)).toBeLessThanOrEqual(limit);
    }
  });

  it('em Y existe uma subida por formato, na faixa, que deixa todos dentro da margem', () => {
    for (const s of samples) {
      const d = difficulty(s.number);
      const up = (0.2 + 0.3 * d) * 8 + 0.01;
      const down = (0.2 + 0.3 * d) * 12 + 0.01;
      const bases = [...shapeGroups(s.room).map((g) => g.blocks[0]), s.room.level.blocks.at(-1)!];
      // y - k*subida em [-down, up] para todo k: intersecta as faixas possiveis da subida.
      const low = Math.max(1 + 2 * d, ...bases.map((b, i) => (b.pos[1] - up) / (i + 1)));
      const high = Math.min(3 + 3 * d, ...bases.map((b, i) => (b.pos[1] + down) / (i + 1)));
      expect(low, `${label(s)} y=${bases.map((b) => b.pos[1])}`).toBeLessThanOrEqual(high);
    }
  });

  it('o sorteio usa a margem: ha desvio para os dois lados em X', () => {
    const xs = manyRooms(21).flatMap((room) => shapeGroups(room).map((g) => g.blocks[0].pos[0]));

    expect(Math.max(...xs)).toBeGreaterThan(9);
    expect(Math.min(...xs)).toBeLessThan(-9);
  });

  it.each([
    [0, 1], [0, 10000], [4294967295, 1], [4294967295, 10000],
  ])('seed %i sala %i termina e so tem numeros finitos', (seed, number) => {
    const values = numbersOf(generateEndlessRoom(seed, number));

    expect(values.every(Number.isFinite)).toBe(true);
  });

  it('nenhuma sala da amostra tem NaN ou infinito', () => {
    for (const s of samples) expect(numbersOf(s.room).every(Number.isFinite), label(s)).toBe(true);
  });
});

describe('task 23 comp. 10: peças nas salas', () => {
  const FIRST_ROOM = { shrink: 3, crumble: 5, blink: 7, hazard: 10 } as const;
  const piecesOf = (room: EndlessRoom): string[] =>
    room.level.blocks.flatMap((b) => [...(b.trait ? [b.trait.type] : []), ...(b.kind === 'hazard' ? ['hazard'] : [])]);

  it.each(Object.entries(FIRST_ROOM))('%s aparece a partir da sala %i e não antes', (piece, first) => {
    const before = Array.from({ length: first - 1 }, (_, i) => manyRooms(i + 1, 40)).flat();
    const from = manyRooms(first, 100);

    expect(before.filter((room) => piecesOf(room).includes(piece))).toEqual([]);
    expect(from.some((room) => piecesOf(room).includes(piece))).toBe(true);
  });

  it('na sala 20 cerca de 1 bloco da rota em cada 3 tem peça', () => {
    const middles = manyRooms(20).flatMap((room) => routeOf(room).slice(1, -1));

    const share = middles.filter((b) => b.trait).length / middles.length;

    expect(share).toBeGreaterThan(0.26);
    expect(share).toBeLessThan(0.41);
  });

  it('a largada e a chegada não têm peça', () => {
    const ends = samples.flatMap((s) => [s.room.level.blocks[0], s.room.level.blocks.at(-1)!]);

    expect(ends.filter((b) => b.trait || b.kind === 'hazard')).toEqual([]);
  });

  it('nenhuma barreira cruza em Z um bloco da rota, com o movimento contado', () => {
    const crossed = samples.filter((s) =>
      s.room.level.blocks
        .filter((b) => b.kind === 'hazard')
        .some((barrier) => {
          const [low, high] = zRange([barrier]);
          return routeOf(s.room).some((block) => {
            const [min, max] = zRange([block]);
            return low < max && high > min;
          });
        }),
    );

    expect(crossed.map(label)).toEqual([]);
  });
});
