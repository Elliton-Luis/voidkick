import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildCyberRobotAvatar, CyberRobotRig } from '../src/robotAvatar';
import { countTrianglesByColor, listMeshes, readBox, watchDisposals } from './sceneReading';

const COLOR = '#26d9ff';

function listBodyMeshes(rig: CyberRobotRig): THREE.Mesh[] {
  const weaponParts = new Set(Object.values(rig.weaponMeshes).flatMap((w) => listMeshes(w)));
  return listMeshes(rig.root).filter((m) => !weaponParts.has(m));
}

function listJoints(rig: CyberRobotRig): THREE.Mesh[][] {
  const limbs = [rig.headGroup, rig.leftArm, rig.rightArm, rig.leftLeg, rig.rightLeg];
  const body = listBodyMeshes(rig);
  const inLimbs = limbs.map((limb) => listMeshes(limb).filter((m) => body.includes(m)));
  const taken = new Set([...inLimbs.flat(), ...rig.thrusterFlames]);
  return [body.filter((m) => !taken.has(m)), ...inLimbs];
}

describe('task 01 comp. 5: robo', () => {
  it('tem no maximo 30 Mesh sem as armas', () => {
    const rig = buildCyberRobotAvatar(COLOR);

    expect(listBodyMeshes(rig).length).toBeLessThanOrEqual(30);
  });

  it('junta as pecas de cada articulacao por material', () => {
    const rig = buildCyberRobotAvatar(COLOR);

    for (const meshes of listJoints(rig)) {
      expect(new Set(meshes.map((m) => m.material)).size).toBe(meshes.length);
    }
  });

  it('mantem os triangulos de cada cor em cada articulacao', () => {
    const rig = buildCyberRobotAvatar(COLOR);
    const leg = { 'Standard:151b2b': 24, 'Standard:b8c7e6': 12, 'Standard:26d9ff': 24, 'Standard:3b4866': 12 };
    const rightArm = { 'Standard:b8c7e6': 12, 'Standard:26d9ff': 12, 'Standard:151b2b': 12, 'Standard:3b4866': 12 };

    const totals = listJoints(rig).map((meshes) => countTrianglesByColor(meshes));

    expect(totals).toEqual([
      { 'Standard:151b2b': 72, 'Standard:b8c7e6': 12, 'Standard:3b4866': 24, 'Standard:26d9ff': 24, 'Basic:ffffff': 12, 'Standard:0d111c': 24 },
      { 'Standard:151b2b': 12, 'Standard:b8c7e6': 36, 'Standard:3b4866': 12, 'Standard:26d9ff': 36, 'Basic:ffffff': 12 },
      { 'Standard:b8c7e6': 12, 'Standard:26d9ff': 36, 'Standard:151b2b': 12, 'Standard:3b4866': 12 },
      rightArm,
      leg,
      leg,
    ]);
  });

  it('mantem a caixa do corpo', () => {
    const rig = buildCyberRobotAvatar(COLOR);
    Object.values(rig.weaponMeshes).forEach((w) => w.removeFromParent());

    const actual = readBox(rig.root);

    const before = [-0.472868, -1.0075, -0.352417, 0.472868, 0.928022, 0.338546];
    actual.forEach((value, i) => expect(Math.abs(value - before[i])).toBeLessThanOrEqual(1e-5));
  });

  it('mantem as duas chamas como Mesh separados e animados', () => {
    const rig = buildCyberRobotAvatar(COLOR);
    const meshes = listMeshes(rig.root);

    rig.animate(0.1, new THREE.Vector3(0, 0, 0), false, 0);

    expect(rig.thrusterFlames.length).toBe(2);
    expect(rig.thrusterFlames[0]).not.toBe(rig.thrusterFlames[1]);
    rig.thrusterFlames.forEach((flame) => {
      expect(meshes).toContain(flame);
      expect(flame.scale.y).toBeGreaterThanOrEqual(0.3);
      expect(flame.scale.y).toBeLessThanOrEqual(0.45);
    });
    expect(rig.thrusterFlames.map((f) => f.position.x)).toEqual([-0.11, 0.11]);
  });

  it('animate gira cabeca, braco e pernas como antes', () => {
    const rig = buildCyberRobotAvatar(COLOR);
    const smooth = 1 - Math.exp(-1.4);

    rig.animate(0.1, new THREE.Vector3(0, 0, 0), true, 0.5);

    expect(rig.headGroup.rotation.x).toBeCloseTo(0.425 * smooth, 10);
    expect(rig.rightArm.rotation.x).toBeCloseTo(0.375 * smooth, 10);
    expect(rig.leftArm.rotation.x).toBeCloseTo(0.55 * smooth, 10);
    expect(rig.leftLeg.rotation.x).toBeCloseTo(-0.95 * smooth, 10);
    expect(rig.rightLeg.rotation.x).toBeCloseTo(0.45 * smooth, 10);
    expect(rig.bodyPivot.position.y).toBeCloseTo(-0.34 * smooth, 10);
  });

  it('setWeapon mostra so a arma pedida', () => {
    const rig = buildCyberRobotAvatar(COLOR);

    rig.setWeapon('smg');

    const visible = Object.entries(rig.weaponMeshes).filter(([, w]) => w.visible).map(([id]) => id);
    expect(visible).toEqual(['smg']);
  });
});

describe('task 01 comp. 6: CyberRobotRig.dispose', () => {
  it('libera as geometrias e os materiais do robo e poupa os das armas', () => {
    const rig = buildCyberRobotAvatar(COLOR);
    const weaponParts = Object.values(rig.weaponMeshes).flatMap((w) => listMeshes(w));
    const own = listBodyMeshes(rig);
    const ownResources = watchDisposals(own.flatMap((m) => [m.geometry, m.material as THREE.Material]));
    const weaponResources = watchDisposals(weaponParts.flatMap((m) => [m.geometry, m.material as THREE.Material]));

    rig.dispose();

    expect([...ownResources.values()].filter((count) => count === 0)).toEqual([]);
    expect([...weaponResources.values()].filter((count) => count > 0)).toEqual([]);
  });
});
