import * as THREE from 'three';
import { SynthAudio } from './audio';
import { MovementEffects } from './movementEffects';
import { formatLockedPortal, showObjectiveHud } from './objectiveHud';
import { ObjectiveRun } from './objectiveRun';
import { OBJECTIVE_COLORS, ObjectiveView } from './objectiveView';
import { ShowToast } from './soundControls';
import { ObjectiveDef, PlayerHitResult, RemotePlayerTarget, ThemeMode } from './types';

// A frase é longa: 1 s não dá para ler.
const LOCKED_PORTAL_TOAST_MS = 2500;

/** Liga os objetivos da sala à cena, ao HUD, ao portal, ao som e aos avisos. */
export class ObjectiveStage {
  private run = new ObjectiveRun();
  private view: ObjectiveView;
  private theme: ThemeMode = 'dark';
  private portal: THREE.Group | null = null;
  private isHeldAtPortal = false;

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

  public load(defs: ObjectiveDef[]): void {
    this.run.load(defs);
    this.view.place(defs);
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
    this.effects.explode(this.view.corePosition, OBJECTIVE_COLORS[this.theme].core);
    this.announceProgress();
  }

  public animate(dt: number, viewer: THREE.Vector3): void {
    this.view.animate(dt, this.run, viewer);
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
    if (hasFallen) this.announceProgress();
    else if (isTooFar) this.showToast('ALVO LONGE DEMAIS');
    return hasFallen;
  }

  /** Falso com o portal trancado. O aviso sai uma vez por entrada. */
  public tryPortal(isInside: boolean): boolean {
    const isHeld = isInside && !this.run.isComplete;
    if (isHeld && !this.isHeldAtPortal) {
      this.showToast(formatLockedPortal(this.run), LOCKED_PORTAL_TOAST_MS);
    }
    this.isHeldAtPortal = isHeld;
    return isInside && !isHeld;
  }

  private announceProgress(): void {
    this.refresh();
    if (!this.run.isComplete) return;
    this.audio.playCountdownBeep(true);
    this.showToast('PORTAL ABERTO');
  }

  private refresh(): void {
    this.view.showRemaining(this.run);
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
