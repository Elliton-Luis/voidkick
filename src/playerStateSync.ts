import { isNewerSequence, PlayerStateRecord } from './playerStateCodec';

export const STATE_INTERVAL_MS = 33;
export const IDLE_RESEND_MS = 250;
// Zero: com rede lenta, qualquer fila só entrega estado velho; o canal descarta e manda o próximo.
export const MAX_BUFFERED_STATE_BYTES = 0;
export const EXTRAPOLATION_LIMIT_SEC = 0.5;

export type LocalState = Omit<PlayerStateRecord, 'netId' | 'sequence'>;

function fingerprint(state: LocalState): string {
  const { position, velocity, yaw, pitch, weapon, isSliding } = state;
  return [...position, ...velocity, yaw, pitch, weapon, isSliding].join();
}

export class LocalStateSender {
  private sequence = 0;
  private lastSentMs = -Infinity;
  private lastFingerprint = '';

  constructor(public readonly netId: number) {}

  public next(state: LocalState, nowMs: number): PlayerStateRecord | null {
    const elapsedMs = nowMs - this.lastSentMs;
    if (elapsedMs < STATE_INTERVAL_MS) return null;
    const current = fingerprint(state);
    if (current === this.lastFingerprint && elapsedMs < IDLE_RESEND_MS) return null;

    this.lastSentMs = nowMs;
    this.lastFingerprint = current;
    const record = { ...state, netId: this.netId, sequence: this.sequence };
    this.sequence = (this.sequence + 1) & 0xffff;
    return record;
  }
}

export class HostStateRelay {
  private latest = new Map<number, PlayerStateRecord>();
  private delivered = new Map<number, Map<number, PlayerStateRecord>>();
  private lastFlushMs = -Infinity;

  public accept(senderNetId: number, records: PlayerStateRecord[]): PlayerStateRecord | null {
    const record = records.find((r) => r.netId === senderNetId);
    if (!record) return null;
    const current = this.latest.get(senderNetId);
    if (current && !isNewerSequence(record.sequence, current.sequence)) return null;
    this.latest.set(senderNetId, record);
    return record;
  }

  public setLocal(record: PlayerStateRecord): void {
    this.latest.set(record.netId, record);
  }

  public remove(netId: number): void {
    this.latest.delete(netId);
    this.delivered.delete(netId);
    this.delivered.forEach((seen) => seen.delete(netId));
  }

  public isFlushDue(nowMs: number): boolean {
    return nowMs - this.lastFlushMs >= STATE_INTERVAL_MS;
  }

  public markFlushed(nowMs: number): void {
    this.lastFlushMs = nowMs;
  }

  public collectFor(receiverNetId: number): PlayerStateRecord[] {
    const seen = this.delivered.get(receiverNetId) ?? new Map<number, PlayerStateRecord>();
    this.delivered.set(receiverNetId, seen);
    const pending: PlayerStateRecord[] = [];
    this.latest.forEach((record, netId) => {
      if (netId === receiverNetId || seen.get(netId) === record) return;
      seen.set(netId, record);
      pending.push(record);
    });
    return pending;
  }
}

export class RemoteSequenceFilter {
  private sequences = new Map<number, number>();

  public accept(record: PlayerStateRecord): boolean {
    const current = this.sequences.get(record.netId);
    if (current !== undefined && !isNewerSequence(record.sequence, current)) return false;
    this.sequences.set(record.netId, record.sequence);
    return true;
  }

  public remove(netId: number): void {
    this.sequences.delete(netId);
  }
}
