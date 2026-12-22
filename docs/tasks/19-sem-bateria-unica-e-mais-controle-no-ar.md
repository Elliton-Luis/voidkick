# Task 19: sem bateria única e mais controle no ar
**Pedido (usuário, 2026-12-22):** "aumente a capacidade de controle de movimento no e tire esse negócio de uma carga só, ngm gostou". Leitura adotada: "no ar"; "uma carga só" é a bateria única que as 2 armas dividem no Contest e no Multiplayer.
## A. Munição separada em todos os modos (`src/weapons.ts`)
1. Contest e Multiplayer usam a munição própria de cada arma, como o Speed: atirar com uma não tira tiro da outra.
2. Tocar um bloco recarrega as duas armas. O tempo mínimo depois do tiro (`reloadLockoutTimer`) e a espera entre tiros (task 17) não mudam.
3. A sniper continua a esvaziar todas as armas, em todos os modos.
4. Contest e Multiplayer continuam com 2 armas, recuo normal (sem os +35% do Speed) e, no Contest, velocidade controlada.
5. Saem do código `charge`, `chargeCost`, `CHARGE_EPS` e `usesSharedCharge`. Nada fica sem uso.
6. Cartão do Contest em `index.html`: texto "Leve 2 armas, cada uma com a própria munição." e a etiqueta `MUNIÇÃO SEPARADA` no lugar de `BATERIA ÚNICA`. O menu segue sem rolagem em 1366x768. Atualize o `README.md` e todo comentário ou texto do jogo que cite a bateria dividida.
## B. Controle no ar, em todos os modos (`src/player.ts`, só constantes)
7. `AIR_TURN_RATE`: 90 para 150 graus por segundo.
8. `AIR_ACCEL`: 45 para 70.
9. `AIR_TURN_MAX_ANGLE`: 150 para 165 graus.
10. O giro total é igual a 30, 60 e 144 fps, com tolerância de 1 grau.
## Nunca
Passar de 10,5 m/s com a mesma tecla segurada, partindo de parado (`AIR_WISH_SPEED` não muda). Ganhar velocidade só por girar. Mudar a trava da sniper, `WALL_AIR_ACCEL`, gravidade, pulo, chão, recuo, munição máxima ou cooldown.
