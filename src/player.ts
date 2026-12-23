import * as THREE from 'three';
import { pushBodyOutOfBlock } from './blockReturn';
import { touchBlock } from './blockTraits';
import { getBlockVelocityAtPoint, testSphereOBB, updateOBBBlocksMotion } from './physics';
import { GameMode, OBBBlock } from './types';

export interface PlayerCallbacks {
  onJump: (isWallJump: boolean, normal: THREE.Vector3) => void;
  onSurfaceTouch: (isNewTouch: boolean, normal: THREE.Vector3, block: OBBBlock) => void;
  onSlideBoost: () => void;
  /** Cada bloco sólido encostado no quadro, não só o que serve de apoio. */
  onBlockContact?: (block: OBBBlock) => void;
}

// Tuned for vast low-gravity void leaps & moving platform momentum (without cross-map flying exploits)
const GRAVITY = 10.6;
const RUN_SPEED = 10.5;
const GROUND_ACCEL = 82.0;
const GROUND_FRICTION = 9.2;
const SLIDE_FRICTION = 0.3;
const AIR_WISH_SPEED = 10.5;
const AIR_ACCEL = 70.0;
const WALL_AIR_ACCEL = 27.0;
// A trava balística fica com a aceleração antiga: o tiro de sniper continua "acerta ou morre".
const BALLISTIC_AIR_ACCEL = 27.0 * 0.06;
const AIR_TURN_RATE = THREE.MathUtils.degToRad(150);
const AIR_TURN_MAX_ANGLE = THREE.MathUtils.degToRad(165);
const AIR_DRAG = 0.05;

const JUMP_VELOCITY = 9.3;
const WALL_JUMP_PUSH = 11.2;
const WALL_JUMP_UP = 9.5;
/** Por quanto tempo um pulo apertado antes do contato continua valendo. */
export const JUMP_BUFFER_SEC = 0.16;

const JET_PUSH = 6;
const JET_MAX_STEER_SPEED = 12;
const JET_FALL_KEPT = 0.5;
const JET_LIFT_STEERING = 2;
const JET_LIFT_ONLY = 5;

/** Velocidade máxima de quem é empurrado por um bloco que voltou. */
const RETURN_MAX_SPEED = 12;

export const PLAYER_RADIUS = 0.42;
export const CONTACT_MARGIN = 0.09;
export const PLAYER_FOOT_OFFSET = 0.48;
export const STAND_OFFSETS = [-PLAYER_FOOT_OFFSET, 0.0, PLAYER_FOOT_OFFSET];
export const SLIDE_OFFSETS = [-PLAYER_FOOT_OFFSET, -0.24, 0.0];

export class PlayerController {
  public pos = new THREE.Vector3();
  public vel = new THREE.Vector3();
  public mode: GameMode = 'contest';

  public yaw = 0;
  public pitch = 0;
  public cameraRoll = 0;
  public kickPitch = 0;

  public isTouchingSurface = false;
  public isFloorLike = false;
  public contactNormal = new THREE.Vector3(0, 1, 0);
  public lastTouchedBlockId = -1;
  public hasTouchedHazard = false;
  private absentBlocks = new Set<OBBBlock>();
  private contactedBlocks: OBBBlock[] = [];

  /** World velocity of the block surface at the contact point */
  public surfaceVelocity = new THREE.Vector3();
  /** Active floor-like block carrying the player across substeps */
  private ridingBlockId = -1;

  public isSliding = false;
  public hasMovedOrShot = false;

  private coyoteTimer = 0;
  private coyoteNormal = new THREE.Vector3(0, 1, 0);
  private coyoteSurfaceVel = new THREE.Vector3();
  private jumpBufferTimer = 0;
  private jumpLockoutTimer = 0;
  private recoilDetachTimer = 0;
  private landingGraceTimer = 0;
  private slideBoostCooldown = 0;
  /**
   * Uncontrollable ballistic lock (triggered by SNIPER self-recoil or heavy enemy knockback):
   * disables air braking/steering and overspeed drag until touching a block!
   */
  public ballisticLockTimer = 0;
  public freezeControls = false;
  private eyeOffsetCurrent = 0.66;
  private wasTouchingLastFrame = false;

