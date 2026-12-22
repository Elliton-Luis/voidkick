import type Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import * as THREE from 'three';
import { loadPeerClass, PeerSession } from './peerSession';
import { PlayerStateRecord } from './playerStateCodec';
import { EXTRAPOLATION_LIMIT_SEC } from './playerStateSync';
import { MpPacket, packShot, parseReliablePacket, unpackShotTraces } from './reliablePackets';
import { pickRobotColor, ROBOT_COLORS } from './robotColors';
import { RoomStateLink } from './roomStateLink';
import { buildCyberRobotAvatar, CyberRobotRig } from './robotAvatar';
import { MAX_PLAYERS } from './spawnGrid';
import { RemotePlayerTarget, WeaponId } from './types';
import { ShotTraceEvent } from './weapons';

const PEER_PREFIX = 'voidkick-rm-';
// Dá tempo de o aviso de sala cheia chegar antes do fechamento.
const REJECTED_CLOSE_DELAY_MS = 1000;
const COLOR_CHANGE_INTERVAL_MS = 250;
// Salto maior que este entre dois estados é teleporte, não movimento.
const TELEPORT_DISTANCE_M = 12;

export interface MpPlayerInfo {
  id: string;
  name: string;
  color: string;
  wins: number;
  isHost: boolean;
  slotIndex: number;
  netId: number;
}

export type MpMatchPhase = 'idle' | 'lobby' | 'countdown' | 'racing' | 'winner';

interface RemoteAvatar {
  id: string;
  info: MpPlayerInfo;
  rig: CyberRobotRig;
  root: THREE.Group;
  nameSprite: THREE.Sprite;
  targetPos: THREE.Vector3;
  vel: THREE.Vector3;
  targetYaw: number;
  targetPitch: number;
  isSliding: boolean;
  stateAgeSec: number;
  color: string;
  weapon: WeaponId;
  lastStatePos: THREE.Vector3 | null;
}

export interface MultiplayerCallbacks {
  onStatusChange: (statusText: string, isError?: boolean) => void;
  onRosterUpdate: (players: MpPlayerInfo[], levelIndex: number) => void;
  onRaceStart: (levelIndex: number, spawnSlot: number, totalPlayers: number) => void;
  onRemoteShot: (shooterId: string, traces: ShotTraceEvent[]) => void;
  onLocalKnocked: (
    impulse: THREE.Vector3,
    stunSec: number,
    attackerName: string,
    weapon: WeaponId,
    attackerId: string
  ) => void;
  onKillFeed: (
    attackerName: string,
    victimName: string,
    weapon: WeaponId,
    attackerId: string
  ) => void;
  onRaceWinner: (winnerId: string, winnerName: string, players: MpPlayerInfo[]) => void;
  onRemoteTeleport?: (from: THREE.Vector3, color: string) => void;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function createNameSprite(name: string, colorHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(8, 12, 24, 0.78)';
  ctx.beginPath();
  ctx.roundRect(18, 10, 220, 42, 8);
  ctx.fill();

  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.font = '800 22px monospace';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 12).toUpperCase(), 128, 32);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.4, 0.6, 1);
  sprite.position.set(0, 1.38, 0);
  return sprite;
}

export class MultiplayerManager {
  public isConnected = false;
  public isHost = false;
  public roomCode = '';
  public localId = '';
  public localName = 'RUNNER';
  public phase: MpMatchPhase = 'idle';
  public players: MpPlayerInfo[] = [];
  public selectedLevelIndex = 0;

  private session = new PeerSession();
  private stateLink = this.createStateLink();
  private nextNetId = 1;
  private hostConn: DataConnection | null = null;
  /** Só as conexões de quem está na lista. */
  private clientConns = new Map<string, DataConnection>();
  private rejectedConns = new WeakSet<DataConnection>();
  private wantedColor: string | null = null;
  private lastColorChangeMs = new Map<string, number>();
  private avatars = new Map<string, RemoteAvatar>();

  private scene: THREE.Scene;
  private callbacks: MultiplayerCallbacks;

  constructor(scene: THREE.Scene, callbacks: MultiplayerCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
  }

