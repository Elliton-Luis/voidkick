import { WeaponId } from './types';

const DRAW_SEC = 0.06;
const QUEUE_WINDOW_SEC = 0.12;
// Sem folga, a soma dos quadros deixa um resto de ponto flutuante e atrasa o tiro em um quadro.
const TIME_EPS_SEC = 1e-6;

/** Espera entre tiros: uma por arma, o tempo de saque e o clique adiantado. */
export class WeaponCooldowns {
  private clock = 0;
  private drawReadyAt = 0;
  private readonly readyAt = new Map<WeaponId, number>();
  private hasQueuedShot = false;

  public advance(dt: number): void {
    this.clock += dt;
  }

  public isCooling(id: WeaponId): boolean {
    return this.remainingSec(id) > TIME_EPS_SEC;
  }

  public startCooldown(id: WeaponId, seconds: number): void {
    this.readyAt.set(id, this.clock + seconds);
    this.hasQueuedShot = false;
  }

  public startDraw(): void {
    this.drawReadyAt = this.clock + DRAW_SEC;
    this.hasQueuedShot = false;
  }

  public queueShot(id: WeaponId): void {
    if (this.remainingSec(id) <= QUEUE_WINDOW_SEC + TIME_EPS_SEC) this.hasQueuedShot = true;
  }

  public cancelQueuedShot(): void {
    this.hasQueuedShot = false;
  }

  /** `true` uma única vez, quando a espera do clique guardado acaba. */
  public takeQueuedShot(id: WeaponId): boolean {
    if (!this.hasQueuedShot || this.isCooling(id)) return false;
    this.hasQueuedShot = false;
    return true;
  }

  public reset(): void {
    this.readyAt.clear();
    this.drawReadyAt = 0;
    this.hasQueuedShot = false;
  }

  private remainingSec(id: WeaponId): number {
    return Math.max(this.readyAt.get(id) ?? 0, this.drawReadyAt) - this.clock;
  }
}
