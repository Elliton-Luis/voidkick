import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MultiplayerCallbacks, MultiplayerManager, MpPlayerInfo } from '../src/multiplayer';
import type { PlayerStateRecord } from '../src/playerStateCodec';
import { FakeConnection, fakeDocument, FakePeer } from './peerDoubles';
import { listMeshes, watchDisposals } from './sceneReading';

const CYAN = '#26d9ff';
const ORANGE = '#ff8c24';
const GREEN = '#39e58c';
const RED = '#ff3355';
const MAGENTA = '#d946ef';
const ROOM_FULL = 'SALA CHEIA (8/8)';
const ROOM_CLOSED = 'SALA ENCERRADA PELO HOST';
const SEVEN = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'];

const HOSTILE_COLORS: [string, unknown][] = [
  ['vazia', ''],
  ['nome de cor', 'red'],
  ['3 digitos', '#fff'],
  ['8 digitos', '#39e58cff'],
  ['sem #', '39e58c'],
  ['fora do hexadecimal', '#gggggg'],
  ['com sobra', '#39e58c" onload="x'],
  ['html', '<img src=x onerror=alert(1)>'],
  ['numero', 3794316],
  ['lista', [GREEN]],
  ['objeto', { toString: () => GREEN }],
];

let Manager: typeof MultiplayerManager;
let codec: typeof import('../src/playerStateCodec');
let managers: MultiplayerManager[] = [];

beforeEach(async () => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'],
  });
  vi.stubGlobal('document', fakeDocument());
  FakePeer.instances = [];
  managers = [];
  vi.resetModules();
  vi.doMock('peerjs', () => ({ default: FakePeer, Peer: FakePeer }));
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
  const teleports: { from: number[]; color: string }[] = [];
  const callbacks = {
    onStatusChange: vi.fn(),
    onRosterUpdate: vi.fn(),
    onRaceStart: vi.fn(),
    onRemoteShot: vi.fn(),
    onLocalKnocked: vi.fn(),
    onKillFeed: vi.fn(),
    onRaceWinner: vi.fn(),
    onRemoteTeleport: vi.fn((from: THREE.Vector3, color: string) => {
      teleports.push({ from: from.toArray(), color });
    }),
  } satisfies MultiplayerCallbacks;
  const scene = new THREE.Scene();
  const mp = new Manager(scene, callbacks);
  managers.push(mp);
  return { mp, callbacks, scene, teleports };
}

async function openHost(wantedColor?: string | null) {
  const created = createManager();
  created.mp.hostRoom('host', 0, wantedColor);
  await settle();
  const peer = FakePeer.instances.at(-1)!;
  peer.emit('open', peer.id);
  return { ...created, peer };
}

type Host = Awaited<ReturnType<typeof openHost>>;

function connect(host: Host, peerId: string) {
  const conn = new FakeConnection(peerId);
  host.peer.emit('connection', conn);
  conn.establish();
  return conn;
}

function join(host: Host, peerId: string, extra: object = {}) {
  const conn = connect(host, peerId);
  conn.emit('data', { t: 'join', name: peerId, ...extra });
  return conn;
}

const find = (mp: MultiplayerManager, id: string) => mp.players.find((p) => p.id === id);
const colorOf = (mp: MultiplayerManager, id: string) => find(mp, id)?.color;
const snapshot = (mp: MultiplayerManager) => structuredClone(mp.players);
const sentTypes = (conn: FakeConnection) => conn.send.mock.calls.map(([sent]) => sent.t);

async function fullRoom() {
  const host = await openHost();
  const conns = SEVEN.map((id) => join(host, id));
  return { host, conns };
}

async function hostWithTwoClients() {
  const host = await openHost();
  const a = join(host, 'alice');
  const b = join(host, 'bruno');
  a.send.mockClear();
  b.send.mockClear();
  host.callbacks.onRosterUpdate.mockClear();
  return { host, a, b };
}

function player(id: string, netId: number, color: string): MpPlayerInfo {
  return { id, netId, name: id, color, wins: 0, isHost: netId === 0, slotIndex: netId };
}

const roster = (rivalColor = GREEN) => ({
  t: 'roster',
  players: [player('host', 0, CYAN), player('me', 1, ORANGE), player('rival', 2, rivalColor)],
  levelIndex: 0,
  phase: 'lobby',
});

