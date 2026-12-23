import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { measureSpan } from '../src/endlessExtents';
import { EndlessRoom, generateEndlessRoom } from '../src/endlessRoom';
import { createOBBBlocks, raycastOBBBlocks, testSphereOBB, updateOBBBlocksMotion } from '../src/physics';
import { BlockDef, ObjectiveDef, OBBBlock } from '../src/types';
import { isIsland, islandUnder } from './islands';

const SEEDS = Array.from({ length: 7 }, (_, seed) => seed).concat(777, 123456789, 4294967295);
const ROOMS = Array.from({ length: 24 }, (_, i) => i + 1).concat(40, 100);
const SAMPLES = SEEDS.flatMap((seed) =>
  ROOMS.map((n) => ({ seed, n, room: generateEndlessRoom(seed, n) })),
);
// Instantes que cobrem os períodos das plataformas (4,2 s e 5 s) e o giro da turbina.
const TIMES = Array.from({ length: 16 }, (_, i) => i * 0.91);
const CORE_PICKUP_RADIUS = 2.6;
// Corpo do alvo com scale 1,6: cápsula do acerto.
const TARGET_RADIUS = 0.72 * 1.6;
const TARGET_HALF_HEIGHT = 0.98 * 1.6;
const EYE_ABOVE_TOP = 1.6;

const objectivesOf = (room: EndlessRoom): ObjectiveDef[] => room.level.objectives ?? [];
/** Os objetivos no ar: o marco fica no centro de um bloco. */
const floatingOf = (room: EndlessRoom) => objectivesOf(room).filter((o) => o.kind !== 'pad');

/** Grupos da rota em ordem: início, um por formato (a rampa tem 2 blocos) e chegada. */
function routeGroups(room: EndlessRoom): BlockDef[][] {
  const blocks = room.level.blocks.filter((b) => b.kind !== 'hazard' && !b.isShortcut);
  let next = 1;
  const middle = room.shapes.map((shape) => blocks.slice(next, (next += shape === 'ramp' ? 2 : 1)));
  return [[blocks[0]], ...middle, [blocks[blocks.length - 1]]];
}

/** Índice do vão cujo meio em Z é o do objetivo; -1 se nenhum. */
function gapIndexOf(groups: BlockDef[][], objective: ObjectiveDef): number {
  return groups.slice(1).findIndex((next, i) => {
    const middle = (measureSpan(groups[i], 2).min + measureSpan(next, 2).max) / 2;
    return Math.abs(objective.pos[2] - middle) <= 0.05;
  });
}

/** Posições em que o objetivo pode estar: a dele e os dois extremos do sway. */
function positionsOf({ pos, sway }: ObjectiveDef): THREE.Vector3[] {
  const offsets = sway ? [0, -sway.distance, sway.distance] : [0];
  return offsets.map((dx) => new THREE.Vector3(pos[0] + dx, pos[1], pos[2]));
}

function touches(blocks: OBBBlock[], center: THREE.Vector3, radius: number, halfHeight: number): boolean {
  const normal = new THREE.Vector3();
  return [-1, -0.5, 0, 0.5, 1].some((step) => {
    const point = center.clone().setY(center.y + step * halfHeight);
    return blocks.some((block) => testSphereOBB(point, radius, 0, block, normal) !== null);
  });
}

/** Há um instante e um ponto da borda da frente do bloco anterior que vê o alvo a até 45 m. */
function isVisible(blocks: OBBBlock[], sourceId: number, target: THREE.Vector3): boolean {
  return TIMES.some((time) => {
    updateOBBBlocksMotion(blocks, time);
    const source = blocks[sourceId];
    return [0, -0.9, 0.9].some((side) => {
      const eye = new THREE.Vector3(side * source.halfSize.x, source.halfSize.y, -0.95 * source.halfSize.z)
        .applyQuaternion(source.quat)
        .add(source.pos);
      eye.y += EYE_ABOVE_TOP;
      const toTarget = target.clone().sub(eye);
      const distance = toTarget.length();
      return distance <= 45 && raycastOBBBlocks(eye, toTarget.normalize(), distance, blocks) === null;
    });
  });
}

