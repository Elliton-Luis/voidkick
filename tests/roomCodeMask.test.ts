import { describe, expect, it } from 'vitest';
import { maskRoomCode } from '../src/roomCodeMask';

describe('task 06 comp. 8: codigo oculto', () => {
  it.each([
    ['AB2C', 'AB2C', '••••'],
    ['SALA AB2C ATIVA', 'AB2C', 'SALA •••• ATIVA'],
    ['CONECTADO // SALA AB2C', 'AB2C', 'CONECTADO // SALA ••••'],
    ['AB2C // SALA AB2C', 'AB2C', '•••• // SALA ••••'],
    ['CONECTANDO À SALA ABC...', 'ABC', 'CONECTANDO À SALA ••••...'],
  ])('oculto: "%s" nao mostra o codigo %s', (text, code, masked) => {
    expect(maskRoomCode(text, code, true)).toBe(masked);
  });

  it('desligado o texto nao muda', () => {
    expect(maskRoomCode('SALA AB2C ATIVA', 'AB2C', false)).toBe('SALA AB2C ATIVA');
  });

  it.each([
    ['SALA CHEIA (8/8)', 'AB2C'],
    ['CRIANDO SALA...', ''],
    ['', 'AB2C'],
  ])('oculto: "%s" sem o codigo nao muda (codigo "%s")', (text, code) => {
    expect(maskRoomCode(text, code, true)).toBe(text);
  });
});
