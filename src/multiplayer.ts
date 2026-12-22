import Peer, { DataConnection } from 'peerjs';
import * as THREE from 'three';
import { RemotePlayerTarget, WeaponId } from './types';
import { ShotTraceEvent, WEAPON_SPECS } from './weapons';

const PEER_PREFIX = 'voidkick-rm-';

const PLAYER_COLORS = [
  '#26d9ff',
  '#ff8c24',
  '#39e58c',
  '#ff3355',
  '#d946ef',
  '#facc15',
  '#60a5fa',
  '#fb7185',
];

export interface MpPlayerInfo {
  id: string;
  name: string;
  color: string;
  wins: number;
  isHost: boolean;
  slotIndex: number;
}

export type MpMatchPhase = 'idle' | 'lobby' | 'countdown' | 'racing' | 'winner';

export interface MpStatePacket {
  t: 'state';
  id: string;
  p: [number, number, number];
  v: [number, number, number];
  yaw: number;
  pitch: number;
  w: WeaponId;
  sl: boolean;
}

type MpPacket =
  | { t: 'join'; name: string }
  | { t: 'roster'; players: MpPlayerInfo[]; levelIndex: number; phase: MpMatchPhase }
  | { t: 'start_race'; levelIndex: number }
  | MpStatePacket
  | { t: 'shot'; id: string; traces: ShotTraceEvent[] }
  | {
      t: 'knock';
      targetId: string;
      attackerId: string;
      attackerName: string;
      imp: [number, number, number];
      stun: number;
      weapon: WeaponId;
    }
  | { t: 'void_ko'; victimName: string; attackerName: string; weapon: WeaponId }
  | { t: 'claim_win'; id: string }
  | { t: 'winner'; winnerId: string; winnerName: string; players: MpPlayerInfo[] };

