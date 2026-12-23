import { ObjectiveRun } from './objectiveRun';
import { ObjectiveKind } from './types';

const KINDS: ObjectiveKind[] = ['core', 'target', 'pad'];
const LABELS: Record<ObjectiveKind, string> = { core: 'NÚCLEO', target: 'ALVO', pad: 'MARCO' };

export function formatCount(run: ObjectiveRun, kind: ObjectiveKind): string {
  const { done, total } = run.countOf(kind);
  return `${LABELS[kind]} ${done}/${total}`;
}

function showCount(run: ObjectiveRun, kind: ObjectiveKind): void {
  const element = document.getElementById(`objective-${kind}`)!;
  const { done, total } = run.countOf(kind);
  element.classList.toggle('hidden', total === 0);
  if (total === 0) return;
  const text = formatCount(run, kind);
  if (element.textContent !== text) element.textContent = text;
  element.classList.toggle('done', done === total);
}

export function showObjectiveHud(run: ObjectiveRun): void {
  for (const kind of KINDS) showCount(run, kind);
  const hasObjectives = run.states.length > 0;
  document.getElementById('objective-panel')!.classList.toggle('hidden', !hasObjectives);
}

export function formatLockedPortal(run: ObjectiveRun, canRestart: boolean): string {
  const parts: string[] = [];
  let missingTotal = 0;
  for (const kind of KINDS) {
    const { done, total } = run.countOf(kind);
    const missing = total - done;
    if (missing === 0) continue;
    missingTotal += missing;
    parts.push(`${missing} ${LABELS[kind]}${missing > 1 ? 'S' : ''}`);
  }
  const last = parts.pop()!;
  const list = parts.length > 0 ? `${parts.join(', ')} E ${last}` : last;
  const verb = missingTotal > 1 ? 'FALTAM' : 'FALTA';
  const restartHint = canRestart ? ' · R RECOMEÇA' : '';
  return `PORTAL TRANCADO · ${verb} ${list}${restartHint}`;
}
