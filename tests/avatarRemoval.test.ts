import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MpPlayerInfo, MultiplayerManager } from '../src/multiplayer';
import { listMeshes, watchDisposals } from './sceneReading';

const noop = () => {};

function makePlayer(id: string, slotIndex: number): MpPlayerInfo {
  return { id, name: id, color: '#26d9ff', wins: 0, isHost: false, slotIndex };
}

function makeSession() {
  const scene = new THREE.Scene();
  const manager = new MultiplayerManager(scene, {
    onStatusChange: noop,
    onRosterUpdate: noop,
    onRaceStart: noop,
    onRemoteShot: noop,
    onLocalKnocked: noop,
    onKillFeed: noop,
    onRaceWinner: noop,
  });
  const internals = manager as unknown as {
    syncAvatarsWithRoster(): void;
    removeAvatar(id: string): void;
    clearAvatars(): void;
  };
  manager.players = [makePlayer('ana', 0), makePlayer('bia', 1)];
  internals.syncAvatarsWithRoster();
  return { scene, manager, internals };
}

function watchAvatar(root: THREE.Object3D) {
  const sprite = root.children.find((c) => (c as THREE.Sprite).isSprite) as THREE.Sprite;
  const nameplate = watchDisposals([sprite.material, sprite.material.map!]);
  // o torso e da propria instancia do robo; as armas sao compartilhadas
  const flame = listMeshes(root).find((m) => m.geometry.type === 'ConeGeometry')!;
  const robot = watchDisposals([flame.geometry, flame.material as THREE.Material]);
  return () => [...nameplate.values(), ...robot.values()];
}

beforeEach(() => {
  const context = new Proxy({}, { get: () => noop, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
});

afterEach(() => vi.unstubAllGlobals());

describe('task 01 comp. 7: saida de avatar', () => {
  it('removeAvatar libera o robo e a placa so de quem saiu', () => {
    const { scene, internals } = makeSession();
    const leaving = watchAvatar(scene.children[0]);
    const staying = watchAvatar(scene.children[1]);

    internals.removeAvatar('ana');

    expect(leaving()).toEqual([1, 1, 1, 1]);
    expect(staying()).toEqual([0, 0, 0, 0]);
    expect(scene.children.length).toBe(1);
  });

  it('clearAvatars libera o robo e a placa de todos', () => {
    const { scene, internals } = makeSession();
    const first = watchAvatar(scene.children[0]);
    const second = watchAvatar(scene.children[1]);

    internals.clearAvatars();

    expect(first()).toEqual([1, 1, 1, 1]);
    expect(second()).toEqual([1, 1, 1, 1]);
    expect(scene.children.length).toBe(0);
  });
});

describe('task 02 comp. 13: getRemoteTargets', () => {
  it('reflete os avatares atuais depois de uma saida', () => {
    const { scene, manager, internals } = makeSession();
    const biaRoot = scene.children[1];
    expect(manager.getRemoteTargets().map((t) => t.id)).toEqual(['ana', 'bia']);

    internals.removeAvatar('ana');
    const targets = manager.getRemoteTargets();

    expect(targets.map((t) => t.id)).toEqual(['bia']);
    expect(targets[0].pos).toBe(biaRoot.position);
  });
});
