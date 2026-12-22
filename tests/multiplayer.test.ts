import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerStateRecord } from '../src/playerStateCodec';
import type { MpPlayerInfo, MultiplayerCallbacks, MultiplayerManager } from '../src/multiplayer';
import type { ShotTraceEvent } from '../src/weapons';

type Listener = (...args: any[]) => void;

class Emitter {
  private listeners = new Map<string, Listener[]>();
  on(event: string, listener: Listener): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }
  once(event: string, listener: Listener): this {
    const wrapped: Listener = (...args) => {
      this.off(event, wrapped);
      listener(...args);
    };
    return this.on(event, wrapped);
  }
  off(event: string, listener: Listener): this {
    this.listeners.set(event, (this.listeners.get(event) ?? []).filter((l) => l !== listener));
    return this;
  }
  emit(event: string, ...args: any[]): void {
    (this.listeners.get(event) ?? []).forEach((l) => l(...args));
  }
}

class FakeChannel {
  readyState = 'connecting';
  bufferedAmount = 0;
  binaryType = 'blob';
  send = vi.fn();
  onopen: Listener | null = null;
  onmessage: Listener | null = null;
  onclose: Listener | null = null;
  onerror: Listener | null = null;
  private listeners = new Emitter();
  constructor(public label: string, public options: RTCDataChannelInit) {}
  addEventListener(event: string, listener: Listener): void {
    this.listeners.on(event, listener);
  }
  removeEventListener(event: string, listener: Listener): void {
    this.listeners.off(event, listener);
  }
  private fire(event: 'open' | 'message' | 'close', payload: object): void {
    this[`on${event}`]?.(payload);
    this.listeners.emit(event, payload);
  }
  open(): void {
    this.readyState = 'open';
    this.fire('open', {});
  }
  receive(data: ArrayBuffer): void {
    this.fire('message', { data });
  }
  close(): void {
    this.readyState = 'closed';
    this.fire('close', {});
  }
}

class FakeConnection extends Emitter {
  open = false;
  channels: FakeChannel[] = [];
  send = vi.fn();
  peerConnection = {
    createDataChannel: vi.fn((label: string, options: RTCDataChannelInit) => {
      const channel = new FakeChannel(label, options);
      this.channels.push(channel);
      return channel;
    }),
  };
  private closed = false;
  constructor(public peer: string) {
    super();
  }
  close = vi.fn(() => {
    if (this.closed) return;
    this.closed = true;
    this.open = false;
    this.channels.forEach((c) => c.close());
    this.emit('close');
  });
  establish(): void {
    this.open = true;
    this.emit('open');
    this.channels.forEach((c) => c.open());
  }
}

class FakePeer extends Emitter {
  static instances: FakePeer[] = [];
  id: string | undefined;
  destroyed = false;
  disconnected = false;
  connections: FakeConnection[] = [];
  constructor(id?: unknown) {
    super();
    this.id = typeof id === 'string' ? id : undefined;
    FakePeer.instances.push(this);
  }
  connect = vi.fn((target: string) => {
    const conn = new FakeConnection(target);
    this.connections.push(conn);
    return conn;
  });
  reconnect = vi.fn(() => {
    this.disconnected = false;
  });
  disconnect = vi.fn(() => {
    if (this.disconnected) return;
    this.disconnected = true;
    this.emit('disconnected', this.id);
  });
  destroy = vi.fn(() => {
    if (this.destroyed) return;
    this.disconnect();
    this.destroyed = true;
  });
  dropSignaling(): void {
    this.disconnected = true;
    this.emit('disconnected', this.id);
  }
}

const LOAD_FAILURE = 'FALHA AO CARREGAR A REDE. TENTE DE NOVO';

let isDownloadBroken = false;
let downloadCount = 0;
let Manager: typeof MultiplayerManager;
let codec: typeof import('../src/playerStateCodec');
let managers: MultiplayerManager[] = [];

