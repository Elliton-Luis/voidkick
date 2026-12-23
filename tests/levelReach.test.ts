import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SynthAudio } from '../src/audio';
import { resetBlockTraits } from '../src/blockTraits';
import { Jetpack } from '../src/jetpack';
import { LEVELS } from '../src/levels';
import { ObjectiveRun } from '../src/objectiveRun';
import { createOBBBlocks, raycastOBBBlocks, updateOBBBlocksMotion, updateSingleOBBMotion } from '../src/physics';
import { PlayerController } from '../src/player';
import { createSeededRandom, mixSeed, RandomSource } from '../src/seededRandom';
import { LevelDef, ObjectiveDef, OBBBlock, WeaponId } from '../src/types';
import { WEAPON_SPECS, WeaponSystem } from '../src/weapons';
import { islandUnder } from './islands';

/**
 * Task 23 comp. 5. Um piloto automático joga com PlayerController, armas e jato reais.
 * Cada tentativa é determinada pelo número dela: as tabelas guardam a que já funcionou, e o teste
 * só a repete. Se a fase mudou e ela falhar, o teste procura outra.
 */
type Pair = [WeaponId, WeaponId] | null; // null = Speed
const WEAKEST_PAIR: Pair = ['pistol', 'smg'];
const CORE_PAIR: Pair = ['revolver', 'pistol'];
const SEARCH_LIMIT = 4000;
const DIRECT_FLIGHTS = 12;
const TARGET_RANGE = 45;
const DT = 1 / 60;
const FLIGHT_LIMIT_SEC = 16;

// Uma linha por fase: a tentativa de cada vão e de cada núcleo, na ordem.
const CONTEST_GAPS: number[][] = [
  [1,1,1,1,1,1,4],
  [1,1,3,1,3,1,1,1],
  [1,1,1,1,3,1,1,1,1],
  [1,1,1,1,4,4,1,1],
  [1,1,1,1,3,4,1],
  [1,1,1,4,1,3,1,4],
  [1,1,1,1,1,1,1,1,1,1,4],
  [1,1,1,1,153,4,1,1,1,1],
  [1,1,1,4,3,3,1,1],
  [1,1,1,5,1,11,3,3,3,4,4],
];
const SPEED_GAPS: number[][] = [
  [1,3,1,1,1,1,4],
  [2,1,3,3,3,1,1,3],
  [1,1,3,1,3,1,3,1,3],
  [2,1,4,1,4,4,1,3],
  [1,1,3,3,3,4,3],
  [1,1,3,4,1,3,1,4],
  [1,1,3,1,1,1,3,1,1,1,4],
  [1,1,1,1,153,4,1,3,3,1],
  [1,3,2,4,1,3,1,1],
  [1,1,1,5,3,11,1,3,3,4,4],
];
const CORES: number[][] = [
  [3,1],
  [9,4],
  [12,3,20],
  [7,3,15],
  [7,3,7,3],
  [6,3,9,1],
  [20,18,20,3,2],
  [4,3,6,9,3],
  [7,3,17,1,9,3],
  [6,7,2,3,2,2,16],
];

const audio = new Proxy({}, { get: () => () => {} }) as SynthAudio;
const camera = new THREE.PerspectiveCamera();
let effectsRandom: RandomSource = createSeededRandom(1);

beforeAll(() => {
  vi.stubGlobal('window', { innerWidth: 800, innerHeight: 600 });
  vi.spyOn(Math, 'random').mockImplementation(() => effectsRandom());
});
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** `take`: núcleo da ilha, que tem de estar pego quando o piloto pousa nela. */
type Leg = { core: ObjectiveDef } | { block: number; take?: ObjectiveDef };
interface Plan {
  startTime: number; durations: number[]; margin: number; aimUp: number; apex: number; jumpAt: number;
  spot: number; useJet: boolean; gate: number; useSniper: boolean; coast: boolean;
}
interface World { level: LevelDef; blocks: OBBBlock[]; route: number[]; }

function createWorld(level: LevelDef): World {
  const route = level.blocks.flatMap((b, i) => (b.isShortcut || b.kind === 'hazard' ? [] : [i]));
  return { level, blocks: createOBBBlocks(level.blocks), route };
}

