import { BlockDef, LevelDef, ObjectiveDef } from '../types';
import { addIslands } from './islandUnder';
import { padOn } from './padOn';

const blocks: BlockDef[] = [
  { pos: [0, 10, 0], size: [10, 1.8, 10], rot: [0, 0, 0], kind: 'start' },
  { pos: [0, 5.2, -16], size: [9, 1.4, 20], rot: [-25, 0, 0], kind: 'angled' },
  { pos: [0, 2.5, -30], size: [9.5, 1.4, 10], rot: [24, 0, 0], kind: 'angled' },
  {
    pos: [-14.1, 14.6, -89.2],
    size: [2.4, 11, 17],
    rot: [6, 5, -20],
    kind: 'moving',
    motion: { offset: [0, 5, 10], period: 4.8, phaseDeg: 0 },
  },
  {
    pos: [14.1, 24.7, -148.4], trait: { type: 'blink', solidSec: 3, goneSec: 2 },
    size: [2.4, 11, 17],
    rot: [6, -5, 20],
    kind: 'moving',
    motion: { offset: [0, 5, -10], period: 4.8, phaseDeg: 120 },
  },
  { pos: [5.4, 32.8, -207.6], size: [12, 1.8, 14], rot: [10, -30, 14], kind: 'normal' },
  { pos: [40.4, 42.2, -261.4], trait: { type: 'shrink', minScale: 0.4, period: 5 }, size: [9.5, 1.6, 18], rot: [14, -42, 34], kind: 'angled' },
  {
    pos: [80.7, 53, -312.5],
    size: [10, 1.8, 14],
    rot: [12, -35, 10],
    kind: 'moving',
    motion: { offset: [9, 4.5, -9], period: 5.0, phaseDeg: 0 },
  },
  {
    pos: [118.3, 65.1, -360.9],
    size: [7.5, 13.0, 7.5],
    rot: [14, 25, -18],
    kind: 'moving',
    motion: { spinDeg: [0, -35, 0] },
  },
  { pos: [142.5, 75.2, -406.6], trait: { type: 'crumble', holdSec: 1.4, goneSec: 3 }, size: [9.0, 1.6, 14], rot: [22, -25, 18], kind: 'angled' },
  { pos: [22.9, 47.5, -234.5], size: [14, 8, 1.6], rot: [0, -33, 0], kind: 'hazard' },
  { pos: [154.3, 83.3, -433.2], size: [14, 9, 1.6], rot: [0, -24, 0], kind: 'hazard' },
  { pos: [164, 82.6, -455], size: [15, 2.2, 15], rot: [0, -30, 0], kind: 'goal' },
];

const objectives: ObjectiveDef[] = [
  { kind: 'core', pos: [-18.7, 15.6, -56.8] },
  { kind: 'core', pos: [20.6, 19.8, -179.6] },
  { kind: 'core', pos: [12.8, 41.5, -241] },
  { kind: 'core', pos: [109, 51.1, -329.3] },
  { kind: 'core', pos: [139.2, 85.9, -435.3] },
  { kind: 'target', pos: [13.5, 24.7, -112.3] },
  { kind: 'target', pos: [48.8, 51.6, -296.2] },
  { kind: 'target', pos: [142.8, 76.2, -377.2] },
  padOn(blocks, 3),
  padOn(blocks, 5),
  padOn(blocks, 7),
  padOn(blocks, 9),
];

export const level08EventHorizon: LevelDef = {
  id: 'lvl_8',
  index: 7,
  code: '08',
  name: 'HORIZONTE DE EVENTOS',
  description: 'Jornada de 520m combinando slalom móvel, curva aérea inclinada e espiral até +83m.',
  spawnPos: [0, 12.1, 2],
  spawnYawDeg: 0,
  goalPos: [164, 86, -455],
  goalRadius: 4.4,
  voidY: -28,
  medals: { gold: 46.0, silver: 60.0, bronze: 81.0 },
  blocks: addIslands(blocks, objectives),
  objectives,
};
