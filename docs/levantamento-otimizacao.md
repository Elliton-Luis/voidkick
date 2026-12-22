# Levantamento da otimização (2026-12-22)

O visual, a física e as armas ficaram iguais. A otimização tirou trabalho repetido da GPU, da CPU e da rede.

## Resultado medido (Intel UHD Graphics)

| Medida | Antes | Depois |
|---|---|---|
| Jogo, com a CPU 4 vezes mais lenta | 27 fps | **76 fps** |
| JavaScript por quadro, nessa simulação | 30,2 ms | **6,3 ms** |
| JavaScript por quadro, CPU normal | 3,1 ms | **1,6 ms** |
| Desenhos por quadro no jogo | 98 | **36** |
| Desenhos por quadro no menu solo | 194 | **66** |
| Menu solo, com a CPU 4 vezes mais lenta | 19 fps | **23 fps** |
| Buffers liberados em 30 trocas de fase | 0 de 2.859 | **2.146 de 2.199** |
| Mensagens/s do host, 4 jogadores | 200 a 250 | **cerca de 77** |
| Tráfego do host, 4 jogadores | 150 a 215 kbps | **cerca de 37 kbps** |
| Idade p95 da posição, com 5% de perda | 570 ms | **141 ms** |
| Primeiro download (comprimido) | 176 kB | **159 kB** |

A medição de rede do código novo rodou com menos fps que a do antigo (44 contra 48 a 55 no host). Parte da queda de mensagens vem disso. O limite teórico, a 30 envios por segundo, cai de 270 para 90 mensagens/s.

## O que estava errado e por que provavelmente aconteceu

### 1. A memória de vídeo só crescia
- **Antes:** a troca de fase ou de tema tirava os objetos da cena, mas não liberava os buffers deles.
- **Causa provável:** o JavaScript limpa a memória comum sozinho, e isso dá a impressão de que `remove()` basta. No Three.js, a memória da GPU só sai com `dispose()`.
- **Agora:** `src/main.ts`, `buildLevelMeshes`:
```ts
this.scene.remove(this.levelGroup);     // tira a fase antiga da cena
disposeGeometries(this.levelGroup);     // devolve os buffers dela à GPU
```
- Os materiais ficam guardados por tema (`src/levelMaterials.ts`). Liberar os materiais apagaria o shader e causaria uma travada na troca.

### 2. A GPU recebia as peças uma por uma
- **Antes:** cada arma tinha de 20 a 30 peças soltas, cada robô tinha 43 e levava as 5 armas, e o fundo tinha 56 pedras separadas.
- **Causa provável:** montar o modelo com muitas caixas é a forma mais fácil de criar e editar. O custo só aparece em PC fraco, porque cada peça é um pedido separado da CPU à GPU.
- **Agora:** o código continua editável por peça, e `src/mergeMeshes.ts` junta as peças do mesmo material ao montar o modelo.

### 3. Cada tiro criava e destruía objetos
- **Antes:** cada rastro criava geometria e material, e cada faísca criava um material.
- **Causa provável:** criar na hora é o caminho direto e funciona bem com poucos tiros. Com a SMG, vira lixo constante para a memória.
- **Agora:** os rastros são reusados (`src/shotEffects.ts`), e as faíscas são desenhadas juntas (`src/sparkField.ts`).

### 4. A tela era reescrita sem mudança
- **Antes:** o velocímetro, os indicadores e a camada de linhas de velocidade eram atualizados em todo quadro, mesmo iguais.
- **Causa provável:** escrever sempre evita guardar o último valor, e o custo não aparece num PC bom.
- **Agora:** cada item só é escrito quando o valor muda.

### 5. Um pacote perdido atrasava todas as posições
- **Antes:** as posições usavam o canal que reenvia pacotes e mantém a ordem. Uma perda segurava tudo o que vinha depois.
- **Causa provável:** `reliable: true` parece a opção segura. Ela é certa para tiro e vitória. Para posição é errada, porque posição velha não serve. A opção `reliable: false` do PeerJS só desliga a ordem e continua a reenviar.
- **Agora:** `src/stateChannel.ts` abre um segundo canal, só para posições:
```ts
ordered: false,      // não espera um pacote atrasado
maxRetransmits: 0,   // não reenvia posição velha
```

### 6. O host repassava cada posição em separado
- **Antes:** com 8 jogadores, seriam cerca de 1.470 mensagens/s (cálculo, não medição).
- **Causa provável:** repassar o que chega é a solução natural com 2 jogadores. O custo cresce com o quadrado do número de jogadores.
- **Agora:** o host junta as posições num pacote por ciclo, com 27 bytes por jogador (`src/playerStateCodec.ts`).

### 7. O nome do jogador entrava como HTML
- **Antes:** um host mal-intencionado podia executar código no navegador dos outros.
- **Causa provável:** montar a lista com `innerHTML` é prático, e o nome parecia um dado confiável.
- **Agora:** `src/rosterView.ts` escreve com `textContent`.

## O que não era problema
A física de colisão foi verificada por leitura e não foi alterada. Ela já descarta cedo os blocos distantes.

## Diferenças visuais
78 capturas de antes e depois foram comparadas. As diferenças são de linha de 1 pixel ou de arredondamento de cor, com uma exceção: a traseira da SMG. No original, uma faixa fina piscava entre preto e cinza ao mirar, porque duas peças ocupavam o mesmo plano. Agora ela fica preta.

## O que ficou de fora
- **Mesma versão:** todos na sala precisam da mesma versão do jogo.
- **Repasse:** o agrupamento pode somar até 33 ms na posição entre dois clientes. O host não sofre isso.
- **Perda muito alta:** com 15% de perda ainda há pausas de cerca de 1 s, impostas pelo próprio WebRTC.
- **Trapaça:** um cliente alterado ainda pode declarar vitória sem chegar, ou empurrar em nome de outro. Isso já existia e pede regra nova.
- **Excesso de mensagens:** o canal confiável não tem limite de frequência nem de tamanho de texto. Também já existia.
