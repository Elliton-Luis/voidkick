import * as THREE from 'three';
import { WeaponId } from './types';
import { buildWeaponMesh } from './weaponModels';
import { WEAPON_ORDER, WEAPON_SPECS } from './weapons';

interface PreviewTarget {
  weaponId: WeaponId;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  card: HTMLElement;
}

interface PreviewStage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  accentLight: THREE.PointLight;
  rimLight: THREE.DirectionalLight;
  models: Record<WeaponId, THREE.Group>;
}

const PREVIEW_W = 340;
const PREVIEW_H = 160;

/**
 * Renders live, smoothly rotating 3D Three.js previews of every weapon
 * into the menu cards using a single lightweight offscreen WebGLRenderer!
 */
function createPreviewRenderer(): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(PREVIEW_W, PREVIEW_H, false);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

/** Build centered, scale-normalized 3D showcase models */
function buildShowcaseModels(scene: THREE.Scene): Record<WeaponId, THREE.Group> {
  const models = {} as Record<WeaponId, THREE.Group>;
  for (const id of WEAPON_ORDER) {
    const pivot = new THREE.Group();
    const rawMesh = buildWeaponMesh(id);

    // Rotate so the weapon faces right in profile by default (clean armory silhouette)
    rawMesh.rotation.y = Math.PI * 0.5;

    // Auto-center & normalize scale so every weapon fills the card gracefully
    const box = new THREE.Box3().setFromObject(rawMesh);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    rawMesh.position.sub(center);

    const maxDim = Math.max(size.x, size.y * 1.8, size.z);
    const targetSpan = id === 'sniper' ? 1.22 : id === 'pistol' ? 0.92 : 1.08;
    const scale = targetSpan / Math.max(0.01, maxDim);
    rawMesh.scale.setScalar(scale);
    rawMesh.position.multiplyScalar(scale);

    pivot.add(rawMesh);
    pivot.visible = false;
    scene.add(pivot);
    models[id] = pivot;
  }
  return models;
}

function createPreviewStage(): PreviewStage {
  const renderer = createPreviewRenderer();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, PREVIEW_W / PREVIEW_H, 0.05, 20);
  camera.position.set(0, 0.14, 1.55);
  camera.lookAt(0, 0, 0);

  // Crisp studio + neon glow lighting
  const ambient = new THREE.AmbientLight(0xdce8ff, 1.35);
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
  keyLight.position.set(2.5, 4.0, 3.2);
  const rimLight = new THREE.DirectionalLight(0x66ddff, 1.6);
  rimLight.position.set(-3.0, 1.2, -2.5);
  const accentLight = new THREE.PointLight(0x26d9ff, 3.2, 5.0);
  accentLight.position.set(0.2, -0.35, 0.85);
  scene.add(ambient, keyLight, rimLight, accentLight);

  const models = buildShowcaseModels(scene);
  return { renderer, scene, camera, accentLight, rimLight, models };
}

/**
 * Renders live, smoothly rotating 3D Three.js previews of every weapon
 * into the menu cards using a single lightweight offscreen WebGLRenderer!
 */
export class WeaponMenuPreviewer {
  private stage: PreviewStage | null = null;
  private targets: PreviewTarget[] = [];
  private hoveredCard: HTMLElement | null = null;
  private time = 0;

  /** Cria o renderer e os modelos antes de o primeiro menu aparecer. */
  public prewarm(): void {
    this.stage ??= createPreviewStage();
  }

  public clearTargets(): void {
    this.targets = [];
    this.hoveredCard = null;
  }

  public registerCanvas(
    weaponId: WeaponId,
    canvas: HTMLCanvasElement,
    card: HTMLElement
  ): void {
    canvas.width = PREVIEW_W;
    canvas.height = PREVIEW_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    card.addEventListener('mouseenter', () => {
      this.hoveredCard = card;
    });
    card.addEventListener('mouseleave', () => {
      if (this.hoveredCard === card) {
        this.hoveredCard = null;
      }
    });

    this.targets.push({ weaponId, canvas, ctx, card });
  }

  public renderFrame(dt: number): void {
    if (this.targets.length === 0) return;
    this.time += Math.min(dt, 0.05);

    for (let i = 0; i < this.targets.length; i++) {
      const t = this.targets[i];
      // Skip hidden overlay canvases (e.g. MP lobby while Solo menu is open)
      if (t.canvas.offsetParent === null) continue;

      const stage = (this.stage ??= createPreviewStage());
      const model = stage.models[t.weaponId];
      const spec = WEAPON_SPECS[t.weaponId];
      const isHovered = this.hoveredCard === t.card;
      const isEquipped = t.card.classList.contains('equipped');

      // Show only this weapon for the offscreen snapshot
      model.visible = true;

      // Smooth 3D showcase motion: gentle sway + spin on hover
      const phase = i * 1.15;
      const baseYaw = isHovered
        ? this.time * 1.45 + phase
        : Math.sin(this.time * 0.9 + phase) * 0.42;
      const basePitch = isHovered
        ? 0.08 + Math.sin(this.time * 2.2) * 0.06
        : 0.06 + Math.cos(this.time * 0.7 + phase) * 0.04;
      const floatY = Math.sin(this.time * 2.0 + phase) * 0.025;
      const zoomScale = isHovered ? 1.09 : isEquipped ? 1.04 : 0.98;

      model.rotation.set(basePitch, baseYaw, -0.05);
      model.position.set(0, floatY, 0);
      model.scale.setScalar(zoomScale);

      // Tint studio rim & accent glow to this weapon's neon identity
      stage.accentLight.color.setHex(spec.color);
      stage.accentLight.intensity = isHovered ? 4.4 : isEquipped ? 3.8 : 2.6;
      stage.rimLight.color.setHex(spec.color);
      stage.rimLight.intensity = isHovered || isEquipped ? 2.0 : 1.2;

      stage.renderer.render(stage.scene, stage.camera);

      t.ctx.clearRect(0, 0, PREVIEW_W, PREVIEW_H);
      t.ctx.drawImage(stage.renderer.domElement, 0, 0);

      model.visible = false;
    }
  }
}
