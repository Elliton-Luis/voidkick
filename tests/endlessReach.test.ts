import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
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

interface Attempt {
  from: number;
  firstTarget: number;
  startTime: number;
  elevation: number;
  delay: number;
  lead: number;
  weapon: (typeof WEAPONS)[number];
}

/** Pula da borda do bloco de origem, atira uma vez e diz se tocou o destino (ou alem dele). */
function lands(blocks: OBBBlock[], floorY: number, a: Attempt): boolean {
  let landed = false;
  let left = false;
  const callbacks = {
    onJump: () => {},
    onSlideBoost: () => {},
    onSurfaceTouch: (_new: boolean, _normal: THREE.Vector3, block: OBBBlock) => {
      if (left && block.id >= a.firstTarget) landed = true;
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

  const spec = WEAPON_SPECS[a.weapon];
  let flight = 0;
  let fired = false;
  while (flight < MAX_SECONDS && !landed && (player.vel.y > 0 || player.pos.y > floorY)) {
    if (!fired && flight >= a.delay) {
      fired = true;
      player.yaw = aimAt();
      const elevation = a.elevation * DEG;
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
  return landed;
}

/** Altura abaixo da qual, caindo, o jogador nao toca mais o destino nem o que vem depois. */
function floorOf(blocks: OBBBlock[], firstTarget: number): number {
  const lows = blocks
    .slice(firstTarget)
    .map((b) => b.basePos.y - Math.abs(b.motion?.offset?.[1] ?? 0) - b.boundingRadius);
  return Math.min(...lows) - 2;
}

function crosses(blocks: OBBBlock[], from: number, firstTarget: number): boolean {
  const floorY = floorOf(blocks, firstTarget);
  // Com origem e destino parados, outro momento de saida ou outra antecipacao repete a tentativa.
  const moves = Boolean(blocks[from].motion || blocks[firstTarget].motion);
  const startTimes = moves ? START_TIMES : [0];
  const leads = blocks[firstTarget].motion ? LEADS : [0];
  for (const weapon of WEAPONS)
    for (const startTime of startTimes)
      for (const lead of leads)
        for (const elevation of ELEVATIONS)
          for (const delay of SHOT_DELAYS) {
            if (lands(blocks, floorY, { from, firstTarget, startTime, elevation, delay, lead, weapon })) return true;
          }
  return false;
}

function failedGaps(seed: number, roomNumber: number): string[] {
  const { level, shapes } = generateEndlessRoom(seed, roomNumber);
  const blocks = createOBBBlocks(level.blocks);
  // Primeiro indice de cada trecho: inicio, formatos, chegada.
  const names = ['start', ...shapes, 'goal'];
  const firsts = [0];
  let next = 1;
  for (const shape of shapes) {
    firsts.push(next);
    next += shape === 'ramp' ? 2 : 1;
  }
  firsts.push(next);

  const failed: string[] = [];
  for (let i = 1; i < firsts.length; i++) {
    if (!crosses(blocks, firsts[i] - 1, firsts[i])) {
      failed.push(`seed ${seed} sala ${roomNumber} vao ${i} (${names[i - 1]} -> ${names[i]})`);
    }
  }
  return failed;
}

describe('task 11: cada vao e vencido com pulo e coice de uma arma', () => {
  // Tempo limite largo: um vao impossivel reprova com o nome dele, e nao por tempo.
  it.each([1, 8, 21, 60])('sala %i', (roomNumber) => {
    expect([1, 2].flatMap((seed) => failedGaps(seed, roomNumber))).toEqual([]);
  }, 30_000);
});