async function openClient(wantedColor?: string | null) {
  const created = createManager();
  created.mp.joinRoom('me', 'ABCD', wantedColor);
  await settle();
  const peer = FakePeer.instances.at(-1)!;
  peer.emit('open', 'me');
  const conn = peer.connections[0];
  conn.establish();
  return { ...created, peer, conn, channel: conn.channels[0] };
}

async function clientInRoom() {
  const client = await openClient();
  client.conn.emit('data', roster());
  client.conn.send.mockClear();
  return client;
}

function packet(netId: number, sequence: number, position: [number, number, number]): ArrayBuffer {
  const record: PlayerStateRecord = {
    netId,
    sequence,
    position,
    velocity: [0, 0, 0],
    yaw: 0,
    pitch: 0,
    weapon: 'pistol',
    isSliding: false,
  };
  return codec.encodePlayerStates([record]);
}

describe('task 06 comp. 2: sala para 8', () => {
  it('o setimo cliente entra e completa 8 com o host', async () => {
    const { host, conns } = await fullRoom();

    expect(host.mp.players).toHaveLength(8);
    expect(sentTypes(conns[6])).not.toContain('room_full');
  });

  it('o nono recebe room_full, nao entra na lista nem ganha robo', async () => {
    const { host } = await fullRoom();
    const before = snapshot(host.mp);

    const ninth = join(host, 'nono');

    expect(ninth.send).toHaveBeenCalledWith({ t: 'room_full' });
    expect(host.mp.players).toEqual(before);
    expect(host.scene.children).toHaveLength(7);
  });

  it('a conexao do recusado fecha em 1 s, sem mexer na lista', async () => {
    const { host, conns } = await fullRoom();
    const ninth = join(host, 'nono');
    expect(ninth.close).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);

    expect(ninth.close).toHaveBeenCalled();
    expect(host.mp.players).toHaveLength(8);
    expect(conns.filter((c) => c.close.mock.calls.length > 0)).toEqual([]);
  });

  it('quando alguem sai, a vaga abre', async () => {
    const { host, conns } = await fullRoom();

    conns[2].close();
    const late = join(host, 'novo');

    expect(sentTypes(late)).not.toContain('room_full');
    expect(host.mp.players).toHaveLength(8);
    expect(host.mp.players.map((p) => p.slotIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('corrida: join do nono antes da saida e recusado', async () => {
    const { host, conns } = await fullRoom();

    const ninth = join(host, 'nono');
    conns[0].close();

    expect(ninth.send).toHaveBeenCalledWith({ t: 'room_full' });
    expect(find(host.mp, 'nono')).toBeUndefined();
    expect(host.mp.players).toHaveLength(7);
  });

  it('no cliente recusado o status SALA CHEIA nao e trocado pelo de sala encerrada', async () => {
    const { conn, callbacks } = await openClient();

    conn.emit('data', { t: 'room_full' });
    conn.close();

    expect(callbacks.onStatusChange).toHaveBeenLastCalledWith(ROOM_FULL, true);
    expect(callbacks.onStatusChange).not.toHaveBeenCalledWith(ROOM_CLOSED, true);
  });

  it('sem recusa, o fechamento mostra sala encerrada', async () => {
    const { conn, callbacks } = await clientInRoom();

    conn.close();

    expect(callbacks.onStatusChange).toHaveBeenLastCalledWith(ROOM_CLOSED, true);
  });

  it('a recusa nao vale para a sala seguinte', async () => {
    const { mp, conn, callbacks } = await openClient();
    conn.emit('data', { t: 'room_full' });
    conn.close();

    mp.joinRoom('me', 'WXYZ');
    await settle();
    const peer = FakePeer.instances.at(-1)!;
    peer.emit('open', 'me');
    peer.connections[0].establish();
    peer.connections[0].close();

    expect(callbacks.onStatusChange).toHaveBeenLastCalledWith(ROOM_CLOSED, true);
  });
});

describe('task 06 comp. 3: quem nao esta na lista', () => {
  it.each<[string, object]>([
    ['shot', { t: 'shot', id: 'intruso', w: 'pistol', o: [0, 0, 0], e: [[100, 0, 0]] }],
    ['knock no host', knock('host')],
    ['knock em outro', knock('alice')],
    ['void_ko', { t: 'void_ko', victimName: 'ALICE', attackerName: 'X', attackerId: 'intruso', weapon: 'pistol' }],
    ['claim_win', { t: 'claim_win', id: 'intruso' }],
    ['set_color', { t: 'set_color', color: MAGENTA }],
  ])('o host ignora %s', async (_name, sent) => {
    const { host, a, b } = await hostWithTwoClients();
    host.mp.hostStartRace();
    const stranger = connect(host, 'intruso');
    const before = snapshot(host.mp);
    a.send.mockClear();
    b.send.mockClear();
    host.callbacks.onRosterUpdate.mockClear();
    const target = sent as { targetId?: string };
    if (target.targetId === 'host') target.targetId = host.mp.localId;

    stranger.emit('data', sent);

    expect(a.send).not.toHaveBeenCalled();
    expect(b.send).not.toHaveBeenCalled();
    expect(host.callbacks.onRemoteShot).not.toHaveBeenCalled();
    expect(host.callbacks.onLocalKnocked).not.toHaveBeenCalled();
    expect(host.callbacks.onKillFeed).not.toHaveBeenCalled();
    expect(host.callbacks.onRaceWinner).not.toHaveBeenCalled();
    expect(host.callbacks.onRosterUpdate).not.toHaveBeenCalled();
    expect(host.mp.players).toEqual(before);
  });

  it('o recusado por sala cheia tambem e ignorado', async () => {
    const { host, conns } = await fullRoom();
    host.mp.hostStartRace();
    const ninth = join(host, 'nono');

    ninth.emit('data', { t: 'claim_win', id: 'nono' });
    ninth.emit('data', { t: 'void_ko', victimName: 'A', attackerName: 'B', attackerId: 'nono', weapon: 'pistol' });

    expect(host.callbacks.onKillFeed).not.toHaveBeenCalled();
    expect(sentTypes(conns[0])).not.toContain('void_ko');
    expect(host.mp.phase).toBe('racing');
  });

  it('segundo join da mesma conexao e ignorado, sem reenviar a lista', async () => {
    const { host, a, b } = await hostWithTwoClients();
    host.mp.hostStartRace();
    const before = snapshot(host.mp);
    a.send.mockClear();
    b.send.mockClear();
    host.callbacks.onRosterUpdate.mockClear();

    a.emit('data', { t: 'join', name: 'outro', color: MAGENTA });

    expect(host.mp.players).toEqual(before);
    expect(a.send).not.toHaveBeenCalled();
    expect(b.send).not.toHaveBeenCalled();
    expect(host.callbacks.onRosterUpdate).not.toHaveBeenCalled();
  });
});

function knock(targetId: string) {
  return {
    t: 'knock',
    targetId,
    attackerId: 'intruso',
    attackerName: 'X',
    imp: [1, 1, 1],
    stun: 0.2,
    weapon: 'pistol',
  };
}

describe('task 06 comp. 4, 5 e 11: cor na sala', () => {
  it('comp. 5: o host usa a cor pedida por ele', async () => {
    const host = await openHost(MAGENTA);

    expect(host.mp.players[0].color).toBe(MAGENTA);
  });

  it.each<[string | null]>([[null], ['red'], ['#123456']])(
    'comp. 4: host com pedido %s fica com a primeira cor',
    async (wanted) => {
      const host = await openHost(wanted);

      expect(host.mp.players[0].color).toBe(CYAN);
    }
  );

  it('comp. 5: join com cor livre recebe a cor', async () => {
    const host = await openHost();

    join(host, 'alice', { color: MAGENTA });

    expect(colorOf(host.mp, 'alice')).toBe(MAGENTA);
  });

  it.each<[string, object]>([
    ['ocupada', { color: CYAN }],
    ['fora da paleta', { color: '#123456' }],
    ['ausente', {}],
  ])('comp. 5: join com cor %s entra com a primeira livre', async (_name, extra) => {
    const host = await openHost();

    join(host, 'alice', extra);

    expect(colorOf(host.mp, 'alice')).toBe(ORANGE);
  });

  it.each(HOSTILE_COLORS)('comp. 11: join com cor %s e invalido', async (_name, color) => {
    const host = await openHost();

    const conn = join(host, 'alice', { color });

    expect(host.mp.players).toHaveLength(1);
    expect(conn.send).not.toHaveBeenCalled();
  });

  it('nunca: dois jogadores com a mesma cor, mesmo com todos pedindo a mesma', async () => {
    const host = await openHost(CYAN);

    SEVEN.forEach((id) => join(host, id, { color: CYAN }));

    expect(new Set(host.mp.players.map((p) => p.color)).size).toBe(8);
  });

  it('nunca: quem entra depois de uma saida nao repete cor', async () => {
    const host = await openHost();
    const a = join(host, 'alice');
    join(host, 'bruno');

    a.close();
    join(host, 'carla');

    expect([colorOf(host.mp, 'bruno'), colorOf(host.mp, 'carla')]).toEqual([GREEN, ORANGE]);
  });

  it('comp. 5: set_color de cor livre troca e envia a lista nova a todos', async () => {
    const { host, a, b } = await hostWithTwoClients();

    a.emit('data', { t: 'set_color', color: MAGENTA });

    const expected = expect.objectContaining({
      t: 'roster',
      players: expect.arrayContaining([expect.objectContaining({ id: 'alice', color: MAGENTA })]),
    });
    expect(colorOf(host.mp, 'alice')).toBe(MAGENTA);
    expect(a.send).toHaveBeenCalledWith(expected);
    expect(b.send).toHaveBeenCalledWith(expected);
    expect(host.callbacks.onRosterUpdate).toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ['do host', CYAN],
    ['de outro cliente', GREEN],
    ['fora da paleta', '#123456'],
    ['ausente', undefined],
    ['nula', null],
    ...HOSTILE_COLORS,
  ])('comp. 5 e 11: set_color com cor %s nao muda nada nem gera lista', async (_name, color) => {
    const { host, a, b } = await hostWithTwoClients();
    const before = snapshot(host.mp);

    a.emit('data', { t: 'set_color', color });

    expect(host.mp.players).toEqual(before);
    expect(a.send).not.toHaveBeenCalled();
    expect(b.send).not.toHaveBeenCalled();
    expect(host.callbacks.onRosterUpdate).not.toHaveBeenCalled();
  });

  it('corrida: dois pedidos da mesma cor, o primeiro ganha', async () => {
    const { host, a, b } = await hostWithTwoClients();

    b.emit('data', { t: 'set_color', color: MAGENTA });
    a.emit('data', { t: 'set_color', color: MAGENTA });

    expect(colorOf(host.mp, 'bruno')).toBe(MAGENTA);
    expect(colorOf(host.mp, 'alice')).toBe(ORANGE);
  });

  it('corrida: host e cliente pedem a mesma cor e o host chega antes', async () => {
    const { host, a } = await hostWithTwoClients();

    host.mp.chooseColor(MAGENTA);
    a.emit('data', { t: 'set_color', color: MAGENTA });

    expect(host.mp.players[0].color).toBe(MAGENTA);
    expect(colorOf(host.mp, 'alice')).toBe(ORANGE);
  });

  it('comp. 5: chooseColor no host troca a cor e envia a lista', async () => {
    const { host, a } = await hostWithTwoClients();

    host.mp.chooseColor(RED);

    expect(host.mp.players[0].color).toBe(RED);
    expect(sentTypes(a)).toEqual(['roster']);
    expect(host.callbacks.onRosterUpdate).toHaveBeenCalled();
  });

  it.each([ORANGE, '#123456', 'red'])(
    'comp. 5: chooseColor no host recusa %s sem gerar lista',
    async (color) => {
      const { host, a } = await hostWithTwoClients();

      host.mp.chooseColor(color);

      expect(host.mp.players[0].color).toBe(CYAN);
      expect(a.send).not.toHaveBeenCalled();
      expect(host.callbacks.onRosterUpdate).not.toHaveBeenCalled();
    }
  );

  it('comp. 5: chooseColor no cliente pede a troca ao host', async () => {
    const { mp, conn } = await clientInRoom();

    mp.chooseColor(MAGENTA);

    expect(conn.send.mock.calls).toEqual([[{ t: 'set_color', color: MAGENTA }]]);
  });

  it('comp. 5: chooseColor fora da sala nao lanca nem cria jogador', () => {
    const { mp } = createManager();

    mp.chooseColor(MAGENTA);

    expect(mp.players).toEqual([]);
  });

  it.each<[string, string | null | undefined, string]>([
    ['pedida', MAGENTA, MAGENTA],
    ['nula', null, ORANGE],
    ['nao informada', undefined, ORANGE],
  ])('comp. 5: o join que o cliente envia com cor %s e aceito', async (_name, wanted, given) => {
    const client = await openClient(wanted);
    const [sent] = client.conn.send.mock.calls[0];
    const host = await openHost();

    connect(host, 'me').emit('data', sent);

    expect(colorOf(host.mp, 'me')).toBe(given);
  });

  it.each(HOSTILE_COLORS)('comp. 11: cliente descarta lista com cor %s', async (_name, color) => {
    const { mp, conn, callbacks } = await clientInRoom();
    const before = snapshot(mp);
    callbacks.onRosterUpdate.mockClear();

    conn.emit('data', roster(color as string));

    expect(mp.players).toEqual(before);
    expect(callbacks.onRosterUpdate).not.toHaveBeenCalled();
  });

  it('comp. 11: cliente descarta vitoria com cor invalida na lista', async () => {
    const { mp, conn, callbacks } = await clientInRoom();

    conn.emit('data', {
      t: 'winner',
      winnerId: 'rival',
      winnerName: 'RIVAL',
      players: roster('red').players,
    });

    expect(callbacks.onRaceWinner).not.toHaveBeenCalled();
    expect(colorOf(mp, 'rival')).toBe(GREEN);
  });
});

const robotAt = (scene: THREE.Scene, x: number) =>
  scene.children.find((c) => Math.abs(c.position.x - x) < 0.01)!;

function watchRobot(root: THREE.Object3D) {
  const sprite = root.children.find((c) => (c as THREE.Sprite).isSprite) as THREE.Sprite;
  const flame = listMeshes(root).find((m) => m.geometry.type === 'ConeGeometry')!;
  const counts = watchDisposals([
    sprite.material,
    sprite.material.map!,
    flame.geometry,
    flame.material as THREE.Material,
  ]);
  return () => [...counts.values()];
}

describe('task 06 comp. 6: cor nova refaz o rival', () => {
  async function clientWithRivalAt50() {
    const client = await clientInRoom();
    client.channel.receive(packet(2, 1, [50, 2, 0]));
    const { pos } = client.mp.getRemoteTargets().find((t) => t.id === 'rival')!;
    const rival = client.scene.children.find((c) => c.position === pos)!;
    rival.position.set(50, 2, 0);
    return { ...client, rival };
  }

  it('robo e placa novos ficam na mesma posicao e os antigos sao liberados', async () => {
    const { mp, conn, scene, rival } = await clientWithRivalAt50();
    const disposed = watchRobot(rival);

    conn.emit('data', roster(MAGENTA));

    const rebuilt = robotAt(scene, 50);
    expect(rebuilt).not.toBe(rival);
    expect(rebuilt.position.toArray()).toEqual([50, 2, 0]);
    expect(scene.children).toHaveLength(2);
    expect(scene.children).not.toContain(rival);
    expect(disposed()).toEqual([1, 1, 1, 1]);
    expect(mp.getRemoteTargets().find((t) => t.id === 'rival')!.pos).toBe(rebuilt.position);
  });

  it('lista sem mudanca de cor nao refaz nada', async () => {
    const { conn, scene, rival } = await clientWithRivalAt50();
    const robots = [...scene.children];
    const disposed = watchRobot(rival);

    conn.emit('data', roster());

    expect(scene.children).toEqual(robots);
    expect(disposed()).toEqual([0, 0, 0, 0]);
  });

  it('no host o set_color refaz so o robo de quem trocou', async () => {
    const { host, a } = await hostWithTwoClients();
    const [alice, bruno] = host.scene.children;
    const disposed = watchRobot(alice);

    a.emit('data', { t: 'set_color', color: MAGENTA });

    expect(host.scene.children).toHaveLength(2);
    expect(host.scene.children).not.toContain(alice);
    expect(host.scene.children).toContain(bruno);
    expect(disposed()).toEqual([1, 1, 1, 1]);
  });
});

describe('task 06 comp. 10: onRemoteTeleport', () => {
  it.each<[string, [number, number, number]]>([
    ['12 m em x', [12, 2, 0]],
    ['12 m em y', [0, -10, 0]],
  ])('%s nao chama', async (_name, next) => {
    const { channel, callbacks } = await clientInRoom();
    channel.receive(packet(2, 1, [0, 2, 0]));

    channel.receive(packet(2, 2, next));

    expect(callbacks.onRemoteTeleport).not.toHaveBeenCalled();
  });

  it.each<[string, [number, number, number]]>([
    ['12,5 m em x', [12.5, 2, 0]],
    ['12,5 m em y', [0, -10.5, 0]],
    ['13 m na diagonal', [5, -10, 0]],
  ])('%s chama com a posicao anterior e a cor', async (_name, next) => {
    const { channel, teleports } = await clientInRoom();
    channel.receive(packet(2, 1, [0, 2, 0]));

    channel.receive(packet(2, 2, next));

    expect(teleports).toEqual([{ from: [0, 2, 0], color: GREEN }]);
  });

  it('o primeiro estado de um rival nao chama', async () => {
    const { channel, callbacks } = await clientInRoom();

    channel.receive(packet(2, 1, [80, 30, -200]));

    expect(callbacks.onRemoteTeleport).not.toHaveBeenCalled();
  });

  it('estado atrasado e distante nao chama', async () => {
    const { channel, callbacks } = await clientInRoom();
    channel.receive(packet(2, 5, [0, 2, 0]));

    channel.receive(packet(2, 4, [80, 2, 0]));

    expect(callbacks.onRemoteTeleport).not.toHaveBeenCalled();
  });

  it('no host tambem chama, com a cor do cliente', async () => {
    const { host, a } = await hostWithTwoClients();
    const netId = find(host.mp, 'alice')!.netId;
    a.channels[0].receive(packet(netId, 1, [0, 2, 0]));

    a.channels[0].receive(packet(netId, 2, [0, 2, -40]));

    expect(host.teleports).toEqual([{ from: [0, 2, 0], color: ORANGE }]);
  });
});

describe('task 06 comp. 12: 1 troca de cor por jogador a cada 250 ms', () => {
  const askColor = (conn: FakeConnection, color: string) =>
    conn.emit('data', { t: 'set_color', color });

  it('aos 249 ms o pedido e ignorado, sem lista nova', async () => {
    const { host, a, b } = await hostWithTwoClients();
    askColor(a, MAGENTA);
    a.send.mockClear();
    b.send.mockClear();
    host.callbacks.onRosterUpdate.mockClear();
    vi.advanceTimersByTime(249);

    askColor(a, RED);

    expect(colorOf(host.mp, 'alice')).toBe(MAGENTA);
    expect(a.send).not.toHaveBeenCalled();
    expect(b.send).not.toHaveBeenCalled();
    expect(host.callbacks.onRosterUpdate).not.toHaveBeenCalled();
  });

  it('aos 250 ms o pedido e aceito', async () => {
    const { host, a } = await hostWithTwoClients();
    askColor(a, MAGENTA);
    vi.advanceTimersByTime(250);

    askColor(a, RED);

    expect(colorOf(host.mp, 'alice')).toBe(RED);
  });

  it('um jogador nao gasta o limite do outro', async () => {
    const { host, a, b } = await hostWithTwoClients();

    askColor(a, MAGENTA);
    askColor(b, RED);

    expect([colorOf(host.mp, 'alice'), colorOf(host.mp, 'bruno')]).toEqual([MAGENTA, RED]);
  });
});

describe('task 06 comp. 13: lista com no maximo 8 jogadores', () => {
  const crowd = (total: number) =>
    Array.from({ length: total }, (_, i) =>
      player(['host', 'me'][i] ?? `p${i}`, i, [CYAN, ORANGE, GREEN, RED, MAGENTA][i % 5])
    );
  const rosterOf = (total: number) => ({ ...roster(), players: crowd(total) });
  const winnerOf = (total: number) => ({
    t: 'winner',
    winnerId: 'host',
    winnerName: 'HOST',
    players: crowd(total),
  });

  it('roster com 8 jogadores e aceito', async () => {
    const { mp, conn, scene } = await clientInRoom();

    conn.emit('data', rosterOf(8));

    expect(mp.players).toHaveLength(8);
    expect(scene.children).toHaveLength(7);
  });

  it('roster com 9 jogadores e descartado, sem criar robos', async () => {
    const { mp, conn, scene, callbacks } = await clientInRoom();
    const before = snapshot(mp);
    const robots = [...scene.children];
    callbacks.onRosterUpdate.mockClear();

    conn.emit('data', rosterOf(9));

    expect(mp.players).toEqual(before);
    expect(scene.children).toEqual(robots);
    expect(callbacks.onRosterUpdate).not.toHaveBeenCalled();
  });

  it('winner com 8 jogadores e aceito', async () => {
    const { mp, conn, callbacks } = await clientInRoom();

    conn.emit('data', winnerOf(8));

    expect(callbacks.onRaceWinner).toHaveBeenCalledTimes(1);
    expect(mp.players).toHaveLength(8);
  });

  it('winner com 9 jogadores e descartado, sem criar robos', async () => {
    const { mp, conn, scene, callbacks } = await clientInRoom();
    const before = snapshot(mp);
    const robots = [...scene.children];

    conn.emit('data', winnerOf(9));

    expect(callbacks.onRaceWinner).not.toHaveBeenCalled();
    expect(mp.players).toEqual(before);
    expect(scene.children).toEqual(robots);
  });
});
