# Task 08: mais controle no ar
**Objetivo (usuário):** "aumente o controle que o player tem no ar, não muito para não tirar a dificuldade, mas o suficiente para ficar interessante, como no gta V".
**Problema de hoje:** a aceleração no ar só age até 10,5 m/s na direção pedida. Num salto rápido, o jogador quase não consegue curvar.
## Onde
Só `src/player.ts`, em `applyAirMovement`.
## Comportamentos
1. `AIR_ACCEL` passa de 27 para 32.
2. Com uma direção pedida e velocidade horizontal acima de 10,5 m/s, a direção da velocidade horizontal gira para a direção pedida, no máximo 50 graus por segundo, sem passar dela. O giro mantém a velocidade horizontal.
3. O giro só age quando o ângulo entre as duas direções está entre 0 e 120 graus. Acima de 120, vale só o freio de hoje.
4. O giro acontece antes da aceleração e depois do arrasto.
5. Durante a trava balística (sniper ou empurrão), nada muda em relação a hoje: sem giro, e a aceleração continua `27 × 0,06`.
6. Vale nos três modos. Sem tecla de direção, a trajetória é a de hoje.
7. O giro total em 1 s é igual a 30, 60 e 144 fps, com tolerância de 1 grau.
8. O giro não age enquanto o jogador toca uma superfície: a parede fica como hoje.
## Nunca
Ganhar velocidade só por girar. Mudar gravidade, pulo, chão, parede ou recuo.