function createPlan(random: RandomSource, legs: number, from: OBBBlock): Plan {
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
  let startTime = Math.floor(random() * 40) * 0.25;
  // Espera o bloco de saída estar presente, como o jogador faria.
  const trait = from.trait;
  if (trait?.type === 'blink') {
    const cycle = trait.solidSec + trait.goneSec;
    startTime = 0.05 + cycle * pick([1, 2, 3]) - (trait.phaseSec ?? 0) + random() * 0.8;
  }
  return {
    startTime,
    durations: Array.from({ length: legs }, () => pick([1.3, 1.8, 2.3, 2.9, 3.6, 4.4, 5.5])),
    margin: pick([0.35, 0.55, 0.75, 0.95]), aimUp: pick([1, 1, 0.3, -0.2]), apex: pick([0, 0, 7, 14, -6]),
    jumpAt: pick([0.3, 0.3, 0.8, 1.4]), spot: pick([0, 0.6, 1]), useJet: random() < 0.8,
    gate: pick([99, 99, 2, -5, -11]), useSniper: random() < 0.4, coast: random() < 0.3,
  };
}

function placeOnBlock(player: PlayerController, world: World, id: number, spot: number, toward: THREE.Vector3) {
  const block = world.blocks[id];
  if (block.kind === 'start') return player.reset(world.level.spawnPos, world.level.spawnYawDeg);
  const inside = toward.clone().sub(block.pos).applyQuaternion(block.invQuat);
  const limit = (value: number, half: number) => THREE.MathUtils.clamp(value, -half * 0.7, half * 0.7) * spot;
  const top = new THREE.Vector3(limit(inside.x, block.halfSize.x), block.halfSize.y, limit(inside.z, block.halfSize.z))
    .applyQuaternion(block.quat)
    .add(block.pos);
  player.reset([top.x, top.y + 1, top.z], 0);
}

/** Ponto de pouso no bloco, no instante previsto da chegada. */
function predictLanding(block: OBBBlock, time: number, aimUp: number): THREE.Vector3 {
  const probe = { ...block, pos: block.pos.clone(), quat: block.quat.clone(), invQuat: block.invQuat.clone(),
    linearVel: new THREE.Vector3(), angularVel: new THREE.Vector3() };
  updateSingleOBBMotion(probe, time);
  const point = new THREE.Vector3(0, probe.halfSize.y * aimUp, 0).applyQuaternion(probe.quat).add(probe.pos);
  point.y += 1;
  return point;
}

/** A maior arma que não passa da correção pedida; se nenhuma cabe, a mais fraca. */
function chooseWeapon(weapons: WeaponSystem, plan: Plan, correction: number, isContest: boolean): WeaponId | null {
  const ready = weapons.usableWeapons
    .filter((id) => (id !== 'sniper' || plan.useSniper) && weapons.getAvailableShots(id) > 0)
    .map((id) => ({ id, impulse: WEAPON_SPECS[id].recoilImpulse * (isContest ? 1 : 1.35) }))
    .sort((a, b) => a.impulse - b.impulse);
  const fitting = ready.filter((w) => w.impulse * plan.margin <= correction).pop();
  return (fitting ?? (correction > 4 ? ready[0] : undefined))?.id ?? null;
}

