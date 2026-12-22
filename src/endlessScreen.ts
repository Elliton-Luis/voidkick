const LOW_TIME_SECONDS = 10;
const LOW_TIME_CLASS = 'low-time';

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

export function formatRooms(count: number): string {
  return `${count} ${count === 1 ? 'SALA' : 'SALAS'}`;
}

export function formatEndlessRecord(best: number): string {
  return best > 0 ? `RECORDE: ${formatRooms(best)}` : 'SEM RECORDE AINDA';
}

export function formatRoomCleared(roomCode: string, bonus: number): string {
  return `SALA ${roomCode} · +${bonus.toFixed(1)}s`;
}

export function showEndlessClock(timeLeft: number, best: number): void {
  const timer = document.getElementById('timer-display')!;
  setText(timer, timeLeft.toFixed(3).padStart(6, '0'));
  timer.classList.toggle(LOW_TIME_CLASS, timeLeft < LOW_TIME_SECONDS);
  setText(document.getElementById('pb-display')!, best > 0 ? `RECORDE ${best}` : 'SEM RECORDE');
}

/** Quadro do menu: o recorde ou, com a corrida pausada, o tempo que continua a correr. */
export function showEndlessRecordPanel(pausedTimeLeft: number | null, best: number): void {
  const panel = document.getElementById('endless-record')!;
  const isLow = pausedTimeLeft !== null && pausedTimeLeft < LOW_TIME_SECONDS;
  setText(
    panel,
    pausedTimeLeft === null
      ? formatEndlessRecord(best)
      : `TEMPO CORRENDO: ${pausedTimeLeft.toFixed(1)}s`
  );
  panel.classList.toggle(LOW_TIME_CLASS, isLow);
}

export function clearEndlessClockAlert(): void {
  document.getElementById('timer-display')!.classList.remove(LOW_TIME_CLASS);
}

export function fillEndlessGameOver(
  result: { roomsCleared: number; isNewBest: boolean },
  best: number
): void {
  document.getElementById('vic-title')!.textContent = 'INFINITO // FIM DE JOGO';
  document.getElementById('vic-time')!.textContent = formatRooms(result.roomsCleared);
  document.getElementById('vic-pb-note')!.textContent = result.isNewBest
    ? 'NOVO RECORDE'
    : formatEndlessRecord(best);
  document.getElementById('vic-medal')!.classList.add('hidden');
  document.getElementById('vic-mp-board')!.classList.add('hidden');
  document.getElementById('btn-retry')!.classList.add('hidden');
  const btnNext = document.getElementById('btn-next') as HTMLButtonElement;
  btnNext.disabled = false;
  btnNext.innerHTML = '<kbd>SPACE</kbd> NOVA CORRIDA';
}
