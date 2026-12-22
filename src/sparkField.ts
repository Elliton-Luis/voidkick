import * as THREE from 'three';

const SPARK_CAPACITY = 256;
const SPARK_SIZE = 0.11;
const SPARK_GRAVITY = 9.0;

export interface SparkFieldOptions {
  capacity?: number;
  /** Falso mantém a cor pedida, sem o escurecimento do tone mapping. */
  toneMapped?: boolean;
}

interface Spark {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  spinX: number;
  spinY: number;
  scale: number;
  life: number;
}

/** Faíscas em um único InstancedMesh. As ativas ocupam sempre as primeiras vagas. */
export class SparkField {
  private mesh: THREE.InstancedMesh;
  private sparks: Spark[];
  private capacity: number;
  private count = 0;
  private transform = new THREE.Object3D();
  private color = new THREE.Color();

  constructor(scene: THREE.Scene, options: SparkFieldOptions = {}) {
    this.capacity = options.capacity ?? SPARK_CAPACITY;
    this.sparks = Array.from({ length: this.capacity }, () => ({
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      spinX: 0,
      spinY: 0,
      scale: 1,
      life: 0,
    }));
    this.mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(SPARK_SIZE, SPARK_SIZE, SPARK_SIZE),
      new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: options.toneMapped ?? true }),
      this.capacity
    );
    // A cor por instância já existe aqui para renderer.compile gerar o shader certo.
    this.mesh.setColorAt(0, this.color);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.upload();
    scene.add(this.mesh);
  }

  public get activeCount(): number {
    return this.count;
  }

  public spawn(point: THREE.Vector3, normal: THREE.Vector3, color: number, amount: number): void {
    this.color.setHex(color);
    for (let i = 0; i < amount && this.count < this.capacity; i++) {
      const index = this.count++;
      const spark = this.sparks[index];
      spark.position.copy(point).addScaledVector(normal, 0.06);
      spark.velocity.copy(normal).multiplyScalar(3.5 + Math.random() * 6);
      spark.velocity.x += (Math.random() - 0.5) * 7;
      spark.velocity.y += (Math.random() - 0.5) * 7;
      spark.velocity.z += (Math.random() - 0.5) * 7;
      spark.life = 0.24 + Math.random() * 0.16;
      spark.spinX = 0;
      spark.spinY = 0;
      spark.scale = 1;
      this.mesh.setColorAt(index, this.color);
      this.writeMatrix(index);
    }
    this.upload();
  }

  /** Uma faísca com velocidade e duração escolhidas por quem chama. Sem vaga, é ignorada. */
  public emit(position: THREE.Vector3, velocity: THREE.Vector3, color: number, life: number): void {
    if (this.count >= this.capacity) return;
    const index = this.count++;
    const spark = this.sparks[index];
    spark.position.copy(position);
    spark.velocity.copy(velocity);
    spark.life = life;
    spark.spinX = 0;
    spark.spinY = 0;
    spark.scale = 1;
    this.mesh.setColorAt(index, this.color.setHex(color));
    this.writeMatrix(index);
    this.upload();
  }

  public update(dt: number): void {
    if (this.count === 0) return;
    for (let i = this.count - 1; i >= 0; i--) {
      const spark = this.sparks[i];
      spark.life -= dt;
      if (spark.life <= 0) {
        this.remove(i);
        continue;
      }
      spark.velocity.y -= SPARK_GRAVITY * dt;
      spark.position.addScaledVector(spark.velocity, dt);
      spark.spinX += 10 * dt;
      spark.spinY += 12 * dt;
      spark.scale = Math.max(0.01, spark.life * 3.0);
      this.writeMatrix(i);
    }
    this.upload();
  }

  public clear(): void {
    this.count = 0;
    this.upload();
  }

  // A última faísca ativa ocupa a vaga que ficou livre.
  private remove(index: number): void {
    const last = --this.count;
    if (index === last) return;
    [this.sparks[index], this.sparks[last]] = [this.sparks[last], this.sparks[index]];
    this.mesh.getColorAt(last, this.color);
    this.mesh.setColorAt(index, this.color);
    this.writeMatrix(index);
  }

  private writeMatrix(index: number): void {
    const spark = this.sparks[index];
    this.transform.position.copy(spark.position);
    this.transform.rotation.set(spark.spinX, spark.spinY, 0);
    this.transform.scale.setScalar(spark.scale);
    this.transform.updateMatrix();
    this.mesh.setMatrixAt(index, this.transform.matrix);
  }

  private upload(): void {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
