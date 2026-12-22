import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { measureSpan } from '../src/endlessExtents';
import { placeObjectives, RouteGap } from '../src/endlessObjectives';
import { EndlessRoom, generateEndlessRoom } from '../src/endlessRoom';
import { LEVELS } from '../src/levels';
import { createOBBBlocks, raycastOBBBlocks, testSphereOBB, updateOBBBlocksMotion } from '../src/physics';
import { BlockDef, ObjectiveDef, OBBBlock } from '../src/types';

const SEEDS = Array.from({ length: 25 }, (_, seed) => seed).concat(777, 123456789, 4294967295);
const ROOMS = Array.from({ length: 40 }, (_, i) => i + 1);
const SAMPLES = SEEDS.flatMap((seed) =>
  ROOMS.map((n) => ({ seed, n, room: generateEndlessRoom(seed, n) })),
);
const WITH_OBJECTIVES = SAMPLES.filter((s) => s.n >= 4);
// Instantes que cobrem os períodos das plataformas (4,2 s e 5 s) e o giro da turbina.
const TIMES = Array.from({ length: 24 }, (_, i) => i * 0.61);
const CORE_PICKUP_RADIUS = 2.6;
// Corpo do alvo com scale 1,6: cápsula do acerto.
const TARGET_RADIUS = 0.72 * 1.6;
const TARGET_HALF_HEIGHT = 0.98 * 1.6;
const EYE_ABOVE_TOP = 1.6;

const objectivesOf = (room: EndlessRoom): ObjectiveDef[] => room.level.objectives ?? [];
const kindsOf = (room: EndlessRoom) => objectivesOf(room).map((o) => o.kind).sort().join('+');

/** Grupos da rota em ordem: início, um por formato (a rampa tem 2 blocos) e chegada. */
function routeGroups(room: EndlessRoom): BlockDef[][] {
  const { blocks } = room.level;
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

function digest(seed: number): number {
  let hash = 2166136261;
  for (const n of ROOMS) {
    const { level, hopCount, shapes } = generateEndlessRoom(seed, n);
    const text = JSON.stringify([level.blocks, hopCount, shapes]);
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619) >>> 0;
  }
  return hash;
}

describe('task 18 comp. 1: quais salas têm objetivo', () => {
  const namesIn = (from: number, to: number) =>
    [...new Set(SAMPLES.filter((s) => s.n >= from && s.n <= to).map((s) => kindsOf(s.room)))].sort();

  it('salas 1 a 3 não têm objetivo', () => {
    expect(namesIn(1, 3)).toEqual(['']);
  });

  it('salas 4 a 11 têm um só, núcleo ou alvo', () => {
    expect(namesIn(4, 11)).toEqual(['core', 'target']);
  });

  it('da sala 12 em diante têm núcleo, alvo ou os dois', () => {
    expect(namesIn(12, 40)).toEqual(['core', 'core+target', 'target']);
  });
});

describe('task 18 comp. 2: sorteio próprio e repetível', () => {
  it('a mesma seed e sala dão os mesmos objetivos', () => {
    const again = WITH_OBJECTIVES.map((s) => objectivesOf(generateEndlessRoom(s.seed, s.n)));

    expect(again).toEqual(WITH_OBJECTIVES.map((s) => objectivesOf(s.room)));
  });

  it('seeds diferentes dão objetivos diferentes', () => {
    const rooms = SEEDS.map((seed) => JSON.stringify(objectivesOf(generateEndlessRoom(seed, 20))));

    expect(new Set(rooms).size).toBeGreaterThan(SEEDS.length - 2);
  });

  // Valores calculados com o código anterior à task, salas 1 a 40.
  it.each([
    [0, 2297001862],
    [1, 1879428202],
    [42, 919318374],
    [777, 2214406145],
    [4294967295, 20015198],
  ])('seed %i: blocos, hopCount e shapes idênticos aos de antes', (seed, expected) => {
    expect(digest(seed)).toBe(expected);
  });
});

