# Task 17: cooldown em todas as armas
**Pedido (usuário, 2026-12-22):** "a pistola está muito roubada, ela é quase tão forte quando a sniper quando se atira tudo, coloque um pequeno cooldown em todas as armas, a maior deve ser 1.5s ai você varia conforme a força da arma".
**Causa:** no Speed, os 10 tiros da pistola somam 65 m/s em 0,8 s; a sniper dá 43,5. Além disso, `switchLoadoutSlot` corta a espera para 0,06 s: alternar as armas escapa de qualquer cooldown.
## Onde
`src/weapons.ts`; `src/main.ts` e `src/style.css` só para o aviso no HUD; `README.md`, seção Arsenal.
## Comportamentos
1. Vale em todos os modos. `WEAPON_SPECS[id].cooldown`:

| Arma | Antes | Agora |
|---|---|---|
| sniper | 0,55 | 1,5 |
| revolver | 0,34 | 0,9 |
| shotgun | 0,24 | 0,6 |
| pistol | 0,085 | 0,35 |
| smg | 0,075 | 0,1 |

2. Cada arma tem a própria espera, que corre também com a arma guardada. Trocar de arma não encurta a espera de nenhuma. Atirar com uma não impõe a espera dela à outra.
3. Depois de trocar de arma, o primeiro tiro sai no mínimo 0,06 s depois da troca (o tempo de saque de hoje).
4. Tocar um bloco recarrega a munição, mas não zera a espera. `reset()` zera todas. `setSpeedWeapons` não mexe em nenhuma: a arma que sai e volta mantém a espera que faltava.
5. **Clique adiantado:** nas armas não automáticas, um clique dado nos últimos 0,12 s da espera sai sozinho quando ela acaba, uma vez, com a mira do momento do tiro. Clique mais cedo que isso se perde. Trocar de arma, `reset()` e soltar a corrida (pausa ou fim) apagam o clique guardado. Sem munição, o clique toca o som de vazio como hoje e não fica guardado.
6. Tiro bloqueado pela espera não gasta munição, não toca som, não conta como tiro nas estatísticas e não vai pela rede. O tiro do clique adiantado passa pelo mesmo `onFired` da SMG.
7. A SMG com o gatilho preso atira a cada 0,1 s.
8. **HUD:** durante a espera da arma da mão, as barras de munição ficam com opacidade 0,45 e voltam ao normal quando ela pode atirar. O DOM só muda quando o estado muda. Interface: `WeaponSystem.isCoolingDown: boolean` (getter, arma da mão).
## Nunca
Mudar recuo, munição, custo de bateria, empurrão nos rivais ou som. Criar objeto por quadro.
