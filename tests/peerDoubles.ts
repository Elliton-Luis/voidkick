import { vi } from 'vitest';

type Listener = (...args: any[]) => void;

export class Emitter {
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

export class FakeChannel {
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

export class FakeConnection extends Emitter {
  open = false;
  channels: FakeChannel[] = [];
  send = vi.fn();
  peerConnection = {
    createDataChannel: vi.fn((label: string, options: RTCDataChannelInit) => {
      const channel = new FakeChannel(label, options);
      // Como no navegador: canal criado com a conexao ja aberta tambem abre.
      if (this.open) channel.readyState = 'open';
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

export class FakePeer extends Emitter {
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

export function fakeDocument() {
  const context = new Proxy({}, { get: () => () => undefined, set: () => true });
  return { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
}
