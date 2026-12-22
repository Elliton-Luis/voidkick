import type { DataConnection } from 'peerjs';
import type { MpPlayerInfo } from './multiplayer';
import { PlayerStateRecord } from './playerStateCodec';
import { HostStateRelay, LocalState, LocalStateSender, RemoteSequenceFilter } from './playerStateSync';
import { StateChannel } from './stateChannel';

interface Room {
  getPlayers: () => MpPlayerInfo[];
  getLocalId: () => string;
  onRemoteState: (playerId: string, record: PlayerStateRecord) => void;
}

/** Troca de estados de uma sala: o host repassa, o cliente fala só com o host. */
export class RoomStateLink {
  private relay = new HostStateRelay();
  private filter = new RemoteSequenceFilter();
  private sender: LocalStateSender | null = null;
  private hostChannel: StateChannel | null = null;
  private clientChannels = new Map<string, StateChannel>();

  constructor(private room: Room) {}

  public openToHost(conn: DataConnection): void {
    this.hostChannel = new StateChannel(conn, (records) => this.receiveFromHost(records));
  }

  public openToClient(conn: DataConnection): void {
    const channel = new StateChannel(conn, (records) => this.receiveFromClient(conn.peer, records));
    this.clientChannels.set(conn.peer, channel);
  }

  public removeClient(peerId: string, netId: number | undefined): void {
    this.clientChannels.get(peerId)?.close();
    this.clientChannels.delete(peerId);
    if (netId !== undefined) this.relay.remove(netId);
  }

  public close(): void {
    this.hostChannel?.close();
    this.clientChannels.forEach((channel) => channel.close());
  }

  public sendLocal(state: LocalState, nowMs: number): void {
    const me = this.findPlayer(this.room.getLocalId());
    if (!me) return;
    if (this.sender?.netId !== me.netId) this.sender = new LocalStateSender(me.netId);

    if (me.isHost) {
      const record = this.sender.next(state, nowMs);
      if (record) this.relay.setLocal(record);
      this.flush(nowMs);
      return;
    }
    // Canal cheio ou fechado: não consome o envio, o próximo quadro tenta de novo.
    if (!this.hostChannel?.canSend()) return;
    const record = this.sender.next(state, nowMs);
    if (record) this.hostChannel.send([record]);
  }

  private findPlayer(peerId: string): MpPlayerInfo | undefined {
    return this.room.getPlayers().find((p) => p.id === peerId);
  }

  private flush(nowMs: number): void {
    if (!this.relay.isFlushDue(nowMs)) return;
    this.clientChannels.forEach((channel, peerId) => {
      const receiver = this.findPlayer(peerId);
      if (!receiver || !channel.canSend()) return;
      const records = this.relay.collectFor(receiver.netId);
      if (records.length === 0) return;
      channel.send(records);
      this.relay.markFlushed(nowMs);
    });
  }

  private receiveFromClient(peerId: string, records: PlayerStateRecord[]): void {
    const sender = this.findPlayer(peerId);
    if (!sender) return;
    const record = this.relay.accept(sender.netId, records);
    if (!record) return;
    this.room.onRemoteState(sender.id, record);
    this.flush(performance.now());
  }

  private receiveFromHost(records: PlayerStateRecord[]): void {
    for (const record of records) {
      const player = this.room.getPlayers().find((p) => p.netId === record.netId);
      if (!player || player.id === this.room.getLocalId()) continue;
      if (this.filter.accept(record)) this.room.onRemoteState(player.id, record);
    }
  }
}
