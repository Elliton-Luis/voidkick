# Task 12: modo Infinito no solo
> A task 15 troca as armas (2, com a regra do Speed) e o relógio (não para mais). Onde os dois divergem, vale a 15.
**Objetivo (usuário, 2026-12-22):** "você ganha a sala e vai para outra sem fim, elas nunca se repetem portanto não tem ghost, seria outro modo". Usa o que já existe e mantém a leveza. Usa também o "Lookahead" pedido: 5 salas prontas à frente. O multiplayer fica para outra task.
## Decisões
- Cronômetro que diminui; cada sala vencida devolve segundos. Cair volta ao início da mesma sala, e o relógio continua. Proposta do orquestrador, que o usuário não contestou.
- As 5 armas e a física do Speed. `WeaponSystem.mode` e `player.mode` recebem `'speed'`; `weapons.ts` e `player.ts` não mudam.
- Sem Worker: a geração é uma conta curta. O orquestrador mede no navegador depois.
## Onde
- `src/endlessRun.ts`: estado da corrida (relógio, salas, recorde, buffer). Sem DOM.
- `src/main.ts`, `index.html`, `src/style.css`: ligação e tela. `README.md`: modo novo, em inglês.
## Interface fixa
```ts
// endlessRun.ts
import { EndlessRoom } from './endlessRoom';          // task 11, já com interface fixa
export const ENDLESS_BUFFER_SIZE = 5;
export const ENDLESS_START_SECONDS = 60;
export const ENDLESS_MAX_SECONDS = 90;
export const ENDLESS_BEST_STORAGE_KEY = 'voidkick_endless_best';
export function computeRoomBonus(roomNumber: number, hopCount: number): number;
export class EndlessRun {
  constructor(pickSeed?: () => number, storage?: Pick<Storage, 'getItem' | 'setItem'>);  // padrão: seed aleatória de 32 bits e localStorage
  readonly best: number;            // getter; 0 sem recorde
  readonly roomsCleared: number;
  readonly timeLeft: number;
  readonly room: EndlessRoom;       // sala atual
  readonly bufferedRooms: number;   // salas prontas à frente
  start(): EndlessRoom;             // seed nova, sala 1, 60 s, relógio parado, buffer vazio
  startClock(): void;               // chamar mais de uma vez não muda nada
  tick(dt: number): boolean;        // true uma única vez, quando o tempo acaba
  clearRoom(): { bonus: number; room: EndlessRoom };   // soma o bônus, avança, para o relógio
  fillBuffer(): void;               // gera no máximo 1 sala por chamada, até 5
  finish(): { roomsCleared: number; isNewBest: boolean };  // grava o recorde
}
```
## Comportamentos de `EndlessRun`
1. `computeRoomBonus` = `hopCount × s`. `s` cai em linha reta de 5,0 na sala 1 para 2,6 na sala 25 e fica em 2,6 depois. Resultado arredondado em 0,1.
2. `clearRoom` soma o bônus da sala vencida e limita `timeLeft` a 90. O campo `bonus` traz o valor somado de verdade, já com o limite, arredondado em 0,1.
3. O relógio só anda depois de `startClock`. Ele para em `clearRoom` e volta no próximo `startClock`. `timeLeft` nunca fica negativo.
4. Depois que o tempo acaba, `tick` devolve `false` e `clearRoom` não soma nada nem avança: devolve bônus 0 e a sala atual.
5. `clearRoom` usa a sala do buffer. Com o buffer vazio, gera na hora. A sala é a mesma nos dois casos.
6. `finish` grava só quando `roomsCleared` é maior que o recorde. Recorde é o número de salas vencidas; a sala em que o tempo acabou não conta. Zero salas nunca é recorde.
7. Valor gravado que não seja inteiro positivo conta como 0. Erro do storage na leitura ou na escrita não derruba o jogo, e o recorde vale até recarregar a página.
## Comportamentos da tela
8. **Menu solo:** terceiro cartão `INFINITO`, `data-mode="endless"`, no mesmo formato dos outros dois. Frase `ATÉ ONDE VOCÊ CHEGA?`. Texto: `Cada sala é inédita. Vença para ganhar segundos. O tempo zerou, acabou.` Etiquetas: `SALAS SEM FIM`, `5 ARMAS`, `TEMPO DIMINUI`. A escolha fica gravada como a dos outros modos.
9. Com o Infinito escolhido, o lugar das fases mostra `RECORDE: 7 SALAS` (`1 SALA` no singular; `SEM RECORDE AINDA` com zero), sem os cartões de fase. As armas aparecem como no Speed, e a tecla mostra `1-5 / SCROLL`. O botão do fantasma some neste modo.
10. **HUD:** a etiqueta mostra `INFINITO // SALA 07`. O relógio mostra o tempo que resta, no formato atual. Embaixo dele, `RECORDE 7`, ou `SEM RECORDE`. Abaixo de 10 s, o relógio fica na cor de alerta já existente no CSS. O DOM só muda quando o texto muda.
11. O relógio anda desde o primeiro movimento ou tiro em cada sala. Cair não o para.
12. **Portal:** a próxima sala aparece na hora, sem tela, sem soltar o mouse. O jogador nasce no início, parado, com as armas cheias e com a arma que tinha na mão. Um aviso curto mostra `SALA 08 · +20.0s`, com o `sound-toast` ou o `countdown-banner` atual, sem elemento por sala. Toca um som curto que já existe.
13. **Cair no vazio** ou apertar **R:** volta ao início da mesma sala, com as plataformas no tempo zero e o relógio contando.
14. **Fim do tempo:** abre a tela de vitória com o título `INFINITO // FIM DE JOGO`, `7 SALAS` no lugar do tempo, sem medalha, e a nota `NOVO RECORDE` ou `RECORDE: 9 SALAS`. Só dois botões: `MENU` e `SPACE NOVA CORRIDA`. Espaço, Enter e R começam uma corrida nova, com seed nova. Nas outras telas de vitória, os botões continuam iguais aos de hoje.
15. **JOGAR** no menu começa uma corrida nova. ESC pausa como hoje: o relógio para e nada muda na corrida.
16. **Fantasma:** não grava nem mostra. **Recordes e medalhas** das 10 fases não mudam.
17. Sair do Infinito para Contest, Speed, tela inicial ou multiplayer traz de volta a fase escolhida antes (`LEVELS[currentLevelIndex]`), com malhas, portal e altura do vazio certos. Trocar o tema no meio da sala mantém a sala.
18. `fillBuffer` roda no máximo uma vez por quadro, e só neste modo.
## Reaproveitar
`loadLevel` se divide: a parte que recebe um `LevelDef` vira um método, e o `loadLevel(index)` o chama. `LevelMeshBuilder`, `RouteMarkers`, `disposeGeometries`, os blocos `only-contest`/`only-speed` do CSS e `showToast` de som, se servir.
## Nunca
- Mudar Contest, Speed ou Multiplayer. Enviar algo do Infinito pela rede.
- Vazar geometria: depois de 50 salas, `renderer.info.memory.geometries` fica no mesmo patamar da sala 5.
- Criar objeto por quadro ou escrever no DOM sem mudança.
- Rolagem ou corte no menu em 1366x768, nos dois temas.
## Adendo: pausa sem perder a corrida
19. Com uma corrida pausada por ESC, o botão principal do menu mostra `▶ CONTINUAR` no lugar de `▶ JOGAR`. Ele retoma do ponto exato: mesma sala, posição, velocidade, munição, relógio e plataformas. Ao lado dele aparece o botão `NOVA CORRIDA`, que começa outra. Fora desse caso, `NOVA CORRIDA` fica escondido, e o botão principal volta a `▶ JOGAR`.
20. "Pausada" é: modo Infinito, a corrida já teve um `JOGAR`, o tempo não acabou e nada a encerrou. Encerram a corrida: trocar de modo, clicar em `← INÍCIO` ou ir ao multiplayer. Clicar no cartão `INFINITO` já selecionado não faz nada.
21. Clicar num cartão de arma durante a pausa troca a arma da próxima corrida e não mexe na corrida pausada.
22. Contest e Speed não mudam: `JOGAR` começa a corrida de novo.
## Adendo: recorde gravado a cada sala (substitui a parte de gravação do item 6)
23. `clearRoom` grava o recorde na hora, quando `roomsCleared` passa do recorde. Abandonar a corrida ou fechar a aba não perde o recorde. `best` já devolve o valor novo.
24. `finish` não grava mais nada. `isNewBest` é verdadeiro quando `roomsCleared` é maior que o recorde que valia no `start()` desta corrida. Chamar `finish` duas vezes dá o mesmo resultado.
## Adendo: captura do mouse recusada
O Chrome recusa `requestPointerLock` por cerca de 1 s depois do ESC. Hoje o jogo segue sem mira.
25. No solo (Contest, Speed e Infinito), `pointerlockerror` leva ao mesmo estado de uma pausa por ESC: menu aberto, relógio parado. No Infinito, a corrida continua pausada, e `CONTINUAR` funciona no clique seguinte. O relógio não perde mais que um quadro.
26. Em qualquer modo, clicar durante o jogo com o mouse solto pede a captura de novo. O tiro do clique sai como hoje. No Multiplayer, `pointerlockerror` não abre o menu: a corrida começa por aviso da rede, sem clique, e o jogador prende o mouse no primeiro clique.
27. A promessa recusada de `requestPointerLock` não vira erro no console.
