import { afterEach, describe, expect, it, vi } from 'vitest';
import { HISTORY_SIZE, PlayerStats, STATS_STORAGE_KEY } from '../src/playerStats';
import type { WeaponId } from '../src/types';

const KEY = 'voidkick_stats_v1';
const NOW = 1_700_000_000_000;
const NO_SHOTS = { sniper: 0, revolver: 0, shotgun: 0, pistol: 0, smg: 0 };
const NO_MAP = { attempts: 0, finishes: 0, falls: 0, seconds: 0, finishSeconds: 0 };
const WIN = { seconds: 12, result: 'finish' as const, isRecord: false };

function fakeStorage(stored?: string) {
  const items = new Map<string, string>(stored === undefined ? [] : [[KEY, stored]]);
  return {
    items,
    getItem: vi.fn((key: string) => items.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => void items.set(key, value)),
  };
}

function newStats(storage = fakeStorage(), now = () => NOW) {
  return new PlayerStats(storage, now);
}

function startAttempt(stats: PlayerStats, mode: 'contest' | 'speed' | 'endless' | 'multiplayer' = 'contest', mapId = 'lvl_1') {
  stats.prepareAttempt(mode, mapId);
  stats.track(0.5, 10);
}

/** Texto gravado por um jogo real, com um campo estragado a mão. */
function storedWith(damage: (record: any) => void): string {
  const storage = fakeStorage();
  const stats = newStats(storage);
  startAttempt(stats);
  stats.countJump();
  stats.countJump();
  stats.countShot('pistol');
  stats.countFall();
  stats.countKnockout();
  stats.countRoom();
  stats.finish(WIN);
  stats.save();
  const parsed = JSON.parse(storage.items.get(KEY)!);
  damage(parsed.record ?? parsed);
  return JSON.stringify(parsed).replaceAll('"__HUGE__"', '1e999');
}

