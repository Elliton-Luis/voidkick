import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SynthAudio } from '../src/audio';
import type { MovementEffects } from '../src/movementEffects';
import { formatLockedPortal, showObjectiveHud } from '../src/objectiveHud';
import { ObjectiveRun } from '../src/objectiveRun';
import { ObjectiveStage } from '../src/objectiveStage';
import { ObjectiveDef } from '../src/types';

const CORE: ObjectiveDef = { kind: 'core', pos: [0, 0, 0] };
const TARGET: ObjectiveDef = { kind: 'target', pos: [10, 5, -30] };
const NO_CORE = 'PORTAL TRANCADO · FALTA O NÚCLEO · R RECOMEÇA';
const NO_TARGET = 'PORTAL TRANCADO · FALTA O ALVO · R RECOMEÇA';
const NEITHER = 'PORTAL TRANCADO · FALTAM O NÚCLEO E O ALVO · R RECOMEÇA';

function fakeElement() {
  const classes = new Set<string>();
  let text = '';
  const element = {
    writes: 0,
    get textContent() {
      return text;
    },
    set textContent(value: string) {
      text = value;
      element.writes++;
    },
    classList: {
      add: (...names: string[]) => names.forEach((name) => classes.add(name)),
      remove: (...names: string[]) => names.forEach((name) => classes.delete(name)),
      toggle: (name: string, force = !classes.has(name)) => {
        if (force) classes.add(name);
        else classes.delete(name);
        return force;
      },
      contains: (name: string) => classes.has(name),
    },
  };
  return element;
}

let elements: Record<string, ReturnType<typeof fakeElement>>;

beforeEach(() => {
  elements = {
    'objective-panel': fakeElement(), 'objective-core': fakeElement(), 'objective-target': fakeElement(),
  };
  vi.stubGlobal('document', {
    getElementById: (id: string) => elements[id] ?? null,
    querySelector: (selector: string) => elements[selector.slice(1)] ?? null,
  });
});
afterEach(() => vi.unstubAllGlobals());

/** Aceita qualquer método: os testes não fixam quais sons e faíscas o palco usa. */
function anyMethods<T>(): T {
  const methods = new Map<PropertyKey, unknown>();
  return new Proxy({}, {
    get: (_target, name) => methods.get(name) ?? methods.set(name, vi.fn()).get(name),
  }) as T;
}

function createPortal() {
  const portal = new THREE.Group();
  portal.add(new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group());
  return portal;
}

const visibleParts = (portal: THREE.Group) => portal.children.map((part) => part.visible);
const LOCKED = [true, false, false, false];
const OPEN = [true, true, true, true];

function staged(...defs: ObjectiveDef[]) {
  const toast = vi.fn();
  const stage = new ObjectiveStage(
    new THREE.Scene(), anyMethods<SynthAudio>(), anyMethods<MovementEffects>(), toast,
  );
  const portal = createPortal();
  stage.load(defs);
  stage.attachPortal(portal);
  const texts = () => toast.mock.calls.map((call) => call[0]);
  return { stage, portal, texts };
}

type Stage = ObjectiveStage;

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const takeCore = (stage: Stage) => stage.update(at(0, 0, 1), at(0, 0, -1), 0);
const idle = (stage: Stage) => stage.update(at(90, 0, 0), at(90, 0, 0), 0.1);
const hit = (targetId: string, distance: number) => ({
  targetId, distance, point: at(10, 5, -30), direction: at(0, 0, -1),
});
const shootTarget = (stage: Stage, distance = 20) =>
  stage.handleShot([hit(stage.targets[0].id, distance)]);

describe('task 18 comp. 6 e 13: portal trancado', () => {
  it('recusa com objetivo por cumprir e aceita depois', () => {
    const { stage } = staged(CORE, TARGET);
    takeCore(stage);
    const before = stage.tryPortal(true);

    shootTarget(stage);
    stage.tryPortal(false);

    expect([before, stage.tryPortal(true)]).toEqual([false, true]);
  });

  it('avisa uma vez por entrada, e de novo ao sair e entrar', () => {
    const { stage, texts } = staged(CORE);

    stage.tryPortal(true);
    stage.tryPortal(true);
    expect(texts()).toEqual([NO_CORE]);
    stage.tryPortal(false);
    stage.tryPortal(true);

    expect(texts()).toEqual([NO_CORE, NO_CORE]);
  });

  it('fora do portal não avisa', () => {
    const { stage, texts } = staged(CORE);

    stage.tryPortal(false);

    expect(texts()).toEqual([]);
  });

  it.each([
    ['só o núcleo', [CORE], NO_CORE],
    ['só o alvo', [TARGET], NO_TARGET],
    ['os dois', [CORE, TARGET], NEITHER],
  ])('falta %s', (_case, defs, message) => {
    const { stage, texts } = staged(...defs);
    const run = new ObjectiveRun();
    run.load(defs);

    stage.tryPortal(true);

    expect(texts()).toEqual([message]);
    expect(formatLockedPortal(run)).toBe(message);
  });
});

