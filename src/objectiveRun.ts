import * as THREE from 'three';
import { ObjectiveDef, ObjectiveKind, RemotePlayerTarget } from './types';

export const TARGET_MAX_DISTANCE = 45;
export const CORE_PICKUP_RADIUS = 5;
export const TARGET_SCALE = 1.6;
const OBJECTIVE_ID_PREFIX = 'objective-';

export interface ObjectiveState {
  readonly def: ObjectiveDef;
  readonly id: string;
  readonly pos: THREE.Vector3;
  isDone: boolean;
}

/** Separa os alvos dos rivais na lista única que o tiro recebe. */
export function isObjectiveId(targetId: string): boolean {
  return targetId.startsWith(OBJECTIVE_ID_PREFIX);
}

/** Estado dos objetivos da fase: o que falta, onde está cada um e o que o jogador cumpriu. */
export class ObjectiveRun {
  private objectives: ObjectiveState[] = [];
  private aliveTargets: RemotePlayerTarget[] = [];
  private segment = new THREE.Vector3();
  private closest = new THREE.Vector3();
  public readonly pickedCorePosition = new THREE.Vector3();

  public load(defs: ObjectiveDef[]): void {
    this.objectives = defs.map((def, index) => ({
      def,
      id: `${OBJECTIVE_ID_PREFIX}${index}`,
      pos: new THREE.Vector3(),
      isDone: false,
    }));
    this.reset();
  }

  public reset(): void {
    for (const objective of this.objectives) {
      objective.isDone = false;
      objective.pos.set(...objective.def.pos);
    }
    this.listAliveTargets();
  }

  public update(from: THREE.Vector3, to: THREE.Vector3, stageTime: number): boolean {
    let hasPickedCore = false;
    for (const objective of this.objectives) {
      if (objective.isDone) continue;
      const { kind } = objective.def;
      if (kind === 'target') this.sway(objective, stageTime);
      else if (kind === 'core' && this.isCrossed(objective.pos, from, to)) {
        objective.isDone = true;
        this.pickedCorePosition.copy(objective.pos);
        hasPickedCore = true;
      }
    }
    return hasPickedCore;
  }

  /** Cumpre o marco do bloco, ou o núcleo da ilha. */
  public touchBlock(blockIndex: number): boolean {
    let hasCompleted = false;
    for (const objective of this.objectives) {
      const { kind } = objective.def;
      if (objective.isDone || kind === 'target' || objective.def.blockIndex !== blockIndex) continue;
      objective.isDone = true;
      if (kind === 'core') this.pickedCorePosition.copy(objective.pos);
      hasCompleted = true;
    }
    return hasCompleted;
  }

  public hitTarget(targetId: string, distance: number): 'done' | 'far' | 'ignored' {
    const target = this.objectives.find(
      (objective) => objective.id === targetId && objective.def.kind === 'target'
    );
    if (!target || target.isDone) return 'ignored';
    if (distance > TARGET_MAX_DISTANCE) return 'far';
    target.isDone = true;
    this.listAliveTargets();
    return 'done';
  }

  /** Só os alvos vivos. O array muda apenas quando um objetivo muda. */
  public get targets(): RemotePlayerTarget[] {
    return this.aliveTargets;
  }

  /** Na ordem de `load`. */
  public get states(): readonly ObjectiveState[] {
    return this.objectives;
  }

  public get isComplete(): boolean {
    return this.objectives.every((objective) => objective.isDone);
  }

  public countOf(kind: ObjectiveKind): { done: number; total: number } {
    let done = 0;
    let total = 0;
    for (const objective of this.objectives) {
      if (objective.def.kind !== kind) continue;
      total++;
      if (objective.isDone) done++;
    }
    return { done, total };
  }

  private listAliveTargets(): void {
    this.aliveTargets = this.objectives
      .filter((objective) => objective.def.kind === 'target' && !objective.isDone)
      .map(({ id, pos }) => ({ id, pos, scale: TARGET_SCALE }));
  }

  private sway(objective: ObjectiveState, stageTime: number): void {
    const { pos, sway } = objective.def;
    if (!sway) return;
    const phase = (stageTime / sway.period) * Math.PI * 2;
    objective.pos.x = pos[0] + Math.sin(phase) * sway.distance;
  }

  /** O trecho percorrido no quadro conta: a velocidade alta não atravessa o núcleo. */
  private isCrossed(point: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3): boolean {
    this.segment.subVectors(to, from);
    const lengthSq = this.segment.lengthSq();
    const along = this.closest.subVectors(point, from).dot(this.segment);
    const fraction = lengthSq > 0 ? THREE.MathUtils.clamp(along / lengthSq, 0, 1) : 0;
    this.closest.copy(from).addScaledVector(this.segment, fraction);
    return this.closest.distanceToSquared(point) <= CORE_PICKUP_RADIUS * CORE_PICKUP_RADIUS;
  }
}
