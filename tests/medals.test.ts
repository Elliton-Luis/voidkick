import { describe, expect, it } from 'vitest';
import { rankMedal } from '../src/medals';

const TARGETS = { gold: 10, silver: 20, bronze: 30 };

describe('task 14 comp. 15: medalha pelas metas', () => {
  it.each([
    [0, 'S', 'gold'],
    [10, 'S', 'gold'],
    [10.001, 'A', 'silver'],
    [20, 'A', 'silver'],
    [20.001, 'B', 'bronze'],
    [30, 'B', 'bronze'],
    [30.001, 'C', 'clear'],
  ])('tempo %d vale %s', (time, letter, className) => {
    expect(rankMedal(time, TARGETS)).toEqual({ letter, className });
  });
});