  /** Baixa o módulo de rede antes da hora; a falha aparece ao criar ou entrar. */
  public preload(): void {
    loadPeerClass().catch(() => {});
  }

  public disconnect(): void {
    // Solta as referências antes: close() emite 'close' na hora, e quem sai não recebe aviso.
    const conns = [...this.clientConns.values(), ...(this.hostConn ? [this.hostConn] : [])];
    this.clientConns.clear();
    this.lastColorChangeMs.clear();
    this.hostConn = null;
    conns.forEach((c) => c.close());
    this.session.close();
    this.stateLink.close();
    this.stateLink = this.createStateLink();
    this.nextNetId = 1;
    this.clearAvatars();
    this.isConnected = false;
    this.isHost = false;
    this.roomCode = '';
    this.localId = '';
    this.players = [];
    this.phase = 'idle';
  }

  public hostRoom(
    playerName: string,
    initialLevelIndex: number,
    wantedColor: string | null = null
  ): void {
    this.disconnect();
    this.wantedColor = wantedColor;
    this.localName = (playerName.trim() || 'HOST').slice(0, 12).toUpperCase();
    this.selectedLevelIndex = initialLevelIndex;
    this.roomCode = generateRoomCode();
    const fullPeerId = PEER_PREFIX + this.roomCode;

    this.callbacks.onStatusChange('CRIANDO SALA...');

    void this.openPeer(fullPeerId).then((peer) => {
      if (peer) this.listenAsHost(peer);
    });
  }

  private async openPeer(peerId?: string): Promise<Peer | null> {
    return this.session.open(peerId).catch(() => {
      this.callbacks.onStatusChange('FALHA AO CARREGAR A REDE. TENTE DE NOVO', true);
      return null;
    });
  }

  private listenAsHost(peer: Peer): void {
    peer.on('open', (id) => {
      // Reconexão da sinalização: a sala já existe.
      if (this.isConnected) {
        this.callbacks.onStatusChange(`SALA ${this.roomCode} ATIVA`);
        return;
      }
      this.localId = id;
      this.isHost = true;
      this.isConnected = true;
      this.phase = 'lobby';
      this.players = [
        {
          id,
          name: this.localName,
          color: pickRobotColor(this.wantedColor, []),
          wins: 0,
          isHost: true,
          slotIndex: 0,
          netId: 0,
        },
      ];
      this.callbacks.onStatusChange(`SALA ${this.roomCode} ATIVA`);
      this.callbacks.onRosterUpdate(this.players, this.selectedLevelIndex);
    });

    peer.on('connection', (conn) => {
      this.setupHostClientConnection(conn);
    });

    peer.on('error', (err) => {
      this.callbacks.onStatusChange(`ERRO DE REDE: ${err.type}`, true);
    });
  }

  public joinRoom(playerName: string, code: string, wantedColor: string | null = null): void {
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 3) {
      this.callbacks.onStatusChange('DIGITE UM CÓDIGO VÁLIDO', true);
      return;
    }

    this.disconnect();
    this.wantedColor = wantedColor;
    this.localName = (playerName.trim() || 'PLAYER').slice(0, 12).toUpperCase();
    this.roomCode = cleanCode;

    this.callbacks.onStatusChange(`CONECTANDO À SALA ${cleanCode}...`);

