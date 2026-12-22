import { ROBOT_COLORS } from './robotColors';

interface ColorPickerState {
  selected: string | null;
  taken: string[];
  onPick: (color: string) => void;
}

const pickHandlers = new WeakMap<HTMLElement, ColorPickerState['onPick']>();

function createSwatches(container: HTMLElement): void {
  ROBOT_COLORS.forEach((color, index) => {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'mp-color-swatch';
    swatch.style.color = color;
    swatch.title = `COR ${index + 1}`;
    swatch.setAttribute('aria-label', swatch.title);
    swatch.addEventListener('click', () => pickHandlers.get(container)?.(color));
    container.appendChild(swatch);
  });
}

/** Os botões são criados uma vez; depois só mudam a marca e o bloqueio. */
export function renderColorPicker(container: HTMLElement, state: ColorPickerState): void {
  if (!pickHandlers.has(container)) createSwatches(container);
  pickHandlers.set(container, state.onPick);
  ROBOT_COLORS.forEach((color, index) => {
    const swatch = container.children[index] as HTMLButtonElement;
    const isSelected = color === state.selected;
    swatch.classList.toggle('selected', isSelected);
    swatch.setAttribute('aria-pressed', String(isSelected));
    swatch.disabled = !isSelected && state.taken.includes(color);
  });
}