function fakeDocument() {
  const context = new Proxy({}, { get: () => () => undefined, set: () => true });
  return { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
}

beforeEach(async () => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'],
  });
  vi.stubGlobal('document', fakeDocument());
  FakePeer.instances = [];
  isDownloadBroken = false;
  downloadCount = 0;
  managers = [];
  vi.resetModules();
  vi.doMock('peerjs', () => {
    downloadCount += 1;
    if (isDownloadBroken) throw new Error('chunk indisponivel');
    return { default: FakePeer, Peer: FakePeer };
  });
  ({ MultiplayerManager: Manager } = await import('../src/multiplayer'));
  codec = await import('../src/playerStateCodec');
});

afterEach(() => {
  managers.forEach((mp) => mp.disconnect());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function settle(): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await vi.dynamicImportSettled();
    await vi.advanceTimersByTimeAsync(0);
  }
}

function createManager() {
  const callbacks = {
    onStatusChange: vi.fn(),
    onRosterUpdate: vi.fn(),
    onRaceStart: vi.fn(),
    onRemoteShot: vi.fn(),
    onLocalKnocked: vi.fn(),
    onKillFeed: vi.fn(),
    onRaceWinner: vi.fn(),
  } satisfies MultiplayerCallbacks;
  const mp = new Manager(new THREE.Scene(), callbacks);
  managers.push(mp);
  return { mp, callbacks };
}

function step(mp: MultiplayerManager, ms = 40, x = 0): void {
  vi.advanceTimersByTime(ms);
  mp.update(ms / 1000, new THREE.Vector3(x, 1, 0), new THREE.Vector3(), 0, 0, 'pistol', false);
}

function run(mp: MultiplayerManager, frames: number): void {
  for (let i = 0; i < frames; i++) step(mp, 50);
}

async function openHost() {
  const { mp, callbacks } = createManager();
  mp.hostRoom('host', 0);
  await settle();
  const peer = FakePeer.instances.at(-1)!;
  peer.emit('open', peer.id);
  return { mp, callbacks, peer };
}

function joinClient(host: { mp: MultiplayerManager; peer: FakePeer }, peerId: string) {
  const conn = new FakeConnection(peerId);
  host.peer.emit('connection', conn);
  conn.establish();
  conn.emit('data', { t: 'join', name: peerId });
  const netId = host.mp.players.find((p) => p.id === peerId)!.netId;
  return { conn, channel: conn.channels[0], netId };
}

async function hostWithTwoClients() {
  const host = await openHost();
  const a = joinClient(host, 'alice');
  const b = joinClient(host, 'bruno');
  a.conn.send.mockClear();
  b.conn.send.mockClear();
  vi.advanceTimersByTime(100);
  return { ...host, a, b };
}

function player(id: string, netId: number, slotIndex: number): MpPlayerInfo {
  return { id, netId, name: id, color: '#26d9ff', wins: 0, isHost: netId === 0, slotIndex };
}

const ROSTER = () => ({
  t: 'roster',
  players: [player('host', 0, 0), player('me', 1, 1), player('rival', 2, 2)],
  levelIndex: 0,
  phase: 'lobby',
});

async function openClient({ withRoster = true } = {}) {
  const { mp, callbacks } = createManager();
  mp.joinRoom('me', 'ABCD');
  await settle();
  const peer = FakePeer.instances.at(-1)!;
  peer.emit('open', 'me');
  const conn = peer.connections[0];
  conn.establish();
  if (withRoster) conn.emit('data', ROSTER());
  conn.send.mockClear();
  return { mp, callbacks, peer, conn, channel: conn.channels[0] };
}

function state(netId: number, sequence: number, x: number, vx = 0): PlayerStateRecord {
  return {
    netId,
    sequence,
    position: [x, 2, 0],
    velocity: [vx, 0, 0],
    yaw: 0,
    pitch: 0,
    weapon: 'pistol',
    isSliding: false,
  };
}

const packet = (...records: PlayerStateRecord[]) => codec.encodePlayerStates(records);

function sentStates(channel: FakeChannel): PlayerStateRecord[] {
  return channel.send.mock.calls.flatMap(([buffer]) => codec.decodePlayerStates(buffer)!);
}

const xOf = (mp: MultiplayerManager, id: string) => mp.getRemoteTargets().find((t) => t.id === id)!.pos.x;

