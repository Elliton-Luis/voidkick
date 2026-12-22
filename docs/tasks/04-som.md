# Task 04: trilha, volume e mudo
**Objetivo (usuário, 2026-12-22):** "Trilha sonora synthwave/cyberpunk opcional (com botão de mudo)" e "botão discreto no menu (e tecla M) pra quem está em live ou em call".
## Onde
`src/soundSettings.ts` (dados e gravação, sem DOM nem áudio), `src/musicTrack.ts` (sequenciador), `src/soundControls.ts` (botões), `src/audio.ts`, `index.html`, `src/style.css`, `src/main.ts`.
## Interface fixa
```ts
// soundSettings.ts
export interface SoundSettings { volume: number; isMuted: boolean; isMusicOn: boolean }
export function loadSoundSettings(storage: Storage): SoundSettings;
export function saveSoundSettings(storage: Storage, settings: SoundSettings): void;
// audio.ts, em SynthAudio
applySettings(settings: SoundSettings): void;
```
## Comportamentos
1. Chave `voidkick_sound`, em JSON. Padrão: volume 1, sem mudo, música ligada. JSON inválido, campo ausente ou de tipo errado usa o padrão daquele campo. O volume fica entre 0 e 1. Erro do `storage` não lança.
2. Todo som passa por um ganho geral. Com volume 1, os efeitos soam como hoje. Mudo ou volume 0 zera o ganho, com rampa de no máximo 50 ms.
3. `applySettings` antes de `unlock` guarda os valores e os aplica quando o áudio abre. O áudio só abre depois de um gesto do usuário.
4. A trilha é gerada por código, sem arquivo: 100 BPM, Lá menor (Am, F, C, G), com baixo, acordes, arpejo, bumbo e caixa. Ela é mais baixa que os efeitos e se repete sem corte.
5. Com a música desligada ou no mudo, o sequenciador para: nenhum temporizador ativo e nenhuma nota nova. Ao voltar, recomeça. Nunca há dois sequenciadores ao mesmo tempo.
6. As notas são agendadas com antecedência de pelo menos 1,2 s, para a trilha não falhar com a aba em segundo plano. Cada nota é desligada e solta no fim.
7. Os menus inicial, solo e multiplayer têm, no canto do cabeçalho: botão de mudo, controle deslizante de volume e botão de música. Os três menus mostram sempre o mesmo estado, nos dois temas.
8. A tecla M alterna o mudo, no menu e no jogo. Ela não age enquanto um campo de texto está em foco nem na repetição da tecla. No jogo, aparece por 1 s um aviso discreto `SOM DESLIGADO` ou `SOM LIGADO`.
9. Mexer no volume com o mudo ligado desliga o mudo.
## Nunca
Baixar arquivo de áudio. Criar `AudioContext` antes do gesto. Mudar o timbre dos efeitos.
