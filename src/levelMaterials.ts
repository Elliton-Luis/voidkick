import * as THREE from 'three';
import { BlockKind, ThemeMode } from './types';

interface BlockPalette {
  fill: number;
  edge: number;
}

export function getBlockPalette(kind: BlockKind, isMoving: boolean, theme: ThemeMode): BlockPalette {
  const light = theme === 'light';
  if (isMoving || kind === 'moving') {
    return light ? { fill: 0xfdf2f8, edge: 0xdb2777 } : { fill: 0x2f163b, edge: 0xf472b6 };
  }
  switch (kind) {
    case 'start':
      return light ? { fill: 0xecfdf5, edge: 0x059669 } : { fill: 0x1e2c4f, edge: 0x39e58c };
    case 'angled':
      return light ? { fill: 0xfff7ed, edge: 0xea580c } : { fill: 0x2b1d3d, edge: 0xff8c24 };
    case 'wall':
      return light ? { fill: 0xe0f2fe, edge: 0x0284c7 } : { fill: 0x1c2847, edge: 0x26d9ff };
    case 'goal':
      return light ? { fill: 0xfef9c3, edge: 0xd97706 } : { fill: 0x2b2416, edge: 0xffd54a };
    default:
      return light ? { fill: 0xf8fafc, edge: 0x2563eb } : { fill: 0x1a2238, edge: 0x6f95ff };
  }
}

// A ordem de criação define a ordem de desenho: o preenchimento vem antes das arestas.
export function createThemeMaterials(theme: ThemeMode) {
  const light = theme === 'light';
  const rail = light ? 0xdb2777 : 0xf472b6;
  const ring = light ? 0xf59e0b : 0xffd54a;
  const moving = getBlockPalette('moving', true, theme);
  const surface = {
    flatShading: true,
    roughness: light ? 0.62 : 0.5,
    metalness: light ? 0.08 : 0.2,
  };
  const basic = (color: number) => new THREE.MeshBasicMaterial({ color });

  return {
    node: new THREE.MeshBasicMaterial({ color: rail, transparent: true, opacity: 0.75 }),
    staticFill: new THREE.MeshStandardMaterial({ ...surface, vertexColors: true }),
    staticEdge: new THREE.LineBasicMaterial({ vertexColors: true }),
    movingFill: new THREE.MeshStandardMaterial({ ...surface, color: moving.fill }),
    movingEdge: new THREE.LineBasicMaterial({ color: moving.edge }),
    movingBand: basic(moving.edge),
    trims: new Map<number, THREE.LineBasicMaterial>(),
    rail: new THREE.LineBasicMaterial({ color: rail, transparent: true, opacity: light ? 0.55 : 0.45 }),
    ring: basic(ring),
    innerRing: basic(light ? 0x0284c7 : 0x26d9ff),
    core: basic(light ? 0xff5722 : 0xffffff),
    beam: new THREE.MeshBasicMaterial({
      color: ring,
      transparent: true,
      opacity: light ? 0.2 : 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  };
}

export type ThemeMaterials = ReturnType<typeof createThemeMaterials>;
