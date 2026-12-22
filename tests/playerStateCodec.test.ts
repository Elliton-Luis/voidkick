import { describe, expect, it } from 'vitest';
import {
  STATE_RECORD_BYTES,
  PlayerStateRecord,
  decodePlayerStates,
  encodePlayerStates,
  isNewerSequence,
} from '../src/playerStateCodec';

const RECORD: PlayerStateRecord = {
  netId: 3,
  sequence: 65535,
  position: [12.345, -40.5, 250.125],
  velocity: [15.25, -30.5, 0.01],
  yaw: 1.2345,
  pitch: -0.7854,
  weapon: 'shotgun',
  isSliding: true,
};

const FULL_TURN = Math.PI * 2;

function yawDistance(a: number, b: number): number {
  const diff = (((a - b) % FULL_TURN) + FULL_TURN) % FULL_TURN;
  return Math.min(diff, FULL_TURN - diff);
}

function corrupted(change: (view: DataView) => void): ArrayBuffer {
  const buffer = encodePlayerStates([RECORD]);
  change(new DataView(buffer));
  return buffer;
}

function roundTrip(record: PlayerStateRecord): PlayerStateRecord {
  return decodePlayerStates(encodePlayerStates([record]))![0];
}

describe('comportamento 1: codificar e decodificar', () => {
  it('comp. 1: devolve os mesmos dados dentro das tolerancias', () => {
    const decoded = roundTrip(RECORD);

    expect(decoded).toMatchObject({ netId: 3, sequence: 65535, weapon: 'shotgun', isSliding: true });
    expect(Math.abs(decoded.position[0] - 12.345)).toBeLessThanOrEqual(1e-3);
    expect(Math.abs(decoded.position[1] + 40.5)).toBeLessThanOrEqual(1e-3);
    expect(Math.abs(decoded.position[2] - 250.125)).toBeLessThanOrEqual(1e-3);
    expect(Math.abs(decoded.velocity[0] - 15.25)).toBeLessThanOrEqual(0.005);
    expect(Math.abs(decoded.velocity[1] + 30.5)).toBeLessThanOrEqual(0.005);
    expect(Math.abs(decoded.velocity[2] - 0.01)).toBeLessThanOrEqual(0.005);
    expect(Math.abs(decoded.pitch + 0.7854)).toBeLessThanOrEqual(1e-4);
    expect(yawDistance(decoded.yaw, 1.2345)).toBeLessThanOrEqual(1e-4);
  });

  it.each([-1.5, -13, 7.5, 40, FULL_TURN - 0.00001])('comp. 1: yaw %f volta igual em modulo 2pi', (yaw) => {
    expect(yawDistance(roundTrip({ ...RECORD, yaw }).yaw, yaw)).toBeLessThanOrEqual(1e-4);
  });

  it.each(['sniper', 'revolver', 'shotgun', 'pistol', 'smg'] as const)('comp. 1: arma %s sem slide', (weapon) => {
    expect(roundTrip({ ...RECORD, weapon, isSliding: false })).toMatchObject({ weapon, isSliding: false });
  });

  it('formato: velocidade fora de 327,67 m/s fica no limite e nao da a volta', () => {
    const decoded = roundTrip({ ...RECORD, velocity: [1000, -1000, 327.67] });

    expect(decoded.velocity[0]).toBeCloseTo(327.67, 1);
    expect(decoded.velocity[1]).toBeCloseTo(-327.67, 1);
    expect(decoded.velocity[2]).toBeCloseTo(327.67, 1);
  });

  it('formato: cabecalho de 2 bytes e 27 bytes por jogador em little-endian', () => {
    const buffer = encodePlayerStates([RECORD, { ...RECORD, netId: 258, isSliding: false }]);
    const view = new DataView(buffer);

    expect(STATE_RECORD_BYTES).toBe(27);
    expect(buffer.byteLength).toBe(56);
    expect(view.getUint8(0)).toBe(1);
    expect(view.getUint8(1)).toBe(2);
    expect(view.getUint16(29, true)).toBe(258);
    expect(view.getUint8(28)).toBe(2 | 8);
    expect(view.getUint8(55)).toBe(2);
  });

  it('comp. 1: lista vazia vai e volta', () => {
    expect(decodePlayerStates(encodePlayerStates([]))).toEqual([]);
  });

  it('formato: 255 jogadores cabem num pacote', () => {
    const records = Array.from({ length: 255 }, (_, netId) => ({ ...RECORD, netId }));

    expect(decodePlayerStates(encodePlayerStates(records))).toHaveLength(255);
  });
});

describe('comportamento 2: entradas invalidas devolvem null', () => {
  const valid = () => encodePlayerStates([RECORD]);
  const cases: [string, ArrayBuffer][] = [
    ['buffer vazio', new ArrayBuffer(0)],
    ['um byte so', new Uint8Array([1]).buffer],
    ['versao 0', corrupted((v) => v.setUint8(0, 0))],
    ['versao 2', corrupted((v) => v.setUint8(0, 2))],
    ['truncado em um byte', valid().slice(0, 28)],
    ['um byte a mais', new Uint8Array([...new Uint8Array(valid()), 0]).buffer],
    ['quantidade maior que o conteudo', corrupted((v) => v.setUint8(1, 255))],
    ['quantidade menor que o conteudo', corrupted((v) => v.setUint8(1, 0))],
    ['posicao x NaN', corrupted((v) => v.setFloat32(6, NaN, true))],
    ['posicao y infinita', corrupted((v) => v.setFloat32(10, Infinity, true))],
    ['posicao z infinita negativa', corrupted((v) => v.setFloat32(14, -Infinity, true))],
    ['arma de indice 5', corrupted((v) => v.setUint8(28, 5))],
    ['arma de indice 7', corrupted((v) => v.setUint8(28, 7 | 8))],
  ];

  it.each(cases)('comp. 2: %s', (_name, buffer) => {
    expect(decodePlayerStates(buffer)).toBeNull();
  });
});

describe('comportamento 3: isNewerSequence', () => {
  it.each([
    [1, 0, true],
    [32767, 0, true],
    [32768, 0, false],
    [5, 5, false],
    [4, 5, false],
    [0, 65535, true],
    [65535, 0, false],
    [32766, 65535, true],
    [32767, 65535, false],
  ])('comp. 3: %i depois de %i e nova: %s', (candidate, current, expected) => {
    expect(isNewerSequence(candidate, current)).toBe(expected);
  });
});
