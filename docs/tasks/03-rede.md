# Task 03: rede leve e firme com internet ruim

**Objetivo:** enviar menos mensagens e não travar as posições quando um pacote se perde. Corrigir o nome do jogador que entra como HTML.
**Porquê (usuário, 2026-12-22):** "mesmo com internet meio ruim dado os devidos limites".
**Medido antes, 4 jogadores:** o host envia 200 mensagens/s e 150 a 190 kbps. O PeerJS usa canal com reenvio e fila de até 8 MB.

## Onde cada peça vai
- `src/playerStateCodec.ts`: formato binário. Sem PeerJS e sem DOM.
- `src/playerStateSync.ts`: regras de envio e de recepção (ritmo, repetição, ordem, agrupamento). Sem PeerJS e sem DOM; o relógio entra por parâmetro.
- `src/multiplayer.ts`: liga as peças ao PeerJS. `src/rosterView.ts`: desenha a lista de jogadores e o placar. `src/main.ts`: só `renderMpRoster`, o placar em `showMultiplayerWinner` e a chamada de `preload`.

## Interface fixa
```ts
// playerStateCodec.ts
export interface PlayerStateRecord { netId: number; sequence: number; position: [number, number, number];
  velocity: [number, number, number]; yaw: number; pitch: number; weapon: WeaponId; isSliding: boolean }
export const STATE_RECORD_BYTES = 27;
export function encodePlayerStates(records: PlayerStateRecord[]): ArrayBuffer;
export function decodePlayerStates(buffer: ArrayBuffer): PlayerStateRecord[] | null; // null = inválido
export function isNewerSequence(candidate: number, current: number): boolean;
// playerStateSync.ts
export const STATE_INTERVAL_MS = 33; export const IDLE_RESEND_MS = 250;
export const MAX_BUFFERED_STATE_BYTES = 0; export const EXTRAPOLATION_LIMIT_SEC = 0.5;
export type LocalState = Omit<PlayerStateRecord, 'netId' | 'sequence'>;
export class LocalStateSender { constructor(netId: number); next(state: LocalState, nowMs: number): PlayerStateRecord | null }
export class HostStateRelay {
  accept(senderNetId: number, records: PlayerStateRecord[]): PlayerStateRecord | null;
  setLocal(record: PlayerStateRecord): void; remove(netId: number): void;
  isFlushDue(nowMs: number): boolean; markFlushed(nowMs: number): void;
  collectFor(receiverNetId: number): PlayerStateRecord[]; // pendentes desse destinatário; marca como entregues
}
export class RemoteSequenceFilter { accept(record: PlayerStateRecord): boolean; remove(netId: number): void }
```

## Formato
Cabeçalho de 2 bytes: versão `1` e quantidade (0 a 255). Depois, 27 bytes por jogador, little-endian: `netId` uint16; `sequence` uint16; posição 3×float32; velocidade 3×int16 em cm/s, limitada a ±327,67 m/s; yaw uint16, com a volta de 2π dividida em 65.536; pitch int16 em 1/10.000 rad; 1 byte com o índice da arma em `WEAPON_ORDER` nos bits 0 a 2 e o slide no bit 3.

