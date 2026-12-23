import { BlockDef, LevelDef, ObjectiveDef } from '../types';
import { addIslands } from './islandUnder';
import { padOn } from './padOn';

const blocks: BlockDef[] = [
  { pos: [0, 0, 0], size: [10, 1.8, 14], rot: [0, 0, 0], kind: 'start' },
  {
    pos: [-9.7, 7.7, -51.6],
    size: [2.2, 10.5, 20],
    rot: [0, 0, -12],
    kind: 'moving',
    motion: { offset: [0, 0, 12], period: 4.4, phaseDeg: 0 },
  },
  {
    pos: [9.6, 14.8, -103.2],
    size: [2.2, 10.5, 20],
    rot: [0, 0, 12],
    kind: 'moving',
    motion: { offset: [0, 0, 12], period: 4.4, phaseDeg: 180 },
  },
  {
    pos: [-0.1, 24.5, -159.9], trait: { type: 'blink', solidSec: 3, goneSec: 2 },
    size: [11.0, 2.4, 14],
    rot: [0, 0, 0],
    kind: 'moving',
    motion: { spinDeg: [0, 0, 32] },
  },
  // 90° turn deck at base of the vertical chimney
  { pos: [10.2, 29.7, -216.6], size: [12, 1.8, 14], rot: [12, -45, 0], kind: 'normal' },
  // Vertical chimney climbing +58m while angling toward +X
  {
    pos: [36, 43.9, -247.5], trait: { type: 'crumble', holdSec: 1.4, goneSec: 3 },
    size: [2.4, 14, 15],
    rot: [6, -35, 15],
    kind: 'moving',
    motion: { offset: [0, 7.5, 0], period: 4.2, phaseDeg: 0 },
  },
  {
    pos: [51.5, 60.7, -281],
    size: [2.4, 14, 15],
    rot: [6, -35, -15],
    kind: 'moving',
    motion: { offset: [0, 7.5, 0], period: 4.2, phaseDeg: 180 },
  },
  { pos: [74.7, 77.5, -304.2], size: [10, 1.8, 13], rot: [22, -40, 0], kind: 'angled' },
  { pos: [86.3, 90.7, -314.5], size: [14, 8, 1.6], rot: [0, -48, 0], kind: 'hazard' },
  { pos: [97.9, 87.8, -324.8], size: [15, 2.0, 15], rot: [0, -45, 0], kind: 'goal' },
];

const objectives: ObjectiveDef[] = [
  { kind: 'core', pos: [10.3, 18.3, -73.5] },
  { kind: 'core', pos: [-6.8, 18.1, -190.4] },
  { kind: 'core', pos: [53.7, 58.3, -259.6] },
  { kind: 'core', pos: [54.6, 61.1, -301.1] },
  { kind: 'target', pos: [-18.6, 9.9, -23.2] },
  { kind: 'target', pos: [34.6, 40.8, -222.4] },
  { kind: 'target', pos: [77, 87.7, -325] },
  padOn(blocks, 2),
  padOn(blocks, 4),
  padOn(blocks, 7),
];

export const level06InvertedTrench: LevelDef = {
  id: 'lvl_6',
  index: 5,
  code: '06',
  name: 'TRINCHEIRA INVERTIDA',
  description: 'Paredes deslizantes, hélice giratória, curva de 90° e chaminé vertical até +88m.',
  spawnPos: [0, 2.1, 3],
  spawnYawDeg: 0,
  goalPos: [97.9, 91.2, -324.8],
  goalRadius: 4.2,
  voidY: -26,
  medals: { gold: 40.0, silver: 51.5, bronze: 71.0 },
  blocks: addIslands(blocks, objectives),
  objectives,
};