  public keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    slide: false,
  };

  private _spherePos = new THREE.Vector3();
  private _tempNormal = new THREE.Vector3();
  private _closestPt = new THREE.Vector3();
  private _blockPtVel = new THREE.Vector3();
  private _relVel = new THREE.Vector3();
  private _localAnchor = new THREE.Vector3();
  private _newWorldAnchor = new THREE.Vector3();
  private _oldForwardLocal = new THREE.Vector3();
  private _newForwardWorld = new THREE.Vector3();
  private _forward = new THREE.Vector3();
  private _right = new THREE.Vector3();
  private _wishDir = new THREE.Vector3();

  public reset(spawnPos: [number, number, number], spawnYawDeg: number): void {
    this.pos.set(spawnPos[0], spawnPos[1], spawnPos[2]);
    this.vel.set(0, 0, 0);
    this.yaw = THREE.MathUtils.degToRad(spawnYawDeg);
    this.pitch = 0;
    this.cameraRoll = 0;
    this.kickPitch = 0;

    this.isTouchingSurface = false;
    this.isFloorLike = false;
    this.wasTouchingLastFrame = false;
    this.contactNormal.set(0, 1, 0);
    this.coyoteNormal.set(0, 1, 0);
    this.surfaceVelocity.set(0, 0, 0);
    this.coyoteSurfaceVel.set(0, 0, 0);
    this.ridingBlockId = -1;

    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpLockoutTimer = 0;
    this.recoilDetachTimer = 0;
    this.landingGraceTimer = 0;
    this.slideBoostCooldown = 0;
    this.ballisticLockTimer = 0;
    this.isSliding = false;
    this.eyeOffsetCurrent = 0.66;
    this.hasMovedOrShot = false;
    this.lastTouchedBlockId = -1;
    this.hasTouchedHazard = false;
    this.absentBlocks.clear();
  }

  public queueJump(): void {
    this.jumpBufferTimer = JUMP_BUFFER_SEC;
    this.hasMovedOrShot = true;
  }

  public addMouseLook(movementX: number, movementY: number, sensitivity = 0.0021): void {
    this.yaw -= movementX * sensitivity;
    this.pitch -= movementY * sensitivity;
    const maxPitch = Math.PI * 0.492;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -maxPitch, maxPitch);
  }

  public getAimDirection(out = new THREE.Vector3()): THREE.Vector3 {
    const effectivePitch = THREE.MathUtils.clamp(
      this.pitch + this.kickPitch,
      -Math.PI * 0.495,
      Math.PI * 0.495
    );
    const cosPitch = Math.cos(effectivePitch);
    out.set(
      -Math.sin(this.yaw) * cosPitch,
      Math.sin(effectivePitch),
      -Math.cos(this.yaw) * cosPitch
    );
    return out.normalize();
  }

  public getEyePosition(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(this.pos.x, this.pos.y + this.eyeOffsetCurrent, this.pos.z);
  }

  public applyWeaponRecoil(
    aimDir: THREE.Vector3,
    impulse: number,
    fallSaveFactor: number,
    ballisticLockSec = 0
  ): void {
    this.hasMovedOrShot = true;
    const rx = -aimDir.x;
    const ry = -aimDir.y;
    const rz = -aimDir.z;

    if (ry > 0.22 && this.vel.y < 0) {
      const cancelStrength = THREE.MathUtils.clamp(ry * fallSaveFactor, 0, 0.92);
      this.vel.y *= 1 - cancelStrength;
    }

    this.vel.x += rx * impulse;
    this.vel.y += ry * impulse;
    this.vel.z += rz * impulse;

    if (ballisticLockSec > 0) {
      this.ballisticLockTimer = Math.max(this.ballisticLockTimer, ballisticLockSec);
    }

    // Detach from moving platform carry if recoil blasts away from the surface
    if (this.isTouchingSurface) {
      const away =
        rx * this.contactNormal.x + ry * this.contactNormal.y + rz * this.contactNormal.z;
      if (away > 0.18 || ballisticLockSec > 0) {
        this.ridingBlockId = -1;
        this.recoilDetachTimer = 0.14;
        this.landingGraceTimer = 0.12;
      }
    }
  }

  /**
   * Applied in Multiplayer when another player shoots you!
   * Pure physics knockback detaching you from blocks & flinging you toward the void.
   */
  public applyExternalKnockback(impulse: THREE.Vector3, lockDurationSec = 0.35): void {
    this.ridingBlockId = -1;
    this.isTouchingSurface = false;
    this.recoilDetachTimer = 0.18;
    this.landingGraceTimer = 0.18;
    this.vel.add(impulse);
    if (lockDurationSec > 0) {
      this.ballisticLockTimer = Math.max(this.ballisticLockTimer, lockDurationSec);
    }
  }

  /** Impulso curto do jato: corrige o voo sem acelerar quem já está rápido. */
  public applyJet(): void {
    let lift = JET_LIFT_ONLY;
    if (this.readWishDirection()) {
      lift = JET_LIFT_STEERING;
      const limit = Math.max(Math.hypot(this.vel.x, this.vel.z), JET_MAX_STEER_SPEED);
      this.vel.addScaledVector(this._wishDir, JET_PUSH);
      const speed = Math.hypot(this.vel.x, this.vel.z);
      if (speed > limit) {
        this.vel.x *= limit / speed;
        this.vel.z *= limit / speed;
      }
    }
    const maxRise = Math.max(this.vel.y, JUMP_VELOCITY);
    const keptRise = this.vel.y < 0 ? this.vel.y * JET_FALL_KEPT : this.vel.y;
    this.vel.y = Math.min(keptRise + lift, maxRise);
  }

  private get forwardInput(): number {
    if (this.freezeControls) return 0;
    return (this.keys.forward ? 1 : 0) - (this.keys.backward ? 1 : 0);
  }

  private get rightInput(): number {
    if (this.freezeControls) return 0;
    return (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
  }

  /** Atualiza `_forward`, `_right` e `_wishDir`; devolve `true` quando há direção pedida. */
  private readWishDirection(): boolean {
    this._forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this._wishDir.set(0, 0, 0);
    const moveF = this.forwardInput;
    const moveR = this.rightInput;
    if (moveF === 0 && moveR === 0) return false;
    this._wishDir
      .addScaledVector(this._forward, moveF)
      .addScaledVector(this._right, moveR)
      .normalize();
    return true;
  }

  public canJumpNow(): boolean {
    return this.isTouchingSurface || this.coyoteTimer > 0;
  }

  public update(
    dt: number,
    blocks: OBBBlock[],
    callbacks: PlayerCallbacks,
    stageTimeStart = 0
  ): void {
    const clampedDt = Math.min(dt, 0.05);

    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - clampedDt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - clampedDt);
    if (this.jumpLockoutTimer > 0) this.jumpLockoutTimer = Math.max(0, this.jumpLockoutTimer - clampedDt);
    if (this.recoilDetachTimer > 0) this.recoilDetachTimer = Math.max(0, this.recoilDetachTimer - clampedDt);
    if (this.landingGraceTimer > 0) this.landingGraceTimer = Math.max(0, this.landingGraceTimer - clampedDt);
    if (this.slideBoostCooldown > 0) this.slideBoostCooldown = Math.max(0, this.slideBoostCooldown - clampedDt);
    if (this.ballisticLockTimer > 0) this.ballisticLockTimer = Math.max(0, this.ballisticLockTimer - clampedDt);

    this.kickPitch = THREE.MathUtils.lerp(this.kickPitch, 0, 1 - Math.exp(-18 * clampedDt));

    const wantsSlide = this.keys.slide;
    if (wantsSlide && !this.isSliding) {
      this.isSliding = true;
      const relX = this.vel.x - this.surfaceVelocity.x;
      const relZ = this.vel.z - this.surfaceVelocity.z;
      const horizSpeed = Math.hypot(relX, relZ);
      if (this.isTouchingSurface && horizSpeed > 3.5 && this.slideBoostCooldown <= 0) {
        const boostScale = horizSpeed < 18 ? 3.6 : 1.5;
        const inv = 1 / horizSpeed;
        this.vel.x += relX * inv * boostScale;
        this.vel.z += relZ * inv * boostScale;
        this.slideBoostCooldown = 0.65;
        callbacks.onSlideBoost();
      }
    } else if (!wantsSlide && this.isSliding) {
      this.isSliding = false;
    }

    const targetEye = this.isSliding ? 0.24 : 0.66;
    this.eyeOffsetCurrent = THREE.MathUtils.lerp(
      this.eyeOffsetCurrent,
      targetEye,
      1 - Math.exp(-18 * clampedDt)
    );

    const moveR = this.rightInput;
    if (this.readWishDirection()) this.hasMovedOrShot = true;

    if (this.isTouchingSurface && this.isFloorLike) {
      this.applyFloorMovement(clampedDt);
    } else {
      this.applyAirMovement(clampedDt);
    }

    // Substepped integration + atomic moving-platform delta carry
    const speed = this.vel.length();
    const minStepsBySpeed = Math.ceil((speed * clampedDt) / (PLAYER_RADIUS * 0.45));
    const substeps = THREE.MathUtils.clamp(Math.max(4, minStepsBySpeed), 4, 16);
    const subDt = clampedDt / substeps;

    let frameTouched = false;
    let bestNormalY = -2;
    const bestNormal = new THREE.Vector3(0, 1, 0);
    const bestSurfVel = new THREE.Vector3(0, 0, 0);
    let touchedBlock: OBBBlock | null = null;

    const sphereOffsets = this.isSliding ? SLIDE_OFFSETS : STAND_OFFSETS;
    const ridingBlock =
      this.ridingBlockId >= 0 &&
      this.jumpLockoutTimer <= 0 &&
      this.recoilDetachTimer <= 0
        ? blocks[this.ridingBlockId] ?? null
        : null;

    let carrier = ridingBlock?.motion && ridingBlock.isSolid ? ridingBlock : null;
    this.hasTouchedHazard = false;
    this.contactedBlocks.length = 0;
    let isPushedOut = false;

    // Extract player velocity RELATIVE to ridden platform before substeps so platform carry + relVel don't double-count!
    if (carrier) {
      this.vel.sub(this.surfaceVelocity);
    }

    for (let step = 0; step < substeps; step++) {
      // 1. Capture player anchor in ridden block's local space BEFORE moving the block
      if (carrier) {
        this._localAnchor.subVectors(this.pos, carrier.pos).applyQuaternion(carrier.invQuat);
        this._oldForwardLocal
          .set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
          .applyQuaternion(carrier.invQuat);
      }

      // 2. Advance all moving & spinning platforms to subTime
      const subTime = stageTimeStart + (step + 1) * subDt;
      updateOBBBlocksMotion(blocks, subTime);

      // Apoio que sumiu solta o jogador com a velocidade de mundo que ele tinha.
      if (carrier && !carrier.isSolid) {
        this.vel.add(this.surfaceVelocity);
        carrier = null;
      }
      // O apoio escolhido sumiu: a colisão deste subpasso escolhe de novo entre os sólidos.
      if (touchedBlock && !touchedBlock.isSolid) {
        touchedBlock = null;
        bestNormalY = -2;
        frameTouched = false;
      }

      // 3. Carry player atomically with ridden block's translation & yaw spin!
      if (carrier) {
        this._newWorldAnchor
          .copy(this._localAnchor)
          .applyQuaternion(carrier.quat)
          .add(carrier.pos);
        this.pos.copy(this._newWorldAnchor);

        if (carrier.motion!.spinDeg && carrier.motion!.spinDeg[1] !== 0) {
          this._newForwardWorld.copy(this._oldForwardLocal).applyQuaternion(carrier.quat);
          this.yaw = Math.atan2(-this._newForwardWorld.x, -this._newForwardWorld.z);
        }
      }

      // 4. Low gravity
      this.vel.y -= GRAVITY * subDt;

      // Wall-glide fall damping relative to wall's vertical velocity
      if (this.isTouchingSurface && !this.isFloorLike && !this.isSliding) {
        const relVy = this.vel.y - this.surfaceVelocity.y;
        if (relVy < -3.2) {
          const dampedRelVy = THREE.MathUtils.lerp(relVy, -3.2, 1 - Math.exp(-9 * subDt));
          this.vel.y = this.surfaceVelocity.y + dampedRelVy;
        }
      }

      // 5. Advance player position (during ridingBlock carry, `this.vel` is relative to ridingBlock!)
      this.pos.addScaledVector(this.vel, subDt);

      // 6. Solve OBB collisions
      for (let iter = 0; iter < 2; iter++) {
        for (const block of blocks) {
          const isCurrentCarrier = carrier !== null && block.id === carrier.id;
          if (!block.isSolid) {
            this.absentBlocks.add(block);
            continue;
          }
          if (this.absentBlocks.delete(block) && block.kind !== 'hazard') {
            isPushedOut = this.leaveReturnedBlock(block, sphereOffsets, carrier) || isPushedOut;
          }

          for (let s = 0; s < sphereOffsets.length; s++) {
            this._spherePos.set(this.pos.x, this.pos.y + sphereOffsets[s], this.pos.z);
            const pen = testSphereOBB(
              this._spherePos,
              PLAYER_RADIUS,
              CONTACT_MARGIN,
              block,
              this._tempNormal,
              this._closestPt
            );

            if (pen === null) continue;
            if (block.kind === 'hazard') {
              this.hasTouchedHazard = true;
              continue;
            }
            touchBlock(block, subTime);
            if (!this.contactedBlocks.includes(block)) this.contactedBlocks.push(block);

            getBlockVelocityAtPoint(block, this._closestPt, this._blockPtVel);

            if (pen > 0) {
              this.pos.addScaledVector(this._tempNormal, pen);
              if (isCurrentCarrier) {
                // `this.vel` is already relative to carrier!
                const relVn = this.vel.dot(this._tempNormal);
                if (relVn < 0) {
                  this.vel.addScaledVector(this._tempNormal, -relVn);
                }
              } else {
                // Compare world velocity against this block's point velocity
                const worldVel =
                  carrier
                    ? this._relVel.copy(this.vel).add(this.surfaceVelocity)
                    : this._relVel.copy(this.vel);
                worldVel.sub(this._blockPtVel);
                const relVn = worldVel.dot(this._tempNormal);
                if (relVn < 0) {
                  this.vel.addScaledVector(this._tempNormal, -relVn);
                }
              }
            }

            if (pen >= -CONTACT_MARGIN) {
              frameTouched = true;
              if (this._tempNormal.y > bestNormalY) {
                bestNormalY = this._tempNormal.y;
                bestNormal.copy(this._tempNormal);
                bestSurfVel.copy(this._blockPtVel);
                touchedBlock = block;
              }
            }
          }
        }
      }
    }

    // Restore `this.vel` back to full WORLD velocity using updated carrier surface velocity!
    if (carrier) {
      const latestCarrierVel =
        touchedBlock && touchedBlock.id === carrier.id
          ? bestSurfVel
          : getBlockVelocityAtPoint(carrier, this.pos, this._blockPtVel);
      this.vel.add(latestCarrierVel);
    }
    // O teto vale sobre a velocidade no mundo, já com a carona.
    if (isPushedOut) this.vel.clampLength(0, RETURN_MAX_SPEED);
    for (const block of this.contactedBlocks) callbacks.onBlockContact?.(block);

    const isNewTouch =
      frameTouched &&
      (!this.wasTouchingLastFrame ||
        (touchedBlock !== null && touchedBlock.id !== this.lastTouchedBlockId));

    if (frameTouched && touchedBlock) {
      if (!this.wasTouchingLastFrame) {
        this.landingGraceTimer = 0.085;
      }
      if (this.recoilDetachTimer <= 0) {
        this.ballisticLockTimer = 0;
      }

      this.isTouchingSurface = true;
      this.contactNormal.copy(bestNormal);
      this.isFloorLike = bestNormal.y >= 0.58;
      this.surfaceVelocity.copy(bestSurfVel);
      this.ridingBlockId =
        this.isFloorLike && this.jumpLockoutTimer <= 0 && this.recoilDetachTimer <= 0
          ? touchedBlock.id
          : -1;
      this.lastTouchedBlockId = touchedBlock.id;

      if (this.jumpLockoutTimer <= 0) {
        this.coyoteTimer = 0.17;
        this.coyoteNormal.copy(bestNormal);
        this.coyoteSurfaceVel.copy(bestSurfVel);
      }

      callbacks.onSurfaceTouch(isNewTouch, bestNormal, touchedBlock);
    } else {
      this.isTouchingSurface = false;
      this.isFloorLike = false;
      this.surfaceVelocity.set(0, 0, 0);
      this.ridingBlockId = -1;
    }

    this.wasTouchingLastFrame = frameTouched;

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && this.jumpLockoutTimer <= 0) {
      this.performJump(callbacks);
    }

    let targetRoll = -moveR * 0.025;
    if (this.isTouchingSurface && !this.isFloorLike) {
      const wallSide = this.contactNormal.dot(this._right);
      targetRoll += wallSide * 0.11;
    } else if (this.isSliding && this.isTouchingSurface) {
      targetRoll += 0.045;
    }
    this.cameraRoll = THREE.MathUtils.lerp(
      this.cameraRoll,
      targetRoll,
      1 - Math.exp(-12 * clampedDt)
    );
  }

  /** Com carona, `vel` é relativa: a direção de entrada se mede no mundo. */
  private leaveReturnedBlock(
    block: OBBBlock,
    sphereOffsets: number[],
    carrier: OBBBlock | null
  ): boolean {
    const exit = pushBodyOutOfBlock(this.pos, sphereOffsets, PLAYER_RADIUS, block);
    if (!exit) return false;
    this._relVel.copy(this.vel);
    if (carrier) this._relVel.add(this.surfaceVelocity);
    const inward = this._relVel.dot(exit);
    if (inward < 0) this.vel.addScaledVector(exit, -inward);
    return true;
  }

  private applyFloorMovement(dt: number): void {
    const friction = this.isSliding
      ? SLIDE_FRICTION
      : this.landingGraceTimer > 0
        ? GROUND_FRICTION * 0.16
        : GROUND_FRICTION;

    this._relVel.subVectors(this.vel, this.surfaceVelocity);
    const relSpeed = this._relVel.length();
    if (relSpeed > 0.001) {
      const drop = relSpeed * friction * dt;
      const newSpeed = Math.max(0, relSpeed - drop);
      this._relVel.multiplyScalar(newSpeed / relSpeed);
    }

    if (this._wishDir.lengthSq() > 0) {
      const intoPlane = this._wishDir.dot(this.contactNormal);
      const planeDir = this._wishDir
        .clone()
        .addScaledVector(this.contactNormal, -intoPlane)
        .normalize();

      const wishSpeed = this.isSliding ? RUN_SPEED * 0.45 : RUN_SPEED;
      const currentSpeed = this._relVel.dot(planeDir);
      const addSpeed = wishSpeed - currentSpeed;
      if (addSpeed > 0) {
        const accelSpeed = Math.min(addSpeed, GROUND_ACCEL * dt * wishSpeed * 0.12);
        this._relVel.addScaledVector(planeDir, accelSpeed);
      }
    }

    this.vel.addVectors(this.surfaceVelocity, this._relVel);
  }

  private applyAirMovement(dt: number): void {
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const isBallistic = this.ballisticLockTimer > 0;
    // Sniper ballistic lock strips away overspeed braking and air steering ("acerta ou morre"!)
    const baseDrag = isBallistic ? 0.008 : this.mode === 'speed' ? 0.022 : AIR_DRAG;
    const extraOverspeedDrag =
      !isBallistic && this.mode === 'contest' && horizSpeed > 26
        ? (horizSpeed - 26) * 0.032
        : 0;
    const totalDrag = baseDrag + extraOverspeedDrag;

    if (totalDrag > 0) {
      const factor = 1 / (1 + totalDrag * dt);
      this.vel.x *= factor;
      this.vel.z *= factor;
    }

    if (this._wishDir.lengthSq() > 0) {
      // Vale o contato do quadro anterior: update() só o recalcula depois deste passo.
      const isFree = !this.isTouchingSurface;
      if (isFree && !isBallistic) this.turnVelocityTowardWish(dt);
      const accel = isBallistic ? BALLISTIC_AIR_ACCEL : isFree ? AIR_ACCEL : WALL_AIR_ACCEL;
      const currentSpeed = this.vel.x * this._wishDir.x + this.vel.z * this._wishDir.z;
      const addSpeed = AIR_WISH_SPEED - currentSpeed;
      if (addSpeed > 0) {
        const accelSpeed = Math.min(addSpeed, accel * dt);
        this.vel.x += this._wishDir.x * accelSpeed;
        this.vel.z += this._wishDir.z * accelSpeed;
      }
    }
  }

  /** Gira a velocidade horizontal para a direção pedida, sem mudar o módulo. */
  private turnVelocityTowardWish(dt: number): void {
    const { x, z } = this.vel;
    if (Math.hypot(x, z) <= AIR_WISH_SPEED) return;
    const cross = x * this._wishDir.z - z * this._wishDir.x;
    const dot = x * this._wishDir.x + z * this._wishDir.z;
    const angle = Math.atan2(Math.abs(cross), dot);
    if (angle > AIR_TURN_MAX_ANGLE) return;

    const step = Math.sign(cross) * Math.min(angle, AIR_TURN_RATE * dt);
    const cos = Math.cos(step);
    const sin = Math.sin(step);
    this.vel.x = x * cos - z * sin;
    this.vel.z = x * sin + z * cos;
  }

  private performJump(callbacks: PlayerCallbacks): void {
    this.jumpBufferTimer = 0;
    this.coyoteTimer = 0;
    this.jumpLockoutTimer = 0.13;
    this.isTouchingSurface = false;
    this.ridingBlockId = -1;

    const n = this.coyoteNormal;
    const sv = this.coyoteSurfaceVel;
    const isWallJump = n.y < 0.65;

    if (!isWallJump) {
      // Floor / moving platform jump: preserve full platform horizontal velocity + upward lift!
      const baseUp = Math.max(this.vel.y, sv.y);
      this.vel.y = baseUp + JUMP_VELOCITY;
      this.vel.x += n.x * 3.2;
      this.vel.z += n.z * 3.2;
    } else {
      if (this.vel.y < Math.max(0, sv.y)) {
        this.vel.y = Math.max(0, sv.y);
      }
      this._relVel.subVectors(this.vel, sv);
      const relIntoWall = this._relVel.dot(n);
      if (relIntoWall < 0) {
        this.vel.addScaledVector(n, -relIntoWall);
      }

      this.vel.x += sv.x * 0.35;
      this.vel.z += sv.z * 0.35;

      if (n.y >= -0.25) {
        this.vel.x += n.x * WALL_JUMP_PUSH;
        this.vel.z += n.z * WALL_JUMP_PUSH;
        this.vel.y = Math.max(
          this.vel.y * 0.55 + WALL_JUMP_UP,
          WALL_JUMP_UP + Math.max(0, sv.y * 0.6)
        );
      } else {
        const horizLen = Math.hypot(n.x, n.z);
        if (horizLen > 0.05) {
          this.vel.x += (n.x / horizLen) * (WALL_JUMP_PUSH * 0.88);
          this.vel.z += (n.z / horizLen) * (WALL_JUMP_PUSH * 0.88);
        }
        this.vel.y = Math.max(this.vel.y, WALL_JUMP_UP * 0.9);
      }
    }

    callbacks.onJump(isWallJump, n);
  }
}
