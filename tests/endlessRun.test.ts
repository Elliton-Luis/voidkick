import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateEndlessRoom } from '../src/endlessRoom';
import {
  computeRoomBonus, ENDLESS_BEST_STORAGE_KEY, ENDLESS_BUFFER_SIZE, ENDLESS_MAX_SECONDS,
  ENDLESS_START_SECONDS, EndlessRun, OBJECTIVE_BONUS_SECONDS,
} from '../src/endlessRun';

const KEY = 'voidkick_endless_best_v3';
const OLD_KEYS = ['voidkick_endless_best_v2', 'voidkick_endless_best'];
const SEED = 777;

function memoryStorage(saved?: string) {
  const values = new Map<string, string>(saved === undefined ? [] : [[KEY, saved]]);
  return {
    values,
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => void values.set(key, value)),
  };
}

const failing = () => {
  throw new Error('storage bloqueado');
};

function started(storage = memoryStorage()) {
  const run = new EndlessRun(() => SEED, storage);
  run.start();
  return run;
}

/** Vence `rooms` salas sem gastar tempo. */
function cleared(run: EndlessRun, rooms: number) {
  for (let i = 0; i < rooms; i++) run.clearRoom();
  return run;
}

function expired(run: EndlessRun) {
  run.startClock();
  run.tick(1000);
  return run;
}

afterEach(() => vi.unstubAllGlobals());

describe('task 12: constantes e start', () => {
  it('a interface fixa', () => {
    expect([ENDLESS_BUFFER_SIZE, ENDLESS_START_SECONDS, ENDLESS_MAX_SECONDS]).toEqual([5, 60, 90]);
    expect(ENDLESS_BEST_STORAGE_KEY).toBe(KEY);
  });

  it('start usa uma seed nova e zera a corrida', () => {
    let seed = 1;
    const run = new EndlessRun(() => seed, memoryStorage());
    run.start();
    run.fillBuffer();
    expired(cleared(run, 2));
    seed = 2;

    const room = run.start();
    run.tick(5);

    expect(room).toEqual(generateEndlessRoom(2, 1));
    expect(run.room).toEqual(room);
    expect([run.roomsCleared, run.timeLeft, run.bufferedRooms]).toEqual([0, 60, 0]);
  });

  it('sem argumentos le o recorde do localStorage', () => {
    vi.stubGlobal('localStorage', memoryStorage('4'));

    expect(new EndlessRun().best).toBe(4);
  });
});

describe('task 12 comp. 1: bonus da sala', () => {
  it.each([
    [1, 4, 20],
    [2, 4, 19.6],
    [13, 8, 30.4],
    [24, 9, 24.3],
    [25, 9, 23.4],
    [26, 9, 23.4],
    [1000, 9, 23.4],
  ])('sala %i com %i formatos vale %f s', (room, hops, bonus) => {
    expect(computeRoomBonus(room, hops)).toBeCloseTo(bonus, 10);
  });
});

describe('task 12 comp. 2 e 5: vencer a sala', () => {
  it('soma o bonus e avanca para a sala seguinte', () => {
    const run = started();

    const result = run.clearRoom();

    expect(result.bonus).toBeCloseTo(20, 10);
    expect(result.room).toEqual(generateEndlessRoom(SEED, 2));
    expect(run.room).toEqual(result.room);
    expect(run.timeLeft).toBeCloseTo(80, 10);
    expect(run.roomsCleared).toBe(1);
  });

  it('limita o tempo a 90 e devolve o valor somado de verdade, em 0,1', () => {
    const run = started();
    run.clearRoom();
    run.startClock();
    run.tick(0.333);

    const { bonus } = run.clearRoom();

    expect(run.timeLeft).toBe(90);
    expect(bonus).toBeCloseTo(10.3, 10);
  });

  it('fillBuffer gera uma sala por chamada, ate 5', () => {
    const run = started();

    const counts = Array.from({ length: 7 }, () => {
      run.fillBuffer();
      return run.bufferedRooms;
    });

    expect(counts).toEqual([1, 2, 3, 4, 5, 5, 5]);
  });

  it('com o buffer cheio entrega as mesmas salas, na ordem', () => {
    const run = started();
    for (let i = 0; i < 5; i++) run.fillBuffer();

    const rooms = Array.from({ length: 7 }, () => run.clearRoom().room);

    expect(rooms).toEqual([2, 3, 4, 5, 6, 7, 8].map((n) => generateEndlessRoom(SEED, n)));
    expect(run.bufferedRooms).toBe(0);
  });

  it('clearRoom consome uma sala do buffer e fillBuffer repoe a proxima', () => {
    const run = started();
    for (let i = 0; i < 5; i++) run.fillBuffer();

    run.clearRoom();
    const afterClear = run.bufferedRooms;
    run.fillBuffer();
    const rooms = Array.from({ length: 5 }, () => run.clearRoom().room);

    expect(afterClear).toBe(4);
    expect(rooms).toEqual([3, 4, 5, 6, 7].map((n) => generateEndlessRoom(SEED, n)));
  });
});