const load = (stored: string) => newStats(fakeStorage(stored)).record;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('task 14: contagem', () => {
  it('interface: chave e tamanho do historico', () => {
    expect(STATS_STORAGE_KEY).toBe('voidkick_stats_v1');
    expect(HISTORY_SIZE).toBe(50);
  });

  it('interface: registro novo comeca zerado', () => {
    const { record } = newStats();
    expect(record).toMatchObject({ seconds: 0, jumps: 0, topSpeed: 0, knockouts: 0, roomsCleared: 0 });
    expect(record.shots).toEqual(NO_SHOTS);
    expect(record.maps).toEqual({});
    expect(record.history).toEqual([]);
  });

  it('comp. 1: preparar e reiniciar sem se mover nao conta tentativa', () => {
    const stats = newStats();
    stats.prepareAttempt('contest', 'lvl_1');
    stats.prepareAttempt('contest', 'lvl_1');
    expect(stats.record.maps).toEqual({});
  });

  it('comp. 1 e 2: so o primeiro track depois de preparar conta a tentativa', () => {
    const stats = newStats();
    startAttempt(stats);
    stats.track(0.5, 10);
    stats.track(0.5, 10);
    expect(stats.record.maps['contest_lvl_1'].attempts).toBe(1);

    startAttempt(stats);
    expect(stats.record.maps['contest_lvl_1'].attempts).toBe(2);
  });

  it('comp. 1: cada modo e fase tem a propria chave', () => {
    const stats = newStats();
    startAttempt(stats, 'contest', 'lvl_1');
    startAttempt(stats, 'speed', 'lvl_1');
    startAttempt(stats, 'endless', 'endless');
    expect(Object.keys(stats.record.maps).sort()).toEqual(['contest_lvl_1', 'endless_endless', 'speed_lvl_1']);
    expect(stats.record.maps['speed_lvl_1'].attempts).toBe(1);
  });

  it.each([
    ['finish', 'contest'],
    ['win', 'multiplayer'],
  ] as const)('comp. 3: resultado %s conta conclusao e soma o tempo dela', (result, mode) => {
    const stats = newStats();
    startAttempt(stats, mode);
    stats.finish({ seconds: 12, result, isRecord: true });
    expect(stats.record.maps[`${mode}_lvl_1`]).toMatchObject({ finishes: 1, finishSeconds: 12 });
  });

  it.each([
    ['loss', 'multiplayer'],
    ['endless', 'endless'],
  ] as const)('comp. 3: resultado %s entra no historico sem contar conclusao', (result, mode) => {
    const stats = newStats();
    startAttempt(stats, mode);
    stats.finish({ seconds: 12, result, rooms: 3, isRecord: false });
    expect(stats.record.maps[`${mode}_lvl_1`]).toMatchObject({ finishes: 0, finishSeconds: 0 });
    expect(stats.record.history).toHaveLength(1);
  });

  it('comp. 4: queda conta na fase da tentativa atual', () => {
    const stats = newStats();
    startAttempt(stats, 'speed', 'lvl_2');
    stats.countFall();
    stats.countFall();
    expect(stats.record.maps['speed_lvl_2']).toMatchObject({ falls: 2, attempts: 1 });
  });

  it('comp. 5: tempo jogado soma no total e na fase', () => {
    const stats = newStats();
    startAttempt(stats, 'contest', 'lvl_1');
    stats.track(0.25, 10);
    startAttempt(stats, 'contest', 'lvl_2');
    expect(stats.record.seconds).toBe(1.25);
    expect(stats.record.maps['contest_lvl_1'].seconds).toBe(0.75);
    expect(stats.record.maps['contest_lvl_2'].seconds).toBe(0.5);
  });

  it('comp. 6, 7 e interface: pulos, tiros por arma, derrubadas e salas somam', () => {
    const stats = newStats();
    startAttempt(stats);
    stats.countJump();
    stats.countShot('smg');
    stats.countShot('smg');
    stats.countShot('shotgun');
    stats.countKnockout();
    stats.countRoom();
    stats.countRoom();
    expect(stats.record).toMatchObject({ jumps: 1, knockouts: 1, roomsCleared: 2 });
    expect(stats.record.shots).toEqual({ ...NO_SHOTS, smg: 2, shotgun: 1 });
  });

  it('comp. 8: velocidade maxima guarda o maior valor', () => {
    const stats = newStats();
    stats.prepareAttempt('contest', 'lvl_1');
    stats.track(0.1, 8);
    stats.track(0.1, 31);
    stats.track(0.1, 5);
    expect(stats.record.topSpeed).toBe(31);
  });

  it('comp. 9: finish grava a entrada na frente do historico', () => {
    let clock = NOW;
    const stats = newStats(fakeStorage(), () => clock);
    startAttempt(stats);
    stats.finish(WIN);
    clock = NOW + 1000;
    startAttempt(stats, 'endless', 'endless');
    stats.finish({ seconds: 90, result: 'endless', rooms: 4, isRecord: true });
    expect(stats.record.history).toEqual([
      { at: NOW + 1000, mode: 'endless', mapId: 'endless', seconds: 90, result: 'endless', rooms: 4, isRecord: true },
      expect.objectContaining({ at: NOW, mode: 'contest', mapId: 'lvl_1', seconds: 12, result: 'finish', isRecord: false }),
    ]);
  });

  it('comp. 9: o historico guarda 50 e descarta a mais antiga', () => {
    const stats = newStats();
    const run = (seconds: number) => {
      startAttempt(stats);
      stats.finish({ ...WIN, seconds });
    };
    Array.from({ length: 50 }, (_, index) => index + 1).forEach(run);
    expect(stats.record.history).toHaveLength(50);
    expect(stats.record.history[49].seconds).toBe(1);

    run(51);
    expect(stats.record.history).toHaveLength(50);
    expect(stats.record.history[0].seconds).toBe(51);
    expect(stats.record.history[49].seconds).toBe(2);
  });

  it('comp. 9: finish sem nenhuma tentativa preparada nao faz nada', () => {
    const stats = newStats();
    stats.finish(WIN);
    expect(stats.record.history).toEqual([]);
    expect(stats.record.maps).toEqual({});
  });

  it('comp. 9: finish com tentativa so preparada nao faz nada', () => {
    const stats = newStats();
    stats.prepareAttempt('contest', 'lvl_1');
    stats.finish(WIN);
    expect(stats.record.history).toEqual([]);
    expect(stats.record.maps['contest_lvl_1']?.finishes ?? 0).toBe(0);
  });

  it('comp. 9: uma tentativa tem no maximo um finish', () => {
    const stats = newStats();
    startAttempt(stats);
    stats.finish(WIN);
    stats.track(0.5, 10);
    stats.finish(WIN);
    expect(stats.record.history).toHaveLength(1);
    expect(stats.record.maps['contest_lvl_1']).toMatchObject({ attempts: 1, finishes: 1, finishSeconds: 12 });
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -1])('comp. 12: track com %d e ignorado', (bad) => {
    const stats = newStats();
    startAttempt(stats);
    stats.track(bad, 10);
    stats.track(0, bad);
    expect(stats.record.seconds).toBe(0.5);
    expect(stats.record.maps['contest_lvl_1'].seconds).toBe(0.5);
    expect(stats.record.topSpeed).toBe(10);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -1])('comp. 12: finish com tempo %d nao entra nas somas', (bad) => {
    const stats = newStats();
    startAttempt(stats);
    stats.finish({ ...WIN, seconds: bad });
    expect(stats.record.maps['contest_lvl_1'].finishSeconds).toBe(0);
    expect(stats.record.history.filter((entry) => entry.seconds !== 0)).toEqual([]);
  });
});