/** Joga as pernas em ordem. `true` = cumpriu todas sem cair. */
function fly(world: World, pair: Pair, plan: Plan, from: number, legs: Leg[], observer?: ObjectiveRun): boolean {
  const { blocks, level } = world;
  resetBlockTraits(blocks);
  updateOBBBlocksMotion(blocks, plan.startTime);
  const player = new PlayerController();
  const jet = new Jetpack();
  const weapons = new WeaponSystem(new THREE.Scene(), pair ?? undefined);
  weapons.setMode(pair ? 'contest' : 'speed');
  player.mode = pair ? 'contest' : 'speed';
  const drainOnShot = () => {
    if (WEAPON_SPECS[weapons.currentWeapon].drainsAllOnFire) jet.drain();
  };
  const pickup = new ObjectiveRun();
  const loadLeg = (leg: Leg) => pickup.load('core' in leg ? [leg.core] : leg.take ? [leg.take] : []);
  loadLeg(legs[0]);
  const callbacks = {
    onJump: () => {},
    onSlideBoost: () => {},
    onBlockContact: (block: OBBBlock) => {
      pickup.touchBlock(block.id);
      observer?.touchBlock(block.id);
    },
    onSurfaceTouch: () => {
      if (!weapons.isReloadLocked) jet.refill();
      weapons.tryTouchReload(audio);
    },
  };

  let time = plan.startTime;
  const first = legs[0];
  const toward = 'core' in first ? new THREE.Vector3(...first.core.pos) : blocks[first.block].pos.clone();
  placeOnBlock(player, world, from, plan.spot, toward);
  const before = new THREE.Vector3();
  let index = 0;
  let legStart = time;
  let hasJumped = false;
  let lastJump = -1;
  while (time - plan.startTime < FLIGHT_LIMIT_SEC) {
    const leg = legs[index];
    const duration = plan.durations[index];
    const remaining = Math.max(0.55, legStart + duration - time);
    const goal = 'core' in leg
      ? new THREE.Vector3(...leg.core.pos)
      : predictLanding(blocks[leg.block], time + remaining, plan.aimUp);
    if (index === 0 && legStart + duration - time > duration * 0.5) goal.y += plan.apex;

    const need = goal.sub(player.pos).divideScalar(remaining);
    need.y += 5.3 * remaining;
    const delta = need.clone().sub(player.vel);
    const [dx, dz] = [need.x - player.vel.x, need.z - player.vel.z];
    player.keys.forward = Math.hypot(dx, dz) > 0.8;
    if (player.keys.forward) player.yaw = Math.atan2(-dx, -dz);

    const isLaunched = time >= plan.startTime + plan.jumpAt;
    if (isLaunched && player.canJumpNow() && time - lastJump > 0.5) {
      player.queueJump();
      hasJumped = true;
      lastJump = time;
    }
    // Guarda as cargas na ida ao núcleo, para a volta.
    const isSaving = plan.coast && index === 0 && legs.length > 1;
    if (isLaunched && hasJumped && time - lastJump > 0.05) {
      const correction = delta.length();
      const weapon = chooseWeapon(weapons, plan, correction, pair !== null);
      // Só atira quando o ar sozinho não resolve: falta altura, falta velocidade ou precisa frear.
      const isWorthIt = !isSaving &&
        ((delta.y > 3 && player.vel.y < plan.gate) || (Math.hypot(need.x, need.z) > 10.5 && correction > 5) || correction > 16);
      if (weapon && isWorthIt) {
        if (weapons.currentWeapon !== weapon) weapons.switchLoadoutSlot(weapons.usableWeapons.indexOf(weapon));
        if (!weapons.isCoolingDown) {
          const aim = delta.clone().negate().normalize();
          const { yaw, pitch } = player;
          player.pitch = Math.asin(THREE.MathUtils.clamp(aim.y, -1, 1));
          player.yaw = Math.atan2(-aim.x, -aim.z);
          player.kickPitch = 0;
          weapons.fireOnce(player, camera, blocks, audio, []);
          drainOnShot();
          player.yaw = yaw;
          player.pitch = pitch;
        }
      } else if (!weapon && plan.useJet && delta.y > 5 && !isSaving) {
        jet.tryFire(player, blocks);
      }
    }

    before.copy(player.pos);
    player.update(DT, blocks, callbacks, time);
    time += DT;
    jet.update(DT);
    weapons.update(DT, player, camera, blocks, audio, [], drainOnShot);
    observer?.update(before, player.pos, time);
    if (player.pos.y < level.voidY || player.hasTouchedHazard) return false;

    const hasPicked = pickup.update(before, player.pos, time);
    const isDone = 'core' in leg
      ? hasPicked
      : isLaunched && hasJumped && player.isTouchingSurface && player.lastTouchedBlockId === leg.block &&
        pickup.isComplete;
    if (!isDone) continue;
    if (++index === legs.length) return true;
    loadLeg(legs[index]);
    legStart = time;
  }
  return false;
}

/** Repete a tentativa gravada; se ela falhar, procura outra. Devolve a que funcionou ou `null`. */
function findAttempt(saved: number | undefined, run: (attempt: number, random: RandomSource) => boolean): number | null {
  const tries = (attempt: number) => {
    effectsRandom = createSeededRandom(mixSeed(99, attempt));
    return run(attempt, createSeededRandom(mixSeed(1234, attempt)));
  };
  if (saved !== undefined && tries(saved)) return saved;
  for (let attempt = 1; attempt <= SEARCH_LIMIT; attempt++) if (tries(attempt)) return attempt;
  return null;
}

