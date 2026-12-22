import * as THREE from 'three';

export type BlockKind = 'start' | 'normal' | 'angled' | 'wall' | 'moving' | 'goal';

export interface BlockMotionDef {
  /** Oscillation amplitude vector [dx, dy, dz] around base `pos` (pos + offset * sin(omega * t + phase)) */
  offset?: [number, number, number];
  /** Full cycle period in seconds (default 5.0s) */
  period?: number;
  /** Initial phase in degrees (0..360) */
  phaseDeg?: number;
  /** Continuous rotation speed in degrees/sec [rx, ry, rz] */
  spinDeg?: [number, number, number];
}

export interface BlockDef {
  pos: [number, number, number];
  size: [number, number, number];
  /** Euler angles in DEGREES [pitchX, yawY, rollZ] */
  rot?: [number, number, number];
  kind?: BlockKind;
  motion?: BlockMotionDef;
}

export interface OBBBlock {
  id: number;
  basePos: THREE.Vector3;
  baseEuler: THREE.Euler;
  pos: THREE.Vector3;
  size: THREE.Vector3;
  halfSize: THREE.Vector3;
  quat: THREE.Quaternion;
  invQuat: THREE.Quaternion;
  kind: BlockKind;
  boundingRadius: number;
  motion?: BlockMotionDef;
  /** Current world linear velocity of block center (m/s) */
  linearVel: THREE.Vector3;
  /** Current world angular velocity vector (rad/s) */
  angularVel: THREE.Vector3;
}

export interface LevelDef {
  id: string;
  index: number;
  code: string;
  name: string;
  description: string;
  spawnPos: [number, number, number];
  spawnYawDeg: number;
  goalPos: [number, number, number];
  goalRadius: number;
  voidY: number;
  medals: {
    gold: number;
    silver: number;
    bronze: number;
  };
  blocks: BlockDef[];
}

export type WeaponId = 'shotgun' | 'smg' | 'revolver' | 'pistol';

export type ThemeMode = 'dark' | 'light';

export type GameMode = 'speed' | 'contest';

export interface RayHit {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  distance: number;
  block: OBBBlock;
}
