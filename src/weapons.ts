import * as THREE from 'three';
import { SynthAudio } from './audio';
import { raycastOBBBlocks } from './physics';
import { PlayerController } from './player';
import { GameMode, OBBBlock, PlayerHitResult, RemotePlayerTarget, WeaponId } from './types';
import { buildWeaponMesh } from './weaponModels';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortDesc: string;
  ammoLabel: string;
  powerLabel: string;
  maxAmmo: number;
  chargeCost: number;
  cooldown: number;
  recoilImpulse: number;
  fallSaveFactor: number;
  /** Uncontrollable ballistic flight duration on self-recoil (Sniper = acerta ou morre!) */
  ballisticLockSec: number;
  /** Knockback velocity applied to enemy players per hit pellet in Multiplayer */
  enemyKnockback: number;
  enemyPopUp: number;
  enemyStunSec: number;
  /** Drains ALL weapons to 0 on fire regardless of mode */
  drainsAllOnFire?: boolean;
  pellets: number;
  spread: number;
  adsFov: number;
  adsPos: [number, number, number];
  adsSpreadMult: number;
  cameraKick: number;
  color: number;
  cssColor: string;
  automatic: boolean;
}

export const WEAPON_ORDER: WeaponId[] = ['sniper', 'revolver', 'shotgun', 'pistol', 'smg'];

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  sniper: {
    id: 'sniper',
    name: 'SNIPER',
    shortDesc: 'Risco final: zera todas as armas e lança sem freio aéreo. Acerta ou morre!',
    ammoLabel: '1 TIRO',
    powerLabel: 'CAOS TOTAL',
    maxAmmo: 1,
    chargeCost: 1.0,
    cooldown: 0.55,
    recoilImpulse: 43.5,
    fallSaveFactor: 0.96,
    ballisticLockSec: 30, // effectively "until you touch a block" (cleared on landing)
    enemyKnockback: 58.0,
    enemyPopUp: 11.5,
    enemyStunSec: 1.15,
    drainsAllOnFire: true,
    pellets: 1,
    spread: 0.0,
    adsFov: 30,
    adsPos: [0, -0.125, -0.36],
    adsSpreadMult: 0.0,
    cameraKick: 0.145,
    color: 0xd946ef,
    cssColor: '#d946ef',
    automatic: false,
  },
  revolver: {
    id: 'revolver',
    name: 'REVÓLVER',
    shortDesc: '1 tiro com coice brutal. Exige tocar num bloco para recarregar.',
    ammoLabel: '1 TIRO',
    powerLabel: 'FORÇA MÁXIMA',
    maxAmmo: 1,
    chargeCost: 1.0,
    cooldown: 0.34,
    recoilImpulse: 19.8,
    fallSaveFactor: 0.86,
    ballisticLockSec: 0,
    enemyKnockback: 31.0,
    enemyPopUp: 7.5,
    enemyStunSec: 0.45,
    pellets: 1,
    spread: 0.0,
    adsFov: 56,
    adsPos: [0, -0.095, -0.44],
    adsSpreadMult: 0.0,
    cameraKick: 0.088,
    color: 0xff3355,
    cssColor: '#ff3355',
    automatic: false,
  },
  shotgun: {
    id: 'shotgun',
    name: 'SHOTGUN',
    shortDesc: '2 cartuchos fortes para saltos duplos e empurrões à queima-roupa.',
    ammoLabel: '2 TIROS',
    powerLabel: 'FORÇA ALTA',
    maxAmmo: 2,
    chargeCost: 0.5,
    cooldown: 0.24,
    recoilImpulse: 11.2,
    fallSaveFactor: 0.72,
    ballisticLockSec: 0,
    enemyKnockback: 6.8, // x7 pellets = 47.6 point-blank!
    enemyPopUp: 1.6,
    enemyStunSec: 0.35,
    pellets: 7,
    spread: 0.085,
    adsFov: 65,
    adsPos: [0, -0.105, -0.46],
    adsSpreadMult: 0.62,
    cameraKick: 0.052,
    color: 0xff8c24,
    cssColor: '#ff8c24',
    automatic: false,
  },
  pistol: {
    id: 'pistol',
    name: 'PISTOLA',
    shortDesc: '10 tiros ágeis com ótimo impulso para salvar quedas e sabotar amigos.',
    ammoLabel: '10 TIROS',
    powerLabel: 'IMPULSO MÉDIO',
    maxAmmo: 10,
    chargeCost: 0.1,
    cooldown: 0.085,
    recoilImpulse: 4.8,
    fallSaveFactor: 0.48,
    ballisticLockSec: 0,
    enemyKnockback: 10.5,
    enemyPopUp: 4.2,
    enemyStunSec: 0.2,
    pellets: 1,
    spread: 0.008,
    adsFov: 62,
    adsPos: [0, -0.095, -0.42],
    adsSpreadMult: 0.35,
    cameraKick: 0.022,
    color: 0x39e58c,
    cssColor: '#39e58c',
    automatic: false,
  },
  smg: {
    id: 'smg',
    name: 'PULSE SMG',
    shortDesc: '16 pulsos rápidos para curvar no ar e varrer rivais das plataformas.',
    ammoLabel: '16 TIROS',
    powerLabel: 'CONTROLE AÉREO',
    maxAmmo: 16,
    chargeCost: 1 / 16,
    cooldown: 0.075,
    recoilImpulse: 1.15,
    fallSaveFactor: 0.08,
    ballisticLockSec: 0,
    enemyKnockback: 5.2,
    enemyPopUp: 2.0,
    enemyStunSec: 0.12,
    pellets: 1,
    spread: 0.018,
    adsFov: 58,
    adsPos: [0, -0.108, -0.46],
    adsSpreadMult: 0.45,
    cameraKick: 0.011,
    color: 0x26d9ff,
    cssColor: '#26d9ff',
    automatic: true,
  },
};

