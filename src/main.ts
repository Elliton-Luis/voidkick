import * as THREE from 'three';
import { SynthAudio } from './audio';
import { disposeGeometries } from './disposeGeometries';
import { equipEndlessWeapon, loadEndlessLoadout, saveEndlessLoadout } from './endlessLoadout';
import { EndlessRun } from './endlessRun';
import {
  clearEndlessClockAlert,
  fillEndlessGameOver,
  formatRoomCleared,
  showEndlessClock,
  showEndlessRecordPanel,
} from './endlessScreen';
import { GhostRun } from './ghostRun';
import { JetpackStage } from './jetpackStage';
import { isTextFieldFocused, setupSoundControls, ShowToast } from './soundControls';
import { LevelMeshBuilder, LevelMeshes } from './levelMeshes';
import { mergeChildMeshesByMaterial } from './mergeMeshes';
import { LEVELS } from './levels';
import { rankMedal } from './medals';
import { MovementEffects } from './movementEffects';
import { MpPlayerInfo, MultiplayerManager } from './multiplayer';
import { isObjectiveId } from './objectiveRun';
import { ObjectiveStage } from './objectiveStage';
import { renderColorPicker } from './colorPicker';
import { maskRoomCode } from './roomCodeMask';
import { computeSpawnOffset } from './spawnGrid';
import { createOBBBlocks, updateOBBBlocksMotion } from './physics';
import { syncTraitBlockViews } from './traitBlockView';
import { resetBlockTraits } from './blockTraits';
import { PlayerStats } from './playerStats';
import { PLAYER_FOOT_OFFSET, PLAYER_RADIUS, PlayerController } from './player';
import { renderRosterChips, renderWinnerBoard } from './rosterView';
import { RouteMarkers } from './routeMarkers';
import { loadSpeedStartWeapon, saveSpeedStartWeapon } from './speedStartWeapon';
import { StatsScreen } from './statsScreen';
import { GameMode, LevelDef, OBBBlock, RemotePlayerTarget, ThemeMode, WeaponId } from './types';
import { WeaponMenuPreviewer } from './weaponPreview';
import { FireOutcome, WEAPON_ORDER, WEAPON_SPECS, WeaponSystem } from './weapons';

const PB_STORAGE_PREFIX = 'void_recoil_pb_v4_';
const THEME_STORAGE_KEY = 'void_recoil_theme';
const LOADOUT_STORAGE_KEY = 'void_recoil_loadout';
const MODE_STORAGE_KEY = 'void_recoil_mode';
const NICK_STORAGE_KEY = 'voidkick_nick';
const ROBOT_COLOR_STORAGE_KEY = 'voidkick_robot_color';
const HIDE_CODE_STORAGE_KEY = 'voidkick_hide_code';
const FALL_EXPLOSION_DISTANCE = 3;
const RIVAL_FALL_MARGIN = 10;
const FALL_FLASH_MS = 400;
const ENDLESS_LEVEL_ID = 'endless';
const ENDLESS_RESTART_KEYS = ['Space', 'Enter', 'KeyR'];
const EFFECT_COLORS: Record<ThemeMode, { dust: number; explosion: number }> = {
  dark: { dust: 0xbfe6ff, explosion: 0x22e5ff },
  light: { dust: 0x3b5b92, explosion: 0x0284c7 },
};

const WEAPON_UI_META: Record<WeaponId, { code: string; power: number }> = {
  sniper: { code: 'SNP', power: 5 },
  revolver: { code: 'RVL', power: 4 },
  shotgun: { code: 'SHG', power: 3 },
  pistol: { code: 'PST', power: 3 },
  smg: { code: 'SMG', power: 2 },
};

type ActiveMenuScreen = 'home' | 'solo' | 'mp' | 'stats';
type SoloMode = 'contest' | 'speed' | 'endless';

class VoidkickGame {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;

  private audio = new SynthAudio();
  private player = new PlayerController();
  private weapons: WeaponSystem;
  private speedStartWeapon = loadSpeedStartWeapon();
  private weaponPreviewer = new WeaponMenuPreviewer();
  private mp: MultiplayerManager;
  private ghost: GhostRun;
  private endless = new EndlessRun();
  private isEndlessRunUnderway = false;
  private stats = new PlayerStats();
  private statsScreen = new StatsScreen(() => this.stats.record, {
    readLevelBest: (mode, levelId) => this.getPB(levelId, mode),
    readEndlessBest: () => this.endless.best,
  });
  private showToast: ShowToast;
  private objectives: ObjectiveStage;

  private theme: ThemeMode = 'dark';
  private soloMode: SoloMode = 'contest';
  private gameMode: GameMode = 'contest';
  private activeScreen: ActiveMenuScreen = 'home';

  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private starPoints!: THREE.Points;
  private shardMat!: THREE.MeshStandardMaterial;
  private voidGrid!: THREE.GridHelper;

  private currentLevelIndex = 0;
  private currentLevel: LevelDef = LEVELS[0];
  private mpSpawnOffsetX = 0;
  private mpSpawnOffsetZ = 0;
  private isRoomCodeHidden = localStorage.getItem(HIDE_CODE_STORAGE_KEY) === 'true';
  // O código fica junto: depois de sair da sala o texto ainda precisa ser mascarado.
  private netStatus = { text: 'DESCONECTADO', roomCode: '' };
  private obbBlocks: OBBBlock[] = [];
  private movingMeshes = new Map<number, THREE.Mesh>();
  private levelMeshes!: LevelMeshes;
  private levelMeshBuilder = new LevelMeshBuilder();
  private levelGroup = new THREE.Group();
  private voidDecorGroup = new THREE.Group();
  private goalPortalGroup = new THREE.Group();
  private movementEffects = new MovementEffects(this.scene);
  private jet = new JetpackStage(this.audio, this.movementEffects);
  private routeMarkers = new RouteMarkers();
  private velocityBeforeUpdate = new THREE.Vector3();
  private positionBeforeUpdate = new THREE.Vector3();
  private effectPoint = new THREE.Vector3();
  private effectVelocity = new THREE.Vector3();
  private effectColor = new THREE.Color();

  private isPlaying = false;
  private isVictory = false;
  private stageTime = 0;
  private runTimer = 0;
  private countdownTimer = 0;
  private lastCountdownInt = 0;
  private reloadPopTimer = 0;
  private hitmarkerTimer = 0;
  private flashAlpha = 0;
  private lastAttacker: { id: string; name: string; weapon: WeaponId; timer: number } | null =
    null;
  private lastTime = performance.now();
  private goalPosition = new THREE.Vector3();

  // Último valor escrito na tela, para só tocar o DOM quando muda
  private shownSpeed: number | null = null;
  private shownSurface: string | null = null;
  private shownContact: string | null = null;
  private shownWeaponHUD = '';
  private hasSpeedLines = false;

  // Overlays & Elements
  private elHome = document.getElementById('home-overlay')!;
  private elMenu = document.getElementById('menu-overlay')!;
  private elMp = document.getElementById('mp-overlay')!;
  private elStats = document.getElementById('stats-overlay')!;
  private elVictory = document.getElementById('victory-overlay')!;
  private elWeaponSelect = document.getElementById('weapon-select')!;
  private elMpWeaponSelect = document.getElementById('mp-weapon-select')!;
  private elLevelSelect = document.getElementById('level-select')!;
  private elMpLevelSelect = document.getElementById('mp-level-select')!;
  private elSoloTimerCard = document.getElementById('solo-timer-card')!;
  private elMpRaceCard = document.getElementById('mp-race-card')!;
  private elMpRaceStatus = document.getElementById('mp-race-status')!;
  private elCountdown = document.getElementById('countdown-banner')!;
  private elKillfeed = document.getElementById('killfeed')!;
  private elHitmarker = document.getElementById('hitmarker')!;
  private elCrosshair = document.getElementById('crosshair')!;
  private elSniperScope = document.getElementById('sniper-scope')!;
  private elLevelName = document.getElementById('level-name')!;
  private elTimer = document.getElementById('timer-display')!;
  private elPb = document.getElementById('pb-display')!;
  private elSpeed = document.getElementById('speed-value')!;
  private elWeaponTabs = document.getElementById('weapon-tabs')!;
  private elAmmoPips = document.getElementById('ammo-pips')!;
  private elAmmoText = document.getElementById('ammo-text')!;
  private isCooldownShown = false;
  private elSurfaceInd = document.getElementById('surface-indicator')!;
  private elContactLed = document.getElementById('contact-led')!;
  private elReloadRing = document.getElementById('reload-ring')!;
  private elScreenFlash = document.getElementById('screen-flash')!;
  private elVoidFlash = document.getElementById('void-flash')!;
  private speedCanvas = document.getElementById('speed-lines') as HTMLCanvasElement;
  private speedCtx = this.speedCanvas.getContext('2d')!;

