import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SynthAudio } from '../src/audio';
import type { MovementEffects } from '../src/movementEffects';
import { formatLockedPortal, showObjectiveHud } from '../src/objectiveHud';
import { isObjectiveId, ObjectiveRun } from '../src/objectiveRun';
import { ObjectiveStage } from '../src/objectiveStage';
import { createOBBBlocks } from '../src/physics';
import { ObjectiveDef } from '../src/types';

const CORE: ObjectiveDef = { kind: 'core', pos: [0, 0, 0] };
const TARGET: ObjectiveDef = { kind: 'target', pos: [10, 5, -30] };
const NO_CORE = 'PORTAL TRANCADO · FALTA 1 NÚCLEO · R RECOMEÇA';
const NO_TARGET = 'PORTAL TRANCADO · FALTA 1 ALVO · R RECOMEÇA';
const NEITHER = 'PORTAL TRANCADO · FALTAM 1 NÚCLEO E 1 ALVO · R RECOMEÇA';
const pad = (blockIndex: number): ObjectiveDef => ({ kind: 'pad', pos: [blockIndex * 20, 0, 50], blockIndex });
const cores = (count: number) => Array.from({ length: count }, (_, i): ObjectiveDef => ({ kind: 'core', pos: [i * 20, 0, 0] }));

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
    'objective-pad': fakeElement(),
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
  const scene = new THREE.Scene();
  const stage = new ObjectiveStage(
    scene, anyMethods<SynthAudio>(), anyMethods<MovementEffects>(), toast,
  );
  const portal = createPortal();
  stage.load(defs, createOBBBlocks(Array.from({ length: 8 }, () => ({ pos: [0, -9, 0], size: [2, 1, 2] }))));
  stage.attachPortal(portal);
  const texts = () => toast.mock.calls.map((call) => call[0]);
  return { stage, portal, texts, scene };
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
    const before = stage.tryPortal(true, true);

    shootTarget(stage);
    stage.tryPortal(false, true);

    expect([before, stage.tryPortal(true, true)]).toEqual([false, true]);
  });

  it('avisa uma vez por entrada, e de novo ao sair e entrar', () => {
    const { stage, texts } = staged(CORE);

    stage.tryPortal(true, true);
    stage.tryPortal(true, true);
    expect(texts()).toEqual([NO_CORE]);
    stage.tryPortal(false, true);
    stage.tryPortal(true, true);

    expect(texts()).toEqual([NO_CORE, NO_CORE]);
  });

  it('fora do portal não avisa', () => {
    const { stage, texts } = staged(CORE);

    stage.tryPortal(false, true);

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

    stage.tryPortal(true, true);

    expect(texts()).toEqual([message]);
    expect(formatLockedPortal(run, true)).toBe(message);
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
    expect(stage.tryPortal(true, true)).toBe(false);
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
    expect(texts()).not.toContain('PORTAL ABERTO');

    second(stage);
    idle(stage);
    idle(stage);

    expect(texts().slice(1)).toEqual(['PORTAL ABERTO']);
  });
});

