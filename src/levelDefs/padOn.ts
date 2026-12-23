import { BlockDef, ObjectiveDef } from '../types';

export function padOn(blocks: BlockDef[], blockIndex: number): ObjectiveDef {
  return { kind: 'pad', pos: blocks[blockIndex].pos, blockIndex };
}
