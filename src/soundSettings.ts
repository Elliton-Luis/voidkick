export interface SoundSettings {
  volume: number;
  isMuted: boolean;
  isMusicOn: boolean;
}

const SOUND_STORAGE_KEY = 'voidkick_sound';
const DEFAULT_SETTINGS: SoundSettings = { volume: 1, isMuted: false, isMusicOn: true };

function readStoredFields(storage: Storage): Partial<Record<keyof SoundSettings, unknown>> {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(SOUND_STORAGE_KEY) ?? '{}');
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    // JSON inválido ou armazenamento bloqueado: o jogo segue com o padrão.
    return {};
  }
}

export function loadSoundSettings(storage: Storage): SoundSettings {
  const { volume, isMuted, isMusicOn } = readStoredFields(storage);
  return {
    volume:
      typeof volume === 'number' && Number.isFinite(volume)
        ? Math.min(1, Math.max(0, volume))
        : DEFAULT_SETTINGS.volume,
    isMuted: typeof isMuted === 'boolean' ? isMuted : DEFAULT_SETTINGS.isMuted,
    isMusicOn: typeof isMusicOn === 'boolean' ? isMusicOn : DEFAULT_SETTINGS.isMusicOn,
  };
}

export function saveSoundSettings(storage: Storage, settings: SoundSettings): void {
  try {
    storage.setItem(SOUND_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Sem armazenamento, a escolha vale só até fechar a aba.
  }
}
