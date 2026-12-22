import { WeaponId } from './types';
import { WEAPON_ORDER } from './weapons';

export interface PlayerStateRecord {
  netId: number;
  sequence: number;
  position: [number, number, number];
  velocity: [number, number, number];
  yaw: number;
  pitch: number;
  weapon: WeaponId;
  isSliding: boolean;
}

export const STATE_RECORD_BYTES = 27;

const FORMAT_VERSION = 1;
const HEADER_BYTES = 2;
const MAX_RECORDS = 255;
const VELOCITY_SCALE = 100;
const PITCH_SCALE = 10000;
const INT16_LIMIT = 32767;
const FULL_TURN = Math.PI * 2;
const YAW_STEPS = 65536;
const WEAPON_MASK = 0b0111;
const SLIDING_BIT = 0b1000;
const SEQUENCE_HALF_RANGE = 32767;

function toInt16(value: number, scale: number): number {
  return Math.max(-INT16_LIMIT, Math.min(INT16_LIMIT, Math.round(value * scale)));
}

function toYawSteps(yaw: number): number {
  const turn = ((yaw % FULL_TURN) + FULL_TURN) % FULL_TURN;
  return Math.round((turn / FULL_TURN) * YAW_STEPS) % YAW_STEPS;
}

function writeRecord(view: DataView, offset: number, record: PlayerStateRecord): void {
  view.setUint16(offset, record.netId, true);
  view.setUint16(offset + 2, record.sequence, true);
  for (let axis = 0; axis < 3; axis++) {
    view.setFloat32(offset + 4 + axis * 4, record.position[axis], true);
    view.setInt16(offset + 16 + axis * 2, toInt16(record.velocity[axis], VELOCITY_SCALE), true);
  }
  view.setUint16(offset + 22, toYawSteps(record.yaw), true);
  view.setInt16(offset + 24, toInt16(record.pitch, PITCH_SCALE), true);
  const slidingBit = record.isSliding ? SLIDING_BIT : 0;
  view.setUint8(offset + 26, WEAPON_ORDER.indexOf(record.weapon) | slidingBit);
}

function readRecord(view: DataView, offset: number): PlayerStateRecord | null {
  const flags = view.getUint8(offset + 26);
  const weapon = WEAPON_ORDER[flags & WEAPON_MASK];
  const position: [number, number, number] = [
    view.getFloat32(offset + 4, true),
    view.getFloat32(offset + 8, true),
    view.getFloat32(offset + 12, true),
  ];
  if (!weapon || !position.every(Number.isFinite)) return null;
  return {
    netId: view.getUint16(offset, true),
    sequence: view.getUint16(offset + 2, true),
    position,
    velocity: [
      view.getInt16(offset + 16, true) / VELOCITY_SCALE,
      view.getInt16(offset + 18, true) / VELOCITY_SCALE,
      view.getInt16(offset + 20, true) / VELOCITY_SCALE,
    ],
    yaw: (view.getUint16(offset + 22, true) / YAW_STEPS) * FULL_TURN,
    pitch: view.getInt16(offset + 24, true) / PITCH_SCALE,
    weapon,
    isSliding: (flags & SLIDING_BIT) !== 0,
  };
}

export function encodePlayerStates(records: PlayerStateRecord[]): ArrayBuffer {
  const count = Math.min(records.length, MAX_RECORDS);
  const buffer = new ArrayBuffer(HEADER_BYTES + count * STATE_RECORD_BYTES);
  const view = new DataView(buffer);
  view.setUint8(0, FORMAT_VERSION);
  view.setUint8(1, count);
  for (let i = 0; i < count; i++) {
    writeRecord(view, HEADER_BYTES + i * STATE_RECORD_BYTES, records[i]);
  }
  return buffer;
}

export function decodePlayerStates(buffer: ArrayBuffer): PlayerStateRecord[] | null {
  if (buffer.byteLength < HEADER_BYTES) return null;
  const view = new DataView(buffer);
  const count = view.getUint8(1);
  if (view.getUint8(0) !== FORMAT_VERSION) return null;
  if (buffer.byteLength !== HEADER_BYTES + count * STATE_RECORD_BYTES) return null;

  const records: PlayerStateRecord[] = [];
  for (let i = 0; i < count; i++) {
    const record = readRecord(view, HEADER_BYTES + i * STATE_RECORD_BYTES);
    if (!record) return null;
    records.push(record);
  }
  return records;
}

export function isNewerSequence(candidate: number, current: number): boolean {
  const ahead = (candidate - current) & 0xffff;
  return ahead >= 1 && ahead <= SEQUENCE_HALF_RANGE;
}
