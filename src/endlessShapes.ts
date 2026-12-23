import { RandomSource } from './seededRandom';
import { BlockDef, BlockKind, BlockMotionDef } from './types';

export type ShapeId = 'platform' | 'tilted' | 'ramp' | 'ferry' | 'wall' | 'piston' | 'train' | 'turbine';

export const SHAPE_UNLOCK_ROOM: Record<ShapeId, number> = {
  platform: 1,
  tilted: 1,
  ramp: 1,
  ferry: 2,
  wall: 3,
  piston: 4,
  train: 6,
  turbine: 8,
};

const MIN_PROPORTION = 0.8;
const MAX_PROPORTION = 1.25;

export function roundToCentimeters(value: number): number {
  // O "+ 0" troca -0 por 0.
  return Math.round(value * 100) / 100 + 0;
}

export function pickBetween(random: RandomSource, min: number, max: number): number {
  return min + random() * (max - min);
}

/** Sorteia um item e o tira da lista. */
export function takeRandom<T>(random: RandomSource, items: T[]): T {
  return items.splice(Math.floor(random() * items.length), 1)[0];
}

function pickProportion(random: RandomSource): number {
  return pickBetween(random, MIN_PROPORTION, MAX_PROPORTION);
}

function pickSide(random: RandomSource): number {
  return random() < 0.5 ? -1 : 1;
}

function createBlock(
  kind: BlockKind,
  size: [number, number, number],
  rot: [number, number, number],
  motion?: BlockMotionDef
): BlockDef {
  const block: BlockDef = {
    pos: [0, 0, 0],
    size: [roundToCentimeters(size[0]), roundToCentimeters(size[1]), roundToCentimeters(size[2])],
    rot: [roundToCentimeters(rot[0]), roundToCentimeters(rot[1]), roundToCentimeters(rot[2])],
    kind,
  };
  if (motion) block.motion = motion;
  return block;
}

function createOscillation(random: RandomSource, offset: [number, number, number], period: number): BlockMotionDef {
  return { offset, period, phaseDeg: roundToCentimeters(pickBetween(random, 0, 360)) };
}

function buildPlatform(random: RandomSource): BlockDef[] {
  const size: [number, number, number] = [11 * pickProportion(random), 1.8, 14 * pickProportion(random)];
  const rot: [number, number, number] = [
    pickBetween(random, 4, 10),
    pickBetween(random, -12, 12),
    pickBetween(random, -8, 8),
  ];
  return [createBlock('normal', size, rot)];
}

function buildTilted(random: RandomSource): BlockDef[] {
  const size: [number, number, number] = [8.5 * pickProportion(random), 1.6, 15 * pickProportion(random)];
  const roll = pickSide(random) * pickBetween(random, 14, 38);
  return [createBlock('angled', size, [14, pickBetween(random, -20, 20), roll])];
}

function buildRamp(random: RandomSource): BlockDef[] {
  const width = pickProportion(random);
  const length = pickProportion(random);
  const descent = createBlock('angled', [9 * width, 1.4, 24 * length], [-28, 0, 0]);
  const climb = createBlock('angled', [9.5 * width, 1.4, 10 * length], [25, 0, 0]);
  // A distância entre os dois blocos escala com o comprimento para a junção não abrir.
  climb.pos = [0, -5.3 * length, -16 * length];
  return [descent, climb];
}

function buildWall(random: RandomSource): BlockDef[] {
  const size: [number, number, number] = [
    2.4 * pickProportion(random),
    10.5 * pickProportion(random),
    16 * pickProportion(random),
  ];
  const rot: [number, number, number] = [4, pickBetween(random, -18, 18), pickSide(random) * 16];
  return [createBlock('wall', size, rot)];
}

function buildFerry(random: RandomSource): BlockDef[] {
  const size: [number, number, number] = [10 * pickProportion(random), 1.6, 12 * pickProportion(random)];
  const rot: [number, number, number] = [8, pickBetween(random, -16, 16), 0];
  return [createBlock('moving', size, rot, createOscillation(random, [12, 0, 0], 5))];
}

function buildPiston(random: RandomSource): BlockDef[] {
  const size: [number, number, number] = [10 * pickProportion(random), 1.8, 13 * pickProportion(random)];
  const rot: [number, number, number] = [14, pickBetween(random, -22, 22), 0];
  return [createBlock('moving', size, rot, createOscillation(random, [0, 7.5, 0], 4.2))];
}

function buildTrain(random: RandomSource): BlockDef[] {
  const size: [number, number, number] = [9 * pickProportion(random), 1.8, 22 * pickProportion(random)];
  return [createBlock('moving', size, [4, 0, 0], createOscillation(random, [0, 2, 18], 4.2))];
}

function buildTurbine(random: RandomSource): BlockDef[] {
  const size: [number, number, number] = [22 * pickProportion(random), 2.2, 12 * pickProportion(random)];
  const spin = pickSide(random) * 26;
  return [createBlock('moving', size, [10, 0, 0], { spinDeg: [0, 0, spin] })];
}

const SHAPE_BUILDERS: Record<ShapeId, (random: RandomSource) => BlockDef[]> = {
  platform: buildPlatform,
  tilted: buildTilted,
  ramp: buildRamp,
  ferry: buildFerry,
  wall: buildWall,
  piston: buildPiston,
  train: buildTrain,
  turbine: buildTurbine,
};

/** Blocos com posição relativa ao primeiro bloco do formato. */
export function buildShape(shape: ShapeId, random: RandomSource): BlockDef[] {
  return SHAPE_BUILDERS[shape](random);
}
