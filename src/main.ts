import * as THREE from 'three';
import { SynthAudio } from './audio';
import { LEVELS } from './levels';
import { createOBBBlocks, updateOBBBlocksMotion } from './physics';
import { PlayerController } from './player';
import { BlockKind, GameMode, LevelDef, OBBBlock, ThemeMode, WeaponId } from './types';
import { WEAPON_ORDER, WEAPON_SPECS, WeaponSystem } from './weapons';

const PB_STORAGE_PREFIX = 'void_recoil_pb_v3_';
const THEME_STORAGE_KEY = 'void_recoil_theme';
const LOADOUT_STORAGE_KEY = 'void_recoil_loadout';
const MODE_STORAGE_KEY = 'void_recoil_mode';

const WEAPON_UI_META: Record<WeaponId, { code: string; power: number; svg: string }> = {
  revolver: {
    code: 'REV',
    power: 4,
    svg: `<svg viewBox="0 0 160 64" aria-hidden="true">
      <!-- Magnum barrel + top rib -->
      <polygon class="gun-body" points="72,14 150,14 150,27 142,30 72,30" />
      <!-- Front sight -->
      <polygon fill="#ff3355" points="141,8 148,8 148,14 141,14" />
      <!-- Barrel glowing energy core -->
      <rect x="82" y="20" width="58" height="4.5" rx="1" fill="#ff3355" />
      <!-- Frame & trigger guard -->
      <polygon class="gun-body" points="34,16 74,16 74,36 52,36 44,58 24,58 34,33 28,24" />
      <path d="M50,35 L66,35 L63,45 L48,45 Z" fill="none" stroke="currentColor" stroke-width="2.5" opacity="0.55" />
      <!-- Hammer -->
      <polygon class="gun-body" points="28,11 37,16 32,21 24,15" />
      <!-- 6-shot revolving cylinder -->
      <rect x="46" y="15" width="25" height="18" rx="3" fill="#ff3355" />
      <rect x="50" y="18" width="7" height="4" rx="1" class="gun-body" />
      <rect x="60" y="18" width="7" height="4" rx="1" class="gun-body" />
      <rect x="50" y="25" width="7" height="4" rx="1" class="gun-body" />
      <rect x="60" y="25" width="7" height="4" rx="1" class="gun-body" />
    </svg>`,
  },
  shotgun: {
    code: 'SHG',
    power: 3,
    svg: `<svg viewBox="0 0 160 64" aria-hidden="true">
      <!-- Twin long barrels -->
      <rect x="68" y="14" width="86" height="6.5" rx="1" class="gun-body" />
      <rect x="68" y="22" width="82" height="5.5" rx="1" class="gun-body" />
      <!-- Receiver & stock grip -->
      <polygon class="gun-body" points="28,14 72,14 72,33 44,33 31,58 12,58 25,31" />
      <!-- Orange pump forend -->
      <polygon fill="#ff8c24" points="80,28 126,28 121,38 76,38" />
      <!-- Glowing chamber core -->
      <rect x="40" y="20" width="24" height="5" rx="1" fill="#ff8c24" />
    </svg>`,
  },
  pistol: {
    code: 'PST',
    power: 3,
    svg: `<svg viewBox="0 0 160 64" aria-hidden="true">
      <!-- Compact tactical slide -->
      <polygon class="gun-body" points="40,14 128,14 128,29 40,29" />
      <!-- Sights & glowing green slide stripe -->
      <rect x="44" y="9" width="7" height="5" fill="#39e58c" />
      <rect x="118" y="10" width="6" height="4" fill="#39e58c" />
      <rect x="54" y="20" width="62" height="4.5" rx="1" fill="#39e58c" />
      <!-- Lower frame & grip -->
      <polygon class="gun-body" points="40,29 116,29 113,35 66,35 55,58 35,58 45,34" />
      <path d="M64,34 L82,34 L79,44 L61,44 Z" fill="none" stroke="currentColor" stroke-width="2.5" opacity="0.55" />
    </svg>`,
  },
  smg: {
    code: 'SMG',
    power: 2,
    svg: `<svg viewBox="0 0 160 64" aria-hidden="true">
      <!-- Upper receiver + barrel -->
      <polygon class="gun-body" points="28,15 128,15 128,32 28,32" />
      <rect x="128" y="19" width="22" height="7" rx="1" class="gun-body" />
      <!-- Top rail -->
      <rect x="36" y="10" width="78" height="4" rx="1" class="gun-body" />
      <!-- Glowing cyan plasma core -->
      <rect x="42" y="21" width="74" height="4.5" rx="1" fill="#26d9ff" />
      <!-- Rear pistol grip -->
      <polygon class="gun-body" points="34,32 52,32 43,57 26,57" />
      <!-- Forward angled glowing cyan magazine -->
      <polygon fill="#26d9ff" points="86,32 101,32 111,58 96,58" />
    </svg>`,
  },
};

