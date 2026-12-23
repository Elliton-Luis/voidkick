import * as THREE from 'three';
import { isBlockWarning, measureSolidTimeLeft, WARNING_SEC } from './blockTraits';
import { ThemeMaterials } from './levelMaterials';
import { OBBBlock } from './types';
import { copyScaledBox, copyScaledBoxEdges } from './unitShapes';

// Frações do aviso: sobe ao tom de alerta, pulsa uma única vez e fica nele (sem pisca-pisca).
const RISE_END = 0.35;
const PULSE_END = 0.7;
const PULSE_DEPTH = 0.5;
const PATTERN_LIFT = 0.03;
const GLOW_MARGIN = 0.7;

type TraitStyle = 'blink' | 'shrink' | 'crumble' | 'hazard';
/** Trecho desenhado numa face, de -0,5 a 0,5: [u1, v1, u2, v2]. */
type Stroke = [number, number, number, number];

const outline = (half: number): Stroke[] => [
  [-half, -half, half, -half],
  [half, -half, half, half],
  [half, half, -half, half],
  [-half, half, -half, -half],
];

const CRACKS: Stroke[] = [
  [-0.5, -0.18, -0.2, 0.04],
  [-0.2, 0.04, -0.06, -0.14],
  [-0.06, -0.14, 0.16, 0.12],
  [0.16, 0.12, 0.5, 0.02],
  [-0.2, 0.04, -0.3, 0.5],
  [0.16, 0.12, 0.24, 0.5],
  [-0.06, -0.14, 0.08, -0.5],
];

const PATTERNS: Record<TraitStyle, Stroke[]> = {
  blink: [],
  shrink: [...outline(0.33), ...outline(0.17)],
  crumble: CRACKS,
  hazard: [
    [-0.5, -0.5, 0.5, 0.5],
    [-0.5, 0.5, 0.5, -0.5],
    [-0.5, 0, 0, 0.5],
    [0, -0.5, 0.5, 0],
    [-0.5, 0, 0, -0.5],
    [0, 0.5, 0.5, 0],
  ],
};

export interface TraitBlockView {
  style: TraitStyle;
  root: THREE.Group;
  body: THREE.Group;
  fill: THREE.Mesh;
  edges: THREE.LineSegments;
  /** Contorno fraco de onde o `blink` ausente volta. */
  ghost: THREE.LineSegments | null;
}

function createPattern(size: THREE.Vector3, strokes: Stroke[]): THREE.BufferGeometry {
  const points: number[] = [];
  const point = [0, 0, 0];
  for (let axis = 0; axis < 3; axis++) {
    const uAxis = (axis + 1) % 3;
    const vAxis = (axis + 2) % 3;
    for (const side of [-1, 1]) {
      point[axis] = side * (size.getComponent(axis) / 2 + PATTERN_LIFT);
      for (const [u1, v1, u2, v2] of strokes) {
        for (const [u, v] of [[u1, v1], [u2, v2]]) {
          point[uAxis] = u * size.getComponent(uAxis);
          point[vAxis] = v * size.getComponent(vAxis);
          points.push(...point);
        }
      }
    }
  }
  return new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute(points, 3)
  );
}

function createBody(
  size: THREE.Vector3,
  style: TraitStyle,
  materials: ThemeMaterials
): Pick<TraitBlockView, 'body' | 'fill' | 'edges'> {
  const look = materials.traits[style];
  const body = new THREE.Group();
  const fill = new THREE.Mesh(copyScaledBox(size.x, size.y, size.z), look.fill);
  const edges = new THREE.LineSegments(copyScaledBoxEdges(size.x, size.y, size.z), look.edge);
  // Só o material tracejado usa as distâncias.
  edges.computeLineDistances();
  body.add(fill, edges);
  if (PATTERNS[style].length > 0) {
    body.add(new THREE.LineSegments(createPattern(size, PATTERNS[style]), look.edge));
  }
  if (style === 'hazard') {
    const glow = copyScaledBox(size.x + GLOW_MARGIN, size.y + GLOW_MARGIN, size.z + GLOW_MARGIN);
    body.add(new THREE.Mesh(glow, materials.traits.glow));
  }
  return { body, fill, edges };
}

export function createTraitBlockView(block: OBBBlock, materials: ThemeMaterials): TraitBlockView {
  const style: TraitStyle = block.kind === 'hazard' ? 'hazard' : block.trait!.type;
  const size = block.baseSize;
  const parts = createBody(size, style, materials);
  const root = new THREE.Group();
  root.add(parts.body);
  let ghost: THREE.LineSegments | null = null;
  if (block.trait?.type === 'blink') {
    const edges = copyScaledBoxEdges(size.x, size.y, size.z);
    ghost = new THREE.LineSegments(edges, materials.traits.ghost);
    root.add(ghost);
  }
  return { style, root, ghost, ...parts };
}

/** Quanto do tom de alerta aparece: de 0 (normal) a 1 (alerta). */
function measureAlert(block: OBBBlock, stageTime: number): number {
  if (!isBlockWarning(block, stageTime)) return 0;
  const progress = 1 - measureSolidTimeLeft(block, stageTime) / WARNING_SEC;
  if (progress < RISE_END) return THREE.MathUtils.smoothstep(progress, 0, RISE_END);
  if (progress > PULSE_END) return 1;
  const pulse = (progress - RISE_END) / (PULSE_END - RISE_END);
  return 1 - PULSE_DEPTH * Math.sin(pulse * Math.PI);
}

export function syncTraitBlockViews(
  blocks: OBBBlock[],
  views: Map<number, TraitBlockView>,
  materials: ThemeMaterials,
  stageTime: number
): void {
  for (const block of blocks) {
    const view = views.get(block.id);
    if (!view) continue;
    view.root.position.copy(block.pos);
    view.root.quaternion.copy(block.quat);
    view.root.scale.set(block.scale, 1, block.scale);
    view.body.visible = block.isSolid;
    if (view.ghost) view.ghost.visible = !block.isSolid;
    const ramp = materials.traits.warning[view.style];
    const look = ramp[Math.round(measureAlert(block, stageTime) * (ramp.length - 1))];
    view.fill.material = look.fill;
    view.edges.material = look.edge;
  }
}
