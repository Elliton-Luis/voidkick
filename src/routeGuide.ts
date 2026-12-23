import { BlockDef } from './types';

export interface RouteArrow {
  position: [number, number, number];
  direction: [number, number, number];
}

const LONG_JUMP_DISTANCE = 45;
const ARROW_FRACTIONS = [0.3, 0.4, 0.5];
const ARROW_HEIGHT = 5;
const CHECKPOINT_FRACTIONS = [1 / 3, 2 / 3];
const CHECKPOINT_HEIGHT = 2.6;

const mainRoute = (blocks: BlockDef[]): BlockDef[] => 
  blocks.filter((block) => !block.isShortcut && block.kind !== 'hazard');

export function computeRouteArrows(blocks: BlockDef[]): RouteArrow[] {
  const route = mainRoute(blocks);
  const arrows: RouteArrow[] = [];
  for (let i = 1; i < route.length; i++) {
    const [fromX, fromY, fromZ] = route[i - 1].pos;
    const [toX, toY, toZ] = route[i].pos;
    const x = toX - fromX;
    const y = toY - fromY;
    const z = toZ - fromZ;
    const distance = Math.hypot(x, y, z);
    if (distance <= LONG_JUMP_DISTANCE) continue;

    for (const fraction of ARROW_FRACTIONS) {
      arrows.push({
        position: [fromX + x * fraction, fromY + y * fraction + ARROW_HEIGHT, fromZ + z * fraction],
        direction: [x / distance, y / distance, z / distance],
      });
    }
  }
  return arrows;
}

function canHoldCheckpoint(block: BlockDef): boolean {
  return !block.motion && block.kind !== 'start' && block.kind !== 'goal' && block.kind !== 'wall';
}

export function computeCheckpoints(blocks: BlockDef[]): [number, number, number][] {
  const route = mainRoute(blocks);
  const free = route
    .map((block, index) => ({ block, index }))
    .filter(({ block }) => canHoldCheckpoint(block));
  const checkpoints: [number, number, number][] = [];

  for (const fraction of CHECKPOINT_FRACTIONS) {
    if (free.length === 0) break;
    const target = (route.length - 1) * fraction;
    let best = 0;
    for (let i = 1; i < free.length; i++) {
      if (Math.abs(free[i].index - target) < Math.abs(free[best].index - target)) best = i;
    }
    const [{ block }] = free.splice(best, 1);
    const [x, y, z] = block.pos;
    checkpoints.push([x, y + block.size[1] / 2 + CHECKPOINT_HEIGHT, z]);
  }
  return checkpoints;
}
