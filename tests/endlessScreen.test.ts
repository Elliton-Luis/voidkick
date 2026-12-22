import { describe, expect, it } from 'vitest';
import { formatEndlessRecord, formatRoomCleared } from '../src/endlessScreen';

describe('task 12: textos da tela do Infinito', () => {
  it.each([
    [0, 'SEM RECORDE AINDA'],
    [1, 'RECORDE: 1 SALA'],
    [2, 'RECORDE: 2 SALAS'],
    [7, 'RECORDE: 7 SALAS'],
  ])('comp. 9: com recorde %i mostra "%s"', (best, text) => {
    expect(formatEndlessRecord(best)).toBe(text);
  });

  it.each([
    ['08', 20, 'SALA 08 · +20.0s'],
    ['112', 9.4, 'SALA 112 · +9.4s'],
  ])('comp. 12: sala %s com bonus %f mostra "%s"', (code, bonus, text) => {
    expect(formatRoomCleared(code, bonus)).toBe(text);
  });
});
