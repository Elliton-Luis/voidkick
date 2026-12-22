import { SynthAudio } from './audio';
import { loadSoundSettings, saveSoundSettings, SoundSettings } from './soundSettings';

const TOAST_MS = 1000;

export type ShowToast = (text: string, durationMs?: number) => void;

export function isTextFieldFocused(): boolean {
  const focused = document.activeElement;
  if (focused instanceof HTMLTextAreaElement) return true;
  return focused instanceof HTMLInputElement && focused.type !== 'range';
}

interface ControlSet {
  mute: HTMLButtonElement;
  volume: HTMLInputElement;
  music: HTMLButtonElement;
}

function createControls(container: HTMLElement): ControlSet {
  container.innerHTML = `
    <button class="icon-btn sound-mute" type="button" title="SOM [M]" aria-label="SOM"></button>
    <input class="sound-volume" type="range" min="0" max="100" step="5" title="VOLUME" aria-label="VOLUME" />
    <button class="icon-btn sound-music" type="button" title="MÚSICA" aria-label="MÚSICA">♫</button>
  `;
  return {
    mute: container.querySelector<HTMLButtonElement>('.sound-mute')!,
    volume: container.querySelector<HTMLInputElement>('.sound-volume')!,
    music: container.querySelector<HTMLButtonElement>('.sound-music')!,
  };
}

function showControlState(sets: ControlSet[], settings: SoundSettings): void {
  for (const set of sets) {
    set.mute.textContent = settings.isMuted ? '🔇' : '🔊';
    set.mute.setAttribute('aria-pressed', String(settings.isMuted));
    set.volume.value = String(Math.round(settings.volume * 100));
    set.music.classList.toggle('off', !settings.isMusicOn);
    set.music.setAttribute('aria-pressed', String(settings.isMusicOn));
  }
}

function createToast(element: HTMLElement): ShowToast {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (text, durationMs = TOAST_MS) => {
    element.textContent = text;
    element.classList.remove('hidden');
    clearTimeout(timer);
    timer = setTimeout(() => element.classList.add('hidden'), durationMs);
  };
}

/** Liga os botões de som de todos os menus e a tecla M ao mesmo estado. Devolve o aviso do HUD. */
export function setupSoundControls(
  audio: SynthAudio,
  isInGame: () => boolean
): ShowToast {
  const settings = loadSoundSettings(localStorage);
  const sets = Array.from(document.querySelectorAll<HTMLElement>('.sound-controls'), createControls);
  const showToast = createToast(document.getElementById('sound-toast')!);

  const change = (changes: Partial<SoundSettings>): void => {
    Object.assign(settings, changes);
    audio.applySettings(settings);
    // Quem chama é sempre um gesto do usuário, então o áudio pode abrir.
    audio.unlock();
    saveSoundSettings(localStorage, settings);
    showControlState(sets, settings);
  };

  const toggleMuteByKey = (): void => {
    change({ isMuted: !settings.isMuted });
    if (isInGame()) showToast(settings.isMuted ? 'SOM DESLIGADO' : 'SOM LIGADO');
  };

  for (const set of sets) {
    set.mute.addEventListener('click', () => change({ isMuted: !settings.isMuted }));
    set.music.addEventListener('click', () => change({ isMusicOn: !settings.isMusicOn }));
    set.volume.addEventListener('pointerup', () => set.volume.blur());
    set.volume.addEventListener('input', () => {
      change({ volume: Number(set.volume.value) / 100, isMuted: false });
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!isTextFieldFocused()) toggleMuteByKey();
  });

  audio.applySettings(settings);
  showControlState(sets, settings);
  return showToast;
}
