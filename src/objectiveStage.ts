import * as THREE from 'three';
import { SynthAudio } from './audio';
import { MovementEffects } from './movementEffects';
import { formatCount, formatLockedPortal, showObjectiveHud } from './objectiveHud';
import { ObjectiveRun } from './objectiveRun';
import { OBJECTIVE_COLORS, ObjectiveView } from './objectiveView';
import { ShowToast } from './soundControls';
import {
  OBBBlock,
  ObjectiveDef,
  ObjectiveKind,
  PlayerHitResult,
  RemotePlayerTarget,
  ThemeMode,
} from './types';

// A frase é longa: 1 s não dá para ler.
const LOCKED_PORTAL_TOAST_MS = 2500;

/** Liga os objetivos da fase à cena, ao HUD, ao portal, ao som e aos avisos. */
export class ObjectiveStage {
  private run = new ObjectiveRun();
  private view: ObjectiveView;
  private theme: ThemeMode = 'dark';
  private portal: THREE.Group | null = null;
  private isHeldAtPortal = false;
  private joinedTargets: RemotePlayerTarget[] = [];

  constructor(
    scene: THREE.Scene,
    private audio: SynthAudio,
    private effects: MovementEffects,
    private showToast: ShowToast
  ) {
    this.view = new ObjectiveView(scene);
  }

  public get targets(): RemotePlayerTarget[] {
    return this.run.targets;
  }

  /** Rivais e alvos vivos numa lista só, sem criar array a cada quadro. */
  public joinTargets(rivals: RemotePlayerTarget[]): RemotePlayerTarget[] {
    const robots = this.run.targets;
    if (robots.length === 0) return rivals;
    const joined = this.joinedTargets;
    joined.length = rivals.length + robots.length;
    for (let i = 0; i < rivals.length; i++) joined[i] = rivals[i];
    for (let i = 0; i < robots.length; i++) joined[rivals.length + i] = robots[i];
    return joined;
  }

  public load(defs: ObjectiveDef[], blocks: OBBBlock[]): void {
    this.run.load(defs);
    this.view.place(defs, blocks);
    this.refresh();
  }

  public reset(): void {
    this.run.reset();
    this.isHeldAtPortal = false;
    this.refresh();
  }

  public setTheme(theme: ThemeMode): void {
    this.theme = theme;
    this.view.setTheme(theme);
  }

  /** O portal é remontado a cada sala e a cada troca de tema. */
  public attachPortal(portal: THREE.Group): void {
    this.portal = portal;
    this.syncPortalLock();
  }

  public update(from: THREE.Vector3, to: THREE.Vector3, stageTime: number): void {
    if (!this.run.update(from, to, stageTime)) return;
    this.effects.explode(this.run.pickedCorePosition, OBJECTIVE_COLORS[this.theme].core);
    this.announceProgress('core');
  }

  /** Chega a cada quadro de contato: só o primeiro toque num marco ou ilha avisa. */
  public touchBlock(blockIndex: number): void {
    if (!this.run.touchBlock(blockIndex)) return;
    const index = this.run.states.findIndex(
      ({ def }) => def.kind !== 'target' && def.blockIndex === blockIndex
    );
    const { kind } = this.run.states[index].def;
    this.effects.explode(this.view.positionOf(index), OBJECTIVE_COLORS[this.theme][kind]);
    this.announceProgress(kind);
  }

  public animate(dt: number, viewer: THREE.Vector3): void {
    this.view.animate(dt, this.run.states, viewer);
  }

  /** Verdadeiro se o tiro derrubou um alvo. */
  public handleShot(hits: PlayerHitResult[]): boolean {
    let hasFallen = false;
    let isTooFar = false;
    // A espingarda acerta o mesmo alvo com vários chumbos: só o primeiro que vale derruba.
    for (const hit of hits) {
      const target = this.run.targets.find((alive) => alive.id === hit.targetId);
      if (!target) continue;
      const result = this.run.hitTarget(hit.targetId, hit.distance);
      if (result === 'far') isTooFar = true;
      if (result !== 'done') continue;
      this.effects.explode(target.pos, OBJECTIVE_COLORS[this.theme].target);
      hasFallen = true;
    }
    if (hasFallen) this.announceProgress('target');
    else if (isTooFar) this.showToast('ALVO LONGE DEMAIS');
    return hasFallen;
  }

  /** Falso com o portal trancado. O aviso sai uma vez por entrada. */
  public tryPortal(isInside: boolean, canRestart: boolean): boolean {
    const isHeld = isInside && !this.run.isComplete;
    if (isHeld && !this.isHeldAtPortal) {
      const message = formatLockedPortal(this.run, canRestart);
      this.showToast(message, LOCKED_PORTAL_TOAST_MS);
    }
    this.isHeldAtPortal = isHeld;
    return isInside && !isHeld;
  }

  private announceProgress(kind: ObjectiveKind): void {
    this.refresh();
    if (!this.run.isComplete) {
      this.showToast(formatCount(this.run, kind));
      return;
    }
    this.audio.playCountdownBeep(true);
    this.showToast('PORTAL ABERTO');
  }

  private refresh(): void {
    this.view.showRemaining(this.run.states);
    showObjectiveHud(this.run);
    this.syncPortalLock();
  }

  private syncPortalLock(): void {
    if (!this.portal) return;
    // O primeiro filho é o anel de fora, o único que aparece com o portal trancado.
    for (let i = 1; i < this.portal.children.length; i++) {
      this.portal.children[i].visible = this.run.isComplete;
    }
  }
}
