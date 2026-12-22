import { LevelDef } from './types';

export interface Medal {
  letter: 'S' | 'A' | 'B' | 'C';
  className: 'gold' | 'silver' | 'bronze' | 'clear';
}

export function rankMedal(time: number, targets: LevelDef['medals']): Medal {
  if (time <= targets.gold) return { letter: 'S', className: 'gold' };
  if (time <= targets.silver) return { letter: 'A', className: 'silver' };
  if (time <= targets.bronze) return { letter: 'B', className: 'bronze' };
  return { letter: 'C', className: 'clear' };
}
