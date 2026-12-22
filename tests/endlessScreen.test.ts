import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatEndlessRecord, formatRoomCleared, showEndlessRecordPanel } from '../src/endlessScreen';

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

/** Dublê do quadro do recorde: guarda o texto, conta as escritas e as classes. */
function stubPanel() {
  const classes = new Set<string>();
  let text = '';
  const panel = {
    writes: 0,
    get textContent() {
      return text;
    },
    set textContent(value: string) {
      panel.writes++;
      text = value;
    },
    classList: {
      contains: (name: string) => classes.has(name),
      add: (name: string) => void classes.add(name),
      remove: (name: string) => void classes.delete(name),
      toggle: (name: string, on = !classes.has(name)) => void (on ? classes.add(name) : classes.delete(name)),
    },
  };
  vi.stubGlobal('document', { getElementById: () => panel });
  return panel;
}

describe('task 15 comp. 10: quadro do recorde no menu', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sem corrida pausada (null) mostra o recorde', () => {
    const panel = stubPanel();

    showEndlessRecordPanel(null, 7);

    expect(panel.textContent).toBe('RECORDE: 7 SALAS');
  });

  it('com a corrida pausada mostra o tempo que corre', () => {
    const panel = stubPanel();

    showEndlessRecordPanel(43.21, 7);

    expect(panel.textContent).toBe('TEMPO CORRENDO: 43.2s');
  });

  it.each([
    ['o tempo', 43.21, 43.19],
    ['o recorde', null, null],
  ])('nao escreve de novo quando %s da o mesmo texto', (_case, first, second) => {
    const panel = stubPanel();
    showEndlessRecordPanel(first, 7);

    showEndlessRecordPanel(second, 7);

    expect(panel.writes).toBe(1);
  });

  it.each([
    [9.9, true],
    [10, false],
  ])('com %f s a cor de alerta fica %s', (timeLeft, alert) => {
    const panel = stubPanel();
    showEndlessRecordPanel(5, 7);

    showEndlessRecordPanel(timeLeft, 7);

    expect(panel.classList.contains('low-time')).toBe(alert);
  });

  it('volta a null e tira a cor de alerta', () => {
    const panel = stubPanel();
    showEndlessRecordPanel(5, 7);

    showEndlessRecordPanel(null, 7);

    expect(panel.classList.contains('low-time')).toBe(false);
  });
});
