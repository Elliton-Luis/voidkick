import { BlockDef, ObjectiveDef } from '../src/types';

export const CORE_ABOVE_ISLAND = 1.8;

/** Ilha da task 24: bloco comum, parado, reto e fora da rota. */
export const isIsland = (block: BlockDef): boolean =>
  Boolean(block.isShortcut) && (block.kind ?? 'normal') === 'normal' &&
  !block.motion && !block.trait && (block.rot ?? [0, 0, 0]).every((angle) => angle === 0);

/** A ilha com o núcleo 1,8 m acima do centro do topo dela. */
export const islandUnder = (blocks: BlockDef[], core: ObjectiveDef): BlockDef | undefined =>
  blocks.find(
    (b) =>
      isIsland(b) &&
      Math.abs(b.pos[0] - core.pos[0]) <= 0.05 &&
      Math.abs(b.pos[2] - core.pos[2]) <= 0.05 &&
      Math.abs(core.pos[1] - (b.pos[1] + b.size[1] / 2) - CORE_ABOVE_ISLAND) <= 0.05,
  );
