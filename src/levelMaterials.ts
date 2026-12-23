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

const WARNING_STEPS = 16;

type ColoredMaterial = THREE.Material & { color: THREE.Color; emissive?: THREE.Color };

function blendMaterial<T extends ColoredMaterial>(from: T, to: ColoredMaterial, amount: number): T {
  const blended = from.clone() as T;
  blended.color.lerp(to.color, amount);
  if (blended.emissive && to.emissive) blended.emissive.lerp(to.emissive, amount);
  blended.opacity = THREE.MathUtils.lerp(from.opacity, to.opacity, amount);
  return blended;
}

function createWarningRamp<F extends ColoredMaterial, E extends ColoredMaterial>(
  base: { fill: F; edge: E },
  alert: { fill: ColoredMaterial; edge: ColoredMaterial }
): { fill: F; edge: E }[] {
  return Array.from({ length: WARNING_STEPS + 1 }, (_, step) => ({
    fill: blendMaterial(base.fill, alert.fill, step / WARNING_STEPS),
    edge: blendMaterial(base.edge, alert.edge, step / WARNING_STEPS),
  }));
}

function createSolidLook(fill: number, edge: number, light: boolean) {
  return {
    fill: new THREE.MeshStandardMaterial({
      color: fill,
      emissive: fill,
      emissiveIntensity: light ? 0.12 : 0.35,
      flatShading: true,
      roughness: 0.6,
    }),
    edge: new THREE.LineBasicMaterial({ color: edge }),
  };
}

function createTraitStyles(light: boolean) {
  const look = (fill: number, edge: number) => createSolidLook(fill, edge, light);
  return {
    blink: {
      fill: new THREE.MeshBasicMaterial({
        color: light ? 0x67e8f9 : 0x00d5ff,
        transparent: true,
        opacity: light ? 0.45 : 0.24,
      }),
      edge: new THREE.LineDashedMaterial({
        color: light ? 0x0e7490 : 0x6cefff,
        dashSize: 0.7,
        gapSize: 0.45,
      }),
    },
    shrink: light ? look(0xfde047, 0x713f12) : look(0x6b5800, 0xfff176),
    crumble: light ? look(0xfb923c, 0x7c2d12) : look(0x6e3208, 0xffb066),
    hazard: light ? look(0xdc2626, 0x450a0a) : look(0xc80f28, 0xffc2c9),
  };
}

function createTraitMaterials(theme: ThemeMode) {
  const light = theme === 'light';
  const styles = createTraitStyles(light);
  const alert = light
    ? createSolidLook(0xf43f5e, 0x4c0519, light)
    : createSolidLook(0xff2d78, 0xffffff, light);

  return {
    ...styles,
    /** Do visual normal (primeiro) ao de alerta (último), prontos para não criar nada por quadro. */
    warning: {
      blink: createWarningRamp(styles.blink, alert),
      shrink: createWarningRamp(styles.shrink, alert),
      crumble: createWarningRamp(styles.crumble, alert),
      hazard: createWarningRamp(styles.hazard, alert),
    },
    ghost: new THREE.LineBasicMaterial({
      color: light ? 0x0e7490 : 0x22d3ee,
      transparent: true,
      opacity: light ? 0.4 : 0.3,
    }),
    glow: new THREE.MeshBasicMaterial({
      color: 0xff1f3d,
      transparent: true,
      opacity: light ? 0.22 : 0.3,
      depthWrite: false,
      blending: light ? THREE.NormalBlending : THREE.AdditiveBlending,
    }),
  };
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
    traits: createTraitMaterials(theme),
  };
}

export type ThemeMaterials = ReturnType<typeof createThemeMaterials>;
