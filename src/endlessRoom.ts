import { measureSpan } from './endlessExtents';
import { placeHazards } from './endlessHazards';
import { measureRouteGaps, placeObjectives } from './endlessObjectives';
import { buildShape, pickBetween, roundToCentimeters, SHAPE_UNLOCK_ROOM, ShapeId } from './endlessShapes';
import { assignTraits } from './endlessTraits';
import { addIslands } from './levelDefs/islandUnder';
import { createSeededRandom, mixSeed, RandomSource } from './seededRandom';
import { BlockDef, LevelDef } from './types';

export interface EndlessRoom {
  level: LevelDef;
  hopCount: number;
  shapes: ShapeId[];
}

const ROOMS_TO_MAX_DIFFICULTY = 20;
const MIN_HOPS = 4;
const MAX_HOPS = 9;
const ROOMS_PER_EXTRA_HOP = 3;
const SIDE_MARGIN_METERS = 24;
const HEIGHT_MARGIN_METERS = 8;
const DOWNWARD_MARGIN_FACTOR = 1.5;
const GOAL_HEIGHT = 3.4;
const ROOM_ISLAND_WIDTH = 7;
const VOID_DEPTH = 26;
// Folga para o arredondamento em 0,01 não passar dos limites.
const ROUNDING_SLACK = 0.01;

/** Valores que valem para a sala inteira. */
interface RoomLayout {
  difficulty: number;
  risePerHop: number;
}

function pickShapes(random: RandomSource, roomNumber: number, hopCount: number): ShapeId[] {
  const unlocked = (Object.keys(SHAPE_UNLOCK_ROOM) as ShapeId[]).filter(
    (shape) => roomNumber >= SHAPE_UNLOCK_ROOM[shape]
  );
  const shapes: ShapeId[] = [];
  for (let i = 0; i < hopCount; i++) {
    const options = unlocked.filter((shape) => shape !== shapes[i - 1]);
    shapes.push(options[Math.floor(random() * options.length)]);
  }
  return shapes;
}

/** Leva o grupo para depois de `routeEndZ`, com o vão da sala, na altura da linha central do salto. */
function placeAfter(
  blocks: BlockDef[],
  routeEndZ: number,
  hop: number,
  layout: RoomLayout,
  random: RandomSource
): BlockDef[] {
  const { difficulty, risePerHop } = layout;
  const gap = pickBetween(random, 18 + 18 * difficulty + ROUNDING_SLACK, 26 + 24 * difficulty - ROUNDING_SLACK);
  const margin = 0.2 + 0.3 * difficulty;
  const sideLimit = margin * SIDE_MARGIN_METERS - ROUNDING_SLACK;
  const upLimit = margin * HEIGHT_MARGIN_METERS - ROUNDING_SLACK;
  const x = pickBetween(random, -sideLimit, sideLimit);
  const y = hop * risePerHop + pickBetween(random, -upLimit * DOWNWARD_MARGIN_FACTOR, upLimit);
  const z = routeEndZ - gap - measureSpan(blocks, 2).max;
  return blocks.map((block) => ({
    ...block,
    pos: [
      roundToCentimeters(x + block.pos[0]),
      roundToCentimeters(y + block.pos[1]),
      roundToCentimeters(z + block.pos[2]),
    ],
  }));
}

/** A rota em grupos: a largada, um por formato e a chegada. */
function buildRoute(shapes: ShapeId[], layout: RoomLayout, random: RandomSource): BlockDef[][] {
  const route: BlockDef[] = [{ pos: [0, 0, 0], size: [11, 1.8, 16], kind: 'start' }];
  let routeEndZ = measureSpan(route, 2).min;
  const groups: BlockDef[][] = [[...route]];
  const append = (blocks: BlockDef[], hop: number): void => {
    const placed = placeAfter(blocks, routeEndZ, hop, layout, random);
    routeEndZ = measureSpan(placed, 2).min;
    route.push(...placed);
    groups.push(placed);
  };
  shapes.forEach((shape, index) => append(buildShape(shape, random), index + 1));
  append([{ pos: [0, 0, 0], size: [14, 2, 14], kind: 'goal' }], shapes.length + 1);
  return groups;
}

function describeLevel(roomNumber: number, blocks: BlockDef[]): LevelDef {
  const goal = blocks[blocks.length - 1];
  return {
    id: 'endless',
    index: -1,
    code: String(roomNumber).padStart(2, '0'),
    name: 'SALA INFINITA',
    description: '',
    spawnPos: [0, 2.1, 4],
    spawnYawDeg: 0,
    goalPos: [goal.pos[0], roundToCentimeters(goal.pos[1] + GOAL_HEIGHT), goal.pos[2]],
    goalRadius: 4,
    voidY: roundToCentimeters(measureSpan(blocks, 1).min - VOID_DEPTH),
    medals: { gold: 0, silver: 0, bronze: 0 },
    blocks,
  };
}

export function generateEndlessRoom(runSeed: number, roomNumber: number): EndlessRoom {
  const random = createSeededRandom(mixSeed(runSeed, roomNumber));
  const difficulty = Math.min(1, (roomNumber - 1) / ROOMS_TO_MAX_DIFFICULTY);
  const hopCount = Math.min(MAX_HOPS, MIN_HOPS + Math.floor((roomNumber - 1) / ROOMS_PER_EXTRA_HOP));
  const risePerHop = pickBetween(random, 1 + 2 * difficulty, 3 + 3 * difficulty);
  const shapes = pickShapes(random, roomNumber, hopCount);
  const groups = buildRoute(shapes, { difficulty, risePerHop }, random);
  const gaps = measureRouteGaps(groups);
  const route = assignTraits(runSeed, roomNumber, difficulty, groups.flat());
  const objectives = placeObjectives(runSeed, roomNumber, gaps, route);
  const hazards = placeHazards(runSeed, roomNumber, gaps, objectives);
  const described = describeLevel(roomNumber, route);
  // Barreiras e ilhas entram antes da chegada, que continua a ser o último bloco.
  const walled = [...route.slice(0, -1), ...hazards, route[route.length - 1]];
  const blocks = addIslands(walled, objectives, ROOM_ISLAND_WIDTH);
  const level = { ...described, blocks, objectives };
  return { level, hopCount, shapes };
}
