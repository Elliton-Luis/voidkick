# Explicação dos recursos novos (tasks 04 a 08, 2026-12-22)

O jogo ganhou som com controles, fantasma do recorde, sala de 8 jogadores, efeitos nas fases e mais controle no ar.

## 04: som
- **Antes:** não havia música nem forma de silenciar o jogo.
- **Agora:** todo som passa por um ganho geral. Os menus têm mudo, volume e música. A tecla M alterna o mudo.
- **Escolha:** a trilha é gerada por código (`src/musicTrack.ts`). Um arquivo de música aumentaria o download e exigiria licença.
- **Trecho (`src/main.ts`, `lockPointerAndStart`):**
```ts
// tira o foco do volume: sem isso, as setas mudariam o volume durante a corrida
(document.activeElement as HTMLElement | null)?.blur?.();
```

## 05: fantasma
- **Antes:** o recorde era só um número.
- **Agora:** o jogo guarda 15 posições por segundo da corrida e as mostra num robô translúcido quando há recorde.
- **Escolha:** guardar posições, e não teclas. Repetir as teclas daria outro trajeto a cada mudança de física.
- **Trecho (`src/ghostAvatar.ts`, `fadeNearCamera`):**
```ts
// 0 até 2 m da câmera, 1 a partir de 5 m: o fantasma não tapa a visão
const fade = THREE.MathUtils.smoothstep(distance, FADE_NEAR, FADE_FAR);
```

## 06: sala
- **Antes:** a sala não tinha limite, todos nasciam numa fileira só, a cor era automática e o código ficava sempre visível.
- **Agora:** há 8 vagas em 2 fileiras, 8 cores sem repetição e um botão que oculta o código.
- **Escolha:** o host decide a cor e a entrada. Se cada cliente decidisse, dois jogadores poderiam ficar com a mesma cor.
- **Trecho (`src/multiplayer.ts`, `admitPlayer`):**
```ts
if (this.players.length >= MAX_PLAYERS) {   // o host já conta como 1 dos 8
  this.rejectFullRoom(conn);                // avisa "sala cheia" e fecha em 1 s
  return;                                   // não entra na lista nem abre canal de posição
}
```

## 07: efeitos
- **Antes:** pousar, deslizar e cair não tinham resposta visual, e a rota não tinha sinalização.
- **Agora:** há partículas no pouso e no slide, explosão neon na queda, setas nos saltos acima de 45 m e até 2 anéis de checkpoint por fase.
- **Escolha:** os anéis são só visuais. Um ponto de retorno mudaria a dificuldade e os recordes.
- **Trecho (`src/movementEffects.ts`):** `toneMapped: false` mantém a cor viva. Sem isso, o ajuste de luz do jogo a deixava cinza.

## 08: controle no ar
- **Antes:** acima de 10,5 m/s, quase não dava para curvar.
- **Agora:** a direção gira até 50 graus por segundo, sem ganhar velocidade só pelo giro. A aceleração no ar passou de 27 para 32.
- **Igual a antes:** a parede e a trava do tiro de sniper.
- **Trecho (`src/player.ts`, `turnVelocityTowardWish`):**
```ts
const step = Math.sign(cross) * Math.min(angle, AIR_TURN_RATE * dt);  // gira no máximo 50°/s
this.vel.x = x * cos - z * sin;                                       // girar não muda a velocidade
this.vel.z = x * sin + z * cos;
```

## O que a revisão achou, e já está corrigido
- O solo podia começar fora da largada depois de uma sala.
- O controle de volume em foco recebia as setas e podia desligar o mudo.
- Uma rajada de trocas de cor podia sobrecarregar a sala. O host agora aceita 1 troca a cada 250 ms por jogador.
- Um host alterado podia enviar uma lista gigante. O cliente agora recusa listas com mais de 8 jogadores.

## Sem prova
- Ninguém ouviu a trilha.
- Não houve partida real entre PCs diferentes, nem teste no Firefox.
- As telas de menu e a ligação em `src/main.ts` foram conferidas no navegador, sem teste automático.

## Limites
- As plataformas móveis podem estar em outra posição em relação ao fantasma.
- O fantasma não mostra a pose de slide.
- Uma conexão que nunca pede para entrar fica aberta no host. Isso já existia.
- Se o navegador bloquear todo o armazenamento, o jogo falha ao gravar. Isso já existia.

## 09: todas as armas no Speed
- **Antes:** o Speed usava as mesmas 2 armas escolhidas no Contest.
- **Agora:** as 5 armas ficam na mão, com munição separada, nas teclas 1 a 5 ou na roda do mouse. O cartão do menu escolhe a arma inicial.
- **Escolha:** uma lista por modo (`usableWeapons`). Pôr 5 armas no `loadout` apagaria a escolha de 2 armas do Contest e do Multiplayer.
- **Trecho (`src/weapons.ts`):**
```ts
// no Speed valem as 5 armas; nos outros modos, só as 2 escolhidas
return this.mode === 'speed' ? WEAPON_ORDER : this.loadout;
```
- **Trapaça fechada:** pausar e clicar num cartão recarregava as armas no meio do tempo. Agora o clique reinicia a corrida.
- **Sem mudança:** recuo, munição, física, medalhas e recordes.

## 10: clareza dos modos
- **Antes:** o menu solo tinha um botão `CONTEST | SPEED`, sem dizer a diferença.
- **Agora:** dois cartões mostram a regra e o objetivo de cada modo. O ativo tem a etiqueta `SELECIONADO`.
- **Fases:** o cartão mostra `META S` sem recorde e `RECORDE` com recorde. Antes, `S < 18.5s` não explicava nada.
- **Escolha:** os textos ficam sempre visíveis. Uma dica ao passar o mouse esconderia a informação de quem mais precisa dela.
- **Sem prova automática:** as telas foram conferidas por captura, nos dois temas.
