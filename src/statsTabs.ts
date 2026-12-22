import { LEVELS } from './levels';
import { rankMedal } from './medals';
import type { StatsMode, StatsRecord } from './playerStats';
import { averageFinish, formatPlayTime, formatRate, NO_VALUE, sumMaps, Tile } from './statsSummary';

export interface Cell {
  text: string;
  className?: string;
}

export interface TabView {
  tiles: Tile[];
  columns: string[];
  rows: Cell[][];
}

export interface PersonalBests {
  readLevelBest: (mode: 'contest' | 'speed', levelId: string) => number | null;
  readEndlessBest: () => number;
}

const SOLO_COLUMNS = [
  'FASE',
  'RECORDE',
  'MEDALHA',
  'TENTATIVAS',
  'CONCLUSÕES',
  'QUEDAS',
  'TEMPO MÉDIO',
  'TEMPO JOGADO',
];

function formatSeconds(seconds: number | null): string {
  return seconds === null ? NO_VALUE : `${seconds.toFixed(3)}s`;
}

function toCells(texts: string[]): Cell[] {
  return texts.map((text) => ({ text }));
}

function buildSoloTab(mode: 'contest' | 'speed', record: StatsRecord, bests: PersonalBests): TabView {
  const rows = LEVELS.map((level) => {
    const stats = record.maps[`${mode}_${level.id}`];
    const best = bests.readLevelBest(mode, level.id);
    const medal = best === null ? null : rankMedal(best, level.medals);
    const counts = stats
      ? [String(stats.attempts), String(stats.finishes), String(stats.falls)]
      : [NO_VALUE, NO_VALUE, NO_VALUE];
    return [
      { text: `${level.code} ${level.name}` },
      { text: formatSeconds(best) },
      { text: medal?.letter ?? NO_VALUE, className: medal ? `medal ${medal.className}` : '' },
      ...toCells(counts),
      { text: formatSeconds(averageFinish(stats)) },
      { text: stats ? formatPlayTime(stats.seconds) : NO_VALUE },
    ];
  });
  return { tiles: [], columns: SOLO_COLUMNS, rows };
}

function buildEndlessTab(record: StatsRecord, bests: PersonalBests): TabView {
  const best = bests.readEndlessBest();
  const runs = sumMaps(record, 'attempts', 'endless');
  const seconds = sumMaps(record, 'seconds', 'endless');
  const tiles: Tile[] = [
    ['RECORDE', best > 0 ? String(best) : NO_VALUE],
    ['CORRIDAS', String(runs)],
    ['SALAS VENCIDAS', String(record.roomsCleared)],
    ['MÉDIA POR CORRIDA', runs > 0 ? (record.roomsCleared / runs).toFixed(1) : NO_VALUE],
    ['QUEDAS', String(sumMaps(record, 'falls', 'endless'))],
    ['TEMPO JOGADO', runs > 0 ? formatPlayTime(seconds) : NO_VALUE],
  ];
  return { tiles, columns: [], rows: [] };
}

function buildMultiplayerTab(record: StatsRecord): TabView {
  const races = sumMaps(record, 'attempts', 'multiplayer');
  const wins = sumMaps(record, 'finishes', 'multiplayer');
  const tiles: Tile[] = [
    ['CORRIDAS', String(races)],
    ['VITÓRIAS', String(wins)],
    ['% DE VITÓRIAS', formatRate(wins, races)],
    ['DERRUBADAS', String(record.knockouts)],
    ['QUEDAS', String(sumMaps(record, 'falls', 'multiplayer'))],
  ];
  const rows = LEVELS.map((level) => {
    const stats = record.maps[`multiplayer_${level.id}`];
    return toCells([
      `${level.code} ${level.name}`,
      stats ? String(stats.attempts) : NO_VALUE,
      stats ? String(stats.finishes) : NO_VALUE,
    ]);
  });
  return { tiles, columns: ['FASE', 'CORRIDAS', 'VITÓRIAS'], rows };
}

export function buildTab(mode: StatsMode, record: StatsRecord, bests: PersonalBests): TabView {
  if (mode === 'endless') return buildEndlessTab(record, bests);
  if (mode === 'multiplayer') return buildMultiplayerTab(record);
  return buildSoloTab(mode, record, bests);
}