describe('task 12 comp. 3: relogio', () => {
  it('so anda depois de startClock', () => {
    const run = started();

    expect(run.tick(10)).toBe(false);
    expect(run.timeLeft).toBe(60);
    run.startClock();
    run.tick(10);
    expect(run.timeLeft).toBeCloseTo(50, 10);
  });

  it('chamar startClock de novo nao muda nada', () => {
    const run = started();
    run.startClock();
    run.tick(10);

    run.startClock();

    expect(run.timeLeft).toBeCloseTo(50, 10);
  });

  it('task 15 comp. 8: nao para em clearRoom, corre na sala nova sem outro startClock', () => {
    const run = started();
    run.startClock();
    run.tick(10);
    run.clearRoom();

    run.tick(5);

    expect(run.timeLeft).toBeCloseTo(65, 10);
  });

  it('task 15 comp. 8: o tempo pode acabar na sala nova, antes de qualquer startClock nela', () => {
    const run = started();
    run.startClock();
    run.clearRoom();

    expect(run.tick(1000)).toBe(true);
    expect(run.timeLeft).toBe(0);
  });

  it('task 15 comp. 8: clearRoom nao liga o relogio parado', () => {
    const run = started();
    run.clearRoom();

    run.tick(5);

    expect(run.timeLeft).toBeCloseTo(80, 10);
  });

  it('nunca fica negativo', () => {
    expect(expired(started()).timeLeft).toBe(0);
  });
});

describe('task 12 comp. 4: fim do tempo', () => {
  it('tick devolve true uma unica vez, quando o tempo acaba', () => {
    const run = started();
    run.startClock();

    const results = [run.tick(59.5), run.tick(0.5), run.tick(1), run.tick(1)];

    expect(results).toEqual([false, true, false, false]);
  });

  it('depois do fim clearRoom nao soma nem avanca', () => {
    const run = expired(cleared(started(), 1));
    const room = run.room;

    const result = run.clearRoom();

    expect(result).toEqual({ bonus: 0, room });
    expect([run.timeLeft, run.roomsCleared]).toEqual([0, 1]);
    expect(run.room).toEqual(room);
  });
});

