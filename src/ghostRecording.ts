export const GHOST_SAMPLE_INTERVAL_SEC = 1 / 15;
export const GHOST_MAX_SEC = 180;

export interface GhostPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

const FORMAT_PREFIX = 'G1:';
const STORAGE_KEY_PREFIX = 'voidkick_ghost_v1_';
const TIME_EPSILON = 1e-6;
const POSITION_SCALE = 100;
const YAW_SCALE = 1000;
// Cabeçalho: duração (float64) e primeira posição (3 x int32). Cada amostra: 3 deltas e o yaw, em int16.
const HEADER_BYTES = 20;
const SAMPLE_BYTES = 8;

/** Quantas amostras da grade existem antes do tempo final. */
function countGridSamples(durationSec: number): number {
  return Math.max(0, Math.ceil((durationSec - TIME_EPSILON) / GHOST_SAMPLE_INTERVAL_SEC));
}

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function mixPoses(from: GhostPose, to: GhostPose, t: number, out: GhostPose): GhostPose {
  out.x = from.x + (to.x - from.x) * t;
  out.y = from.y + (to.y - from.y) * t;
  out.z = from.z + (to.z - from.z) * t;
  out.yaw = from.yaw + wrapAngle(to.yaw - from.yaw) * t;
  return out;
}

function encodeSamples(durationSec: number, samples: readonly GhostPose[]): string {
  const bytes = new Uint8Array(HEADER_BYTES + samples.length * SAMPLE_BYTES);
  const view = new DataView(bytes.buffer);
  const axes = ['x', 'y', 'z'] as const;
  const previous = axes.map((axis) => Math.round(samples[0][axis] * POSITION_SCALE));
  view.setFloat64(0, durationSec);
  previous.forEach((value, i) => view.setInt32(8 + i * 4, value));

  samples.forEach((sample, index) => {
    const offset = HEADER_BYTES + index * SAMPLE_BYTES;
    axes.forEach((axis, i) => {
      const value = Math.round(sample[axis] * POSITION_SCALE);
      view.setInt16(offset + i * 2, value - previous[i]);
      previous[i] = value;
    });
    view.setInt16(offset + 6, Math.round(wrapAngle(sample.yaw) * YAW_SCALE));
  });

  return FORMAT_PREFIX + btoa(String.fromCharCode(...bytes));
}

export class GhostRecorder {
  private samples: GhostPose[] = [];
  private lastPose: GhostPose = { x: 0, y: 0, z: 0, yaw: 0 };
  private lastTime: number | null = null;

  public reset(): void {
    this.samples.length = 0;
    this.lastTime = null;
  }

  public record(runTimeSec: number, pose: GhostPose): void {
    this.fillGrid(Math.min(runTimeSec, GHOST_MAX_SEC), runTimeSec, pose);
    this.lastTime = runTimeSec;
    this.lastPose.x = pose.x;
    this.lastPose.y = pose.y;
    this.lastPose.z = pose.z;
    this.lastPose.yaw = pose.yaw;
  }

  public finish(finalTimeSec: number, pose: GhostPose): string | null {
    if (!(finalTimeSec >= 0 && finalTimeSec <= GHOST_MAX_SEC)) return null;
    this.fillGrid(finalTimeSec, finalTimeSec, pose);
    const grid = this.samples.slice(0, countGridSamples(finalTimeSec));
    return encodeSamples(finalTimeSec, [...grid, { x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw }]);
  }

  /** Cria as amostras da grade até `untilSec`, interpolando entre a posição anterior e a atual. */
  private fillGrid(untilSec: number, poseTimeSec: number, pose: GhostPose): void {
    let time = this.samples.length * GHOST_SAMPLE_INTERVAL_SEC;
    while (time <= untilSec + TIME_EPSILON) {
      const from = this.lastTime === null ? pose : this.lastPose;
      const span = this.lastTime === null ? 0 : poseTimeSec - this.lastTime;
      const t = span > 0 ? Math.min(1, (time - this.lastTime!) / span) : 1;
      this.samples.push(mixPoses(from, pose, t, { x: 0, y: 0, z: 0, yaw: 0 }));
      time = this.samples.length * GHOST_SAMPLE_INTERVAL_SEC;
    }
  }
}

