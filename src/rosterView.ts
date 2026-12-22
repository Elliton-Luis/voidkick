import type { MpPlayerInfo } from './multiplayer';

// Nomes vêm da rede: entram só por textContent.
function createSpan(text: string, className = ''): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

// Com mais jogadores que isto, a lista fica compacta para o menu não ganhar rolagem.
const CHIPS_BEFORE_CROWDED = 5;
const ROWS_BEFORE_CROWDED = 4;

export function renderRosterChips(container: HTMLElement, players: MpPlayerInfo[]): void {
  container.textContent = '';
  container.classList.toggle('crowded', players.length > CHIPS_BEFORE_CROWDED);
  for (const p of players) {
    const chip = document.createElement('div');
    chip.className = 'mp-player-chip';
    chip.style.borderColor = p.color;
    const dot = createSpan('', 'mp-chip-dot');
    dot.style.background = p.color;
    chip.append(
      dot,
      createSpan(`${p.name}${p.isHost ? ' [HOST]' : ''}`),
      createSpan(`🏆 ${p.wins}`, 'mp-chip-wins')
    );
    container.appendChild(chip);
  }
}

export function renderWinnerBoard(container: HTMLElement, players: MpPlayerInfo[]): void {
  container.textContent = '';
  container.classList.toggle('crowded', players.length > ROWS_BEFORE_CROWDED);
  const sorted = [...players].sort((a, b) => b.wins - a.wins);
  sorted.forEach((p, idx) => {
    const row = document.createElement('div');
    row.className = 'mp-board-row';
    row.style.borderLeft = `4px solid ${p.color}`;
    row.append(createSpan(`#${idx + 1} ${p.name}`), createSpan(`🏆 ${p.wins}`));
    container.appendChild(row);
  });
}
