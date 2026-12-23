import * as THREE from 'three';
import { updateBlockTraits } from './blockTraits';
import { BlockDef, OBBBlock, RayHit } from './types';

const _localCenter = new THREE.Vector3();
const _closest = new THREE.Vector3();
const _diff = new THREE.Vector3();
const _localNormal = new THREE.Vector3();
const _worldNormal = new THREE.Vector3();
const _eulerTemp = new THREE.Euler(0, 0, 0, 'YXZ');
const _rVec = new THREE.Vector3();
const _rotVel = new THREE.Vector3();

const _rayLocalOrigin = new THREE.Vector3();
const _rayLocalDir = new THREE.Vector3();
const _localRay = new THREE.Ray();
const _localBox = new THREE.Box3();
const _hitLocalPoint = new THREE.Vector3();

export function createOBBBlocks(defs: BlockDef[]): OBBBlock[] {
  return defs.map((def, idx) => {
    const basePos = new THREE.Vector3(...def.pos);
    const pos = basePos.clone();
    const size = new THREE.Vector3(...def.size);
    const halfSize = size.clone().multiplyScalar(0.5);
    const rotDeg = def.rot ?? [0, 0, 0];
    const baseEuler = new THREE.Euler(
      THREE.MathUtils.degToRad(rotDeg[0]),
      THREE.MathUtils.degToRad(rotDeg[1]),
      THREE.MathUtils.degToRad(rotDeg[2]),
      'YXZ'
    );
    const quat = new THREE.Quaternion().setFromEuler(baseEuler);
    const invQuat = quat.clone().invert();
    const boundingRadius = halfSize.length();

    const defaultKind = def.motion ? 'moving' : 'normal';

    const block: OBBBlock = {
      id: idx,
      basePos,
      baseEuler,
      pos,
      size,
      halfSize,
      quat,
      invQuat,
      kind: def.kind ?? defaultKind,
      boundingRadius,
      motion: def.motion,
      linearVel: new THREE.Vector3(),
      angularVel: new THREE.Vector3(),
      trait: def.trait,
      isSolid: true,
      scale: 1,
      touchedAt: null,
      baseSize: size.clone(),
    };

    // Initialize at t = 0
    updateSingleOBBMotion(block, 0);
    updateBlockTraits([block], 0);
    return block;
  });
}

/**
 * Deterministically evaluates moving & spinning OBB transforms and exact analytical velocities at time `timeSec`.
 */
export function updateSingleOBBMotion(block: OBBBlock, timeSec: number): void {
  if (!block.motion) return;

  const m = block.motion;

  // Linear sinusoidal oscillation: pos(t) = basePos + offset * sin(omega * t + phase)
  if (m.offset) {
    const period = Math.max(0.4, m.period ?? 5.0);
    const omega = (Math.PI * 2) / period;
    const phase = THREE.MathUtils.degToRad(m.phaseDeg ?? 0);
    const angle = omega * timeSec + phase;
    const s = Math.sin(angle);
    const c = Math.cos(angle);

    block.pos.set(
      block.basePos.x + m.offset[0] * s,
      block.basePos.y + m.offset[1] * s,
      block.basePos.z + m.offset[2] * s
    );
    block.linearVel.set(
      m.offset[0] * omega * c,
      m.offset[1] * omega * c,
      m.offset[2] * omega * c
    );
  } else {
    block.pos.copy(block.basePos);
    block.linearVel.set(0, 0, 0);
  }

  // Continuous 3D rotation
  if (m.spinDeg) {
    const wx = THREE.MathUtils.degToRad(m.spinDeg[0]);
    const wy = THREE.MathUtils.degToRad(m.spinDeg[1]);
    const wz = THREE.MathUtils.degToRad(m.spinDeg[2]);
    _eulerTemp.set(
      block.baseEuler.x + wx * timeSec,
      block.baseEuler.y + wy * timeSec,
      block.baseEuler.z + wz * timeSec,
      'YXZ'
    );
    block.quat.setFromEuler(_eulerTemp);
    block.invQuat.copy(block.quat).invert();
    block.angularVel.set(wx, wy, wz);
  }
}

export function updateOBBBlocksMotion(blocks: OBBBlock[], timeSec: number): void {
  for (const b of blocks) {
    if (b.motion) {
      updateSingleOBBMotion(b, timeSec);
    }
  }
  updateBlockTraits(blocks, timeSec);
}

/**
 * Computes the exact world velocity of a point on a moving/rotating block.
 */
export function getBlockVelocityAtPoint(
  block: OBBBlock,
  worldPoint: THREE.Vector3,
  out = new THREE.Vector3()
): THREE.Vector3 {
  out.copy(block.linearVel);
  if (block.angularVel.lengthSq() > 1e-8) {
    _rVec.subVectors(worldPoint, block.pos);
    _rotVel.crossVectors(block.angularVel, _rVec);
    out.add(_rotVel);
  }
  return out;
}

