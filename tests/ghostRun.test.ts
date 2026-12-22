import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GhostRun } from '../src/ghostRun';
import { PlayerController } from '../src/player';

type Mode = 'contest' | 'speed';
let items: Map<string, string>;

const fail = () => {
  throw new Error('SecurityError');
};

beforeEach(() => {
  items = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

function fakeButton() {
  let click = () => {};
  const element = {
    textContent: '',
    setAttribute() {},
    addEventListener: (_name: string, listener: () => void) => (click = listener),
  };
  return { element: element as unknown as HTMLButtonElement, click: () => click() };
}

function setup() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 500, 0);
  const renderer = { compile() {}, compileAsync: () => Promise.resolve() } as unknown as THREE.WebGLRenderer;
  const button = fakeButton();
  const ghost = new GhostRun(scene, renderer, camera, button.element);
  const player = { pos: new THREE.Vector3(), yaw: 0, hasMovedOrShot: true };
  return { scene, ghost, button, player: player as unknown as PlayerController };
}

type Game = ReturnType<typeof setup>;

// Corre 2 s em linha reta: x = 10 t, na faixa z dada.
function run({ ghost, player }: Game, z: number): void {
  player.pos.set(0, 0, z); // o jogo reinicia com o jogador na largada
  ghost.restart(player);
  for (let k = 0; k < 30; k++) {
    player.pos.set((10 * k) / 15, 0, z);
    ghost.record(k / 15, player);
  }
  player.pos.set(20, 0, z);
}

function saveRun(game: Game, z: number, mode: Mode = 'contest', levelId = 'lvl_1'): void {
  game.ghost.selectTrack(mode, levelId);
  run(game, z);
  game.ghost.saveRecord(2, game.player);
}

const isRobotShown = ({ scene }: Game) => scene.children.some((child) => child.visible);

function readRobot(game: Game, runTime: number): THREE.Vector3 {
  game.ghost.update(true, runTime, 1 / 60);
  expect(isRobotShown(game)).toBe(true);
  return game.scene.children[0].position;
}

describe('task 05 comp. 7 e 10: quando o robo aparece', () => {
  it('sem fantasma gravado nao cria o robo, nem com a corrida em andamento', () => {
    const game = setup();
    game.ghost.selectTrack('contest', 'lvl_1');
    run(game, 0);

    game.ghost.update(true, 1, 1 / 60);

    expect(game.scene.children).toEqual([]);
  });

  it('depois do recorde salvo cria o robo uma vez so', () => {
    const game = setup();
    saveRun(game, 10);
    readRobot(game, 1);
    const [robot] = game.scene.children;

    saveRun(game, 20, 'speed', 'lvl_2');
    readRobot(game, 1);

    expect(game.scene.children).toEqual([robot]);
  });

  it.each([
    ['multiplayer (selectTrack null)', (game: Game) => game.ghost.selectTrack(null, 'lvl_1'), true],
    ['corrida fora de cena (menu ou vitoria)', () => {}, false],
  ])('%s esconde o robo', (_name, change, isRunVisible) => {
    const game = setup();
    saveRun(game, 10);
    readRobot(game, 1);

    change(game);
    game.ghost.update(isRunVisible, 1, 1 / 60);

    expect(isRobotShown(game)).toBe(false);
  });
});

describe('task 05 comp. 8: reinicio e troca', () => {
  it('segue o cronometro, e o reinicio volta ao comeco', () => {
    const game = setup();
    saveRun(game, 10);
    expect(readRobot(game, 1.5).x).toBeCloseTo(15, 1);

    game.ghost.restart(game.player);

    expect(readRobot(game, 0).x).toBeCloseTo(0, 1);
  });

  it('o reinicio zera a gravacao em andamento', () => {
    const game = setup();
    game.ghost.selectTrack('contest', 'lvl_1');
    run(game, 500);

    run(game, 10);
    game.ghost.saveRecord(2, game.player);

    expect(readRobot(game, 1).z).toBeCloseTo(10, 1);
  });

  it('trocar de fase ou de modo troca o fantasma', () => {
    const game = setup();
    saveRun(game, 10, 'contest', 'lvl_1');
    saveRun(game, 20, 'contest', 'lvl_2');
    saveRun(game, 30, 'speed', 'lvl_1');
    const readZ = (mode: Mode, levelId: string) => {
      game.ghost.selectTrack(mode, levelId);
      return Math.round(readRobot(game, 1).z);
    };

    expect([readZ('contest', 'lvl_1'), readZ('contest', 'lvl_2'), readZ('speed', 'lvl_1')]).toEqual([10, 20, 30]);
    game.ghost.selectTrack('speed', 'lvl_2');
    game.ghost.update(true, 1, 1 / 60);
    expect(isRobotShown(game)).toBe(false);
  });
});

describe('task 05 comp. 11: botao', () => {
  it('vem ligado, grava OFF e ON em voidkick_ghost_on e OFF esconde o robo', () => {
    const game = setup();
    saveRun(game, 10);
    expect(game.button.element.textContent).toBe('FANTASMA: ON');

    game.button.click();
    game.ghost.update(true, 1, 1 / 60);

    expect([game.button.element.textContent, isRobotShown(game)]).toEqual(['FANTASMA: OFF', false]);
    expect(items.has('voidkick_ghost_on')).toBe(true);
    expect(setup().button.element.textContent).toBe('FANTASMA: OFF');
    game.button.click();
    expect(setup().button.element.textContent).toBe('FANTASMA: ON');
    readRobot(game, 1);
  });

  it('localStorage que lanca ao ler e ao gravar nao quebra nada', () => {
    vi.stubGlobal('localStorage', { getItem: fail, setItem: fail, removeItem: fail });

    const game = setup();
    saveRun(game, 10);
    game.ghost.update(true, 1, 1 / 60);
    game.button.click();

    expect(game.button.element.textContent).toBe('FANTASMA: OFF');
  });
});
