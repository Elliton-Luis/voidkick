import { describe, expect, it } from 'vitest';
import type { PlayerStateRecord } from '../src/playerStateCodec';
import {
  EXTRAPOLATION_LIMIT_SEC,
  HostStateRelay,
  IDLE_RESEND_MS,
  LocalState,
  LocalStateSender,
  MAX_BUFFERED_STATE_BYTES,
  RemoteSequenceFilter,
  STATE_INTERVAL_MS,
} from '../src/playerStateSync';

function localState(x = 0): LocalState {
  return { position: [x, 1, 2], velocity: [0, 0, 0], yaw: 0, pitch: 0, weapon: 'pistol', isSliding: false };
}

function record(netId: number, sequence: number, x = 0): PlayerStateRecord {
  return { ...localState(x), netId, sequence };
}

const senders = (records: PlayerStateRecord[]) => records.map((r) => r.netId).sort();

it('contrato: constantes de ritmo, fila e extrapolacao', () => {
  expect([STATE_INTERVAL_MS, IDLE_RESEND_MS, MAX_BUFFERED_STATE_BYTES, EXTRAPOLATION_LIMIT_SEC]).toEqual([
    33, 250, 0, 0.5,
  ]);
});

describe('comportamento 4: LocalStateSender', () => {
  it('comp. 4: a primeira chamada devolve um registro com o netId e o estado', () => {
    const sent = new LocalStateSender(7).next(localState(5), 0);

    expect(sent).toMatchObject({ netId: 7, position: [5, 1, 2], weapon: 'pistol' });
  });

  it('comp. 4: estado novo espera 33 ms do ultimo envio', () => {
    const sender = new LocalStateSender(1);
    sender.next(localState(0), 1000);

    expect(sender.next(localState(1), 1032)).toBeNull();
    expect(sender.next(localState(1), 1033)).not.toBeNull();
    expect(sender.next(localState(2), 1065)).toBeNull();
  });

  it('comp. 4: estado igual so volta a sair 250 ms depois', () => {
    const sender = new LocalStateSender(1);
    sender.next(localState(), 1000);

    expect(sender.next(localState(), 1033)).toBeNull();
    expect(sender.next(localState(), 1249)).toBeNull();
    expect(sender.next(localState(), 1250)).not.toBeNull();
    expect(sender.next(localState(), 1283)).toBeNull();
  });

  it.each<[string, Partial<LocalState>]>([
    ['velocidade', { velocity: [3, 0, 0] }],
    ['yaw', { yaw: 1 }],
    ['pitch', { pitch: 0.5 }],
    ['arma', { weapon: 'smg' }],
    ['slide', { isSliding: true }],
  ])('comp. 4: mudanca de %s sai no ritmo de 33 ms', (_field, change) => {
    const sender = new LocalStateSender(1);
    sender.next(localState(), 0);

    expect(sender.next({ ...localState(), ...change }, 33)).not.toBeNull();
  });

  it('comp. 4: a sequencia sobe 1 por envio e volta a 0 depois de 65535', () => {
    const sender = new LocalStateSender(1);
    const sequences = Array.from({ length: 65538 }, (_, i) => sender.next(localState(i), i * 33)!.sequence);

    const jumps = sequences.slice(1).filter((value, i) => value !== (sequences[i] + 1) % 65536);

    expect(jumps).toEqual([]);
    expect(sequences).toContain(65535);
    expect(Math.max(...sequences)).toBe(65535);
  });
});

describe('comportamento 5: HostStateRelay.accept', () => {
  it('comp. 5: aceita e devolve o registro do proprio remetente', () => {
    const relay = new HostStateRelay();

    expect(relay.accept(1, [record(1, 10, 4)])).toEqual(record(1, 10, 4));
  });

  it('comp. 5: recusa estado em nome de outro jogador e nao guarda nada', () => {
    const relay = new HostStateRelay();

    expect(relay.accept(1, [record(2, 10)])).toBeNull();
    expect(relay.collectFor(3)).toEqual([]);
  });

  it('comp. 5: num pacote misto so guarda o registro do remetente', () => {
    const relay = new HostStateRelay();

    expect(relay.accept(1, [record(2, 10), record(1, 3)])).toEqual(record(1, 3));
    expect(relay.collectFor(3)).toEqual([record(1, 3)]);
  });

  it('comp. 5: lista vazia devolve null', () => {
    expect(new HostStateRelay().accept(1, [])).toBeNull();
  });

  it.each([10, 9])('comp. 5: recusa a sequencia %i depois da 10 e mantem o estado', (sequence) => {
    const relay = new HostStateRelay();
    relay.accept(1, [record(1, 10, 4)]);

    expect(relay.accept(1, [record(1, sequence, 99)])).toBeNull();
    expect(relay.collectFor(2)).toEqual([record(1, 10, 4)]);
  });

  it('comp. 5: aceita a sequencia 0 depois da 65535', () => {
    const relay = new HostStateRelay();
    relay.accept(1, [record(1, 65535)]);

    expect(relay.accept(1, [record(1, 0)])).not.toBeNull();
  });
});

