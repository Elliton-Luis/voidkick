import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { disposeGeometries } from '../src/disposeGeometries';
import { LEVELS } from '../src/levels';
import { computeCheckpoints } from '../src/routeGuide';
import { RouteMarkers } from '../src/routeMarkers';
import { listMeshes, watchDisposals } from './sceneReading';

const BLOCKS = LEVELS[0].blocks; // tem 2 marcos e 3 saltos longos
const FAR = new THREE.Vector3(1000, 1000, 1000);
const CHECKPOINTS = computeCheckpoints(BLOCKS).map((p) => new THREE.Vector3(...p));

function findRing(group: THREE.Group, center: THREE.Vector3): THREE.Mesh {
  group.updateMatrixWorld(true);
  const found = listMeshes(group).filter(
    (mesh) => new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()).distanceTo(center) < 0.1,
  );
  expect(found.length).toBe(1);
  return found[0];
}

function readColor(mesh: THREE.Mesh): string {
  const { h } = (mesh.material as THREE.MeshBasicMaterial).color.getHSL({ h: 0, s: 0, l: 0 });
  if (h > 0.46 && h < 0.62) return 'ciano';
  return h > 0.2 && h <= 0.46 ? 'verde' : `matiz ${h}`;
}

function setup(theme: 'dark' | 'light' = 'dark') {
  const markers = new RouteMarkers();
  const group = markers.build(BLOCKS, theme);
  const rings = CHECKPOINTS.map((center) => findRing(group, center));
  const near = (distance: number) => CHECKPOINTS[0].clone().add(new THREE.Vector3(distance, 0, 0));
  return { markers, group, rings, near };
}

describe('task 07 comp. 9: cor do anel', () => {
  it.each(['dark', 'light'] as const)('no tema %s comeca ciano', (theme) => {
    const { markers, rings } = setup(theme);

    markers.update(0.016, FAR);

    expect(rings.map(readColor)).toEqual(['ciano', 'ciano']);
  });

  it.each([
    [4.01, 'ciano'],
    [3.99, 'verde'],
  ])('jogador a %f m deixa o anel %s, sem mudar o outro', (distance, color) => {
    const { markers, rings, near } = setup();

    markers.update(0.016, near(distance));

    expect(rings.map(readColor)).toEqual([color, 'ciano']);
  });

  it('o anel continua verde depois que o jogador se afasta, e reset volta ao ciano', () => {
    const { markers, rings, near } = setup();
    markers.update(0.016, near(1));
    markers.update(0.016, FAR);
    expect(readColor(rings[0])).toBe('verde');

    markers.reset();
    markers.update(0.016, FAR);

    expect(rings.map(readColor)).toEqual(['ciano', 'ciano']);
  });
});

describe('task 07 comp. 10: malhas', () => {
  it('as 9 setas da fase ficam em 1 malha, alem dos 2 aneis, todas translucidas', () => {
    const { group } = setup();

    const meshes = listMeshes(group);

    expect(meshes.length).toBe(3);
    expect(meshes.every((mesh) => (mesh.material as THREE.Material).transparent)).toBe(true);
  });

  it('disposeGeometries na troca de fase libera as setas e os aneis, e nenhum material', () => {
    const { group } = setup();
    const meshes = listMeshes(group);
    const geometries = watchDisposals(meshes.map((mesh) => mesh.geometry));
    const materials = watchDisposals(meshes.map((mesh) => mesh.material as THREE.Material));
    const levelGroup = new THREE.Group().add(group); // como o jogo monta a fase

    disposeGeometries(levelGroup);

    expect([...geometries.values()].every((count) => count === 1)).toBe(true);
    expect([...materials.values()].every((count) => count === 0)).toBe(true);
  });
});
