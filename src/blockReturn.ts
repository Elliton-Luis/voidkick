import * as THREE from 'three';
import { testSphereOBB } from './physics';
import { OBBBlock } from './types';

const sphere = new THREE.Vector3();
const normal = new THREE.Vector3();
const exit = new THREE.Vector3();
const lowest = new THREE.Vector3();
const highest = new THREE.Vector3();

/**
 * Tira o corpo inteiro de um bloco que voltou, pela face mais próxima. A colisão comum empurra
 * cada esfera para um lado e pode deixar o jogador preso. Devolve a normal da face, ou `null`.
 */
export function pushBodyOutOfBlock(
  position: THREE.Vector3,
  sphereOffsets: number[],
  radius: number,
  block: OBBBlock
): THREE.Vector3 | null {
  let isInside = false;
  lowest.setScalar(Infinity);
  highest.setScalar(-Infinity);
  for (const offset of sphereOffsets) {
    sphere.set(position.x, position.y + offset, position.z);
    const penetration = testSphereOBB(sphere, radius, 0, block, normal);
    if (penetration !== null && penetration > 0) isInside = true;
    sphere.sub(block.pos).applyQuaternion(block.invQuat);
    lowest.min(sphere);
    highest.max(sphere);
  }
  if (!isInside) return null;

  let distance = Infinity;
  for (let axis = 0; axis < 3; axis++) {
    const reach = block.halfSize.getComponent(axis) + radius;
    const forward = reach - lowest.getComponent(axis);
    const backward = reach + highest.getComponent(axis);
    if (Math.min(forward, backward) >= distance) continue;
    distance = Math.min(forward, backward);
    exit.set(0, 0, 0).setComponent(axis, forward <= backward ? 1 : -1);
  }
  exit.applyQuaternion(block.quat);
  position.addScaledVector(exit, distance);
  return exit;
}
