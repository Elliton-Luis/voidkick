import * as THREE from 'three';
import { BlockDef } from './types';

export type Axis = 0 | 1 | 2;

const rotationMatrix = new THREE.Matrix4();
const rotationEuler = new THREE.Euler();

/** Meia extensão do bloco no eixo do mundo, no pior instante do giro. */
function measureHalfExtent(block: BlockDef, axis: Axis): number {
  const [pitch, yaw, roll] = (block.rot ?? [0, 0, 0]).map(THREE.MathUtils.degToRad);
  rotationMatrix.makeRotationFromEuler(rotationEuler.set(pitch, yaw, roll, 'YXZ'));
  const elements = rotationMatrix.elements;
  const [alongX, alongY, alongZ] = [elements[axis], elements[axis + 4], elements[axis + 8]];
  const [halfX, halfY, halfZ] = [block.size[0] / 2, block.size[1] / 2, block.size[2] / 2];
  // O giro dos formatos é só em torno do Z local: X e Y do bloco varrem um círculo.
  if (block.motion?.spinDeg) {
    return Math.hypot(alongX, alongY) * Math.hypot(halfX, halfY) + Math.abs(alongZ) * halfZ;
  }
  return Math.abs(alongX) * halfX + Math.abs(alongY) * halfY + Math.abs(alongZ) * halfZ;
}

/** Menor e maior coordenada que os blocos alcançam no eixo, com rotação, oscilação e giro. */
export function measureSpan(blocks: BlockDef[], axis: Axis): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const block of blocks) {
    const reach = measureHalfExtent(block, axis) + Math.abs(block.motion?.offset?.[axis] ?? 0);
    min = Math.min(min, block.pos[axis] - reach);
    max = Math.max(max, block.pos[axis] + reach);
  }
  return { min, max };
}