describe('task 18 nunca: sem objetivos (Contest, Speed e Multiplayer)', () => {
  it('load([]) deixa tudo livre e sem aviso', () => {
    const { stage, portal, texts } = staged();

    idle(stage);

    expect(stage.tryPortal(true, true)).toBe(true);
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

describe('task 22 comp. 4: aviso ao cumprir', () => {
  const takeCoreAt = (stage: Stage, x: number) => stage.update(at(x, 0, 1), at(x, 0, -1), 0);

  it('núcleos: conta 1/3 e 2/3 e, no último, PORTAL ABERTO', () => {
    const { stage, texts } = staged(...cores(3));

    takeCoreAt(stage, 0);
    takeCoreAt(stage, 20);
    takeCoreAt(stage, 40);

    expect(texts()).toEqual(['NÚCLEO 1/3', 'NÚCLEO 2/3', 'PORTAL ABERTO']);
  });

  it('alvo: ALVO 1/2', () => {
    const { stage, texts } = staged(TARGET, { kind: 'target', pos: [-10, 5, -30] });

    shootTarget(stage);

    expect(texts()).toEqual(['ALVO 1/2']);
  });

  it('marco: MARCO 1/2 e depois PORTAL ABERTO; repetir o toque não avisa', () => {
    const { stage, portal, texts } = staged(pad(2), pad(5));

    stage.touchBlock(2);
    stage.touchBlock(2);
    expect(visibleParts(portal)).toEqual(LOCKED);
    stage.touchBlock(5);

    expect(texts()).toEqual(['MARCO 1/2', 'PORTAL ABERTO']);
    expect(visibleParts(portal)).toEqual(OPEN);
    expect(stage.tryPortal(true, true)).toBe(true);
  });
});

describe('task 22 comp. 4: portal trancado com vários objetivos', () => {
  it.each([
    ['plural e singular', [...cores(2), pad(1)], /^PORTAL TRANCADO · FALTAM 2 NÚCLEOS E 1 MARCO$/],
    ['um só marco', [pad(1)], /^PORTAL TRANCADO · FALTA 1 MARCO$/],
    ['dois marcos', [pad(1), pad(2)], /^PORTAL TRANCADO · FALTAM 2 MARCOS$/],
    ['dois alvos', [TARGET, TARGET], /^PORTAL TRANCADO · FALTAM 2 ALVOS$/],
    ['os três tipos', [...cores(2), TARGET, pad(1)], /^PORTAL TRANCADO · FALTAM 2 NÚCLEOS(,| E) 1 ALVO E 1 MARCO$/],
  ])('%s', (_case, defs, message) => {
    const { stage, texts } = staged(...defs);

    stage.tryPortal(true, false);

    expect(texts()[0]).toMatch(message);
  });

  it('conta só o que ainda falta', () => {
    const { stage, texts } = staged(...cores(2), pad(1));
    takeCore(stage);

    stage.tryPortal(true, false);

    expect(texts().at(-1)).toBe('PORTAL TRANCADO · FALTAM 1 NÚCLEO E 1 MARCO');
  });

  it('onde R recomeça a fase, o aviso termina com R RECOMEÇA', () => {
    const { stage, texts } = staged(...cores(2), pad(1));

    stage.tryPortal(true, true);

    expect(texts()).toEqual(['PORTAL TRANCADO · FALTAM 2 NÚCLEOS E 1 MARCO · R RECOMEÇA']);
  });
});

describe('task 22 comp. 3 e 6: tiro e vários alvos', () => {
  const two: ObjectiveDef[] = [TARGET, { kind: 'target', pos: [-10, 5, -30] }];

  it('um tiro derruba dois só se acertar os dois', () => {
    const { stage } = staged(...two);
    const [first, second] = stage.targets.map((target) => target.id);

    stage.handleShot([hit(first, 20), hit(second, 20)]);

    expect(stage.targets.length).toBe(0);
  });

  it('acerto em rival não cumpre alvo nem avisa', () => {
    const { stage, texts } = staged(...two);

    expect(stage.handleShot([hit('peer-abc', 20)])).toBe(false);

    expect(stage.targets.length).toBe(2);
    expect(texts()).toEqual([]);
  });
});

describe('task 22 comp. 7: HUD dos três contadores', () => {
  it('mostra NÚCLEO, ALVO e MARCO, e done no marco cumprido', () => {
    const run = new ObjectiveRun();
    run.load([...cores(2), TARGET, pad(3)]);
    run.touchBlock(3);

    showObjectiveHud(run);

    const shown = ['core', 'target', 'pad'].map((kind) => {
      const element = elements[`objective-${kind}`];
      return [element.textContent, element.classList.contains('hidden'), element.classList.contains('done')];
    });
    expect(shown).toEqual([['NÚCLEO 0/2', false, false], ['ALVO 0/1', false, false], ['MARCO 1/1', false, true]]);
  });

  it('só marco: o painel aparece e os outros contadores somem', () => {
    const run = new ObjectiveRun();
    run.load([pad(3)]);

    showObjectiveHud(run);

    const hidden = ['objective-panel', 'objective-core', 'objective-target'].map((id) => elements[id].classList.contains('hidden'));
    expect(hidden).toEqual([false, true, true]);
  });
});

describe('task 22 comp. 6: rivais e alvos na mesma lista de tiro', () => {
  const rivals = () => [{ id: 'peer-abc', pos: at(1, 2, 3) }];

  it('junta os dois sem misturar os ids e devolve o mesmo array entre chamadas', () => {
    const { stage } = staged(TARGET);
    const peers = rivals();

    const first = stage.joinTargets(peers);
    const second = stage.joinTargets(peers);

    expect(second).toBe(first);
    expect(second.map((target) => target.id)).toEqual(['peer-abc', stage.targets[0].id]);
  });

  it('o alvo derrubado sai da lista junta', () => {
    const { stage } = staged(TARGET, { kind: 'target', pos: [-10, 5, -30] });
    const peers = rivals();
    stage.joinTargets(peers);

    shootTarget(stage);

    expect(stage.joinTargets(peers).map((target) => target.id)).toEqual(['peer-abc', stage.targets[0].id]);
  });

  it('isObjectiveId reconhece os alvos e não os rivais', () => {
    const { stage } = staged(TARGET);

    const flags = stage.joinTargets(rivals()).map((target) => isObjectiveId(target.id));

    expect(flags).toEqual([false, true]);
  });
});

describe('task 24 comp. 2: bolha de coleta', () => {
  /** Malhas visíveis com 10 m nos três eixos: a esfera de raio 5. */
  const bubbles = (scene: THREE.Scene) => {
    scene.updateMatrixWorld(true);
    const found: THREE.Mesh[] = [];
    scene.traverseVisible((object) => {
      if (!(object as THREE.Mesh).isMesh) return;
      const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
      if (size.toArray().every((side) => Math.abs(side - 10) <= 0.2)) found.push(object as THREE.Mesh);
    });
    return found;
  };

  it.each(['dark', 'light'] as const)('tema %s: no núcleo, translúcida e sem esconder os blocos atrás', (theme) => {
    const { stage, scene } = staged(CORE);
    stage.setTheme(theme);
    idle(stage);

    const [bubble, ...rest] = bubbles(scene);

    expect(rest).toEqual([]);
    const material = bubble.material as THREE.MeshBasicMaterial;
    expect([material.transparent, material.depthWrite, material.opacity < 1]).toEqual([true, false, true]);
    expect(bubble.getWorldPosition(new THREE.Vector3()).length()).toBeLessThan(0.01);
  });

  it('some com o núcleo e volta no reset', () => {
    const { stage, scene } = staged(CORE);
    idle(stage);
    takeCore(stage);
    idle(stage);
    const afterPickup = bubbles(scene).length;

    stage.reset();
    idle(stage);

    expect([afterPickup, bubbles(scene).length]).toEqual([0, 1]);
  });
});

describe('task 24: o toque na ilha tem o aviso, o som e o efeito da coleta pelo raio', () => {
  function recorded(total: number) {
    const calls: unknown[][] = [];
    const recorder = <T>(owner: string) =>
      new Proxy({}, {
        get: (_target, name) => (...args: unknown[]) => calls.push([owner, name, JSON.parse(JSON.stringify(args))]),
      }) as T;
    const stage = new ObjectiveStage(
      new THREE.Scene(), recorder<SynthAudio>('som'), recorder<MovementEffects>('efeito'),
      (text: string) => calls.push(['aviso', text]),
    );
    const defs: ObjectiveDef[] = cores(total).map((def, i) => ({ ...def, blockIndex: i }));
    stage.load(defs, createOBBBlocks(defs.map(() => ({ pos: [0, -9, 0], size: [8, 1, 8] }))));
    stage.attachPortal(createPortal());
    calls.length = 0;
    return { stage, calls };
  }

  it.each([2, 1])('com %i núcleo(s) por pegar', (total) => {
    const byRadius = recorded(total);
    const byTouch = recorded(total);

    takeCore(byRadius.stage);
    idle(byRadius.stage);
    byTouch.stage.touchBlock(0);
    idle(byTouch.stage);
    byTouch.stage.touchBlock(0);

    expect(byRadius.calls.map((call) => call[0])).toEqual(expect.arrayContaining(['aviso', 'efeito']));
    expect(byTouch.calls).toEqual(byRadius.calls);
  });
});
