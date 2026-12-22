import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import type { HistoryEntry, MapStats, StatsMode, StatsRecord } from '../src/playerStats';
import { buildRecentRows, buildTopTiles, type Tile } from '../src/statsSummary';
import { buildTab, type PersonalBests, type TabView } from '../src/statsTabs';

const NONE = '–';
const NO_BESTS: PersonalBests = { readLevelBest: () => null, readEndlessBest: () => 0 };
const FIRST = LEVELS[0];

function record(changes: Partial<StatsRecord> = {}): StatsRecord {
  return {
    since: 0,
    seconds: 0,
    jumps: 0,
    topSpeed: 0,
    knockouts: 0,
    roomsCleared: 0,
    shots: { sniper: 0, revolver: 0, shotgun: 0, pistol: 0, smg: 0 },
    maps: {},
    history: [],
    ...changes,
  };
}

function map(changes: Partial<MapStats>): MapStats {
  return { attempts: 0, finishes: 0, falls: 0, seconds: 0, finishSeconds: 0, ...changes };
}

function entry(day: number, mode: StatsMode = 'contest', isRecord = false): HistoryEntry {
  const at = new Date(2026, 11, day, 14, 30).getTime();
  return { at, mode, mapId: FIRST.id, seconds: 12, result: 'finish', isRecord };
}

const valuesOf = (tiles: Tile[]) => Object.fromEntries(tiles);

function rowByColumn(view: TabView, index: number) {
  return Object.fromEntries(view.columns.map((column, at) => [column, view.rows[index][at].text]));
}

describe('task 14 comp. 14: resumo no topo', () => {
  it('soma os totais de todos os modos', () => {
    const tiles = buildTopTiles(
      record({
        seconds: 11220,
        jumps: 41,
        topSpeed: 10,
        shots: { sniper: 1, revolver: 0, shotgun: 0, pistol: 5, smg: 2 },
        maps: {
          contest_lvl_1: map({ attempts: 2, finishes: 1, falls: 3 }),
          speed_lvl_2: map({ attempts: 4, finishes: 2, falls: 1 }),
          endless_endless: map({ attempts: 1, falls: 5 }),
          multiplayer_lvl_1: map({ attempts: 3, finishes: 1 }),
        },
      }),
    );
    expect(valuesOf(tiles)).toEqual({
      'TEMPO JOGADO': '3h 07min',
      TENTATIVAS: '10',
      'CONCLUSÕES': '4',
      QUEDAS: '9',
      PULOS: '41',
      TIROS: '8',
      'VEL. MÁXIMA': expect.stringMatching(/^36( km\/h)?$/i),
      'ARMA FAVORITA': 'PISTOLA',
    });
  });

  it('comp. 17: sem tiro a arma favorita e um traco', () => {
    expect(valuesOf(buildTopTiles(record()))['ARMA FAVORITA']).toBe(NONE);
  });
});

describe('task 14 comp. 15 e 17: abas de fases', () => {
  it.each(['contest', 'speed'] as const)('aba %s tem as colunas e uma linha por fase', (mode) => {
    const view = buildTab(mode, record(), NO_BESTS);
    expect(view.columns).toEqual([
      'FASE', 'RECORDE', 'MEDALHA', 'TENTATIVAS', 'CONCLUSÕES', 'QUEDAS', 'TEMPO MÉDIO', 'TEMPO JOGADO',
    ]);
    expect(view.rows).toHaveLength(LEVELS.length);
  });

  it('fase sem dado mostra traco em toda celula menos FASE', () => {
    const view = buildTab('contest', record(), NO_BESTS);
    expect(view.rows[0].slice(1).map((cell) => cell.text)).toEqual(Array(7).fill(NONE));
  });

  it('linha usa os numeros e o recorde do proprio modo', () => {
    const bests: PersonalBests = {
      readLevelBest: (mode, levelId) => (mode === 'speed' && levelId === FIRST.id ? FIRST.medals.gold : null),
      readEndlessBest: () => 0,
    };
    const data = record({
      maps: {
        [`speed_${FIRST.id}`]: map({ attempts: 7, finishes: 2, falls: 3, seconds: 720, finishSeconds: 90 }),
        [`contest_${FIRST.id}`]: map({ attempts: 99 }),
      },
    });
    const row = rowByColumn(buildTab('speed', data, bests), 0);
    expect(row).toMatchObject({ MEDALHA: 'S', TENTATIVAS: '7', 'CONCLUSÕES': '2', QUEDAS: '3', 'TEMPO JOGADO': '12min' });
    expect(row['RECORDE']).not.toBe(NONE);
    expect(row['TEMPO MÉDIO']).toContain('45');
    expect(rowByColumn(buildTab('contest', data, bests), 0)).toMatchObject({ RECORDE: NONE, MEDALHA: NONE });
  });
});

