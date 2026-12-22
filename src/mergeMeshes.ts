import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type PartMesh = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;

function bakeGeometries(meshes: PartMesh[]): THREE.BufferGeometry[] {
  const mustUnindex = meshes.some((mesh) => !mesh.geometry.index);
  return meshes.map((mesh) => {
    const source = mesh.geometry;
    const copy = mustUnindex && source.index ? source.toNonIndexed() : source.clone();
    mesh.updateMatrix();
    return copy.applyMatrix4(mesh.matrix);
  });
}

function mergeParts(meshes: PartMesh[]): THREE.BufferGeometry {
  const baked = bakeGeometries(meshes);
  const merged = mergeGeometries(baked);
  if (!merged) throw new Error('Geometrias incompatíveis para juntar.');
  baked.forEach((geometry) => geometry.dispose());
  return merged;
}

/** Junta as peças diretas do grupo em um Mesh por material, na ordem em que cada material aparece. */
export function mergeChildMeshesByMaterial(group: THREE.Group): void {
  const partsByMaterial = new Map<THREE.Material, PartMesh[]>();
  for (const child of group.children) {
    if (!(child instanceof THREE.Mesh) || child.children.length > 0) continue;
    const mesh = child as PartMesh;
    const parts = partsByMaterial.get(mesh.material);
    if (parts) parts.push(mesh);
    else partsByMaterial.set(mesh.material, [mesh]);
  }

  const sourceGeometries = new Set<THREE.BufferGeometry>();
  partsByMaterial.forEach((parts, material) => {
    const merged = new THREE.Mesh(mergeParts(parts), material);
    parts.forEach((part) => sourceGeometries.add(part.geometry));
    group.remove(...parts);
    group.add(merged);
  });
  sourceGeometries.forEach((geometry) => geometry.dispose());
}