export interface ShotTraceEvent {
  start: [number, number, number];
  end: [number, number, number];
  weapon: WeaponId;
}

export interface FireOutcome {
  fired: boolean;
  traces: ShotTraceEvent[];
  playerHits: PlayerHitResult[];
}

interface ActiveTracer {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ActiveSpark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

const CHARGE_EPS = 0.0005;

/**
 * Ray vs vertical player cylinder/sphere-capsule hit test (generous 0.72m radius for fast mid-air PvP).
 */
function raycastRemotePlayers(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDist: number,
  targets: RemotePlayerTarget[]
): PlayerHitResult | null {
  let best: PlayerHitResult | null = null;
  let bestDist = maxDist;
  const hitRadius = 0.72;
  const halfHeight = 0.98;

  for (const t of targets) {
    // Closest point on ray to target center
    const toTargetX = t.pos.x - origin.x;
    const toTargetY = t.pos.y - origin.y;
    const toTargetZ = t.pos.z - origin.z;

    const proj = toTargetX * dir.x + toTargetY * dir.y + toTargetZ * dir.z;
    if (proj < 0.2 || proj > bestDist) continue;

    // Check horizontal distance & vertical body extent along ray neighborhood
    const px = origin.x + dir.x * proj;
    const py = origin.y + dir.y * proj;
    const pz = origin.z + dir.z * proj;

    const clampedY = THREE.MathUtils.clamp(py, t.pos.y - halfHeight, t.pos.y + halfHeight);
    const dx = px - t.pos.x;
    const dy = py - clampedY;
    const dz = pz - t.pos.z;
    const distSq = dx * dx + dy * dy + dz * dz;

    if (distSq <= hitRadius * hitRadius) {
      bestDist = proj;
      best = {
        targetId: t.id,
        point: new THREE.Vector3(px, py, pz),
        direction: dir.clone(),
        distance: proj,
      };
    }
  }

  return best;
}

export class WeaponSystem {
  public loadout: WeaponId[] = ['revolver', 'pistol'];
  public currentWeapon: WeaponId = 'revolver';
  public mode: GameMode = 'contest';
  public isAiming = false;
  public adsBlend = 0;