/**
 * A task 24 só acrescenta as ilhas e muda o X e o blockIndex dos núcleos: ficam fora do resumo,
 * e a repetição deles é conferida à parte.
 */
function digest(seed: number): number {
  let hash = 2166136261;
  for (const n of ROOMS) {
    const { level, hopCount, shapes } = generateEndlessRoom(seed, n);
    const route = level.blocks.filter((b) => !b.isShortcut);
    const objectives = level.objectives?.map((o) => (o.kind === 'core' ? { ...o, pos: o.pos.slice(1), blockIndex: undefined } : o));
    const text = JSON.stringify([route, objectives, hopCount, shapes]);
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619) >>> 0;
  }
  return hash;
}

describe('task 23 comp. 9: quantos objetivos e de que tipo', () => {
  it.each([
    [1, 2, 1],
    [3, 6, 2],
    [7, 11, 3],
    [12, 19, 4],
    [20, 100, 5],
  ])('das salas %i a %i são %i', (from, to, count) => {
    const counts = SAMPLES.filter((s) => s.n >= from && s.n <= to).map((s) => objectivesOf(s.room).length);

    expect([...new Set(counts)]).toEqual([count]);
  });

  it('da sala 3 em diante há pelo menos um núcleo ou marco', () => {
    const onlyTargets = SAMPLES.filter((s) => s.n >= 3 && objectivesOf(s.room).every((o) => o.kind === 'target'));

    expect(onlyTargets.map((s) => `seed ${s.seed} sala ${s.n}`)).toEqual([]);
  });

  it('os três tipos aparecem', () => {
    const kinds = SAMPLES.flatMap((s) => objectivesOf(s.room).map((o) => o.kind));

    expect([...new Set(kinds)].sort()).toEqual(['core', 'pad', 'target']);
  });

  it('cada marco é o centro de um bloco da rota, sem ser largada, chegada, blink ou barreira', () => {
    const wrong = SAMPLES.flatMap(({ seed, n, room }) =>
      objectivesOf(room)
        .filter((o) => o.kind === 'pad')
        .filter((o) => {
          const block = room.level.blocks[o.blockIndex ?? -1];
          return (
            !block || block.isShortcut || ['start', 'goal', 'hazard'].includes(block.kind ?? 'normal') ||
            block.trait?.type === 'blink' || String(block.pos) !== String(o.pos)
          );
        })
        .map(() => `seed ${seed} sala ${n}`),
    );

    expect(wrong).toEqual([]);
  });

  it('dois marcos ficam em blocos diferentes', () => {
    const shared = SAMPLES.filter(({ room }) => {
      const pads = objectivesOf(room).filter((o) => o.kind === 'pad').map((o) => o.blockIndex);
      return new Set(pads).size !== pads.length;
    });

    expect(shared).toEqual([]);
  });
});

describe('task 18 comp. 2: sorteio próprio e repetível', () => {
  it('a mesma seed e sala dão os mesmos objetivos', () => {
    const again = SAMPLES.map((s) => objectivesOf(generateEndlessRoom(s.seed, s.n)));

    expect(again).toEqual(SAMPLES.map((s) => objectivesOf(s.room)));
  });

  it('task 24: a mesma seed e sala dão os mesmos blocos, ilhas incluídas', () => {
    const again = SAMPLES.map((s) => generateEndlessRoom(s.seed, s.n).level.blocks);

    expect(again).toEqual(SAMPLES.map((s) => s.room.level.blocks));
  });

  it('seeds diferentes dão objetivos diferentes', () => {
    const rooms = SEEDS.map((seed) => JSON.stringify(objectivesOf(generateEndlessRoom(seed, 20))));

    expect(new Set(rooms).size).toBeGreaterThan(SEEDS.length - 2);
  });

  // Resumo de blocos, objetivos, hopCount e shapes das salas da task 23.
  it.each([
    [0, 2087857640],
    [1, 4047858350],
    [42, 4028564570],
    [777, 99837078],
    [4294967295, 2661717950],
  ])('seed %i: a sala continua a mesma entre execuções', (seed, expected) => {
    expect(digest(seed)).toBe(expected);
  });
});

