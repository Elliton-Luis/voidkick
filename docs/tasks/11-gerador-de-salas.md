# Task 11: gerador de salas do modo Infinito
**Objetivo (usuário, 2026-12-22):** um modo com salas sem fim, que nunca se repetem, "com o que já existe, mantendo a leveza". Receita do usuário: início e fim padrão, distância sorteada com limite, formatos prontos com proporção variável, X e Y sorteados com margem de até 50% a partir da linha central.
## Onde
- `src/seededRandom.ts`: sorteio com seed.
- `src/endlessShapes.ts`: os 8 formatos.
- `src/endlessRoom.ts`: monta a sala. Divida em mais arquivos se passar de 200 linhas.
Os três são puros: sem DOM, sem `Math.random`, sem `Date`, sem dependência nova. Nenhum arquivo existente muda nesta task.
## Interface fixa
```ts
// seededRandom.ts
export type RandomSource = () => number;                               // [0, 1)
export function createSeededRandom(seed: number): RandomSource;        // só aritmética inteira de 32 bits
export function mixSeed(runSeed: number, roomNumber: number): number;  // inteiro sem sinal de 32 bits
// endlessShapes.ts
export type ShapeId = 'platform' | 'tilted' | 'ramp' | 'ferry' | 'wall' | 'piston' | 'train' | 'turbine';
// endlessRoom.ts
export interface EndlessRoom { level: LevelDef; hopCount: number; shapes: ShapeId[]; }
export function generateEndlessRoom(runSeed: number, roomNumber: number): EndlessRoom;   // roomNumber começa em 1
```
## Reaproveitar
`BlockDef` e `LevelDef` (`src/types.ts`). As medidas, inclinações, `kind` e `motion` dos formatos saem dos blocos de `src/levels.ts`. Com os mesmos `kind`, as malhas e as cores atuais servem sem mudança.
## Comportamentos
1. **Mesma seed e mesmo número dão a mesma sala**, valor por valor. Seeds diferentes ou números diferentes dão salas diferentes. Toda posição, medida e rotação sai arredondada em 0,01.
2. **Dificuldade** `d = min(1, (roomNumber - 1) / 20)`.
3. **Quantidade de formatos** `hopCount = min(9, 4 + floor((roomNumber - 1) / 3))`. A chegada não conta. `shapes` traz os formatos na ordem da rota e tem `hopCount` itens.
4. **Início:** primeiro bloco, `kind: 'start'`, posição `[0, 0, 0]`, medida `[11, 1.8, 16]`. `spawnPos` `[0, 2.1, 4]`, `spawnYawDeg` 0. A rota vai para `-Z`.
5. **Chegada:** último bloco, `kind: 'goal'`, medida `[14, 2, 14]`, sem rotação. `goalPos` é o centro do bloco com Y + 3,4. `goalRadius` 4.
6. **Formatos liberados por sala:** `platform`, `tilted` e `ramp` desde a 1; `ferry` desde a 2; `wall` desde a 3; `piston` desde a 4; `train` desde a 6; `turbine` desde a 8. Nunca dois iguais em seguida.
7. **O que cada formato é:**
   - `platform`: 1 bloco `normal`, inclinação leve.
   - `tilted`: 1 bloco `angled`, com rolagem de 14° a 38° para um dos lados.
   - `ramp`: 2 blocos `angled`, descida e subida, como nas fases 3, 7, 8 e 10.
   - `wall`: 1 bloco `wall` fino e alto, como na fase 2.
   - `ferry`: bloco `moving` que oscila em X. `piston`: oscila em Y. `train`: bloco longo que oscila em Z. `turbine`: bloco que gira (`spinDeg`), sem oscilar.
8. **Proporção:** cada medida X e Z do formato é multiplicada por um fator sorteado entre 0,8 e 1,25. Y só varia no `wall`.
9. **Vão em Z:** o espaço livre entre um formato e o seguinte vai de 14 a 20 m com `d = 0` e de 28 a 40 m com `d = 1`, em escala linear. Ele se mede entre as extensões máximas em Z, já com rotação, oscilação e giro. Logo, dois blocos de formatos diferentes nunca se tocam.
10. **Linha central:** X = 0. Em Y, ela sobe por formato um valor sorteado para a sala, entre 1 e 3 m com `d = 0` e entre 3 e 6 m com `d = 1`.
11. **Margem do usuário:** cada formato sai da linha central até `m × 24` m em X e até `m × 8` m em Y, com `m = 0,2 + 0,3 × d`. Para baixo, o limite em Y é 1,5 vez maior. A chegada segue a mesma regra. Vale para a posição de base do primeiro bloco do formato.
12. **Sem conferência de alcance.** Decisão do usuário: "mesmo se for impossivel com pulo a ideia é usar arma, na pratica nenhum pulo é impossivel, a sniper resolve". Os limites dos itens 9 a 11 bastam. Cada formato é sorteado uma vez, sem nova tentativa.
13. **Vazio:** `voidY` é o ponto mais baixo de qualquer bloco, com a oscilação, menos 26.
14. **Textos:** `id` `endless`, `index` -1, `code` com o número da sala e no mínimo 2 dígitos (`07`, `112`), `name` `SALA INFINITA`, `description` vazia, medalhas 0.
## Nunca
- Travar ou repetir sem limite: toda entrada (seed 0, 4294967295, sala 1, sala 10000) termina.
- `NaN` ou infinito em qualquer número da sala.
- Colocar o bloco sorteado fora da margem do item 11.
## Testes, além dos itens acima
Uma prova com a física real, em `tests/endlessReach.test.ts`: para uma amostra de salas (inclua 1, 8, 21 e 60), cada vão é vencido por um `PlayerController` no modo `speed`, com pulo e `applyWeaponRecoil` de uma arma: revólver primeiro, sniper se ele não bastar. O teste procura o ângulo e o momento do tiro numa lista curta. Limite o arquivo a 10 segundos. Se um vão não passar, relate a sala e o vão em vez de afrouxar o teste.
