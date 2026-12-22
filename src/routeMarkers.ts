import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { computeCheckpoints, computeRouteArrows, RouteArrow } from './routeGuide';
import { BlockDef, ThemeMode } from './types';

const CHECKPOINT_REACH = 4;
const CHECKPOINT_SPIN = 0.9;
const ARROW_AXIS = new THREE.Vector3(0, 1, 0);
// Modelo compartilhado: só as cópias são juntadas na seta da fase.
const UNIT_ARROW = new THREE.ConeGeometry(0.85, 2.2, 4);

interface RouteMaterials {
  arrow: THREE.MeshBasicMaterial;
  pending: THREE.MeshBasicMaterial;
  reached: THREE.MeshBasicMaterial;
}

function createTranslucent(color: number, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    opacity,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
}

function createRouteMaterials(theme: ThemeMode): RouteMaterials {
  const isLight = theme === 'light';
  return {
    arrow: createTranslucent(isLight ? 0xc2410c : 0xffb454, isLight ? 0.6 : 0.5),
    pending: createTranslucent(isLight ? 0x0284c7 : 0x22e5ff, 0.6),
    reached: createTranslucent(isLight ? 0x059669 : 0x39e58c, 0.6),
  };
}

function createArrowsGeometry(arrows: RouteArrow[]): THREE.BufferGeometry {
  const rotation = new THREE.Quaternion();
  const direction = new THREE.Vector3();
  const cones = arrows.map((arrow) => {
    rotation.setFromUnitVectors(ARROW_AXIS, direction.set(...arrow.direction));
    return new THREE.BufferGeometry()
      .copy(UNIT_ARROW)
      .applyQuaternion(rotation)
      .translate(...arrow.position);
  });
  const merged = mergeGeometries(cones);
  cones.forEach((cone) => cone.dispose());
  return merged;
}

/** Setas dos saltos longos e anéis de marco da fase. Só visual, sem colisão. */
export class RouteMarkers {
  private materialsByTheme = new Map<ThemeMode, RouteMaterials>();
  private materials!: RouteMaterials;
  private rings: THREE.Mesh[] = [];
  private level: BlockDef[] | null = null;
  private reached: boolean[] = [];

  public build(blocks: BlockDef[], theme: ThemeMode): THREE.Group {
    this.materials = this.materialsByTheme.get(theme) ?? createRouteMaterials(theme);
    this.materialsByTheme.set(theme, this.materials);
    // Troca de tema no meio da corrida não apaga os marcos já alcançados.
    if (this.level !== blocks) {
      this.level = blocks;
      this.reached = [];
    }

    const root = new THREE.Group();
    const arrows = computeRouteArrows(blocks);
    if (arrows.length > 0) {
      root.add(new THREE.Mesh(createArrowsGeometry(arrows), this.materials.arrow));
    }

    const ringGeometry = new THREE.TorusGeometry(1.5, 0.12, 6, 20);
    this.rings = computeCheckpoints(blocks).map((position, index) => {
      const ring = new THREE.Mesh(
        ringGeometry,
        this.reached[index] ? this.materials.reached : this.materials.pending
      );
      ring.position.set(...position);
      return ring;
    });
    if (this.rings.length > 0) root.add(...this.rings);
    else ringGeometry.dispose();
    return root;
  }

  public update(dt: number, playerPosition: THREE.Vector3): void {
    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i];
      ring.rotation.y += CHECKPOINT_SPIN * dt;
      if (this.reached[i]) continue;
      if (ring.position.distanceToSquared(playerPosition) >= CHECKPOINT_REACH ** 2) continue;
      this.reached[i] = true;
      ring.material = this.materials.reached;
    }
  }

  public reset(): void {
    this.reached = [];
    for (const ring of this.rings) ring.material = this.materials.pending;
  }
}