function hostileBuffers(netId: number): [string, ArrayBuffer][] {
  const broken = (change: (view: DataView) => void) => {
    const buffer = packet(state(netId, 1, 50));
    change(new DataView(buffer));
    return buffer;
  };
  return [
    ['vazio', new ArrayBuffer(0)],
    ['truncado', packet(state(netId, 1, 50)).slice(0, 12)],
    ['quantidade mentirosa', broken((v) => v.setUint8(1, 200))],
    ['posicao NaN', broken((v) => v.setFloat32(6, NaN, true))],
    ['posicao infinita', broken((v) => v.setFloat32(10, Infinity, true))],
    ['arma inexistente', broken((v) => v.setUint8(28, 7))],
  ];
}

describe('comportamento 8: repasse no host', () => {
  it('comp. 8: repassa o estado ao receber, sem esperar update', async () => {
    const { a, b } = await hostWithTwoClients();

    a.channel.receive(packet(state(a.netId, 1, 5)));

    expect(sentStates(b.channel)).toMatchObject([{ netId: a.netId, sequence: 1 }]);
  });

  it('comp. 8: lista vazia nao gera pacote', async () => {
    const { a } = await hostWithTwoClients();

    a.channel.receive(packet(state(a.netId, 1, 5)));

    expect(a.channel.send).not.toHaveBeenCalled();
  });

  it('comp. 8: segundo estado antes de 33 ms espera o proximo envio', async () => {
    const { mp, a, b } = await hostWithTwoClients();
    a.channel.receive(packet(state(a.netId, 1, 5)));
    vi.advanceTimersByTime(10);

    a.channel.receive(packet(state(a.netId, 2, 6)));
    expect(b.channel.send).toHaveBeenCalledTimes(1);
    step(mp);

    expect(sentStates(b.channel).filter((r) => r.netId === a.netId).map((r) => r.sequence)).toEqual([1, 2]);
  });

  it('comp. 8: o update envia o estado do host a todos', async () => {
    const { mp, a, b } = await hostWithTwoClients();

    step(mp, 40, 9);

    expect(sentStates(a.channel)).toMatchObject([{ netId: 0, position: [9, 1, 0] }]);
    expect(sentStates(b.channel)).toMatchObject([{ netId: 0 }]);
  });
});

describe('comportamento 9: canal de estado', () => {
  const CHANNEL_OPTIONS = { negotiated: true, id: 64, ordered: false, maxRetransmits: 0 };

  it('comp. 9: host e cliente criam o segundo canal sem reenvio e sem ordem', async () => {
    const { a } = await hostWithTwoClients();
    const client = await openClient();

    expect(a.conn.channels).toHaveLength(1);
    expect(client.conn.channels).toHaveLength(1);
    expect(a.channel.options).toMatchObject(CHANNEL_OPTIONS);
    expect(client.channel.options).toMatchObject(CHANNEL_OPTIONS);
    expect(a.channel.binaryType).toBe('arraybuffer');
    expect(client.channel.binaryType).toBe('arraybuffer');
  });

  it('comp. 9: o cliente envia estados so pelo segundo canal', async () => {
    const { mp, conn, channel } = await openClient();

    step(mp, 40, 3);

    expect(sentStates(channel)).toMatchObject([{ netId: 1, position: [3, 1, 0] }]);
    expect(conn.send).not.toHaveBeenCalled();
  });

  it('comp. 9: o cliente descarta o estado com 1 byte na fila', async () => {
    const { mp, conn, channel } = await openClient();
    channel.bufferedAmount = 1;

    step(mp, 40, 3);

    expect(channel.send).not.toHaveBeenCalled();
    expect(conn.send).not.toHaveBeenCalled();
  });

  it('comp. 9: o cliente nao envia nem enfileira com o canal fechado', async () => {
    const { mp, conn, channel } = await openClient();
    channel.readyState = 'connecting';

    step(mp, 40, 3);

    expect(channel.send).not.toHaveBeenCalled();
    expect(conn.send).not.toHaveBeenCalled();
  });

  it('comp. 9: com a fila vazia (0 bytes) envia', async () => {
    const { a, b } = await hostWithTwoClients();
    b.channel.bufferedAmount = 0;

    a.channel.receive(packet(state(a.netId, 1, 5)));

    expect(b.channel.send).toHaveBeenCalledTimes(1);
  });

  it.each<[string, Partial<FakeChannel>]>([
    ['fila com 1 byte', { bufferedAmount: 1 }],
    ['canal fechado', { readyState: 'connecting' }],
  ])('comp. 9: %s descarta o estado e nao o marca como entregue', async (_name, blocked) => {
    const { mp, a, b } = await hostWithTwoClients();
    Object.assign(b.channel, blocked);
    a.channel.receive(packet(state(a.netId, 1, 5)));
    expect(b.channel.send).not.toHaveBeenCalled();
    expect(b.conn.send).not.toHaveBeenCalled();

    Object.assign(b.channel, { bufferedAmount: 0, readyState: 'open' });
    step(mp);

    expect(sentStates(b.channel).filter((r) => r.netId === a.netId)).toMatchObject([{ sequence: 1 }]);
  });
});

