# Task 02: tiros e HUD sem desperdício

**Objetivo:** reusar rastros e faíscas e atualizar a tela só quando um valor muda. O visual fica igual.
**Medido antes:** 22 cliques criaram 99 buffers. O menu solo roda a 97 fps, contra 186 na tela inicial.

## Onde cada peça vai
- `src/shotEffects.ts`: `class ShotEffects`, que recebe a cena no construtor. Métodos: `spawnTracer(start, end, color, duration, weapon)`, `spawnSparks(point, normal, color, count)`, `update(dt)`, `clear()`. Leituras públicas: `activeTracerCount` e `activeSparkCount`.
- Mudam: `src/weapons.ts` (usa `ShotEffects`), `src/weaponPreview.ts`, `src/audio.ts` (só `updateWind`), `src/main.ts`.

## Comportamentos
1. Rastro: a espessura por arma, a cor, a opacidade inicial 0,94, o ponto médio, a direção, a duração e o encolhimento em X e Y são os de hoje. Distância menor que 0,2 não cria rastro.
2. Todos os rastros usam uma só geometria (cubo unitário com escala). Um rastro que termina fica invisível e volta a ser usado. Depois que o rastro termina, um rastro novo não cria `Mesh`, geometria nem material.
3. Faíscas: 1 `InstancedMesh` com 256 vagas, cor por instância e `frustumCulled = false`. Tamanho, velocidade, gravidade 9, rotação, vida e escala são os de hoje. Os sorteios mantêm a ordem: para cada faísca, 1 da velocidade, 3 do desvio e 1 da vida.
4. Com 256 faíscas ativas, a faísca nova é ignorada, sem erro. O jogo real chega a 140 no máximo.
5. Sem faísca ativa, o `InstancedMesh` fica invisível. `clear()` zera os dois contadores e esconde tudo.
6. O primeiro tiro não compila shader: `main.ts` chama `renderer.compile` na partida, já com os efeitos na cena.
7. O velocímetro, o LED de contato e o indicador de superfície só escrevem no DOM quando o valor muda.
8. `updateWeaponHUD` só refaz as abas e os pontos de munição quando muda a arma, o conjunto de armas ou a munição. Quando refaz, cria os elementos como hoje, para não ligar a transição do CSS.
9. As linhas de velocidade só limpam o canvas se houver desenho anterior. Sem linhas, o canvas fica com `visibility: hidden`. Redimensionar a janela mantém o funcionamento.
10. `updateWind` não agenda de novo um alvo igual ao último agendado. O primeiro alvo depois de `unlock` sempre é agendado.
11. `WeaponMenuPreviewer` só cria o `WebGLRenderer` e os modelos no primeiro quadro com um cartão visível, ou em `prewarm()`. `main.ts` chama `prewarm()` com `requestIdleCallback` depois do primeiro quadro (com `setTimeout` se a função não existir).
12. As armas do menu continuam atualizadas em todo quadro, com o mesmo movimento, brilho e zoom.
13. O laço do jogo não cria `Vector3` para o portal nem lista nova de alvos remotos a cada quadro. `getRemoteTargets()` pode devolver sempre a mesma lista atualizada.

## Nunca
- Nunca mudar dano, recuo, munição, cadência, dispersão, colisão ou o conteúdo de `FireOutcome`.
- Nunca reduzir taxa de quadros, resolução ou efeito.

## Cuidado
Depende da task 01 pronta.
