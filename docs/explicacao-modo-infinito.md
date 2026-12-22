# Modo Infinito e estatísticas: o que mudou e por quê
> A seção 5 troca as armas e o relógio descritos na seção 2.
Contratos: `docs/tasks/11` a `14`.

## 1. Gerador de salas (task 11)
**Antes:** só existiam as 10 fases escritas à mão. **Agora:** uma seed monta uma sala nova a cada vitória.

```ts
// src/endlessRoom.ts
const random = createSeededRandom(mixSeed(runSeed, roomNumber)); // a seed da corrida + o número da sala decidem tudo
const x = pickBetween(random, -sideLimit, sideLimit);            // sai da linha central até a margem (20% no começo, 50% da sala 21 em diante)
const z = routeEndZ - gap - measureSpan(blocks, 2).max;          // o vão conta da borda já com giro e oscilação: blocos nunca se tocam
```

- **Formatos:** 8, com medidas tiradas das 10 fases. Cada um varia de 0,8 a 1,25 vez em largura e comprimento.
- **Sem conferência de alcance**, por decisão do usuário: "na pratica nenhum pulo é impossivel, a sniper resolve". Um teste com a física real vence todos os vãos das salas 1, 8, 21 e 60, em 2 seeds.
- **Descartado:** o Worker. Uma sala custa 0,06 ms em média.
- **Multiplayer futuro:** o líder só precisa enviar a seed.

## 2. O modo (task 12)
```ts
// src/endlessRun.ts
this.secondsLeft = Math.min(ENDLESS_MAX_SECONDS, before + earned); // o bônus nunca passa de 90 s no relógio
this.currentRoom =
  this.roomsAhead.shift() ??                                      // usa a sala já pronta (5 à frente)
  generateEndlessRoom(this.runSeed, this.clearedCount + 1);       // sem sala pronta, gera na hora: o resultado é o mesmo
```

- **Relógio:** começa em 60 s e só anda depois do primeiro movimento em cada sala. O bônus por formato cai de 5,0 s para 2,6 s até a sala 25.
- **Recorde:** o jogo grava a cada sala vencida. Fechar a aba não o apaga.
- **Pausa:** ESC guarda a corrida, e `CONTINUAR` retoma do ponto exato.
- **Armas e física:** as do Speed. `weapons.ts` e `player.ts` não mudaram.

**Defeito antigo corrigido:** o Chrome recusa prender o mouse por cerca de 1 s depois do ESC. O jogo seguia sem mira.
```ts
// src/main.ts
document.addEventListener('pointerlockerror', () => {
  if (this.isPlaying && this.gameMode !== 'multiplayer') this.pauseRun(); // no solo, a recusa vira pausa
});
```

## 3. Malhas mais baratas (task 13)
**Antes:** o jogo recalculava as arestas de cada caixa, duas vezes por bloco. **Agora:** ele calcula uma vez e copia com a escala do bloco.
```ts
// src/unitShapes.ts
const UNIT_BOX_EDGES = new THREE.EdgesGeometry(UNIT_BOX);              // a conta cara roda uma vez, ao abrir o jogo
return scalePositions(UNIT_BOX_EDGES.clone(), x, y, z);                // cada bloco copia e multiplica os vértices
```
A troca de sala caiu de 8,5 para 5,6 ms (mediana, Chromium). Nas 10 fases, a geometria é idêntica à anterior, com diferença 0 em 464.864 valores.

## 4. Estatísticas (task 14)
**Antes:** só os recordes ficavam gravados. **Agora:** a chave `voidkick_stats_v1` guarda as contagens e as 50 últimas partidas.
```ts
// src/playerStats.ts
if (!attempt.isCounted) {       // só o primeiro quadro com movimento conta a tentativa
  attempt.isCounted = true;
  map.attempts++;
}
```