describe('task 14: adendo da tentativa', () => {
  it('comp. 23: queda antes de a tentativa contar cria a fase sem tentativa', () => {
    const stats = newStats();
    stats.prepareAttempt('contest', 'lvl_1');
    stats.countFall();
    expect(stats.record.maps['contest_lvl_1']).toEqual({ ...NO_MAP, falls: 1 });
  });

  it('comp. 24: isAttemptCounted e attemptSeconds seguem a tentativa atual', () => {
    const stats = newStats();
    stats.prepareAttempt('contest', 'lvl_1');
    expect(stats).toMatchObject({ isAttemptCounted: false, attemptSeconds: 0 });

    stats.track(0.5, 10);
    stats.track(0.25, 10);
    expect(stats).toMatchObject({ isAttemptCounted: true, attemptSeconds: 0.75 });

    stats.prepareAttempt('contest', 'lvl_1');
    expect(stats).toMatchObject({ isAttemptCounted: false, attemptSeconds: 0 });
  });

  it('comp. 22 e 24: tentativa abandonada nao recebe tempo, queda nem finish', () => {
    const stats = newStats();
    startAttempt(stats, 'multiplayer');
    stats.abandonAttempt();
    const before = structuredClone(stats.record);

    stats.track(3, 99);
    stats.countFall();
    stats.finish({ seconds: 3, result: 'win', isRecord: false });

    expect(stats.record).toEqual(before);
  });

  it('comp. 24: o proximo prepareAttempt volta a contar', () => {
    const stats = newStats();
    startAttempt(stats, 'multiplayer');
    stats.abandonAttempt();
    startAttempt(stats, 'multiplayer');
    stats.countFall();
    expect(stats.record.maps['multiplayer_lvl_1']).toMatchObject({ attempts: 2, falls: 1, seconds: 1 });
  });
});

