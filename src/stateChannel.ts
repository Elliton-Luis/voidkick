import type { DataConnection } from 'peerjs';
import { decodePlayerStates, encodePlayerStates, PlayerStateRecord } from './playerStateCodec';
import { MAX_BUFFERED_STATE_BYTES } from './playerStateSync';

// Fixo dos dois lados: canal negociado não dispara ondatachannel.
const STATE_CHANNEL_ID = 64;

/** Canal sem reenvio e sem ordem: estado velho não serve. */
export class StateChannel {
  private channel: RTCDataChannel;

  constructor(conn: DataConnection, onRecords: (records: PlayerStateRecord[]) => void) {
    this.channel = conn.peerConnection.createDataChannel('player-state', {
      negotiated: true,
      id: STATE_CHANNEL_ID,
      ordered: false,
      maxRetransmits: 0,
    });
    this.channel.binaryType = 'arraybuffer';
    this.channel.onmessage = (event) => {
      if (!(event.data instanceof ArrayBuffer)) return;
      const records = decodePlayerStates(event.data);
      if (records) onRecords(records);
    };
  }

  public canSend(): boolean {
    return (
      this.channel.readyState === 'open' && this.channel.bufferedAmount <= MAX_BUFFERED_STATE_BYTES
    );
  }

  public send(records: PlayerStateRecord[]): void {
    this.channel.send(encodePlayerStates(records));
  }

  public close(): void {
    this.channel.onmessage = null;
    this.channel.close();
  }
}
