import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildCyberRobotAvatar } from './robotAvatar';
import { ThemeMode } from './types';

const TARGET_ROBOT_COLOR = '#ff3355';
// Só no tema escuro: a armadura escura some no fundo escuro.
const ARMOR_GLOW_COLOR = 0xff3355;
const ARMOR_GLOW: Record<ThemeMode, number> = { dark: 0.19, light: 0 };
// Velocidade vertical fingida: deixa o robô parado na pose de voo.
const HOVER_VELOCITY = new THREE.Vector3(0, 2, 0);

export interface TargetRobot {
  root: THREE.Group;
  flames: THREE.Mesh;
}

interface PosedParts {
  armor: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  flames: THREE.BufferGeometry;
}

type PartMaterial = THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;

function isGlowing(material: PartMaterial): boolean {
  return material instanceof THREE.MeshBasicMaterial || material.emissive.getHex() !== 0;
}

/** Copia a peça já na pose, com a cor do material gravada nos vértices. */
function bakePart(mesh: THREE.Mesh, material: PartMaterial): THREE.BufferGeometry {
  const source = mesh.geometry;
  const geometry = source.index ? source.toNonIndexed() : source.clone();
  geometry.deleteAttribute('uv');
  geometry.applyMatrix4(mesh.matrixWorld);
  const color =
    material instanceof THREE.MeshStandardMaterial && isGlowing(material)
      ? material.emissive.clone().multiplyScalar(material.emissiveIntensity)
      : material.color;
  const colors = new Float32Array(geometry.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
  return geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

/** O robô não se mexe: as peças viram três malhas, para cinco alvos não pesarem o quadro. */
function bakePosedRobot(): PosedParts {
  const robot = buildCyberRobotAvatar(TARGET_ROBOT_COLOR);
  // Um passo longo leva as juntas direto à pose.
  robot.animate(1, HOVER_VELOCITY, false, 0);
  robot.thrusterFlames.forEach((flame) => flame.scale.set(1, 1, 1));
  robot.root.updateMatrixWorld(true);
  const armor: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  const flames: THREE.BufferGeometry[] = [];
  robot.root.traverseVisible((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const material = node.material as PartMaterial;
    const isFlame = robot.thrusterFlames.includes(node);
    const list = isFlame ? flames : isGlowing(material) ? glow : armor;
    list.push(bakePart(node, material));
  });
  robot.dispose();
  return { armor: merge(armor), glow: merge(glow), flames: merge(flames) };
}

/** Monta o robô uma vez. Cada alvo é um conjunto de malhas com a mesma geometria e material. */
export class TargetRobotFactory {
  private parts = bakePosedRobot();
  private flameCenter = new THREE.Vector3();
  private armorMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.35,
    metalness: 0.65,
  });
  private glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });

  constructor() {
    // A chama estica a partir do próprio centro.
    this.parts.flames.computeBoundingBox();
    this.parts.flames.boundingBox!.getCenter(this.flameCenter);
    this.parts.flames.translate(-this.flameCenter.x, -this.flameCenter.y, -this.flameCenter.z);
  }

  public create(): TargetRobot {
    const flames = new THREE.Mesh(this.parts.flames, this.glowMaterial);
    flames.position.copy(this.flameCenter);
    const root = new THREE.Group();
    root.add(
      new THREE.Mesh(this.parts.armor, this.armorMaterial),
      new THREE.Mesh(this.parts.glow, this.glowMaterial),
      flames
    );
    return { root, flames };
  }

  public setTheme(theme: ThemeMode): void {
    this.armorMaterial.emissive.setHex(ARMOR_GLOW_COLOR);
    this.armorMaterial.emissiveIntensity = ARMOR_GLOW[theme];
  }
}