describe('comportamento 6: collectFor e remove', () => {
  it('comp. 6: entrega o estado dos outros e nunca o do proprio destinatario', () => {
    const relay = new HostStateRelay();
    relay.setLocal(record(0, 1));
    relay.accept(1, [record(1, 1)]);
    relay.accept(2, [record(2, 1)]);

    expect(senders(relay.collectFor(1))).toEqual([0, 2]);
    expect(senders(relay.collectFor(2))).toEqual([0, 1]);
  });

  it('comp. 6: segunda chamada sem estado novo devolve lista vazia', () => {
    const relay = new HostStateRelay();
    relay.accept(1, [record(1, 1)]);
    relay.collectFor(2);

    expect(relay.collectFor(2)).toEqual([]);
  });

  it('comp. 6: entrega so o ultimo estado de cada jogador', () => {
    const relay = new HostStateRelay();
    relay.accept(1, [record(1, 1, 1)]);
    relay.accept(1, [record(1, 2, 2)]);
    relay.setLocal(record(0, 1, 3));
    relay.setLocal(record(0, 2, 4));

    const collected = relay.collectFor(2).sort((a, b) => a.netId - b.netId);

    expect(collected).toEqual([record(0, 2, 4), record(1, 2, 2)]);
  });

  it('comp. 6: estado novo volta a ser entregue', () => {
    const relay = new HostStateRelay();
    relay.accept(1, [record(1, 1)]);
    relay.collectFor(2);
    relay.accept(1, [record(1, 2)]);

    expect(relay.collectFor(2)).toEqual([record(1, 2)]);
  });

  it('comp. 6: remove apaga o jogador como remetente', () => {
    const relay = new HostStateRelay();
    relay.accept(1, [record(1, 500)]);
    relay.remove(1);

    expect(relay.collectFor(2)).toEqual([]);
    expect(relay.accept(1, [record(1, 1)])).not.toBeNull();
  });

  it('comp. 6: remove apaga o jogador como destinatario', () => {
    const relay = new HostStateRelay();
    relay.accept(1, [record(1, 1)]);
    relay.collectFor(2);
    relay.remove(2);

    expect(relay.collectFor(2)).toEqual([record(1, 1)]);
  });

  it('corrida: jogador sai com estado pendente e ninguem recebe o estado dele', () => {
    const relay = new HostStateRelay();
    relay.setLocal(record(0, 1));
    relay.accept(1, [record(1, 1)]);
    relay.remove(1);

    expect(senders(relay.collectFor(2))).toEqual([0]);
    expect(senders(relay.collectFor(3))).toEqual([0]);
  });
});

describe('comportamento 7: isFlushDue', () => {
  it('comp. 7: verdadeiro na primeira vez', () => {
    expect(new HostStateRelay().isFlushDue(0)).toBe(true);
  });

  it('comp. 7: verdadeiro a partir de 33 ms do ultimo markFlushed', () => {
    const relay = new HostStateRelay();
    relay.markFlushed(1000);

    expect(relay.isFlushDue(1032)).toBe(false);
    expect(relay.isFlushDue(1033)).toBe(true);
  });
});

describe('RemoteSequenceFilter (comportamento 11)', () => {
  it('comp. 11: aceita so sequencia nova, por jogador', () => {
    const filter = new RemoteSequenceFilter();

    expect(filter.accept(record(1, 10))).toBe(true);
    expect(filter.accept(record(1, 10))).toBe(false);
    expect(filter.accept(record(1, 9))).toBe(false);
    expect(filter.accept(record(2, 9))).toBe(true);
    expect(filter.accept(record(1, 11))).toBe(true);
  });

  it('comp. 11: remove esquece a sequencia do jogador', () => {
    const filter = new RemoteSequenceFilter();
    filter.accept(record(1, 500));
    filter.remove(1);

    expect(filter.accept(record(1, 1))).toBe(true);
  });
});
