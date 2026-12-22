import * as THREE from 'three';
import { ObjectiveRun } from './objectiveRun';
import { buildCyberRobotAvatar, CyberRobotRig } from './robotAvatar';
import { ObjectiveDef, ObjectiveKind, ThemeMode } from './types';

export const OBJECTIVE_COLORS: Record<ThemeMode, Record<ObjectiveKind, number>> = {
  dark: { core: 0x39e58c, target: 0xff3355 },
  light: { core: 0x059669, target: 0xe11d48 },
};

const BEAM_OPACITY: Record<ThemeMode, number> = { dark: 0.3, light: 0.5 };
const BEAM_HEIGHT = 80;
const BEAM_RADIUS = 0.18;
const CRYSTAL_RADIUS = 1.1;
const CRYSTAL_STRETCH = 1.45;
const CRYSTAL_SPIN = 1.8;
const TARGET_ROBOT_COLOR = '#ff3355';
// Só no tema escuro: a armadura escura some no fundo escuro.
const ARMOR_GLOW_COLOR = 0xff3355;
const ARMOR_GLOW: Record<ThemeMode, number> = { dark: 0.19, light: 0 };
// Velocidade vertical fingida: deixa o robô parado na pose de voo.
const HOVER_VELOCITY = new THREE.Vector3(0, 2, 0);

type Beam = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

function createBeam(geometry: THREE.BufferGeometry): Beam {
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return new THREE.Mesh(geometry, material);
}

/** Materiais foscos desta instância. O neon já brilha, e as armas são compartilhadas. */
function findArmorMaterials(robot: CyberRobotRig): Set<THREE.MeshStandardMaterial> {
  const weaponNodes = new Set<THREE.Object3D>();
  Object.values(robot.weaponMeshes).forEach((weapon) =>
    weapon.traverse((node) => weaponNodes.add(node))
  );
  const armor = new Set<THREE.MeshStandardMaterial>();
  robot.root.traverse((node) => {
    if (weaponNodes.has(node) || !(node instanceof THREE.Mesh)) return;
    const material = node.material;
    if (material instanceof THREE.MeshStandardMaterial && material.emissive.getHex() === 0) {
      armor.add(material);
    }
  });
  return armor;
}

/** Um cristal e um robô criados uma vez, fora da árvore da sala, que é liberada a cada troca. */
export class ObjectiveView {
  private coreAnchor = new THREE.Group();
  private targetAnchor = new THREE.Group();
  private crystal: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private robot: CyberRobotRig;
  private armor: Set<THREE.MeshStandardMaterial>;
  private beams: Record<ObjectiveKind, Beam>;

  constructor(scene: THREE.Scene) {
    const beamGeometry = new THREE.CylinderGeometry(BEAM_RADIUS, BEAM_RADIUS, BEAM_HEIGHT, 6, 1, true);
    beamGeometry.translate(0, BEAM_HEIGHT / 2, 0);
    this.beams = { core: createBeam(beamGeometry), target: createBeam(beamGeometry) };

    this.crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(CRYSTAL_RADIUS, 0),
      new THREE.MeshStandardMaterial({ flatShading: true, emissiveIntensity: 0.6, roughness: 0.3 })
    );
    this.crystal.scale.y = CRYSTAL_STRETCH;
    this.robot = buildCyberRobotAvatar(TARGET_ROBOT_COLOR);
    this.armor = findArmorMaterials(this.robot);

    this.coreAnchor.add(this.crystal, this.beams.core);
    this.targetAnchor.add(this.robot.root, this.beams.target);
    this.coreAnchor.visible = false;
    this.targetAnchor.visible = false;
    scene.add(this.coreAnchor, this.targetAnchor);
  }

  public setTheme(theme: ThemeMode): void {
    const colors = OBJECTIVE_COLORS[theme];
    this.crystal.material.color.setHex(colors.core);
    this.crystal.material.emissive.setHex(colors.core);
    for (const material of this.armor) {
      material.emissive.setHex(ARMOR_GLOW_COLOR);
      material.emissiveIntensity = ARMOR_GLOW[theme];
    }
    for (const kind of ['core', 'target'] as const) {
      this.beams[kind].material.color.setHex(colors[kind]);
      this.beams[kind].material.opacity = BEAM_OPACITY[theme];
    }
  }

  public place(defs: ObjectiveDef[]): void {
    const core = defs.find((def) => def.kind === 'core');
    if (core) this.coreAnchor.position.set(...core.pos);
  }

  public showRemaining(run: ObjectiveRun): void {
    const core = run.countOf('core');
    this.coreAnchor.visible = core.done < core.total;
    const target = run.targets[0];
    this.targetAnchor.visible = Boolean(target);
    if (!target) return;
    this.targetAnchor.position.copy(target.pos);
    this.robot.root.scale.setScalar(target.scale ?? 1);
  }

  public animate(dt: number, run: ObjectiveRun, viewer: THREE.Vector3): void {
    if (this.coreAnchor.visible) this.crystal.rotation.y += dt * CRYSTAL_SPIN;
    const target = run.targets[0];
    if (!target) return;
    this.targetAnchor.position.copy(target.pos);
    // A frente do robô é o -Z.
    this.robot.root.rotation.y = Math.atan2(target.pos.x - viewer.x, target.pos.z - viewer.z);
    this.robot.animate(dt, HOVER_VELOCITY, false, 0);
  }

  public get corePosition(): THREE.Vector3 {
    return this.coreAnchor.position;
  }
}