  // MP Lobby inputs & room banner
  private elMpSetupPanel = document.getElementById('mp-setup-panel')!;
  private elMpActiveRoom = document.getElementById('mp-active-room')!;
  private elMpRoomCodeBig = document.getElementById('mp-room-code-big')!;
  private elMpRoomRoleLabel = document.getElementById('mp-room-role-label')!;
  private elMpNameInput = document.getElementById('mp-name-input') as HTMLInputElement;
  private elMpCodeInput = document.getElementById('mp-code-input') as HTMLInputElement;
  private elMpNetStatus = document.getElementById('mp-net-status')!;
  private elMpRoster = document.getElementById('mp-roster')!;
  private elBtnMpStart = document.getElementById('btn-mp-start') as HTMLButtonElement;
  private elBtnMpCopyCode = document.getElementById('btn-mp-copy-code') as HTMLButtonElement;
  private elBtnMpCopy = document.getElementById('btn-mp-copy') as HTMLButtonElement;
  private elBtnMpLeave = document.getElementById('btn-mp-leave') as HTMLButtonElement;
  private elBtnMpHideCode = document.getElementById('btn-mp-hide-code') as HTMLButtonElement;
  private elMpColorPicker = document.getElementById('mp-color-picker')!;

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

    const ghostButton = document.getElementById('btn-ghost') as HTMLButtonElement;
    this.ghost = new GhostRun(this.scene, this.renderer, this.camera, ghostButton);
    this.showToast = setupSoundControls(this.audio, () => this.isPlaying);
    this.objectives = new ObjectiveStage(
      this.scene,
      this.audio,
      this.movementEffects,
      this.showToast
    );

    const savedLoadout = this.loadSavedLoadout();
    this.weapons = new WeaponSystem(this.scene, savedLoadout);
    this.weapons.setSpeedStartWeapon(this.speedStartWeapon);

    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (savedTheme === 'light' || savedTheme === 'dark') {
      this.theme = savedTheme;
    }

    const savedMode = localStorage.getItem(MODE_STORAGE_KEY);
    if (savedMode === 'speed' || savedMode === 'contest' || savedMode === 'endless') {
      this.soloMode = savedMode;
    }
    this.gameMode = this.soloWeaponMode;
    this.weapons.setMode(this.gameMode);
    this.player.mode = this.gameMode;

    const savedNick = localStorage.getItem(NICK_STORAGE_KEY);
    if (savedNick) {
      this.elMpNameInput.value = savedNick;
    }

    this.mp = new MultiplayerManager(this.scene, {
      onRemoteTeleport: (from, color) => {
        if (from.y >= this.currentLevel.voidY + RIVAL_FALL_MARGIN) return;
        this.movementEffects.explode(from, this.effectColor.set(color).getHex());
      },
      onStatusChange: (txt, isErr) => {
        this.setNetStatus(txt);
        this.elMpNetStatus.classList.toggle('error', Boolean(isErr));
        this.syncMpControls();
      },
      onRosterUpdate: (players, levelIdx) => {
        if (this.currentLevelIndex !== levelIdx) {
          this.loadLevel(levelIdx);
        }
        this.renderMpRoster(players);
        this.renderAllLevelGrids();
        this.syncMpControls();
      },
      onRaceStart: (levelIdx, spawnSlot, totalPlayers) => {
        this.startMultiplayerRaceLocally(levelIdx, spawnSlot, totalPlayers);
      },
      onRemoteShot: (_shooterId, traces) => {
        for (const tr of traces) {
          this.weapons.spawnRemoteTracer(tr.start, tr.end, tr.weapon);
        }
      },
      onLocalKnocked: (impulse, stunSec, attackerName, weapon, attackerId) => {
        this.player.applyExternalKnockback(impulse, stunSec);
        this.audio.playKnocked();
        this.lastAttacker = { id: attackerId, name: attackerName, weapon, timer: 6.5 };
        this.elScreenFlash.classList.add('knocked');
        this.flashAlpha = 0.85;
        this.elScreenFlash.style.opacity = String(this.flashAlpha);
      },
      onKillFeed: (attackerName, victimName, weapon, attackerId) => {
        if (attackerId === this.mp.localId) this.stats.countKnockout();
        this.pushKillFeed(`${attackerName} ➔ ${victimName} [${WEAPON_SPECS[weapon].name}]`);
      },
      onRaceWinner: (winnerId, winnerName, players) => {
        const result = winnerId === this.mp.localId ? 'win' : 'loss';
        this.stats.finish({ seconds: this.stageTime, result, isRecord: false });
        this.showMultiplayerWinner(winnerName, players);
      },
    });

    this.setupEnvironment();
    this.applyTheme(this.theme, false);
    this.setupUI();
    this.setupInputs();
    this.onResize();

    this.loadLevel(0);
    // Compila os shaders na partida: o primeiro tiro não engasga.
    this.renderer.compile(this.scene, this.camera);
    this.renderer.compile(this.weapons.viewScene, this.weapons.viewCamera);

