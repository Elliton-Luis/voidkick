import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShotEffects } from '../src/shotEffects';
import { listMeshes } from './sceneReading';

afterEach(() => vi.restoreAllMocks());

function setup() {
  const scene = new THREE.Scene();
  return { scene, effects: new ShotEffects(scene) };
}

const origin = new THREE.Vector3(0, 0, 0);
const far = new THREE.Vector3(3, 4, 12); // distancia 13
const up = new THREE.Vector3(0, 1, 0);

function isShown(object: THREE.Object3D): boolean {
  return object.visible && (!object.parent || isShown(object.parent));
}

function listTracers(scene: THREE.Scene): THREE.Mesh[] {
  return listMeshes(scene).filter((m) => !(m as THREE.InstancedMesh).isInstancedMesh && isShown(m));
}

function readWorldSize(mesh: THREE.Mesh): number[] {
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!.getSize(new THREE.Vector3()).multiply(mesh.scale).toArray();
}

function readTracer(mesh: THREE.Mesh) {
  const material = mesh.material as THREE.MeshBasicMaterial;
  return { color: material.color.getHex(), opacity: material.opacity, transparent: material.transparent };
}

function findSparkMesh(scene: THREE.Scene): THREE.InstancedMesh {
  const found = listMeshes(scene).filter((m) => (m as THREE.InstancedMesh).isInstancedMesh);
  expect(found.length).toBe(1);
  return found[0] as THREE.InstancedMesh;
}

function listLiveSparks(scene: THREE.Scene) {
  const mesh = findSparkMesh(scene);
  const sparks = [];
  for (let i = 0; i < mesh.count; i++) {
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(i, matrix);
    const position = new THREE.Vector3();
    const rotation = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    matrix.decompose(position, rotation, scale);
    if (Math.abs(scale.x) < 1e-6) continue;
    const color = new THREE.Color();
    mesh.getColorAt(i, color);
    sparks.push({ position, rotation, scale, color: color.getHex() });
  }
  return sparks;
}

describe('task 02: rastros', () => {
  it.each([
    ['sniper', 0.11],
    ['revolver', 0.06],
    ['shotgun', 0.028],
    ['pistol', 0.034],
    ['smg', 0.034],
  ] as const)('comp. 1: rastro da arma %s tem espessura %f, cor, opacidade, meio e direcao', (weapon, thickness) => {
    const { scene, effects } = setup();

    effects.spawnTracer(origin, far, 0xff3355, 0.2, weapon);

    const [tracer] = listTracers(scene);
    readWorldSize(tracer).forEach((v, i) => expect(v).toBeCloseTo([thickness, thickness, 13][i], 5));
    expect(readTracer(tracer)).toEqual({ color: 0xff3355, opacity: 0.94, transparent: true });
    expect(tracer.position.toArray()).toEqual([1.5, 2, 6]);
    const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(tracer.quaternion);
    expect(Math.abs(axis.dot(far.clone().normalize()))).toBeCloseTo(1, 6);
    expect(effects.activeTracerCount).toBe(1);
  });

  it.each([
    [0.19, 0],
    [0.2, 1],
  ])('comp. 1: distancia %f cria %i rastro', (distance, expected) => {
    const { scene, effects } = setup();

    effects.spawnTracer(origin, new THREE.Vector3(0, 0, distance), 0xffffff, 0.2, 'pistol');

    expect(effects.activeTracerCount).toBe(expected);
    expect(listTracers(scene).length).toBe(expected);
  });

  it('comp. 1: rastro encolhe em X e Y, perde opacidade e termina na duracao', () => {
    const { scene, effects } = setup();
    effects.spawnTracer(origin, far, 0xffffff, 0.1, 'sniper');

    effects.update(0.025);
    const [tracer] = listTracers(scene);

    readWorldSize(tracer).forEach((v, i) => expect(v).toBeCloseTo([0.11 * 0.75, 0.11 * 0.75, 13][i], 5));
    expect(readTracer(tracer).opacity).toBeCloseTo(0.75, 10);
    effects.update(0.025);
    effects.update(0.025);
    expect(effects.activeTracerCount).toBe(1);
    effects.update(0.03);
    expect(effects.activeTracerCount).toBe(0);
    expect(listTracers(scene)).toEqual([]);
  });

  it('comp. 2: rastros simultaneos usam uma geometria e guardam a propria cor', () => {
    const { scene, effects } = setup();

    effects.spawnTracer(origin, far, 0xff0000, 0.2, 'sniper');
    effects.spawnTracer(origin, far, 0x00ff00, 0.2, 'pistol');

    const tracers = listTracers(scene);
    expect(tracers.length).toBe(2);
    expect(tracers[0].geometry).toBe(tracers[1].geometry);
    expect(readWorldSize(tracers[0])).not.toEqual(readWorldSize(tracers[1]));
    expect(tracers.map((t) => readTracer(t).color).sort((a, b) => a - b)).toEqual([0x00ff00, 0xff0000]);
  });

  it('comp. 2: rastro depois de um terminado reusa Mesh, geometria e material', () => {
    const { scene, effects } = setup();
    effects.spawnTracer(origin, far, 0xff0000, 0.05, 'sniper');
    const [old] = listTracers(scene);
    const before = listMeshes(scene);
    const { geometry, material } = old;
    effects.update(0.05);

    effects.spawnTracer(origin, far, 0x00ff00, 0.2, 'shotgun');

    const [reused] = listTracers(scene);
    expect(listMeshes(scene)).toEqual(before);
    expect(reused).toBe(old);
    expect(reused.geometry).toBe(geometry);
    expect(reused.material).toBe(material);
    expect(readTracer(reused)).toEqual({ color: 0x00ff00, opacity: 0.94, transparent: true });
    readWorldSize(reused).forEach((v, i) => expect(v).toBeCloseTo([0.028, 0.028, 13][i], 5));
  });
});

