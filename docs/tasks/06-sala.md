# Task 06: sala para 8, cor do robô e código oculto
**Objetivo (usuário):** "evita gente nascendo fora da plataforma ou travando o host em sala aberta pro chat", "deixar cada jogador escolher a cor neon do próprio robô" e "esconde o código da sala na tela com 1 clique".
## Onde
`src/spawnGrid.ts`, `src/robotColors.ts` (paleta e regra da cor livre), `src/roomCodeMask.ts`, `src/colorPicker.ts` (DOM), `src/multiplayer.ts`, `src/reliablePackets.ts`, `index.html`, `src/style.css`, `src/main.ts`.
## Interface fixa
```ts
export const MAX_PLAYERS = 8;                                   // spawnGrid.ts
export function computeSpawnOffset(slotIndex: number, totalPlayers: number): { x: number; z: number };
export const ROBOT_COLORS: readonly string[];                   // robotColors.ts: a PLAYER_COLORS atual, mesma ordem
export function pickRobotColor(wanted: string | null, takenColors: string[]): string;
export function maskRoomCode(text: string, roomCode: string, isHidden: boolean): string;   // roomCodeMask.ts
// multiplayer.ts
hostRoom(name, levelIndex, wantedColor?: string | null); joinRoom(name, code, wantedColor?: string | null);
chooseColor(color: string): void;
// MultiplayerCallbacks, opcional:
onRemoteTeleport?: (from: THREE.Vector3, color: string) => void;
```
## Comportamentos
1. Largada: vagas 0 a 3 na fileira da frente (z 0) e 4 a 7 na de trás (z +1,8). Distância lateral de 1,65, com cada fileira centralizada pelo número de jogadores nela. Com 1 jogador, o deslocamento é 0,0. Vaga acima de 7 usa o resto da divisão por 8. Nas 10 fases, as 8 vagas ficam sobre a plataforma inicial, a pelo menos 0,6 da borda.
2. O host aceita no máximo 8 jogadores, com ele. Quem chega depois recebe `{ t: 'room_full' }`, não entra na lista e tem a conexão fechada em 1 s. No cliente recusado, o status fica `SALA CHEIA (8/8)`, com erro, e o aviso de sala encerrada não o substitui. Quando alguém sai, a vaga abre.
3. O host ignora todo pacote, menos `join`, de quem não está na lista. Um segundo `join` da mesma conexão é ignorado, sem reenviar a lista.
4. `pickRobotColor`: devolve a cor pedida se ela está na paleta e livre. Senão, a primeira cor livre na ordem da paleta. Sem cor livre, a primeira da paleta.
5. `join` leva `color` opcional. O pacote `{ t: 'set_color', color }` pede a troca. O host só aceita cor da paleta e livre, e então envia a lista nova. Pedido recusado não muda nada nem gera lista.
6. Cor nova na lista refaz o robô e a placa de nome do rival na mesma posição, e libera os antigos. Lista sem mudança de cor não refaz nada.
7. O lobby mostra as 8 cores. A do jogador fica marcada; as de outros ficam desativadas. A escolha fica gravada em `voidkick_robot_color` e vale fora da sala como pedido para a próxima.
8. O botão `OCULTAR CÓDIGO` / `MOSTRAR CÓDIGO` grava em `voidkick_hide_code` (desligado por padrão). Oculto, o código vira `••••` no banner, no aviso da corrida e nos textos de status, e o campo de código fica mascarado. Copiar código e copiar link continuam com o código real.
9. Ao abrir um link com `?room=`, o jogo tira o código da barra de endereço depois de ler, com `history.replaceState`.
10. `onRemoteTeleport` é chamado quando o estado novo de um rival fica a mais de 12 m do estado anterior dele. Recebe a posição anterior e a cor.
11. As cores vindas da rede passam por validação: `#` e 6 dígitos hexadecimais. Fora disso, o pacote é inválido.
12. O host aceita no máximo 1 troca de cor por jogador a cada 250 ms. Pedido antes disso é ignorado, sem lista nova.
13. Uma lista (`roster` ou `winner`) com mais de 8 jogadores é inválida, e o cliente a descarta.
14. Fora do multiplayer, o deslocamento de largada é 0,0: o solo sempre começa no ponto da fase, também depois de uma sala, com R, com a próxima fase ou com a escolha de fase.
## Corridas em par
Dois pedidos da mesma cor: o primeiro que chega ao host ganha, e o segundo fica com a cor que tinha. `join` do nono junto com uma saída: vale a ordem de chegada no host.
## Nunca
Mostrar o código na tela com o modo oculto ligado. Dar a dois jogadores a mesma cor. Pôr texto da rede em `innerHTML`.
