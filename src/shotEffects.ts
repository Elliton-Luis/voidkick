import * as THREE from 'three';
import { SparkField } from './sparkField';
import { WeaponId } from './types';

const MIN_TRACER_LENGTH = 0.2;
const TRACER_THICKNESS: Record<WeaponId, number> = {
  sniper: 0.11,
  revolver: 0.06,
  shotgun: 0.028,
  pistol: 0.034,
  smg: 0.034,
};

interface Tracer {
  mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  thickness: number;
  length: number;
  life: number;
  maxLife: number;
}

/** Rastros e faíscas dos tiros, reusados para não criar recurso de GPU a cada disparo. */
export class ShotEffects {
  private tracerGeometry = new THREE.BoxGeometry(1, 1, 1);
  private activeTracers: Tracer[] = [];
  private idleTracers: Tracer[] = [];

  private sparkField: SparkField;

  constructor(private scene: THREE.Scene) {
    this.sparkField = new SparkField(scene);
    this.idleTracers.push(this.createTracer());
  }

  public get activeTracerCount(): number {
    return this.activeTracers.length;
  }

  public get activeSparkCount(): number {
    return this.sparkField.activeCount;
  }

  public spawnTracer(
    start: THREE.Vector3,
    end: THREE.Vector3,
    color: number,
    duration: number,
    weapon: WeaponId
  ): void {
    const length = start.distanceTo(end);
    if (length < MIN_TRACER_LENGTH) return;

    const tracer = this.idleTracers.pop() ?? this.createTracer();
    tracer.thickness = TRACER_THICKNESS[weapon];
    tracer.length = length;
    tracer.life = duration;
    tracer.maxLife = duration;
    tracer.mesh.material.color.setHex(color);
    tracer.mesh.material.opacity = 0.94;
    tracer.mesh.position.copy(start).lerp(end, 0.5);
    tracer.mesh.lookAt(end);
    tracer.mesh.scale.set(tracer.thickness, tracer.thickness, length);
    tracer.mesh.visible = true;
    this.activeTracers.push(tracer);
  }

  public spawnSparks(
    point: THREE.Vector3,
    normal: THREE.Vector3,
    color: number,
    count: number
  ): void {
    this.sparkField.spawn(point, normal, color, count);
  }

  public update(dt: number): void {
    this.updateTracers(dt);
    this.sparkField.update(dt);
  }

  public clear(): void {
    this.activeTracers.forEach((tracer) => this.retireTracer(tracer));
    this.activeTracers.length = 0;
    this.sparkField.clear();
  }

  private createTracer(): Tracer {
    const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.94 });
    const mesh = new THREE.Mesh(this.tracerGeometry, material);
    mesh.visible = false;
    this.scene.add(mesh);
    return { mesh, thickness: 0, length: 0, life: 0, maxLife: 0 };
  }

  private retireTracer(tracer: Tracer): void {
    tracer.mesh.visible = false;
    this.idleTracers.push(tracer);
  }

  private updateTracers(dt: number): void {
    for (let i = this.activeTracers.length - 1; i >= 0; i--) {
      const tracer = this.activeTracers[i];
      tracer.life -= dt;
      if (tracer.life <= 0) {
        this.retireTracer(tracer);
        this.activeTracers.splice(i, 1);
        continue;
      }
      const alpha = tracer.life / tracer.maxLife;
      tracer.mesh.material.opacity = alpha;
      const width = tracer.thickness * alpha;
      tracer.mesh.scale.set(width, width, tracer.length);
    }
  }
}