describe('task 18 comp. 8: tiro no alvo', () => {
  it('além de 45 m avisa ALVO LONGE DEMAIS e não derruba', () => {
    const { stage, texts } = staged(TARGET);

    expect(shootTarget(stage, 45.01)).toBe(false);
    expect(texts()).toEqual(['ALVO LONGE DEMAIS']);
    expect(stage.targets.length).toBe(1);
  });

  it('vários chumbos derrubam uma vez e devolvem true uma vez', () => {
    const { stage, texts } = staged(TARGET);
    const { id } = stage.targets[0];
    const pellets = [hit(id, 20), hit(id, 20), hit(id, 20)];

    const results = [stage.handleShot(pellets), stage.handleShot(pellets)];

    expect(results).toEqual([true, false]);
    expect(stage.targets.length).toBe(0);
    expect(texts()).toEqual(['PORTAL ABERTO']);
  });

  it('tiro sem acerto devolve false', () => {
    expect(staged(TARGET).stage.handleShot([])).toBe(false);
  });
});

describe('task 18 comp. 12: visual do portal', () => {
  it('trancado mostra só o primeiro filho', () => {
    const { stage, portal } = staged(CORE, TARGET);

    takeCore(stage);

    expect(visibleParts(portal)).toEqual(LOCKED);
  });

  it('ao cumprir tudo mostra todos; reset tranca de novo', () => {
    const { stage, portal } = staged(CORE, TARGET);
    takeCore(stage);
    shootTarget(stage);
    idle(stage);
    expect(visibleParts(portal)).toEqual(OPEN);

    stage.reset();

    expect(visibleParts(portal)).toEqual(LOCKED);
    expect(stage.targets.length).toBe(1);
    expect(stage.tryPortal(true)).toBe(false);
  });

  it('um portal novo ligado com objetivo por cumprir já nasce trancado', () => {
    const { stage } = staged(CORE);
    const next = createPortal();

    stage.attachPortal(next);

    expect(visibleParts(next)).toEqual(LOCKED);
  });

  it.each([
    ['núcleo primeiro', [takeCore, shootTarget]],
    ['alvo primeiro', [shootTarget, takeCore]],
  ])('PORTAL ABERTO uma vez, só com os dois cumpridos: %s', (_case, [first, second]) => {
    const { stage, texts } = staged(CORE, TARGET);
    first(stage);
    idle(stage);
    expect(texts()).toEqual([]);

    second(stage);
    idle(stage);
    idle(stage);

    expect(texts()).toEqual(['PORTAL ABERTO']);
  });
});

describe('task 18 nunca: sem objetivos (Contest, Speed e Multiplayer)', () => {
  it('load([]) deixa tudo livre e sem aviso', () => {
    const { stage, portal, texts } = staged();

    idle(stage);

    expect(stage.tryPortal(true)).toBe(true);
    expect(visibleParts(portal)).toEqual(OPEN);
    expect(stage.targets.length).toBe(0);
    expect(texts()).toEqual([]);
  });
});

describe('task 18 comp. 15: HUD', () => {
  const shown = () =>
    [elements['objective-core'], elements['objective-target']].map((element) => ({
      text: element.textContent,
      hidden: element.classList.contains('hidden'),
      done: element.classList.contains('done'),
    }));

  const panelHidden = () => elements['objective-panel'].classList.contains('hidden');

  it('sem objetivos o painel fica oculto', () => {
    const run = new ObjectiveRun();
    run.load([]);

    showObjectiveHud(run);

    expect(panelHidden()).toBe(true);
  });

  it('só o tipo que a sala tem aparece', () => {
    const run = new ObjectiveRun();
    run.load([TARGET]);

    showObjectiveHud(run);

    expect(panelHidden()).toBe(false);
    expect(shown().map((item) => item.hidden)).toEqual([true, false]);
  });

  it('passa de 0/1 para 1/1 com done, e volta no reset', () => {
    const run = new ObjectiveRun();
    run.load([CORE, TARGET]);
    showObjectiveHud(run);
    expect(shown()).toEqual([
      { text: 'NÚCLEO 0/1', hidden: false, done: false },
      { text: 'ALVO 0/1', hidden: false, done: false },
    ]);

    run.update(at(0, 0, 1), at(0, 0, -1), 0);
    run.hitTarget(run.targets[0].id, 10);
    showObjectiveHud(run);
    expect(shown()).toEqual([
      { text: 'NÚCLEO 1/1', hidden: false, done: true },
      { text: 'ALVO 1/1', hidden: false, done: true },
    ]);

    run.reset();
    showObjectiveHud(run);
    expect(shown().map((item) => item.done)).toEqual([false, false]);
  });

  it('não reescreve texto igual', () => {
    const run = new ObjectiveRun();
    run.load([CORE, TARGET]);
    showObjectiveHud(run);
    const writes = () => Object.values(elements).map((element) => element.writes);
    const before = writes();

    showObjectiveHud(run);

    expect(writes()).toEqual(before);
  });
});