class ShotParkourGame {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;

  private audio = new SynthAudio();
  private player = new PlayerController();
  private weapons: WeaponSystem;

  private theme: ThemeMode = 'dark';
  private gameMode: GameMode = 'contest';
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private starPoints!: THREE.Points;
  private shardMat!: THREE.MeshStandardMaterial;
  private voidGrid!: THREE.GridHelper;

  private currentLevelIndex = 0;
  private currentLevel: LevelDef = LEVELS[0];
  private obbBlocks: OBBBlock[] = [];
  private blockMeshes: THREE.Mesh[] = [];
  private levelGroup = new THREE.Group();
  private voidDecorGroup = new THREE.Group();
  private goalPortalGroup = new THREE.Group();

  private isPlaying = false;
  private isVictory = false;
  /** Deterministic stage clock for moving platforms (resets to 0 on restartRun) */
  private stageTime = 0;
  /** Speedrun timer (starts on player's first move/shot) */
  private runTimer = 0;
  private reloadPopTimer = 0;
  private flashAlpha = 0;
  private lastTime = performance.now();

  // HUD & Menu Elements
  private elMenu = document.getElementById('menu-overlay')!;
  private elVictory = document.getElementById('victory-overlay')!;
  private elWeaponSelect = document.getElementById('weapon-select')!;
  private elLevelSelect = document.getElementById('level-select')!;
  private elBtnTheme = document.getElementById('btn-theme')!;
  private elLevelName = document.getElementById('level-name')!;
  private elTimer = document.getElementById('timer-display')!;
  private elPb = document.getElementById('pb-display')!;
  private elSpeed = document.getElementById('speed-value')!;
  private elWeaponTabs = document.getElementById('weapon-tabs')!;
  private elAmmoPips = document.getElementById('ammo-pips')!;
  private elAmmoText = document.getElementById('ammo-text')!;
  private elSurfaceInd = document.getElementById('surface-indicator')!;
  private elContactLed = document.getElementById('contact-led')!;
  private elReloadRing = document.getElementById('reload-ring')!;
  private elScreenFlash = document.getElementById('screen-flash')!;
  private speedCanvas = document.getElementById('speed-lines') as HTMLCanvasElement;
  private speedCtx = this.speedCanvas.getContext('2d')!;

  constructor() {
    this.container = document.getElementById('app')!;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.autoClear = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(80, window.innerWidth / window.innerHeight, 0.1, 1100);
    this.camera.rotation.order = 'YXZ';

    const savedLoadout = this.loadSavedLoadout();
    this.weapons = new WeaponSystem(this.scene, savedLoadout);

    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (savedTheme === 'light' || savedTheme === 'dark') {
      this.theme = savedTheme;
    }

    const savedMode = localStorage.getItem(MODE_STORAGE_KEY);
    if (savedMode === 'speed' || savedMode === 'contest') {
      this.gameMode = savedMode;
    }
    this.weapons.setMode(this.gameMode);
    this.player.mode = this.gameMode;

    this.setupEnvironment();
    this.applyTheme(this.theme, false);
    this.setupUI();
    this.setupInputs();
    this.onResize();

    this.loadLevel(0);
    requestAnimationFrame(this.animate);
  }

  private loadSavedLoadout(): WeaponId[] {
    try {
      const raw = localStorage.getItem(LOADOUT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WeaponId[];
        const valid = parsed.filter((w) => WEAPON_ORDER.includes(w));
        if (valid.length >= 1 && valid.length <= 2) {
          return valid;
        }
      }
    } catch {
      // ignore corrupted storage
    }
    return ['revolver', 'pistol'];
  }

  private saveLoadout(): void {
    localStorage.setItem(LOADOUT_STORAGE_KEY, JSON.stringify(this.weapons.loadout));
  }

