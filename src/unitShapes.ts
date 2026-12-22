import * as THREE from 'three';

// Modelos compartilhados: só as cópias entram na cena, e só elas são liberadas.
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_BOX_EDGES = new THREE.EdgesGeometry(UNIT_BOX);

function scalePositions<T extends THREE.BufferGeometry>(
  geometry: T,
  x: number,
  y: number,
  z: number
): T {
  const positions = geometry.getAttribute('position').array;
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] *= x;
    positions[i + 1] *= y;
    positions[i + 2] *= z;
  }
  return geometry;
}

// Sem `clone()`: o construtor da BoxGeometry montaria outra caixa antes de copiar.
export function copyScaledBox(x: number, y: number, z: number): THREE.BufferGeometry {
  return scalePositions(new THREE.BufferGeometry().copy(UNIT_BOX), x, y, z);
}

export function copyScaledBoxEdges(x: number, y: number, z: number): THREE.BufferGeometry {
  return scalePositions(UNIT_BOX_EDGES.clone(), x, y, z);
}