function decodeBytes(text: string): DataView | null {
  if (!text.startsWith(FORMAT_PREFIX)) return null;
  try {
    const binary = atob(text.slice(FORMAT_PREFIX.length));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new DataView(bytes.buffer);
  } catch {
    return null;
  }
}

export class GhostPlayback {
  // Um só objeto para todas as leituras: `sample` roda a cada quadro.
  private pose: GhostPose = { x: 0, y: 0, z: 0, yaw: 0 };

  private constructor(
    public readonly durationSec: number,
    private samples: readonly GhostPose[]
  ) {}

  static decode(text: string): GhostPlayback | null {
    const view = decodeBytes(text);
    if (!view || view.byteLength < HEADER_BYTES) return null;
    const durationSec = view.getFloat64(0);
    if (!(durationSec >= 0 && durationSec <= GHOST_MAX_SEC)) return null;
    const count = countGridSamples(durationSec) + 1;
    if (view.byteLength !== HEADER_BYTES + count * SAMPLE_BYTES) return null;

    let x = view.getInt32(8);
    let y = view.getInt32(12);
    let z = view.getInt32(16);
    const samples: GhostPose[] = [];
    for (let offset = HEADER_BYTES; offset < view.byteLength; offset += SAMPLE_BYTES) {
      x += view.getInt16(offset);
      y += view.getInt16(offset + 2);
      z += view.getInt16(offset + 4);
      samples.push({
        x: x / POSITION_SCALE,
        y: y / POSITION_SCALE,
        z: z / POSITION_SCALE,
        yaw: view.getInt16(offset + 6) / YAW_SCALE,
      });
    }
    return new GhostPlayback(durationSec, samples);
  }

  /** O objeto devolvido é reaproveitado na próxima chamada. */
  public sample(runTimeSec: number): GhostPose | null {
    if (runTimeSec > this.durationSec + TIME_EPSILON) return null;
    const lastIndex = this.samples.length - 1;
    const time = Math.max(0, runTimeSec);
    const index = Math.max(0, Math.min(lastIndex - 1, Math.floor(time / GHOST_SAMPLE_INTERVAL_SEC)));
    const next = Math.min(lastIndex, index + 1);
    const startTime = index * GHOST_SAMPLE_INTERVAL_SEC;
    const endTime = next === lastIndex ? this.durationSec : next * GHOST_SAMPLE_INTERVAL_SEC;
    const span = endTime - startTime;
    const t = span > 0 ? Math.min(1, (time - startTime) / span) : 0;
    return mixPoses(this.samples[index], this.samples[next], t, this.pose);
  }
}

function ghostKey(mode: 'contest' | 'speed', levelId: string): string {
  return `${STORAGE_KEY_PREFIX}${mode}_${levelId}`;
}

export function loadGhost(
  storage: Storage,
  mode: 'contest' | 'speed',
  levelId: string
): GhostPlayback | null {
  try {
    return GhostPlayback.decode(storage.getItem(ghostKey(mode, levelId)) ?? '');
  } catch {
    return null;
  }
}

export function saveGhost(
  storage: Storage,
  mode: 'contest' | 'speed',
  levelId: string,
  encoded: string | null
): void {
  const key = ghostKey(mode, levelId);
  try {
    if (encoded === null) storage.removeItem(key);
    else storage.setItem(key, encoded);
  } catch {
    // Sem espaço: apaga o antigo, para o fantasma nunca ser de outro recorde.
    try {
      storage.removeItem(key);
    } catch {
      // Armazenamento bloqueado: não há o que apagar.
    }
  }
}
