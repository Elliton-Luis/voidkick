import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { measureSpan } from '../src/endlessExtents';
import { generateEndlessRoom } from '../src/endlessRoom';
import { createOBBBlocks, updateOBBBlocksMotion } from '../src/physics';
import { PlayerController } from '../src/player';
import { OBBBlock } from '../src/types';
import { WEAPON_SPECS } from '../src/weapons';

const DT = 1 / 60;
const DEG = Math.PI / 180;
// Lista curta: momento de saida (plataformas moveis), elevacao do voo e atraso do tiro.
// Na ordem das tentativas que mais acertam, para a busca terminar cedo.
const START_TIMES = [0, 1.2, 2.4, 3.6];
const ELEVATIONS = [20, 5, -10, 35, 50, 65, 80];
const SHOT_DELAYS = [0.9, 0.05, 0.45];
const LEADS = [0, 1.5];
const WEAPONS = ['revolver', 'sniper'] as const;
const MAX_SECONDS = 3.5;
// Desvio de barreira: o primeiro tiro sai para o lado e o segundo, da outra arma, volta ao destino.
const DETOUR_YAWS = [-20, 20, -35, 35, 0];
const DETOUR_WAITS = [0.6, 1.1];
const RETURN_ELEVATIONS = [20, -10, 45];
const RETURN_YAWS = [0, 15, -15];

interface Attempt {
  from: number;
  firstTarget: number;
  startTime: number;
  elevation: number;
  delay: number;
  lead: number;
  weapon: (typeof WEAPONS)[number];
  /** Pousar numa ilha não conta como vencer o vão. */
  islandIds: Set<number>;
  yawOffset?: number;
  second?: { wait: number; elevation: number; yawOffset: number };
}

/** Pula da borda do bloco de origem, atira e diz se tocou o destino (ou alem dele). */
function lands(blocks: OBBBlock[], floorY: number, a: Attempt): boolean {
  let landed = false;
  let left = false;
  const callbacks = {
    onJump: () => {},
    onSlideBoost: () => {},
    onSurfaceTouch: (_new: boolean, _normal: THREE.Vector3, block: OBBBlock) => {
      if (left && block.kind !== 'hazard' && !a.islandIds.has(block.id) && block.id >= a.firstTarget) landed = true;
    },
  };
  updateOBBBlocksMotion(blocks, a.startTime);
  const source = blocks[a.from];
  const player = new PlayerController();
  player.mode = 'speed';
  const top = new THREE.Box3(source.halfSize.clone().negate(), source.halfSize.clone())
    .applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(source.quat)).max.y;
  player.pos.set(source.pos.x, source.pos.y + top + 0.95, source.pos.z);

  let time = a.startTime;
  const step = () => {
    player.update(DT, blocks, callbacks, time);
    time += DT;
  };
  // Assenta no bloco de origem.
  for (let i = 0; i < 90 && !player.isTouchingSurface; i++) step();

  const aimAt = () => {
    updateOBBBlocksMotion(blocks, time + a.lead);
    const target = blocks[a.firstTarget].pos;
    const yaw = Math.atan2(-(target.x - player.pos.x), -(target.z - player.pos.z));
    updateOBBBlocksMotion(blocks, time);
    return yaw;
  };
  player.yaw = aimAt();
  player.keys.forward = true;
  // Corre ate a borda (ou 1,2 s) e pula.
  for (let i = 0; i < 72 && player.isTouchingSurface; i++) step();
  if (!player.canJumpNow()) return false;
  player.queueJump();
  step();
  left = true;

  const shots = [{ at: a.delay, elevation: a.elevation, yawOffset: a.yawOffset ?? 0, weapon: a.weapon }];
  if (a.second) {
    const other = a.weapon === 'revolver' ? 'sniper' : 'revolver';
    shots.push({ ...a.second, at: a.delay + a.second.wait, weapon: other });
  }
  let flight = 0;
  while (flight < MAX_SECONDS && !landed && !player.hasTouchedHazard && (player.vel.y > 0 || player.pos.y > floorY)) {
    if (shots.length && flight >= shots[0].at) {
      const shot = shots.shift()!;
      const spec = WEAPON_SPECS[shot.weapon];
      player.yaw = aimAt() + shot.yawOffset * DEG;
      const elevation = shot.elevation * DEG;
      // O coice empurra para o lado contrario da mira.
      const aim = new THREE.Vector3(
        Math.sin(player.yaw) * Math.cos(elevation),
        -Math.sin(elevation),
        Math.cos(player.yaw) * Math.cos(elevation),
      );
      player.applyWeaponRecoil(aim, spec.recoilImpulse, spec.fallSaveFactor, spec.ballisticLockSec);
    }
    step();
    flight += DT;
  }
  // Tocar em barreira vale como cair.
  return landed && !player.hasTouchedHazard;
}