describe('task 18 comp. 3 e 4: onde o objetivo fica', () => {
  const placed = SAMPLES.flatMap(({ seed, n, room }) => {
    const groups = routeGroups(room);
    return floatingOf(room).map((objective) => ({
      label: `seed ${seed} sala ${n} ${objective.kind}`,
      objective,
      groups,
      gap: gapIndexOf(groups, objective),
    }));
  });

  it('meio de um vão em Z que não é o primeiro nem o último', () => {
    const wrong = placed.filter((p) => p.gap < 1 || p.gap > p.groups.length - 3);

    expect(wrong.map((p) => p.label)).toEqual([]);
  });

  it('dois objetivos ficam em vãos diferentes', () => {
    const shared = SAMPLES.filter(({ room }) => {
      const gaps = floatingOf(room).map((o) => gapIndexOf(routeGroups(room), o));
      return new Set(gaps).size !== gaps.length;
    });

    expect(shared).toEqual([]);
  });

  it.each([
    ['core', 5, 9, 2, 5],
    ['target', 10, 16, 3, 6],
  ])('%s fica de %i a %i m para o lado e de %i a %i m acima da média', (kind, minX, maxX, minY, maxY) => {
    // Só vãos entre blocos únicos: neles a média dos dois grupos não é ambígua.
    const offsets = placed
      .filter((p) => p.objective.kind === kind)
      .map((p) => ({ ...p, near: p.groups[p.gap], far: p.groups[p.gap + 1] }))
      .filter((p) => p.near?.length === 1 && p.far?.length === 1)
      .map((p) => ({
        side: p.objective.pos[0] - (p.near[0].pos[0] + p.far[0].pos[0]) / 2,
        up: p.objective.pos[1] - (p.near[0].pos[1] + p.far[0].pos[1]) / 2,
      }));
    const outside = offsets.filter(
      (o) =>
        Math.abs(o.side) < minX - 0.02 || Math.abs(o.side) > maxX + 0.02 ||
        o.up < minY - 0.02 || o.up > maxY + 0.02,
    );

    expect(outside).toEqual([]);
    expect(offsets.some((o) => o.side < 0) && offsets.some((o) => o.side > 0)).toBe(true);
  });
});

describe('task 18 comp. 5: o alvo anda', () => {
  const targetsIn = (from: number, to: number) =>
    SAMPLES.filter((s) => s.n >= from && s.n <= to)
      .flatMap((s) => objectivesOf(s.room))
      .filter((o) => o.kind === 'target');

  it('antes da sala 8 o alvo fica parado', () => {
    expect(targetsIn(1, 7).filter((o) => o.sway)).toEqual([]);
  });

  it('da sala 8 em diante anda 4 m para cada lado em 3,5 s', () => {
    const sways = new Set(targetsIn(8, 100).map((o) => JSON.stringify(o.sway)));

    expect([...sways]).toEqual(['{"distance":4,"period":3.5}']);
  });

  it('o núcleo nunca anda', () => {
    const cores = SAMPLES.flatMap((s) => objectivesOf(s.room)).filter((o) => o.kind === 'core');

    expect(cores.filter((o) => o.sway)).toEqual([]);
  });
});