/**
 * Analytical Sphere vs Oriented Bounding Box (OBB) test.
 * Detects both physical penetration (penetration > 0) and proximity within `margin`
 * so surface contact works reliably at any 3D block angle.
 */
export function testSphereOBB(
  sphereCenter: THREE.Vector3,
  radius: number,
  margin: number,
  block: OBBBlock,
  outNormal: THREE.Vector3,
  outClosestWorld?: THREE.Vector3
): number | null {
  if (!block.isSolid) return null;
  const maxReach = radius + margin + block.boundingRadius;
  if (sphereCenter.distanceToSquared(block.pos) > maxReach * maxReach) {
    return null;
  }

  _localCenter.subVectors(sphereCenter, block.pos).applyQuaternion(block.invQuat);

  const hx = block.halfSize.x;
  const hy = block.halfSize.y;
  const hz = block.halfSize.z;

  const expand = radius + margin;
  if (
    Math.abs(_localCenter.x) > hx + expand ||
    Math.abs(_localCenter.y) > hy + expand ||
    Math.abs(_localCenter.z) > hz + expand
  ) {
    return null;
  }

  _closest.set(
    THREE.MathUtils.clamp(_localCenter.x, -hx, hx),
    THREE.MathUtils.clamp(_localCenter.y, -hy, hy),
    THREE.MathUtils.clamp(_localCenter.z, -hz, hz)
  );

  _diff.subVectors(_localCenter, _closest);
  const distSq = _diff.lengthSq();
  const maxDist = radius + margin;

  if (distSq > maxDist * maxDist) {
    return null;
  }

  let penetration: number;

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    _localNormal.copy(_diff).multiplyScalar(1 / dist);
    penetration = radius - dist;
  } else {
    const dx = hx - Math.abs(_localCenter.x);
    const dy = hy - Math.abs(_localCenter.y);
    const dz = hz - Math.abs(_localCenter.z);

    if (dx <= dy && dx <= dz) {
      _localNormal.set(_localCenter.x >= 0 ? 1 : -1, 0, 0);
      penetration = radius + dx;
    } else if (dy <= dx && dy <= dz) {
      _localNormal.set(0, _localCenter.y >= 0 ? 1 : -1, 0);
      penetration = radius + dy;
    } else {
      _localNormal.set(0, 0, _localCenter.z >= 0 ? 1 : -1);
      penetration = radius + dz;
    }
  }

  _worldNormal.copy(_localNormal).applyQuaternion(block.quat).normalize();
  outNormal.copy(_worldNormal);

  if (outClosestWorld) {
    outClosestWorld.copy(_closest).applyQuaternion(block.quat).add(block.pos);
  }

  return penetration;
}

/**
 * Exact Ray vs OBB hitscan test across all blocks.
 */
export function raycastOBBBlocks(
  origin: THREE.Vector3,
  direction: THREE.Vector3,
  maxDistance: number,
  blocks: OBBBlock[]
): RayHit | null {
  let bestHit: RayHit | null = null;
  let bestDist = maxDistance;

  for (const block of blocks) {
    if (!block.isSolid) continue;
    _rayLocalOrigin.subVectors(origin, block.pos).applyQuaternion(block.invQuat);
    _rayLocalDir.copy(direction).applyQuaternion(block.invQuat).normalize();

    _localRay.origin.copy(_rayLocalOrigin);
    _localRay.direction.copy(_rayLocalDir);

    _localBox.min.copy(block.halfSize).negate();
    _localBox.max.copy(block.halfSize);

    const hit = _localRay.intersectBox(_localBox, _hitLocalPoint);
    if (!hit) continue;

    const dist = _rayLocalOrigin.distanceTo(_hitLocalPoint);
    if (dist > bestDist || dist < 0.01) continue;

    const eps = 1e-3;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    const dx = Math.abs(Math.abs(_hitLocalPoint.x) - block.halfSize.x);
    const dy = Math.abs(Math.abs(_hitLocalPoint.y) - block.halfSize.y);
    const dz = Math.abs(Math.abs(_hitLocalPoint.z) - block.halfSize.z);

    if (dx <= dy && dx <= dz && dx < eps + 0.05) {
      nx = Math.sign(_hitLocalPoint.x) || 1;
    } else if (dy <= dx && dy <= dz && dy < eps + 0.05) {
      ny = Math.sign(_hitLocalPoint.y) || 1;
    } else {
      nz = Math.sign(_hitLocalPoint.z) || 1;
    }

    const worldPoint = _hitLocalPoint.clone().applyQuaternion(block.quat).add(block.pos);
    const worldNormal = new THREE.Vector3(nx, ny, nz).applyQuaternion(block.quat).normalize();

    bestDist = dist;
    bestHit = {
      point: worldPoint,
      normal: worldNormal,
      distance: dist,
      block,
    };
  }

  return bestHit;
}
