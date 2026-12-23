import { BlockDef, LevelDef, ObjectiveDef } from '../types';
import { addIslands } from './islandUnder';
import { padOn } from './padOn';

const blocks: BlockDef[] = [
  { pos: [0, 0, 0], size: [10, 1.8, 14], rot: [0, 0, 0], kind: 'start' },
  {
    pos: [9.9, 8, -49.3],
    size: [2.4, 11, 17],
    rot: [8, -6, 24],
    kind: 'moving',
    motion: { offset: [11, 0, 0], period: 4.6, phaseDeg: 0 },
  },
  {
    pos: [-14.8, 15.4, -101.1],
    size: [2.4, 11, 17],
    rot: [8, 10, -24],
    kind: 'moving',
    motion: { offset: [11, 0, 0], period: 4.6, phaseDeg: 180 },
  },
  { pos: [-27.1, 21.6, -155.4], size: [9.0, 1.5, 20], rot: [-14, -18, 0], kind: 'angled' },
  { pos: [-4.9, 28.4, -212.1], size: [9.0, 1.8, 15], rot: [20, -24, 40], kind: 'angled' },
  {
    pos: [22.2, 36.4, -266.4],
    size: [10, 1.8, 13],
    rot: [14, -22, 0],
    kind: 'moving',
    motion: { offset: [0, 7.5, 0], period: 4.2, phaseDeg: 60 },
  },
  { pos: [41.9, 45, -318.2], size: [9.0, 1.8, 15], rot: [20, -12, -38], kind: 'angled' },
  {
    pos: [61.6, 50.6, -367.5],
    size: [9.5, 1.6, 13],
    rot: [22, -16, 0],
    kind: 'moving',
    motion: { offset: [9, 0, -6], period: 4.4, phaseDeg: 120 },
  },
  { pos: [8.7, 43.4, -239.2], size: [13, 7, 1.6], rot: [0, -27, 0], kind: 'hazard' },
  { pos: [70.8, 55.9, -398.1], size: [12, 8, 1.6], rot: [0, -17, 0], kind: 'hazard' },
  { pos: [76.4, 54.3, -416.8], size: [14, 2.0, 14], rot: [0, -16, 0], kind: 'goal' },
];

const objectives: ObjectiveDef[] = [
  { kind: 'core', pos: [15.7, 10, -22.5] },
  { kind: 'core', pos: [-27.2, 16, -188.1] },
  { kind: 'core', pos: [62, 54.8, -338.8] },
  { kind: 'target', pos: [-34.6, 24.5, -125.2] },
  { kind: 'target', pos: [46.1, 35.7, -287] },
  padOn(blocks, 3),
  padOn(blocks, 6),
];

export const level04GravityPendulum: LevelDef = {
  id: 'lvl_4',
  index: 3,
  code: '04',
  name: 'PÊNDULO GRAVITACIONAL',
  description: 'Zigue-zague amplo em S com paredões oscilando em sentidos opostos e pistões verticais.',
  spawnPos: [0, 2.1, 3],
  spawnYawDeg: 0,
  goalPos: [76.4, 57.7, -416.8],
  goalRadius: 4.0,
  voidY: -26,
  medals: { gold: 35.0, silver: 45.5, bronze: 63.5 },
  blocks: addIslands(blocks, objectives),
  objectives,
};
