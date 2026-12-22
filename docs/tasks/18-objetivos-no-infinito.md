# Task 18: objetivos nas salas do Infinito
**Pedido (usuário, 2026-12-22):** "para passar num mapa vc tem que por exemplo pegar determinado item o atirar em determinado bot"; "vamos adicionar primeiro no infinito, mas eu discordo que nos outros ela perca sentido".
**Por quê:** hoje dá para voar por cima da sala direto ao portal. Contest, Speed e Multiplayer virão depois: a regra fica em `LevelDef.objectives`, sem citar o Infinito fora do sorteio.
## Interfaces
```ts
// src/types.ts
export type ObjectiveKind = 'core' | 'target';
export interface ObjectiveDef { kind: ObjectiveKind; pos: [number, number, number]; sway?: { distance: number; period: number } }
// LevelDef ganha: objectives?: ObjectiveDef[]
// RemotePlayerTarget ganha: scale?: number   (multiplica raio e meia altura do acerto; ausente = 1)
// src/endlessObjectives.ts
export function placeObjectives(runSeed: number, roomNumber: number, gaps: RouteGap[]): ObjectiveDef[];
export interface RouteGap { nearZ: number; farZ: number; x: number; y: number }  // nearZ > farZ
// src/objectiveRun.ts (sem DOM e sem malha)
export const TARGET_MAX_DISTANCE = 45;
export class ObjectiveRun {
  load(defs: ObjectiveDef[]): void;            // começa tudo por cumprir
  reset(): void;                               // volta ao começo da sala
  update(from: THREE.Vector3, to: THREE.Vector3, stageTime: number): boolean; // true se pegou núcleo neste quadro
  hitTarget(targetId: string, distance: number): 'done' | 'far' | 'ignored';
  readonly targets: RemotePlayerTarget[];      // só os alvos vivos; o mesmo array enquanto nada muda
  readonly isComplete: boolean;                // sem objetivos = true
  countOf(kind: ObjectiveKind): { done: number; total: number };
}
// src/endlessRun.ts
export const OBJECTIVE_BONUS_SECONDS = 3;
```
## Sorteio
1. Salas 1 a 3: sem objetivo. Salas 4 a 11: um, `core` ou `target`. Sala 12 em diante: `core`, `target` ou os dois. Toda sala a partir da 4 tem objetivo.
2. A mesma seed e sala dão os mesmos objetivos. O sorteio usa uma sequência própria: os blocos, `hopCount` e `shapes` de cada sala ficam idênticos aos de hoje.
3. Um vão (`RouteGap`) é a faixa em Z entre dois grupos seguidos da rota, com o movimento dos blocos já contado (`measureSpan`). `x` e `y` são a média dos dois grupos. O objetivo fica no meio do vão em Z. Não use o primeiro nem o último vão. Dois objetivos ficam em vãos diferentes.
4. `core`: 5 a 9 m para um lado e 2 a 5 m acima da média. `target`: 10 a 16 m para um lado e 3 a 6 m acima.
5. A partir da sala 8, o `target` anda em X: `sway` de 4 m para cada lado, período de 3,5 s, calculado por `stageTime`. Antes disso, parado.
## Regras do jogo
6. O portal só aceita o jogador com todos os objetivos cumpridos.
7. O núcleo é pego quando o segmento entre a posição anterior e a atual do jogador passa a até 2,6 m dele. Velocidade alta não o atravessa.
8. O alvo cai com 1 acerto de qualquer arma a até 45 m. Mais longe, não cai e aparece `ALVO LONGE DEMAIS`. Um bloco na frente protege, como hoje. O alvo não atira nem empurra. Ele usa `scale` 1,6.
9. Cair no vazio ou apertar `R` recomeça a sala com todos os objetivos por cumprir. Pausar (`Q` ou ESC) não muda nada.
10. Cada objetivo da sala soma 3 s ao bônus dela, com o teto de 90 s de hoje.
11. O recorde recomeça em `voidkick_endless_best_v3`. A chave antiga fica gravada e sem uso.
## Visual e som
12. Portal trancado: só o anel de fora aparece (anel interno, centro e feixe ocultos). Ao cumprir tudo, ele acende, toca um som que já existe e mostra `PORTAL ABERTO`.
13. Entrar no portal trancado mostra uma vez por entrada `PORTAL TRANCADO · FALTA O NÚCLEO`, `... FALTA O ALVO` ou `... FALTAM O NÚCLEO E O ALVO`, e ` · R RECOMEÇA`.
14. Núcleo: cristal que gira, com feixe vertical fino. Alvo: o robô de `buildCyberRobotAvatar`, com feixe próprio, virado para o jogador. O acerto usa o marcador de acerto e o som atuais. Cumprido, o objetivo some com as faíscas que já existem. Visível nos dois temas.
15. HUD: ao lado do nome da sala, `NÚCLEO 0/1` e/ou `ALVO 0/1`; muda para `1/1` com cor de cumprido. Fica oculto sem objetivo e em todos os outros modos. O DOM só muda quando o texto muda.
16. No cartão do modo Infinito, diga em poucas palavras que o portal abre com o objetivo. O menu continua sem rolagem em 1366x768. `README.md` atualizado.
## Leveza
17. Um robô e um cristal são criados uma vez e reaproveitados; `disposeGeometries(levelGroup)` não pode atingi-los. Nada novo por quadro (vetor, array, material ou geometria). A troca de sala não pode ficar mais lenta que 1 ms na mediana.
## Nunca
Mudar Contest, Speed, Multiplayer, o fantasma, os blocos das salas ou o formato das mensagens de rede.