describe('comportamento 10: netId', () => {
  it('comp. 10: host e 0, os outros crescem e nao ha reuso na sala', async () => {
    const host = await openHost();
    const a = joinClient(host, 'alice');
    const b = joinClient(host, 'bruno');
    a.conn.close();
    const c = joinClient(host, 'carla');

    expect([host.mp.players[0].netId, a.netId, b.netId]).toEqual([0, 1, 2]);
    expect(c.netId).toBe(3);
    expect(host.mp.players.map((p) => p.slotIndex)).toEqual([0, 1, 2]);
  });
});

describe('estado hostil no host (comportamentos 2 e 5)', () => {
  it('nunca: estado em nome de outro jogador nao move nem e repassado', async () => {
    const { mp, a, b } = await hostWithTwoClients();
    const c = joinClient({ mp, peer: FakePeer.instances[0] }, 'carla');
    vi.advanceTimersByTime(100);

    a.channel.receive(packet(state(b.netId, 1, 50)));
    run(mp, 20);

    expect(xOf(mp, 'bruno')).toBeCloseTo(0);
    expect(sentStates(c.channel).filter((r) => r.netId !== 0)).toEqual([]);
  });

  it('nunca: estado em nome de outro pelo canal confiavel tambem nao e aceito', async () => {
    const { mp, a, b } = await hostWithTwoClients();

    a.conn.emit('data', {
      t: 'state', id: 'bruno', p: [50, 2, 0], v: [0, 0, 0], yaw: 0, pitch: 0, w: 'pistol', sl: false,
    });
    run(mp, 20);

    expect(xOf(mp, 'bruno')).toBeCloseTo(0);
    expect(b.conn.send).not.toHaveBeenCalled();
  });

  it.each(['vazio', 'truncado', 'quantidade mentirosa', 'posicao NaN', 'posicao infinita', 'arma inexistente'])(
    'comp. 2: pacote %s nao lanca, nao move e nao e repassado',
    async (kind) => {
      const { mp, a, b } = await hostWithTwoClients();
      const [, buffer] = hostileBuffers(a.netId).find(([name]) => name === kind)!;

      a.channel.receive(buffer);
      run(mp, 10);

      expect(xOf(mp, 'alice')).toBeCloseTo(0);
      expect(sentStates(b.channel).filter((r) => r.netId === a.netId)).toEqual([]);
    }
  );
});

describe('comportamento 11: recepcao no cliente', () => {
  it('comp. 11: aceita o estado de um netId da lista', async () => {
    const { mp, channel } = await openClient();

    channel.receive(packet(state(2, 1, 50)));
    run(mp, 20);

    expect(xOf(mp, 'rival')).toBeCloseTo(50, 1);
  });

  it('comp. 11: ignora o proprio netId e um netId fora da lista', async () => {
    const { mp, channel } = await openClient();

    channel.receive(packet(state(1, 1, 50), state(9, 1, 50)));
    run(mp, 20);

    expect(mp.getRemoteTargets().map((t) => t.id).sort()).toEqual(['host', 'rival']);
    expect(xOf(mp, 'rival')).toBeCloseTo(0);
    expect(xOf(mp, 'host')).toBeCloseTo(0);
  });

  it('comp. 11: ignora sequencia mais antiga', async () => {
    const { mp, channel } = await openClient();

    channel.receive(packet(state(2, 10, 50)));
    channel.receive(packet(state(2, 9, -50)));
    run(mp, 20);

    expect(xOf(mp, 'rival')).toBeCloseTo(50, 1);
  });

  it('corrida: estado antes da lista e ignorado e o proximo vale', async () => {
    const { mp, conn, channel } = await openClient({ withRoster: false });

    channel.receive(packet(state(2, 1, 50)));
    expect(mp.getRemoteTargets()).toEqual([]);
    conn.emit('data', ROSTER());
    channel.receive(packet(state(2, 2, 30)));
    run(mp, 20);

    expect(xOf(mp, 'rival')).toBeCloseTo(30, 1);
  });
});

