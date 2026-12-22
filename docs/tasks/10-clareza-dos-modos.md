# Task 10: deixar claro o que é cada modo
**Objetivo (usuário, 2026-12-22):** "Deixe mais claro como cada modo é, hoje é um slide que n diz nada, não comunica".
## Onde
`index.html`, `src/style.css`, `src/main.ts`. Os textos fixos ficam no HTML.
## Comportamentos
1. No menu solo, o botão deslizante `CONTEST | SPEED` sai do cabeçalho. No lugar, entre o cabeçalho e as armas, entram dois cartões lado a lado, de mesma largura. Cada um é um `button` com `data-mode`, usa a lógica atual de troca de modo e tem `aria-pressed`.
2. Cartão CONTEST (ciano): título `CONTEST`; frase `CADA TIRO CONTA`; texto `Leve 2 armas. As duas gastam a mesma bateria.`; etiquetas `2 ARMAS`, `BATERIA ÚNICA`, `VELOCIDADE CONTROLADA`.
3. Cartão SPEED (laranja): título `SPEED`; frase `SÓ O TEMPO IMPORTA`; texto `Use as 5 armas, cada uma com a própria munição. O sniper esvazia todas.`; etiquetas `5 ARMAS`, `RECUO +35%`, `VELOCIDADE LIVRE`.
4. O modo ativo fica evidente sem depender só da cor: borda e fundo acesos e a etiqueta `SELECIONADO`. O outro fica apagado, mas legível, e reage ao mouse e ao foco do teclado.
5. Acima dos cartões de arma há uma linha de instrução: `ESCOLHA 2 ARMAS` no Contest e `AS 5 ARMAS ESTÃO LIBERADAS · CLIQUE NA QUE VOCÊ QUER USAR PRIMEIRO` no Speed. No menu multiplayer: `ESCOLHA 2 ARMAS`.
6. Acima das fases do menu solo: `ESCOLHA A FASE · RECORDES DO CONTEST` ou `· RECORDES DO SPEED`, porque os recordes são separados por modo. O cartão de fase sem recorde mostra `META S: 18.5s` (a meta da medalha). Com recorde, mostra `RECORDE 17.204s`.
7. Tela inicial: o subtítulo do SOLO passa a `CONTRA O RELÓGIO`; o do MULTIPLAYER passa a `CORRIDA COM ATÉ 8 JOGADORES`.
8. Na corrida e na tela de vitória, a sigla `CNT`/`SPD` vira `CONTEST`/`SPEED`.
9. Em 1366x768, os menus solo e multiplayer não ganham rolagem nem corte, nos dois temas, também com 8 jogadores na sala. Abaixo de 560 px de largura, os dois cartões de modo ficam um sobre o outro.
## Nunca
Mudar regra de jogo, recorde ou loadout. Escrever no DOM a cada quadro. Usar cor ou fonte fora das variáveis atuais.
