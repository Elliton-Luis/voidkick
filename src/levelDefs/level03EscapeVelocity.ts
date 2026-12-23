import { BlockDef, LevelDef, ObjectiveDef } from '../types';
import { addIslands } from './islandUnder';
import { padOn } from './padOn';

const blocks: BlockDef[] = [
  { pos: [0, 16, 0], size: [10, 1.8, 10], rot: [0, 0, 0], kind: 'start' },
  { pos: [0, 9.5, -18], size: [9, 1.4, 24], rot: [-28, 0, 0], kind: 'angled' },
  { pos: [0, 4.2, -34], size: [9.5, 1.4, 10], rot: [25, 0, 0], kind: 'angled' },
  { pos: [7.2, 17.2, -96.7], size: [11, 1.8, 15], rot: [15, -10, -14], kind: 'normal' },
  {
    pos: [28.9, 29.3, -147.3],
    size: [2.4, 12, 15],
    rot: [5, -15, 14],
    kind: 'moving',
    motion: { offset: [0, 7.5, 0], period: 4.5, phaseDeg: 0 },
  },
  { pos: [9.6, 41.4, -197.9], trait: { type: 'crumble', holdSec: 1.6, goneSec: 3 }, size: [8.5, 1.6, 15], rot: [24, 20, -38], kind: 'angled' },
  {
    pos: [-16.9, 52.9, -248.5],
    size: [10, 2.2, 12],
    rot: [16, 18, 18],
    kind: 'moving',
    motion: { offset: [6, 0, 0], period: 6.0, spinDeg: [0, 28, 0] },
  },
  { pos: [-41, 63.1, -301.5], size: [8.5, 1.8, 11], rot: [16, 22, -14], kind: 'angled' },
  {
    pos: [-50.6, 71.5, -357],
    size: [8.5, 1.8, 11],
    rot: [20, 10, 14],
    kind: 'moving',
    motion: { offset: [-8, 3.5, -6], period: 4.8, phaseDeg: 180 },
  },
  { pos: [-67.5, 78.7, -412.5], size: [15, 2.2, 15], rot: [0, 18, 0], kind: 'goal' },
];

const objectives: ObjectiveDef[] = [
  { kind: 'core', pos: [7.9, 29.3, -126.3] },
  { kind: 'core', pos: [7, 38.2, -228.8] },
  { kind: 'core', pos: [-56.6, 74.3, -327.4] },
  { kind: 'target', pos: [32.3, 40.4, -177.6] },
  { kind: 'target', pos: [-41.7, 54, -269.2] },
  padOn(blocks, 4),
  padOn(blocks, 7),
];

export const level03EscapeVelocity: LevelDef = {
  id: 'lvl_3',
  index: 2,
  code: '03',
  name: 'VELOCIDADE DE ESCAPE',
  description: 'Mega-rampa de slide seguida de uma escalada em S até +79m por elevadores e prismas.',
  spawnPos: [0, 18.1, 2],
  spawnYawDeg: 0,
  goalPos: [-67.5, 82.1, -412.5],
  goalRadius: 4.2,
  voidY: -22,
  medals: { gold: 35.5, silver: 46.5, bronze: 63.5 },
  blocks: addIslands(blocks, objectives),
  objectives,
};