describe('comportamento 12: extrapolacao', () => {
  it('comp. 12: extrapola antes de 0,5 s e para depois', async () => {
    const { mp, channel } = await openClient();
    channel.receive(packet(state(2, 1, 0, 10)));

    run(mp, 8);
    expect(xOf(mp, 'rival')).toBeGreaterThan(0.8);
    run(mp, 60);

    // 10 m/s * 0,45 * 0,5 s = 2,25 m, com folga de um quadro de 50 ms
    expect(xOf(mp, 'rival')).toBeGreaterThan(1.95);
    expect(xOf(mp, 'rival')).toBeLessThan(2.55);
  });
});

const PELLETS: ShotTraceEvent[] = [
  { start: [1.114, 2.226, -3.338], end: [10.001, 2, -20.125], weapon: 'shotgun' },
  { start: [1.114, 2.226, -3.338], end: [12.3456, -4.5, -22.229], weapon: 'shotgun' },
  { start: [1.114, 2.226, -3.338], end: [-8.75, 0.004, -19], weapon: 'shotgun' },
];

function numbersIn(value: unknown): number[] {
  if (typeof value === 'number') return [value];
  if (value === null || typeof value !== 'object') return [];
  return Object.values(value).flatMap(numbersIn);
}

function expectSameTraces(received: ShotTraceEvent[]): void {
  expect(received.map((t) => t.weapon)).toEqual(['shotgun', 'shotgun', 'shotgun']);
  const flat = (list: ShotTraceEvent[]) => list.flatMap((t) => [...t.start, ...t.end]);
  const errors = flat(received).map((n, i) => Math.abs(n - flat(PELLETS)[i]));
  expect(errors).toHaveLength(18);
  expect(Math.max(...errors)).toBeLessThanOrEqual(0.01);
}

describe('comportamento 13: tiro', () => {
  it('comp. 13: pacote confiavel com uma origem e centimetros inteiros', async () => {
    const { mp, conn, channel } = await openClient();

    mp.broadcastShot(PELLETS);

    expect(conn.send).toHaveBeenCalledTimes(1);
    expect(channel.send).not.toHaveBeenCalled();
    const sent = conn.send.mock.calls[0][0];
    expect(sent).toMatchObject({ id: 'me' });
    expect(numbersIn(sent).filter((n) => !Number.isInteger(n))).toEqual([]);
    expect(numbersIn(sent).filter((n) => n === 111)).toHaveLength(1);
    expect(numbersIn(sent)).toContain(1235);
  });

  it('comp. 13: o host recebe os mesmos rastros e repassa aos outros', async () => {
    const client = await openClient();
    client.mp.broadcastShot(PELLETS);
    const sent = client.conn.send.mock.calls[0][0];
    const host = await openHost();
    const shooter = joinClient(host, 'me');
    const other = joinClient(host, 'bruno');
    shooter.conn.send.mockClear();

    shooter.conn.emit('data', sent);

    expectSameTraces(host.callbacks.onRemoteShot.mock.calls[0][1]);
    expect(other.conn.send).toHaveBeenLastCalledWith(sent);
    expect(shooter.conn.send).not.toHaveBeenCalled();
  });

  it('comp. 13: o cliente recebe os mesmos rastros do tiro do host', async () => {
    const host = await hostWithTwoClients();
    host.mp.broadcastShot(PELLETS);
    const sent = host.a.conn.send.mock.calls[0][0];
    const { callbacks, conn } = await openClient();

    conn.emit('data', sent);

    expectSameTraces(callbacks.onRemoteShot.mock.calls[0][1]);
  });

  it('comp. 13: tiro sem rastro nao gera pacote', async () => {
    const client = await openClient();
    const host = await hostWithTwoClients();

    client.mp.broadcastShot([]);
    host.mp.broadcastShot([]);

    expect(client.conn.send).not.toHaveBeenCalled();
    expect(host.a.conn.send).not.toHaveBeenCalled();
  });
});

