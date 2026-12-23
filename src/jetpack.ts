import * as THREE from 'three';
import { getBlockVelocityAtPoint, testSphereOBB } from './physics';
import {
  CONTACT_MARGIN,
  JUMP_BUFFER_SEC,
  PLAYER_RADIUS,
  PlayerController,
  SLIDE_OFFSETS,
  STAND_OFFSETS,
} from './player';
import { OBBBlock } from './types';

export const JET_CHARGES = 3;
export const JET_COOLDOWN = 0.4;

/** Menor que o raio do jogador, para a previsão não atravessar um bloco fino. */
const PREDICTION_STEP_DISTANCE = 0.3;
// Sem folga, a soma dos quadros deixa um resto de ponto flutuante e atrasa o jato em um quadro.
const TIME_EPS_SEC = 1e-6;

const predicted = new THREE.Vector3();
const relativeVelocity = new THREE.Vector3();
const bodySphere = new THREE.Vector3();
const probeNormal = new THREE.Vector3();

function isApproachingBlock(player: PlayerController, block: OBBBlock): boolean {
  const offsets = player.isSliding ? SLIDE_OFFSETS : STAND_OFFSETS;
  for (const offset of offsets) {
    bodySphere.copy(predicted);
    bodySphere.y += offset;
    const penetration = testSphereOBB(
      bodySphere,
      PLAYER_RADIUS,
      CONTACT_MARGIN,
      block,
      probeNormal
    );
    // O bloco que o jogador acabou de deixar ainda está ao alcance, mas fica para trás.
    if (penetration !== null && relativeVelocity.dot(probeNormal) < 0) return true;
  }
  return false;
}

/** A previsão é feita do ponto de vista do bloco, para contar plataformas em movimento. */
function willTouchBlockSoon(player: PlayerController, blocks: OBBBlock[]): boolean {
  for (const block of blocks) {
    // A barreira não devolve o pulo: perto dela o jato continua livre.
    if (!block.isSolid || block.kind === 'hazard') continue;
    getBlockVelocityAtPoint(block, player.pos, relativeVelocity);
    relativeVelocity.subVectors(player.vel, relativeVelocity);
    const distance = relativeVelocity.length() * JUMP_BUFFER_SEC;
    const steps = Math.max(1, Math.ceil(distance / PREDICTION_STEP_DISTANCE));
    for (let step = 1; step <= steps; step++) {
      const time = (JUMP_BUFFER_SEC * step) / steps;
      predicted.copy(player.pos).addScaledVector(relativeVelocity, time);
      if (isApproachingBlock(player, block)) return true;
    }
  }
  return false;
}

/** Cargas e espera do jato que corrige o voo. */
export class Jetpack {
  private chargesLeft = JET_CHARGES;
  private cooldownLeft = 0;

  public get charges(): number {
    return this.chargesLeft;
  }

  public get isCoolingDown(): boolean {
    return this.cooldownLeft > TIME_EPS_SEC;
  }

  public tryFire(player: PlayerController, blocks: OBBBlock[]): boolean {
    if (this.chargesLeft <= 0 || this.isCoolingDown) return false;
    if (player.freezeControls || player.ballisticLockTimer > 0) return false;
    // Onde o pulo vale, ou vai valer em instantes, o ESPAÇO é do pulo.
    if (player.canJumpNow() || willTouchBlockSoon(player, blocks)) return false;

    this.chargesLeft--;
    this.cooldownLeft = JET_COOLDOWN;
    player.hasMovedOrShot = true;
    player.applyJet();
    return true;
  }

  public refill(): boolean {
    if (this.chargesLeft >= JET_CHARGES) return false;
    this.chargesLeft = JET_CHARGES;
    return true;
  }

  public drain(): void {
    this.chargesLeft = 0;
  }

  public reset(): void {
    this.chargesLeft = JET_CHARGES;
    this.cooldownLeft = 0;
  }

  public update(dt: number): void {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
  }
}
