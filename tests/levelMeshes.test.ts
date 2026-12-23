import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LevelMeshBuilder } from '../src/levelMeshes';
import { LEVELS } from '../src/levels';
import { createOBBBlocks } from '../src/physics';
import { OBBBlock, ThemeMode } from '../src/types';
import { listMeshes } from './sceneReading';

// lvl_5 tem blocos parados, com deslocamento e com giro. Os blocos com peça e as barreiras têm
// malha própria (task 21 comp. 10) e ficam fora das provas do bloco comum.
const level = { ...LEVELS[4], blocks: LEVELS[4].blocks.filter((b) => !b.trait && b.kind !== 'hazard') };

const THEMES = [
  {
    theme: 'dark' as ThemeMode,
    fills: { start: 0x1e2c4f, angled: 0x2b1d3d, wall: 0x1c2847, goal: 0x2b2416, normal: 0x1a2238, moving: 0x2f163b },
    edges: { start: 0x39e58c, angled: 0xff8c24, wall: 0x26d9ff, goal: 0xffd54a, normal: 0x6f95ff, moving: 0xf472b6 },
    roughness: 0.5, metalness: 0.2, trimOpacity: 0.28, railColor: 0xf472b6, railOpacity: 0.45,
    ring: 0xffd54a, inner: 0x26d9ff, core: 0xffffff, beamOpacity: 0.12,
  },
  {
    theme: 'light' as ThemeMode,
    fills: { start: 0xecfdf5, angled: 0xfff7ed, wall: 0xe0f2fe, goal: 0xfef9c3, normal: 0xf8fafc, moving: 0xfdf2f8 },
    edges: { start: 0x059669, angled: 0xea580c, wall: 0x0284c7, goal: 0xd97706, normal: 0x2563eb, moving: 0xdb2777 },
    roughness: 0.62, metalness: 0.08, trimOpacity: 0.38, railColor: 0xdb2777, railOpacity: 0.55,
    ring: 0xf59e0b, inner: 0x0284c7, core: 0xff5722, beamOpacity: 0.2,
  },
];

function build(theme: ThemeMode, builder = new LevelMeshBuilder()) {
  const blocks = createOBBBlocks(level.blocks);
  const built = builder.build(blocks, level, theme);
  built.root.updateMatrixWorld(true);
  return { blocks, ...built };
}

type Built = ReturnType<typeof build>;

function listStaticObjects({ root, movingMeshes, goalPortal }: Built): THREE.Object3D[] {
  const excluded = new Set<THREE.Object3D>();
  [goalPortal, ...movingMeshes.values()].forEach((o) => o.traverse((c) => excluded.add(c)));
  const objects: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (!excluded.has(o)) objects.push(o);
  });
  return objects;
}

function findVertexColored(built: Built) {
  const colored = listStaticObjects(built).filter(
    (o) => ((o as THREE.Mesh).material as THREE.Material | undefined)?.vertexColors
  ) as THREE.Mesh[];
  return {
    fills: colored.filter((o) => o.isMesh),
    edges: colored.filter((o) => (o as unknown as THREE.LineSegments).isLineSegments),
  };
}

function listCorners(block: OBBBlock): THREE.Vector3[] {
  const signs = [-1, 1];
  return signs.flatMap((x) =>
    signs.flatMap((y) =>
      signs.map((z) =>
        new THREE.Vector3(x, y, z).multiply(block.halfSize).applyQuaternion(block.quat).add(block.pos)
      )
    )
  );
}

function hasColoredVertex(object: THREE.Mesh, point: THREE.Vector3, hex: number): boolean {
  const color = new THREE.Color(hex);
  const { position, color: colors } = object.geometry.attributes;
  const vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld);
    if (vertex.distanceTo(point) > 1e-3) continue;
    const off =
      Math.abs(colors.getX(i) - color.r) + Math.abs(colors.getY(i) - color.g) + Math.abs(colors.getZ(i) - color.b);
    if (off < 1e-4) return true;
  }
  return false;
}

function countCorners(geometry: THREE.BufferGeometry): number {
  return geometry.index ? geometry.index.count : geometry.attributes.position.count;
}

function listTrims(objects: THREE.Object3D[]): THREE.LineSegments[] {
  return objects.filter((o) => {
    const lines = o as THREE.LineSegments;
    return lines.isLineSegments && (lines.material as THREE.Material).transparent;
  }) as THREE.LineSegments[];
}