describe('task 14 comp. 15 e 17: aba do Infinito', () => {
  it('mostra recorde, corridas, salas e media com 1 casa', () => {
    const data = record({
      roomsCleared: 7,
      maps: { endless_endless: map({ attempts: 2, falls: 4, seconds: 720 }), contest_lvl_1: map({ attempts: 50, falls: 50 }) },
    });
    const values = valuesOf(buildTab('endless', data, { ...NO_BESTS, readEndlessBest: () => 5 }).tiles);
    expect(values).toMatchObject({ CORRIDAS: '2', 'SALAS VENCIDAS': '7', QUEDAS: '4', 'TEMPO JOGADO': '12min' });
    expect(values['RECORDE']).toContain('5');
    expect(values['MÉDIA POR CORRIDA']).toMatch(/^3[.,]5$/);
  });

  it('sem corrida, recorde e media sao traco', () => {
    const values = valuesOf(buildTab('endless', record(), NO_BESTS).tiles);
    expect(values).toMatchObject({ RECORDE: NONE, 'MÉDIA POR CORRIDA': NONE });
  });
});

describe('task 14 comp. 15 e 17: aba do Multiplayer', () => {
  it('soma so as corridas do multiplayer e lista por fase', () => {
    const data = record({
      knockouts: 6,
      maps: {
        [`multiplayer_${FIRST.id}`]: map({ attempts: 3, finishes: 1, falls: 2 }),
        [`multiplayer_${LEVELS[1].id}`]: map({ attempts: 2, finishes: 1, falls: 1 }),
        [`contest_${FIRST.id}`]: map({ attempts: 50, finishes: 50, falls: 50 }),
      },
    });
    const view = buildTab('multiplayer', data, NO_BESTS);
    expect(valuesOf(view.tiles)).toMatchObject({
      CORRIDAS: '5',
      'VITÓRIAS': '2',
      '% DE VITÓRIAS': '40%',
      DERRUBADAS: '6',
      QUEDAS: '3',
    });
    expect(view.columns).toEqual(['FASE', 'CORRIDAS', 'VITÓRIAS']);
    expect(view.rows).toHaveLength(LEVELS.length);
    expect(rowByColumn(view, 0)).toMatchObject({ CORRIDAS: '3', 'VITÓRIAS': '1' });
  });

  it('sem corrida, a taxa e as linhas sao traco', () => {
    const view = buildTab('multiplayer', record(), NO_BESTS);
    expect(valuesOf(view.tiles)['% DE VITÓRIAS']).toBe(NONE);
    expect(view.rows[0].slice(1).map((cell) => cell.text)).toEqual([NONE, NONE]);
  });
});

describe('task 14 comp. 16 e 17: ultimas partidas', () => {
  it('sem partida do modo, nao ha linha', () => {
    expect(buildRecentRows(record({ history: [entry(1, 'speed')] }), 'contest')).toEqual([]);
  });

  it('mostra as 10 mais novas do modo, na ordem do historico', () => {
    const days = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
    const history = [entry(20, 'speed'), ...days.map((day) => entry(day))];
    const rows = buildRecentRows(record({ history }), 'contest');
    const dates = rows.map((row) => row.join(' ').match(/\d{2}\/12 14:30/)?.[0]);
    expect(dates).toEqual(
      ['12', '11', '10', '09', '08', '07', '06', '05', '04', '03'].map((day) => `${day}/12 14:30`),
    );
  });

  it('marca RECORDE so na partida que bateu o recorde', () => {
    const rows = buildRecentRows(record({ history: [entry(2, 'contest', true), entry(1)] }), 'contest');
    expect(rows[0].join(' ')).toContain('RECORDE');
    expect(rows[1].join(' ')).not.toContain('RECORDE');
  });
});