describe('task 02: faiscas', () => {
  it('comp. 3: um InstancedMesh com 256 vagas, sem corte por camera, criado junto com a cena', () => {
    const { scene } = setup();

    const mesh = findSparkMesh(scene);

    expect(mesh.instanceMatrix.count).toBe(256);
    expect(mesh.frustumCulled).toBe(false);
  });

  it('comp. 3: movimento, giro, escala, cor e ordem dos sorteios sao os de hoje', () => {
    const { scene, effects } = setup();
    const draws = [0.1, 0.2, 0.3, 0.4, 0.5, 0.9, 0.8, 0.7, 0.6, 1.0];
    let next = 0;
    const random = vi.spyOn(Math, 'random').mockImplementation(() => draws[next++]);
    const point = new THREE.Vector3(1, 2, 3);
    const dt = 0.02;

    effects.spawnSparks(point, up, 0x39e58c, 2);
    effects.update(dt);

    expect(random).toHaveBeenCalledTimes(10);
    const sparks = listLiveSparks(scene);
    expect(sparks.length).toBe(2);
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(10 * dt, 12 * dt, 0));
    for (const [index, spark] of sparks.entries()) {
      const [speed, x, y, z, life] = draws.slice(index * 5, index * 5 + 5);
      const velocity = new THREE.Vector3((x - 0.5) * 7, 3.5 + speed * 6 + (y - 0.5) * 7, (z - 0.5) * 7);
      velocity.y -= 9 * dt;
      const expected = new THREE.Vector3(1, 2.06, 3).addScaledVector(velocity, dt);
      expect(spark.position.distanceTo(expected)).toBeLessThan(1e-5);
      expect(Math.abs(spark.rotation.dot(turn))).toBeCloseTo(1, 5);
      expect(spark.scale.x).toBeCloseTo((0.24 + life * 0.16 - dt) * 3, 5);
      expect(spark.color).toBe(0x39e58c);
    }
    findSparkMesh(scene).geometry.computeBoundingBox();
    const size = findSparkMesh(scene).geometry.boundingBox!.getSize(new THREE.Vector3());
    size.toArray().forEach((v) => expect(v).toBeCloseTo(0.11, 6));
  });

  it('comp. 3: faisca termina no fim da vida sorteada', () => {
    const { effects } = setup();
    vi.spyOn(Math, 'random').mockReturnValue(0); // vida 0,24
    effects.spawnSparks(origin, up, 0xffffff, 1);

    for (let i = 0; i < 4; i++) effects.update(0.05);
    expect(effects.activeSparkCount).toBe(1);
    effects.update(0.05);

    expect(effects.activeSparkCount).toBe(0);
  });

  it('comp. 4: passa de 256 sem erro e ignora o excesso', () => {
    const { scene, effects } = setup();
    effects.spawnSparks(origin, up, 0xff0000, 250);

    effects.spawnSparks(origin, up, 0x00ff00, 10);
    effects.spawnSparks(origin, up, 0x0000ff, 1);
    effects.update(0.01);

    expect(effects.activeSparkCount).toBe(256);
    const sparks = listLiveSparks(scene);
    expect(sparks.length).toBe(256);
    expect(sparks.filter((s) => s.color === 0xff0000).length).toBe(250);
    expect(sparks.filter((s) => s.color === 0x00ff00).length).toBe(6);
  });

  it('comp. 4: vagas voltam depois que as faiscas terminam', () => {
    const { effects } = setup();
    effects.spawnSparks(origin, up, 0xffffff, 256);
    for (let i = 0; i < 9; i++) effects.update(0.05);

    effects.spawnSparks(origin, up, 0xffffff, 256);

    expect(effects.activeSparkCount).toBe(256);
  });

  it('comp. 5: InstancedMesh invisivel sem faisca ativa e visivel com faisca', () => {
    const { scene, effects } = setup();
    expect(findSparkMesh(scene).visible).toBe(false);

    effects.spawnSparks(origin, up, 0xffffff, 3);
    effects.update(0.01);
    expect(findSparkMesh(scene).visible).toBe(true);
    for (let i = 0; i < 9; i++) effects.update(0.05);

    expect(findSparkMesh(scene).visible).toBe(false);
  });

  it('comp. 5: clear zera os contadores e esconde tudo, e os efeitos voltam a funcionar', () => {
    const { scene, effects } = setup();
    effects.spawnTracer(origin, far, 0xffffff, 0.3, 'sniper');
    effects.spawnSparks(origin, up, 0xffffff, 14);
    effects.update(0.01);

    effects.clear();

    expect([effects.activeTracerCount, effects.activeSparkCount]).toEqual([0, 0]);
    expect(listTracers(scene)).toEqual([]);
    expect(findSparkMesh(scene).visible).toBe(false);
    effects.spawnSparks(origin, up, 0xffffff, 2);
    effects.update(0.01);
    expect(listLiveSparks(scene).length).toBe(2);
  });
});
