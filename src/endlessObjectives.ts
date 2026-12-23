import { measureSpan, Axis } from './endlessExtents';
import { pickBetween, takeRandom } from './endlessShapes';
import { CORE_PICKUP_RADIUS, TARGET_MAX_DISTANCE } from './objectiveRun';
import { createSeededRandom, mixSeed, RandomSource } from './seededRandom';
import { BlockDef, ObjectiveDef, ObjectiveKind } from './types';

/** Faixa livre em Z entre dois grupos seguidos da rota, com nearZ > farZ. */
export interface RouteGap {
  nearZ: number;
  farZ: number;
  x: number;
  y: number;
  /** Olho do jogador na borda do bloco anterior. */
  exit?: { x: number; y: number };
}

type AirObjectiveKind = Exclude<ObjectiveKind, 'pad'>;

interface Placement {
  side: [number, number];
  height: [number, number];
}

/** Primeira sala de cada quantidade de objetivos, da maior para a menor. */
const OBJECTIVE_COUNTS = [
  { fromRoom: 20, count: 5 },
  { fromRoom: 12, count: 4 },
  { fromRoom: 7, count: 3 },
  { fromRoom: 3, count: 2 },
  { fromRoom: 1, count: 1 },
];
const FIRST_SWAY_ROOM = 8;
const TARGET_SWAY = { distance: 4, period: 3.5 };
const EYE_ABOVE_BLOCK = 2;
const REACH_SLACK = 1;
// A largada e a altura do portal, como em `endlessRoom`.
const FLIGHT_START = [0, 2.1, 4];
const PORTAL_ABOVE_GOAL = 3.4;
const CLEAR_OF_PICKUP = 0.5;
const MIN_MOVED_SIDE = 6;
// Separa este sorteio do sorteio dos blocos, que não pode mudar.
const OBJECTIVE_SEED_SALT = 0x0b1ec7;
const PLACEMENT: Record<AirObjectiveKind, Placement> = {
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
    const last = previous[previous.length - 1];
    return {
      nearZ: measureSpan(previous, 2).min,
      farZ: measureSpan(next, 2).max,
      x: (findCenter(previous, 0) + findCenter(next, 0)) / 2,
      y: (findCenter(previous, 1) + findCenter(next, 1)) / 2,
      exit: { x: last.pos[0], y: last.pos[1] + EYE_ABOVE_BLOCK },
    };
  });
}

/** Tipos misturados: a sala só repete um tipo depois de usar os três. */
function pickKinds(random: RandomSource, roomNumber: number): ObjectiveKind[] {
  const { count } = OBJECTIVE_COUNTS.find(({ fromRoom }) => roomNumber >= fromRoom)!;
  const remaining: ObjectiveKind[] = ['core', 'target', 'pad'];
  const order = [0, 1, 2].map(() => takeRandom(random, remaining));
  return Array.from({ length: count }, (_, i) => order[i % order.length]);
}

/** Aproxima o alvo da borda anterior até o tiro alcançar, mesmo na ponta do vaivém. */
function keepWithinReach(objective: ObjectiveDef, gap: RouteGap): void {
  const exit = gap.exit ?? gap;
  const [x, y, z] = objective.pos;
  const reach = TARGET_MAX_DISTANCE - REACH_SLACK;
  const lateralBudget = Math.sqrt(reach ** 2 - (gap.nearZ - z) ** 2);
  const lateral = Math.hypot(x - exit.x, y - exit.y);
  const scale = Math.min(1, (lateralBudget - (objective.sway?.distance ?? 0)) / lateral);
  objective.pos = [exit.x + (x - exit.x) * scale, exit.y + (y - exit.y) * scale, z];
}

/** Se o voo reto da largada à chegada pega o núcleo, passa o núcleo para o lado longe da reta. */
function moveOffStraightFlight(core: ObjectiveDef, gap: RouteGap, blocks: BlockDef[]): void {
  const goal = blocks[blocks.length - 1];
  if (!goal) return;
  const [x, y, z] = core.pos;
  const [startX, startY, startZ] = FLIGHT_START;
  const flown = (startZ - z) / (startZ - goal.pos[2]);
  const lineX = startX + (goal.pos[0] - startX) * flown;
  const lineY = startY + (goal.pos[1] + PORTAL_ABOVE_GOAL - startY) * flown;
  if (Math.hypot(x - lineX, y - lineY) > CORE_PICKUP_RADIUS + CLEAR_OF_PICKUP) return;
  const side = Math.max(Math.abs(x - gap.x), MIN_MOVED_SIDE);
  core.pos = [gap.x + (gap.x >= lineX ? side : -side), y, z];
}

function placeInGap(
  random: RandomSource,
  kind: AirObjectiveKind,
  gap: RouteGap,
  roomNumber: number,
  blocks: BlockDef[]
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
  if (kind === 'core') {
    moveOffStraightFlight(objective, gap, blocks);
    return objective;
  }
  if (roomNumber >= FIRST_SWAY_ROOM) objective.sway = { ...TARGET_SWAY };
  keepWithinReach(objective, gap);
  return objective;
}

/** `blocks` é a lista da fase; a largada é o primeiro e a chegada é o último. */
export function placeObjectives(
  runSeed: number,
  roomNumber: number,
  gaps: RouteGap[],
  blocks: BlockDef[] = []
): ObjectiveDef[] {
  const random = createSeededRandom(mixSeed(runSeed ^ OBJECTIVE_SEED_SALT, roomNumber));
  const freeGaps = gaps.slice(1, -1);
  const padIndices = blocks
    .map((_, index) => index)
    .slice(1, -1)
    .filter((index) => blocks[index].trait?.type !== 'blink' && blocks[index].kind !== 'hazard');
  const objectives: ObjectiveDef[] = [];
  for (const kind of pickKinds(random, roomNumber)) {
    if (kind === 'pad') {
      if (padIndices.length === 0) continue;
      const blockIndex = takeRandom(random, padIndices);
      objectives.push({ kind, pos: [...blocks[blockIndex].pos], blockIndex });
    } else if (freeGaps.length > 0) {
      objectives.push(placeInGap(random, kind, takeRandom(random, freeGaps), roomNumber, blocks));
    }
  }
  return objectives;
}
