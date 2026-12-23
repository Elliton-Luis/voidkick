import { pickBetween, roundToCentimeters, takeRandom } from './endlessShapes';
import { createSeededRandom, mixSeed, RandomSource } from './seededRandom';
import { BlockDef, BlockTrait } from './types';

type TraitType = BlockTrait['type'];

const TRAIT_UNLOCK_ROOM: Record<TraitType, number> = { shrink: 3, crumble: 5, blink: 7 };
const FIRST_TRAIT_SHARE = 1 / 6;
const FULL_TRAIT_SHARE = 1 / 3;
const FULL_SHARE_ROOM = 20;
// Separa este sorteio do sorteio dos blocos, que não pode mudar.
const TRAIT_SEED_SALT = 0x7a2175;

function countTraits(roomNumber: number, blockCount: number): number {
  const first = TRAIT_UNLOCK_ROOM.shrink;
  if (roomNumber < first) return 0;
  const progress = Math.min(1, (roomNumber - first) / (FULL_SHARE_ROOM - first));
  const share = FIRST_TRAIT_SHARE + (FULL_TRAIT_SHARE - FIRST_TRAIT_SHARE) * progress;
  return Math.max(1, Math.round(blockCount * share));
}

function createTrait(random: RandomSource, type: TraitType, difficulty: number): BlockTrait {
  const round = roundToCentimeters;
  if (type === 'shrink') {
    return {
      type,
      minScale: round(0.65 - 0.25 * difficulty),
      period: round(5 - 1.5 * difficulty),
      phaseDeg: round(pickBetween(random, 0, 360)),
    };
  }
  if (type === 'crumble') return { type, holdSec: round(1.5 - 0.6 * difficulty), goneSec: 3 };
  const solidSec = round(3 - difficulty);
  const goneSec = round(1.2 + 0.6 * difficulty);
  return { type, solidSec, goneSec, phaseSec: round(pickBetween(random, 0, solidSec + goneSec)) };
}

/** Põe as peças em parte dos blocos da rota. A largada e a chegada ficam sem peça. */
export function assignTraits(
  runSeed: number,
  roomNumber: number,
  difficulty: number,
  route: BlockDef[]
): BlockDef[] {
  const random = createSeededRandom(mixSeed(runSeed ^ TRAIT_SEED_SALT, roomNumber));
  const unlocked = (Object.keys(TRAIT_UNLOCK_ROOM) as TraitType[]).filter(
    (type) => roomNumber >= TRAIT_UNLOCK_ROOM[type]
  );
  const blocks = [...route];
  const freeIndices = route.map((_, index) => index).slice(1, -1);
  for (let left = countTraits(roomNumber, freeIndices.length); left > 0; left--) {
    const index = takeRandom(random, freeIndices);
    const type = unlocked[Math.floor(random() * unlocked.length)];
    blocks[index] = { ...blocks[index], trait: createTrait(random, type, difficulty) };
  }
  return blocks;
}
