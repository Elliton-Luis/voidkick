import { BlockDef, LevelDef, ObjectiveDef } from '../types';
import { addIslands } from './islandUnder';
import { padOn } from './padOn';

const blocks: BlockDef[] = [
  { pos: [0, 0, 0], size: [10, 1.8, 14], rot: [0, 0, 0], kind: 'start' },
  { pos: [0, 5.7, -47.9], size: [9, 1.5, 14], rot: [16, 0, 8], kind: 'angled' },
  { pos: [10.1, 12.6, -103.4], trait: { type: 'shrink', minScale: 0.45, period: 5 }, size: [9, 1.5, 16], rot: [10, -24, 30], kind: 'angled' },
  {
    pos: [37.8, 20.2, -151.3],
    size: [9.5, 1.6, 15],
    rot: [10, -58, 32],
    kind: 'moving',
    motion: { offset: [8, 4, -6], period: 5.0, phaseDeg: 0 },
  },
  { pos: [85.7, 27.8, -174], trait: { type: 'blink', solidSec: 3, goneSec: 2 }, size: [10, 1.6, 16], rot: [8, -94, 34], kind: 'angled' },
  {
    pos: [131.1, 35.4, -148.8],
    size: [9.5, 1.6, 15],
    rot: [10, -132, 32],
    kind: 'moving',
    motion: { offset: [-6, 4, 8], period: 5.0, phaseDeg: 180 },
  },
  { pos: [161.4, 42.3, -93.3], size: [10, 1.6, 16], rot: [16, -175, 12], kind: 'normal' },
  // Center shortcut across the ring (requires 3 hops + climbing +48m!)
  {
    pos: [42.9, 18.9, -60.5],
    isShortcut: true,
    size: [7.0, 1.6, 10],
    rot: [22, -55, 18],
    kind: 'moving',
    motion: { offset: [0, 6, 0], period: 4.0, phaseDeg: 30 },
  },
  {
    pos: [83.2, 32.8, -90.8],
    isShortcut: true,
    size: [7.5, 28.0, 7.5],
    rot: [10, 0, -12],
    kind: 'moving',
    motion: { spinDeg: [0, 36, 0] },
  },
  { pos: [123.6, 42.2, -60.5], size: [7.5, 1.6, 10], rot: [20, -125, -18], kind: 'angled', isShortcut: true },
  { pos: [147.8, 48.2, -118.3], size: [13, 8, 1.6], rot: [0, -151, 0], kind: 'hazard' },
  { pos: [161.4, 48, -30.2], size: [15, 2.0, 15], rot: [0, 180, 0], kind: 'goal' },
];

const objectives: ObjectiveDef[] = [
  { kind: 'core', pos: [-11, 8.9, -23.9] },
  { kind: 'core', pos: [34.3, 7.4, -121.3] },
  { kind: 'core', pos: [113.7, 39.6, -171] },
  { kind: 'core', pos: [136.6, 28.8, -115.8] },
  { kind: 'target', pos: [18.8, 14.2, -73.1] },
  { kind: 'target', pos: [55.3, 28, -176.2] },
  padOn(blocks, 1),
  padOn(blocks, 3),
  padOn(blocks, 5),
];

export const level05SaturnRing: LevelDef = {
  id: 'lvl_5',
  index: 4,
  code: '05',
  name: 'ANEL DE SATURNO',
  description: 'Órbita colossal de 180° subindo até +48m — contorne o anel ou escale a torre giratória!',
  spawnPos: [0, 2.1, 3],
  spawnYawDeg: 0,
  goalPos: [161.4, 51.4, -30.2],
  goalRadius: 4.2,
  voidY: -28,
  medals: { gold: 35.5, silver: 47.5, bronze: 65.0 },
  blocks: addIslands(blocks, objectives),
  objectives,
};
