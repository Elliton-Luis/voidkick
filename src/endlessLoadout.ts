import { browserStorage, KeyValueStorage } from './browserStorage';
import { WeaponId } from './types';
import { WEAPON_ORDER } from './weapons';

export const ENDLESS_LOADOUT_STORAGE_KEY = 'voidkick_endless_loadout';
export const DEFAULT_ENDLESS_LOADOUT: readonly [WeaponId, WeaponId] = ['revolver', 'pistol'];

export function isEndlessLoadout(value: unknown): value is [WeaponId, WeaponId] {
  if (!Array.isArray(value) || value.length !== 2) return false;
  if (!value.every((id) => WEAPON_ORDER.includes(id)) || value[0] === value[1]) return false;
  return !value.includes('sniper') || value.includes('pistol');
}

/** Clique num cartão de arma: devolve a dupla nova. A sniper só entra com a pistola. */
export function equipEndlessWeapon(
  current: readonly WeaponId[],
  clicked: WeaponId
): [WeaponId, WeaponId] {
  const [first, second] = current;
  if (current.includes(clicked)) return [first, second];
  if (clicked === 'sniper') return ['sniper', 'pistol'];
  if (current.includes('sniper')) return ['pistol', clicked];
  return [second, clicked];
}

export function loadEndlessLoadout(
  storage: KeyValueStorage = browserStorage
): [WeaponId, WeaponId] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(ENDLESS_LOADOUT_STORAGE_KEY) ?? 'null');
    if (isEndlessLoadout(saved)) return saved;
  } catch {
    // Valor ilegível ou storage bloqueado: o jogo segue com o padrão.
  }
  return [...DEFAULT_ENDLESS_LOADOUT];
}

export function saveEndlessLoadout(
  loadout: readonly WeaponId[],
  storage: KeyValueStorage = browserStorage
): void {
  try {
    storage.setItem(ENDLESS_LOADOUT_STORAGE_KEY, JSON.stringify(loadout));
  } catch {
    // Storage cheio ou bloqueado: a escolha vale só até a troca de modo.
  }
}