/** Altura abaixo da qual, caindo, o jogador nao toca mais o destino nem o que vem depois. */
function floorOf(blocks: OBBBlock[], firstTarget: number, islandIds: Set<number>): number {
  const lows = blocks
    .slice(firstTarget)
    .filter((b) => b.kind !== 'hazard' && !islandIds.has(b.id))
    .map((b) => b.basePos.y - Math.abs(b.motion?.offset?.[1] ?? 0) - b.boundingRadius);
  return Math.min(...lows) - 2;
}

function crosses(
  blocks: OBBBlock[], from: number, firstTarget: number, hasBarrier: boolean, islandIds: Set<number>,
): boolean {
  const floorY = floorOf(blocks, firstTarget, islandIds);
  // Com origem e destino parados, outro momento de saida ou outra antecipacao repete a tentativa.
  const moves = [blocks[from], blocks[firstTarget]].some((b) => b.motion || b.trait);
  const startTimes = moves ? START_TIMES : [0];
  const leads = blocks[firstTarget].motion ? LEADS : [0];
  const attempts: Attempt[] = [];
  for (const weapon of WEAPONS)
    for (const startTime of startTimes)
      for (const lead of leads)
        for (const elevation of ELEVATIONS)
          for (const delay of SHOT_DELAYS) attempts.push({ from, firstTarget, startTime, elevation, delay, lead, weapon, islandIds });
  if (attempts.some((attempt) => lands(blocks, floorY, attempt))) return true;
  // Sem barreira neste vão, um tiro tem de bastar.
  if (!hasBarrier) return false;
  return attempts.some((attempt) =>
    DETOUR_YAWS.some((yawOffset) =>
      DETOUR_WAITS.some((wait) =>
        RETURN_ELEVATIONS.some((elevation) =>
          RETURN_YAWS.some((back) =>
            lands(blocks, floorY, { ...attempt, yawOffset, second: { wait, elevation, yawOffset: back } }),
          ),
        ),
      ),
    ),
  );
}

function failedGaps(seed: number, roomNumber: number): string[] {
  const { level, shapes } = generateEndlessRoom(seed, roomNumber);
  // As barreiras vão para o fim: os índices da rota ficam seguidos e a chegada é o último deles.
  const route = level.blocks.filter((b) => b.kind !== 'hazard' && !b.isShortcut);
  const islands = level.blocks.filter((b) => b.isShortcut);
  const barriers = level.blocks.filter((b) => b.kind === 'hazard');
  // As ilhas ficam no fim: são obstáculo real, mas não são trecho da rota.
  const blocks = createOBBBlocks([...route, ...barriers, ...islands]);
  const islandIds = new Set(islands.map((_, i) => route.length + barriers.length + i));
  // Primeiro indice de cada trecho: inicio, formatos, chegada.
  const names = ['start', ...shapes, 'goal'];
  const firsts = [0];
  let next = 1;
  for (const shape of shapes) {
    firsts.push(next);
    next += shape === 'ramp' ? 2 : 1;
  }
  firsts.push(next);

  /** A barreira está no vão: o centro dela fica entre os dois trechos, no eixo Z. */
  const isBlocked = (i: number): boolean => {
    const nearZ = measureSpan(route.slice(firsts[i - 1], firsts[i]), 2).min;
    const farZ = measureSpan(route.slice(firsts[i], firsts[i + 1] ?? route.length), 2).max;
    return barriers.some((b) => b.pos[2] < nearZ && b.pos[2] > farZ);
  };

  const failed: string[] = [];
  for (let i = 1; i < firsts.length; i++) {
    if (!crosses(blocks, firsts[i] - 1, firsts[i], isBlocked(i), islandIds)) {
      failed.push(`seed ${seed} sala ${roomNumber} vao ${i} (${names[i - 1]} -> ${names[i]})`);
    }
  }
  return failed;
}

describe('task 11: cada vao e vencido com pulo e coice; o desvio de barreira usa dois tiros', () => {
  // Tempo limite largo: um vao impossivel reprova com o nome dele, e nao por tempo.
  it.each([1, 8, 21, 60])('sala %i', (roomNumber) => {
    expect([1, 2].flatMap((seed) => failedGaps(seed, roomNumber))).toEqual([]);
  }, 90_000);
});
