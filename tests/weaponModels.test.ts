import { describe, expect, it } from 'vitest';
import { buildWeaponMesh } from '../src/weaponModels';
import { countTrianglesByColor, listMeshes, readBox } from './sceneReading';

// valores medidos no codigo anterior a task
const BEFORE = [
  {
    id: 'sniper' as const,
    box: [-0.049, -0.19558, -0.8025, 0.049, 0.183, 0.499],
    triangles: { 'Standard:161c2b': 72, 'Standard:4b5978': 108, 'Standard:b7c6e4': 60, 'Standard:0f131f': 36, 'Standard:d946ef': 84, 'Basic:ffffff': 12 },
  },
  {
    id: 'revolver' as const,
    box: [-0.058024, -0.233492, -0.435, 0.058024, 0.12, 0.230086],
    triangles: { 'Standard:161c2b': 36, 'Standard:4b5978': 84, 'Standard:b7c6e4': 72, 'Standard:0f131f': 44, 'Standard:ff3355': 48, 'Basic:ffffff': 12 },
  },
  {
    id: 'shotgun' as const,
    box: [-0.062, -0.206899, -0.634, 0.062, 0.1, 0.458],
    triangles: { 'Standard:161c2b': 48, 'Standard:4b5978': 56, 'Standard:ff8c24': 72, 'Basic:ffffff': 24, 'Standard:0f131f': 24, 'Standard:b7c6e4': 64 },
  },
  {
    id: 'pistol' as const,
    box: [-0.0405, -0.215679, -0.21, 0.0405, 0.113, 0.153505],
    triangles: { 'Standard:b7c6e4': 12, 'Standard:4b5978': 36, 'Standard:39e58c': 92, 'Basic:ffffff': 12, 'Standard:161c2b': 24, 'Standard:0f131f': 12 },
  },
  {
    id: 'smg' as const,
    box: [-0.053, -0.25088, -0.44, 0.053, 0.144, 0.386],
    triangles: { 'Standard:161c2b': 24, 'Standard:b7c6e4': 12, 'Standard:4b5978': 80, 'Standard:26d9ff': 48, 'Basic:ffffff': 24, 'Standard:0f131f': 24 },
  },
];

describe.each(BEFORE)('task 01 comp. 4: arma $id', ({ id, box, triangles }) => {
  it('tem no maximo 6 Mesh, um por material', () => {
    const meshes = listMeshes(buildWeaponMesh(id));

    expect(meshes.length).toBeLessThanOrEqual(6);
    expect(new Set(meshes.map((m) => m.material)).size).toBe(meshes.length);
  });

  it('devolve Group novo que compartilha geometrias e materiais', () => {
    const first = buildWeaponMesh(id);
    const second = buildWeaponMesh(id);

    const firstMeshes = listMeshes(first);
    const secondMeshes = listMeshes(second);

    expect(second).not.toBe(first);
    expect(secondMeshes.length).toBe(firstMeshes.length);
    secondMeshes.forEach((mesh, i) => {
      expect(mesh).not.toBe(firstMeshes[i]);
      expect(mesh.geometry).toBe(firstMeshes[i].geometry);
      expect(mesh.material).toBe(firstMeshes[i].material);
    });
  });

  it('mantem a caixa e os triangulos de cada cor', () => {
    const weapon = buildWeaponMesh(id);

    readBox(weapon).forEach((value, i) => expect(Math.abs(value - box[i])).toBeLessThanOrEqual(1e-5));
    expect(countTrianglesByColor(listMeshes(weapon))).toEqual(triangles);
  });
});
