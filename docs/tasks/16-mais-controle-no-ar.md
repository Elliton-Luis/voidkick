# Task 16: mais movimentação no ar
**Pedido (usuário, 2026-12-22):** "aumente a capacidade de movimentação no ar do player". Vale em todos os modos. Continua a task 08; o que não aparece aqui segue igual a ela.
## Onde
Só as constantes de `src/player.ts`. Atualize também o valor de graus por segundo no `README.md`, se ele aparecer.
## Comportamentos
1. `AIR_TURN_RATE` passa de 50 para 90 graus por segundo: o jogador curva quase duas vezes mais rápido.
2. `AIR_ACCEL` passa de 32 para 45: corrigir a posição e frear no ar ficam 40% mais fortes.
3. `AIR_TURN_MAX_ANGLE` passa de 120 para 150 graus: dá para fazer uma curva mais fechada sem frear. Acima de 150, vale só o freio.
4. O giro total em 1 s continua igual a 30, 60 e 144 fps, com tolerância de 1 grau.
## Nunca
- Ganhar velocidade só por girar. Passar de 10,5 m/s com a mesma tecla segurada (`AIR_WISH_SPEED` não muda). Alternar teclas no ar já dava velocidade antes desta task e continua a dar: no melhor caso simulado, 37,1 m/s em 4 s, contra 33,5 antes.
- Mudar a trava balística do sniper, a parede (`WALL_AIR_ACCEL`), gravidade, pulo, chão ou recuo.
