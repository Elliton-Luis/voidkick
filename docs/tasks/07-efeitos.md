# Task 07: efeitos nas fases
**Objetivo (usuário):** "partículas de poeira/faísca ao pousar e no slide, e checkpoints visuais/setas de direção nos saltos longos" e "explosão neon quando alguém cai no vazio".
## Onde
`src/sparkField.ts` (aceita opções; o padrão fica igual), `src/movementEffects.ts` (`class MovementEffects`: pouso, slide, explosão), `src/routeGuide.ts` (cálculo puro das setas e dos marcos), `src/routeMarkers.ts` (malhas), `src/types.ts` e `src/levels.ts` (só o campo novo `isShortcut`), `src/style.css`, `src/main.ts`.
## Interface fixa
```ts
// movementEffects.ts
export class MovementEffects { constructor(scene: THREE.Scene); land(point, normal, impactSpeed: number, color: number): void;
  slide(point, velocity, dt: number): void; explode(point, color: number): void; update(dt: number): void; clear(): void; readonly activeCount: number }
// routeGuide.ts
export interface RouteArrow { position: [number, number, number]; direction: [number, number, number] }
export function computeRouteArrows(blocks: BlockDef[]): RouteArrow[];
export function computeCheckpoints(blocks: BlockDef[]): [number, number, number][];
```
## Comportamentos
1. Pouso: ao tocar uma superfície depois de estar no ar, com velocidade contra a superfície acima de 4 m/s, saem de 8 partículas (4 m/s) a 18 (20 m/s ou mais), espalhadas no plano da superfície. Com 4 ou menos, nada sai.
2. Slide: sobre uma superfície e acima de 4 m/s, sai 1 partícula a cada 40 ms, para trás. O ritmo não depende dos fps.
3. Explosão neon: 40 partículas na cor dada, em todas as direções, com um anel que cresce e some em 0,5 s.
4. Queda do jogador: explosão no ponto de largada, 3 m à frente da câmera, e um clarão neon na borda da tela de 0,4 s. Queda de rival: `onRemoteTeleport` com a altura anterior abaixo de `voidY + 10` gera a explosão na posição anterior, com a cor dele.
5. Todas as partículas usam 1 `InstancedMesh` de 384 vagas. Cheio, ignora as novas, sem erro. O anel usa no máximo 4 malhas reusadas. Sem nada ativo, nada é desenhado.
6. `isShortcut?: boolean` em `BlockDef` marca os 3 blocos do atalho central da fase 5 (`[34, 15, -48]`, `[66, 26, -72]` e `[98, 33.5, -48]`). Rota principal = blocos na ordem, sem os atalhos.
7. Setas: para cada par seguido da rota com distância entre centros acima de 45 m, saem 3 setas a 30%, 40% e 50% do caminho, 5 m acima da linha, apontando para o bloco seguinte. Distância de 45 ou menos não gera seta.
8. Marcos: 2 anéis por fase, sobre os blocos da rota sem movimento e que não são `start`, `goal` nem `wall`, mais próximos de 1/3 e 2/3 da rota, 2,6 m acima do topo. Nunca o mesmo bloco duas vezes; com um só bloco possível, sai 1 anel. São só visuais: não mudam o ponto de retorno.
9. O anel começa ciano e fica verde quando o jogador passa a menos de 4 m. Reiniciar a corrida volta ao ciano.
10. As setas são 1 malha por fase. Setas e anéis são translúcidos, com cor própria para cada tema, sem colisão. A troca de fase ou de tema libera as geometrias.
## Nunca
Mudar física, colisão, posição ou tamanho dos blocos. Compilar shader no meio da corrida (tudo entra no `renderer.compile` da partida). Criar objeto por quadro.
