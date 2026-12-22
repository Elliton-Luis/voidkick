import * as THREE from 'three';
import { GhostAvatar } from './ghostAvatar';
import { GhostPlayback, GhostPose, GhostRecorder, loadGhost, saveGhost } from './ghostRecording';
import { PlayerController } from './player';
import { ThemeMode } from './types';

const GHOST_ON_STORAGE_KEY = 'voidkick_ghost_on';

interface Track {
  mode: 'contest' | 'speed';
  levelId: string;
}

function readIsGhostEnabled(): boolean {
  try {
    return localStorage.getItem(GHOST_ON_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function saveIsGhostEnabled(isEnabled: boolean): void {
  try {
    localStorage.setItem(GHOST_ON_STORAGE_KEY, String(isEnabled));
  } catch {
    // Sem armazenamento, a escolha vale só até fechar a aba.
  }
}

/** O fantasma do recorde no solo: grava a corrida atual e reproduz a melhor. */
export class GhostRun {
  private recorder = new GhostRecorder();
  private playback: GhostPlayback | null = null;
  private avatar: GhostAvatar | null = null;
  private track: Track | null = null;
  private theme: ThemeMode = 'dark';
  private pose: GhostPose = { x: 0, y: 0, z: 0, yaw: 0 };
  private isEnabled = readIsGhostEnabled();

  constructor(
    private scene: THREE.Scene,
    private renderer: THREE.WebGLRenderer,
    private camera: THREE.Camera,
    button: HTMLButtonElement
  ) {
    const showState = () => {
      button.textContent = this.isEnabled ? 'FANTASMA: ON' : 'FANTASMA: OFF';
      button.setAttribute('aria-pressed', String(this.isEnabled));
    };
    button.addEventListener('click', () => {
      this.isEnabled = !this.isEnabled;
      saveIsGhostEnabled(this.isEnabled);
      showState();
      this.prepareAvatar();
    });
    showState();
  }

  public setTheme(theme: ThemeMode): void {
    this.theme = theme;
    this.avatar?.setTheme(theme);
  }

  /** `null` fora do solo. */
  public selectTrack(mode: 'contest' | 'speed' | null, levelId: string): void {
    if (mode === (this.track?.mode ?? null) && levelId === this.track?.levelId) return;
    this.track = mode ? { mode, levelId } : null;
    this.reload();
  }

  public restart(player: PlayerController): void {
    this.recorder.reset();
    this.record(0, player);
    this.avatar?.hide();
  }

  public record(runTimeSec: number, player: PlayerController): void {
    this.recorder.record(runTimeSec, this.readPose(player));
  }

  /** Chame só quando o recorde é novo. */
  public saveRecord(finalTimeSec: number, player: PlayerController): void {
    if (!this.track) return;
    const encoded = this.recorder.finish(finalTimeSec, this.readPose(player));
    saveGhost(localStorage, this.track.mode, this.track.levelId, encoded);
    this.reload();
  }

  public update(isRunVisible: boolean, runTimeSec: number, dt: number): void {
    if (!this.avatar) return;
    const pose =
      isRunVisible && this.isEnabled ? (this.playback?.sample(runTimeSec) ?? null) : null;
    if (pose) this.avatar.show(pose, dt, this.camera.position);
    else this.avatar.hide();
  }

  private readPose(player: PlayerController): GhostPose {
    this.pose.x = player.pos.x;
    this.pose.y = player.pos.y;
    this.pose.z = player.pos.z;
    this.pose.yaw = player.yaw;
    return this.pose;
  }

  private reload(): void {
    this.playback = this.track
      ? loadGhost(localStorage, this.track.mode, this.track.levelId)
      : null;
    this.avatar?.hide();
    this.prepareAvatar();
  }

  /** Monta o robô e compila os shaders fora da corrida, para não travar um quadro nela. */
  private prepareAvatar(): void {
    if (this.avatar || !this.isEnabled || !this.playback) return;
    this.avatar = new GhostAvatar(this.scene, this.theme);
    this.renderer.compile(this.avatar.root, this.camera, this.scene);
  }
}
