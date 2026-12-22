import * as THREE from 'three';
import { GhostPose } from './ghostRecording';
import { buildCyberRobotAvatar, CyberRobotRig } from './robotAvatar';
import { ThemeMode } from './types';

const GHOST_LOOKS: Record<ThemeMode, { color: number; armorOpacity: number; glowOpacity: number }> = {
  dark: { color: 0x26d9ff, armorOpacity: 0.22, glowOpacity: 0.55 },
  light: { color: 0x0284c7, armorOpacity: 0.42, glowOpacity: 0.75 },
};
const FADE_NEAR = 2;
const FADE_FAR = 5;
// Um salto maior que isto é reinício, não movimento.
const TELEPORT_DISTANCE = 4;

function createGhostMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
}

/** O robô de um rival, sem arma, com materiais translúcidos próprios. */
export class GhostAvatar {
  private rig: CyberRobotRig = buildCyberRobotAvatar('#26d9ff');
  private armorMaterial = createGhostMaterial();
  private glowMaterial = createGhostMaterial();
  private look = GHOST_LOOKS.dark;
  private velocity = new THREE.Vector3();
  private position = new THREE.Vector3();
  private hasPosition = false;

  constructor(scene: THREE.Scene, theme: ThemeMode) {
    this.setTheme(theme);
    // As armas usam materiais compartilhados: saem antes da troca.
    this.rig.weaponMeshes.revolver.parent?.removeFromParent();
    this.replaceMaterials();
    this.rig.root.visible = false;
    scene.add(this.rig.root);
  }

  public get root(): THREE.Object3D {
    return this.rig.root;
  }

  /** A opacidade nova vale no próximo `show`. */
  public setTheme(theme: ThemeMode): void {
    this.look = GHOST_LOOKS[theme];
    this.armorMaterial.color.setHex(this.look.color);
    this.glowMaterial.color.setHex(this.look.color);
  }

  public hide(): void {
    this.rig.root.visible = false;
    this.hasPosition = false;
  }

  public show(pose: GhostPose, dt: number, cameraPosition: THREE.Vector3): void {
    this.position.set(pose.x, pose.y, pose.z);
    const previous = this.rig.root.position;
    if (this.hasPosition && dt > 0 && previous.distanceTo(this.position) < TELEPORT_DISTANCE) {
      this.velocity.subVectors(this.position, previous).divideScalar(dt);
    } else {
      this.velocity.set(0, 0, 0);
    }
    this.hasPosition = true;
    previous.copy(this.position);
    this.rig.root.rotation.y = pose.yaw;
    this.rig.animate(dt, this.velocity, false, 0);
    this.fadeNearCamera(this.position.distanceTo(cameraPosition));
  }

  private fadeNearCamera(distance: number): void {
    const fade = THREE.MathUtils.smoothstep(distance, FADE_NEAR, FADE_FAR);
    this.armorMaterial.opacity = this.look.armorOpacity * fade;
    this.glowMaterial.opacity = this.look.glowOpacity * fade;
    this.rig.root.visible = fade > 0;
  }

  private replaceMaterials(): void {
    const originals = new Set<THREE.Material>();
    this.rig.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const original = object.material as THREE.MeshStandardMaterial;
      originals.add(original);
      const isGlow = !original.isMeshStandardMaterial || original.emissiveIntensity > 1;
      object.material = isGlow ? this.glowMaterial : this.armorMaterial;
    });
    originals.forEach((material) => material.dispose());
  }
}
