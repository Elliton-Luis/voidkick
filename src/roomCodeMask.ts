const HIDDEN_ROOM_CODE = '••••';

export function maskRoomCode(text: string, roomCode: string, isHidden: boolean): string {
  if (!isHidden || !roomCode) return text;
  return text.replaceAll(roomCode, HIDDEN_ROOM_CODE);
}
