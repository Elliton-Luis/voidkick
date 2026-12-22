# Task 20: jato de posicionamento
**Pedido (usuário, 2026-12-22):** "adicione uma jetpackzinha só para o acra poder se posicionar ela segue o mesmo esquema das armas". Leitura: um impulso curto para corrigir o voo, com cargas, espera entre usos e recarga ao tocar um bloco. Não ocupa vaga de arma. Vale em todos os modos. Vem depois da task 19.
## Interface
```ts
// src/jetpack.ts (sem DOM)
export const JET_CHARGES = 3;
export const JET_COOLDOWN = 0.4;
export class Jetpack {
  readonly charges: number;
  readonly isCoolingDown: boolean;
  tryFire(player: PlayerController, blocks: OBBBlock[]): boolean; // true se o jato saiu
  refill(): boolean;   // toque em bloco; true se faltava carga
  drain(): void;       // sniper
  reset(): void;       // cheio e sem espera
  update(dt: number): void;
}
// src/player.ts
applyJet(): void;      // muda só `vel`, pelas teclas WASD e pelo yaw atuais
```
## Uso
1. `ESPAÇO` apertado no ar, fora do momento em que um pulo é possível (`canJumpNow()` falso). Segurar a tecla não repete: cada jato pede um toque novo. No chão, na parede e logo após sair do bloco, `ESPAÇO` continua a pular.
2. **Pulo adiantado:** se o jogador vai tocar um bloco nos próximos 0,16 s (posição prevista pela velocidade atual, sem objeto novo), o jato não sai e não gasta carga: o pulo guardado de hoje acontece.
3. São 3 cargas, com 0,4 s de espera entre jatos. Tocar qualquer bloco recarrega as 3, sem zerar a espera. O jato não sai sem carga, na espera, com os controles presos, nem com `ballisticLockTimer` ativo (sniper ou empurrão de rival).
4. Atirar com a sniper zera as cargas, como zera as armas. Queda, `R`, sala nova e largada: cheio. Trocar de arma e o menu `Q` não mudam nada.
## Força
5. Com WASD: soma 6 m/s na direção das teclas, no plano horizontal. A velocidade horizontal final não passa da maior entre a de antes e 12 m/s: o jato posiciona e muda a direção, mas não acelera quem já está rápido. Na vertical: corta a queda pela metade e soma 2 m/s.
6. Sem WASD: não muda a horizontal. Corta a queda pela metade e soma 5 m/s para cima.
7. A velocidade para cima final não passa da maior entre a de antes e 9,3 m/s.
## Tela e som
8. HUD, no painel das armas: rótulo `JATO` e 3 barras, com opacidade 0,45 na espera, no estilo das barras de munição. O DOM só muda quando o estado muda. Não pode cobrir nem quebrar o painel com 2 ou 5 armas, em 1366x768 e 1024 px, nos dois temas.
9. Um sopro curto e discreto de som, que respeita volume e mudo, e poucas partículas nos pés, com o sistema de efeitos atual.
10. As listas de teclas do jogo e o `README.md` citam `SPACE` no ar como jato. O menu segue sem rolagem em 1366x768.
## Nunca
Mudar pulo, wall-jump, armas ou formato das mensagens de rede. Criar objeto por quadro.
