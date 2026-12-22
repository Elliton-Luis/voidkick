import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JetpackStage } from '../src/jetpackStage';
import { createOBBBlocks } from '../src/physics';
import { PlayerController } from '../src/player';

function fakeElement(): Record<string, unknown> {
  const children: unknown[] = [];
  return {
    children,
    style: { setProperty: () => {} },
    classList: { add: () => {}, remove: () => {}, toggle: () => {} },
    setAttribute: () => {},
    append: (...added: unknown[]) => children.push(...added),
    appendChild: (added: unknown) => children.push(added),
    replaceChildren: () => {},
  };
}

const floor = () => createOBBBlocks([{ pos: [0, -1.4, 0], size: [40, 1, 40] }]);

function createStage() {
  const audio = { playJet: vi.fn() };
  const effects = { jet: vi.fn() };
  return new JetpackStage(audio as never, effects as never);
}

function pressInTheAir(stage: JetpackStage, player: PlayerController, isKeyRepeat: boolean): void {
  stage.pressJumpKey(player, [], isKeyRepeat, 0xffffff as never);
}

// Um quadro tocando o chao logo depois: o pulo so sai se ficou guardado.
function jumpsOnLanding(player: PlayerController): boolean {
  const onJump = vi.fn();
  player.update(1 / 60, floor(), { onJump, onSurfaceTouch: vi.fn(), onSlideBoost: vi.fn() });
  return onJump.mock.calls.length === 1;
}

beforeEach(() => {
  vi.stubGlobal('document', { getElementById: () => fakeElement(), createElement: () => fakeElement() });
});

afterEach(() => vi.unstubAllGlobals());

describe('task 20: ESPACO no ar', () => {
  it('comp. 1: a tecla presa nao gasta carga e o pulo fica guardado', () => {
    const stage = createStage();
    const player = new PlayerController();

    pressInTheAir(stage, player, true);

    expect(stage.jetpack.charges).toBe(3);
    expect(player.vel.toArray()).toEqual([0, 0, 0]);
    expect(jumpsOnLanding(player)).toBe(true);
  });

  it('comp. 1: um toque novo gasta 1 carga', () => {
    const stage = createStage();

    pressInTheAir(stage, new PlayerController(), false);

    expect(stage.jetpack.charges).toBe(2);
  });

  it('comp. 3: sem carga o pulo fica guardado', () => {
    const stage = createStage();
    const player = new PlayerController();
    stage.jetpack.drain();

    pressInTheAir(stage, player, false);

    expect(jumpsOnLanding(player)).toBe(true);
  });

  it('comp. 3: na espera o pulo fica guardado sem gastar outra carga', () => {
    const stage = createStage();
    pressInTheAir(stage, new PlayerController(), false);
    const player = new PlayerController();

    pressInTheAir(stage, player, false);

    expect(stage.jetpack.charges).toBe(2);
    expect(jumpsOnLanding(player)).toBe(true);
  });
});
