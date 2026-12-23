import { BlockDef, LevelDef, ObjectiveDef } from '../types';
import { addIslands } from './islandUnder';
import { padOn } from './padOn';

const blocks: BlockDef[] = [
  { pos: [0, 0, 0], size: [10, 1.8, 14], rot: [0, 0, 0], kind: 'start' },
  { pos: [12.4, 7.1, -42.4], size: [2.2, 10.5, 17], rot: [6, 0, 20], kind: 'wall' },
  {
    pos: [-12.9, 13.6, -91.9],
    size: [2.2, 10.5, 16],
    rot: [8, 0, -22],
    kind: 'moving',
    motion: { offset: [0, 3.5, 11], period: 4.8, phaseDeg: 45 },
  },
  { pos: [9.5, 20.7, -143.7], size: [9.5, 1.6, 12], rot: [20, 18, 36], kind: 'angled' },
  { pos: [0.1, 25.4, -193.2], trait: { type: 'blink', solidSec: 3, goneSec: 2 }, size: [12, 1.8, 12], rot: [10, -28, -14], kind: 'normal' },
  {
    pos: [-32.9, 32.5, -233.2],
    size: [4.8, 14, 4.8],
    rot: [10, 35, -8],
    kind: 'moving',
    motion: { offset: [-8, 4.5, -6], period: 5.0, phaseDeg: 0 },
  },
  { pos: [-56.5, 30.1, -230.8], size: [8.5, 1.4, 18], rot: [12, 46, -34], kind: 'angled' },
  { pos: [-80.1, 36.6, -282.6], size: [9.5, 1.5, 18], rot: [-18, 28, 0], kind: 'angled' },
  { pos: [-115.4, 44.8, -348.6], size: [14, 2.0, 14], rot: [0, 28, 0], kind: 'goal' },
];

const objectives: ObjectiveDef[] = [
  { kind: 'core', pos: [9.5, 16.4, -72.2] },
  { kind: 'core', pos: [-43.6, 23.3, -221.1] },
  { kind: 'target', pos: [18.6, 30.1, -171.1] },
  padOn(blocks, 3),
  padOn(blocks, 6),
];

export const level02OrbitalAngles: LevelDef = {
  id: 'lvl_2',
  index: 1,
  code: '02',
  name: 'ÂNGULOS ORBITAIS',
  description: 'Paredões móveis inclinados e curva fechada à esquerda: cada toque recarrega suas armas!',
  spawnPos: [0, 2.1, 3],
  spawnYawDeg: 0,
  goalPos: [-115.4, 48.2, -348.6],
  goalRadius: 4.0,
  voidY: -26,
  medals: { gold: 30.0, silver: 40.0, bronze: 57.5 },
  blocks: addIslands(blocks, objectives),
  objectives,
};
