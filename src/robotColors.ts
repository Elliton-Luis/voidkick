export const ROBOT_COLORS: readonly string[] = [
  '#26d9ff',
  '#ff8c24',
  '#39e58c',
  '#ff3355',
  '#d946ef',
  '#facc15',
  '#60a5fa',
  '#fb7185',
];

/** A cor pedida, se é da paleta e está livre; senão, a primeira livre. */
export function pickRobotColor(wanted: string | null, takenColors: string[]): string {
  const isFree = (color: string): boolean => !takenColors.includes(color);
  if (wanted !== null && ROBOT_COLORS.includes(wanted) && isFree(wanted)) return wanted;
  return ROBOT_COLORS.find(isFree) ?? ROBOT_COLORS[0];
}