describe('comportamento 14: eventos no canal confiavel', () => {
  it('comp. 14: cliente envia empurrao, queda e chegada com o mesmo conteudo', async () => {
    const { mp, conn, channel } = await openClient();
    conn.emit('data', { t: 'start_race', levelIndex: 0 });

    mp.sendKnockback('rival', new THREE.Vector3(1, 2, 3), 0.4, 'smg');
    mp.reportVoidKO('rival', 'smg');
    mp.notifyLocalGoalReached();

    expect(conn.send.mock.calls.map(([sent]) => sent)).toEqual([
      { t: 'knock', targetId: 'rival', attackerId: 'me', attackerName: 'ME', imp: [1, 2, 3], stun: 0.4, weapon: 'smg' },
      { t: 'void_ko', victimName: 'ME', attackerName: 'rival', weapon: 'smg' },
      { t: 'claim_win', id: 'me' },
    ]);
    expect(channel.send).not.toHaveBeenCalled();
  });

  it('comp. 14: host envia lista, inicio e vitoria pelo canal confiavel', async () => {
    const { mp, a, b } = await hostWithTwoClients();

    mp.hostSetLevel(2);
    mp.hostStartRace();
    b.conn.emit('data', { t: 'claim_win', id: 'bruno' });

    expect(a.conn.send.mock.calls.map(([sent]) => sent)).toMatchObject([
      { t: 'roster', levelIndex: 2 },
      { t: 'start_race', levelIndex: 2 },
      { t: 'winner', winnerId: 'bruno', winnerName: 'BRUNO' },
    ]);
    expect(a.channel.send).not.toHaveBeenCalled();
  });
});

describe('comportamentos 15 e 16: download do peerjs', () => {
  it('comp. 15: carregar o modulo do jogo nao baixa o peerjs, preload baixa', async () => {
    const { mp } = createManager();
    expect(downloadCount).toBe(0);

    await mp.preload();
    await settle();

    expect(downloadCount).toBe(1);
    expect(FakePeer.instances).toEqual([]);
  });

  it('comp. 15: preload engole a falha', async () => {
    isDownloadBroken = true;
    const { mp, callbacks } = createManager();

    await expect(Promise.resolve(mp.preload())).resolves.toBeUndefined();
    await settle();

    expect(downloadCount).toBe(1);
    expect(callbacks.onStatusChange).not.toHaveBeenCalled();
  });

  it.each<[string, (mp: MultiplayerManager) => void]>([
    ['criar', (mp) => mp.hostRoom('host', 0)],
    ['entrar', (mp) => mp.joinRoom('me', 'ABCD')],
  ])('comp. 16: falha ao %s mostra o erro e a proxima tentativa baixa de novo', async (_name, attempt) => {
    isDownloadBroken = true;
    const { mp, callbacks } = createManager();
    attempt(mp);
    await settle();
    expect(callbacks.onStatusChange).toHaveBeenLastCalledWith(LOAD_FAILURE, true);
    expect(FakePeer.instances).toEqual([]);

    isDownloadBroken = false;
    attempt(mp);
    await settle();

    expect(downloadCount).toBe(2);
    expect(FakePeer.instances).toHaveLength(1);
  });
});

