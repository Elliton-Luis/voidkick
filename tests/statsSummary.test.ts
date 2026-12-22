import { describe, expect, it } from 'vitest';
import { averageFinish, favoriteWeapon, formatPlayTime, formatRate } from '../src/statsSummary';

const shots = (counts: Partial<Record<'sniper' | 'revolver' | 'shotgun' | 'pistol' | 'smg', number>>) => ({
  smg: 0,
  pistol: 0,
  shotgun: 0,
  revolver: 0,
  sniper: 0,
  ...counts,
});

describe('task 14: contas e textos da tela', () => {
  it.each([
    [0, '0s'],
    [45, '45s'],
    [59.999, '59s'],
    [60, '1min'],
    [779.9, '12min'],
    [3599.9, '59min'],
    [3600, '1h 00min'],
    [11279.9, '3h 07min'],
  ])('comp. 14: %d segundos viram %s, cortando sem arredondar', (seconds, text) => {
    expect(formatPlayTime(seconds)).toBe(text);
  });

  it.each([
    [2, 5, '40%'],
    [0, 5, '0%'],
    [5, 5, '100%'],
    [0, 0, '–'],
  ])('comp. 15 e 17: taxa de %d em %d e %s', (part, total, text) => {
    expect(formatRate(part, total)).toBe(text);
  });

  it('comp. 15: tempo medio divide o tempo das conclusoes pelas conclusoes', () => {
    const stats = { attempts: 9, finishes: 4, falls: 0, seconds: 900, finishSeconds: 50 };
    expect(averageFinish(stats)).toBe(12.5);
  });

  it('comp. 17: sem fase ou sem conclusao nao ha tempo medio', () => {
    expect(averageFinish(undefined)).toBeNull();
    expect(averageFinish({ attempts: 3, finishes: 0, falls: 1, seconds: 20, finishSeconds: 0 })).toBeNull();
  });

  it('comp. 14: a arma favorita e a de mais tiros', () => {
    expect(favoriteWeapon(shots({ sniper: 2, pistol: 7, smg: 6 }))).toBe('pistol');
  });

  it('comp. 14: empate segue a ordem das armas, e nao a ordem das chaves', () => {
    expect(favoriteWeapon(shots({ smg: 3, revolver: 3 }))).toBe('revolver');
    expect(favoriteWeapon(shots({ smg: 1, pistol: 1, shotgun: 1, revolver: 1, sniper: 1 }))).toBe('sniper');
  });

  it('comp. 17: sem tiro nao ha arma favorita', () => {
    expect(favoriteWeapon(shots({}))).toBeNull();
  });
});
