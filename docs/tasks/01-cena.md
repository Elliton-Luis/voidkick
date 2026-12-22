# Task 01: cena sem desperdício

**Objetivo:** liberar a memória da fase antiga e desenhar menos peças por quadro, sem mudar um pixel.
**Porquê (usuário, 2026-12-22):** "é literalmente questão de procurar 'lixo' e tirar, não mexer no visual [...] quero que rode excelente".
**Medido antes:** 30 trocas de fase criaram 2.859 buffers e liberaram 0. A cena usa 98 desenhos por quadro.

## Onde cada peça vai
- `src/mergeMeshes.ts`: `mergeChildMeshesByMaterial(group: THREE.Group): void`.
- `src/disposeGeometries.ts`: `disposeGeometries(root: THREE.Object3D): void`.
- `src/levelMeshes.ts`: a montagem da fase, que sai de `main.ts` (`buildLevelMeshes`, `getBlockPalette`). Ela exporta `class LevelMeshBuilder` com `build(blocks: OBBBlock[], level: LevelDef, theme: ThemeMode): LevelMeshes`. `LevelMeshes` é `{ root: THREE.Group; movingMeshes: Map<number, THREE.Mesh>; goalPortal: THREE.Group }`. A chave de `movingMeshes` é o `id` do bloco.
- Mudam: `src/weaponModels.ts`, `src/robotAvatar.ts`, `src/multiplayer.ts` (só `removeAvatar` e `clearAvatars`), `src/main.ts`.

## Reaproveitar
`mergeGeometries` de `three/examples/jsm/utils/BufferGeometryUtils.js`.

## Comportamentos
1. `mergeChildMeshesByMaterial` troca os filhos diretos do tipo `Mesh` sem filhos próprios por um `Mesh` por material. Cada peça mantém a posição, a rotação e a escala locais (aplicadas aos vértices). Os filhos que não são `Mesh`, ou que têm filhos, ficam intactos.
2. Os materiais mantêm a mesma instância. A ordem dos `Mesh` novos segue a primeira aparição de cada material.
3. A função libera (`dispose`) as geometrias de origem. Grupo vazio não dá erro.
4. `buildWeaponMesh(id)` devolve um `Group` novo a cada chamada, com no máximo 6 `Mesh`, um por material. Duas chamadas com o mesmo `id` compartilham geometrias e materiais. A caixa (`Box3.setFromObject`) de cada arma fica igual à de antes, com tolerância de 1e-5.
5. O robô junta as peças de cada articulação (tronco, cabeça, cada braço, cada perna). As duas chamas continuam `Mesh` separados, e `animate` e `setWeapon` continuam iguais. O robô, sem as armas, tem no máximo 30 `Mesh`.
6. `CyberRobotRig` ganha `dispose()`: libera as geometrias e os materiais próprios do robô. **Não** libera as geometrias e os materiais das armas, que são compartilhados.
7. Quando um avatar sai (`removeAvatar`, `clearAvatars`), o código chama `rig.dispose()` e libera a textura e o material da placa de nome.
8. As 56 pedras do fundo viram 1 `Mesh`. Os sorteios (`Math.random`) mantêm a mesma ordem e a mesma quantidade.
9. Na fase, os blocos **parados** viram 1 `Mesh` de preenchimento e 1 `LineSegments` de arestas, com cor por vértice. A cor por vértice usa o valor linear de `THREE.Color`. O preenchimento é desenhado antes das arestas. Os contornos internos transparentes (`trim`) continuam separados, um por bloco.
10. Os blocos **que se movem** continuam `Mesh` próprios, com arestas, `trim` e faixa central como filhos. `movingMeshes` contém exatamente os blocos com `motion`.
11. `goalPortal` mantém os 4 filhos na mesma ordem: anel, anel interno, núcleo, feixe.
12. `LevelMeshBuilder` guarda os materiais por tema e os reusa. Duas chamadas de `build` com o mesmo tema não criam material novo. Cores, `roughness`, `metalness` e opacidades são os de hoje.
13. Antes de montar a fase nova (troca de fase ou de tema), `main.ts` chama `disposeGeometries` na raiz antiga. A função libera cada geometria da árvore uma vez e não libera materiais.
14. `rebuildVoidGrid` libera também o material da grade antiga.

## Nunca
- Nunca liberar os materiais da fase numa troca: isso apaga o shader e trava o jogo na recompilação.
- Nunca mudar `physics.ts`, `player.ts`, `levels.ts`, cor, tamanho, resolução ou antialias.
- Nunca deixar uma geometria da fase antiga sem `dispose`.

## Sobra algo solto? Abre brecha?
As geometrias e os materiais das armas vivem até fechar o jogo: são 5 modelos fixos. Nada vem da rede.

## Adendo depois da comparação de imagens (2026-12-22)
15. Duas armas têm faces traseiras no mesmo plano, com materiais diferentes, e juntar as peças trocou a face que aparece. A peça que fica escondida no original recua 0,0002 na traseira, sem mudar a frente: o corpo `obsidian` da pistola (`0.066, 0.046, 0.28`) e o topo `titanium` da SMG (`0.074, 0.032, 0.44`).
16. As armas em primeira pessoa e as armas dos robôs usam materiais separados e as mesmas geometrias. Motivo: as duas cenas têm luzes diferentes, e um material compartilhado troca de shader duas vezes por quadro. `buildWeaponMesh(id)` sem segundo parâmetro continua igual.
