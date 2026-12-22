import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSeededRandom, mixSeed } from '../src/seededRandom';

const take = (seed: number, count = 20) => {
  const random = createSeededRandom(seed);
  return Array.from({ length: count }, () => random());
};

afterEach(() => vi.restoreAllMocks());

describe('task 11 comp. 1: sorteio com seed', () => {
  it('a mesma seed da a mesma sequencia', () => {
    expect(take(1234)).toEqual(take(1234));
  });

  it.each([
    [0, 1],
    [1, 2],
    [0, 4294967295],
  ])('as seeds %i e %i dao sequencias diferentes', (first, second) => {
    expect(take(first)).not.toEqual(take(second));
  });

  it.each([0, 1, 4294967295])('com a seed %i todo valor fica em [0, 1) e a sequencia anda', (seed) => {
    const values = take(seed, 2000);

    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(new Set(values).size).toBeGreaterThan(1900);
  });

  it('nao usa Math.random nem o relogio', () => {
    vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Math.random');
    });
    vi.spyOn(Date, 'now').mockImplementation(() => {
      throw new Error('Date.now');
    });

    expect(() => [take(7), mixSeed(7, 3)]).not.toThrow();
  });

  it.each([
    [0, 1],
    [4294967295, 1],
    [4294967295, 10000],
    [123456789, 57],
  ])('mixSeed(%i, %i) e um inteiro sem sinal de 32 bits, sempre o mesmo', (runSeed, room) => {
    const mixed = mixSeed(runSeed, room);

    expect(Number.isInteger(mixed)).toBe(true);
    expect(mixed).toBeGreaterThanOrEqual(0);
    expect(mixed).toBeLessThanOrEqual(4294967295);
    expect(mixSeed(runSeed, room)).toBe(mixed);
  });

  it('mixSeed separa salas vizinhas e seeds vizinhas', () => {
    const mixed = [1, 2, 3].flatMap((seed) => Array.from({ length: 100 }, (_, i) => mixSeed(seed, i + 1)));

    expect(new Set(mixed).size).toBe(300);
  });
});
