import * as THREE from 'three';

export function listMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });
  return meshes;
}

export function countTrianglesByColor(meshes: THREE.Mesh[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const mesh of meshes) {
    const { geometry } = mesh;
    const material = mesh.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
    const kind = (material as THREE.MeshStandardMaterial).isMeshStandardMaterial ? 'Standard' : 'Basic';
    const key = `${kind}:${material.color.getHexString()}`;
    const corners = geometry.index ? geometry.index.count : geometry.attributes.position.count;
    totals[key] = (totals[key] ?? 0) + corners / 3;
  }
  return totals;
}

export function readBox(object: THREE.Object3D): number[] {
  const bounds = new THREE.Box3().setFromObject(object);
  return [...bounds.min.toArray(), ...bounds.max.toArray()];
}

export function watchDisposals(resources: Iterable<THREE.BufferGeometry | THREE.Material | THREE.Texture>) {
  const counts = new Map<object, number>();
  for (const resource of resources) {
    if (counts.has(resource)) continue;
    counts.set(resource, 0);
    (resource as THREE.Material).addEventListener('dispose', () => counts.set(resource, counts.get(resource)! + 1));
  }
  return counts;
}