  private setupEnvironment(): void {
    this.scene.background = new THREE.Color(0x060812);
    this.scene.fog = new THREE.FogExp2(0x060812, 0.0021);

    this.hemiLight = new THREE.HemisphereLight(0x8cb4ff, 0x1a1033, 1.15);
    this.sunLight = new THREE.DirectionalLight(0xffffff, 1.65);
    this.sunLight.position.set(65, 130, 45);

    this.rimLight = new THREE.DirectionalLight(0xff7b29, 0.75);
    this.rimLight.position.set(-80, -40, -140);

    this.scene.add(this.hemiLight, this.sunLight, this.rimLight);
    this.scene.add(this.levelGroup);
    this.scene.add(this.voidDecorGroup);

    // Expansive void starfield
    const starCount = 1400;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 220 + Math.random() * 440;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 180;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xaad2ff,
      size: 1.3,
      transparent: true,
      opacity: 0.75,
    });
    this.starPoints = new THREE.Points(starGeo, starMat);
    this.voidDecorGroup.add(this.starPoints);

    // Distant colossal geometric monoliths floating in the deep void for parallax
    const shardGeo = new THREE.OctahedronGeometry(1, 0);
    this.shardMat = new THREE.MeshStandardMaterial({
      color: 0x151e38,
      flatShading: true,
      roughness: 0.6,
    });
    for (let i = 0; i < 56; i++) {
      const mesh = new THREE.Mesh(shardGeo, this.shardMat);
      const side = i % 2 === 0 ? 1 : -1;
      mesh.position.set(
        side * (65 + Math.random() * 180),
        -45 + Math.random() * 150,
        40 - Math.random() * 540
      );
      mesh.scale.set(4 + Math.random() * 10, 6 + Math.random() * 18, 4 + Math.random() * 10);
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.voidDecorGroup.add(mesh);
    }

    this.rebuildVoidGrid();
  }

  private rebuildVoidGrid(): void {
    const oldY = this.voidGrid ? this.voidGrid.position.y : -42;
    if (this.voidGrid) {
      this.scene.remove(this.voidGrid);
      this.voidGrid.geometry.dispose();
    }
    if (this.theme === 'light') {
      this.voidGrid = new THREE.GridHelper(1100, 68, 0x93b4e8, 0xc8daf7);
    } else {
      this.voidGrid = new THREE.GridHelper(1100, 68, 0x26386e, 0x121a36);
    }
    this.voidGrid.position.set(0, oldY, -210);
    this.scene.add(this.voidGrid);
  }

  public toggleTheme(): void {
    const next: ThemeMode = this.theme === 'dark' ? 'light' : 'dark';
    this.applyTheme(next, true);
  }

  private applyTheme(mode: ThemeMode, rebuildBlocks: boolean): void {
    this.theme = mode;
    localStorage.setItem(THEME_STORAGE_KEY, mode);
    document.body.classList.toggle('light-mode', mode === 'light');

    if (mode === 'light') {
      this.elBtnTheme.textContent = '🌙';

      this.scene.background = new THREE.Color(0xeaf2ff);
      this.scene.fog = new THREE.FogExp2(0xeaf2ff, 0.0017);
      this.hemiLight.color.setHex(0xffffff);
      this.hemiLight.groundColor.setHex(0xb3c7e6);
      this.hemiLight.intensity = 1.5;
      this.sunLight.intensity = 1.85;
      this.rimLight.color.setHex(0x60a5fa);
      this.rimLight.intensity = 0.65;

      const sMat = this.starPoints.material as THREE.PointsMaterial;
      sMat.color.setHex(0x6488c4);
      sMat.opacity = 0.35;
      this.shardMat.color.setHex(0xcbe0ff);
    } else {
      this.elBtnTheme.textContent = '☀';

      this.scene.background = new THREE.Color(0x060812);
      this.scene.fog = new THREE.FogExp2(0x060812, 0.0021);
      this.hemiLight.color.setHex(0x8cb4ff);
      this.hemiLight.groundColor.setHex(0x1a1033);
      this.hemiLight.intensity = 1.15;
      this.sunLight.intensity = 1.65;
      this.rimLight.color.setHex(0xff7b29);
      this.rimLight.intensity = 0.75;

      const sMat = this.starPoints.material as THREE.PointsMaterial;
      sMat.color.setHex(0xaad2ff);
      sMat.opacity = 0.75;
      this.shardMat.color.setHex(0x151e38);
    }

    this.rebuildVoidGrid();
    if (rebuildBlocks && this.obbBlocks.length > 0) {
      this.buildLevelMeshes();
    }
  }

  private getPB(levelId: string): number | null {
    const raw = localStorage.getItem(`${PB_STORAGE_PREFIX}${this.gameMode}_${levelId}`);
    if (!raw) return null;
    const val = parseFloat(raw);
    return Number.isFinite(val) ? val : null;
  }

  private savePB(levelId: string, time: number): boolean {
    const current = this.getPB(levelId);
    if (current === null || time < current) {
      localStorage.setItem(`${PB_STORAGE_PREFIX}${this.gameMode}_${levelId}`, time.toFixed(3));
      return true;
    }
    return false;
  }

  private setGameMode(mode: GameMode): void {
    this.gameMode = mode;
    localStorage.setItem(MODE_STORAGE_KEY, mode);
    this.weapons.setMode(mode);
    this.player.mode = mode;
    this.syncModeButtons();
    this.renderLevelCards();
    this.updateLevelBadge();
    this.updatePBDisplay();
    this.restartRun();
  }

  private syncModeButtons(): void {
    const btns = document.querySelectorAll<HTMLButtonElement>('.mode-btn');
    btns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === this.gameMode);
    });
  }

  private updateLevelBadge(): void {
    const tag = this.gameMode === 'speed' ? 'SPD' : 'CNT';
    this.elLevelName.textContent = `${this.currentLevel.code} // ${this.currentLevel.name} · ${tag}`;
  }

  private renderWeaponCards(): void {
    this.elWeaponSelect.innerHTML = '';
    const loadout = this.weapons.loadout;

    for (const id of WEAPON_ORDER) {
      const spec = WEAPON_SPECS[id];
      const meta = WEAPON_UI_META[id];
      const slotIdx = loadout.indexOf(id);
      const isEquipped = slotIdx !== -1;

      const card = document.createElement('div');
      card.className = 'weapon-card' + (isEquipped ? ' equipped' : '');
      if (isEquipped) {
        card.style.borderColor = spec.cssColor;
        card.style.background = `${spec.cssColor}14`;
      }

      let barsHtml = '';
      for (let b = 0; b < 4; b++) {
        const activeStyle = b < meta.power ? `style="background:${spec.cssColor}"` : '';
        barsHtml += `<span class="w-power-seg" ${activeStyle}></span>`;
      }

      const slotLabel = isEquipped ? `SLOT ${slotIdx + 1}` : 'OFF';

      card.innerHTML = `
        <div class="w-card-head">
          <span class="w-card-name" style="color:${spec.cssColor}">${spec.name}</span>
          <span class="w-slot-tag" style="${isEquipped ? `background:${spec.cssColor}` : ''}">${slotLabel}</span>
        </div>
        <div class="w-art">${meta.svg}</div>
        <div class="w-card-meta">
          <div class="w-power-bars">${barsHtml}</div>
          <span class="w-ammo-count">×${spec.maxAmmo}</span>
        </div>
      `;

      card.addEventListener('click', () => {
        this.toggleWeaponInLoadout(id);
      });

      this.elWeaponSelect.appendChild(card);
    }
  }

  private toggleWeaponInLoadout(clicked: WeaponId): void {
    const current = [...this.weapons.loadout];
    const idx = current.indexOf(clicked);

    if (idx !== -1) {
      if (current.length > 1) {
        current.splice(idx, 1);
      }
    } else {
      if (current.length < 2) {
        current.push(clicked);
      } else {
        current.shift();
        current.push(clicked);
      }
    }

    this.weapons.setLoadout(current);
    this.weapons.reset();
    this.saveLoadout();
    this.renderWeaponCards();
    this.updateWeaponHUD();
  }

  private renderLevelCards(): void {
    this.elLevelSelect.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const pb = this.getPB(lvl.id);
      const hasMoving = lvl.blocks.some((b) => b.motion);
      const card = document.createElement('div');
      card.className = 'level-card' + (idx === this.currentLevelIndex ? ' selected' : '');
      card.innerHTML = `
        <div class="lvl-top">
          <span class="lvl-num">${lvl.code}</span>
          ${hasMoving ? '<span class="lvl-mov-dot" title="Plataformas móveis"></span>' : ''}
        </div>
        <div class="lvl-name">${lvl.name}</div>
        <div class="lvl-pb ${pb !== null ? 'has-pb' : ''}">${pb !== null ? `PB ${pb.toFixed(2)}s` : `S < ${lvl.medals.gold.toFixed(1)}s`}</div>
      `;
      card.addEventListener('click', () => {
        this.loadLevel(idx);
        this.renderLevelCards();
      });
      this.elLevelSelect.appendChild(card);
    });
  }

  private setupUI(): void {
    this.syncModeButtons();
    this.renderWeaponCards();
    this.renderLevelCards();

    document.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.mode as GameMode;
        if (m === 'speed' || m === 'contest') {
          this.setGameMode(m);
        }
      });
    });

    this.elBtnTheme.addEventListener('click', () => {
      this.toggleTheme();
    });

    document.getElementById('btn-play')!.addEventListener('click', () => {
      this.lockPointerAndStart();
    });

    document.getElementById('btn-retry')!.addEventListener('click', () => {
      this.restartRun();
      this.lockPointerAndStart();
    });

    document.getElementById('btn-next')!.addEventListener('click', () => {
      const nextIdx = (this.currentLevelIndex + 1) % LEVELS.length;
      this.loadLevel(nextIdx);
      this.lockPointerAndStart();
    });
  }

  private lockPointerAndStart(): void {
    this.audio.unlock();
    this.elVictory.classList.remove('visible');
    this.elMenu.classList.remove('visible');
    this.isVictory = false;
    this.isPlaying = true;
    void this.renderer.domElement.requestPointerLock?.();
  }

  private setupInputs(): void {
    window.addEventListener('resize', () => this.onResize());

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.renderer.domElement;
      if (!locked && !this.isVictory) {
        this.isPlaying = false;
        this.weapons.isTriggerHeld = false;
        this.renderWeaponCards();
        this.renderLevelCards();
        this.elMenu.classList.add('visible');
      } else if (locked) {
        this.elMenu.classList.remove('visible');
        this.elVictory.classList.remove('visible');
        this.isPlaying = true;
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isPlaying || this.isVictory) return;
      if (document.pointerLockElement !== this.renderer.domElement) return;
      this.player.addMouseLook(e.movementX, e.movementY);
    });

    window.addEventListener('mousedown', (e) => {
      if (this.isVictory) return;

      if (!this.isPlaying) {
        if (!this.elMenu.classList.contains('visible')) {
          this.lockPointerAndStart();
        }
        return;
      }

      if (e.button === 0) {
        this.weapons.isTriggerHeld = true;
        if (this.weapons.fireOnce(this.player, this.camera, this.obbBlocks, this.audio)) {
          this.updateWeaponHUD();
        }
      } else if (e.button === 2) {
        if (this.weapons.switchLoadoutSlot()) {
          this.updateWeaponHUD();
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.weapons.isTriggerHeld = false;
      }
    });

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('wheel', (e) => {
      if (!this.isPlaying || this.isVictory) return;
      if (Math.abs(e.deltaY) > 0) {
        if (this.weapons.switchLoadoutSlot()) {
          this.updateWeaponHUD();
        }
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyT') {
        this.toggleTheme();
        return;
      }

      if (e.code === 'KeyR') {
        this.restartRun();
        if (!this.isPlaying) {
          this.lockPointerAndStart();
        }
        return;
      }

      if (this.isVictory && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        const nextIdx = (this.currentLevelIndex + 1) % LEVELS.length;
        this.loadLevel(nextIdx);
        this.lockPointerAndStart();
        return;
      }

      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.player.keys.forward = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.player.keys.backward = true;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.player.keys.left = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.player.keys.right = true;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
        case 'KeyC':
          this.player.keys.slide = true;
          break;
        case 'Space':
          e.preventDefault();
          if (this.isPlaying && !this.isVictory) {
            this.player.queueJump();
          }
          break;
        case 'Digit1':
          if (this.weapons.switchLoadoutSlot(0)) this.updateWeaponHUD();
          break;
        case 'Digit2':
          if (this.weapons.switchLoadoutSlot(1)) this.updateWeaponHUD();
          break;
        case 'KeyQ':
          if (this.weapons.switchLoadoutSlot()) this.updateWeaponHUD();
          break;
      }
    });

    window.addEventListener('keyup', (e) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.player.keys.forward = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.player.keys.backward = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.player.keys.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.player.keys.right = false;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
        case 'KeyC':
          this.player.keys.slide = false;
          break;
      }
    });
  }

  private getBlockPalette(kind: BlockKind, isMoving: boolean): { fill: number; edge: number } {
    if (isMoving || kind === 'moving') {
      return this.theme === 'light'
        ? { fill: 0xfdf2f8, edge: 0xdb2777 }
        : { fill: 0x2f163b, edge: 0xf472b6 };
    }

    if (this.theme === 'light') {
      switch (kind) {
        case 'start':
          return { fill: 0xecfdf5, edge: 0x059669 };
        case 'angled':
          return { fill: 0xfff7ed, edge: 0xea580c };
        case 'wall':
          return { fill: 0xe0f2fe, edge: 0x0284c7 };
        case 'goal':
          return { fill: 0xfef9c3, edge: 0xd97706 };
        case 'normal':
        default:
          return { fill: 0xf8fafc, edge: 0x2563eb };
      }
    }

    switch (kind) {
      case 'start':
        return { fill: 0x1e2c4f, edge: 0x39e58c };
      case 'angled':
        return { fill: 0x2b1d3d, edge: 0xff8c24 };
      case 'wall':
        return { fill: 0x1c2847, edge: 0x26d9ff };
      case 'goal':
        return { fill: 0x2b2416, edge: 0xffd54a };
      case 'normal':
      default:
        return { fill: 0x1a2238, edge: 0x6f95ff };
    }
  }

  private buildLevelMeshes(): void {
    while (this.levelGroup.children.length > 0) {
      const child = this.levelGroup.children[0];
      this.levelGroup.remove(child);
    }
    this.blockMeshes = [];

    const railColor = this.theme === 'light' ? 0xdb2777 : 0xf472b6;
    const nodeGeo = new THREE.OctahedronGeometry(0.48, 0);
    const nodeMat = new THREE.MeshBasicMaterial({
      color: railColor,
      transparent: true,
      opacity: 0.75,
    });

    for (const block of this.obbBlocks) {
      const hasMotion = Boolean(block.motion);
      const palette = this.getBlockPalette(block.kind, hasMotion);
      const geo = new THREE.BoxGeometry(block.size.x, block.size.y, block.size.z);
      const mat = new THREE.MeshStandardMaterial({
        color: palette.fill,
        flatShading: true,
        roughness: this.theme === 'light' ? 0.62 : 0.5,
        metalness: this.theme === 'light' ? 0.08 : 0.2,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(block.pos);
      mesh.quaternion.copy(block.quat);

      const edgesGeo = new THREE.EdgesGeometry(geo);
      const edgesMat = new THREE.LineBasicMaterial({ color: palette.edge });
      mesh.add(new THREE.LineSegments(edgesGeo, edgesMat));

      const trimGeo = new THREE.BoxGeometry(
        Math.max(0.2, block.size.x * 0.84),
        block.size.y + 0.03,
        Math.max(0.2, block.size.z * 0.84)
      );
      const trimEdges = new THREE.EdgesGeometry(trimGeo);
      const trimMat = new THREE.LineBasicMaterial({
        color: palette.edge,
        transparent: true,
        opacity: this.theme === 'light' ? 0.38 : 0.28,
      });
      mesh.add(new THREE.LineSegments(trimEdges, trimMat));

      // Extra glowing thruster core on moving platforms so they stand out at 120m+
      if (hasMotion) {
        const coreBand = new THREE.Mesh(
          new THREE.BoxGeometry(
            block.size.x * 0.35,
            Math.min(0.45, block.size.y * 0.4),
            block.size.z * 0.35
          ),
          new THREE.MeshBasicMaterial({ color: palette.edge })
        );
        coreBand.position.y = -block.halfSize.y * 0.3;
        mesh.add(coreBand);
      }

      this.levelGroup.add(mesh);
      this.blockMeshes.push(mesh);

      // Draw 3D laser trajectory rail & endpoint markers for linearly moving blocks!
      if (block.motion?.offset) {
        const off = new THREE.Vector3(...block.motion.offset);
        const pA = block.basePos.clone().sub(off);
        const pB = block.basePos.clone().add(off);

        const lineGeo = new THREE.BufferGeometry().setFromPoints([pA, pB]);
        const lineMat = new THREE.LineBasicMaterial({
          color: railColor,
          transparent: true,
          opacity: this.theme === 'light' ? 0.55 : 0.45,
        });
        this.levelGroup.add(new THREE.Line(lineGeo, lineMat));

        const markerA = new THREE.Mesh(nodeGeo, nodeMat);
        markerA.position.copy(pA);
        const markerB = new THREE.Mesh(nodeGeo, nodeMat);
        markerB.position.copy(pB);
        this.levelGroup.add(markerA, markerB);
      }
    }

    // Rotating low-poly Goal Portal + tall 160m beacon beam visible from 500m away!
    this.goalPortalGroup = new THREE.Group();
    this.goalPortalGroup.position.set(...this.currentLevel.goalPos);

    const ringColor = this.theme === 'light' ? 0xf59e0b : 0xffd54a;
    const innerColor = this.theme === 'light' ? 0x0284c7 : 0x26d9ff;
    const coreColor = this.theme === 'light' ? 0xff5722 : 0xffffff;

    const ringGeo = new THREE.TorusGeometry(this.currentLevel.goalRadius * 0.85, 0.3, 6, 12);
    const ringMesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: ringColor }));

    const innerRingGeo = new THREE.TorusGeometry(this.currentLevel.goalRadius * 0.56, 0.14, 5, 8);
    const innerRing = new THREE.Mesh(innerRingGeo, new THREE.MeshBasicMaterial({ color: innerColor }));

    const coreGeo = new THREE.OctahedronGeometry(1.15, 0);
    const coreMesh = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: coreColor }));

    const beamGeo = new THREE.CylinderGeometry(0.5, 2.2, 160, 6, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: this.theme === 'light' ? 0.2 : 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.y = 75;

    this.goalPortalGroup.add(ringMesh, innerRing, coreMesh, beamMesh);
    this.levelGroup.add(this.goalPortalGroup);
  }

  private syncBlockMeshes(): void {
    for (let i = 0; i < this.obbBlocks.length; i++) {
      const b = this.obbBlocks[i];
      if (!b.motion) continue;
      const m = this.blockMeshes[i];
      if (m) {
        m.position.copy(b.pos);
        m.quaternion.copy(b.quat);
      }
    }
  }

  public loadLevel(index: number): void {
    this.currentLevelIndex = index;
    this.currentLevel = LEVELS[index];
    this.obbBlocks = createOBBBlocks(this.currentLevel.blocks);

    this.buildLevelMeshes();
    this.voidGrid.position.y = this.currentLevel.voidY - 14;

    this.updateLevelBadge();
    this.updatePBDisplay();
    this.restartRun();
  }

  private updatePBDisplay(): void {
    const pb = this.getPB(this.currentLevel.id);
    this.elPb.textContent =
      pb !== null ? `PB ${pb.toFixed(3)}` : `S < ${this.currentLevel.medals.gold.toFixed(1)}`;
  }

  public restartRun(): void {
    this.isVictory = false;
    this.elVictory.classList.remove('visible');
    this.stageTime = 0;
    this.runTimer = 0;
    updateOBBBlocksMotion(this.obbBlocks, 0);
    this.syncBlockMeshes();
    this.player.reset(this.currentLevel.spawnPos, this.currentLevel.spawnYawDeg);
    this.weapons.reset();
    this.syncCamera(0.016);
    this.updateWeaponHUD();
    this.elTimer.textContent = '00.000';
  }

  private triggerReloadVisual(): void {
    this.reloadPopTimer = 0.34;
    this.elReloadRing.classList.remove('pulse');
    void this.elReloadRing.offsetWidth;
    this.elReloadRing.classList.add('pulse');
    this.flashAlpha = 0.45;
    this.elScreenFlash.style.opacity = String(this.flashAlpha);
    this.updateWeaponHUD();
  }

  private updateWeaponHUD(): void {
    const active = this.weapons.currentWeapon;
    const spec = WEAPON_SPECS[active];
    const currentAmmo = this.weapons.getAvailableShots(active);

    this.elWeaponTabs.innerHTML = '';
    this.weapons.loadout.forEach((wId, idx) => {
      const wSpec = WEAPON_SPECS[wId];
      const shots = this.weapons.getAvailableShots(wId);
      const tab = document.createElement('div');
      tab.className = `w-tab ${wId}` + (wId === active ? ' active' : '');
      tab.textContent = `[${idx + 1}] ${wSpec.name} · ${shots}`;
      this.elWeaponTabs.appendChild(tab);
    });

    this.elAmmoText.textContent = String(currentAmmo);
    this.elAmmoPips.innerHTML = '';
    for (let i = 0; i < spec.maxAmmo; i++) {
      const pip = document.createElement('div');
      pip.className = `ammo-pip ${active}` + (i < currentAmmo ? ' filled' : '');
      this.elAmmoPips.appendChild(pip);
    }
  }

  private completeLevel(): void {
    this.isVictory = true;
    this.isPlaying = false;
    this.weapons.isTriggerHeld = false;
    this.audio.playVictory();
    this.audio.updateWind(0);
    document.exitPointerLock?.();

    const finalTime = Math.max(0.001, this.runTimer);
    const isNewPB = this.savePB(this.currentLevel.id, finalTime);
    this.updatePBDisplay();

    const medals = this.currentLevel.medals;
    const elMedal = document.getElementById('vic-medal')!;
    elMedal.className = 'medal';
    if (finalTime <= medals.gold) {
      elMedal.textContent = 'S';
      elMedal.classList.add('gold');
    } else if (finalTime <= medals.silver) {
      elMedal.textContent = 'A';
      elMedal.classList.add('silver');
    } else if (finalTime <= medals.bronze) {
      elMedal.textContent = 'B';
      elMedal.classList.add('bronze');
    } else {
      elMedal.textContent = 'C';
      elMedal.classList.add('clear');
    }

    const modeTag = this.gameMode === 'speed' ? 'SPD' : 'CNT';
    document.getElementById('vic-title')!.textContent = `${this.currentLevel.code} // ${this.currentLevel.name} · ${modeTag}`;
    document.getElementById('vic-time')!.textContent = `${finalTime.toFixed(3)}s`;
    document.getElementById('vic-pb-note')!.textContent = isNewPB
      ? 'NEW PB'
      : `PB ${(this.getPB(this.currentLevel.id) ?? finalTime).toFixed(3)}s`;

    const isLast = this.currentLevelIndex === LEVELS.length - 1;
    document.getElementById('btn-next')!.innerHTML = isLast
      ? '<kbd>SPACE</kbd> 01'
      : '<kbd>SPACE</kbd> →';

    this.elVictory.classList.add('visible');
  }

  private syncCamera(dt: number): void {
    this.player.getEyePosition(this.camera.position);
    this.camera.rotation.y = this.player.yaw;
    this.camera.rotation.x = THREE.MathUtils.clamp(
      this.player.pitch + this.player.kickPitch,
      -Math.PI * 0.495,
      Math.PI * 0.495
    );
    this.camera.rotation.z = this.player.cameraRoll;

    const speed = this.player.vel.length();
    const targetFov = THREE.MathUtils.clamp(80 + Math.max(0, speed - 10) * 0.82, 80, 112);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-10 * dt));
    this.camera.updateProjectionMatrix();
  }

  private drawSpeedLines(speed: number, timeSec: number): void {
    const w = this.speedCanvas.width;
    const h = this.speedCanvas.height;
    this.speedCtx.clearRect(0, 0, w, h);

    const intensity = THREE.MathUtils.clamp((speed - 15) / 24, 0, 1);
    if (intensity <= 0.02) return;

    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(cx, cy);
    const lineCount = Math.floor(18 + intensity * 30);

    this.speedCtx.save();
    const alpha = (intensity * (this.theme === 'light' ? 0.25 : 0.32)).toFixed(3);
    this.speedCtx.strokeStyle =
      this.theme === 'light'
        ? `rgba(15, 38, 84, ${alpha})`
        : `rgba(200, 240, 255, ${alpha})`;
    this.speedCtx.lineWidth = 1.6;

    for (let i = 0; i < lineCount; i++) {
      const seed = i * 137.5 + Math.floor(timeSec * 22) * 19.1;
      const angle = (seed % 360) * (Math.PI / 180);
      const inner = maxR * (0.42 + ((seed * 7) % 25) / 100 - intensity * 0.1);
      const outer = maxR * (0.8 + ((seed * 13) % 25) / 100);

      this.speedCtx.beginPath();
      this.speedCtx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      this.speedCtx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      this.speedCtx.stroke();
    }
    this.speedCtx.restore();
  }

  private onResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.weapons.onResize(w / h);
    this.renderer.setSize(w, h);
    this.speedCanvas.width = w;
    this.speedCanvas.height = h;
  }

  private animate = (now: number): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.goalPortalGroup.children.length >= 3) {
      this.goalPortalGroup.children[0].rotation.z += dt * 1.4;
      this.goalPortalGroup.children[0].rotation.y += dt * 0.7;
      this.goalPortalGroup.children[1].rotation.z -= dt * 2.2;
      this.goalPortalGroup.children[1].rotation.x += dt * 1.1;
      this.goalPortalGroup.children[2].rotation.y += dt * 2.5;
      this.goalPortalGroup.children[2].position.y = Math.sin(now * 0.004) * 0.35;
    }

    if (this.isPlaying && !this.isVictory) {
      const startStageTime = this.stageTime;
      this.stageTime += dt;

      this.player.update(
        dt,
        this.obbBlocks,
        {
          onJump: (isWallJump) => {
            this.audio.playJump(isWallJump);
          },
          onSurfaceTouch: () => {
            if (this.weapons.tryTouchReload(this.audio)) {
              this.triggerReloadVisual();
            }
          },
          onSlideBoost: () => {
            this.audio.playSlide();
          },
        },
        startStageTime
      );

      this.syncBlockMeshes();

      if (this.player.hasMovedOrShot) {
        this.runTimer += dt;
        this.elTimer.textContent = this.runTimer.toFixed(3).padStart(6, '0');
      }

      this.syncCamera(dt);

      this.weapons.update(dt, this.player, this.camera, this.obbBlocks, this.audio, () => {
        this.updateWeaponHUD();
      });

      if (this.player.pos.y < this.currentLevel.voidY) {
        this.restartRun();
      }

      const goalVec = new THREE.Vector3(...this.currentLevel.goalPos);
      if (this.player.pos.distanceTo(goalVec) <= this.currentLevel.goalRadius + 0.65) {
        this.completeLevel();
      }

      const speedMs = this.player.vel.length();
      const kmh = Math.round(speedMs * 3.6);
      this.elSpeed.textContent = String(kmh);
      this.audio.updateWind(speedMs);
      this.drawSpeedLines(speedMs, now * 0.001);

      const canJump = this.player.canJumpNow();
      const isWallContact = this.player.isTouchingSurface && !this.player.isFloorLike;
      this.elSurfaceInd.classList.toggle('ready', canJump && !isWallContact);
      this.elSurfaceInd.classList.toggle('wall', isWallContact);

      if (this.player.isTouchingSurface) {
        this.elContactLed.className = this.player.isFloorLike ? 'grounded' : 'wall';
      } else if (canJump) {
        this.elContactLed.className = 'wall';
      } else {
        this.elContactLed.className = '';
      }
    } else {
      const previewTime = now * 0.001;
      updateOBBBlocksMotion(this.obbBlocks, previewTime);
      this.syncBlockMeshes();
      this.audio.updateWind(0);
    }

    if (this.reloadPopTimer > 0) {
      this.reloadPopTimer -= dt;
      if (this.reloadPopTimer <= 0) {
        this.elReloadRing.classList.remove('pulse');
      }
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.8);
      this.elScreenFlash.style.opacity = String(this.flashAlpha);
    }

    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.weapons.viewScene, this.weapons.viewCamera);
  };
}

new ShotParkourGame();
