import { BlockDef, LevelDef, ObjectiveDef } from '../types';
import { addIslands } from './islandUnder';
import { padOn } from './padOn';

const blocks: BlockDef[] = [
  { pos: [0, 0, 0], size: [11, 1.8, 16], rot: [0, 0, 0], kind: 'start' },
  { pos: [0, 4, -39.1], size: [9, 1.4, 14], rot: [18, 0, 0], kind: 'angled' },
  { pos: [-6.9, 12.6, -87.4], size: [11, 1.8, 14], rot: [6, -12, -8], kind: 'normal' },
  // Lateral ferry shifting the route rightward
  {
    pos: [6.9, 18.9, -135.7],
    size: [10, 1.6, 12],
    rot: [8, -16, 0],
    kind: 'moving',
    motion: { offset: [12, 0, 0], period: 5.0, phaseDeg: 0 },
  },
  // Curved twin route turning right (+X)
  { pos: [16.1, 25.2, -186.3], trait: { type: 'shrink', minScale: 0.45, period: 5 }, size: [7.8, 1.4, 14], rot: [14, -24, -26], kind: 'angled' },
  { pos: [39.1, 28.1, -184], size: [2.4, 10.5, 16], rot: [4, -18, 16], kind: 'wall' },
  // Elevating moving launch pad climbing to +41m
  {
    pos: [39.1, 33.9, -239.2],
    size: [9.5, 1.6, 13],
    rot: [16, -20, 0],
    kind: 'moving',
    motion: { offset: [4, 5.5, -7], period: 4.6, phaseDeg: 90 },
  },
  { pos: [55.2, 41.4, -296.7], size: [14, 2.0, 14], rot: [0, -20, 0], kind: 'goal' },
];

const objectives: ObjectiveDef[] = [
  { kind: 'core', pos: [-14.3, 13.3, -61.7] },
  { kind: 'core', pos: [26.5, 18.7, -174.2] },
  { kind: 'target', pos: [13.5, 21.8, -107.7] },
  padOn(blocks, 3),
];

export const level01Ignition: LevelDef = {
  id: 'lvl_1',
  index: 0,
  code: '01',
  name: 'IGNIÇÃO NO VÁCUO',
  description: 'Grandes saltos em curva ascendente com balsas móveis sobre o abismo.',
  spawnPos: [0, 2.1, 4],
  spawnYawDeg: 0,
  goalPos: [55.2, 44.8, -296.7],
  goalRadius: 4.0,
  voidY: -26,
  medals: { gold: 23.5, silver: 31.5, bronze: 44.5 },
  blocks: addIslands(blocks, objectives),
  objectives,
};
