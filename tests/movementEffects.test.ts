import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MovementEffects } from '../src/movementEffects';
import { listMeshes } from './sceneReading';

beforeEach(() => {
  let seed = 1;
  vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
});
afterEach(() => vi.restoreAllMocks());

const origin = new THREE.Vector3(10, 20, 30);
const up = new THREE.Vector3(0, 1, 0);
const CYAN = 0x00f0ff;

function setup() {
  const scene = new THREE.Scene();
  return { scene, effects: new MovementEffects(scene) };
}

function isShown(object: THREE.Object3D): boolean {
  return object.visible && (!object.parent || isShown(object.parent));
}

function findParticleMesh(scene: THREE.Scene): THREE.InstancedMesh {
  const found = listMeshes(scene).filter((m) => (m as THREE.InstancedMesh).isInstancedMesh);
  expect(found.length).toBe(1);
  return found[0] as THREE.InstancedMesh;
}

function listParticles(scene: THREE.Scene) {
  const mesh = findParticleMesh(scene);
  return Array.from({ length: mesh.count }, (_, i) => {
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(i, matrix);
    const color = new THREE.Color();
    mesh.getColorAt(i, color);
    return { offset: new THREE.Vector3().setFromMatrixPosition(matrix).sub(origin), color: color.getHex() };
  });
}

function listRings(scene: THREE.Scene): THREE.Mesh[] {
  return listMeshes(scene).filter((m) => !(m as THREE.InstancedMesh).isInstancedMesh);
}

function ringSize(mesh: THREE.Mesh): number {
  mesh.updateWorldMatrix(true, false);
  return new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()).length();
}

function advance(effects: MovementEffects, seconds: number, step = 0.01): void {
  for (let i = 0; i < Math.round(seconds / step); i++) effects.update(step);
}

describe('task 07 comp. 1: pouso', () => {
  it.each([
    [0, 0],
    [4, 0],
    [4.01, 8],
    [20, 18],
    [50, 18],
  ])('impacto de %f m/s gera %i particulas', (speed, expected) => {
    const { effects } = setup();

    effects.land(origin, up, speed, CYAN);

    expect(effects.activeCount).toBe(expected);
  });

  it('impacto medio gera uma quantidade entre os dois limites', () => {
    const { effects } = setup();

    effects.land(origin, up, 12, CYAN);

    expect(effects.activeCount).toBeGreaterThan(8);
    expect(effects.activeCount).toBeLessThan(18);
  });

  it('espalha no plano da superficie, para os dois lados, na cor dada', () => {
    const { scene, effects } = setup();

    effects.land(origin, new THREE.Vector3(1, 0, 0), 20, CYAN);
    effects.update(0.05);

    const particles = listParticles(scene);
    const outOfPlane = particles.reduce((sum, p) => sum + Math.abs(p.offset.x - 0.06), 0);
    const inPlane = particles.reduce((sum, p) => sum + Math.hypot(p.offset.y, p.offset.z), 0);
    expect(inPlane).toBeGreaterThan(outOfPlane);
    expect(particles.some((p) => p.offset.z > 0.01)).toBe(true);
    expect(particles.some((p) => p.offset.z < -0.01)).toBe(true);
    expect(particles.every((p) => p.color === CYAN)).toBe(true);
  });
});

describe('task 07 comp. 2: slide', () => {
  it.each([30, 144])('a %i fps saem 25 particulas por segundo', (fps) => {
    const { effects } = setup();

    for (let i = 0; i < fps; i++) effects.slide(origin, new THREE.Vector3(10, 0, 0), 1 / fps);

    expect(effects.activeCount).toBeGreaterThanOrEqual(24);
    expect(effects.activeCount).toBeLessThanOrEqual(26);
  });

  it.each([
    [4, false],
    [4.1, true],
  ])('a %f m/s sai particula: %s', (speed, isEmitting) => {
    const { effects } = setup();

    for (let i = 0; i < 30; i++) effects.slide(origin, new THREE.Vector3(0, 0, speed), 1 / 30);

    expect(effects.activeCount > 0).toBe(isEmitting);
  });

  it('a particula vai para tras', () => {
    const { scene, effects } = setup();

    for (let i = 0; i < 9; i++) effects.slide(origin, new THREE.Vector3(10, 0, 0), 1 / 30);
    effects.update(0.05);

    const particles = listParticles(scene);
    expect(particles.length).toBeGreaterThan(0);
    expect(particles.reduce((sum, p) => sum + p.offset.x, 0)).toBeLessThan(0);
  });
});

describe('task 07 comp. 3: explosao', () => {
  it('40 particulas na cor dada, em todas as direcoes', () => {
    const { scene, effects } = setup();

    effects.explode(origin, 0xff00aa);
    effects.update(0.05);

    const particles = listParticles(scene);
    expect(particles.length).toBe(40);
    expect(particles.every((p) => p.color === 0xff00aa)).toBe(true);
    for (const axis of ['x', 'y', 'z'] as const) {
      expect(particles.some((p) => p.offset[axis] > 0.05)).toBe(true);
      expect(particles.some((p) => p.offset[axis] < -0.05)).toBe(true);
    }
  });

  it('o anel cresce e some em 0,5 s', () => {
    const { scene, effects } = setup();
    effects.explode(origin, 0xff00aa);
    advance(effects, 0.1);
    const [ring] = listRings(scene).filter(isShown);
    const early = ringSize(ring);

    advance(effects, 0.3);

    expect(isShown(ring)).toBe(true);
    expect(ringSize(ring)).toBeGreaterThan(early);
    advance(effects, 0.11);
    expect(listRings(scene).filter(isShown)).toEqual([]);
  });
});

describe('task 07 comp. 5: limites', () => {
  it('384 vagas em um InstancedMesh, e o excesso e ignorado sem erro', () => {
    const { scene, effects } = setup();

    for (let i = 0; i < 10; i++) effects.explode(origin, CYAN);
    effects.land(origin, up, 20, CYAN);
    effects.update(0.01);

    expect(effects.activeCount).toBe(384);
    expect(findParticleMesh(scene).instanceMatrix.count).toBe(384);
  });

  it('o anel usa no maximo 4 malhas, reusadas', () => {
    const { scene, effects } = setup();

    for (let i = 0; i < 10; i++) effects.explode(origin, CYAN);
    const first = listRings(scene);
    advance(effects, 3, 0.05);
    effects.explode(origin, CYAN);

    expect(first.length).toBeLessThanOrEqual(4);
    expect(listRings(scene)).toEqual(first);
  });

  it('sem nada ativo nada e desenhado: no inicio, depois do fim e depois de clear', () => {
    const { scene, effects } = setup();
    const shown = () => listMeshes(scene).filter(isShown).length;
    expect(shown()).toBe(0);

    effects.explode(origin, CYAN);
    effects.update(0.01);
    expect(shown()).toBeGreaterThan(0);
    advance(effects, 5, 0.05);
    expect([shown(), effects.activeCount]).toEqual([0, 0]);

    effects.explode(origin, CYAN);
    effects.clear();
    expect([shown(), effects.activeCount]).toEqual([0, 0]);
  });
});