describe('task 18 comp. 3 e 4: onde o objetivo fica', () => {
  const placed = WITH_OBJECTIVES.flatMap(({ seed, n, room }) => {
    const groups = routeGroups(room);
    return objectivesOf(room).map((objective) => ({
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
    const shared = WITH_OBJECTIVES.filter(({ room }) => {
      const gaps = objectivesOf(room).map((o) => gapIndexOf(routeGroups(room), o));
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
    expect(targetsIn(4, 7).filter((o) => o.sway)).toEqual([]);
  });

  it('da sala 8 em diante anda 4 m para cada lado em 3,5 s', () => {
    const sways = new Set(targetsIn(8, 40).map((o) => JSON.stringify(o.sway)));

    expect([...sways]).toEqual(['{"distance":4,"period":3.5}']);
  });

  it('o núcleo nunca anda', () => {
    const cores = SAMPLES.flatMap((s) => objectivesOf(s.room)).filter((o) => o.kind === 'core');

    expect(cores.filter((o) => o.sway)).toEqual([]);
  });
});

describe('task 18: objetivos contra os blocos reais da sala', () => {
  it('nenhum objetivo toca bloco, em nenhum instante nem nos extremos do sway', () => {
    const hits: string[] = [];
    for (const { seed, n, room } of WITH_OBJECTIVES) {
      const blocks = createOBBBlocks(room.level.blocks);
      for (const time of TIMES) {
        updateOBBBlocksMotion(blocks, time);
        for (const objective of objectivesOf(room)) {
          const isCore = objective.kind === 'core';
          const radius = isCore ? CORE_PICKUP_RADIUS : TARGET_RADIUS;
          const halfHeight = isCore ? 0 : TARGET_HALF_HEIGHT;
          if (positionsOf(objective).some((p) => touches(blocks, p, radius, halfHeight))) {
            hits.push(`seed ${seed} sala ${n} ${objective.kind}`);
          }
        }
      }
    }

    expect(hits).toEqual([]);
  });

  it('há linha de visão do alvo, a até 45 m, da borda do bloco anterior', () => {
    const hidden: string[] = [];
    for (const { seed, n, room } of WITH_OBJECTIVES) {
      const groups = routeGroups(room);
      const blocks = createOBBBlocks(room.level.blocks);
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

describe('task 18: placeObjectives', () => {
  const gaps: RouteGap[] = Array.from({ length: 6 }, (_, i) => ({
    nearZ: -40 * i - 8, farZ: -40 * i - 30, x: 3 * i, y: 2 * i,
  }));

  it('põe o objetivo no meio em Z de um vão do meio, com os desvios sobre x e y do vão', () => {
    const all = SEEDS.flatMap((seed) => placeObjectives(seed, 20, gaps));

    const wrong = all.filter((o) => {
      const gap = gaps.slice(1, -1).find((g) => Math.abs((g.nearZ + g.farZ) / 2 - o.pos[2]) <= 0.02);
      if (!gap) return true;
      const side = Math.abs(o.pos[0] - gap.x);
      const up = o.pos[1] - gap.y;
      const [minX, maxX, minY, maxY] = o.kind === 'core' ? [5, 9, 2, 5] : [10, 16, 3, 6];
      return side < minX - 0.02 || side > maxX + 0.02 || up < minY - 0.02 || up > maxY + 0.02;
    });

    expect(all.length).toBeGreaterThan(0);
    expect(wrong).toEqual([]);
  });

  it('sala 3 não tem objetivo e sala 4 tem um', () => {
    expect([placeObjectives(777, 3, gaps).length, placeObjectives(777, 4, gaps).length]).toEqual([0, 1]);
  });
});

describe('task 18 nunca: as fases fora do Infinito', () => {
  it('nenhuma fase fixa ganhou objetivo', () => {
    expect(LEVELS.filter((level) => level.objectives?.length)).toEqual([]);
  });
});