    void this.openPeer().then((peer) => {
      if (peer) this.listenAsClient(peer, cleanCode);
    });
  }

  private listenAsClient(peer: Peer, cleanCode: string): void {
    peer.on('open', (id) => {
      // Reconexão da sinalização: a conexão com o host continua.
      if (this.hostConn) {
        if (this.isConnected) this.callbacks.onStatusChange(`CONECTADO // SALA ${cleanCode}`);
        return;
      }
      this.localId = id;
      const conn = peer.connect(PEER_PREFIX + cleanCode, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        this.isHost = false;
        this.isConnected = true;
        this.phase = 'lobby';
        this.callbacks.onStatusChange(`CONECTADO // SALA ${cleanCode}`);
        this.stateLink.openToHost(conn);
        conn.send(this.createJoinPacket());
      });

      conn.on('data', (raw) => {
        if (this.hostConn !== conn) return;
        const pkt = parseReliablePacket(raw);
        if (pkt) this.handleClientPacket(pkt);
      });

      conn.on('close', () => {
        if (this.hostConn !== conn) return;
        this.disconnect();
        this.callbacks.onStatusChange('SALA ENCERRADA PELO HOST', true);
      });

      conn.on('error', () => {
        if (this.hostConn !== conn) return;
        this.callbacks.onStatusChange('FALHA NA CONEXÃO COM A SALA', true);
      });
    });

    peer.on('error', (err) => {
      this.callbacks.onStatusChange(
        err.type === 'peer-unavailable' ? 'SALA NÃO ENCONTRADA' : `ERRO: ${err.type}`,
        true
      );
    });
  }

  private createJoinPacket(): MpPacket {
    const color = this.wantedColor;
    // Sem a chave: o serializador do PeerJS transforma undefined em null.
    return color !== null && ROBOT_COLORS.includes(color)
      ? { t: 'join', name: this.localName, color }
      : { t: 'join', name: this.localName };
  }

  private setupHostClientConnection(conn: DataConnection): void {
    conn.on('data', (raw) => {
      const pkt = parseReliablePacket(raw);
      if (!pkt || this.rejectedConns.has(conn)) return;
      if (pkt.t === 'join') this.admitPlayer(conn, pkt.name, pkt.color ?? null);
      else if (this.clientConns.get(conn.peer) === conn) this.handleHostPacket(conn.peer, pkt);
    });

    conn.on('close', () => {
      if (this.clientConns.get(conn.peer) === conn) this.removePlayer(conn.peer);
    });
  }

  private admitPlayer(conn: DataConnection, name: string, wantedColor: string | null): void {
    if (this.players.some((p) => p.id === conn.peer)) return;
    if (this.players.length >= MAX_PLAYERS) {
      this.rejectFullRoom(conn);
      return;
    }
    this.clientConns.set(conn.peer, conn);
    this.stateLink.openToClient(conn);
    this.players.push({
      id: conn.peer,
      name: name.slice(0, 12).toUpperCase(),
      color: pickRobotColor(wantedColor, this.players.map((p) => p.color)),
      wins: 0,
      isHost: false,
      slotIndex: this.players.length,
      netId: this.nextNetId++,
    });
    this.syncAvatarsWithRoster();
    this.publishRoster();

    // If race is already running, drop joining player right into the active race!
    if (this.phase === 'racing') {
      conn.send({ t: 'start_race', levelIndex: this.selectedLevelIndex } satisfies MpPacket);
    }
  }

  private rejectFullRoom(conn: DataConnection): void {
    this.rejectedConns.add(conn);
    conn.send({ t: 'room_full' } satisfies MpPacket);
    setTimeout(() => conn.close(), REJECTED_CLOSE_DELAY_MS);
  }

  private removePlayer(peerId: string): void {
    this.clientConns.delete(peerId);
    this.lastColorChangeMs.delete(peerId);
    this.stateLink.removeClient(peerId, this.players.find((p) => p.id === peerId)?.netId);
    this.players = this.players.filter((p) => p.id !== peerId);
    this.players.forEach((p, i) => {
      p.slotIndex = i;
    });
    this.removeAvatar(peerId);
    this.publishRoster();
  }

  private publishRoster(): void {
    this.broadcastFromHost({
      t: 'roster',
      players: this.players,
      levelIndex: this.selectedLevelIndex,
      phase: this.phase,
    });
    this.callbacks.onRosterUpdate(this.players, this.selectedLevelIndex);
  }

  /** Cor do robô local na lista da sala, a mesma que os rivais veem. */
  public get localColor(): string | undefined {
    return this.players.find((p) => p.id === this.localId)?.color;
  }

  public chooseColor(color: string): void {
    if (!this.isConnected) return;
    if (this.isHost) {
      this.changePlayerColor(this.localId, color);
    } else if (this.hostConn?.open) {
      this.hostConn.send({ t: 'set_color', color } satisfies MpPacket);
    }
  }

  private changePlayerColor(playerId: string, color: string): void {
    const player = this.players.find((p) => p.id === playerId);
    if (!player || !ROBOT_COLORS.includes(color)) return;
    if (this.players.some((p) => p.color === color)) return;
    const now = performance.now();
    const last = this.lastColorChangeMs.get(playerId);
    if (last !== undefined && now - last < COLOR_CHANGE_INTERVAL_MS) return;
    this.lastColorChangeMs.set(playerId, now);
    player.color = color;
    this.syncAvatarsWithRoster();
    this.publishRoster();
  }

  private broadcastFromHost(packet: MpPacket, excludePeerId?: string): void {
    this.clientConns.forEach((conn, peerId) => {
      if (peerId !== excludePeerId && conn.open) {
        conn.send(packet);
      }
    });
  }

  public hostSetLevel(levelIndex: number): void {
    if (!this.isHost) return;
    this.selectedLevelIndex = levelIndex;
    this.publishRoster();
  }

  public hostStartRace(levelIndex?: number): void {
    if (!this.isHost) return;
    if (levelIndex !== undefined) {
      this.selectedLevelIndex = levelIndex;
    }
    this.phase = 'racing';
    this.syncAvatarsWithRoster();
    this.broadcastFromHost({
      t: 'start_race',
      levelIndex: this.selectedLevelIndex,
    });
    const mySlot = this.getLocalSlotIndex();
    this.callbacks.onRaceStart(this.selectedLevelIndex, mySlot, this.players.length);
  }

  public getLocalSlotIndex(): number {
    const found = this.players.find((p) => p.id === this.localId);
    return found ? found.slotIndex : 0;
  }

  private handleHostPacket(senderId: string, pkt: MpPacket): void {
    switch (pkt.t) {
      case 'set_color': {
        this.changePlayerColor(senderId, pkt.color);
        break;
      }
      case 'shot': {
        if (pkt.id !== senderId) break;
        this.callbacks.onRemoteShot(pkt.id, unpackShotTraces(pkt));
        this.broadcastFromHost(pkt, senderId);
        break;
      }
      case 'knock': {
        if (pkt.targetId === this.localId) {
          this.callbacks.onLocalKnocked(
            new THREE.Vector3(...pkt.imp),
            pkt.stun,
            pkt.attackerName,
            pkt.weapon,
            pkt.attackerId
          );
        } else {
          const targetConn = this.clientConns.get(pkt.targetId);
          targetConn?.send(pkt);
        }
        break;
      }
      case 'void_ko': {
        this.callbacks.onKillFeed(pkt.attackerName, pkt.victimName, pkt.weapon, pkt.attackerId);
        this.broadcastFromHost(pkt, senderId);
        break;
      }
      case 'claim_win': {
        if (this.phase !== 'racing') break;
        const winner = this.players.find((p) => p.id === senderId);
        if (!winner) break;
        this.declareWinnerOnHost(winner);
        break;
      }
    }
  }

  private handleClientPacket(pkt: MpPacket): void {
    switch (pkt.t) {
      case 'room_full': {
        this.disconnect();
        this.callbacks.onStatusChange(`SALA CHEIA (${MAX_PLAYERS}/${MAX_PLAYERS})`, true);
        break;
      }
      case 'roster': {
        this.players = pkt.players;
        this.selectedLevelIndex = pkt.levelIndex;
        this.syncAvatarsWithRoster();
        this.callbacks.onRosterUpdate(this.players, this.selectedLevelIndex);
        break;
      }
      case 'start_race': {
        this.selectedLevelIndex = pkt.levelIndex;
        this.phase = 'racing';
        this.syncAvatarsWithRoster();
        this.callbacks.onRaceStart(
          this.selectedLevelIndex,
          this.getLocalSlotIndex(),
          this.players.length
        );
        break;
      }
      case 'shot': {
        if (pkt.id !== this.localId) {
          this.callbacks.onRemoteShot(pkt.id, unpackShotTraces(pkt));
        }
        break;
      }
      case 'knock': {
        if (pkt.targetId === this.localId) {
          this.callbacks.onLocalKnocked(
            new THREE.Vector3(...pkt.imp),
            pkt.stun,
            pkt.attackerName,
            pkt.weapon,
            pkt.attackerId
          );
        }
        break;
      }
      case 'void_ko': {
        this.callbacks.onKillFeed(pkt.attackerName, pkt.victimName, pkt.weapon, pkt.attackerId);
        break;
      }
      case 'winner': {
        this.phase = 'winner';
        this.players = pkt.players;
        this.callbacks.onRaceWinner(pkt.winnerId, pkt.winnerName, this.players);
        break;
      }
    }
  }

  private declareWinnerOnHost(winner: MpPlayerInfo): void {
    this.phase = 'winner';
    winner.wins += 1;
    const winPkt: MpPacket = {
      t: 'winner',
      winnerId: winner.id,
      winnerName: winner.name,
      players: this.players,
    };
    this.broadcastFromHost(winPkt);
    this.callbacks.onRaceWinner(winner.id, winner.name, this.players);
  }

  public notifyLocalGoalReached(): void {
    if (!this.isConnected || this.phase !== 'racing') return;
    if (this.isHost) {
      const me = this.players.find((p) => p.id === this.localId);
      if (me) this.declareWinnerOnHost(me);
    } else if (this.hostConn?.open) {
      this.hostConn.send({ t: 'claim_win', id: this.localId } satisfies MpPacket);
    }
  }

  public broadcastShot(traces: ShotTraceEvent[]): void {
    if (!this.isConnected) return;
    const pkt = packShot(this.localId, traces);
    if (!pkt) return;
    if (this.isHost) {
      this.broadcastFromHost(pkt);
    } else if (this.hostConn?.open) {
      this.hostConn.send(pkt);
    }
  }

  public sendKnockback(
    targetId: string,
    impulse: THREE.Vector3,
    stunSec: number,
    weapon: WeaponId
  ): void {
    if (!this.isConnected) return;
    const pkt: MpPacket = {
      t: 'knock',
      targetId,
      attackerId: this.localId,
      attackerName: this.localName,
      imp: [impulse.x, impulse.y, impulse.z],
      stun: stunSec,
      weapon,
    };
    if (this.isHost) {
      const targetConn = this.clientConns.get(targetId);
      targetConn?.send(pkt);
    } else if (this.hostConn?.open) {
      this.hostConn.send(pkt);
    }
  }

  public reportVoidKO(attackerName: string, weapon: WeaponId, attackerId: string): void {
    if (!this.isConnected) return;
    const pkt: MpPacket = {
      t: 'void_ko',
      victimName: this.localName,
      attackerId,
      attackerName,
      weapon,
    };
    this.callbacks.onKillFeed(attackerName, this.localName, weapon, attackerId);
    if (this.isHost) {
      this.broadcastFromHost(pkt);
    } else if (this.hostConn?.open) {
      this.hostConn.send(pkt);
    }
  }

  public update(
    dt: number,
    localPos: THREE.Vector3,
    localVel: THREE.Vector3,
    localYaw: number,
    localPitch: number,
    localWeapon: WeaponId,
    localSliding: boolean
  ): void {
    if (!this.isConnected) return;

    this.stateLink.sendLocal(
      {
        position: [localPos.x, localPos.y, localPos.z],
        velocity: [localVel.x, localVel.y, localVel.z],
        yaw: localYaw,
        pitch: localPitch,
        weapon: localWeapon,
        isSliding: localSliding,
      },
      performance.now()
    );

    // Smoothly interpolate & animate 3D cyber-robot avatars
    const alpha = 1 - Math.exp(-18 * dt);
    this.avatars.forEach((av) => {
      // Dead-reckoning step + smooth lerp
      av.stateAgeSec += dt;
      if (av.stateAgeSec <= EXTRAPOLATION_LIMIT_SEC) {
        av.targetPos.addScaledVector(av.vel, dt * 0.45);
      }
      av.root.position.lerp(av.targetPos, alpha);
      av.root.rotation.y = av.targetYaw;
      av.rig.animate(dt, av.vel, av.isSliding, av.targetPitch);
    });
  }

  private remoteTargets: RemotePlayerTarget[] = [];

  /** Devolve sempre a mesma lista: o laço do jogo chama isto a cada quadro. */
  public getRemoteTargets(): RemotePlayerTarget[] {
    let count = 0;
    this.avatars.forEach((av) => {
      const target = (this.remoteTargets[count++] ??= { id: av.id, pos: av.root.position });
      target.id = av.id;
      target.pos = av.root.position;
    });
    this.remoteTargets.length = count;
    return this.remoteTargets;
  }

  private syncAvatarsWithRoster(): void {
    const validIds = new Set(this.players.map((p) => p.id));
    this.avatars.forEach((_, id) => {
      if (!validIds.has(id) || id === this.localId) {
        this.removeAvatar(id);
      }
    });

    for (const info of this.players) {
      if (info.id === this.localId) continue;
      const av = this.avatars.get(info.id);
      if (!av) this.createAvatar(info);
      else if (av.color !== info.color) this.recolorAvatar(av, info);
    }
  }

  private recolorAvatar(old: RemoteAvatar, info: MpPlayerInfo): void {
    this.removeAvatar(old.id);
    const av = this.createAvatar(info);
    av.root.position.copy(old.root.position);
    av.root.rotation.copy(old.root.rotation);
    av.targetPos.copy(old.targetPos);
    av.vel.copy(old.vel);
    av.targetYaw = old.targetYaw;
    av.targetPitch = old.targetPitch;
    av.isSliding = old.isSliding;
    av.stateAgeSec = old.stateAgeSec;
    av.lastStatePos = old.lastStatePos;
    av.weapon = old.weapon;
    av.rig.setWeapon(old.weapon);
  }

  private createAvatar(info: MpPlayerInfo): RemoteAvatar {
    const rig = buildCyberRobotAvatar(info.color);
    const nameSprite = createNameSprite(info.name, info.color);
    nameSprite.position.set(0, 1.48, 0);
    rig.root.add(nameSprite);
    this.scene.add(rig.root);

    const av: RemoteAvatar = {
      id: info.id,
      info,
      rig,
      root: rig.root,
      nameSprite,
      targetPos: new THREE.Vector3(0, 2, 0),
      vel: new THREE.Vector3(),
      targetYaw: 0,
      targetPitch: 0,
      isSliding: false,
      stateAgeSec: 0,
      color: info.color,
      weapon: 'revolver',
      lastStatePos: null,
    };
    this.avatars.set(info.id, av);
    return av;
  }

  private removeAvatar(id: string): void {
    const av = this.avatars.get(id);
    if (!av) return;
    this.scene.remove(av.root);
    av.rig.dispose();
    av.nameSprite.material.map?.dispose();
    av.nameSprite.material.dispose();
    this.avatars.delete(id);
  }

  private clearAvatars(): void {
    this.avatars.forEach((_, id) => this.removeAvatar(id));
  }

  private createStateLink(): RoomStateLink {
    return new RoomStateLink({
      getPlayers: () => this.players,
      getLocalId: () => this.localId,
      onRemoteState: (playerId, record) => this.applyRemoteState(playerId, record),
    });
  }

  private applyRemoteState(playerId: string, state: PlayerStateRecord): void {
    let av = this.avatars.get(playerId);
    if (!av) {
      const info = this.players.find((p) => p.id === playerId);
      if (!info) return;
      av = this.createAvatar(info);
      av.root.position.set(...state.position);
    }
    this.trackTeleport(av, state.position);
    av.stateAgeSec = 0;
    av.targetPos.set(...state.position);
    av.vel.set(...state.velocity);
    av.targetYaw = state.yaw;
    av.targetPitch = state.pitch;
    av.isSliding = state.isSliding;
    av.weapon = state.weapon;
    av.rig.setWeapon(state.weapon);
  }

  private trackTeleport(av: RemoteAvatar, [x, y, z]: PlayerStateRecord['position']): void {
    const previous = av.lastStatePos;
    if (!previous) {
      av.lastStatePos = new THREE.Vector3(x, y, z);
      return;
    }
    if (Math.hypot(x - previous.x, y - previous.y, z - previous.z) > TELEPORT_DISTANCE_M) {
      this.callbacks.onRemoteTeleport?.(previous.clone(), av.color);
    }
    previous.set(x, y, z);
  }
}
