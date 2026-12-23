import { BlockDef, LevelDef, ObjectiveDef } from '../types';
import { addIslands } from './islandUnder';
import { padOn } from './padOn';

const blocks: BlockDef[] = [
  { pos: [0, 20, 0], size: [10, 1.8, 10], rot: [0, 0, 0], kind: 'start' },
  { pos: [0, 12, -19], size: [9.5, 1.4, 26], rot: [-32, 0, 0], kind: 'angled' },
  { pos: [0, 4.2, -37], size: [9.5, 1.4, 14], rot: [27, 0, 0], kind: 'angled' },
  // 71m catapult leap
  { pos: [0, 18.4, -109.4], size: [12, 1.8, 15], rot: [12, 0, 12], kind: 'normal' },
  {
    pos: [-13.2, 27.6, -170], trait: { type: 'shrink', minScale: 0.45, period: 5 },
    size: [9.0, 3.0, 12],
    rot: [16, 16, -22],
    kind: 'moving',
    motion: { offset: [12, 3, 0], period: 4.8, phaseDeg: 0 },
  },
  { pos: [-34.3, 36.8, -227.9], size: [8.0, 5.0, 13], rot: [18, 22, -32], kind: 'angled' },
  { pos: [-8, 39.4, -235.8], size: [2.4, 11, 16], rot: [0, 14, 18], kind: 'wall' },
  // Mid-sky deck curving left
  { pos: [-44.9, 46, -293.7], size: [10, 1.6, 16], rot: [-14, 20, 0], kind: 'angled' },
  { pos: [-52.9, 44, -315.7], trait: { type: 'crumble', holdSec: 1.4, goneSec: 3 }, size: [10, 1.6, 11], rot: [24, 22, 0], kind: 'angled' },
  // Fast ferry climbing diagonally
  {
    pos: [-74, 57.2, -381.5],
    size: [10, 1.8, 15],
    rot: [10, 22, 0],
    kind: 'moving',
    motion: { offset: [-5, 3, 13], period: 4.5, phaseDeg: 0 },
  },
  {
    pos: [-87.2, 67.7, -444.7], trait: { type: 'blink', solidSec: 3, goneSec: 2 },
    size: [2.6, 11, 16],
    rot: [8, 24, 20],
    kind: 'moving',
    motion: { offset: [-6, 4, 0], period: 4.2, phaseDeg: 90 },
  },
  { pos: [-103.5, 75.6, -480.6], size: [14, 9, 1.6], rot: [0, 24, 0], kind: 'hazard' },
  { pos: [-113.5, 75.6, -502.6], size: [15, 2.2, 15], rot: [0, 24, 0], kind: 'goal' },
];

const objectives: ObjectiveDef[] = [
  { kind: 'core', pos: [10, 18.1, -87.7] },
  { kind: 'core', pos: [-18.3, 14, -137.1] },
  { kind: 'core', pos: [-25.4, 48, -281.7] },
  { kind: 'core', pos: [-73.9, 42.6, -345.2] },
  { kind: 'core', pos: [-68.9, 68.5, -415.6] },
  { kind: 'target', pos: [8.1, 28, -142.9] },
  { kind: 'target', pos: [-63, 49, -299.6] },
  { kind: 'target', pos: [-113.1, 76.7, -467.9] },
  padOn(blocks, 3),
  padOn(blocks, 7),
  padOn(blocks, 9),
];

export const level07SolarCatapult: LevelDef = {
  id: 'lvl_7',
  index: 6,
  code: '07',
  name: 'CATAPULTA SOLAR',
  description: 'Catapulta de slide inicial seguida de uma grande curva ascendente com balsas velozes.',
  spawnPos: [0, 22.1, 2],
  spawnYawDeg: 0,
  goalPos: [-113.5, 79, -502.6],
  goalRadius: 4.4,
  voidY: -28,
  medals: { gold: 38.0, silver: 50.0, bronze: 68.0 },
  blocks: addIslands(blocks, objectives),
  objectives,
};
