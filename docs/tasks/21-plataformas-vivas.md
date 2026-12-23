# Task 21: plataformas que somem, encolhem, desabam e matam
**Pedido (usuário, 2026-12-23):** "invente movimentos novos de plataformas como algumas sumirem, encolherem, seja criativo dificulte o jogo". Esta task cria só a mecânica. A task 23 põe as peças nas fases.
## Interface (`src/types.ts`)
```ts
export type BlockTrait =
  | { type: 'blink'; solidSec: number; goneSec: number; phaseSec?: number }
  | { type: 'shrink'; minScale: number; period: number; phaseDeg?: number }
  | { type: 'crumble'; holdSec: number; goneSec: number };
// BlockDef ganha: trait?: BlockTrait;  BlockKind ganha: 'hazard'
// OBBBlock ganha: trait?: BlockTrait; isSolid: boolean; scale: number; touchedAt: number | null; baseSize: THREE.Vector3
// src/blockTraits.ts
export const WARNING_SEC = 0.6;
export function updateBlockTraits(blocks: OBBBlock[], stageTime: number): void;
export function touchBlock(block: OBBBlock, stageTime: number): void;  // começa a queda do 'crumble'
export function resetBlockTraits(blocks: OBBBlock[]): void;
export function isBlockWarning(block: OBBBlock, stageTime: number): boolean; // some em menos de WARNING_SEC
```
## Comportamentos
1. `blink`: ciclo por `stageTime`: sólido por `solidSec`, ausente por `goneSec`. `phaseSec` adianta o ciclo. Igual para todos no multiplayer, sem mensagem de rede.
2. `shrink`: a escala em X e Z do bloco vai de 1 a `minScale` e volta, em cosseno, com `period`; começa em 1 com fase 0. A altura não muda. A colisão e o tiro usam o tamanho atual.
3. `crumble`: o primeiro toque do jogador inicia a contagem. O bloco segue sólido por `holdSec`, some por `goneSec` e volta inteiro. Tocar de novo durante a contagem não a reinicia. O estado é local de cada jogador.
4. Bloco ausente (`isSolid` falso) não colide, não recarrega, não para tiro e não conta como toque previsto do jato. O jogador que estava em cima dele cai com a velocidade que tinha, sem salto nem puxão.
5. Um bloco que volta com o jogador dentro empurra o jogador para fora pela face mais próxima, sem velocidade acima de 12 m/s.
6. `hazard`: barreira. Tocar nela vale como cair no vazio: mesma contagem de queda, mesmo efeito e mesmo recomeço de cada modo. Não recarrega nada. Para o tiro como um bloco. Pode ter `motion`.
7. `trait` e `motion` funcionam juntos no mesmo bloco. Recomeçar a fase zera tudo. No multiplayer, cair zera só os `crumble` do jogador.
8. Pausa do Infinito: `stageTime` para, e os ciclos param com ele.
## Visual
9. `blink` e `crumble` passam suavemente à cor de alerta nos últimos 0,6 s antes de sumir, com uma única pulsação. Nada pisca rápido. Ausente, o `blink` deixa só um contorno fraco, para o jogador saber onde ele volta. Cores próprias e legíveis nos dois temas: `blink` ciano-claro tracejado ou similar, `shrink` amarelo, `crumble` laranja rachado ou similar, `hazard` vermelho forte com brilho.
10. Um bloco com `trait` ou `hazard` tem malha própria, como os que se movem. Nada novo por quadro (vetor, material, geometria). O bloco comum segue na malha única.
## Nunca
Mudar o comportamento de um bloco sem `trait` e sem `hazard`. Mudar as fases ou o sorteio do Infinito nesta task.
