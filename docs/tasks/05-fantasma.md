# Task 05: fantasma do recorde no solo
**Objetivo (usuário):** "ver seu melhor tempo correndo junto pra dar vontade de bater o recorde".
## Onde
`src/ghostRecording.ts` (gravar, compactar, ler e interpolar, sem Three nem DOM), `src/ghostAvatar.ts` (robô translúcido), `src/main.ts`, `index.html`, `src/style.css`.
## Interface fixa
```ts
export const GHOST_SAMPLE_INTERVAL_SEC = 1 / 15; export const GHOST_MAX_SEC = 180;
export interface GhostPose { x: number; y: number; z: number; yaw: number }
export class GhostRecorder { reset(): void; record(runTimeSec: number, pose: GhostPose): void; finish(finalTimeSec: number, pose: GhostPose): string | null }
export class GhostPlayback { static decode(text: string): GhostPlayback | null; readonly durationSec: number; sample(runTimeSec: number): GhostPose | null }
export function loadGhost(storage: Storage, mode: 'contest' | 'speed', levelId: string): GhostPlayback | null;
export function saveGhost(storage: Storage, mode: 'contest' | 'speed', levelId: string, encoded: string | null): void;
```
## Comportamentos
1. O gravador guarda uma posição a cada 1/15 s do cronômetro da corrida, com erro máximo de 0,02 m e 0,001 rad. `finish` guarda também o tempo e a posição finais. Um quadro longo que pula intervalos não desloca o tempo das amostras seguintes.
2. Corrida acima de 180 s: `finish` devolve `null`.
3. Uma corrida de 60 s ocupa no máximo 12 KB em texto.
4. `decode` devolve `null` para texto vazio, truncado, de outra versão ou inválido. Nunca lança.
5. `sample` interpola posição e yaw (pelo caminho mais curto). Antes de 0, devolve a primeira posição. Depois do fim, devolve `null`.
6. Chave: `voidkick_ghost_v1_<modo>_<fase>`. `saveGhost` com `null` apaga a chave. Se a gravação falha, apaga a chave, para o fantasma nunca ser de outro recorde. Erro do `storage` não lança.
7. O jogo só grava o fantasma quando o recorde é novo. Recorde antigo sem fantasma: nada aparece até um recorde novo.
8. No solo, o fantasma segue o cronômetro da corrida e fica na largada até o jogador se mover. Reiniciar ou cair volta o fantasma ao começo. Trocar de fase ou de modo troca o fantasma.
9. O fantasma é um robô ciano translúcido, sem arma e sem nome, animado como um rival. Ele não colide, não recebe tiro e não gera faísca. Fica invisível a 2 m ou menos da câmera e com opacidade cheia a 5 m ou mais, com transição suave. No tema claro usa o ciano `0x0284c7` e opacidade maior; no escuro, o ciano `0x26d9ff`. A troca de tema atualiza o robô já criado, sem material novo.
10. Ele não aparece no menu, na vitória nem no multiplayer. O robô é criado uma vez, só quando houver fantasma.
11. O menu solo tem o botão `FANTASMA: ON` / `FANTASMA: OFF`, gravado em `voidkick_ghost_on`, ligado por padrão.
## Nunca
Mudar o recorde, o cronômetro ou a física. Criar objetos a cada quadro.
## Limite conhecido
As plataformas móveis começam a andar antes do cronômetro, então o fantasma pode não estar alinhado com elas.
