import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { parseReliablePacket } from '../src/reliablePackets';

const LAST_LEVEL = LEVELS.length - 1;

function knock(imp: number[], stun: number) {
  return { t: 'knock', targetId: 'bruno', attackerId: 'alice', attackerName: 'ALICE', imp, stun, weapon: 'sniper' };
}

const HOST = { id: 'host', netId: 0, name: 'HOST', color: '#26d9ff', wins: 0, isHost: true, slotIndex: 0 };

const roster = (levelIndex: unknown) => ({ t: 'roster', players: [HOST], levelIndex, phase: 'lobby' });
const startRace = (levelIndex: unknown) => ({ t: 'start_race', levelIndex });

describe('comportamento 20: limites do empurrao', () => {
  it.each<[string, number[], number]>([
    ['imp no limite positivo', [100, 100, 100], 1],
    ['imp no limite negativo', [-100, -100, -100], 1],
    ['imp zero', [0, 0, 0], 1],
    ['stun 0', [1, 2, 3], 0],
    ['stun 2', [1, 2, 3], 2],
    ['maior caso legitimo', [69.5, 0, -69.5], 1.15],
  ])('comp. 20: aceita %s', (_name, imp, stun) => {
    expect(parseReliablePacket(knock(imp, stun))).toMatchObject({ t: 'knock', imp, stun });
  });

  it.each<[string, number[], number]>([
    ['imp x acima de 100', [100.001, 0, 0], 1],
    ['imp y acima de 100', [0, 100.001, 0], 1],
    ['imp z acima de 100', [0, 0, 100.001], 1],
    ['imp x abaixo de -100', [-100.001, 0, 0], 1],
    ['imp y abaixo de -100', [0, -100.001, 0], 1],
    ['imp z abaixo de -100', [0, 0, -100.001], 1],
    ['imp absurdo', [1e308, 0, 0], 1],
    ['imp infinito', [0, Infinity, 0], 1],
    ['imp NaN', [0, 0, NaN], 1],
    ['stun negativo', [1, 2, 3], -0.001],
    ['stun acima de 2', [1, 2, 3], 2.001],
    ['stun infinito', [1, 2, 3], Infinity],
    ['stun NaN', [1, 2, 3], NaN],
  ])('comp. 20: recusa %s', (_name, imp, stun) => {
    expect(parseReliablePacket(knock(imp, stun))).toBeNull();
  });
});

describe('comportamento 21: fase de roster e start_race', () => {
  it.each([0, LAST_LEVEL])('comp. 21: aceita a fase %i', (levelIndex) => {
    expect(parseReliablePacket(roster(levelIndex))).toMatchObject({ t: 'roster', levelIndex });
    expect(parseReliablePacket(startRace(levelIndex))).toMatchObject({ t: 'start_race', levelIndex });
  });

  it.each<[string, unknown]>([
    ['-1', -1],
    ['depois da ultima', LAST_LEVEL + 1],
    ['fracionaria', 0.5],
    ['NaN', NaN],
    ['infinita', Infinity],
    ['em texto', '0'],
    ['ausente', undefined],
    ['null', null],
  ])('comp. 21: recusa a fase %s', (_name, levelIndex) => {
    expect(parseReliablePacket(roster(levelIndex))).toBeNull();
    expect(parseReliablePacket(startRace(levelIndex))).toBeNull();
  });
});

describe('task 14 comp. 20: attackerId do empurrao e da queda', () => {
  const voidKo = { t: 'void_ko', victimName: 'BRUNO', attackerName: 'ALICE', weapon: 'sniper', attackerId: 'alice' };

  it('aceita a queda com o id', () => {
    expect(parseReliablePacket(voidKo)).toMatchObject(voidKo);
  });

  it.each<[string, unknown]>([
    ['ausente', undefined],
    ['null', null],
    ['numero', 7],
    ['objeto', {}],
  ])('recusa a queda com o id %s', (_name, attackerId) => {
    expect(parseReliablePacket({ ...voidKo, attackerId })).toBeNull();
  });

  it.each([undefined, 7])('recusa o empurrao com o id %s', (attackerId) => {
    expect(parseReliablePacket({ ...knock([1, 2, 3], 1), attackerId })).toBeNull();
  });
});
