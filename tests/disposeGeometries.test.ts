import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { disposeGeometries } from '../src/disposeGeometries';
import { watchDisposals } from './sceneReading';

describe('task 01 comp. 13: disposeGeometries', () => {
  it('libera cada geometria da arvore uma vez e nenhum material', () => {
    const shared = new THREE.BoxGeometry();
    const nested = new THREE.SphereGeometry();
    const lines = new THREE.BufferGeometry();
    const meshMaterial = new THREE.MeshBasicMaterial();
    const lineMaterial = new THREE.LineBasicMaterial();
    const root = new THREE.Group();
    const parent = new THREE.Mesh(shared, meshMaterial);
    const child = new THREE.Group();
    child.add(new THREE.Mesh(nested, meshMaterial), new THREE.Line(lines, lineMaterial));
    parent.add(child);
    root.add(parent, new THREE.Mesh(shared, meshMaterial));
    const geometries = watchDisposals([shared, nested, lines]);
    const materials = watchDisposals([meshMaterial, lineMaterial]);

    disposeGeometries(root);

    expect([...geometries.values()]).toEqual([1, 1, 1]);
    expect([...materials.values()]).toEqual([0, 0]);
  });
});