function readSize(geometry: THREE.BufferGeometry): number[] {
  geometry.computeBoundingBox();
  return geometry.boundingBox!.getSize(new THREE.Vector3()).toArray();
}

function expectClose(actual: number[], expected: number[]) {
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 4));
}

function expectTrim(trim: THREE.LineSegments, block: OBBBlock, colors: (typeof THEMES)[number], edge: number) {
  const material = trim.material as THREE.LineBasicMaterial;
  expect(material.color.getHex()).toBe(edge);
  expect(material.opacity).toBe(colors.trimOpacity);
  expectClose(readSize(trim.geometry), [
    Math.max(0.2, block.size.x * 0.84),
    block.size.y + 0.03,
    Math.max(0.2, block.size.z * 0.84),
  ]);
}

describe.each(THEMES)('task 01: fase no tema $theme', (colors) => {
  it('comp. 9: blocos parados viram 1 preenchimento e 1 aresta, com a cor por vertice de cada bloco', () => {
    const built = build(colors.theme);
    const parked = built.blocks.filter((b) => !b.motion);

    const { fills, edges } = findVertexColored(built);

    expect([fills.length, edges.length]).toEqual([1, 1]);
    expect(countCorners(fills[0].geometry)).toBe(36 * parked.length);
    expect(countCorners(edges[0].geometry)).toBe(24 * parked.length);
    for (const block of parked) {
      const kind = block.kind as keyof typeof colors.fills;
      for (const corner of listCorners(block)) {
        expect(hasColoredVertex(fills[0], corner, colors.fills[kind])).toBe(true);
        expect(hasColoredVertex(edges[0], corner, colors.edges[kind])).toBe(true);
      }
    }
  });

  it('comp. 9 e 12: preenchimento mantem o material e e desenhado antes das arestas', () => {
    const { fills, edges } = findVertexColored(build(colors.theme));

    const fill = fills[0].material as THREE.MeshStandardMaterial;
    const edge = edges[0].material as THREE.LineBasicMaterial;

    expect([fill.color.getHex(), edge.color.getHex()]).toEqual([0xffffff, 0xffffff]);
    expect([fill.roughness, fill.metalness, fill.flatShading]).toEqual([colors.roughness, colors.metalness, true]);
    const order = fills[0].renderOrder - edges[0].renderOrder || fill.id - edge.id;
    expect(order).toBeLessThan(0);
  });

  it('comp. 9: cada bloco parado mantem o contorno interno transparente', () => {
    const built = build(colors.theme);
    const parked = built.blocks.filter((b) => !b.motion);

    const trims = listTrims(listStaticObjects(built));

    expect(trims.length).toBe(parked.length);
    for (const block of parked) {
      const trim = trims.find((t) => t.getWorldPosition(new THREE.Vector3()).distanceTo(block.pos) < 1e-4)!;
      expectTrim(trim, block, colors, colors.edges[block.kind as keyof typeof colors.edges]);
      expect(Math.abs(trim.getWorldQuaternion(new THREE.Quaternion()).dot(block.quat))).toBeCloseTo(1, 6);
    }
  });

  it('comp. 10: movingMeshes tem os blocos com motion, com arestas, trim e faixa como filhos', () => {
    const { blocks, movingMeshes } = build(colors.theme);
    const moving = blocks.filter((b) => b.motion);

    expect([...movingMeshes.keys()].sort((a, b) => a - b)).toEqual(moving.map((b) => b.id));
    for (const block of moving) {
      const mesh = movingMeshes.get(block.id)!;
      const material = mesh.material as THREE.MeshStandardMaterial;
      expect(material.color.getHex()).toBe(colors.fills.moving);
      expect([material.roughness, material.metalness]).toEqual([colors.roughness, colors.metalness]);
      expectClose(mesh.position.toArray(), block.pos.toArray());
      expectClose(readSize(mesh.geometry), block.size.toArray());
      const lines = mesh.children.filter((c) => (c as THREE.LineSegments).isLineSegments) as THREE.LineSegments[];
      const solid = lines.filter((l) => !(l.material as THREE.Material).transparent);
      expect([lines.length, solid.length]).toEqual([2, 1]);
      expect((solid[0].material as THREE.LineBasicMaterial).color.getHex()).toBe(colors.edges.moving);
      expectTrim(listTrims(mesh.children)[0], block, colors, colors.edges.moving);
      const band = listMeshes(mesh).filter((m) => m !== mesh);
      expect(band.length).toBe(1);
      expect((band[0].material as THREE.MeshBasicMaterial).color.getHex()).toBe(colors.edges.moving);
      expect(band[0].position.y).toBeCloseTo(-block.halfSize.y * 0.3, 6);
    }
  });

  it('mantem os trilhos e os marcadores dos blocos com offset', () => {
    const built = build(colors.theme);
    const withOffset = built.blocks.filter((b) => b.motion?.offset);
    const objects = listStaticObjects(built);

    const rails = objects.filter(
      (o) => (o as THREE.Line).isLine && !(o as THREE.LineSegments).isLineSegments
    ) as THREE.Line[];
    const markers = objects.filter((o) => (o as THREE.Mesh).isMesh && o !== findVertexColored(built).fills[0]);

    expect(rails.length).toBe(withOffset.length);
    expect(markers.length).toBe(2 * withOffset.length);
    const rail = rails[0].material as THREE.LineBasicMaterial;
    expect([rail.color.getHex(), rail.opacity]).toEqual([colors.railColor, colors.railOpacity]);
    const marker = (markers[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
    expect([marker.color.getHex(), marker.opacity]).toEqual([colors.railColor, 0.75]);
  });

  it('comp. 11: goalPortal mantem anel, anel interno, nucleo e feixe', () => {
    const { root, goalPortal } = build(colors.theme);

    const parts = goalPortal.children as THREE.Mesh[];
    const materials = parts.map((p) => p.material as THREE.MeshBasicMaterial);

    expect(root.getObjectById(goalPortal.id)).toBe(goalPortal);
    expect(goalPortal.position.toArray()).toEqual(level.goalPos);
    expect(parts.map((p) => p.geometry.type)).toEqual([
      'TorusGeometry', 'TorusGeometry', 'OctahedronGeometry', 'CylinderGeometry',
    ]);
    const torus = parts.slice(0, 2).map((p) => (p.geometry as THREE.TorusGeometry).parameters);
    expect(torus.map((t) => [t.radius, t.tube])).toEqual([
      [level.goalRadius * 0.85, 0.3],
      [level.goalRadius * 0.56, 0.14],
    ]);
    expect(materials.map((m) => m.color.getHex())).toEqual([colors.ring, colors.inner, colors.core, colors.ring]);
    expect(materials[3].opacity).toBe(colors.beamOpacity);
    expect(parts[3].position.y).toBe(75);
  });
});

function listMaterials(root: THREE.Object3D): Set<THREE.Material> {
  const materials = new Set<THREE.Material>();
  root.traverse((o) => {
    const { material } = o as THREE.Mesh;
    if (material) materials.add(material as THREE.Material);
  });
  return materials;
}

describe('task 21 comp. 10: peças fora da malha única', () => {
  it('a fase 5 inteira junta só os blocos parados, sem peça e sem barreira', () => {
    const full = LEVELS[4];
    const blocks = createOBBBlocks(full.blocks);
    const { root, movingMeshes, goalPortal } = new LevelMeshBuilder().build(blocks, full, 'dark');
    const common = blocks.filter((b) => !b.motion && !b.trait && b.kind !== 'hazard');

    const { fills } = findVertexColored({ blocks, root, movingMeshes, goalPortal });

    expect(common.length).toBeLessThan(blocks.filter((b) => !b.motion).length);
    expect(countCorners(fills[0].geometry)).toBe(36 * common.length);
  });
});

describe('task 01 comp. 12: materiais por tema', () => {
  it.each(THEMES)('nao cria material novo no segundo build do tema $theme', ({ theme }) => {
    const builder = new LevelMeshBuilder();
    const first = listMaterials(build(theme, builder).root);

    const second = listMaterials(build(theme, builder).root);

    expect([...second].filter((m) => !first.has(m))).toEqual([]);
  });

  it('reusa os materiais ao voltar para o tema anterior e separa os temas', () => {
    const builder = new LevelMeshBuilder();
    const dark = listMaterials(build('dark', builder).root);
    const light = listMaterials(build('light', builder).root);

    const darkAgain = listMaterials(build('dark', builder).root);

    expect([...darkAgain].filter((m) => !dark.has(m))).toEqual([]);
    expect([...light].filter((m) => dark.has(m))).toEqual([]);
  });
});