  public get isScoped(): boolean {
    return this.isAiming && this.currentWeapon === 'sniper';
  }

  public charge = 1.0;

  public independentAmmo: Record<WeaponId, number> = {
    sniper: WEAPON_SPECS.sniper.maxAmmo,
    revolver: WEAPON_SPECS.revolver.maxAmmo,
    shotgun: WEAPON_SPECS.shotgun.maxAmmo,
    pistol: WEAPON_SPECS.pistol.maxAmmo,
    smg: WEAPON_SPECS.smg.maxAmmo,
  };

  public isTriggerHeld = false;
  private fireCooldownTimer = 0;
  private emptyClickCooldown = 0;
  private reloadLockoutTimer = 0;

  public viewScene = new THREE.Scene();
  public viewCamera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.05, 10);
  private gunPivot = new THREE.Group();
  private weaponMeshes: Record<WeaponId, THREE.Group> = {
    sniper: new THREE.Group(),
    revolver: new THREE.Group(),
    shotgun: new THREE.Group(),
    pistol: new THREE.Group(),
    smg: new THREE.Group(),
  };
  private muzzleFlash!: THREE.Mesh;

  private recoilOffsetZ = 0;
  private recoilPitch = 0;
  private reloadSpin = 0;
  private switchDrop = 0;
  private bobTime = 0;
  private flashTimer = 0;

