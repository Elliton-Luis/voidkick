import * as THREE from 'three';
import { SparkField } from './sparkField';

const PARTICLE_CAPACITY = 384;
const MIN_EFFECT_SPEED = 4;
const MAX_IMPACT_SPEED = 20;
const MIN_LANDING_PARTICLES = 8;
const MAX_LANDING_PARTICLES = 18;
const SLIDE_INTERVAL = 0.04;
const SLIDE_COLOR = 0xffa53d;
const EXPLOSION_PARTICLES = 40;
const JET_PARTICLES = 10;
const RING_COUNT = 4;
const RING_DURATION = 0.5;
const RING_MAX_SCALE = 3.2;
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const WORLD_RIGHT = new THREE.Vector3(1, 0, 0);

interface Ring {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  age: number;
}

const randomBetween = (min: number, max: number): number => min + Math.random() * (max - min);

function createRings(scene: THREE.Scene): Ring[] {
  const geometry = new THREE.RingGeometry(0.91, 1, 48);
  return Array.from({ length: RING_COUNT }, () => {
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    // O anel fica sempre de frente para a câmera.
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      mesh.quaternion.copy(camera.quaternion);
      mesh.updateMatrixWorld();
    };
    scene.add(mesh);
    return { mesh, age: RING_DURATION };
  });
}

/** Poeira do pouso, faíscas do slide e explosão neon de queda. */
export class MovementEffects {
  private particles: SparkField;
  private rings: Ring[];
  private slideTime = 0;
  private velocity = new THREE.Vector3();
  private origin = new THREE.Vector3();
  private tangent = new THREE.Vector3();
  private bitangent = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.particles = new SparkField(scene, { capacity: PARTICLE_CAPACITY, toneMapped: false });
    this.rings = createRings(scene);
  }

  public get activeCount(): number {
    return this.particles.activeCount;
  }

  public land(point: THREE.Vector3, normal: THREE.Vector3, impactSpeed: number, color: number): void {
    if (impactSpeed <= MIN_EFFECT_SPEED) return;
    const strength = THREE.MathUtils.clamp(
      (impactSpeed - MIN_EFFECT_SPEED) / (MAX_IMPACT_SPEED - MIN_EFFECT_SPEED),
      0,
      1
    );
    const amount = Math.round(
      THREE.MathUtils.lerp(MIN_LANDING_PARTICLES, MAX_LANDING_PARTICLES, strength)
    );

    this.tangent.crossVectors(normal, Math.abs(normal.y) < 0.9 ? WORLD_UP : WORLD_RIGHT).normalize();
    this.bitangent.crossVectors(normal, this.tangent);
    this.origin.copy(point).addScaledVector(normal, 0.08);
    for (let i = 0; i < amount; i++) {
      const angle = ((i + Math.random()) / amount) * Math.PI * 2;
      const speed = randomBetween(2, 4.5);
      this.velocity
        .copy(normal)
        .multiplyScalar(randomBetween(0.6, 1.8))
        .addScaledVector(this.tangent, Math.cos(angle) * speed)
        .addScaledVector(this.bitangent, Math.sin(angle) * speed);
      this.particles.emit(this.origin, this.velocity, color, randomBetween(0.25, 0.42));
    }
  }

  public slide(point: THREE.Vector3, velocity: THREE.Vector3, dt: number): void {
    const speed = velocity.length();
    if (speed <= MIN_EFFECT_SPEED) {
      this.slideTime = 0;
      return;
    }
    this.slideTime += dt;
    // A folga evita perder uma faísca por arredondamento da soma dos quadros.
    while (this.slideTime >= SLIDE_INTERVAL - 1e-9) {
      this.slideTime -= SLIDE_INTERVAL;
      this.velocity.copy(velocity).multiplyScalar(-randomBetween(2, 3.5) / speed);
      this.velocity.x += randomBetween(-1, 1);
      this.velocity.y += randomBetween(0.8, 2);
      this.velocity.z += randomBetween(-1, 1);
      this.particles.emit(point, this.velocity, SLIDE_COLOR, randomBetween(0.22, 0.36));
    }
  }

  public jet(point: THREE.Vector3, color: number): void {
    for (let i = 0; i < JET_PARTICLES; i++) {
      this.velocity.set(randomBetween(-1.5, 1.5), -randomBetween(2, 4.5), randomBetween(-1.5, 1.5));
      this.particles.emit(point, this.velocity, color, randomBetween(0.22, 0.34));
    }
  }

  public explode(point: THREE.Vector3, color: number): void {
    for (let i = 0; i < EXPLOSION_PARTICLES; i++) {
      this.velocity.randomDirection().multiplyScalar(randomBetween(4, 9));
      this.particles.emit(point, this.velocity, color, randomBetween(0.38, 0.6));
    }

    let ring = this.rings[0];
    for (const candidate of this.rings) {
      if (candidate.age > ring.age) ring = candidate;
    }
    ring.age = 0;
    ring.mesh.position.copy(point);
    ring.mesh.scale.setScalar(0.2);
    ring.mesh.material.color.setHex(color);
    ring.mesh.material.opacity = 1;
    ring.mesh.visible = true;
  }

  public update(dt: number): void {
    this.particles.update(dt);
    for (const ring of this.rings) {
      if (!ring.mesh.visible) continue;
      ring.age += dt;
      const progress = ring.age / RING_DURATION;
      if (progress >= 1) {
        ring.age = RING_DURATION;
        ring.mesh.visible = false;
        continue;
      }
      ring.mesh.scale.setScalar(0.2 + progress * RING_MAX_SCALE);
      ring.mesh.material.opacity = 1 - progress;
    }
  }

  public clear(): void {
    this.particles.clear();
    this.slideTime = 0;
    for (const ring of this.rings) {
      ring.age = RING_DURATION;
      ring.mesh.visible = false;
    }
  }
}
