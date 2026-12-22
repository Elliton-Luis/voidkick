import { formatRooms } from './endlessScreen';
import { LEVELS } from './levels';
import type { HistoryEntry, MapStats, StatsMode, StatsRecord } from './playerStats';
import { WeaponId } from './types';
import { WEAPON_ORDER, WEAPON_SPECS } from './weapons';

export const NO_VALUE = '–';
const RECENT_LIMIT = 10;
const MS_TO_KMH = 3.6;

export type Tile = [label: string, value: string];

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatPlayTime(seconds: number): string {
  const whole = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  if (whole < 60) return `${whole}s`;
  const minutes = Math.floor(whole / 60);
  if (minutes < 60) return `${minutes}min`;
  return `${Math.floor(minutes / 60)}h ${padTwo(minutes % 60)}min`;
}

export function formatRate(part: number, total: number): string {
  return total > 0 ? `${Math.round((part / total) * 100)}%` : NO_VALUE;
}

export function averageFinish(stats: MapStats | undefined): number | null {
  return stats && stats.finishes > 0 ? stats.finishSeconds / stats.finishes : null;
}

export function favoriteWeapon(shots: Record<WeaponId, number>): WeaponId | null {
  let favorite: WeaponId | null = null;
  for (const id of WEAPON_ORDER) {
    if (shots[id] > (favorite ? shots[favorite] : 0)) favorite = id;
  }
  return favorite;
}

/** Soma um campo de todas as fases; com `mode`, só as daquele modo. */
export function sumMaps(record: StatsRecord, field: keyof MapStats, mode?: StatsMode): number {
  let total = 0;
  for (const [key, stats] of Object.entries(record.maps)) {
    if (!mode || key.startsWith(`${mode}_`)) total += stats[field];
  }
  return total;
}

export function buildTopTiles(record: StatsRecord): Tile[] {
  const weapon = favoriteWeapon(record.shots);
  const shots = WEAPON_ORDER.reduce((total, id) => total + record.shots[id], 0);
  return [
    ['TEMPO JOGADO', formatPlayTime(record.seconds)],
    ['TENTATIVAS', String(sumMaps(record, 'attempts'))],
    ['CONCLUSÕES', String(sumMaps(record, 'finishes'))],
    ['QUEDAS', String(sumMaps(record, 'falls'))],
    ['PULOS', String(record.jumps)],
    ['TIROS', String(shots)],
    ['VEL. MÁXIMA', `${Math.round(record.topSpeed * MS_TO_KMH)} KM/H`],
    ['ARMA FAVORITA', weapon ? WEAPON_SPECS[weapon].name : NO_VALUE],
  ];
}

function formatDate(at: number): string {
  const date = new Date(at);
  const day = `${padTwo(date.getDate())}/${padTwo(date.getMonth() + 1)}`;
  return `${day} ${padTwo(date.getHours())}:${padTwo(date.getMinutes())}`;
}

function formatMapName(mapId: string): string {
  if (mapId === 'endless') return 'INFINITO';
  const level = LEVELS.find((lvl) => lvl.id === mapId);
  return level ? `${level.code} ${level.name}` : mapId;
}

function formatResult(entry: HistoryEntry): string {
  if (entry.result === 'win') return 'VITÓRIA';
  if (entry.result === 'loss') return 'DERROTA';
  if (entry.result === 'endless') return formatRooms(entry.rooms ?? 0);
  return `${entry.seconds.toFixed(3)}s`;
}

/** As partidas mais novas do modo: data, fase, resultado e marca de recorde. */
export function buildRecentRows(record: StatsRecord, mode: StatsMode): string[][] {
  return record.history
    .filter((entry) => entry.mode === mode)
    .slice(0, RECENT_LIMIT)
    .map((entry) => [
      formatDate(entry.at),
      formatMapName(entry.mapId),
      formatResult(entry),
      entry.isRecord ? 'RECORDE' : '',
    ]);
}