describe('comportamento 17: reconexao com a sinalizacao', () => {
  it('comp. 17: reconecta depois de 3 s, repete e mantem os jogadores', async () => {
    const { peer, a, mp } = await hostWithTwoClients();

    peer.dropSignaling();
    vi.advanceTimersByTime(2999);
    expect(peer.reconnect).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(peer.reconnect).toHaveBeenCalledTimes(1);
    peer.dropSignaling();
    vi.advanceTimersByTime(3000);

    expect(peer.reconnect).toHaveBeenCalledTimes(2);
    expect(a.conn.close).not.toHaveBeenCalled();
    expect(mp.players).toHaveLength(3);
  });

  it('comp. 17: o cliente tambem reconecta', async () => {
    const { peer, conn } = await openClient();

    peer.dropSignaling();
    vi.advanceTimersByTime(3000);

    expect(peer.reconnect).toHaveBeenCalledTimes(1);
    expect(conn.close).not.toHaveBeenCalled();
  });

  it('comp. 17: um Peer que nao e o atual nao reconecta', async () => {
    const { mp, peer } = await openHost();
    mp.hostRoom('host', 0);
    await settle();

    peer.dropSignaling();
    vi.advanceTimersByTime(10000);

    expect(peer.reconnect).not.toHaveBeenCalled();
  });

  it('corrida: disconnect durante a espera de 3 s cancela a reconexao', async () => {
    const { mp, peer } = await openHost();
    peer.dropSignaling();
    vi.advanceTimersByTime(1000);

    mp.disconnect();
    vi.advanceTimersByTime(10000);

    expect(peer.reconnect).not.toHaveBeenCalled();
  });
});

describe('comportamento 18: open depois de reconectar', () => {
  it('comp. 18: host mantem lista, vitorias e fase e volta ao status da sala', async () => {
    const { mp, peer, callbacks, a } = await hostWithTwoClients();
    mp.hostStartRace();
    a.conn.emit('data', { t: 'claim_win', id: 'alice' });
    peer.dropSignaling();
    vi.advanceTimersByTime(3000);

    peer.emit('open', peer.id);

    expect(mp.players.map((p) => [p.id, p.wins])).toEqual([[peer.id, 0], ['alice', 1], ['bruno', 0]]);
    expect(mp.phase).toBe('winner');
    expect(callbacks.onStatusChange).toHaveBeenLastCalledWith(
      `SALA ${mp.roomCode} ATIVA`,
      ...callbacks.onStatusChange.mock.lastCall!.slice(1)
    );
    expect(callbacks.onStatusChange.mock.lastCall![1]).toBeFalsy();
  });

  it('comp. 18: cliente nao abre outra conexao e volta ao status conectado', async () => {
    const { mp, peer, callbacks } = await openClient();
    peer.dropSignaling();
    vi.advanceTimersByTime(3000);

    peer.emit('open', 'me');

    expect(peer.connect).toHaveBeenCalledTimes(1);
    expect(mp.players).toHaveLength(3);
    expect(callbacks.onStatusChange.mock.lastCall![0]).toBe('CONECTADO // SALA ABCD');
    expect(callbacks.onStatusChange.mock.lastCall![1]).toBeFalsy();
  });
});

describe('corridas em par', () => {
  it.each<[string, (mp: MultiplayerManager) => void]>([
    ['criar', (mp) => mp.hostRoom('host', 0)],
    ['entrar', (mp) => mp.joinRoom('me', 'ABCD')],
  ])('corrida: disconnect durante o download ao %s nao cria Peer', async (_name, attempt) => {
    const { mp } = createManager();

    attempt(mp);
    mp.disconnect();
    await settle();

    expect(FakePeer.instances).toEqual([]);
  });

  it('corrida: criar e logo entrar cria so o Peer de entrar', async () => {
    const { mp } = createManager();

    mp.hostRoom('host', 0);
    mp.joinRoom('me', 'ABCD');
    await settle();

    expect(FakePeer.instances.map((p) => p.id)).toEqual([undefined]);
  });

  it('corrida: entrar e logo criar cria so o Peer de criar', async () => {
    const { mp } = createManager();

    mp.joinRoom('me', 'ABCD');
    mp.hostRoom('host', 0);
    await settle();

    expect(FakePeer.instances.map((p) => p.id)).toEqual([`voidkick-rm-${mp.roomCode}`]);
  });

  it('corrida: jogador sai com estado pendente e ninguem o recebe', async () => {
    const { mp, a, b } = await hostWithTwoClients();
    b.channel.readyState = 'connecting';
    a.channel.receive(packet(state(a.netId, 1, 5)));
    a.conn.close();

    b.channel.readyState = 'open';
    step(mp);

    expect(sentStates(b.channel).map((r) => r.netId)).toEqual([0]);
  });
});
