# Task 23: fases e Infinito mais difíceis
**Pedido (usuário, 2026-12-23):** "o jogo acabou ficando muito fácil, dificulte mais os niveis, atualmente é atira no chão, vai alto, gasta todas as balas para ganhar velocidade chega perto do portal, da um tiro pra parar e pousa"; "afaste mais as plataformas". Usa as tasks 21 e 22.
**Critério de sucesso:** o voo direto da largada ao portal deixa de vencer qualquer fase.
## A. As 10 fases (`src/levels.ts`)
1. Vãos maiores: a distância entre blocos seguidos da rota cresce de 15% na fase 1 até 40% na fase 10. Os blocos que formam uma rampa junta continuam juntos. O início, o tema e o desenho geral de cada fase ficam reconhecíveis.
2. Objetivos por fase, crescendo da 1 à 10: `core` de 2 a 7, `target` de 1 a 4, `pad` de 1 a 4. Os `core` alternam de lado e de altura, 8 a 18 m fora da linha entre blocos, também **abaixo** da rota. Os `pad` ficam espalhados pela rota: pelo menos um na primeira metade e um na segunda, a partir da fase 2.
3. Peças da task 21: a fase 1 tem 1; a fase 10 tem pelo menos 5. Cada tipo é apresentado sozinho antes de aparecer junto de outro. `hazard` a partir da fase 4, no caminho mais óbvio do voo (na altura do portal ou entre dois blocos), sempre com desvio possível.
4. O início e a chegada não têm `trait`. Um `pad` nunca fica em bloco `blink`.
5. Toda fase é possível no Contest com qualquer dupla de armas, contando o jato, e no Speed. Um teste automático prova cada vão nas armas mais fracas que passam, e cada objetivo pelo alcance a partir de um bloco vizinho.
6. Metas S, A e B recalculadas pela distância real da rota passando pelos objetivos, na mesma velocidade média que a meta antiga pedia, mais 1 s por `pad`. São provisórias até alguém jogar.
7. Recordes e fantasmas recomeçam em chaves novas. Os antigos ficam gravados, sem uso.
## B. Infinito
8. Vão: de `18 + 18d` a `26 + 24d` metros (hoje `14 + 14d` a `20 + 20d`), com `d` a dificuldade.
9. Objetivos desde a sala 1: 1 nas salas 1 e 2; 2 nas salas 3 a 6; 3 nas salas 7 a 11; 4 da 12 à 19; 5 da 20 em diante. Mistura de tipos, com pelo menos um `core` ou `pad` a partir da sala 3. Vãos e blocos diferentes para cada um.
10. Peças: `shrink` a partir da sala 3, `crumble` da 5, `blink` da 7, `hazard` da 10. Cerca de 1 bloco da rota em cada 3 na sala 20.
11. Bônus por objetivo: 2 s. O recorde recomeça em `voidkick_endless_best_v4`.
## C. Textos
12. Os cartões de Contest e Speed e o `README.md` dizem que o portal abre com os objetivos. Menu sem rolagem em 1366x768.
## Nunca
Mudar armas, jato, física do jogador ou formato das mensagens de rede.
