export const MAX_PLAYERS = 8;

const PLAYERS_PER_ROW = 4;
const LATERAL_SPACING = 1.65;
const BACK_ROW_DEPTH = 1.8;

/** Deslocamento da vaga em relação ao ponto de largada: fileira da frente e, atrás, a segunda. */
export function computeSpawnOffset(slotIndex: number, totalPlayers: number): { x: number; z: number } {
  const slot = slotIndex % MAX_PLAYERS;
  const row = Math.floor(slot / PLAYERS_PER_ROW);
  const column = slot % PLAYERS_PER_ROW;
  const playersInRow = Math.min(
    Math.max(totalPlayers - row * PLAYERS_PER_ROW, column + 1),
    PLAYERS_PER_ROW
  );
  return {
    x: (column - (playersInRow - 1) / 2) * LATERAL_SPACING,
    z: row * BACK_ROW_DEPTH,
  };
}
