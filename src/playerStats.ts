import { browserStorage, KeyValueStorage } from './browserStorage';
import { emptyMapStats, isAmount, parseStatsRecord } from './statsParsing';
import { WeaponId } from './types';

export const STATS_STORAGE_KEY = 'voidkick_stats_v1';
export const HISTORY_SIZE = 50;

export type StatsMode = 'contest' | 'speed' | 'endless' | 'multiplayer';

export interface MapStats {
  attempts: number;
  finishes: number;
  falls: number;
  seconds: number;
  finishSeconds: number;
}

export interface HistoryEntry {
  at: number;
  mode: StatsMode;
  mapId: string;
  seconds: number;
  result: 'finish' | 'win' | 'loss' | 'endless';
  rooms?: number;
  isRecord: boolean;
}

export interface StatsRecord {
  since: number;
  seconds: number;
  jumps: number;
  topSpeed: number;
  knockouts: number;
  roomsCleared: number;
  shots: Record<WeaponId, number>;
  maps: Record<string, MapStats>;
  history: HistoryEntry[];
}

interface Attempt {
  mode: StatsMode;
  mapId: string;
  seconds: number;
  /** Números da fase, guardados para `track` não montar a chave a cada quadro. */
  map: MapStats | null;
  isCounted: boolean;
  isFinished: boolean;
}

function readRaw(storage: KeyValueStorage): string | null {
  try {
    return storage.getItem(STATS_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Contagens do jogador neste navegador. Uma tentativa é marcada, contada e concluída. */
export class PlayerStats {
  private data: StatsRecord;
  private attempt: Attempt | null = null;
  private hasChanges = false;

  constructor(
    private storage: KeyValueStorage = browserStorage,
    private now: () => number = Date.now
  ) {
    this.data = parseStatsRecord(readRaw(storage), HISTORY_SIZE);
  }

  public get record(): Readonly<StatsRecord> {
    return this.data;
  }

  public get isAttemptCounted(): boolean {
    return this.attempt?.isCounted ?? false;
  }

  public get attemptSeconds(): number {
    return this.attempt?.seconds ?? 0;
  }

  public prepareAttempt(mode: StatsMode, mapId: string): void {
    this.attempt = { mode, mapId, seconds: 0, map: null, isCounted: false, isFinished: false };
  }

  public abandonAttempt(): void {
    this.attempt = null;
  }

  public track(dt: number, speed: number): void {
    const attempt = this.attempt;
    if (!attempt || attempt.isFinished) return;
    const map = this.mapStats(attempt);
    if (!attempt.isCounted) {
      attempt.isCounted = true;
      map.attempts++;
      this.hasChanges = true;
    }
    if (isAmount(dt) && dt > 0) {
      attempt.seconds += dt;
      map.seconds += dt;
      this.data.seconds += dt;
      this.hasChanges = true;
    }
    if (isAmount(speed) && speed > this.data.topSpeed) {
      this.data.topSpeed = speed;
      this.hasChanges = true;
    }
  }

  public countJump(): void {
    this.data.jumps++;
    this.hasChanges = true;
  }

  public countShot(weapon: WeaponId): void {
    this.data.shots[weapon]++;
    this.hasChanges = true;
  }

  public countFall(): void {
    if (!this.attempt) return;
    this.mapStats(this.attempt).falls++;
    this.hasChanges = true;
  }

  public countKnockout(): void {
    this.data.knockouts++;
    this.hasChanges = true;
  }

  public countRoom(): void {
    this.data.roomsCleared++;
    this.hasChanges = true;
  }

  public finish(entry: {
    seconds: number;
    result: HistoryEntry['result'];
    rooms?: number;
    isRecord: boolean;
  }): void {
    const attempt = this.attempt;
    if (!attempt?.isCounted || attempt.isFinished || !isAmount(entry.seconds)) return;
    attempt.isFinished = true;
    if (entry.result === 'finish' || entry.result === 'win') {
      const map = this.mapStats(attempt);
      map.finishes++;
      map.finishSeconds += entry.seconds;
    }
    const { mode, mapId } = attempt;
    const added: HistoryEntry = {
      at: this.now(),
      mode,
      mapId,
      seconds: entry.seconds,
      result: entry.result,
      isRecord: entry.isRecord,
    };
    if (entry.rooms !== undefined && isAmount(entry.rooms)) added.rooms = entry.rooms;
    this.data.history = [added, ...this.data.history].slice(0, HISTORY_SIZE);
    this.hasChanges = true;
    this.save();
  }

  public save(): void {
    if (!this.hasChanges) return;
    if (this.data.since === 0) this.data.since = this.now();
    try {
      this.storage.setItem(STATS_STORAGE_KEY, JSON.stringify(this.data));
      this.hasChanges = false;
    } catch {
      // Sem armazenamento, as contagens valem até recarregar a página.
    }
  }

  private mapStats(attempt: Attempt): MapStats {
    return (attempt.map ??= this.data.maps[`${attempt.mode}_${attempt.mapId}`] ??= emptyMapStats());
  }
}
