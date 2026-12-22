import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { mergeChildMeshesByMaterial } from '../src/mergeMeshes';
import { readBox, watchDisposals } from './sceneReading';

const red = new THREE.MeshBasicMaterial({ color: 0xff0000 });
const blue = new THREE.MeshBasicMaterial({ color: 0x0000ff });

function makeBox(material: THREE.Material, x: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), material);
  mesh.position.set(x, 1, -1);
  mesh.rotation.set(0.3, 0.2, 0.1);
  mesh.scale.set(2, 1, 0.5);
  return mesh;
}

describe('task 01: mergeChildMeshesByMaterial', () => {
  it('comp. 1-2: junta um Mesh por material, na ordem da primeira aparicao e com a mesma instancia', () => {
    const group = new THREE.Group();
    group.add(makeBox(blue, 0), makeBox(red, 4), makeBox(blue, 8));

    mergeChildMeshesByMaterial(group);

    const materials = group.children.map((c) => (c as THREE.Mesh).material);
    expect(materials.length).toBe(2);
    expect(materials[0]).toBe(blue);
    expect(materials[1]).toBe(red);
  });

  it('comp. 1: aplica posicao, rotacao e escala de cada peca aos vertices', () => {
    const group = new THREE.Group();
    const pieces = [makeBox(red, 0), makeBox(red, 8)];
    const expected: number[] = [];
    for (const piece of pieces) {
      piece.updateMatrix();
      const moved = piece.geometry.clone().applyMatrix4(piece.matrix).toNonIndexed();
      expected.push(...(moved.attributes.position.array as Float32Array));
    }
    group.add(...pieces);

    mergeChildMeshesByMaterial(group);

    const merged = group.children[0] as THREE.Mesh;
    merged.updateMatrix();
    const flat = merged.geometry.clone().applyMatrix4(merged.matrix).toNonIndexed();
    const actual = Array.from(flat.attributes.position.array);
    expect(actual.length).toBe(expected.length);
    actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 5));
  });

  it('comp. 1: nao mexe em filho que nao e Mesh nem em Mesh com filhos', () => {
    const group = new THREE.Group();
    const line = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial());
    const subgroup = new THREE.Group();
    subgroup.add(makeBox(red, 0));
    const parentMesh = makeBox(red, 2);
    parentMesh.add(makeBox(red, 3));
    group.add(line, subgroup, parentMesh, makeBox(red, 5), makeBox(red, 7));
    const before = readBox(group);

    mergeChildMeshesByMaterial(group);

    expect(group.children).toContain(line);
    expect(group.children).toContain(subgroup);
    expect(group.children).toContain(parentMesh);
    expect(subgroup.children.length).toBe(1);
    expect(parentMesh.children.length).toBe(1);
    expect(parentMesh.position.x).toBe(2);
    expect(group.children.length).toBe(4);
    readBox(group).forEach((value, i) => expect(value).toBeCloseTo(before[i], 5));
  });

  it('comp. 3: libera cada geometria de origem uma vez e nao libera material', () => {
    const group = new THREE.Group();
    const pieces = [makeBox(red, 0), makeBox(red, 4), makeBox(blue, 8)];
    group.add(...pieces);
    const geometries = watchDisposals(pieces.map((p) => p.geometry));
    const materials = watchDisposals([red, blue]);

    mergeChildMeshesByMaterial(group);

    expect([...geometries.values()]).toEqual([1, 1, 1]);
    expect([...materials.values()]).toEqual([0, 0]);
  });

  it('comp. 3: aceita grupo vazio', () => {
    const group = new THREE.Group();

    mergeChildMeshesByMaterial(group);

    expect(group.children).toEqual([]);
  });
});
