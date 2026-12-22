# Task 09: todas as armas no modo Speed
**Objetivo (usuário, 2026-12-22):** "no modo speed a ideia é que eu possa usar qualquer arma, é o modo competitivo, onde o melhor tempo é tudo que importa".
## Onde
`src/weapons.ts` (regra), `src/main.ts` (teclas, HUD, cartões), `index.html`, `src/style.css`, `README.md` (linha do modo Speed e linha das teclas 1-2).
## Interface fixa, em `WeaponSystem`
```ts
get usableWeapons(): readonly WeaponId[];            // Speed: WEAPON_ORDER. Outros modos: loadout.
setSpeedStartWeapon(id: WeaponId): void;             // padrão 'revolver'
switchLoadoutSlot(slotIndex?: number, step?: 1 | -1): boolean;   // sem slotIndex: anda `step` (padrão 1) em usableWeapons, em círculo
```
## Comportamentos
1. No Speed, as 5 armas estão disponíveis da largada ao portal, na ordem de `WEAPON_ORDER`: slots 0 a 4. Cada uma tem a própria munição, como hoje.
2. No Contest e no Multiplayer, nada muda: 2 armas no máximo, carga compartilhada, mesma arma inicial.
3. `loadout` não muda ao entrar no Speed, ao jogar nele nem ao sair. O loadout gravado (`void_recoil_loadout`) também não.
4. No Speed, `reset()` põe a arma inicial do Speed na mão. Trocar de modo põe na mão uma arma válida do modo novo.
5. Tocar uma superfície no Speed recarrega as 5 armas, e recarrega também quando só uma arma fora do `loadout` gastou munição.
6. O sniper continua a esvaziar todas as armas em todos os modos.
7. Teclas 1 a 5 escolhem o slot. Slot inexistente no modo atual não faz nada. A roda do mouse para baixo avança e para cima volta.
8. HUD no Speed: as 5 armas aparecem numa linha só, com o código curto (`SNP`, `RVL`...), a tecla e a munição, sem cortar nem quebrar em 1366x768. Nos outros modos, o HUD fica idêntico ao de hoje.
9. Cartões do menu solo no Speed: os 5 aparecem equipados, com `TECLA 1` a `TECLA 5`. O cartão da arma inicial mostra `INICIAL` no lugar. Clicar num cartão escolhe a arma inicial, gravada em `voidkick_speed_start`. Valor inválido ou erro do storage usa `revolver`.
10. Os cartões do menu multiplayer mostram sempre o loadout de 2 armas, também quando o último modo solo foi o Speed. Mudar de Contest para Speed atualiza os cartões na hora.
11. As listas de teclas do menu solo mostram `1-5 / SCROLL` no Speed e `1-2 / SCROLL` no Contest.
12. Recordes, fantasmas e medalhas atuais continuam. Nenhum valor de recuo, munição ou física muda.
## Nunca
Mudar o equilíbrio do Contest ou do Multiplayer. Criar objeto ou escrever no DOM a cada quadro. Compilar shader no meio da corrida: a primeira troca para cada arma não pode travar.
## Adendo
13. No menu solo, nos dois modos, clicar num cartão de arma reinicia a corrida (`restartRun`): ninguém recarrega as armas no meio do tempo. No multiplayer, o clique age como hoje.
14. A lista de teclas da tela inicial mostra `1-5 / SCROLL`.
15. Abrir o menu solo pela tela inicial ou pela tela de vitória também reinicia a corrida. Pausar com ESC não reinicia.
