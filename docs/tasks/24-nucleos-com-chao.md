# Task 24: núcleos com chão e coleta maior

**Origem:** pedido do usuário em 2026-12-23: "os itens que deve ser pegos tem que ser chão embaixo ou ter uma hitbox grande, pegar um item desses em pleno ar é quase impossivel".
**Hoje:** os 41 `core` das fases ficam no ar, a 16 m ou mais do centro do bloco mais próximo. O raio de coleta é 2,6 m.

## Comportamento
1. O raio de coleta de todo `core` é 5 m. Vale em todos os modos e continua a contar o trecho percorrido no quadro.
2. Uma bolha translúcida mostra a área de coleta, com o raio exato de 5 m. Ela some com o núcleo. É legível nos dois temas e não esconde os blocos atrás dela.
3. Tocar a ilha em qualquer ponto pega o núcleo dela, mesmo fora do raio. "Ilha" é um bloco comum e parado (`kind: 'normal'`), sem `trait`, sem `motion` e sem giro, com `isShortcut: true`. Mede de 8 a 10 m em X e Z nas fases, e 7 m no Infinito. O núcleo fica 1,8 m acima do topo dela, no centro. Tocar a ilha recarrega armas e jato, como em todo bloco.
4. Fases 1 a 3: todo `core` tem ilha.
5. Fases 4 a 10: no máximo 1 em cada 3 `core` fica sem ilha (arredondado para baixo). O `core` sem ilha fica a no máximo 10 m da linha entre dois blocos seguidos da rota.
6. Infinito: todo `core` tem ilha, no mesmo vão. Entre a ilha e os blocos vizinhos sobra ar em Z, com movimento e giro contados.
7. Nenhuma ilha encosta em bloco, barreira ou alvo, com o movimento contado. Entre ilha e barreira sobram pelo menos 3 m. Nenhuma ilha cobre a linha de tiro de um alvo o tempo todo.
8. As ilhas entram antes da chegada, que continua a ser o último bloco. Os `blockIndex` dos `pad` continuam certos, e nenhum `pad` fica em ilha.
9. As ilhas não recebem setas nem anéis da rota. `voidY` continua abaixo de tudo.
10. O voo direto da largada ao portal continua sem cumprir os objetivos, mesmo com o raio maior.
11. Ficam iguais: quantidade de objetivos por fase e por sala, vãos da rota, peças, armas, jato, física, rede e chaves de recorde. As metas S/A/B só mudam se um núcleo mudar de lugar.

## Critério de sucesso
Uma pessoa pega cada núcleo com ilha ao pousar nela, sem mirar no ar.