- **Gravação:** ao concluir, pausar, abrir um menu ou esconder a aba. Nunca por quadro.
- **Recordes antigos:** continuam nas chaves de antes. A tela só os lê.
- **Dado estragado:** `src/statsParsing.ts` zera o campo ruim e mantém os bons.
- **Rede:** nenhuma estatística sai do navegador.

## 5. Infinito com 2 armas (task 15)
**Problema:** com 5 munições separadas, o jogador voava por cima da sala inteira. **Agora:** são 2 armas, com a regra do Speed, e a sniper só entra com a pistola.
```ts
// src/weapons.ts
const entered = this.usableWeapons.filter((id) => !before.includes(id)); // só as armas que acabaram de entrar
for (const id of entered) this.independentAmmo[id] = 0;                  // entram vazias: trocar no ar não dá tiro
```
```ts
// src/main.ts
if (this.isEndlessRunUnderway) this.updateEndlessClock(elapsed); // roda com o jogo, com o menu e com a aba escondida (tempo real)
```
- **Relógio:** começa no primeiro movimento e só para no fim da corrida. O modo não tem mais pausa de verdade.
- **Tecla `Q`:** abre e fecha o menu de armas. Ela solta o mouse por código, para fugir da espera de cerca de 1 s que o Chrome impõe depois do ESC.
- **Recorde:** recomeça na chave `voidkick_endless_best_v2`. O antigo, feito com 5 armas, continua gravado e sem uso.
- **Descartado:** a regra do Contest (bateria única), por decisão do usuário.

## 6. Mais movimentação no ar (task 16)
```ts
// src/player.ts
const AIR_ACCEL = 45.0;                                    // era 32: corrige e freia 40% mais forte
const AIR_TURN_RATE = THREE.MathUtils.degToRad(90);        // era 50: curva quase duas vezes mais rápida
const AIR_TURN_MAX_ANGLE = THREE.MathUtils.degToRad(150);  // era 120: curva mais fechada sem frear
```
Vale em todos os modos. A sniper continua sem controle no ar. Alternar teclas no ar já dava velocidade: no melhor caso simulado, 37,1 m/s em 4 s, contra 33,5 antes.

## 7. Objetivos nas salas (task 18)
**Problema:** o jogador voava por cima da sala direto ao portal. **Agora:** a partir da sala 4, o portal só abre depois do objetivo.
```ts
// src/objectiveStage.ts
const isHeld = isInside && !this.run.isComplete; // dentro do portal, mas falta objetivo: não passa
return isInside && !isHeld;                      // só passa com tudo cumprido
```
```ts
// src/objectiveRun.ts
if (distance > TARGET_MAX_DISTANCE) return 'far'; // acima de 45 m o acerto não vale: a sniper não resolve da largada
```
- **Lugar:** o núcleo e o alvo ficam na faixa vazia entre dois blocos seguidos. Por isso nunca nascem dentro de um bloco.
- **Sorteio próprio:** `placeObjectives` usa outra sequência de números. As salas ficam com os mesmos blocos de antes.
- **Outros modos:** a regra lê `LevelDef.objectives`. Uma fase sem essa lista tem o portal aberto, como sempre.
- **Recorde:** recomeça em `voidkick_endless_best_v3`.

## Sobra algo solto? Abre brecha?
- Nada fica solto: a corrida abandonada com sala vencida entra no histórico.
- Quem abre as ferramentas do navegador consegue mudar os próprios números. Eles não valem para mais ninguém.

## Limites conhecidos
- Limpar os dados do site apaga recordes e estatísticas.
- Duas abas abertas ao mesmo tempo gravam uma por cima da outra.
- Todos na sala precisam da mesma versão do jogo: o aviso de derrubada ganhou um campo.
- `src/main.ts` passa do limite de 200 linhas, exceção já aceita.

## O que ficou sem prova
- Ninguém jogou o Infinito de verdade: a dificuldade e o tempo do relógio são estimativas.
- A pausa e a captura do mouse com ESC e mouse reais.
