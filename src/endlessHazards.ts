import { RouteGap } from './endlessObjectives';
import { pickBetween, roundToCentimeters, takeRandom } from './endlessShapes';
import { createSeededRandom, mixSeed, RandomSource } from './seededRandom';
import { BlockDef, ObjectiveDef } from './types';

const FIRST_HAZARD_ROOM = 10;
const ROOMS_PER_EXTRA_HAZARD = 5;
const MAX_HAZARDS = 3;
const THICKNESS = 1;
// Separa este sorteio do sorteio dos blocos, que não pode mudar.
const HAZARD_SEED_SALT = 0x4a2a7d;

function countHazards(roomNumber: number): number {
  if (roomNumber < FIRST_HAZARD_ROOM) return 0;
  const extra = Math.floor((roomNumber - FIRST_HAZARD_ROOM) / ROOMS_PER_EXTRA_HAZARD);
  return Math.min(MAX_HAZARDS, 1 + extra);
}

/** Painel no meio do vão, na altura do voo. Sobra ar em volta para o desvio. */
function buildBarrier(random: RandomSource, gap: RouteGap): BlockDef {
  const round = roundToCentimeters;
  return {
    pos: [
      round(gap.x + pickBetween(random, -2, 2)),
      round(gap.y + pickBetween(random, 3, 8)),
      round((gap.nearZ + gap.farZ) / 2),
    ],
    size: [round(pickBetween(random, 9, 14)), round(pickBetween(random, 5, 8)), THICKNESS],
    kind: 'hazard',
  };
}

/**
 * Barreiras só em vãos sem núcleo e sem alvo: assim nunca cobrem a vista de um alvo nem
 * encostam num objetivo. O vão da largada fica livre.
 */
export function placeHazards(
  runSeed: number,
  roomNumber: number,
  gaps: RouteGap[],
  objectives: ObjectiveDef[]
): BlockDef[] {
  const random = createSeededRandom(mixSeed(runSeed ^ HAZARD_SEED_SALT, roomNumber));
  const freeGaps = gaps.slice(1).filter(
    ({ nearZ, farZ }) =>
      !objectives.some(({ kind, pos }) => kind !== 'pad' && pos[2] < nearZ && pos[2] > farZ)
  );
  const count = Math.min(countHazards(roomNumber), freeGaps.length);
  return Array.from({ length: count }, () => buildBarrier(random, takeRandom(random, freeGaps)));
}
