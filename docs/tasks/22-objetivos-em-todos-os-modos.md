# Task 22: mais objetivos, em todos os modos
**Pedido (usuário, 2026-12-23):** "coloque mais alvos para acertar, locais que eu tennho que passar fisicamente e pegar, não só atirar". Continua a task 18. Esta task cria só a mecânica. A task 23 põe os objetivos nas fases.
## Interface
```ts
// src/types.ts
export type ObjectiveKind = 'core' | 'target' | 'pad';
// ObjectiveDef ganha: blockIndex?: number  (só no 'pad': índice em LevelDef.blocks; `pos` é o centro do bloco)
// src/objectiveRun.ts, além do que já existe
touchBlock(blockIndex: number): boolean;  // true se cumpriu um 'pad' agora
```
## Comportamentos
1. Uma fase pode ter até 8 `core`, 5 `target` e 4 `pad`, em qualquer ordem. O portal abre com todos cumpridos, em **todos** os modos: Contest, Speed, Infinito e Multiplayer. Fase sem objetivo segue igual a hoje.
2. `pad` (marco): cumpre quando o jogador **toca** aquele bloco. Passar por cima não vale. Funciona em bloco que se move.
3. `core` e `target` seguem a task 18, agora com vários ao mesmo tempo. Um tiro pode derrubar mais de um alvo só se acertar os dois.
4. Aviso ao cumprir: `NÚCLEO 2/5`, `ALVO 1/3` ou `MARCO 1/2`; no último, `PORTAL ABERTO`. Portal trancado: `PORTAL TRANCADO · FALTAM 2 NÚCLEOS E 1 MARCO` (com singular e plural certos). O ` · R RECOMEÇA` aparece só onde `R` recomeça a fase.
5. Solo: cair ou `R` zera os objetivos, como hoje. **Multiplayer:** cada jogador tem os próprios objetivos; cair **não** os zera; a largada zera. O portal só avisa a vitória com tudo cumprido.
6. Multiplayer: o tiro procura rivais e alvos. Acerto em alvo nunca gera empurrão, mensagem de rede ou crédito de derrubada. Acerto em rival nunca cumpre alvo.
7. HUD: até três contadores, `NÚCLEO`, `ALVO` e `MARCO`, no quadro que já existe abaixo do nome da fase, sem cobrir nada em 1366x768 e 1024 px. No multiplayer também.
8. Cena: cada `core` com o cristal e o feixe, cada `target` com o robô e o feixe, cada `pad` com um anel no topo do bloco e feixe próprio (azul), que segue o bloco. Robôs e cristais são criados uma vez, guardados e reaproveitados; o jogo não pode criar os 5 robôs antes de uma fase precisar deles, nem engasgar mais de 4 ms na troca de sala. Com 5 robôs em cena, o custo por quadro sobe no máximo 0,5 ms.
9. Fantasma, estatísticas e mensagens de rede não mudam.
## Nunca
Mudar as fases ou o sorteio do Infinito nesta task.
