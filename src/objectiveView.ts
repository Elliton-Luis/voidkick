import * as THREE from 'three';
import { TargetRobot, TargetRobotFactory } from './objectiveRobot';
import { CORE_PICKUP_RADIUS, ObjectiveState, TARGET_SCALE } from './objectiveRun';
import { OBBBlock, ObjectiveDef, ObjectiveKind, ThemeMode } from './types';

export const OBJECTIVE_COLORS: Record<ThemeMode, Record<ObjectiveKind, number>> = {
  dark: { core: 0x39e58c, target: 0xff3355, pad: 0x3b82f6 },
  light: { core: 0x059669, target: 0xe11d48, pad: 0x1d4ed8 },
};

const BEAM_OPACITY: Record<ThemeMode, number> = { dark: 0.3, light: 0.5 };
const BUBBLE_OPACITY: Record<ThemeMode, number> = { dark: 0.1, light: 0.16 };
const BEAM_HEIGHT = 80;
const BEAM_RADIUS = 0.18;
const CRYSTAL_RADIUS = 1.1;
const CRYSTAL_STRETCH = 1.45;
const CRYSTAL_SPIN = 1.8;
const RING_TUBE = 0.09;
// O anel ocupa esta fração do menor lado do topo.
const RING_FILL = 0.8;
const RING_LIFT = 0.15;

interface Marker {
  anchor: THREE.Group;
  robot?: TargetRobot;
  ring?: THREE.Mesh;
  block?: OBBBlock;
}

function createBeamMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false });
}

/**
 * Cristais, bolhas, robôs e anéis são criados quando uma fase pede e depois reaproveitados.
 * Ficam fora da árvore da sala, que é liberada a cada troca.
 */
export class ObjectiveView {
  private pools: Record<ObjectiveKind, Marker[]> = { core: [], target: [], pad: [] };
  private placed: Marker[] = [];
  private robots = new TargetRobotFactory();
  private beamGeometry = new THREE.CylinderGeometry(BEAM_RADIUS, BEAM_RADIUS, BEAM_HEIGHT, 6, 1, true);
  private crystalGeometry = new THREE.OctahedronGeometry(CRYSTAL_RADIUS, 0);
  private ringGeometry = new THREE.TorusGeometry(1, RING_TUBE, 6, 24);
  private bubbleGeometry = new THREE.SphereGeometry(CORE_PICKUP_RADIUS, 24, 16);
  private bubbleMaterial = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  private beamMaterials: Record<ObjectiveKind, THREE.MeshBasicMaterial> = {
    core: createBeamMaterial(),
    target: createBeamMaterial(),
    pad: createBeamMaterial(),
  };
  private crystalMaterial = new THREE.MeshStandardMaterial({
    flatShading: true,
    emissiveIntensity: 0.6,
    roughness: 0.3,
  });
  private ringMaterial = new THREE.MeshBasicMaterial();
  private ringOffset = new THREE.Vector3();

  constructor(private scene: THREE.Scene) {
    this.beamGeometry.translate(0, BEAM_HEIGHT / 2, 0);
    this.ringGeometry.rotateX(Math.PI / 2);
    // O primeiro robô nasce escondido para o shader dele compilar na partida.
    this.pools.target.push(this.createMarker('target'));
  }

  public setTheme(theme: ThemeMode): void {
    const colors = OBJECTIVE_COLORS[theme];
    this.crystalMaterial.color.setHex(colors.core);
    this.crystalMaterial.emissive.setHex(colors.core);
    this.ringMaterial.color.setHex(colors.pad);
    this.bubbleMaterial.color.setHex(colors.core);
    this.bubbleMaterial.opacity = BUBBLE_OPACITY[theme];
    this.robots.setTheme(theme);
    for (const kind of ['core', 'target', 'pad'] as const) {
      this.beamMaterials[kind].color.setHex(colors[kind]);
      this.beamMaterials[kind].opacity = BEAM_OPACITY[theme];
    }
  }

  public place(defs: ObjectiveDef[], blocks: OBBBlock[]): void {
    for (const marker of this.placed) marker.anchor.visible = false;
    const used: Record<ObjectiveKind, number> = { core: 0, target: 0, pad: 0 };
    this.placed = defs.map((def) => {
      const pool = this.pools[def.kind];
      const marker = (pool[used[def.kind]++] ??= this.createMarker(def.kind));
      marker.anchor.position.set(...def.pos);
      if (def.kind === 'pad') marker.block = blocks[def.blockIndex ?? -1];
      return marker;
    });
  }

  public showRemaining(states: readonly ObjectiveState[]): void {
    for (let i = 0; i < this.placed.length; i++) {
      const marker = this.placed[i];
      marker.anchor.visible = !states[i].isDone;
      if (marker.ring) this.followBlock(marker);
    }
  }

  public animate(dt: number, states: readonly ObjectiveState[], viewer: THREE.Vector3): void {
    for (let i = 0; i < this.placed.length; i++) {
      const marker = this.placed[i];
      if (!marker.anchor.visible) continue;
      if (marker.robot) this.animateRobot(marker, states[i].pos, viewer);
      else if (marker.ring) this.followBlock(marker);
      else marker.anchor.children[0].rotation.y += dt * CRYSTAL_SPIN;
    }
  }

  /** Onde nascem as faíscas do objetivo cumprido ao toque. */
  public positionOf(index: number): THREE.Vector3 {
    return this.placed[index].anchor.position;
  }

  private createMarker(kind: ObjectiveKind): Marker {
    const anchor = new THREE.Group();
    anchor.visible = false;
    this.scene.add(anchor);
    const marker: Marker = { anchor };
    if (kind === 'core') {
      const crystal = new THREE.Mesh(this.crystalGeometry, this.crystalMaterial);
      crystal.scale.y = CRYSTAL_STRETCH;
      anchor.add(crystal, new THREE.Mesh(this.bubbleGeometry, this.bubbleMaterial));
    } else if (kind === 'target') {
      marker.robot = this.robots.create();
      marker.robot.root.scale.setScalar(TARGET_SCALE);
      anchor.add(marker.robot.root);
    } else {
      marker.ring = new THREE.Mesh(this.ringGeometry, this.ringMaterial);
      anchor.add(marker.ring);
    }
    anchor.add(new THREE.Mesh(this.beamGeometry, this.beamMaterials[kind]));
    return marker;
  }

  private animateRobot(marker: Marker, pos: THREE.Vector3, viewer: THREE.Vector3): void {
    const { root, flames } = marker.robot!;
    marker.anchor.position.copy(pos);
    // A frente do robô é o -Z.
    root.rotation.y = Math.atan2(pos.x - viewer.x, pos.z - viewer.z);
    flames.scale.y = 0.9 + Math.random() * 0.65;
  }

  /** O anel segue o topo do bloco, que pode andar, girar e encolher. */
  private followBlock({ anchor, ring, block }: Marker): void {
    ring!.visible = Boolean(block);
    if (!block) return;
    this.ringOffset.set(0, block.halfSize.y + RING_LIFT, 0).applyQuaternion(block.quat);
    anchor.position.copy(block.pos).add(this.ringOffset);
    ring!.quaternion.copy(block.quat);
    ring!.scale.setScalar(Math.min(block.halfSize.x, block.halfSize.z) * RING_FILL);
  }
}
