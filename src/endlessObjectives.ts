import { measureSpan, Axis } from './endlessExtents';
import { pickBetween } from './endlessShapes';
import { createSeededRandom, mixSeed, RandomSource } from './seededRandom';
import { BlockDef, ObjectiveDef, ObjectiveKind } from './types';

/** Faixa livre em Z entre dois grupos seguidos da rota, com nearZ > farZ. */
export interface RouteGap {
  nearZ: number;
  farZ: number;
  x: number;
  y: number;
}

interface Placement {
  side: [number, number];
  height: [number, number];
}

const FIRST_OBJECTIVE_ROOM = 4;
const FIRST_DOUBLE_ROOM = 12;
const FIRST_SWAY_ROOM = 8;
const TARGET_SWAY = { distance: 4, period: 3.5 };
// Separa este sorteio do sorteio dos blocos, que não pode mudar.
const OBJECTIVE_SEED_SALT = 0x0b1ec7;
const PLACEMENT: Record<ObjectiveKind, Placement> = {
  core: { side: [5, 9], height: [2, 5] },
  target: { side: [10, 16], height: [3, 6] },
};

function findCenter(blocks: BlockDef[], axis: Axis): number {
  const { min, max } = measureSpan(blocks, axis);
  return (min + max) / 2;
}

export function measureRouteGaps(groups: BlockDef[][]): RouteGap[] {
  return groups.slice(1).map((next, index) => {
    const previous = groups[index];
    return {
      nearZ: measureSpan(previous, 2).min,
      farZ: measureSpan(next, 2).max,
      x: (findCenter(previous, 0) + findCenter(next, 0)) / 2,
      y: (findCenter(previous, 1) + findCenter(next, 1)) / 2,
    };
  });
}

function pickKinds(random: RandomSource, roomNumber: number): ObjectiveKind[] {
  const options: ObjectiveKind[][] = [['core'], ['target']];
  if (roomNumber >= FIRST_DOUBLE_ROOM) options.push(['core', 'target']);
  return options[Math.floor(random() * options.length)];
}

function placeInGap(
  random: RandomSource,
  kind: ObjectiveKind,
  gap: RouteGap,
  roomNumber: number
): ObjectiveDef {
  const { side, height } = PLACEMENT[kind];
  const direction = random() < 0.5 ? -1 : 1;
  const objective: ObjectiveDef = {
    kind,
    pos: [
      gap.x + direction * pickBetween(random, ...side),
      gap.y + pickBetween(random, ...height),
      (gap.nearZ + gap.farZ) / 2,
    ],
  };
  if (kind === 'target' && roomNumber >= FIRST_SWAY_ROOM) objective.sway = { ...TARGET_SWAY };
  return objective;
}

export function placeObjectives(
  runSeed: number,
  roomNumber: number,
  gaps: RouteGap[]
): ObjectiveDef[] {
  if (roomNumber < FIRST_OBJECTIVE_ROOM) return [];
  const random = createSeededRandom(mixSeed(runSeed ^ OBJECTIVE_SEED_SALT, roomNumber));
  const freeGaps = gaps.slice(1, -1);
  const objectives: ObjectiveDef[] = [];
  for (const kind of pickKinds(random, roomNumber)) {
    if (freeGaps.length === 0) break;
    const [gap] = freeGaps.splice(Math.floor(random() * freeGaps.length), 1);
    objectives.push(placeInGap(random, kind, gap, roomNumber));
  }
  return objectives;
}
