import { WeaponId } from './types';
import { WEAPON_ORDER } from './weapons';

const SPEED_START_STORAGE_KEY = 'voidkick_speed_start';
const DEFAULT_SPEED_START: WeaponId = 'revolver';

export function loadSpeedStartWeapon(): WeaponId {
  try {
    const saved = localStorage.getItem(SPEED_START_STORAGE_KEY);
    return WEAPON_ORDER.find((id) => id === saved) ?? DEFAULT_SPEED_START;
  } catch {
    // Storage bloqueado pelo navegador: o jogo segue com o padrão.
    return DEFAULT_SPEED_START;
  }
}

export function saveSpeedStartWeapon(id: WeaponId): void {
  try {
    localStorage.setItem(SPEED_START_STORAGE_KEY, id);
  } catch {
    // Storage cheio ou bloqueado: a escolha vale só nesta visita.
  }
}
