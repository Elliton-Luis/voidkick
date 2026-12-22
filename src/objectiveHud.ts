import { ObjectiveRun } from './objectiveRun';
import { ObjectiveKind } from './types';

const LABELS: Record<ObjectiveKind, string> = { core: 'NÚCLEO', target: 'ALVO' };

function showCount(run: ObjectiveRun, kind: ObjectiveKind): void {
  const element = document.getElementById(`objective-${kind}`)!;
  const { done, total } = run.countOf(kind);
  element.classList.toggle('hidden', total === 0);
  if (total === 0) return;
  const text = `${LABELS[kind]} ${done}/${total}`;
  if (element.textContent !== text) element.textContent = text;
  element.classList.toggle('done', done === total);
}

export function showObjectiveHud(run: ObjectiveRun): void {
  showCount(run, 'core');
  showCount(run, 'target');
  const hasObjectives = run.countOf('core').total + run.countOf('target').total > 0;
  document.getElementById('objective-panel')!.classList.toggle('hidden', !hasObjectives);
}

export function formatLockedPortal(run: ObjectiveRun): string {
  const core = run.countOf('core');
  const target = run.countOf('target');
  const isCoreMissing = core.done < core.total;
  const isTargetMissing = target.done < target.total;
  let missing = isCoreMissing ? 'FALTA O NÚCLEO' : 'FALTA O ALVO';
  if (isCoreMissing && isTargetMissing) missing = 'FALTAM O NÚCLEO E O ALVO';
  return `PORTAL TRANCADO · ${missing} · R RECOMEÇA`;
}