describe('task 24 comp. 6: as ilhas do Infinito', () => {
  const labelOf = (s: (typeof SAMPLES)[number]) => `seed ${s.seed} sala ${s.n}`;
  const coresOf = (room: EndlessRoom) => objectivesOf(room).filter((o) => o.kind === 'core');

  it('todo núcleo tem uma ilha de 7 m e não há bloco fora da rota sem núcleo', () => {
    const wrong = SAMPLES.filter(({ room }) => {
      const owned = coresOf(room).map((core) => islandUnder(room.level.blocks, core));
      const outside = room.level.blocks.filter((b) => b.isShortcut);
      return (
        outside.length !== owned.length ||
        owned.some((island) => !island || island.size[0] !== 7 || island.size[2] !== 7) ||
        outside.some((b) => !isIsland(b))
      );
    });

    expect(wrong.map(labelOf)).toEqual([]);
  });

  it('o blockIndex de cada núcleo é a ilha embaixo dele', () => {
    const wrong = SAMPLES.filter(({ room }) =>
      coresOf(room).some((core) => {
        const island = islandUnder(room.level.blocks, core);
        return !island || core.blockIndex !== room.level.blocks.indexOf(island);
      }),
    );

    expect(wrong.map(labelOf)).toEqual([]);
  });

  it('a ilha fica no vão do núcleo, com ar em Z dos dois lados, com movimento e giro', () => {
    const tight: string[] = [];
    for (const sample of SAMPLES) {
      const groups = routeGroups(sample.room);
      for (const core of coresOf(sample.room)) {
        const gap = gapIndexOf(groups, core);
        const island = islandUnder(sample.room.level.blocks, core);
        if (gap < 0 || !island) {
          tight.push(labelOf(sample));
          continue;
        }
        const span = measureSpan([island], 2);
        if (span.max >= measureSpan(groups[gap], 2).min || span.min <= measureSpan(groups[gap + 1], 2).max) {
          tight.push(labelOf(sample));
        }
      }
    }

    expect(tight).toEqual([]);
  });

  it('comp. 7: entre ilha e barreira sobram 3 m ou mais', () => {
    const boxOf = (block: BlockDef) => {
      const [x, y, z] = ([0, 1, 2] as const).map((axis) => measureSpan([block], axis));
      return { min: [x.min, y.min, z.min], max: [x.max, y.max, z.max] };
    };
    const near = SAMPLES.filter(({ room }) =>
      room.level.blocks.filter((b) => b.isShortcut).some((island) =>
        room.level.blocks.filter((b) => b.kind === 'hazard').some((barrier) => {
          const [a, b] = [boxOf(island), boxOf(barrier)];
          return Math.hypot(...[0, 1, 2].map((i) => Math.max(0, a.min[i] - b.max[i], b.min[i] - a.max[i]))) < 2.99;
        }),
      ),
    );

    expect(near.map(labelOf)).toEqual([]);
  });
});

describe('task 18: objetivos contra os blocos reais da sala', () => {
  it('nenhum núcleo ou alvo toca bloco ou barreira, em nenhum instante nem nos extremos do sway', () => {
    const hits: string[] = [];
    for (const { seed, n, room } of SAMPLES) {
      // Sem as peças: `blink` sempre presente e `shrink` no tamanho inteiro.
      const blocks = createOBBBlocks(room.level.blocks.map((b) => ({ ...b, trait: undefined })));
      for (const time of TIMES) {
        updateOBBBlocksMotion(blocks, time);
        for (const objective of floatingOf(room)) {
          const isCore = objective.kind === 'core';
          const radius = isCore ? CORE_PICKUP_RADIUS : TARGET_RADIUS;
          const halfHeight = isCore ? 0 : TARGET_HALF_HEIGHT;
          // A própria ilha fica 1,8 m abaixo do núcleo por contrato (task 24).
          const own = isCore ? islandUnder(room.level.blocks, objective) : undefined;
          const others = own ? blocks.filter((b) => b.id !== room.level.blocks.indexOf(own)) : blocks;
          if (positionsOf(objective).some((p) => touches(others, p, radius, halfHeight))) {
            hits.push(`seed ${seed} sala ${n} ${objective.kind}`);
          }
        }
      }
    }

    expect(hits).toEqual([]);
  });

  it('há linha de visão do alvo, a até 45 m, da borda do bloco anterior', () => {
    const hidden: string[] = [];
    for (const { seed, n, room } of SAMPLES) {
      const groups = routeGroups(room);
      // A barreira conta: ela para o tiro. As peças ficam de fora para o `blink` não sumir.
      const blocks = createOBBBlocks(
        groups.flat().concat(room.level.blocks.filter((b) => b.kind === 'hazard' || b.isShortcut))
          .map((b) => ({ ...b, trait: undefined })),
      );
      for (const objective of objectivesOf(room).filter((o) => o.kind === 'target')) {
        const gap = gapIndexOf(groups, objective);
        const sourceId = groups.slice(0, gap + 1).flat().length - 1;
        if (gap < 0 || !positionsOf(objective).every((p) => isVisible(blocks, sourceId, p))) {
          hidden.push(`seed ${seed} sala ${n}`);
        }
      }
    }

    expect(hidden).toEqual([]);
  });
});
