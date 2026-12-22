import * as THREE from 'three';
import { SynthAudio } from './audio';
import { JET_CHARGES, Jetpack } from './jetpack';
import { MovementEffects } from './movementEffects';
import { PLAYER_FOOT_OFFSET, PLAYER_RADIUS, PlayerController } from './player';
import { OBBBlock } from './types';

/** Liga o jato à tecla de pulo, ao som, às partículas e ao HUD. */
export class JetpackStage {
  public readonly jetpack = new Jetpack();

  private elPips = document.getElementById('jet-pips')!;
  private feet = new THREE.Vector3();
  private shownCharges: number | null = null;
  private shownCooling = false;

  constructor(
    private audio: SynthAudio,
    private effects: MovementEffects
  ) {
    for (let i = 0; i < JET_CHARGES; i++) {
      const pip = document.createElement('div');
      pip.className = 'ammo-pip jet';
      this.elPips.appendChild(pip);
    }
  }

  /** Se o jato não sair, vale o pulo. A tecla presa repete o pulo, nunca o jato. */
  public pressJumpKey(
    player: PlayerController,
    blocks: OBBBlock[],
    isKeyRepeat: boolean,
    sparkColor: number
  ): void {
    if (isKeyRepeat || !this.jetpack.tryFire(player, blocks)) {
      player.queueJump();
      return;
    }
    this.audio.playJet();
    this.feet.copy(player.pos);
    this.feet.y -= PLAYER_FOOT_OFFSET + PLAYER_RADIUS;
    this.effects.jet(this.feet, sparkColor);
  }

  public syncHud(): void {
    const { charges, isCoolingDown } = this.jetpack;
    if (isCoolingDown !== this.shownCooling) {
      this.shownCooling = isCoolingDown;
      this.elPips.classList.toggle('cooling', isCoolingDown);
    }
    if (charges === this.shownCharges) return;
    this.shownCharges = charges;
    Array.from(this.elPips.children).forEach((pip, i) => {
      pip.classList.toggle('filled', i < charges);
    });
  }
}
