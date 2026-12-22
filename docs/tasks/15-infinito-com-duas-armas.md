# Task 15: Infinito com 2 armas e relógio que não para
**Pedido (usuário, 2026-12-22):** "o infinito tá muito roubado, pq eu posso usar tudo sair voando que nem um maluco atravessar o mapa inteiro, tem que ser duas armas mesmo, eu posso trocar durante, mas o tempo não para e só pode usar a sniper com a pistola comum".
**Substitui da task 12:** a decisão das 5 armas (a física do Speed fica); os itens 3 e 11 (relógio parado em cada sala nova); a parte dos itens 15 e 19 que para o relógio na pausa; o item 21; na 9, as armas como no Speed.
## Decisões
- **Regra do Speed com 2 armas** (usuário: "não o infinito tem a mesma regra do speed, não do contest"): munição separada por arma, recuo +35% e velocidade livre. `weapons.mode` e `player.mode` continuam `'speed'`. `player.ts` não muda. `weapons.ts` ganha só o método abaixo.
- As 2 armas do Infinito são próprias dele. As do Contest e do Multiplayer não mudam, nem o que está gravado em `void_recoil_loadout`.
- O recorde recomeça, porque os antigos foram feitos com 5 armas: a chave passa a `voidkick_endless_best_v2`. A chave antiga fica onde está, sem uso. As estatísticas continuam.
## Onde
- `src/endlessLoadout.ts` (novo): a regra das 2 armas, a leitura e a gravação, sem DOM.
- `src/endlessRun.ts`, `src/endlessScreen.ts`, `src/main.ts`, `index.html`, `src/style.css`, `README.md`.
## Interface fixa
```ts
// endlessLoadout.ts
export const ENDLESS_LOADOUT_STORAGE_KEY = 'voidkick_endless_loadout';
export const DEFAULT_ENDLESS_LOADOUT: readonly [WeaponId, WeaponId];   // ['revolver', 'pistol']
export function isEndlessLoadout(value: unknown): value is [WeaponId, WeaponId];
export function equipEndlessWeapon(current: readonly WeaponId[], clicked: WeaponId): [WeaponId, WeaponId];
export function loadEndlessLoadout(storage?: Pick<Storage, 'getItem' | 'setItem'>): [WeaponId, WeaponId];
export function saveEndlessLoadout(loadout: readonly WeaponId[], storage?: Pick<Storage, 'getItem' | 'setItem'>): void;
```
```ts
// weapons.ts, em WeaponSystem
setSpeedWeapons(weapons: readonly WeaponId[] | null): void;   // armas liberadas no modo 'speed'; null = as 5 (padrão)
```
`EndlessRun` mantém a interface. Muda o valor de `ENDLESS_BEST_STORAGE_KEY` e o relógio.
## Comportamentos: armas
1. O Infinito tem sempre exatamente 2 armas diferentes. O sniper só aparece junto com a `pistol` (PISTOLA). Qualquer outra dupla sem sniper vale.
2. `equipEndlessWeapon`:
   - arma já equipada: a dupla não muda;
   - clicou no sniper: a dupla vira `['sniper', 'pistol']`;
   - clicou em outra com o sniper equipado: sai o sniper, e a dupla vira `['pistol', <clicada>]`;
   - nos outros casos: sai a primeira, e a clicada entra no fim.
3. Valor gravado inválido (não é JSON, 1 ou 3 armas, repetidas, desconhecidas, sniper sem pistola) dá o padrão. Erro do storage não derruba o jogo.
4. **Trocar não dá tiro de graça.** Em `setSpeedWeapons`, a arma que não estava liberada e entra fica com munição 0. A que continua mantém a dela. A que sai e volta também entra com 0. Ela recarrega no próximo toque num bloco, pela regra atual (`tryTouchReload`). `reset()` enche tudo. Posição, velocidade e sala não mudam. Se a arma da mão saiu da dupla, a mão fica com a que entrou; senão, a mão não muda. Antes da corrida, a troca não gera sala nova, e as duas começam cheias.
4a. No modo `'speed'` com armas liberadas, `usableWeapons` devolve só elas, na ordem dada. `reset()` põe na mão a arma inicial do Speed se ela estiver liberada; senão, a primeira da lista. O Infinito começa a corrida com a primeira da dupla. No Contest e no Multiplayer, `setSpeedWeapons` não muda nada. Com `null`, o Speed fica idêntico ao de hoje.
5. Na sala nova, a mão continua com a mesma arma, e as duas ficam cheias.
6. As teclas 1 e 2 e a roda trocam entre as 2 armas. As teclas 3 a 5 não fazem nada.
7. Sair do Infinito libera de novo as 5 armas do Speed (`null`). O `loadout` do Contest e do Multiplayer nunca muda por causa do Infinito.
## Comportamentos: relógio
8. O relógio começa no primeiro movimento ou tiro da corrida e **não para mais** até a corrida acabar. `clearRoom` não o para. Ele corre na sala nova antes de o jogador se mover, com o menu aberto, na troca de arma e na captura recusada do mouse.
9. Se o tempo acaba com o menu aberto, o menu fecha e aparece a tela `INFINITO // FIM DE JOGO`.
10. Com a corrida pausada, o quadro do recorde no menu mostra `TEMPO CORRENDO: 43.2s`. O DOM só muda quando o texto muda. Abaixo de 10 s, ele usa a cor de alerta do relógio.
11. O tempo no menu não soma em `TEMPO JOGADO`, como hoje.
## Comportamentos: tecla Q
12. No Infinito, em jogo, `Q` solta o mouse com `document.exitPointerLock()` e abre o menu de armas, o mesmo da pausa. Com a corrida pausada, `Q` retoma, igual ao `CONTINUAR`. Com a tecla presa (`e.repeat`), nada acontece. Nos outros modos, na tela de fim e dentro de um campo de texto, `Q` não faz nada.
13. Com o mouse já solto (sem captura), `Q` abre o menu do mesmo jeito.
## Comportamentos: textos
14. Cartão do modo: texto `Cada sala é inédita. Vença para ganhar segundos. Troque de arma com Q: o tempo não para.` Etiquetas: `SALAS SEM FIM`, `2 ARMAS`, `TEMPO NÃO PARA`.
15. Acima das armas, no Infinito: `ESCOLHA 2 ARMAS · A SNIPER SÓ VAI COM A PISTOLA`. Os cartões mostram `SLOT 1`, `SLOT 2` e `OFF`, como no Contest. O HUD mostra as 2 armas, cada uma com a própria munição.
16. A faixa de teclas do menu mostra `1-2 / SCROLL` no Infinito e ganha `Q TROCAR ARMAS`, só nele.
17. O menu continua sem rolagem nem corte em 1366x768, nos três modos, com e sem pausa.
## Nunca
- Mudar Contest, Speed ou Multiplayer. Ter 3 armas ou sniper sem pistola no Infinito, nem por valor gravado.
- Recarregar por trocar de arma ou por abrir o menu.