interface RemoteAvatar {
  id: string;
  info: MpPlayerInfo;
  root: THREE.Group;
  headGroup: THREE.Group;
  gunMesh: THREE.Mesh;
  nameSprite: THREE.Sprite;
  targetPos: THREE.Vector3;
  vel: THREE.Vector3;
  targetYaw: number;
  targetPitch: number;
  isSliding: boolean;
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
    weapon: WeaponId
  ) => void;
  onKillFeed: (attackerName: string, victimName: string, weapon: WeaponId) => void;
  onRaceWinner: (winnerId: string, winnerName: string, players: MpPlayerInfo[]) => void;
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

  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private clientConns = new Map<string, DataConnection>();
  private avatars = new Map<string, RemoteAvatar>();

  private scene: THREE.Scene;
  private callbacks: MultiplayerCallbacks;
  private syncTimer = 0;

  constructor(scene: THREE.Scene, callbacks: MultiplayerCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
  }

  public disconnect(): void {
    this.clientConns.forEach((c) => c.close());
    this.clientConns.clear();
    if (this.hostConn) {
      this.hostConn.close();
      this.hostConn = null;
    }
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
    this.clearAvatars();
    this.isConnected = false;
    this.isHost = false;
    this.roomCode = '';
    this.localId = '';
    this.players = [];
    this.phase = 'idle';
  }

  public hostRoom(playerName: string, initialLevelIndex: number): void {
    this.disconnect();
    this.localName = (playerName.trim() || 'HOST').slice(0, 12).toUpperCase();
    this.selectedLevelIndex = initialLevelIndex;
    this.roomCode = generateRoomCode();
    const fullPeerId = PEER_PREFIX + this.roomCode;

    this.callbacks.onStatusChange('CRIANDO SALA...');

    const peer = new Peer(fullPeerId);
    this.peer = peer;

    peer.on('open', (id) => {
      this.localId = id;
      this.isHost = true;
      this.isConnected = true;
      this.phase = 'lobby';
      this.players = [
        {
          id,
          name: this.localName,
          color: PLAYER_COLORS[0],
          wins: 0,
          isHost: true,
          slotIndex: 0,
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

  public joinRoom(playerName: string, code: string): void {
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 3) {
      this.callbacks.onStatusChange('DIGITE UM CÓDIGO VÁLIDO', true);
      return;
    }

    this.disconnect();
    this.localName = (playerName.trim() || 'PLAYER').slice(0, 12).toUpperCase();
    this.roomCode = cleanCode;

    this.callbacks.onStatusChange(`CONECTANDO À SALA ${cleanCode}...`);

    const peer = new Peer();
    this.peer = peer;

    peer.on('open', (id) => {
      this.localId = id;
      const conn = peer.connect(PEER_PREFIX + cleanCode, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        this.isHost = false;
        this.isConnected = true;
        this.phase = 'lobby';
        this.callbacks.onStatusChange(`CONECTADO // SALA ${cleanCode}`);
        conn.send({ t: 'join', name: this.localName } satisfies MpPacket);
      });

      conn.on('data', (raw) => {
        this.handleClientPacket(raw as MpPacket);
      });

      conn.on('close', () => {
        this.callbacks.onStatusChange('SALA ENCERRADA PELO HOST', true);
        this.disconnect();
      });

      conn.on('error', () => {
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

  private setupHostClientConnection(conn: DataConnection): void {
    conn.on('open', () => {
      this.clientConns.set(conn.peer, conn);
    });

    conn.on('data', (raw) => {
      this.handleHostPacket(conn.peer, raw as MpPacket);
    });

    conn.on('close', () => {
      this.clientConns.delete(conn.peer);
      this.players = this.players.filter((p) => p.id !== conn.peer);
      this.players.forEach((p, i) => {
        p.slotIndex = i;
      });
      this.removeAvatar(conn.peer);
      this.broadcastFromHost({
        t: 'roster',
        players: this.players,
        levelIndex: this.selectedLevelIndex,
        phase: this.phase,
      });
      this.callbacks.onRosterUpdate(this.players, this.selectedLevelIndex);
    });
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
    this.broadcastFromHost({
      t: 'roster',
      players: this.players,
      levelIndex,
      phase: this.phase,
    });
    this.callbacks.onRosterUpdate(this.players, levelIndex);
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
      case 'join': {
        const idx = this.players.length;
        const info: MpPlayerInfo = {
          id: senderId,
          name: pkt.name.slice(0, 12).toUpperCase(),
          color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
          wins: 0,
          isHost: false,
          slotIndex: idx,
        };
        this.players = this.players.filter((p) => p.id !== senderId);
        this.players.push(info);
        this.syncAvatarsWithRoster();
        this.broadcastFromHost({
          t: 'roster',
          players: this.players,
          levelIndex: this.selectedLevelIndex,
          phase: this.phase,
        });
        this.callbacks.onRosterUpdate(this.players, this.selectedLevelIndex);

        // If race is already running, drop joining player right into the active race!
        if (this.phase === 'racing') {
          const c = this.clientConns.get(senderId);
          c?.send({ t: 'start_race', levelIndex: this.selectedLevelIndex } satisfies MpPacket);
        }
        break;
      }
      case 'state': {
        this.applyRemoteState(pkt);
        this.broadcastFromHost(pkt, senderId);
        break;
      }
      case 'shot': {
        this.callbacks.onRemoteShot(pkt.id, pkt.traces);
        this.broadcastFromHost(pkt, senderId);
        break;
      }
      case 'knock': {
        if (pkt.targetId === this.localId) {
          this.callbacks.onLocalKnocked(
            new THREE.Vector3(...pkt.imp),
            pkt.stun,
            pkt.attackerName,
            pkt.weapon
          );
        } else {
          const targetConn = this.clientConns.get(pkt.targetId);
          targetConn?.send(pkt);
        }
        break;
      }
      case 'void_ko': {
        this.callbacks.onKillFeed(pkt.attackerName, pkt.victimName, pkt.weapon);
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
      case 'state': {
        if (pkt.id !== this.localId) {
          this.applyRemoteState(pkt);
        }
        break;
      }
      case 'shot': {
        if (pkt.id !== this.localId) {
          this.callbacks.onRemoteShot(pkt.id, pkt.traces);
        }
        break;
      }
      case 'knock': {
        if (pkt.targetId === this.localId) {
          this.callbacks.onLocalKnocked(
            new THREE.Vector3(...pkt.imp),
            pkt.stun,
            pkt.attackerName,
            pkt.weapon
          );
        }
        break;
      }
      case 'void_ko': {
        this.callbacks.onKillFeed(pkt.attackerName, pkt.victimName, pkt.weapon);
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
    const pkt: MpPacket = { t: 'shot', id: this.localId, traces };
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

  public reportVoidKO(attackerName: string, weapon: WeaponId): void {
    if (!this.isConnected) return;
    const pkt: MpPacket = {
      t: 'void_ko',
      victimName: this.localName,
      attackerName,
      weapon,
    };
    this.callbacks.onKillFeed(attackerName, this.localName, weapon);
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

    // Broadcast local transform at ~30Hz
    this.syncTimer += dt;
    if (this.syncTimer >= 0.033) {
      this.syncTimer = 0;
      const pkt: MpStatePacket = {
        t: 'state',
        id: this.localId,
        p: [
          Number(localPos.x.toFixed(2)),
          Number(localPos.y.toFixed(2)),
          Number(localPos.z.toFixed(2)),
        ],
        v: [
          Number(localVel.x.toFixed(2)),
          Number(localVel.y.toFixed(2)),
          Number(localVel.z.toFixed(2)),
        ],
        yaw: Number(localYaw.toFixed(3)),
        pitch: Number(localPitch.toFixed(3)),
        w: localWeapon,
        sl: localSliding,
      };
      if (this.isHost) {
        this.broadcastFromHost(pkt);
      } else if (this.hostConn?.open) {
        this.hostConn.send(pkt);
      }
    }

    // Smoothly interpolate 3D remote player avatars
    const alpha = 1 - Math.exp(-18 * dt);
    this.avatars.forEach((av) => {
      // Dead-reckoning step + smooth lerp
      av.targetPos.addScaledVector(av.vel, dt * 0.45);
      av.root.position.lerp(av.targetPos, alpha);
      av.root.rotation.y = av.targetYaw;
      av.headGroup.rotation.x = av.targetPitch;
      av.root.scale.y = THREE.MathUtils.lerp(av.root.scale.y, av.isSliding ? 0.68 : 1.0, alpha);
    });
  }

  public getRemoteTargets(): RemotePlayerTarget[] {
    const list: RemotePlayerTarget[] = [];
    this.avatars.forEach((av) => {
      list.push({ id: av.id, pos: av.root.position });
    });
    return list;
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
      if (!this.avatars.has(info.id)) {
        this.createAvatar(info);
      }
    }
  }

  private createAvatar(info: MpPlayerInfo): void {
    const root = new THREE.Group();
    const colorNum = parseInt(info.color.replace('#', ''), 16);

    // Stylized Low-Poly Cyber-Runner Torso & Legs
    const bodyMat = new THREE.MeshStandardMaterial({
      color: colorNum,
      flatShading: true,
      roughness: 0.4,
      metalness: 0.2,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x161b28,
      flatShading: true,
      roughness: 0.5,
    });
    const visorMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.85, 0.38), bodyMat);
    torso.position.y = 0.05;

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 0.32), darkMat);
    legs.position.y = -0.62;

    const headGroup = new THREE.Group();
    headGroup.position.y = 0.66;
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), darkMat);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.22), visorMat);
    visor.position.set(0, 0.03, -0.18);

    const gunMat = new THREE.MeshBasicMaterial({ color: WEAPON_SPECS.revolver.color });
    const gunMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.62), gunMat);
    gunMesh.position.set(0.38, -0.22, -0.35);
    headGroup.add(head, visor, gunMesh);

    const nameSprite = createNameSprite(info.name, info.color);

    root.add(torso, legs, headGroup, nameSprite);
    this.scene.add(root);

    this.avatars.set(info.id, {
      id: info.id,
      info,
      root,
      headGroup,
      gunMesh,
      nameSprite,
      targetPos: new THREE.Vector3(0, 2, 0),
      vel: new THREE.Vector3(),
      targetYaw: 0,
      targetPitch: 0,
      isSliding: false,
    });
  }

  private removeAvatar(id: string): void {
    const av = this.avatars.get(id);
    if (!av) return;
    this.scene.remove(av.root);
    this.avatars.delete(id);
  }

  private clearAvatars(): void {
    this.avatars.forEach((av) => {
      this.scene.remove(av.root);
    });
    this.avatars.clear();
  }

  private applyRemoteState(pkt: MpStatePacket): void {
    let av = this.avatars.get(pkt.id);
    if (!av) {
      const info = this.players.find((p) => p.id === pkt.id);
      if (!info) return;
      this.createAvatar(info);
      av = this.avatars.get(pkt.id)!;
      av.root.position.set(...pkt.p);
    }
    av.targetPos.set(...pkt.p);
    av.vel.set(...pkt.v);
    av.targetYaw = pkt.yaw;
    av.targetPitch = pkt.pitch;
    av.isSliding = pkt.sl;

    const spec = WEAPON_SPECS[pkt.w];
    if (spec) {
      (av.gunMesh.material as THREE.MeshBasicMaterial).color.setHex(spec.color);
    }
  }
}
