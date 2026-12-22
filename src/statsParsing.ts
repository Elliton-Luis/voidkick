import type { HistoryEntry, MapStats, StatsRecord } from './playerStats';
import { WeaponId } from './types';

const MODES = ['contest', 'speed', 'endless', 'multiplayer'];
const RESULTS = ['finish', 'win', 'loss', 'endless'];
// Só aceita chave com modo conhecido: `__proto__` e `constructor` ficam de fora.
const MAP_KEY_PATTERN = /^(contest|speed|endless|multiplayer)_/;

export function isAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function toAmount(value: unknown): number {
  return isAmount(value) ? value : 0;
}

function toFields(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

export function emptyMapStats(): MapStats {
  return { attempts: 0, finishes: 0, falls: 0, seconds: 0, finishSeconds: 0 };
}

function parseShots(value: unknown): Record<WeaponId, number> {
  const fields = toFields(value);
  return {
    sniper: toAmount(fields.sniper),
    revolver: toAmount(fields.revolver),
    shotgun: toAmount(fields.shotgun),
    pistol: toAmount(fields.pistol),
    smg: toAmount(fields.smg),
  };
}

function parseMaps(value: unknown): Record<string, MapStats> {
  const maps: Record<string, MapStats> = {};
  for (const [key, stored] of Object.entries(toFields(value))) {
    if (!MAP_KEY_PATTERN.test(key)) continue;
    const fields = toFields(stored);
    maps[key] = {
      attempts: toAmount(fields.attempts),
      finishes: toAmount(fields.finishes),
      falls: toAmount(fields.falls),
      seconds: toAmount(fields.seconds),
      finishSeconds: toAmount(fields.finishSeconds),
    };
  }
  return maps;
}

/** Entrada sem modo, fase ou resultado válido não tem o que mostrar: sai da lista. */
function parseHistoryEntry(value: unknown): HistoryEntry[] {
  const { at, mode, mapId, seconds, result, rooms, isRecord } = toFields(value);
  if (typeof mapId !== 'string') return [];
  if (!MODES.includes(mode as string) || !RESULTS.includes(result as string)) return [];
  const entry: HistoryEntry = {
    at: toAmount(at),
    mode: mode as HistoryEntry['mode'],
    mapId,
    seconds: toAmount(seconds),
    result: result as HistoryEntry['result'],
    isRecord: isRecord === true,
  };
  if (isAmount(rooms)) entry.rooms = rooms;
  return [entry];
}

function parseJson(raw: string | null): unknown {
  try {
    return JSON.parse(raw ?? '{}');
  } catch {
    return {};
  }
}

export function parseStatsRecord(raw: string | null, historySize: number): StatsRecord {
  const fields = toFields(parseJson(raw));
  const history = Array.isArray(fields.history) ? fields.history : [];
  return {
    since: toAmount(fields.since),
    seconds: toAmount(fields.seconds),
    jumps: toAmount(fields.jumps),
    topSpeed: toAmount(fields.topSpeed),
    knockouts: toAmount(fields.knockouts),
    roomsCleared: toAmount(fields.roomsCleared),
    shots: parseShots(fields.shots),
    maps: parseMaps(fields.maps),
    history: history.flatMap(parseHistoryEntry).slice(0, historySize),
  };
}
