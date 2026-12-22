# Task 14: estatísticas do jogador
**Objetivo (usuário, 2026-12-22):** "quero que todos os recordes fiquem salvos localmente, no localstorage, partida jogadas, tentativas, mapas, tudo que o player possa querer saber".
## Decisões
- Tudo fica só no navegador. Nada vai para a rede.
- Os recordes que já existem não mudam de lugar nem se copiam: `void_recoil_pb_v3_<modo>_<fase>` e `voidkick_endless_best`. A tela lê os dois. As contagens começam agora; o passado não se inventa.
## Onde
- `src/playerStats.ts`: contagem e gravação, sem DOM. `src/statsSummary.ts`: contas e textos puros da tela. `src/statsScreen.ts`: DOM.
- `src/main.ts`, `index.html`, `src/style.css`: ligação e tela. `README.md`: uma seção curta, em inglês.
## Interface fixa
```ts
// playerStats.ts
export const STATS_STORAGE_KEY = 'voidkick_stats_v1';
export const HISTORY_SIZE = 50;
export type StatsMode = 'contest' | 'speed' | 'endless' | 'multiplayer';
export interface MapStats { attempts: number; finishes: number; falls: number; seconds: number; finishSeconds: number; }
export interface HistoryEntry { at: number; mode: StatsMode; mapId: string; seconds: number; result: 'finish' | 'win' | 'loss' | 'endless'; rooms?: number; isRecord: boolean; }
export interface StatsRecord {
  since: number;                                   // Date.now() da primeira gravação
  seconds: number; jumps: number; topSpeed: number;            // topSpeed em m/s
  knockouts: number; roomsCleared: number;                     // roomsCleared: total do Infinito
  shots: Record<WeaponId, number>;
  maps: Record<string, MapStats>;                  // chave `${modo}_${idDaFase}`; Infinito usa `endless_endless`
  history: HistoryEntry[];                         // mais nova primeiro
}
export class PlayerStats {
  constructor(storage?: Pick<Storage, 'getItem' | 'setItem'>, now?: () => number);   // padrão: localStorage e Date.now
  readonly record: Readonly<StatsRecord>;
  prepareAttempt(mode: StatsMode, mapId: string): void;   // só marca; ainda não conta
  track(dt: number, speed: number): void;                 // por quadro de jogo ativo; o 1º depois de prepareAttempt conta a tentativa
  countJump(): void; countShot(weapon: WeaponId): void; countFall(): void; countKnockout(): void; countRoom(): void;
  finish(entry: { seconds: number; result: HistoryEntry['result']; rooms?: number; isRecord: boolean }): void;
  save(): void;                                           // só grava se algo mudou
}
```
```ts
// statsSummary.ts
export function formatPlayTime(seconds: number): string;      // '45s', '12min', '3h 07min'; corta, não arredonda
export function formatRate(part: number, total: number): string;     // '40%'; total 0 dá '–'
export function averageFinish(stats: MapStats | undefined): number | null;   // finishSeconds / finishes
export function favoriteWeapon(shots: Record<WeaponId, number>): WeaponId | null;   // empate: ordem de WEAPON_ORDER
```
## Comportamentos: contagem
1. **Tentativa:** no Contest e no Speed, conta quando o jogador se move ou atira pela primeira vez depois de nascer na largada. Reiniciar sem ter se movido não conta. Cair ou apertar R e sair de novo da largada conta outra.
2. No Infinito, a tentativa é a corrida inteira, e não cada sala. No Multiplayer, é a corrida, a partir do `VAI!`. Cair e continuar a mesma corrida não conta outra. `CONTINUAR` também não.
3. **Conclusão (`finishes`):** chegar ao portal no Contest e no Speed; vencer a corrida no Multiplayer. No Infinito fica 0. `finishSeconds` soma o tempo só das conclusões.
4. **Queda:** cada queda no vazio, em qualquer modo. R não é queda.
5. **Tempo jogado:** soma o tempo com a corrida ativa, depois do primeiro movimento. Menu e pausa não contam. Vale para o total e para a fase.
6. **Tiro:** um por disparo de verdade; clique sem munição não conta. Cada tiro da SMG em rajada conta. A shotgun conta 1 por disparo.
7. **Derrubada:** avisos de queda em que o nome do atacante é o do jogador local e a vítima é outro.
8. **Velocidade máxima:** maior valor visto em jogo, em m/s.
9. **Histórico:** `finish` põe uma entrada na frente e guarda 50. No Infinito, a entrada sai quando o tempo acaba ou quando o jogador abandona uma corrida com 1 sala vencida ou mais. No Multiplayer, a corrida terminada dá `win` ou `loss`; abandonar não gera entrada. `finish` sem tentativa contada não faz nada. Uma tentativa tem no máximo um `finish`.
10. **Gravação:** ao concluir, ao pausar, ao abrir um menu e quando a aba fecha ou fica escondida (`pagehide` e `visibilitychange`). Nunca por quadro.
11. **Leitura:** texto que não é JSON, versão estranha, número negativo, `NaN`, texto no lugar de número ou lista errada viram o valor inicial daquele campo, e os campos bons ficam. Mapa ou arma desconhecidos não derrubam o jogo. Chave como `__proto__` não polui objeto nenhum. Erro do storage não derruba o jogo.
12. Valor não finito ou negativo em `track` e em `finish` é ignorado.
## Comportamentos: tela
13. A tela inicial ganha o botão `ESTATÍSTICAS`, discreto, abaixo dos dois botões grandes. Ele abre uma tela própria, com `← INÍCIO`, e ESC também volta.
14. **Resumo no topo:** `TEMPO JOGADO`, `TENTATIVAS`, `CONCLUSÕES`, `QUEDAS`, `PULOS`, `TIROS`, `VEL. MÁXIMA` (km/h, inteiro) e `ARMA FAVORITA`. São totais de todos os modos.
15. **Quatro abas:** `CONTEST`, `SPEED`, `INFINITO`, `MULTIPLAYER`. Abre na aba do último modo solo.
    - Contest e Speed: uma linha por fase com `FASE`, `RECORDE`, `MEDALHA` (S, A, B, C pelas metas atuais), `TENTATIVAS`, `CONCLUSÕES`, `QUEDAS`, `TEMPO MÉDIO`, `TEMPO JOGADO`.
    - Infinito: `RECORDE`, `CORRIDAS`, `SALAS VENCIDAS`, `MÉDIA POR CORRIDA` (1 casa), `QUEDAS`, `TEMPO JOGADO`.
    - Multiplayer: `CORRIDAS`, `VITÓRIAS`, `% DE VITÓRIAS`, `DERRUBADAS`, `QUEDAS`, e uma linha por fase com corridas e vitórias.
