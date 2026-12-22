# Task 13: montagem mais barata das malhas da fase
**Objetivo:** no Infinito, a sala troca no meio da corrida. A troca custa 8,6 ms na mediana e 15 ms no pior caso; 7,7 ms são a montagem das malhas (medição do orquestrador no Chromium). O pedido do usuário é "manter a leveza".
**Causa:** `new EdgesGeometry` recalcula as arestas de cada caixa, duas vezes por bloco. Toda caixa tem as mesmas 12 arestas, só com outra escala. `RouteMarkers` cria um cone novo por seta.
## Onde
`src/levelMeshes.ts` e `src/routeMarkers.ts`. Se precisar, um arquivo novo pequeno.
## Comportamentos
1. Uma caixa unitária e as arestas dela são calculadas uma vez e servem de modelo. Cada bloco usa uma cópia com a escala dele aplicada nos vértices.
2. O cone da seta segue a mesma ideia.
3. O resultado na tela é idêntico: mesmos vértices, na mesma ordem, mesmas normais e cores, mesmos objetos e materiais, com diferença de no máximo 1e-5 por valor. Os testes e snapshots atuais de `levelMeshes`, `routeMarkers` e `mergeMeshes` continuam verdes sem alteração.
4. `disposeGeometries` continua a liberar o que é da fase. O modelo compartilhado nunca entra na cena e nunca é liberado.
5. Meta: a mediana de `LevelMeshBuilder.build` cai pelo menos à metade.