## Comportamentos
1. Codificar e decodificar devolve os mesmos dados. Tolerâncias: posição 1e-3, velocidade 0,005, pitch 1e-4, yaw 1e-4 em módulo 2π. Yaw negativo ou maior que 2π funciona.
2. `decodePlayerStates` devolve `null` se: a versão não é 1, o tamanho não bate com a quantidade, há menos de 2 bytes, uma posição não é finita, a arma não existe. Nunca lança erro.
3. `isNewerSequence`: diferença em módulo 65.536 entre 1 e 32.767 é nova. Igual ou mais antiga não é. 0 é mais nova que 65.535.
4. `LocalStateSender.next`: a primeira chamada devolve um registro. Depois devolve `null` antes de 33 ms do último envio. Estado igual ao último enviado só volta a sair 250 ms depois. A sequência sobe 1 por envio e volta a 0 depois de 65.535.
5. `HostStateRelay.accept`: aceita só o registro cujo `netId` é o do remetente e cuja sequência é nova; devolve esse registro. Nos outros casos devolve `null` e não guarda nada.
6. `collectFor(X)` devolve o último estado de cada outro jogador que X ainda não recebeu. Nunca inclui o próprio X. Uma segunda chamada sem estado novo devolve lista vazia. `remove` apaga o jogador como remetente e como destinatário.
7. `isFlushDue` é verdadeiro na primeira vez e a partir de 33 ms do último `markFlushed`.
8. O host envia no `update` **e** quando recebe um estado, sempre que `isFlushDue`. Assim ele repassa mesmo com a aba escondida. Lista vazia não gera pacote.
9. Cada conexão ganha um segundo canal na mesma `peerConnection`: `negotiated: true`, `id: 64`, `ordered: false`, `maxRetransmits: 0`, `binaryType: 'arraybuffer'`. Só estados passam por ele. Se ele não está aberto ou ainda tem byte na fila (`bufferedAmount` maior que 0), o estado é descartado e **não** é marcado como entregue.
10. `MpPlayerInfo` ganha `netId`. O host dá 0 a si e números crescentes aos outros, sem reuso na mesma sala. Chegada, saída, sorteio de cor e `slotIndex` ficam como hoje.
11. O cliente aceita estados só de `netId` presente na lista, diferente do seu e com sequência nova.
12. Sem estado novo por mais de 0,5 s, o rival para de ser extrapolado. A suavização e o fator 0,45 ficam como hoje.
13. Tiro: o pacote confiável leva `id`, a arma, uma origem e a lista de fins, em centímetros inteiros. `onRemoteShot` recebe os mesmos `ShotTraceEvent` de hoje, com tolerância de 0,01. Tiro sem rastro não gera pacote.
14. Empurrão, queda, vitória, início e lista de jogadores continuam no canal confiável, com o mesmo conteúdo.
15. `peerjs` entra por `import('peerjs')`, fora do arquivo principal. `preload()` baixa o módulo e engole a falha, que aparece ao criar ou entrar. `main.ts` chama `preload()` ao abrir a tela multiplayer.
16. Se o download falha ao criar ou entrar: status `FALHA AO CARREGAR A REDE. TENTE DE NOVO`, com erro, e a próxima tentativa baixa de novo.
17. Se o servidor de sinalização cai (`disconnected`) e o `Peer` é o atual, o código chama `reconnect()` depois de 3 s e repete enquanto cair. As conexões entre jogadores continuam.
18. O evento `open` depois de uma reconexão **não** recria a lista, não zera vitórias e não abre outra conexão. No host, o status volta a `SALA <código> ATIVA`; no cliente conectado, a `CONECTADO // SALA <código>`.
19. A lista e o placar escrevem o nome com `textContent`. A estrutura, as classes e os estilos ficam iguais.

## Corridas em par
- `disconnect()` durante o download do módulo: a tentativa é abandonada e não cria `Peer`.
- Duas tentativas seguidas (criar e entrar): só a última cria `Peer`.
- `disconnect()` durante a espera de 3 s: não há reconexão.
- Jogador sai com estado pendente: `remove` apaga, e ninguém recebe o estado dele.
- Estado chega antes da lista: é ignorado, e o próximo chega em até 250 ms.

## Nunca
- Nunca aceitar estado em nome de outro jogador.
- Nunca pôr texto da rede em `innerHTML`.
- Nunca enfileirar estados: estado velho não serve.
- Nunca mudar a regra de acerto, empurrão ou vitória.

## Limite conhecido
Todos na sala precisam da mesma versão. O agrupamento no host pode somar até 33 ms no repasse entre dois clientes.

## Adendo depois da revisão de segurança (2026-12-22)
20. `parseReliablePacket` devolve `null` para `knock` com uma componente de `imp` acima de 100 em módulo, ou com `stun` negativo ou acima de 2. O maior caso legítimo é 69,5 e 1,15. Motivo: um valor absurdo levava a posição do host a infinito, e isso invalidava o lote de estados de todos.
21. `parseReliablePacket` devolve `null` para `roster` e `start_race` com `levelIndex` que não é um inteiro entre 0 e a última fase de `LEVELS`.
Os limites exatos (100, -100, 2, 0, última fase) são aceitos.

**Fila zero no comportamento 9 (medido em 2026-12-22):** com 15% de perda, o limite antigo de 4.096 bytes guardava posições velhas, e a idade p95 da posição ficava entre 2,0 e 3,8 s. Com fila zero, fica entre 0,6 e 0,9 s.