describe('task 12 comp. 6: recorde', () => {
  it('sem valor gravado o recorde e 0', () => {
    expect(started().best).toBe(0);
  });

  it('fica gravado quando passa o recorde; a sala em que o tempo acabou nao conta', () => {
    const storage = memoryStorage('2');
    const run = expired(cleared(started(storage), 3));

    const result = run.finish();

    expect(result).toEqual({ roomsCleared: 3, isNewBest: true });
    expect(storage.values.get(KEY)).toBe('3');
    expect(run.best).toBe(3);
    expect(new EndlessRun(() => SEED, storage).best).toBe(3);
  });

  it.each([
    ['empata', 3],
    ['fica abaixo', 2],
  ])('nao grava quando %s', (_case, rooms) => {
    const storage = memoryStorage('3');

    const result = cleared(started(storage), rooms).finish();

    expect(result).toEqual({ roomsCleared: rooms, isNewBest: false });
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('zero salas nunca e recorde', () => {
    const storage = memoryStorage();

    const result = expired(started(storage)).finish();

    expect(result).toEqual({ roomsCleared: 0, isNewBest: false });
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});

describe('task 15: o recorde recomeca na chave nova', () => {
  it.each(OLD_KEYS)('task 18 comp. 11: %s e ignorada e fica onde esta', (oldKey) => {
    const storage = memoryStorage();
    storage.values.set(oldKey, '40');

    const run = started(storage);
    const bestAtStart = run.best;
    cleared(run, 1);

    expect(bestAtStart).toBe(0);
    expect(run.finish()).toEqual({ roomsCleared: 1, isNewBest: true });
    expect(storage.values.get(KEY)).toBe('1');
    expect(storage.values.get(oldKey)).toBe('40');
  });
});

describe('task 12 comp. 7: valor invalido e erro do storage', () => {
  it.each(['', 'abc', '-3', '2.5', '0', 'NaN', 'Infinity', '7salas'])('"%s" gravado conta como 0', (saved) => {
    expect(started(memoryStorage(saved)).best).toBe(0);
  });

  it('erro na leitura conta como 0 e a corrida segue', () => {
    const run = started({ ...memoryStorage(), getItem: vi.fn(failing) });

    expect(run.best).toBe(0);
    expect(cleared(run, 1).finish()).toEqual({ roomsCleared: 1, isNewBest: true });
  });

  it('erro na escrita nao derruba o jogo e o recorde vale na memoria', () => {
    const run = cleared(started({ ...memoryStorage(), setItem: vi.fn(failing) }), 2);

    expect(run.finish()).toEqual({ roomsCleared: 2, isNewBest: true });
    run.start();

    expect(run.best).toBe(2);
    expect(cleared(run, 1).finish()).toEqual({ roomsCleared: 1, isNewBest: false });
  });
});

describe('task 12 comp. 23: recorde gravado a cada sala', () => {
  it('clearRoom grava na hora quando passa o recorde, sem finish', () => {
    const storage = memoryStorage('1');
    const run = started(storage);

    run.clearRoom();
    expect(storage.setItem).not.toHaveBeenCalled();
    run.clearRoom();

    expect(storage.values.get(KEY)).toBe('2');
    expect(run.best).toBe(2);
    expect(new EndlessRun(() => SEED, storage).best).toBe(2);
  });

  it('depois do fim do tempo clearRoom nao grava', () => {
    const storage = memoryStorage();

    expired(started(storage)).clearRoom();

    expect(storage.setItem).not.toHaveBeenCalled();
  });
});

describe('task 12 comp. 24: finish', () => {
  it('nao grava nada', () => {
    const storage = memoryStorage();
    const run = cleared(started(storage), 3);
    storage.setItem.mockClear();

    run.finish();

    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('chamado duas vezes da o mesmo resultado', () => {
    const run = cleared(started(memoryStorage('1')), 2);

    const results = [run.finish(), run.finish()];

    expect(results).toEqual([
      { roomsCleared: 2, isNewBest: true },
      { roomsCleared: 2, isNewBest: true },
    ]);
  });

  it('compara com o recorde que valia no start desta corrida', () => {
    const run = cleared(started(), 2);
    run.start();

    expect(cleared(run, 2).finish()).toEqual({ roomsCleared: 2, isNewBest: false });
    run.start();
    expect(cleared(run, 3).finish()).toEqual({ roomsCleared: 3, isNewBest: true });
  });
});

describe('task 18 comp. 10: bonus dos objetivos', () => {
  /** Vence salas ate a sala pedida e deixa 1 s no relogio, longe do teto. */
  function atRoom(number: number) {
    const run = cleared(started(), number - 1);
    run.startClock();
    run.tick(run.timeLeft - 1);
    return run;
  }

  it('cada objetivo vale 3 s', () => {
    expect(OBJECTIVE_BONUS_SECONDS).toBe(3);
  });

  it('sala sem objetivo soma so o bonus de antes', () => {
    expect(atRoom(3).clearRoom().bonus).toBeCloseTo(computeRoomBonus(3, 4), 10);
  });

  it('sala com um objetivo soma 3 s', () => {
    const run = atRoom(4);
    const { hopCount, level } = run.room;

    expect(level.objectives?.length).toBe(1);
    expect(run.clearRoom().bonus).toBeCloseTo(computeRoomBonus(4, hopCount) + 3, 10);
  });

  it('sala com dois objetivos soma 6 s', () => {
    const number = Array.from({ length: 40 }, (_, i) => i + 12).find(
      (n) => generateEndlessRoom(SEED, n).level.objectives?.length === 2,
    )!;
    const run = atRoom(number);

    expect(run.clearRoom().bonus).toBeCloseTo(computeRoomBonus(number, generateEndlessRoom(SEED, number).hopCount) + 6, 10);
  });

  it('o teto de 90 s vale com o bonus do objetivo', () => {
    const run = cleared(started(), 3);

    run.clearRoom();

    expect(run.timeLeft).toBe(90);
  });
});