  private worldScene: THREE.Scene;
  private tracers: ActiveTracer[] = [];
  private sparks: ActiveSpark[] = [];
  private sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);

  private _aimDir = new THREE.Vector3();
  private _rayOrigin = new THREE.Vector3();
  private _pelletDir = new THREE.Vector3();
  private _muzzleWorld = new THREE.Vector3();

  constructor(worldScene: THREE.Scene, initialLoadout?: WeaponId[]) {
    this.worldScene = worldScene;
    if (initialLoadout && initialLoadout.length > 0) {
      this.loadout = initialLoadout.slice(0, 2);
      this.currentWeapon = this.loadout[0];
    }
    this.setupViewmodelScene();
    this.syncVisibleMesh();
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
    this.reset();
  }

  private usesSharedCharge(): boolean {
    // Multiplayer & Contest both enforce "1 battery per ground touch" so Sniper truly sacrifices everything!
    return this.mode === 'contest' || this.mode === 'multiplayer';
  }

  public getAvailableShots(weaponId: WeaponId): number {
    if (!this.usesSharedCharge()) {
      return this.independentAmmo[weaponId];
    }
    const spec = WEAPON_SPECS[weaponId];
    return Math.floor((this.charge + CHARGE_EPS) / spec.chargeCost);
  }

  public setLoadout(weapons: WeaponId[]): void {
    if (weapons.length === 0) return;
    this.loadout = weapons.slice(0, 2);
    if (!this.loadout.includes(this.currentWeapon)) {
      this.currentWeapon = this.loadout[0];
    }
    this.syncVisibleMesh();
  }

  public setAiming(aiming: boolean): void {
    this.isAiming = aiming;
  }

  private syncVisibleMesh(): void {
    for (const id of WEAPON_ORDER) {
      this.weaponMeshes[id].visible = id === this.currentWeapon;
    }
  }

  private setupViewmodelScene(): void {
    const ambient = new THREE.AmbientLight(0xdde8ff, 1.35);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
    keyLight.position.set(2, 4, 3);
    const rimLight = new THREE.DirectionalLight(0x66ddff, 1.0);
    rimLight.position.set(-3, -1, -2);
    this.viewScene.add(ambient, keyLight, rimLight);

    this.gunPivot.position.set(0.32, -0.27, -0.58);
    this.viewScene.add(this.gunPivot);

    // Build all 5 editable Three.js futuristic 3D weapon models from weaponModels.ts
    for (const id of WEAPON_ORDER) {
      this.weaponMeshes[id] = buildWeaponMesh(id);
    }

    const flashGeo = new THREE.OctahedronGeometry(0.11, 0);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xfff0aa });
    this.muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    this.muzzleFlash.position.set(0, 0.04, -0.52);
    this.muzzleFlash.visible = false;

    this.gunPivot.add(
      this.weaponMeshes.sniper,
      this.weaponMeshes.revolver,
      this.weaponMeshes.shotgun,
      this.weaponMeshes.pistol,
      this.weaponMeshes.smg,
      this.muzzleFlash
    );
  }

  public onResize(aspect: number): void {
    this.viewCamera.aspect = aspect;
    this.viewCamera.updateProjectionMatrix();
  }

  public reset(): void {
    this.charge = 1.0;
    for (const id of WEAPON_ORDER) {
      this.independentAmmo[id] = WEAPON_SPECS[id].maxAmmo;
    }
    this.currentWeapon = this.loadout[0];
    this.isAiming = false;
    this.adsBlend = 0;
    this.syncVisibleMesh();
    this.fireCooldownTimer = 0;
    this.reloadLockoutTimer = 0;
    this.isTriggerHeld = false;
    this.recoilOffsetZ = 0;
    this.recoilPitch = 0;
    this.reloadSpin = 0;
    this.clearFX();
  }

  public switchLoadoutSlot(slotIndex?: number): boolean {
    if (this.loadout.length === 0) return false;
    let next: WeaponId;
    if (slotIndex !== undefined) {
      if (slotIndex < 0 || slotIndex >= this.loadout.length) return false;
      next = this.loadout[slotIndex];
    } else {
      if (this.loadout.length < 2) return false;
      const curIdx = this.loadout.indexOf(this.currentWeapon);
      next = this.loadout[(curIdx + 1) % this.loadout.length];
    }

    if (next === this.currentWeapon) return false;
    this.currentWeapon = next;
    this.adsBlend = 0;
    this.syncVisibleMesh();
    this.switchDrop = 0.16;
    this.fireCooldownTimer = Math.min(this.fireCooldownTimer, 0.06);
    return true;
  }

  public tryTouchReload(audio: SynthAudio): boolean {
    if (this.reloadLockoutTimer > 0) return false;

    if (!this.usesSharedCharge()) {
      let needsReload = false;
      for (const id of this.loadout) {
        if (this.independentAmmo[id] < WEAPON_SPECS[id].maxAmmo) {
          needsReload = true;
        }
      }
      if (!needsReload) return false;
      for (const id of WEAPON_ORDER) {
        this.independentAmmo[id] = WEAPON_SPECS[id].maxAmmo;
      }
      this.charge = 1.0;
    } else {
      if (this.charge >= 1.0 - CHARGE_EPS) return false;
      this.charge = 1.0;
      for (const id of WEAPON_ORDER) {
        this.independentAmmo[id] = WEAPON_SPECS[id].maxAmmo;
      }
    }

    this.reloadSpin = Math.PI * 2;
    audio.playReload();
    return true;
  }

  public fireOnce(
    player: PlayerController,
    worldCamera: THREE.PerspectiveCamera,
    blocks: OBBBlock[],
    audio: SynthAudio,
    remoteTargets: RemotePlayerTarget[] = []
  ): FireOutcome {
    const empty: FireOutcome = { fired: false, traces: [], playerHits: [] };
    if (player.freezeControls) return empty;

    const spec = WEAPON_SPECS[this.currentWeapon];
    if (this.fireCooldownTimer > 0) return empty;

    if (this.getAvailableShots(this.currentWeapon) <= 0) {
      if (this.emptyClickCooldown <= 0) {
        audio.playEmpty();
        this.emptyClickCooldown = 0.22;
        this.recoilOffsetZ = 0.025;
      }
      return empty;
    }

    // Sniper ALWAYS drains 100% of ALL weapons across EVERY mode ("desiste de tudo, risco final"!)
    if (spec.drainsAllOnFire) {
      this.charge = 0;
      for (const id of WEAPON_ORDER) {
        this.independentAmmo[id] = 0;
      }
      this.isAiming = false;
      this.adsBlend = 0;
    } else if (!this.usesSharedCharge()) {
      this.independentAmmo[this.currentWeapon] = Math.max(
        0,
        this.independentAmmo[this.currentWeapon] - 1
      );
    } else {
      this.charge = Math.max(0, this.charge - spec.chargeCost);
    }

    this.fireCooldownTimer = spec.cooldown;
    this.reloadLockoutTimer = 0.14;

    const impulseMult = this.mode === 'speed' && !spec.drainsAllOnFire ? 1.35 : 1.0;
    const saveMult = this.mode === 'speed' && !spec.drainsAllOnFire ? 1.4 : 1.0;
    player.getAimDirection(this._aimDir);
    player.applyWeaponRecoil(
      this._aimDir,
      spec.recoilImpulse * impulseMult,
      Math.min(0.96, spec.fallSaveFactor * saveMult),
      spec.ballisticLockSec
    );
    player.kickPitch = Math.min(player.kickPitch + spec.cameraKick, 0.24);

    switch (this.currentWeapon) {
      case 'sniper':
        audio.playSniper();
        this.recoilOffsetZ = 0.3;
        this.recoilPitch = 0.85;
        break;
      case 'revolver':
        audio.playRevolver();
        this.recoilOffsetZ = 0.22;
        this.recoilPitch = 0.62;
        break;
      case 'shotgun':
        audio.playShotgun();
        this.recoilOffsetZ = 0.18;
        this.recoilPitch = 0.36;
        break;
      case 'pistol':
        audio.playPistol();
        this.recoilOffsetZ = 0.085;
        this.recoilPitch = 0.16;
        break;
      case 'smg':
        audio.playSmg();
        this.recoilOffsetZ = 0.065;
        this.recoilPitch = 0.09;
        break;
    }

    this.reloadSpin = 0;
    this.flashTimer = 0.055;
    this.muzzleFlash.visible = true;
    this.muzzleFlash.scale.setScalar(
      this.currentWeapon === 'sniper' ? 1.85 : this.currentWeapon === 'revolver' ? 1.45 : 1.0
    );
    this.muzzleFlash.rotation.z = Math.random() * Math.PI;
    (this.muzzleFlash.material as THREE.MeshBasicMaterial).color.setHex(spec.color);

    player.getEyePosition(this._rayOrigin);
    this._muzzleWorld
      .set(0.24, -0.18, -0.45)
      .applyQuaternion(worldCamera.quaternion)
      .add(this._rayOrigin);

    const traces: ShotTraceEvent[] = [];
    const playerHits: PlayerHitResult[] = [];

    const effectiveSpread = this.isAiming ? spec.spread * spec.adsSpreadMult : spec.spread;

    for (let i = 0; i < spec.pellets; i++) {
      this._pelletDir.copy(this._aimDir);
      if (effectiveSpread > 0) {
        this._pelletDir.x += (Math.random() - 0.5) * effectiveSpread;
        this._pelletDir.y += (Math.random() - 0.5) * effectiveSpread;
        this._pelletDir.z += (Math.random() - 0.5) * effectiveSpread;
        this._pelletDir.normalize();
      }

      const maxDist = 260;
      const blockHit = raycastOBBBlocks(this._rayOrigin, this._pelletDir, maxDist, blocks);
      const maxPlayerDist = blockHit ? blockHit.distance : maxDist;

      const pHit =
        remoteTargets.length > 0
          ? raycastRemotePlayers(this._rayOrigin, this._pelletDir, maxPlayerDist, remoteTargets)
          : null;

      let endPoint: THREE.Vector3;
      if (pHit) {
        endPoint = pHit.point;
        playerHits.push(pHit);
        this.spawnSparks(pHit.point, this._pelletDir.clone().negate(), spec.color, 10);
      } else if (blockHit) {
        endPoint = blockHit.point;
        const sparkCount =
          this.currentWeapon === 'sniper'
            ? 14
            : this.currentWeapon === 'revolver'
              ? 9
              : this.currentWeapon === 'shotgun'
                ? 3
                : 4;
        this.spawnSparks(blockHit.point, blockHit.normal, spec.color, sparkCount);
      } else {
        endPoint = this._rayOrigin.clone().addScaledVector(this._pelletDir, maxDist);
      }

      const tracerLife =
        this.currentWeapon === 'sniper'
          ? 0.36
          : this.currentWeapon === 'revolver'
            ? 0.22
            : this.currentWeapon === 'shotgun'
              ? 0.14
              : 0.095;
      this.spawnTracer(this._muzzleWorld, endPoint, spec.color, tracerLife, this.currentWeapon);

      traces.push({
        start: [this._muzzleWorld.x, this._muzzleWorld.y, this._muzzleWorld.z],
        end: [endPoint.x, endPoint.y, endPoint.z],
        weapon: this.currentWeapon,
      });
    }

    return { fired: true, traces, playerHits };
  }

  /** Renders tracers fired by remote players in Multiplayer */
  public spawnRemoteTracer(
    startArr: [number, number, number],
    endArr: [number, number, number],
    weapon: WeaponId
  ): void {
    const spec = WEAPON_SPECS[weapon] ?? WEAPON_SPECS.pistol;
    const s = new THREE.Vector3(...startArr);
    const e = new THREE.Vector3(...endArr);
    const life = weapon === 'sniper' ? 0.36 : weapon === 'revolver' ? 0.22 : 0.12;
    this.spawnTracer(s, e, spec.color, life, weapon);
  }

  private spawnTracer(
    start: THREE.Vector3,
    end: THREE.Vector3,
    color: number,
    duration: number,
    weapon: WeaponId
  ): void {
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;

    const thickness =
      weapon === 'sniper'
        ? 0.11
        : weapon === 'revolver'
          ? 0.06
          : weapon === 'shotgun'
            ? 0.028
            : 0.034;
    const geo = new THREE.BoxGeometry(thickness, thickness, dist);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.94,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.worldScene.add(mesh);

    this.tracers.push({ mesh, life: duration, maxLife: duration });
  }

  private spawnSparks(point: THREE.Vector3, normal: THREE.Vector3, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(point).addScaledVector(normal, 0.06);

      const vel = normal
        .clone()
        .multiplyScalar(3.5 + Math.random() * 6)
        .add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 7,
            (Math.random() - 0.5) * 7,
            (Math.random() - 0.5) * 7
          )
        );

      this.worldScene.add(mesh);
      this.sparks.push({ mesh, vel, life: 0.24 + Math.random() * 0.16 });
    }
  }

  public update(
    dt: number,
    player: PlayerController,
    worldCamera: THREE.PerspectiveCamera,
    blocks: OBBBlock[],
    audio: SynthAudio,
    remoteTargets: RemotePlayerTarget[],
    onFired: (outcome: FireOutcome) => void
  ): void {
    const clampedDt = Math.min(dt, 0.05);

    if (this.fireCooldownTimer > 0) this.fireCooldownTimer = Math.max(0, this.fireCooldownTimer - clampedDt);
    if (this.emptyClickCooldown > 0) this.emptyClickCooldown = Math.max(0, this.emptyClickCooldown - clampedDt);
    if (this.reloadLockoutTimer > 0) this.reloadLockoutTimer = Math.max(0, this.reloadLockoutTimer - clampedDt);

    const spec = WEAPON_SPECS[this.currentWeapon];
    if (this.isTriggerHeld && spec.automatic && this.fireCooldownTimer <= 0) {
      const outcome = this.fireOnce(player, worldCamera, blocks, audio, remoteTargets);
      if (outcome.fired) {
        onFired(outcome);
      }
    }

    if (this.flashTimer > 0) {
      this.flashTimer -= clampedDt;
      if (this.flashTimer <= 0) {
        this.muzzleFlash.visible = false;
      }
    }

    const targetAds = this.isAiming ? 1 : 0;
    this.adsBlend = THREE.MathUtils.lerp(this.adsBlend, targetAds, 1 - Math.exp(-18 * clampedDt));
    if (Math.abs(this.adsBlend - targetAds) < 0.002) {
      this.adsBlend = targetAds;
    }

    this.gunPivot.visible = !this.isScoped;

    const horizSpeed = Math.hypot(player.vel.x, player.vel.z);
    if (player.isTouchingSurface && horizSpeed > 1.0 && !player.isSliding) {
      this.bobTime += clampedDt * Math.min(14, 5 + horizSpeed * 0.65);
    } else {
      this.bobTime += clampedDt * 2.0;
    }

    this.recoilOffsetZ = THREE.MathUtils.lerp(this.recoilOffsetZ, 0, 1 - Math.exp(-16 * clampedDt));
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, 1 - Math.exp(-14 * clampedDt));
    this.switchDrop = THREE.MathUtils.lerp(this.switchDrop, 0, 1 - Math.exp(-18 * clampedDt));

    if (this.reloadSpin > 0.01) {
      this.reloadSpin = THREE.MathUtils.lerp(this.reloadSpin, 0, 1 - Math.exp(-15 * clampedDt));
    } else {
      this.reloadSpin = 0;
    }

    const bobScale = 1 - this.adsBlend * 0.82;
    const bobX = Math.cos(this.bobTime * 0.5) * 0.012 * bobScale;
    const bobY = Math.abs(Math.sin(this.bobTime)) * 0.014 * bobScale;
    const fallSwayY = THREE.MathUtils.clamp(-player.vel.y * 0.0022, -0.04, 0.04) * bobScale;

    const baseX = THREE.MathUtils.lerp(0.32, spec.adsPos[0], this.adsBlend);
    const baseY = THREE.MathUtils.lerp(-0.27, spec.adsPos[1], this.adsBlend);
    const baseZ = THREE.MathUtils.lerp(-0.58, spec.adsPos[2], this.adsBlend);

    this.gunPivot.position.set(
      baseX + bobX,
      baseY - bobY + fallSwayY - this.switchDrop,
      baseZ + this.recoilOffsetZ * (1 - this.adsBlend * 0.3)
    );
    this.gunPivot.rotation.set(
      this.recoilPitch * (1 - this.adsBlend * 0.35) - this.reloadSpin,
      0,
      -player.cameraRoll * (0.6 - this.adsBlend * 0.4)
    );

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= clampedDt;
      if (t.life <= 0) {
        this.worldScene.remove(t.mesh);
        t.mesh.geometry.dispose();
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        const alpha = t.life / t.maxLife;
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
        t.mesh.scale.set(alpha, alpha, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= clampedDt;
      if (s.life <= 0) {
        this.worldScene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
      } else {
        s.vel.y -= 9.0 * clampedDt;
        s.mesh.position.addScaledVector(s.vel, clampedDt);
        s.mesh.rotation.x += 10 * clampedDt;
        s.mesh.rotation.y += 12 * clampedDt;
        const sc = Math.max(0.01, s.life * 3.0);
        s.mesh.scale.setScalar(sc);
      }
    }
  }

  public clearFX(): void {
    for (const t of this.tracers) {
      this.worldScene.remove(t.mesh);
      t.mesh.geometry.dispose();
      (t.mesh.material as THREE.Material).dispose();
    }
    this.tracers = [];

    for (const s of this.sparks) {
      this.worldScene.remove(s.mesh);
      (s.mesh.material as THREE.Material).dispose();
    }
    this.sparks = [];
  }
}
