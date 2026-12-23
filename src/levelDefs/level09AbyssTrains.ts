import { BlockDef, LevelDef, ObjectiveDef } from '../types';
import { addIslands } from './islandUnder';
import { padOn } from './padOn';

const blocks: BlockDef[] = [
  { pos: [0, 2, 0], size: [11, 1.8, 15], rot: [0, 0, 0], kind: 'start' },
  // Train 1
  {
    pos: [-6.9, 8.9, -65.9],
    size: [8.5, 1.8, 22],
    rot: [4, 0, 0],
    kind: 'moving',
    motion: { offset: [0, 2, 18], period: 4.2, phaseDeg: 0 },
  },
  // Train 2
  {
    pos: [8.2, 17.8, -145.5],
    size: [8.5, 1.8, 22],
    rot: [4, 0, 0],
    kind: 'moving',
    motion: { offset: [0, 2, 18], period: 4.2, phaseDeg: 180 },
  },
  // Transfer station turning right
  { pos: [8.2, 26.7, -225.1], trait: { type: 'shrink', minScale: 0.4, period: 5 }, size: [12, 1.8, 16], rot: [14, -20, 0], kind: 'angled' },
  // Lateral crossing express walls
  {
    pos: [30.2, 37, -293.7],
    size: [3.0, 11, 18],
    rot: [0, -18, 16],
    kind: 'moving',
    motion: { offset: [15, 0, -5], period: 4.4, phaseDeg: 0 },
  },
  {
    pos: [52.2, 45.9, -362.3], trait: { type: 'blink', solidSec: 2.8, goneSec: 2 },
    size: [3.0, 11, 18],
    rot: [0, -22, -16],
    kind: 'moving',
    motion: { offset: [15, 0, -5], period: 4.4, phaseDeg: 180 },
  },
  // Train 3: diagonal ascending express
  {
    pos: [71.4, 54.1, -439.1], trait: { type: 'crumble', holdSec: 1.4, goneSec: 3 },
    size: [9.0, 1.8, 22],
    rot: [10, -20, 0],
    kind: 'moving',
    motion: { offset: [6, 4.5, -18], period: 4.5, phaseDeg: 45 },
  },
  // Train 4: final launch train
  {
    pos: [96.1, 64.4, -515.9],
    size: [9.0, 1.8, 20],
    rot: [14, -20, 0],
    kind: 'moving',
    motion: { offset: [5, 3, -16], period: 4.0, phaseDeg: 210 },
  },
  { pos: [19.2, 42.9, -259.4], size: [14, 8, 1.6], rot: [0, -18, 0], kind: 'hazard' },
  { pos: [107.6, 72.1, -558.7], size: [16, 9, 1.6], rot: [0, -15, 0], kind: 'hazard' },
  { pos: [115.3, 70.6, -587.3], size: [16, 2.2, 16], rot: [0, -20, 0], kind: 'goal' },
];

const objectives: ObjectiveDef[] = [
  { kind: 'core', pos: [7.5, 12.5, -34.1] },
  { kind: 'core', pos: [-11.1, 4.4, -107.9] },
  { kind: 'core', pos: [30.6, 36.9, -255.7] },
  { kind: 'core', pos: [30.7, 32.5, -331.4] },
  { kind: 'core', pos: [94.2, 66.3, -474.1] },
  { kind: 'core', pos: [94.1, 59.5, -554.7] },
  { kind: 'target', pos: [-6.8, 27.3, -185.3] },
  { kind: 'target', pos: [4.9, 35.9, -264] },
  { kind: 'target', pos: [76.4, 55, -397.1] },
  { kind: 'target', pos: [70.4, 55.3, -481.8] },
  padOn(blocks, 1),
  padOn(blocks, 3),
  padOn(blocks, 6),
  padOn(blocks, 7),
];

export const level09AbyssTrains: LevelDef = {
  id: 'lvl_9',
  index: 8,
  code: '09',
  name: 'TRENS DO ABISMO',
  description: 'Salte entre comboios velozes em uma rota em curva ascendente de 610 metros!',
  spawnPos: [0, 4.1, 3],
  spawnYawDeg: 0,
  goalPos: [115.3, 74, -587.3],
  goalRadius: 4.5,
  voidY: -28,
  medals: { gold: 45.0, silver: 59.5, bronze: 79.0 },
  blocks: addIslands(blocks, objectives),
  objectives,
};
