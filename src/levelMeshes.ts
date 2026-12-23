import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createThemeMaterials, getBlockPalette, ThemeMaterials } from './levelMaterials';
import { createTraitBlockView, TraitBlockView } from './traitBlockView';
import { LevelDef, OBBBlock, ThemeMode } from './types';
import { copyScaledBox, copyScaledBoxEdges } from './unitShapes';

export interface LevelMeshes {
  root: THREE.Group;
  movingMeshes: Map<number, THREE.Mesh>;
  traitViews: Map<number, TraitBlockView>;
  materials: ThemeMaterials;
  goalPortal: THREE.Group;
}

/** Blocos que somem, encolhem, desabam ou matam não entram na malha única. */
function hasTraitView(block: OBBBlock): boolean {
  return block.trait !== undefined || block.kind === 'hazard';
}

function createBoxGeometry(block: OBBBlock): THREE.BoxGeometry {
  return new THREE.BoxGeometry(block.size.x, block.size.y, block.size.z);
}

function createTrim(
  block: OBBBlock,
  color: number,
  theme: ThemeMode,
  materials: ThemeMaterials
): THREE.LineSegments {
  let material = materials.trims.get(color);
  if (!material) {
    const opacity = theme === 'light' ? 0.38 : 0.28;
    material = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    materials.trims.set(color, material);
  }
  const edges = copyScaledBoxEdges(
    Math.max(0.2, block.size.x * 0.84),
    block.size.y + 0.03,
    Math.max(0.2, block.size.z * 0.84)
  );
  return new THREE.LineSegments(edges, material);
}

function paintVertices(geometry: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const color = new THREE.Color(hex);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
  return geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function addStaticBlocks(
  root: THREE.Group,
  blocks: OBBBlock[],
  theme: ThemeMode,
  materials: ThemeMaterials
): void {
  if (blocks.length === 0) return;
  const fills: THREE.BufferGeometry[] = [];
  const edges: THREE.BufferGeometry[] = [];
  const trims: THREE.LineSegments[] = [];
  const placement = new THREE.Matrix4();
  const unitScale = new THREE.Vector3(1, 1, 1);

  for (const block of blocks) {
    const palette = getBlockPalette(block.kind, false, theme);
    placement.compose(block.pos, block.quat, unitScale);
    const box = copyScaledBox(block.size.x, block.size.y, block.size.z);
    const edge = copyScaledBoxEdges(block.size.x, block.size.y, block.size.z);
    fills.push(paintVertices(box.applyMatrix4(placement), palette.fill));
    edges.push(paintVertices(edge.applyMatrix4(placement), palette.edge));

    const trim = createTrim(block, palette.edge, theme, materials);
    trim.position.copy(block.pos);
    trim.quaternion.copy(block.quat);
    trims.push(trim);
  }

  root.add(new THREE.Mesh(mergeGeometries(fills), materials.staticFill));
  root.add(new THREE.LineSegments(mergeGeometries(edges), materials.staticEdge), ...trims);
  [...fills, ...edges].forEach((geometry) => geometry.dispose());
}

function createMovingBlock(
  block: OBBBlock,
  theme: ThemeMode,
  materials: ThemeMaterials
): THREE.Mesh {
  const geometry = createBoxGeometry(block);
  const mesh = new THREE.Mesh(geometry, materials.movingFill);
  mesh.position.copy(block.pos);
  mesh.quaternion.copy(block.quat);
  const edges = copyScaledBoxEdges(block.size.x, block.size.y, block.size.z);
  mesh.add(new THREE.LineSegments(edges, materials.movingEdge));
  mesh.add(createTrim(block, getBlockPalette(block.kind, true, theme).edge, theme, materials));

  const band = new THREE.Mesh(
    new THREE.BoxGeometry(
      block.size.x * 0.35,
      Math.min(0.45, block.size.y * 0.4),
      block.size.z * 0.35
    ),
    materials.movingBand
  );
  band.position.y = -block.halfSize.y * 0.3;
  mesh.add(band);
  return mesh;
}

function addRail(
  root: THREE.Group,
  block: OBBBlock,
  nodeGeometry: THREE.BufferGeometry,
  materials: ThemeMaterials
): void {
  if (!block.motion?.offset) return;
  const offset = new THREE.Vector3(...block.motion.offset);
  const start = block.basePos.clone().sub(offset);
  const end = block.basePos.clone().add(offset);
  const line = new THREE.BufferGeometry().setFromPoints([start, end]);
  root.add(new THREE.Line(line, materials.rail));

  for (const point of [start, end]) {
    const marker = new THREE.Mesh(nodeGeometry, materials.node);
    marker.position.copy(point);
    root.add(marker);
  }
}

function createGoalPortal(level: LevelDef, materials: ThemeMaterials): THREE.Group {
  const portal = new THREE.Group();
  portal.position.set(...level.goalPos);
  const radius = level.goalRadius;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.85, 0.3, 6, 12), materials.ring);
  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.56, 0.14, 5, 8),
    materials.innerRing
  );
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), materials.core);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 2.2, 160, 6, 1, true),
    materials.beam
  );
  beam.position.y = 75;
  portal.add(ring, innerRing, core, beam);
  return portal;
}

/** Monta as peças visíveis da fase. Os materiais são criados uma vez por tema. */
export class LevelMeshBuilder {
  private materialsByTheme = new Map<ThemeMode, ThemeMaterials>();

  public build(blocks: OBBBlock[], level: LevelDef, theme: ThemeMode): LevelMeshes {
    const materials = this.materialsByTheme.get(theme) ?? createThemeMaterials(theme);
    this.materialsByTheme.set(theme, materials);

    const root = new THREE.Group();
    const movingMeshes = new Map<number, THREE.Mesh>();
    const nodeGeometry = new THREE.OctahedronGeometry(0.48, 0);
    const traitViews = new Map<number, TraitBlockView>();
    const fixed = blocks.filter((block) => !block.motion && !hasTraitView(block));
    addStaticBlocks(root, fixed, theme, materials);

    for (const block of blocks) {
      if (hasTraitView(block)) {
        const view = createTraitBlockView(block, materials);
        traitViews.set(block.id, view);
        root.add(view.root);
      } else if (block.motion) {
        const mesh = createMovingBlock(block, theme, materials);
        movingMeshes.set(block.id, mesh);
        root.add(mesh);
      }
      addRail(root, block, nodeGeometry, materials);
    }

    const goalPortal = createGoalPortal(level, materials);
    root.add(goalPortal);
    return { root, movingMeshes, traitViews, materials, goalPortal };
  }
}
