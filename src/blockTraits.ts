import { BlockTrait, OBBBlock } from './types';

export const WARNING_SEC = 0.6;

type BlinkTrait = Extract<BlockTrait, { type: 'blink' }>;

/** Segundos desde o começo do ciclo sólido e ausente. */
function measureBlinkTime(trait: BlinkTrait, stageTime: number): number {
  const cycle = trait.solidSec + trait.goneSec;
  return (((stageTime + (trait.phaseSec ?? 0)) % cycle) + cycle) % cycle;
}

function resizeBlock(block: OBBBlock, scale: number): void {
  block.scale = scale;
  block.size.set(block.baseSize.x * scale, block.baseSize.y, block.baseSize.z * scale);
  block.halfSize.copy(block.size).multiplyScalar(0.5);
  block.boundingRadius = block.halfSize.length();
}

function updateCrumble(block: OBBBlock, holdSec: number, goneSec: number, stageTime: number): void {
  const elapsed = block.touchedAt === null ? 0 : stageTime - block.touchedAt;
  if (elapsed >= holdSec + goneSec) block.touchedAt = null;
  block.isSolid = block.touchedAt === null || elapsed < holdSec;
}

/** Aplica o estado de cada `trait` no instante pedido. Bloco sem `trait` não muda. */
export function updateBlockTraits(blocks: OBBBlock[], stageTime: number): void {
  for (const block of blocks) {
    const trait = block.trait;
    if (!trait) continue;
    if (trait.type === 'blink') {
      block.isSolid = measureBlinkTime(trait, stageTime) < trait.solidSec;
    } else if (trait.type === 'shrink') {
      const phase = ((trait.phaseDeg ?? 0) * Math.PI) / 180;
      const angle = (stageTime / trait.period) * Math.PI * 2 + phase;
      const openness = (1 + Math.cos(angle)) / 2;
      resizeBlock(block, trait.minScale + (1 - trait.minScale) * openness);
    } else {
      updateCrumble(block, trait.holdSec, trait.goneSec, stageTime);
    }
  }
}

export function touchBlock(block: OBBBlock, stageTime: number): void {
  if (block.trait?.type === 'crumble' && block.touchedAt === null) block.touchedAt = stageTime;
}

export function resetBlockTraits(blocks: OBBBlock[]): void {
  for (const block of blocks) block.touchedAt = null;
  updateBlockTraits(blocks, 0);
}

/** Segundos de sólido que restam ao `blink` ou ao `crumble` já tocado; 0 nos demais. */
export function measureSolidTimeLeft(block: OBBBlock, stageTime: number): number {
  const trait = block.trait;
  if (trait?.type === 'blink') return trait.solidSec - measureBlinkTime(trait, stageTime);
  if (trait?.type === 'crumble' && block.touchedAt !== null) {
    return trait.holdSec - (stageTime - block.touchedAt);
  }
  return 0;
}

export function isBlockWarning(block: OBBBlock, stageTime: number): boolean {
  const remaining = measureSolidTimeLeft(block, stageTime);
  return remaining > 0 && remaining < WARNING_SEC;
}
