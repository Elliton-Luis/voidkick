import * as THREE from 'three';

export type BlockKind = 'start' | 'normal' | 'angled' | 'wall' | 'moving' | 'goal';

export interface BlockMotionDef {
  offset?: [number, number, number];
  period?: number;
  phaseDeg?: number;
  spinDeg?: [number, number, number];
}

export interface BlockDef {
  pos: [number, number, number];
  size: [number, number, number];
  rot?: [number, number, number];
  kind?: BlockKind;
  motion?: BlockMotionDef;
  /** Fora da rota principal: não recebe setas nem marcos. */
  isShortcut?: boolean;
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
  linearVel: THREE.Vector3;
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

export type WeaponId = 'sniper' | 'revolver' | 'shotgun' | 'pistol' | 'smg';

export type ThemeMode = 'dark' | 'light';

export type GameMode = 'contest' | 'speed' | 'multiplayer';

export interface RayHit {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  distance: number;
  block: OBBBlock;
}

export interface RemotePlayerTarget {
  id: string;
  pos: THREE.Vector3;
}

export interface PlayerHitResult {
  targetId: string;
  point: THREE.Vector3;
  direction: THREE.Vector3;
  distance: number;
}
