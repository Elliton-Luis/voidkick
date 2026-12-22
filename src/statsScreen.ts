import type { StatsMode, StatsRecord } from './playerStats';
import { buildRecentRows, buildTopTiles, Tile } from './statsSummary';
import { buildTab, PersonalBests, TabView } from './statsTabs';

function createElement(tag: string, className: string, text = ''): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function renderTiles(container: HTMLElement, tiles: Tile[]): void {
  container.replaceChildren(
    ...tiles.map(([label, value]) => {
      const tile = createElement('div', 'stats-tile');
      tile.append(createElement('span', 'stats-label', label), createElement('strong', '', value));
      return tile;
    })
  );
}

function renderTable(table: HTMLTableElement, view: TabView): void {
  const head = createElement('tr', '');
  head.append(...view.columns.map((column) => createElement('th', '', column)));
  const rows = view.rows.map((cells) => {
    const row = createElement('tr', '');
    for (const cell of cells) {
      const data = createElement('td', '');
      data.append(createElement('span', cell.className ?? '', cell.text));
      row.append(data);
    }
    return row;
  });
  table.replaceChildren(head, ...rows);
}

function renderRecent(list: HTMLElement, rows: string[][]): void {
  if (rows.length === 0) {
    list.replaceChildren(createElement('div', 'stats-empty', 'NENHUMA PARTIDA AINDA'));
    return;
  }
  list.replaceChildren(
    ...rows.map((texts) => {
      const row = createElement('div', 'stats-match');
      row.append(...texts.map((text) => createElement('span', '', text)));
      return row;
    })
  );
}

/** Tela de estatísticas: desenha o resumo, a aba escolhida e as últimas partidas. */
export class StatsScreen {
  private tabs = document.querySelectorAll<HTMLButtonElement>('.stats-tab');
  private mode: StatsMode = 'contest';

  constructor(
    private readRecord: () => StatsRecord,
    private bests: PersonalBests
  ) {
    this.tabs.forEach((tab) => {
      tab.addEventListener('click', () => this.show(tab.dataset.tab as StatsMode));
    });
  }

  public show(mode: StatsMode): void {
    this.mode = mode;
    this.tabs.forEach((tab) => {
      const isActive = tab.dataset.tab === this.mode;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-pressed', String(isActive));
    });

    const record = this.readRecord();
    const view = buildTab(mode, record, this.bests);
    renderTiles(document.getElementById('stats-summary')!, buildTopTiles(record));
    renderTiles(document.getElementById('stats-mode-tiles')!, view.tiles);
    document.getElementById('stats-mode-tiles')!.classList.toggle('hidden', view.tiles.length === 0);
    document.getElementById('stats-table-box')!.classList.toggle('hidden', view.rows.length === 0);
    renderTable(document.getElementById('stats-table') as HTMLTableElement, view);
    renderRecent(document.getElementById('stats-recent')!, buildRecentRows(record, mode));
  }
}
