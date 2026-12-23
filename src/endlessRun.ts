import { browserStorage, KeyValueStorage } from './browserStorage';
import { EndlessRoom, generateEndlessRoom } from './endlessRoom';

export const ENDLESS_BUFFER_SIZE = 5;
export const ENDLESS_START_SECONDS = 60;
export const ENDLESS_MAX_SECONDS = 90;
export const ENDLESS_BEST_STORAGE_KEY = 'voidkick_endless_best_v4';
export const OBJECTIVE_BONUS_SECONDS = 2;

const FIRST_ROOM_SECONDS_PER_HOP = 5;
const LAST_ROOM_SECONDS_PER_HOP = 2.6;
const LAST_DECAY_ROOM = 25;
const SEED_RANGE = 0x100000000;

function pickRandomSeed(): number {
  return Math.floor(Math.random() * SEED_RANGE);
}

function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

function readBest(storage: KeyValueStorage): number {
  try {
    const value = Number(storage.getItem(ENDLESS_BEST_STORAGE_KEY));
    return Number.isInteger(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function computeRoomBonus(roomNumber: number, hopCount: number): number {
  const progress = Math.min(1, (roomNumber - 1) / (LAST_DECAY_ROOM - 1));
  const drop = FIRST_ROOM_SECONDS_PER_HOP - LAST_ROOM_SECONDS_PER_HOP;
  return roundToTenth(hopCount * (FIRST_ROOM_SECONDS_PER_HOP - drop * progress));
}

/** Uma corrida do modo Infinito: relógio, salas vencidas, recorde e salas prontas à frente. */
export class EndlessRun {
  private runSeed = 0;
  private clearedCount = 0;
  private secondsLeft = ENDLESS_START_SECONDS;
  private isClockRunning = false;
  private currentRoom!: EndlessRoom;
  private roomsAhead: EndlessRoom[] = [];
  private bestCount: number;
  private bestAtStart = 0;

  constructor(
    private pickSeed: () => number = pickRandomSeed,
    private storage: KeyValueStorage = browserStorage
  ) {
    this.bestCount = readBest(storage);
  }

  public get best(): number {
    return this.bestCount;
  }

  public get roomsCleared(): number {
    return this.clearedCount;
  }

  public get timeLeft(): number {
    return this.secondsLeft;
  }

  public get room(): EndlessRoom {
    return this.currentRoom;
  }

  public get bufferedRooms(): number {
    return this.roomsAhead.length;
  }

  public start(): EndlessRoom {
    this.runSeed = this.pickSeed();
    this.clearedCount = 0;
    this.bestAtStart = this.bestCount;
    this.secondsLeft = ENDLESS_START_SECONDS;
    this.isClockRunning = false;
    this.roomsAhead = [];
    this.currentRoom = generateEndlessRoom(this.runSeed, 1);
    return this.currentRoom;
  }

  public startClock(): void {
    if (this.secondsLeft > 0) this.isClockRunning = true;
  }

  public tick(dt: number): boolean {
    if (!this.isClockRunning) return false;
    this.secondsLeft = Math.max(0, this.secondsLeft - dt);
    if (this.secondsLeft > 0) return false;
    this.isClockRunning = false;
    return true;
  }

  public clearRoom(): { bonus: number; room: EndlessRoom } {
    if (this.secondsLeft <= 0) return { bonus: 0, room: this.currentRoom };
    const before = this.secondsLeft;
    const objectiveCount = this.currentRoom.level.objectives?.length ?? 0;
    const earned =
      computeRoomBonus(this.clearedCount + 1, this.currentRoom.hopCount) +
      objectiveCount * OBJECTIVE_BONUS_SECONDS;
    this.secondsLeft = Math.min(ENDLESS_MAX_SECONDS, before + earned);
    this.clearedCount++;
    // Grava na hora: abandonar a corrida ou fechar a aba não perde o recorde.
    if (this.clearedCount > this.bestCount) this.saveBest(this.clearedCount);
    this.currentRoom =
      this.roomsAhead.shift() ?? generateEndlessRoom(this.runSeed, this.clearedCount + 1);
    return { bonus: roundToTenth(this.secondsLeft - before), room: this.currentRoom };
  }

  public fillBuffer(): void {
    if (this.roomsAhead.length >= ENDLESS_BUFFER_SIZE) return;
    const roomNumber = this.clearedCount + this.roomsAhead.length + 2;
    this.roomsAhead.push(generateEndlessRoom(this.runSeed, roomNumber));
  }

  public finish(): { roomsCleared: number; isNewBest: boolean } {
    return { roomsCleared: this.clearedCount, isNewBest: this.clearedCount > this.bestAtStart };
  }

  private saveBest(count: number): void {
    this.bestCount = count;
    try {
      this.storage.setItem(ENDLESS_BEST_STORAGE_KEY, String(count));
    } catch {
      // Sem armazenamento, o recorde vale até recarregar a página.
    }
  }
}
