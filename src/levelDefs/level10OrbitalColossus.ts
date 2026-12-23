import { BlockDef, LevelDef, ObjectiveDef } from '../types';
import { addIslands } from './islandUnder';
import { padOn } from './padOn';

const blocks: BlockDef[] = [
  { pos: [0, 20, 0], size: [11, 1.8, 11], rot: [0, 0, 0], kind: 'start' },
  { pos: [0, 11.5, -20], size: [9.5, 1.4, 26], rot: [-32, 0, 0], kind: 'angled' },
  { pos: [0, 4.5, -38], size: [10, 1.5, 13], rot: [26, 0, 0], kind: 'angled' },
  // Turbine 1
  {
    pos: [0, 22.7, -116.4],
    size: [22, 2.2, 12],
    rot: [10, 0, 0],
    kind: 'moving',
    motion: { spinDeg: [0, 0, 26] },
  },
  // Shuttling twin islands veering right then left
  {
    pos: [19.6, 33.9, -186.4], trait: { type: 'shrink', minScale: 0.4, period: 5 },
    size: [9.5, 1.8, 15],
    rot: [14, -14, -18],
    kind: 'moving',
    motion: { offset: [9, 4, -9], period: 5.0, phaseDeg: 0 },
  },
  {
    pos: [33.6, 45.1, -256.4], trait: { type: 'blink', solidSec: 2.8, goneSec: 2 },
    size: [9.5, 1.8, 15],
    rot: [14, 12, 18],
    kind: 'moving',
    motion: { offset: [-9, 4, -9], period: 5.0, phaseDeg: 180 },
  },
  // Mid-checkpoint sky deck turning left (-X)
  { pos: [14, 56.3, -326.4], trait: { type: 'crumble', holdSec: 1.2, goneSec: 3 }, size: [13, 2.0, 16], rot: [12, 24, 0], kind: 'normal' },
  // Ascending wall-jump gauntlet climbing toward -X, -Z
  {
    pos: [-11.2, 69.6, -390.8],
    size: [2.6, 13, 18],
    rot: [6, 22, 18],
    kind: 'moving',
    motion: { offset: [0, 7.5, 10], period: 4.6, phaseDeg: 0 },
  },
  {
    pos: [-44.8, 82.9, -455.2], trait: { type: 'blink', solidSec: 2.8, goneSec: 2, phaseSec: 2 },
    size: [2.6, 13, 18],
    rot: [6, 22, -18],
    kind: 'moving',
    motion: { offset: [0, 7.5, -10], period: 4.6, phaseDeg: 140 },
  },
  // Turbine 2 at +96m
  {
    pos: [-64.4, 96.2, -522.4],
    size: [14, 2.4, 14],
    rot: [16, 20, 0],
    kind: 'moving',
    motion: { offset: [9, 0, 0], period: 5.4, spinDeg: [0, 34, 0] },
  },
  // Final fast ferry to the Citadel at +116m
  {
    pos: [-84, 106.7, -589.6],
    size: [10, 1.8, 16],
    rot: [18, 20, 0],
    kind: 'moving',
    motion: { offset: [-4, 4, 14], period: 4.2, phaseDeg: 90 },
  },
  { pos: [1.4, 73.9, -358.6], size: [15, 8, 1.6], rot: [0, 21, 0], kind: 'hazard' },
  { pos: [-96.2, 116.3, -629.5], size: [16, 10, 1.6], rot: [0, 17, 0], kind: 'hazard' },
  { pos: [-103.6, 115.8, -654], size: [17, 2.4, 17], rot: [0, 20, 0], kind: 'goal' },
];

const objectives: ObjectiveDef[] = [
  { kind: 'core', pos: [11, 20.6, -77.2] },
  { kind: 'core', pos: [-1.8, 19.3, -154.6] },
  { kind: 'core', pos: [38.4, 46.5, -219] },
  { kind: 'core', pos: [-8.8, 54, -354.6] },
  { kind: 'core', pos: [-17.4, 82.3, -428.6] },
  { kind: 'core', pos: [-66.1, 81.6, -485.4] },
  { kind: 'core', pos: [-81.3, 118.3, -623] },
  { kind: 'target', pos: [24.2, 33.3, -147.4] },
  { kind: 'target', pos: [9.4, 55.7, -287.4] },
  { kind: 'target', pos: [-40.4, 80.3, -416.5] },
  { kind: 'target', pos: [-59.8, 106.5, -560.2] },
  padOn(blocks, 3),
  padOn(blocks, 6),
  padOn(blocks, 9),
  padOn(blocks, 10),
];

export const level10OrbitalColossus: LevelDef = {
  id: 'lvl_10',
  index: 9,
  code: '10',
  name: 'COLOSSO ORBITAL',
  description: 'Odisseia de 690m em S: turbinas giratórias, balsas longas e subida até +116m!',
  spawnPos: [0, 22.1, 2],
  spawnYawDeg: 0,
  goalPos: [-103.6, 119.2, -654],
  goalRadius: 4.8,
  voidY: -30,
  medals: { gold: 56.0, silver: 73.0, bronze: 99.0 },
  blocks: addIslands(blocks, objectives),
  objectives,
};
