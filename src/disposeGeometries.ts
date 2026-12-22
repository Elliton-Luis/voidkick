import * as THREE from 'three';

/** Libera as geometrias da árvore. Os materiais ficam: liberar apaga o shader compilado. */
export function disposeGeometries(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  // Sprite fica fora: a geometria dele é única e compartilhada dentro do Three.
  root.traverse((node) => {
    if (node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points) {
      geometries.add(node.geometry);
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
}
