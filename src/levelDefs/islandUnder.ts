import { roundToCentimeters } from '../endlessShapes';
import { BlockDef, ObjectiveDef } from '../types';

const ISLAND_WIDTH = 9;
const ISLAND_THICKNESS = 1.2;
const CORE_HEIGHT_ABOVE_ISLAND = 1.8;

function islandUnder(core: ObjectiveDef, width: number): BlockDef {
  const [x, y, z] = core.pos;
  return {
    pos: [
      roundToCentimeters(x),
      roundToCentimeters(y - CORE_HEIGHT_ABOVE_ISLAND - ISLAND_THICKNESS / 2),
      roundToCentimeters(z),
    ],
    size: [width, ISLAND_THICKNESS, width],
    kind: 'normal',
    isShortcut: true,
  };
}

/**
 * Uma ilha sob cada núcleo, antes da chegada: os índices dos marcos não mudam.
 * Grava no núcleo o `blockIndex` da ilha dele.
 */
export function addIslands(
  blocks: BlockDef[],
  objectives: ObjectiveDef[],
  width = ISLAND_WIDTH
): BlockDef[] {
  const cores = objectives.filter((objective) => objective.kind === 'core');
  const islands = cores.map((core, index) => {
    core.blockIndex = blocks.length - 1 + index;
    return islandUnder(core, width);
  });
  return [...blocks.slice(0, -1), ...islands, ...blocks.slice(-1)];
}
