import * as THREE from 'three';

export type BlockKind = 'start' | 'normal' | 'angled' | 'wall' | 'moving' | 'goal' | 'hazard';

export interface BlockMotionDef {
  offset?: [number, number, number];
  period?: number;
  phaseDeg?: number;
  spinDeg?: [number, number, number];
}

export type BlockTrait =
  | { type: 'blink'; solidSec: number; goneSec: number; phaseSec?: number }
  | { type: 'shrink'; minScale: number; period: number; phaseDeg?: number }
  | { type: 'crumble'; holdSec: number; goneSec: number };

export interface BlockDef {
  pos: [number, number, number];
  size: [number, number, number];
  rot?: [number, number, number];
  kind?: BlockKind;
  motion?: BlockMotionDef;
  trait?: BlockTrait;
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
  trait?: BlockTrait;
  isSolid: boolean;
  /** Escala atual em X e Z. */
  scale: number;
  touchedAt: number | null;
  baseSize: THREE.Vector3;
}

export type ObjectiveKind = 'core' | 'target' | 'pad';

export interface ObjectiveDef {
  kind: ObjectiveKind;
  pos: [number, number, number];
  /** Vaivém em X. */
  sway?: { distance: number; period: number };
  /**
   * Índice em `LevelDef.blocks` do bloco que cumpre o objetivo ao toque.
   * No `pad`, `pos` é o centro do bloco. No `core`, é a ilha embaixo dele (opcional).
   */
  blockIndex?: number;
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
  /** O portal só abre com todos cumpridos. */
  objectives?: ObjectiveDef[];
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
  /** Multiplica o raio e a meia altura do acerto. */
  scale?: number;
}

export interface PlayerHitResult {
  targetId: string;
  point: THREE.Vector3;
  direction: THREE.Vector3;
  distance: number;
}