describe('task 14: gravacao e leitura', () => {
  it('interface: save grava na chave propria e outra instancia le o mesmo', () => {
    const storage = fakeStorage();
    const stats = newStats(storage);
    startAttempt(stats);
    stats.countShot('revolver');
    stats.finish(WIN);
    stats.save();
    expect([...storage.items.keys()]).toEqual([KEY]);
    expect(newStats(storage).record).toEqual(stats.record);
  });

  it('interface: since e a data da primeira gravacao e nao muda depois', () => {
    const storage = fakeStorage();
    const first = newStats(storage, () => NOW);
    startAttempt(first);
    first.save();
    const later = newStats(storage, () => NOW + 86_400_000);
    later.countJump();
    later.save();
    expect(newStats(storage).record.since).toBe(NOW);
  });

  it('interface: sem argumentos usa o localStorage', () => {
    const storage = fakeStorage();
    vi.stubGlobal('localStorage', storage);
    const stats = new PlayerStats();
    stats.countJump();
    stats.save();
    expect(storage.items.has(KEY)).toBe(true);
  });

  it('comp. 10: save sem mudanca nao grava', () => {
    const storage = fakeStorage();
    const stats = newStats(storage);
    stats.save();
    stats.prepareAttempt('contest', 'lvl_1');
    stats.save();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('comp. 10: depois de gravar, so uma mudanca nova grava de novo', () => {
    const storage = fakeStorage();
    const stats = newStats(storage);
    startAttempt(stats);
    stats.save();
    stats.save();
    stats.track(Number.NaN, Number.NaN);
    stats.save();
    expect(storage.setItem).toHaveBeenCalledTimes(1);

    stats.countJump();
    stats.save();
    expect(storage.setItem).toHaveBeenCalledTimes(2);
  });

  it('comp. 10: registro lido e sem mudanca nao e regravado', () => {
    const storage = fakeStorage(storedWith(() => {}));
    newStats(storage).save();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('Nunca: contar por quadro nao grava no storage', () => {
    const storage = fakeStorage();
    const stats = newStats(storage);
    startAttempt(stats);
    Array.from({ length: 100 }).forEach(() => stats.track(0.016, 12));
    stats.countJump();
    stats.countShot('smg');
    stats.countFall();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it.each(['', '{', 'abc', 'null', '5', '"texto"', '[]', '{}', '{"version":999}'])(
    'comp. 11: texto %j vira registro inicial',
    (stored) => {
      const record = load(stored);
      expect(record).toMatchObject({ seconds: 0, jumps: 0, topSpeed: 0, knockouts: 0, roomsCleared: 0 });
      expect(record.shots).toEqual(NO_SHOTS);
      expect(record.maps).toEqual({});
      expect(record.history).toEqual([]);
    },
  );

  it.each([
    ['seconds', -5],
    ['seconds', 'NaN'],
    ['jumps', '7'],
    ['jumps', null],
    ['topSpeed', '__HUGE__'],
    ['knockouts', -1],
    ['roomsCleared', {}],
  ])('comp. 11: %s = %j volta a zero e os outros campos ficam', (field, bad) => {
    const good = load(storedWith(() => {}));
    const record = load(storedWith((stored) => (stored[field] = bad)));
    expect(record).toEqual({ ...good, [field]: 0 });
  });

  it('comp. 11: contador estragado de uma fase ou arma preserva os vizinhos', () => {
    const record = load(
      storedWith((stored) => {
        stored.maps.contest_lvl_1.attempts = -3;
        stored.maps.contest_lvl_1.seconds = '__HUGE__';
        stored.shots.smg = 'muitos';
      }),
    );
    expect(record.maps['contest_lvl_1']).toEqual({ ...NO_MAP, finishes: 1, falls: 1, finishSeconds: 12 });
    expect(record.shots).toEqual({ ...NO_SHOTS, pistol: 1 });
    expect(record.jumps).toBe(2);
  });

  it.each([
    ['maps', 'texto', {}],
    ['maps', 5, {}],
    ['shots', 'texto', NO_SHOTS],
    ['shots', null, NO_SHOTS],
    ['history', 'texto', []],
    ['history', {}, []],
  ])('comp. 11: %s = %j vira o valor inicial e o resto fica', (field, bad, initial) => {
    const good = load(storedWith(() => {}));
    const record = load(storedWith((stored) => (stored[field] = bad)));
    expect(record).toEqual({ ...good, [field]: initial });
  });

  it('comp. 11: item estragado na lista do historico nao chega a tela', () => {
    const record = load(storedWith((stored) => stored.history.push(null, 5, 'x')));
    expect(record.history.filter((entry) => entry === null || typeof entry !== 'object')).toEqual([]);
    expect(record.jumps).toBe(2);
  });

  it('comp. 9 e 11: historico gravado acima do limite volta a 50 no proximo finish', () => {
    const stats = newStats(fakeStorage(storedWith((stored) => (stored.history = Array(60).fill(stored.history[0])))));
    startAttempt(stats);
    stats.finish(WIN);
    expect(stats.record.history).toHaveLength(50);
  });

  it('comp. 11: fase e arma desconhecidas nao derrubam o jogo', () => {
    const stored = storedWith((record) => {
      record.maps.contest_lvl_999 = 'lixo';
      record.shots.bazooka = 4;
    });
    const stats = newStats(fakeStorage(stored));
    expect(() => {
      stats.countShot('bazooka' as WeaponId);
      startAttempt(stats, 'contest', 'lvl_999');
      stats.countFall();
      stats.save();
    }).not.toThrow();
    expect(stats.record.maps['contest_lvl_999']).toMatchObject({ attempts: 1, falls: 1 });
    expect(stats.record.shots.pistol).toBe(1);
  });

  it('comp. 11: chave __proto__ no texto nao polui objeto nenhum', () => {
    const evil = '{"attempts":9,"polluted":true}';
    const stored = `{"__proto__":${evil},"maps":{"__proto__":${evil},"constructor":{"prototype":${evil}}},"shots":{"__proto__":${evil}}}`;
    const record = load(stored);
    expect(({} as any).polluted).toBeUndefined();
    expect(({} as any).attempts).toBeUndefined();
    expect((record as any).polluted).toBeUndefined();
    expect((record.maps as any).polluted).toBeUndefined();
    expect((record.shots as any).polluted).toBeUndefined();
  });

  it('comp. 11: erro do storage na leitura e na gravacao nao derruba o jogo', () => {
    const broken = {
      getItem(): string | null {
        throw new Error('SecurityError');
      },
      setItem(): void {
        throw new Error('QuotaExceededError');
      },
    };
    const stats = new PlayerStats(broken, () => NOW);
    expect(() => {
      startAttempt(stats);
      stats.finish(WIN);
      stats.save();
    }).not.toThrow();
    expect(stats.record.history).toHaveLength(1);
  });
});
