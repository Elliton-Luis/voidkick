import type Peer from 'peerjs';

const RECONNECT_DELAY_MS = 3000;

let loading: Promise<typeof Peer> | null = null;

/** O peerjs fica fora do arquivo principal; uma falha no download não é guardada. */
export function loadPeerClass(): Promise<typeof Peer> {
  loading ??= import('peerjs').then(
    (module) => module.default,
    (error: unknown) => {
      loading = null;
      throw error;
    }
  );
  return loading;
}

/** Dono do único Peer: cancela tentativas antigas e religa a sinalização. */
export class PeerSession {
  private peer: Peer | null = null;
  private attempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  /** Devolve null se a tentativa foi abandonada. Rejeita se o módulo não baixar. */
  public async open(peerId?: string): Promise<Peer | null> {
    const attempt = this.attempt;
    const PeerClass = await loadPeerClass().catch((error: unknown) => {
      if (attempt === this.attempt) throw error;
      return null;
    });
    if (!PeerClass || attempt !== this.attempt) return null;

    const peer = peerId ? new PeerClass(peerId) : new PeerClass();
    this.peer = peer;
    peer.on('disconnected', () => this.scheduleReconnect(peer));
    return peer;
  }

  public close(): void {
    this.attempt++;
    clearTimeout(this.reconnectTimer);
    const peer = this.peer;
    // Solta a referência antes: destroy() emite 'disconnected'.
    this.peer = null;
    peer?.destroy();
  }

  private scheduleReconnect(peer: Peer): void {
    if (this.peer !== peer) return;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      if (this.peer === peer && !peer.destroyed && peer.disconnected) peer.reconnect();
    }, RECONNECT_DELAY_MS);
  }
}