/** Os três blocos da rota mais perto do ponto. */
function nearestBlocks({ blocks, route }: World, pos: [number, number, number]) {
  const point = new THREE.Vector3(...pos);
  return route
    .map((id, step) => ({ id, step, distance: blocks[id].basePos.distanceTo(point) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3);
}

function crossGaps(world: World, pair: Pair, saved: number[] = []) {
  return world.route.slice(1).map((to, gap) => {
    const from = world.route[gap];
    return findAttempt(saved[gap], (_attempt, random) =>
      fly(world, pair, createPlan(random, 1, world.blocks[from]), from, [{ block: to }]),
    );
  });
}

/** Sai de um bloco vizinho, pega o núcleo (pousando na ilha, se houver) e pousa num bloco vizinho. */
function fetchCores(world: World, saved: number[] = []) {
  const cores = (world.level.objectives ?? []).filter((o) => o.kind === 'core');
  return cores.map((core, i) => {
    const island = islandUnder(world.level.blocks, core);
    const take: Leg = island ? { block: world.level.blocks.indexOf(island), take: core } : { core };
    const near = nearestBlocks(world, core.pos);
    return findAttempt(saved[i], (attempt, random) => {
      const from = near[attempt % 2];
      const step = from.step + [1, 0, -1][Math.floor(attempt / 2) % 3];
      const to = world.route[THREE.MathUtils.clamp(step, 0, world.route.length - 1)];
      return fly(world, CORE_PAIR, createPlan(random, 2, world.blocks[from.id]), from.id, [take, { block: to }]);
    });
  });
}

/** Há um instante e um ponto em cima de um bloco vizinho que vê o alvo a até 45 m. */
function canShoot(world: World, target: ObjectiveDef): boolean {
  const { blocks } = world;
  const point = new THREE.Vector3(...target.pos);
  const spots = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1], [1, 0], [-1, 0]];
  return nearestBlocks(world, target.pos).some(({ id }) =>
    Array.from({ length: 24 }, (_, i) => i * 0.5).some((time) => {
      resetBlockTraits(blocks);
      updateOBBBlocksMotion(blocks, time);
      const block = blocks[id];
      if (!block.isSolid) return false;
      return spots.some(([x, z]) => {
        const eye = new THREE.Vector3(x * block.halfSize.x * 0.85, block.halfSize.y, z * block.halfSize.z * 0.85)
          .applyQuaternion(block.quat)
          .add(block.pos);
        eye.y += 1.6;
        const direction = point.clone().sub(eye);
        const distance = direction.length();
        return distance <= TARGET_RANGE && !raycastOBBBlocks(eye, direction.normalize(), distance, blocks);
      });
    }),
  );
}

const CASES = LEVELS.map((level, i) => [i + 1, level] as const);
const failuresOf = (found: (number | null)[]) => found.flatMap((attempt, i) => (attempt === null ? [i] : []));

describe('task 23 comp. 5: cada vão da rota é vencido', () => {
  it.each(CASES)('fase %i no Contest com pistola e SMG', (number, level) => {
    expect(failuresOf(crossGaps(createWorld(level), WEAKEST_PAIR, CONTEST_GAPS[number - 1]))).toEqual([]);
  }, 120_000);

  it.each(CASES)('fase %i no Speed', (number, level) => {
    expect(failuresOf(crossGaps(createWorld(level), null, SPEED_GAPS[number - 1]))).toEqual([]);
  }, 120_000);
});

describe('task 23 comp. 5: cada objetivo é alcançável de um bloco vizinho', () => {
  it.each(CASES)('fase %i: cada núcleo com revólver e pistola (task 24: pousa na ilha)', (number, level) => {
    expect(failuresOf(fetchCores(createWorld(level), CORES[number - 1]))).toEqual([]);
  }, 120_000);

  it.each(CASES)('fase %i: cada alvo tem linha de tiro a até 45 m', (_number, level) => {
    const world = createWorld(level);
    const hidden = (level.objectives ?? []).filter((o) => o.kind === 'target' && !canShoot(world, o));

    expect(hidden).toEqual([]);
  });
});

describe('task 23: o voo direto da largada ao portal não abre o portal', () => {
  it.each(CASES)('fase %i', (_number, level) => {
    const world = createWorld(level);
    const run = new ObjectiveRun();
    const [start, goal] = [world.route[0], world.route[world.route.length - 1]];
    const pairs: Pair[] = [WEAKEST_PAIR, CORE_PAIR, null];

    const opened = Array.from({ length: DIRECT_FLIGHTS }, (_, i) => i).filter((i) => {
      run.load(level.objectives ?? []);
      effectsRandom = createSeededRandom(mixSeed(99, i));
      const plan = createPlan(createSeededRandom(mixSeed(4321, i)), 1, world.blocks[start]);
      plan.durations = [[3, 4, 5.5, 7][i % 4]];
      fly(world, pairs[i % 3], plan, start, [{ block: goal }], run);
      return run.isComplete;
    });

    expect(opened).toEqual([]);
  }, 30_000);
});
