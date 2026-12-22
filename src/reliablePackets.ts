import { LEVELS } from './levels';
import type { MpMatchPhase, MpPlayerInfo } from './multiplayer';
import { MAX_PLAYERS } from './spawnGrid';
import { WeaponId } from './types';
import { ShotTraceEvent, WEAPON_ORDER } from './weapons';

type Vector3Tuple = [number, number, number];

export interface ShotPacket {
  t: 'shot';
  id: string;
  w: WeaponId;
  o: Vector3Tuple;
  e: Vector3Tuple[];
}

export type MpPacket =
  | { t: 'join'; name: string; color?: string }
  | { t: 'set_color'; color: string }
  | { t: 'room_full' }
  | { t: 'roster'; players: MpPlayerInfo[]; levelIndex: number; phase: MpMatchPhase }
  | { t: 'start_race'; levelIndex: number }
  | ShotPacket
  | {
      t: 'knock';
      targetId: string;
      attackerId: string;
      attackerName: string;
      imp: Vector3Tuple;
      stun: number;
      weapon: WeaponId;
    }
  | {
      t: 'void_ko';
      victimName: string;
      attackerId: string;
      attackerName: string;
      weapon: WeaponId;
    }
  | { t: 'claim_win'; id: string }
  | { t: 'winner'; winnerId: string; winnerName: string; players: MpPlayerInfo[] };

const CENTIMETERS_PER_METER = 100;
const MAX_TRACES_PER_SHOT = 32;
// Folga sobre o maior empurrão legítimo (69,5 e 1,15): um valor absurdo leva a posição a infinito.
const MAX_KNOCK_IMPULSE = 100;
const MAX_KNOCK_STUN_SEC = 2;

function toCentimeters([x, y, z]: Vector3Tuple): Vector3Tuple {
  return [
    Math.round(x * CENTIMETERS_PER_METER),
    Math.round(y * CENTIMETERS_PER_METER),
    Math.round(z * CENTIMETERS_PER_METER),
  ];
}

function toMeters([x, y, z]: Vector3Tuple): Vector3Tuple {
  return [x / CENTIMETERS_PER_METER, y / CENTIMETERS_PER_METER, z / CENTIMETERS_PER_METER];
}

/** Todos os rastros de um tiro saem da mesma origem e da mesma arma. */
export function packShot(shooterId: string, traces: ShotTraceEvent[]): ShotPacket | null {
  if (traces.length === 0) return null;
  return {
    t: 'shot',
    id: shooterId,
    w: traces[0].weapon,
    o: toCentimeters(traces[0].start),
    e: traces.map((trace) => toCentimeters(trace.end)),
  };
}

export function unpackShotTraces(packet: ShotPacket): ShotTraceEvent[] {
  const start = toMeters(packet.o);
  return packet.e.map((end) => ({ start, end: toMeters(end), weapon: packet.w }));
}

const isText = (value: unknown): boolean => typeof value === 'string';
const isHexColor = (value: unknown): boolean =>
  typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
const isNumber = (value: unknown): boolean => Number.isFinite(value);
const isWeapon = (value: unknown): boolean => WEAPON_ORDER.includes(value as WeaponId);
const isVector = (value: unknown): boolean =>
  Array.isArray(value) && value.length === 3 && value.every(isNumber);

const isLevelIndex = (value: unknown): boolean =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < LEVELS.length;
const isKnockImpulse = (value: unknown): boolean =>
  isVector(value) && (value as number[]).every((axis) => Math.abs(axis) <= MAX_KNOCK_IMPULSE);
const isKnockStun = (value: unknown): boolean =>
  isNumber(value) && (value as number) >= 0 && (value as number) <= MAX_KNOCK_STUN_SEC;

function isPlayer(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    isText(p.id) && isText(p.name) && isHexColor(p.color) &&
    isNumber(p.wins) && isNumber(p.slotIndex) && isNumber(p.netId)
  );
}

const isPlayerList = (value: unknown): boolean =>
  Array.isArray(value) && value.length <= MAX_PLAYERS && value.every(isPlayer);

const PACKET_CHECKS: Record<MpPacket['t'], (p: Record<string, unknown>) => boolean> = {
  join: (p) => isText(p.name) && (p.color === undefined || isHexColor(p.color)),
  set_color: (p) => isHexColor(p.color),
  room_full: () => true,
  roster: (p) => isPlayerList(p.players) && isLevelIndex(p.levelIndex),
  start_race: (p) => isLevelIndex(p.levelIndex),
  shot: (p) =>
    isText(p.id) && isWeapon(p.w) && isVector(p.o) &&
    Array.isArray(p.e) && p.e.length <= MAX_TRACES_PER_SHOT && p.e.every(isVector),
  knock: (p) =>
    isText(p.targetId) && isText(p.attackerId) && isText(p.attackerName) && isKnockImpulse(p.imp) &&
    isKnockStun(p.stun) && isWeapon(p.weapon),
  void_ko: (p) =>
    isText(p.victimName) && isText(p.attackerId) && isText(p.attackerName) && isWeapon(p.weapon),
  claim_win: () => true,
  winner: (p) => isText(p.winnerId) && isText(p.winnerName) && isPlayerList(p.players),
};

/** Dado da rede não é confiável: devolve null para o que não tem o formato esperado. */
export function parseReliablePacket(raw: unknown): MpPacket | null {
  if (!raw || typeof raw !== 'object') return null;
  const packet = raw as Record<string, unknown>;
  const type = packet.t as MpPacket['t'];
  if (!Object.hasOwn(PACKET_CHECKS, type)) return null;
  return PACKET_CHECKS[type](packet) ? (raw as MpPacket) : null;
}