    // Check URL `?room=XXXX` invite link!
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      this.elMpCodeInput.value = roomParam.toUpperCase();
      // O código sai da barra de endereço: ela aparece em quem transmite a tela.
      const url = new URL(window.location.href);
      url.searchParams.delete('room');
      window.history.replaceState(null, '', url);
      this.showScreen('mp');
    } else {
      this.showScreen('home');
    }

    this.speedCanvas.style.visibility = 'hidden';
    requestAnimationFrame(this.animate);
    requestAnimationFrame(this.schedulePreviewPrewarm);
  }

  private schedulePreviewPrewarm = (): void => {
    const prewarm = () => this.weaponPreviewer.prewarm();
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(prewarm);
    } else {
      setTimeout(prewarm, 0);
    }
  };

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
      // ignore
    }
    return ['revolver', 'pistol'];
  }

  private saveLoadout(): void {
    localStorage.setItem(LOADOUT_STORAGE_KEY, JSON.stringify(this.weapons.loadout));
  }

  private showScreen(screen: ActiveMenuScreen): void {
    this.activeScreen = screen;
    this.isPlaying = false;
    this.isVictory = false;
    this.elHome.classList.toggle('visible', screen === 'home');
    this.elMenu.classList.toggle('visible', screen === 'solo');
    this.elMp.classList.toggle('visible', screen === 'mp');
    this.elStats.classList.toggle('visible', screen === 'stats');
    this.stats.save();
    if (screen === 'stats') this.statsScreen.show(this.soloMode);
    this.elVictory.classList.remove('visible');

    if (screen !== 'solo') this.restoreSelectedLevel();

    if (screen === 'mp') {
      this.setEffectiveMode('multiplayer');
      this.mp.preload();
    } else if (screen === 'solo') {
      this.setEffectiveMode(this.soloWeaponMode);
      this.startSoloStage();
    }

    this.renderAllWeaponGrids();
    this.renderAllLevelGrids();
    this.syncMpControls();
    this.syncPlayButtons();
  }

  private setEffectiveMode(mode: GameMode): void {
    this.gameMode = mode;
    // Antes do `setMode`: o reset dele já escolhe a arma da mão entre as liberadas.
    const isEndless = mode !== 'multiplayer' && this.soloMode === 'endless';
    this.equipSpeedWeapons(isEndless ? loadEndlessLoadout() : null);
    this.weapons.setMode(mode);
    this.player.mode = mode;

    const isMp = mode === 'multiplayer';
    if (!isMp) {
      this.mpSpawnOffsetX = 0;
      this.mpSpawnOffsetZ = 0;
    }
    this.elSoloTimerCard.classList.toggle('hidden', isMp);
    this.elMpRaceCard.classList.toggle('hidden', !isMp);
    this.updateLevelBadge();
    this.updatePBDisplay();
    this.syncGhostTrack();
    this.updateWeaponHUD();
  }

  private equipSpeedWeapons(endlessPair: readonly WeaponId[] | null): void {
    this.weapons.setSpeedWeapons(endlessPair);
    // O Infinito começa com a primeira da dupla; o Speed, com a arma que o jogador escolheu.
    this.weapons.setSpeedStartWeapon(endlessPair?.[0] ?? this.speedStartWeapon);
  }

  private syncGhostTrack(): void {
    const isUntracked = this.gameMode === 'multiplayer' || this.soloMode === 'endless';
    const mode = isUntracked ? null : this.soloWeaponMode;
    this.ghost.selectTrack(mode, this.currentLevel.id);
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

    const shardGeo = new THREE.OctahedronGeometry(1, 0);
    this.shardMat = new THREE.MeshStandardMaterial({
      color: 0x151e38,
      flatShading: true,
      roughness: 0.6,
    });
    const shards = new THREE.Group();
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
      shards.add(mesh);
    }
    mergeChildMeshesByMaterial(shards);
    this.voidDecorGroup.add(shards);

    this.rebuildVoidGrid();
  }

  private rebuildVoidGrid(): void {
    const oldY = this.voidGrid ? this.voidGrid.position.y : -42;
    if (this.voidGrid) {
      this.scene.remove(this.voidGrid);
      this.voidGrid.geometry.dispose();
      (this.voidGrid.material as THREE.Material).dispose();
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
    this.ghost.setTheme(mode);
    this.objectives.setTheme(mode);
    localStorage.setItem(THEME_STORAGE_KEY, mode);
    document.body.classList.toggle('light-mode', mode === 'light');

    const icon = mode === 'light' ? '🌙' : '☀';
    document.getElementById('btn-theme')!.textContent = icon;
    document.getElementById('btn-home-theme')!.textContent = icon;
    document.getElementById('btn-mp-theme')!.textContent = icon;

    if (mode === 'light') {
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

  private getPB(levelId: string, mode: SoloMode = this.soloMode): number | null {
    const raw = localStorage.getItem(`${PB_STORAGE_PREFIX}${mode}_${levelId}`);
    if (!raw) return null;
    const val = parseFloat(raw);
    return Number.isFinite(val) ? val : null;
  }

  private savePB(levelId: string, time: number): boolean {
    const current = this.getPB(levelId);
    if (current === null || time < current) {
      localStorage.setItem(`${PB_STORAGE_PREFIX}${this.soloMode}_${levelId}`, time.toFixed(3));
      return true;
    }
    return false;
  }

  /** O Infinito usa a física do Speed. */
  private get soloWeaponMode(): 'contest' | 'speed' {
    return this.soloMode === 'contest' ? 'contest' : 'speed';
  }

  private get isEndlessStage(): boolean {
    return this.currentLevel.id === ENDLESS_LEVEL_ID;
  }

  private startSoloStage(): void {
    if (this.soloMode === 'endless') this.startEndlessRun();
    else this.restartRun();
  }

  /** Corrida do Infinito com o menu aberto, que `CONTINUAR` retoma. O relógio segue. */
  private get isRunPaused(): boolean {
    return this.isEndlessRunUnderway && !this.isPlaying && !this.isVictory;
  }

  private syncPlayButtons(): void {
    const isPaused = this.isRunPaused;
    document.getElementById('btn-play')!.textContent = isPaused ? '▶ CONTINUAR' : '▶ JOGAR';
    document.getElementById('btn-new-run')!.classList.toggle('hidden', !isPaused);
  }

  /** Vai para o histórico a corrida que acabou pelo tempo ou foi largada com sala vencida. */
  private recordEndlessRun(isTimeOver: boolean): boolean {
    const rooms = this.endless.roomsCleared;
    if (!isTimeOver && !(this.isEndlessRunUnderway && rooms > 0)) return false;
    this.stats.finish({
      seconds: this.stats.attemptSeconds,
      result: 'endless',
      rooms,
      isRecord: this.endless.finish().isNewBest,
    });
    return true;
  }

  private endEndlessRun(isTimeOver = false): void {
    this.recordEndlessRun(isTimeOver);
    this.isEndlessRunUnderway = false;
  }

  private startEndlessRun(): void {
    this.endEndlessRun();
    this.applyLevel(this.endless.start().level);
    this.stats.prepareAttempt('endless', ENDLESS_LEVEL_ID);
  }

  private playNewEndlessRun(): void {
    this.startEndlessRun();
    this.lockPointerAndStart();
  }

  private restoreSelectedLevel(): void {
    if (!this.isEndlessStage) return;
    this.endEndlessRun();
    clearEndlessClockAlert();
    this.loadLevel(this.currentLevelIndex);
  }

  private advanceEndlessRoom(): void {
    const heldWeapon = this.weapons.currentWeapon;
    const { bonus, room } = this.endless.clearRoom();
    this.stats.countRoom();
    this.applyLevel(room.level);
    this.weapons.switchLoadoutSlot(this.weapons.usableWeapons.indexOf(heldWeapon));
    this.syncAimUI();
    this.updateWeaponHUD();
    this.showToast(formatRoomCleared(room.level.code, bonus));
    this.audio.playCountdownBeep(true);
  }

  private updateEndlessClock(elapsed: number): void {
    if (this.player.hasMovedOrShot) this.endless.startClock();
    const isTimeOver = this.endless.tick(elapsed);
    showEndlessClock(this.endless.timeLeft, this.endless.best);
    if (this.isRunPaused) this.syncEndlessRecordPanel();
    if (isTimeOver) this.finishEndlessRun();
  }

  private syncEndlessRecordPanel(): void {
    const pausedTimeLeft = this.isRunPaused ? this.endless.timeLeft : null;
    showEndlessRecordPanel(pausedTimeLeft, this.endless.best);
  }

  private toggleEndlessWeaponMenu(): void {
    if (this.isVictory || this.activeScreen !== 'solo' || this.soloMode !== 'endless') return;
    if (this.isRunPaused) this.lockPointerAndStart();
    else if (!this.isPlaying) return;
    // Com o mouse preso, a pausa vem pelo `pointerlockchange`.
    else if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    else this.pauseRun();
  }

  private finishEndlessRun(): void {
    this.freezeForResults();
    this.endEndlessRun(true);
    const result = this.endless.finish();
    fillEndlessGameOver(result, this.endless.best);
    showEndlessClock(this.endless.timeLeft, this.endless.best);
    this.elMenu.classList.remove('visible');
    this.elVictory.classList.add('visible');
  }

  private setSoloMode(mode: SoloMode): void {
    if (mode === 'endless' && this.soloMode === 'endless') return;
    this.soloMode = mode;
    localStorage.setItem(MODE_STORAGE_KEY, mode);
    this.restoreSelectedLevel();
    this.setEffectiveMode(this.soloWeaponMode);
    this.syncModeButtons();
    this.renderAllWeaponGrids();
    this.renderAllLevelGrids();
    this.startSoloStage();
    this.syncPlayButtons();
  }

  private syncModeButtons(): void {
    document.querySelectorAll<HTMLButtonElement>('.mode-card').forEach((card) => {
      const isActive = card.dataset.mode === this.soloMode;
      card.classList.toggle('active', isActive);
      card.setAttribute('aria-pressed', String(isActive));
    });
    // O CSS escolhe os textos do menu solo por este atributo.
    this.elMenu.dataset.soloMode = this.soloMode;
    document.getElementById('solo-weapon-keys')!.textContent =
      this.soloMode === 'speed' ? '1-5 / SCROLL' : '1-2 / SCROLL';
  }

  private updateLevelBadge(): void {
    if (this.gameMode === 'multiplayer') {
      this.elLevelName.textContent = `${this.currentLevel.code} // ${this.currentLevel.name}`;
      this.elMpRaceStatus.textContent = this.maskCode(
        `CORRIDA · SALA ${this.mp.roomCode || '----'} · ${Math.max(1, this.mp.players.length)}P`
      );
    } else if (this.isEndlessStage) {
      this.elLevelName.textContent = `INFINITO // SALA ${this.currentLevel.code}`;
    } else {
      const tag = this.soloWeaponMode.toUpperCase();
      this.elLevelName.textContent = `${this.currentLevel.code} // ${this.currentLevel.name} · ${tag}`;
    }
  }

  private renderAllWeaponGrids(): void {
    this.weaponPreviewer.clearTargets();
    this.renderWeaponCardsInto(this.elWeaponSelect);
    this.renderWeaponCardsInto(this.elMpWeaponSelect);
    this.weaponPreviewer.renderFrame(0.016);
  }

  private renderWeaponCardsInto(container: HTMLElement): void {
    container.innerHTML = '';
    const isSoloGrid = container === this.elWeaponSelect;
    const picksSpeedStart = isSoloGrid && this.soloMode === 'speed';
    const picksEndless = isSoloGrid && this.soloMode === 'endless';
    const loadout = picksEndless ? this.weapons.usableWeapons : this.weapons.loadout;

    for (const [index, id] of WEAPON_ORDER.entries()) {
      const spec = WEAPON_SPECS[id];
      const meta = WEAPON_UI_META[id];
      const slotIdx = loadout.indexOf(id);
      const isEquipped = picksSpeedStart || slotIdx !== -1;

      const card = document.createElement('div');
      card.className = 'weapon-card' + (isEquipped ? ' equipped' : '');
      card.style.setProperty('--w-accent', spec.cssColor);

      let barsHtml = '';
      for (let b = 0; b < 5; b++) {
        const isLit = b < meta.power;
        barsHtml += `<span class="w-power-seg${isLit ? ' lit' : ''}"></span>`;
      }

      let slotLabel = isEquipped ? `SLOT ${slotIdx + 1}` : 'OFF';
      if (picksSpeedStart) {
        slotLabel = id === this.speedStartWeapon ? 'INICIAL' : `TECLA ${index + 1}`;
      }

      card.innerHTML = `
        <div class="w-card-head">
          <span class="w-card-name">${spec.name}</span>
          <span class="w-slot-tag">${slotLabel}</span>
        </div>
        <div class="w-art"><canvas class="w-preview-canvas"></canvas></div>
        <div class="w-card-meta">
          <div class="w-power-bars">${barsHtml}</div>
          <span class="w-ammo-count">×${spec.maxAmmo}</span>
        </div>
      `;

      const previewCanvas = card.querySelector<HTMLCanvasElement>('.w-preview-canvas');
      if (previewCanvas) {
        this.weaponPreviewer.registerCanvas(id, previewCanvas, card);
      }

      card.addEventListener('click', () => {
        if (picksSpeedStart) this.chooseSpeedStartWeapon(id);
        else if (picksEndless) this.chooseEndlessWeapon(id);
        else this.toggleWeaponInLoadout(id);
      });

      container.appendChild(card);
    }
  }

  private chooseSpeedStartWeapon(id: WeaponId): void {
    this.speedStartWeapon = id;
    saveSpeedStartWeapon(id);
    this.weapons.setSpeedStartWeapon(id);
    this.restartRun();
    this.renderAllWeaponGrids();
  }

  /** Troca no meio da corrida: não recarrega nem mexe na sala. */
  private chooseEndlessWeapon(clicked: WeaponId): void {
    const pair = equipEndlessWeapon(this.weapons.usableWeapons, clicked);
    this.equipSpeedWeapons(pair);
    // Antes da corrida não houve gasto: as duas começam cheias.
    if (!this.isEndlessRunUnderway) this.weapons.reset();
    saveEndlessLoadout(pair);
    this.renderAllWeaponGrids();
    this.syncAimUI();
    this.updateWeaponHUD();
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
    // No solo, recarregar as armas sem zerar o cronômetro daria vantagem no tempo.
    if (this.gameMode === 'multiplayer') this.weapons.reset();
    else this.restartRun();
    this.saveLoadout();
    this.renderAllWeaponGrids();
    this.updateWeaponHUD();
  }

  private renderAllLevelGrids(): void {
    this.renderLevelCardsInto(this.elLevelSelect, false);
    this.renderLevelCardsInto(this.elMpLevelSelect, true);
    this.syncEndlessRecordPanel();
  }

  private renderLevelCardsInto(container: HTMLElement, isMpGrid: boolean): void {
    container.innerHTML = '';
    const canPick = !isMpGrid || !this.mp.isConnected || this.mp.isHost;

    LEVELS.forEach((lvl, idx) => {
      const pb = this.getPB(lvl.id);
      const hasMoving = lvl.blocks.some((b) => b.motion);
      const card = document.createElement('div');
      card.className =
        'level-card' +
        (idx === this.currentLevelIndex ? ' selected' : '') +
        (!canPick ? ' readonly' : '');

      const footerInfo = isMpGrid
        ? 'CORRIDA PVP'
        : pb !== null
          ? `RECORDE ${pb.toFixed(3)}s`
          : `META S: ${lvl.medals.gold.toFixed(1)}s`;

      card.innerHTML = `
        <div class="lvl-top">
          <span class="lvl-num">${lvl.code}</span>
          ${hasMoving ? '<span class="lvl-mov-dot" title="Plataformas móveis"></span>' : ''}
        </div>
        <div class="lvl-name">${lvl.name}</div>
        <div class="lvl-pb ${!isMpGrid && pb !== null ? 'has-pb' : ''}">${footerInfo}</div>
      `;

      if (canPick) {
        card.addEventListener('click', () => {
          this.loadLevel(idx);
          if (isMpGrid && this.mp.isConnected && this.mp.isHost) {
            this.mp.hostSetLevel(idx);
          }
          this.renderAllLevelGrids();
        });
      }
      container.appendChild(card);
    });
  }

  private renderMpRoster(players: MpPlayerInfo[]): void {
    renderRosterChips(this.elMpRoster, players);
  }

  private maskCode(text: string): string {
    return maskRoomCode(text, this.mp.roomCode, this.isRoomCodeHidden);
  }

  private setNetStatus(text: string): void {
    this.netStatus = { text, roomCode: this.mp.roomCode };
    this.renderNetStatus();
  }

  private renderNetStatus(): void {
    const { text, roomCode } = this.netStatus;
    this.elMpNetStatus.textContent = maskRoomCode(text, roomCode, this.isRoomCodeHidden);
  }

  private applyRoomCodeVisibility(): void {
    this.elMpCodeInput.classList.toggle('masked-code', this.isRoomCodeHidden);
    this.elBtnMpHideCode.textContent = this.isRoomCodeHidden ? 'MOSTRAR CÓDIGO' : 'OCULTAR CÓDIGO';
    this.renderNetStatus();
  }

  private toggleRoomCodeVisibility(): void {
    this.isRoomCodeHidden = !this.isRoomCodeHidden;
    localStorage.setItem(HIDE_CODE_STORAGE_KEY, String(this.isRoomCodeHidden));
    this.applyRoomCodeVisibility();
    this.syncMpControls();
    if (this.gameMode === 'multiplayer') this.updateLevelBadge();
  }

  private syncColorPicker(): void {
    const me = this.mp.players.find((p) => p.id === this.mp.localId);
    renderColorPicker(this.elMpColorPicker, {
      selected: me ? me.color : localStorage.getItem(ROBOT_COLOR_STORAGE_KEY),
      taken: this.mp.players.filter((p) => p !== me).map((p) => p.color),
      onPick: (color) => {
        localStorage.setItem(ROBOT_COLOR_STORAGE_KEY, color);
        this.mp.chooseColor(color);
        this.syncColorPicker();
      },
    });
  }

  private syncMpControls(): void {
    this.syncColorPicker();
    const connected = this.mp.isConnected;
    this.elMpSetupPanel.classList.toggle('hidden', connected);
    this.elMpActiveRoom.classList.toggle('hidden', !connected);

    if (connected) {
      this.elMpRoomCodeBig.textContent = this.maskCode(this.mp.roomCode || '----');
      this.elMpRoomRoleLabel.textContent = this.mp.isHost
        ? 'SALA CRIADA · COMPARTILHE O CÓDIGO OU O LINK'
        : 'CONECTADO NA SALA · AGUARDANDO O HOST';
    }

    if (!connected) {
      this.elBtnMpStart.disabled = true;
      this.elBtnMpStart.textContent = 'CRIE OU ENTRE NUMA SALA';
    } else if (this.mp.isHost) {
      this.elBtnMpStart.disabled = false;
      this.elBtnMpStart.textContent = `▶ INICIAR CORRIDA (${this.mp.players.length}P)`;
    } else {
      this.elBtnMpStart.disabled = true;
      this.elBtnMpStart.textContent = 'AGUARDANDO O HOST INICIAR...';
    }
  }

  private setupUI(): void {
    this.syncModeButtons();
    this.renderAllWeaponGrids();
    this.renderAllLevelGrids();
    this.applyRoomCodeVisibility();
    this.elBtnMpHideCode.addEventListener('click', () => this.toggleRoomCodeVisibility());

    // Home screen navigation
    document.getElementById('btn-go-solo')!.addEventListener('click', () => {
      this.audio.unlock();
      this.mp.disconnect();
      this.showScreen('solo');
    });

    document.getElementById('btn-go-stats')!.addEventListener('click', () => {
      this.showScreen('stats');
    });
    document.getElementById('btn-stats-back')!.addEventListener('click', () => {
      this.showScreen('home');
    });

    document.getElementById('btn-go-mp')!.addEventListener('click', () => {
      this.audio.unlock();
      this.showScreen('mp');
    });

    document.getElementById('btn-solo-back')!.addEventListener('click', () => {
      this.showScreen('home');
    });

    document.getElementById('btn-mp-back')!.addEventListener('click', () => {
      this.mp.disconnect();
      this.elMpRoster.innerHTML = '';
      this.setNetStatus('DESCONECTADO');
      this.showScreen('home');
    });

    // Theme toggles
    const onTheme = () => this.toggleTheme();
    document.getElementById('btn-theme')!.addEventListener('click', onTheme);
    document.getElementById('btn-home-theme')!.addEventListener('click', onTheme);
    document.getElementById('btn-mp-theme')!.addEventListener('click', onTheme);

    // Solo mode switch
    document.querySelectorAll<HTMLButtonElement>('.mode-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.mode;
        if (m === 'speed' || m === 'contest' || m === 'endless') {
          this.setSoloMode(m);
        }
      });
    });

    // Solo Play
    document.getElementById('btn-play')!.addEventListener('click', () => {
      if (!this.isRunPaused) this.startSoloStage();
      this.lockPointerAndStart();
    });

    document.getElementById('btn-new-run')!.addEventListener('click', () => {
      this.playNewEndlessRun();
    });

    // Multiplayer Lobby buttons
    document.getElementById('btn-mp-host')!.addEventListener('click', () => {
      this.audio.unlock();
      const nick = this.elMpNameInput.value.trim() || 'HOST';
      localStorage.setItem(NICK_STORAGE_KEY, nick);
      this.mp.hostRoom(nick, this.currentLevelIndex, localStorage.getItem(ROBOT_COLOR_STORAGE_KEY));
    });

    document.getElementById('btn-mp-join')!.addEventListener('click', () => {
      this.audio.unlock();
      const nick = this.elMpNameInput.value.trim() || 'PLAYER';
      localStorage.setItem(NICK_STORAGE_KEY, nick);
      this.mp.joinRoom(nick, this.elMpCodeInput.value, localStorage.getItem(ROBOT_COLOR_STORAGE_KEY));
    });

    this.elBtnMpCopyCode.addEventListener('click', () => {
      if (!this.mp.roomCode) return;
      void navigator.clipboard?.writeText(this.mp.roomCode);
      this.elBtnMpCopyCode.textContent = 'CÓDIGO COPIADO!';
      setTimeout(() => {
        this.elBtnMpCopyCode.textContent = 'COPIAR CÓDIGO';
      }, 1500);
    });

    this.elBtnMpCopy.addEventListener('click', () => {
      const url = `${window.location.origin}${window.location.pathname}?room=${this.mp.roomCode}`;
      void navigator.clipboard?.writeText(url);
      this.elBtnMpCopy.textContent = 'LINK COPIADO!';
      setTimeout(() => {
        this.elBtnMpCopy.textContent = 'COPIAR LINK';
      }, 1500);
    });

    this.elBtnMpLeave.addEventListener('click', () => {
      this.mp.disconnect();
      this.elMpRoster.innerHTML = '';
      this.setNetStatus('DESCONECTADO');
      this.elMpNetStatus.classList.remove('error');
      this.syncMpControls();
      this.renderAllLevelGrids();
    });

    this.elBtnMpStart.addEventListener('click', () => {
      if (this.mp.isHost) {
        this.mp.hostStartRace(this.currentLevelIndex);
      }
    });

    // Victory screen buttons
    document.getElementById('btn-vic-lobby')!.addEventListener('click', () => {
      this.showScreen(this.gameMode === 'multiplayer' ? 'mp' : 'solo');
    });

    document.getElementById('btn-retry')!.addEventListener('click', () => {
      if (this.gameMode === 'multiplayer') {
        if (this.mp.isHost) {
          this.mp.hostStartRace(this.currentLevelIndex);
        }
      } else {
        this.restartRun();
        this.lockPointerAndStart();
      }
    });

    document.getElementById('btn-next')!.addEventListener('click', () => {
      if (this.isEndlessStage) {
        this.playNewEndlessRun();
        return;
      }
      const nextIdx = (this.currentLevelIndex + 1) % LEVELS.length;
      if (this.gameMode === 'multiplayer') {
        if (this.mp.isHost) {
          this.mp.hostStartRace(nextIdx);
        }
      } else {
        this.loadLevel(nextIdx);
        this.lockPointerAndStart();
      }
    });
  }

  private startMultiplayerRaceLocally(
    levelIdx: number,
    spawnSlot: number,
    totalPlayers: number
  ): void {
    this.setEffectiveMode('multiplayer');
    // Spread players side-by-side across the start deck!
    const offset = computeSpawnOffset(spawnSlot, totalPlayers);
    this.mpSpawnOffsetX = offset.x;
    this.mpSpawnOffsetZ = offset.z;

    this.loadLevel(levelIdx);
    this.countdownTimer = 2.6;
    this.lastCountdownInt = 4;
    this.player.freezeControls = true;
    this.stats.prepareAttempt('multiplayer', this.currentLevel.id);
    this.elCountdown.classList.remove('hidden');
    this.updateLevelBadge();
    this.lockPointerAndStart();
  }

  private pushKillFeed(text: string): void {
    const item = document.createElement('div');
    item.className = 'kf-item';
    item.textContent = `⚡ ${text}`;
    this.elKillfeed.appendChild(item);
    setTimeout(() => {
      item.remove();
    }, 4500);
  }

  private lockPointerAndStart(): void {
    this.audio.unlock();
    // Um controle de menu em foco receberia as setas e o Espaço durante a corrida.
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.elHome.classList.remove('visible');
    this.elVictory.classList.remove('visible');
    this.elMenu.classList.remove('visible');
    this.elMp.classList.remove('visible');
    this.isVictory = false;
    this.isPlaying = true;
    if (this.isEndlessStage) this.isEndlessRunUnderway = true;
    this.requestMouseCapture();
  }

  private requestMouseCapture(): void {
    // O Chrome devolve uma promessa e a recusa por 1 s depois do ESC; a pausa vem pelo evento.
    const request = this.renderer.domElement.requestPointerLock?.() as unknown;
    if (request instanceof Promise) request.catch(() => {});
  }

  private pauseRun(): void {
    this.isPlaying = false;
    this.weapons.isTriggerHeld = false;
    this.weapons.cancelQueuedShot();
    this.weapons.setAiming(false);
    this.syncAimUI();
    this.renderAllWeaponGrids();
    this.renderAllLevelGrids();
    this.syncPlayButtons();
    if (this.gameMode === 'multiplayer') {
      this.elMp.classList.add('visible');
    } else {
      this.elMenu.classList.add('visible');
    }
    this.stats.save();
  }

  private setupInputs(): void {
    window.addEventListener('resize', () => this.onResize());

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.renderer.domElement;
      if (!locked && !this.isVictory) {
        this.pauseRun();
      } else if (locked) {
        this.elHome.classList.remove('visible');
        this.elMenu.classList.remove('visible');
        this.elMp.classList.remove('visible');
        this.elVictory.classList.remove('visible');
        this.isPlaying = true;
      }
    });

    // No Multiplayer a corrida começa sem clique: o primeiro clique prende o mouse.
    document.addEventListener('pointerlockerror', () => {
      if (this.isPlaying && this.gameMode !== 'multiplayer') this.pauseRun();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.stats.save();
    });
    let isRunClosedByPageHide = false;
    window.addEventListener('pagehide', () => {
      isRunClosedByPageHide = this.recordEndlessRun(false);
      this.stats.save();
    });
    // Do cache do navegador a página volta viva, com a corrida que já foi para o histórico.
    window.addEventListener('pageshow', (e) => {
      if (e.persisted && isRunClosedByPageHide) this.showScreen('solo');
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isPlaying || this.isVictory) return;
      if (document.pointerLockElement !== this.renderer.domElement) return;
      const sens = this.weapons.isScoped
        ? 0.00075
        : this.weapons.isAiming
          ? 0.00135
          : 0.0021;
      this.player.addMouseLook(e.movementX, e.movementY, sens);
    });

    window.addEventListener('mousedown', (e) => {
      if (this.isVictory) return;

      if (!this.isPlaying) {
        const anyOverlayOpen =
          this.elHome.classList.contains('visible') ||
          this.elMenu.classList.contains('visible') ||
          this.elMp.classList.contains('visible') ||
          this.elStats.classList.contains('visible');
        if (!anyOverlayOpen) {
          this.lockPointerAndStart();
        }
        return;
      }

      if (document.pointerLockElement !== this.renderer.domElement) this.requestMouseCapture();

      if (e.button === 0) {
        this.weapons.isTriggerHeld = true;
        const outcome = this.weapons.fireOnce(
          this.player,
          this.camera,
          this.obbBlocks,
          this.audio,
          this.shotTargets
        );
        if (outcome.fired) {
          this.handleFireOutcome(outcome);
        }
      } else if (e.button === 2) {
        this.weapons.setAiming(true);
        this.syncAimUI();
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.weapons.isTriggerHeld = false;
      } else if (e.button === 2) {
        this.weapons.setAiming(false);
        this.syncAimUI();
      }
    });

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('wheel', (e) => {
      if (!this.isPlaying || this.isVictory) return;
      if (Math.abs(e.deltaY) > 0) {
        if (this.weapons.switchLoadoutSlot(undefined, e.deltaY > 0 ? 1 : -1)) {
          this.syncAimUI();
          this.updateWeaponHUD();
        }
      }
    });

    window.addEventListener('keydown', (e) => {
      // Do not intercept typing inside Multiplayer nickname / room code inputs!
      if (isTextFieldFocused()) {
        return;
      }

      if (e.code === 'Escape' && this.activeScreen === 'stats') {
        this.showScreen('home');
        return;
      }

      if (e.code === 'KeyT') {
        this.toggleTheme();
        return;
      }

      if (e.code === 'KeyQ') {
        if (!e.repeat) this.toggleEndlessWeaponMenu();
        return;
      }

      if (this.isVictory && this.isEndlessStage && ENDLESS_RESTART_KEYS.includes(e.code)) {
        e.preventDefault();
        // A tecla ainda presa do fim da corrida não começa outra.
        if (!e.repeat) this.playNewEndlessRun();
        return;
      }

      if (e.code === 'KeyR') {
        if (this.gameMode === 'multiplayer') {
          if (this.isVictory && this.mp.isHost) {
            this.mp.hostStartRace(this.currentLevelIndex);
          } else if (!this.isVictory && this.player.ballisticLockTimer <= 0 && !this.player.freezeControls) {
            this.respawnPlayerAtStart();
          }
        } else {
          this.restartRun();
          if (!this.isPlaying && this.activeScreen === 'solo') {
            this.lockPointerAndStart();
          }
        }
        return;
      }

      if (this.isVictory && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        const nextIdx = (this.currentLevelIndex + 1) % LEVELS.length;
        if (this.gameMode === 'multiplayer') {
          if (this.mp.isHost) {
            this.mp.hostStartRace(nextIdx);
          }
        } else {
          this.loadLevel(nextIdx);
          this.lockPointerAndStart();
        }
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
          if (this.isPlaying && !this.isVictory && !this.player.freezeControls) {
            const color = EFFECT_COLORS[this.theme].dust;
            this.jet.pressJumpKey(this.player, this.obbBlocks, e.repeat, color);
          }
          break;
        case 'Digit1':
        case 'Digit2':
        case 'Digit3':
        case 'Digit4':
        case 'Digit5':
          if (this.weapons.switchLoadoutSlot(Number(e.code.slice(-1)) - 1)) {
            this.syncAimUI();
            this.updateWeaponHUD();
          }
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

  private syncAimUI(): void {
    const spec = WEAPON_SPECS[this.weapons.currentWeapon];
    this.elSniperScope.classList.toggle('active', this.weapons.isScoped);
    this.elCrosshair.classList.toggle('aiming', this.weapons.isAiming && !this.weapons.isScoped);
    this.elCrosshair.style.setProperty('--aim-accent', spec.cssColor);
  }

  private handleFireOutcome(outcome: FireOutcome): void {
    this.stats.countShot(this.weapons.currentWeapon);
    if (WEAPON_SPECS[this.weapons.currentWeapon].drainsAllOnFire) this.jet.jetpack.drain();
    this.syncAimUI();
    this.updateWeaponHUD();
    if (this.objectives.handleShot(outcome.playerHits)) this.confirmHit();

    if (this.gameMode === 'multiplayer' && this.mp.isConnected) {
      this.mp.broadcastShot(outcome.traces);

      // Alvo não é jogador: não recebe empurrão pela rede.
      const rivalHits = outcome.playerHits.filter((hit) => !isObjectiveId(hit.targetId));
      if (rivalHits.length > 0) {
        const spec = WEAPON_SPECS[this.weapons.currentWeapon];
        // Aggregate pellet hits per target (so Shotgun point-blank stacks all hitting pellets!)
        const impulseByTarget = new Map<string, THREE.Vector3>();
        for (const hit of rivalHits) {
          const cur = impulseByTarget.get(hit.targetId) ?? new THREE.Vector3();
          cur.addScaledVector(hit.direction, spec.enemyKnockback);
          cur.y += spec.enemyPopUp;
          impulseByTarget.set(hit.targetId, cur);
        }

        impulseByTarget.forEach((imp, targetId) => {
          this.mp.sendKnockback(targetId, imp, spec.enemyStunSec, spec.id);
        });

        this.confirmHit();
      }
    }
  }

  private confirmHit(): void {
    this.audio.playHitConfirm();
    this.hitmarkerTimer = 0.22;
    this.elHitmarker.classList.add('active');
  }

  private get shotTargets(): RemotePlayerTarget[] {
    if (this.gameMode !== 'multiplayer') return this.objectives.targets;
    return this.objectives.joinTargets(this.mp.getRemoteTargets());
  }

  private buildLevelMeshes(): void {
    this.scene.remove(this.levelGroup);
    disposeGeometries(this.levelGroup);

    const meshes = this.levelMeshBuilder.build(this.obbBlocks, this.currentLevel, this.theme);
    this.levelGroup = meshes.root;
    this.movingMeshes = meshes.movingMeshes;
    this.levelMeshes = meshes;
    this.goalPortalGroup = meshes.goalPortal;
    this.levelGroup.add(this.routeMarkers.build(this.currentLevel.blocks, this.theme));
    this.scene.add(this.levelGroup);
    this.objectives.attachPortal(this.goalPortalGroup);
  }

  private syncBlockMeshes(blockTime = this.stageTime): void {
    const { traitViews, materials } = this.levelMeshes;
    syncTraitBlockViews(this.obbBlocks, traitViews, materials, blockTime);
    for (const block of this.obbBlocks) {
      if (!block.motion) continue;
      const mesh = this.movingMeshes.get(block.id);
      if (mesh) {
        mesh.position.copy(block.pos);
        mesh.quaternion.copy(block.quat);
      }
    }
  }

  public loadLevel(index: number): void {
    this.currentLevelIndex = index;
    this.applyLevel(LEVELS[index]);
  }

  private applyLevel(level: LevelDef): void {
    this.currentLevel = level;
    this.obbBlocks = createOBBBlocks(this.currentLevel.blocks);
    this.goalPosition.set(...this.currentLevel.goalPos);
    this.objectives.load(this.currentLevel.objectives ?? [], this.obbBlocks);

    this.buildLevelMeshes();
    this.voidGrid.position.y = this.currentLevel.voidY - 14;

    this.updateLevelBadge();
    this.updatePBDisplay();
    this.restartRun();
  }

  private updatePBDisplay(): void {
    if (this.isEndlessStage) {
      showEndlessClock(this.endless.timeLeft, this.endless.best);
      return;
    }
    const pb = this.getPB(this.currentLevel.id);
    this.elPb.textContent =
      pb !== null ? `PB ${pb.toFixed(3)}` : `S < ${this.currentLevel.medals.gold.toFixed(1)}`;
  }

  private respawnPlayerAtStart(): void {
    resetBlockTraits(this.obbBlocks);
    const sp: [number, number, number] = [
      this.currentLevel.spawnPos[0] + this.mpSpawnOffsetX,
      this.currentLevel.spawnPos[1],
      this.currentLevel.spawnPos[2] + this.mpSpawnOffsetZ,
    ];
    this.player.reset(sp, this.currentLevel.spawnYawDeg);
    this.weapons.reset();
    this.jet.jetpack.reset();
    this.syncAimUI();
    this.lastAttacker = null;
    this.updateWeaponHUD();
  }

  public restartRun(): void {
    this.isVictory = false;
    this.elVictory.classList.remove('visible');
    this.elCountdown.classList.add('hidden');
    this.countdownTimer = 0;
    this.player.freezeControls = false;
    this.stageTime = 0;
    this.runTimer = 0;
    this.movementEffects.clear();
    this.routeMarkers.reset();
    this.objectives.reset();
    updateOBBBlocksMotion(this.obbBlocks, 0);
    this.syncBlockMeshes();
    this.respawnPlayerAtStart();
    this.syncGhostTrack();
    this.ghost.restart(this.player);
    this.syncCamera(0.016);
    // No Infinito e no Multiplayer a tentativa é a corrida inteira, marcada na largada dela.
    if (this.gameMode !== 'multiplayer' && !this.isEndlessStage) {
      this.stats.prepareAttempt(this.soloWeaponMode, this.currentLevel.id);
    }
    if (this.isEndlessStage) showEndlessClock(this.endless.timeLeft, this.endless.best);
    else this.elTimer.textContent = '00.000';
  }

  private triggerReloadVisual(): void {
    this.reloadPopTimer = 0.34;
    this.elReloadRing.classList.remove('pulse');
    void this.elReloadRing.offsetWidth;
    this.elReloadRing.classList.add('pulse');
    this.elScreenFlash.classList.remove('knocked');
    this.flashAlpha = 0.42;
    this.elScreenFlash.style.opacity = String(this.flashAlpha);
    this.updateWeaponHUD();
  }

  private updateWeaponHUD(): void {
    const active = this.weapons.currentWeapon;
    const spec = WEAPON_SPECS[active];
    const currentAmmo = this.weapons.getAvailableShots(active);
    const slots = this.weapons.usableWeapons;
    const slotShots = slots.map(
      (wId) => `${wId}:${this.weapons.getAvailableShots(wId)}`
    );
    const shown = `${active}:${currentAmmo}|${slotShots.join('|')}`;
    if (shown === this.shownWeaponHUD) return;
    this.shownWeaponHUD = shown;

    // Com as 5 armas, só o código curto cabe numa linha.
    const isCompact = slots.length > 2;
    this.elWeaponTabs.classList.toggle('compact', isCompact);
    this.elWeaponTabs.innerHTML = '';
    slots.forEach((wId, idx) => {
      const wSpec = WEAPON_SPECS[wId];
      const shots = this.weapons.getAvailableShots(wId);
      const tab = document.createElement('div');
      tab.className = `w-tab ${wId}` + (wId === active ? ' active' : '');
      const label = isCompact ? WEAPON_UI_META[wId].code : wSpec.name;
      tab.textContent = `[${idx + 1}] ${label} · ${shots}`;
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

  private syncCooldownHUD(): void {
    const isCoolingDown = this.weapons.isCoolingDown;
    if (isCoolingDown === this.isCooldownShown) return;
    this.isCooldownShown = isCoolingDown;
    this.elAmmoPips.classList.toggle('cooling', isCoolingDown);
  }

  private freezeForResults(): void {
    this.isVictory = true;
    this.isPlaying = false;
    this.weapons.isTriggerHeld = false;
    this.weapons.cancelQueuedShot();
    this.weapons.setAiming(false);
    this.syncAimUI();
    this.audio.playVictory();
    this.audio.updateWind(0);
    document.exitPointerLock?.();
  }

  private completeSoloLevel(): void {
    this.freezeForResults();

    const finalTime = Math.max(0.001, this.runTimer);
    const isNewPB = this.savePB(this.currentLevel.id, finalTime);
    if (isNewPB) this.ghost.saveRecord(finalTime, this.player);
    this.stats.finish({ seconds: finalTime, result: 'finish', isRecord: isNewPB });
    this.updatePBDisplay();

    const medal = rankMedal(finalTime, this.currentLevel.medals);
    const elMedal = document.getElementById('vic-medal')!;
    elMedal.textContent = medal.letter;
    elMedal.className = `medal ${medal.className}`;

    const modeTag = this.soloMode.toUpperCase();
    document.getElementById('vic-title')!.textContent =
      `${this.currentLevel.code} // ${this.currentLevel.name} · ${modeTag}`;
    document.getElementById('vic-time')!.textContent = `${finalTime.toFixed(3)}s`;
    document.getElementById('vic-pb-note')!.textContent = isNewPB
      ? 'NEW PB'
      : `PB ${(this.getPB(this.currentLevel.id) ?? finalTime).toFixed(3)}s`;
    document.getElementById('vic-mp-board')!.classList.add('hidden');

    const btnRetry = document.getElementById('btn-retry') as HTMLButtonElement;
    btnRetry.disabled = false;
    btnRetry.classList.remove('hidden');
    const btnNext = document.getElementById('btn-next') as HTMLButtonElement;
    btnNext.disabled = false;
    const isLast = this.currentLevelIndex === LEVELS.length - 1;
    btnNext.innerHTML = isLast ? '<kbd>SPACE</kbd> 01' : '<kbd>SPACE</kbd> PRÓXIMA →';

    this.elVictory.classList.add('visible');
  }

  private showMultiplayerWinner(winnerName: string, players: MpPlayerInfo[]): void {
    this.freezeForResults();
    this.elCountdown.classList.add('hidden');

    document.getElementById('vic-title')!.textContent =
      `CORRIDA // ${this.currentLevel.code} ${this.currentLevel.name}`;
    document.getElementById('vic-time')!.textContent = `🏆 ${winnerName}`;
    document.getElementById('vic-medal')!.classList.add('hidden');
    document.getElementById('vic-pb-note')!.textContent = 'CHEGOU AO PORTAL PRIMEIRO!';

    const board = document.getElementById('vic-mp-board')!;
    board.classList.remove('hidden');
    renderWinnerBoard(board, players);

    const btnRetry = document.getElementById('btn-retry') as HTMLButtonElement;
    const btnNext = document.getElementById('btn-next') as HTMLButtonElement;
    btnRetry.classList.remove('hidden');
    btnRetry.disabled = !this.mp.isHost;
    btnNext.disabled = !this.mp.isHost;
    btnRetry.innerHTML = this.mp.isHost ? '<kbd>R</kbd> REVANCHE' : 'AGUARDANDO HOST';
    btnNext.innerHTML = '<kbd>SPACE</kbd> PRÓXIMO MAPA →';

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
    const hipFov = THREE.MathUtils.clamp(80 + Math.max(0, speed - 10) * 0.82, 80, 114);
    const adsFov = WEAPON_SPECS[this.weapons.currentWeapon].adsFov;
    const targetFov = this.weapons.isScoped
      ? adsFov
      : THREE.MathUtils.lerp(hipFov, adsFov, this.weapons.adsBlend);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-14 * dt));
    this.camera.updateProjectionMatrix();
  }

  private drawSpeedLines(speed: number, timeSec: number): void {
    const w = this.speedCanvas.width;
    const h = this.speedCanvas.height;
    if (this.hasSpeedLines) {
      this.speedCtx.clearRect(0, 0, w, h);
    }

    const intensity = this.weapons.isScoped
      ? 0
      : THREE.MathUtils.clamp((speed - 15) / 24, 0, 1);
    const visible = intensity > 0.02;
    if (visible !== this.hasSpeedLines) {
      this.speedCanvas.style.visibility = visible ? '' : 'hidden';
      this.hasSpeedLines = visible;
    }
    if (!visible) return;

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

  private showSpeed(kmh: number): void {
    if (kmh === this.shownSpeed) return;
    this.shownSpeed = kmh;
    this.elSpeed.textContent = String(kmh);
  }

  private showSurfaceContact(): void {
    const canJump = this.player.canJumpNow();
    const isWallContact = this.player.isTouchingSurface && !this.player.isFloorLike;
    const isReady = canJump && !isWallContact;
    const surface = `${isReady}:${isWallContact}`;
    if (surface !== this.shownSurface) {
      this.shownSurface = surface;
      this.elSurfaceInd.classList.toggle('ready', isReady);
      this.elSurfaceInd.classList.toggle('wall', isWallContact);
    }

    let contact = canJump ? 'wall' : '';
    if (this.player.isTouchingSurface) {
      contact = this.player.isFloorLike ? 'grounded' : 'wall';
    }
    if (contact !== this.shownContact) {
      this.shownContact = contact;
      this.elContactLed.className = contact;
    }
  }

  private findContactPoint(): THREE.Vector3 {
    const normal = this.player.contactNormal;
    this.effectPoint.copy(this.player.pos).addScaledVector(normal, -PLAYER_RADIUS);
    this.effectPoint.y -= PLAYER_FOOT_OFFSET * Math.max(0, normal.y);
    return this.effectPoint;
  }

  private emitLandingDust(normal: THREE.Vector3): void {
    const impactSpeed = -this.effectVelocity
      .subVectors(this.velocityBeforeUpdate, this.player.surfaceVelocity)
      .dot(normal);
    const color = EFFECT_COLORS[this.theme].dust;
    this.movementEffects.land(this.findContactPoint(), normal, impactSpeed, color);
  }

  private emitSlideSparks(dt: number): void {
    if (!this.player.isSliding || !this.player.isTouchingSurface) return;
    this.effectVelocity.subVectors(this.player.vel, this.player.surfaceVelocity);
    this.movementEffects.slide(this.findContactPoint(), this.effectVelocity, dt);
  }

  // Chamar depois do retorno: a explosão nasce à frente da câmera já na largada.
  private showFallExplosion(): void {
    this.player.getAimDirection(this.effectVelocity);
    this.player
      .getEyePosition(this.effectPoint)
      .addScaledVector(this.effectVelocity, FALL_EXPLOSION_DISTANCE);
    const robotColor = this.gameMode === 'multiplayer' ? this.mp.localColor : undefined;
    const color = robotColor
      ? this.effectColor.set(robotColor).getHex()
      : EFFECT_COLORS[this.theme].explosion;
    this.movementEffects.explode(this.effectPoint, color);
    this.elVoidFlash.animate([{ opacity: 1 }, { opacity: 0 }], FALL_FLASH_MS);
  }

  private trackStats(dt: number): void {
    const hasStarted =
      this.stats.isAttemptCounted ||
      (this.gameMode === 'multiplayer' ? !this.player.freezeControls : this.player.hasMovedOrShot);
    if (!hasStarted) return;
    // No Multiplayer a corrida segue com o menu aberto: a tentativa conta, o tempo não.
    if (this.isPlaying) this.stats.track(dt, this.player.vel.length());
    else this.stats.track(0, 0);
  }

  private animate = (now: number): void => {
    requestAnimationFrame(this.animate);
    const elapsed = (now - this.lastTime) / 1000;
    const dt = Math.min(elapsed, 0.05);
    this.lastTime = now;

    if (this.goalPortalGroup.children.length >= 3) {
      this.goalPortalGroup.children[0].rotation.z += dt * 1.4;
      this.goalPortalGroup.children[0].rotation.y += dt * 0.7;
      this.goalPortalGroup.children[1].rotation.z -= dt * 2.2;
      this.goalPortalGroup.children[1].rotation.x += dt * 1.1;
      this.goalPortalGroup.children[2].rotation.y += dt * 2.5;
      this.goalPortalGroup.children[2].position.y = Math.sin(now * 0.004) * 0.35;
    }

    // Multiplayer race countdown (3.. 2.. 1.. VAI!)
    if (this.countdownTimer > 0) {
      this.countdownTimer -= dt;
      if (this.countdownTimer > 0.35) {
        const num = Math.ceil(this.countdownTimer - 0.35);
        if (num !== this.lastCountdownInt) {
          this.lastCountdownInt = num;
          this.elCountdown.textContent = String(num);
          this.audio.playCountdownBeep(false);
        }
      } else if (this.countdownTimer > 0) {
        if (this.lastCountdownInt !== 0) {
          this.lastCountdownInt = 0;
          this.elCountdown.textContent = 'VAI!';
          this.player.freezeControls = false;
          this.audio.playCountdownBeep(true);
        }
      } else {
        this.countdownTimer = 0;
        this.player.freezeControls = false;
        this.elCountdown.classList.add('hidden');
      }
    }

    if (this.lastAttacker) {
      this.lastAttacker.timer -= dt;
      if (this.lastAttacker.timer <= 0) {
        this.lastAttacker = null;
      }
    }

    // Sair da sala e perder a conexão têm vários caminhos: o estado cobre todos.
    if (this.gameMode === 'multiplayer' && !this.mp.isConnected) this.stats.abandonAttempt();

    const runSimulation =
      (this.isPlaying && !this.isVictory) ||
      (this.gameMode === 'multiplayer' && this.mp.isConnected && this.mp.phase === 'racing' && !this.isVictory);

    if (runSimulation) {
      const startStageTime = this.stageTime;
      if (!this.player.freezeControls) {
        this.stageTime += dt;
      }

      const wasTouching = this.player.isTouchingSurface;
      this.velocityBeforeUpdate.copy(this.player.vel);
      this.positionBeforeUpdate.copy(this.player.pos);
      this.player.update(
        dt,
        this.obbBlocks,
        {
          onJump: (isWallJump) => {
            this.audio.playJump(isWallJump);
            this.stats.countJump();
          },
          onBlockContact: (block) => this.objectives.touchBlock(block.id),
          onSurfaceTouch: (_isNewTouch, normal) => {
            if (!wasTouching) this.emitLandingDust(normal);
            if (!this.weapons.isReloadLocked) this.jet.jetpack.refill();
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

      this.objectives.update(this.positionBeforeUpdate, this.player.pos, this.stageTime);
      this.trackStats(dt);
      this.syncBlockMeshes();
      this.emitSlideSparks(dt);
      this.routeMarkers.update(dt, this.player.pos);

      const isTimedRun = this.gameMode !== 'multiplayer' && !this.isEndlessStage;
      if (isTimedRun && this.player.hasMovedOrShot) {
        this.runTimer += dt;
        this.elTimer.textContent = this.runTimer.toFixed(3).padStart(6, '0');
        this.ghost.record(this.runTimer, this.player);
      }

      this.syncCamera(dt);

      this.jet.jetpack.update(dt);
      this.weapons.update(
        dt,
        this.player,
        this.camera,
        this.obbBlocks,
        this.audio,
        this.shotTargets,
        (outcome) => {
          this.handleFireOutcome(outcome);
        }
      );

      // Void fall -> back to start!
      if (this.player.pos.y < this.currentLevel.voidY || this.player.hasTouchedHazard) {
        this.stats.countFall();
        if (this.gameMode === 'multiplayer') {
          if (this.lastAttacker) {
            const { name, weapon, id } = this.lastAttacker;
            this.mp.reportVoidKO(name, weapon, id);
          }
          // Multiplayer: ONLY reset the fallen player back to start (moving blocks & rivals keep racing!)
          this.respawnPlayerAtStart();
        } else {
          this.restartRun();
        }
        this.showFallExplosion();
      }

      // Check Goal Portal
      const isAtPortal =
        this.player.pos.distanceTo(this.goalPosition) <= this.currentLevel.goalRadius + 0.65;
      if (this.objectives.tryPortal(isAtPortal, this.gameMode !== 'multiplayer')) {
        if (this.gameMode === 'multiplayer') {
          this.mp.notifyLocalGoalReached();
        } else if (this.isEndlessStage) {
          this.advanceEndlessRoom();
        } else {
          this.completeSoloLevel();
        }
      }

      const speedMs = this.player.vel.length();
      this.showSpeed(Math.round(speedMs * 3.6));
      this.audio.updateWind(speedMs);
      this.drawSpeedLines(speedMs, now * 0.001);
      this.showSurfaceContact();
    } else {
      const previewTime = now * 0.001;
      // Na pausa, as plataformas ficam onde a corrida parou.
      const blockTime = this.isRunPaused ? this.stageTime : previewTime;
      updateOBBBlocksMotion(this.obbBlocks, blockTime);
      this.syncBlockMeshes(blockTime);
      this.audio.updateWind(0);
    }

    // Fora da simulação: o relógio do Infinito não para com o menu aberto. O tempo é o real,
    // sem o teto do `dt`, para a aba escondida não segurar a corrida.
    if (this.isEndlessRunUnderway) this.updateEndlessClock(elapsed);

    if (this.elMenu.classList.contains('visible') || this.elMp.classList.contains('visible')) {
      this.weaponPreviewer.renderFrame(dt);
    }

    // Uma sala por quadro: a geração à frente não trava a corrida.
    if (this.isEndlessStage) this.endless.fillBuffer();

    // Sync P2P Multiplayer avatars & packets even while menu is open during an active race!
    if (this.gameMode === 'multiplayer' && this.mp.isConnected) {
      this.mp.update(
        dt,
        this.player.pos,
        this.player.vel,
        this.player.yaw,
        this.player.pitch,
        this.weapons.currentWeapon,
        this.player.isSliding
      );
    }

    if (this.reloadPopTimer > 0) {
      this.reloadPopTimer -= dt;
      if (this.reloadPopTimer <= 0) {
        this.elReloadRing.classList.remove('pulse');
      }
    }
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) {
        this.elHitmarker.classList.remove('active');
      }
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.8);
      this.elScreenFlash.style.opacity = String(this.flashAlpha);
    }

    this.syncCooldownHUD();
    this.jet.syncHud();
    this.objectives.animate(dt, this.camera.position);
    this.movementEffects.update(dt);
    const isSoloRun = this.isPlaying && !this.isVictory && this.gameMode !== 'multiplayer';
    this.ghost.update(isSoloRun, this.runTimer, dt);

    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.weapons.viewScene, this.weapons.viewCamera);
  };
}

new VoidkickGame();
