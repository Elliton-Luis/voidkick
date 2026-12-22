import { describe, expect, it } from 'vitest';
import { pickRobotColor, ROBOT_COLORS } from '../src/robotColors';

const PALETTE = [
  '#26d9ff',
  '#ff8c24',
  '#39e58c',
  '#ff3355',
  '#d946ef',
  '#facc15',
  '#60a5fa',
  '#fb7185',
];

describe('task 06 comp. 4: cor do robo', () => {
  it('a paleta mantem as 8 cores na mesma ordem', () => {
    expect(ROBOT_COLORS).toEqual(PALETTE);
  });

  it('devolve a cor pedida se esta na paleta e livre', () => {
    expect(pickRobotColor('#d946ef', ['#26d9ff'])).toBe('#d946ef');
  });

  it('cor pedida ocupada vira a primeira livre na ordem da paleta', () => {
    expect(pickRobotColor('#d946ef', ['#d946ef', '#26d9ff', '#39e58c'])).toBe('#ff8c24');
  });

  it.each<[string | null]>([[null], [''], ['#123456'], ['red']])(
    'pedido %s vira a primeira livre',
    (wanted) => {
      expect(pickRobotColor(wanted, ['#26d9ff', '#ff8c24'])).toBe('#39e58c');
    }
  );

  it('sem cor ocupada e sem pedido devolve a primeira da paleta', () => {
    expect(pickRobotColor(null, [])).toBe('#26d9ff');
  });

  it('com uma so cor livre devolve essa cor', () => {
    expect(pickRobotColor('#26d9ff', PALETTE.slice(0, 7))).toBe('#fb7185');
  });

  it.each<[string | null]>([[null], ['#fb7185']])(
    'sem cor livre e pedido %s devolve a primeira da paleta',
    (wanted) => {
      expect(pickRobotColor(wanted, PALETTE)).toBe('#26d9ff');
    }
  );
});