16. **Últimas partidas:** as 10 mais novas do modo da aba, com data (`22/12 14:30`), fase, resultado e marca `RECORDE` quando for o caso.
17. Sem dado, a célula mostra `–`. Sem partida, a lista mostra `NENHUMA PARTIDA AINDA`.
18. A tela usa as cores, fontes e caixas atuais, nos dois temas. Em 1366x768, a página não corta; a lista e a tabela podem rolar dentro da caixa.
19. O texto vindo do storage entra por `textContent`, nunca por `innerHTML`.
## Nunca
- Criar objeto por quadro. Gravar no storage por quadro. Enviar estatística pela rede.
- Mudar regra, tempo, recorde ou visual de um modo existente.
## Adendo, depois da revisão
20. **Derrubada pelo id (substitui o item 7).** O pacote `void_ko` ganha `attackerId: string`, que a vítima preenche com o `attackerId` do último empurrão recebido. O host repassa o campo. `onKillFeed(attackerName, victimName, weapon, attackerId)` recebe o id, inclusive no aviso que a própria vítima mostra. Conta uma derrubada quando `attackerId` é o `localId`. Nomes iguais não atrapalham. Pacote com `attackerId` ausente ou que não seja texto é inválido, como os outros campos ruins de `src/reliablePackets.ts`.
21. **Volta pelo cache do navegador.** Se a página volta (`pageshow` com `persisted`) e a corrida do Infinito já foi para o histórico no `pagehide`, essa corrida está encerrada: abre o menu solo com `▶ JOGAR` e uma corrida nova.
22. **Conexão perdida ou saída da sala** abandona a tentativa do Multiplayer. Depois disso, tempo e quedas não entram nas contagens.
23. `track` não monta texto nem objeto por quadro: a tentativa guarda a referência dos números da fase. Criar a entrada da fase só quando a tentativa conta, ou na primeira queda.
24. Membros aceitos em `PlayerStats`, além da interface fixa: `isAttemptCounted: boolean`, `attemptSeconds: number`, `abandonAttempt(): void`. Depois de `abandonAttempt`, `track`, `countFall` e `finish` não fazem nada até o próximo `prepareAttempt`.
25. O pacote `knock` segue a mesma regra do item 20: `attackerId` ausente ou que não seja texto torna o pacote inválido.
