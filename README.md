# VOIDKICK

![VOIDKICK](docs/marca/voidkick-logo.svg)

Low-gravity 3D FPS recoil parkour built with **Three.js + TypeScript + Vite**.

Propel yourself across floating monoliths and moving platforms over the void using weapon recoil. Touching **any block at any angle** reloads your arsenal and enables a new jump or wall-jump.

## Modes
- **SOLO · CONTEST:** 2 weapons, each with its own magazine + controlled aerodynamics. The portal opens only after you complete the map objectives.
- **SOLO · SPEED:** All 5 weapons at once (click a card to pick the starting one), independent magazines and uncapped air momentum for pure speedrunning. Same objectives as Contest.
- **SOLO · INFINITO (endless):** Freshly generated rooms, one after another, with 2 weapons of your choice and the Speed rules (independent magazines, +35% recoil, uncapped momentum; the sniper only pairs with the pistol). A countdown starts at 60s; each cleared room adds time (less as you go, capped at 90s). The portal opens only after you complete the room objectives: 1 in rooms 1-2, 2 in rooms 3-6, 3 in rooms 7-11, 4 in rooms 12-19 and 5 from room 20 on. They mix **core** crystals (fly through), **target** robots (shoot from 45m or closer, any weapon, one hit) and **pads** (touch the block with the blue ring). From room 8 on targets move. Platforms that **shrink** appear from room 3, that **crumble** from room 5, that **blink** from room 7, and red **barriers**, which count as a fall, from room 10. Each objective adds 2s. Falling restarts the room while the clock runs. The record is the number of rooms cleared, saved after each one. Once started, the countdown never stops: `Q` or ESC opens the weapon menu, and `Q` or **CONTINUAR** resumes where you stopped. A weapon swapped in comes empty until you touch a block. No ghost, no medals.
- **MULTIPLAYER RACE:** P2P rooms (WebRTC via PeerJS). No timer: the first to complete the objectives and reach the portal wins. Each player has their own objectives, and falling keeps them. Shoot rivals to knock them into the void; falling sends you back to the start.

## Objectives and live platforms
The portal stays locked until you complete every objective of the map: fly through each **core** crystal, shoot each **target** robot from 45m or closer, and touch each **pad** (the block with the blue ring). In solo, falling or `R` resets the objectives and the run.

Some platforms **blink** (vanish for a while), **shrink**, or **crumble** shortly after your first touch. A red **barrier** counts as a fall.

## Arsenal
Every weapon has its own cooldown, which also runs while it is holstered: sniper 1.5s, revolver 0.9s, shotgun 0.6s, pistol 0.35s, SMG 0.1s. On the non-automatic weapons, a click in the last 0.12s of the cooldown fires as soon as it ends. The ammo bars dim while the weapon in hand cannot fire.

- **SNIPER (`×1`):** The final gamble. Colossal recoil, drains every weapon and locks air control until you touch a block. Hit or die.
- **REVÓLVER (`×1`):** Heavy 1-shot hand-cannon.
- **SHOTGUN (`×2`):** Double-shot impulse, brutal point-blank knockback.
- **PISTOLA (`×10`):** Agile taps to save falls and harass rivals.
- **PULSE SMG (`×16`):** Rapid pulses for aerial curves.

## Controls
| Key | Action |
| --- | --- |
| `WASD` | Move / Air-strafe |
| `SPACE` | Jump / Universal Wall-Jump; in the air, jetpack burst (3 charges, refilled by touching a block; the sniper shot empties it) |
| `SHIFT` / `C` | Slide |
| `LMB` | Fire / Recoil Boost / Push rivals |
| `RMB` | Aim (sniper scope) |
| `1-2` (Speed: `1-5`) / `Scroll` | Switch Weapon |
| `Q` | Endless: open or close the weapon menu |
| `R` | Restart (solo) / Respawn (multiplayer) |
| `T` | Toggle Light / Dark Theme |
| `M` | Mute / Unmute |

Volume, mute and music controls are also in every menu header. The soundtrack is generated in code and can be turned off on its own.

## Solo ghost
When you set a new record, the game saves that run. A translucent robot replays it the next time you play the same map and mode. Turn it off with **FANTASMA** in the solo menu.

## Statistics
**ESTATÍSTICAS** on the title screen shows play time, attempts, finishes, falls, jumps, shots, top speed, per-map tables and your latest matches. Counting starts with this version; existing records are read as they are. Everything stays in this browser's `localStorage` and is never sent over the network.

## Multiplayer
1. One player clicks **CRIAR SALA** and shares the 4-letter code (or **COPIAR LINK**).
2. Others enter the code and click **ENTRAR**.
3. The host picks the map and starts the race.

A room holds up to 8 players, each with a unique robot color picked in the lobby. **OCULTAR CÓDIGO** hides the room code on screen for streaming; the copy buttons still work.

Every player in a room must run the same version of the game.

## Performance
- **Rendering:** parts that share a material are merged, so a frame takes about 36 draw calls instead of 98. Level geometry is released on every map change.
- **Effects:** tracers are pooled and sparks are drawn as one instanced mesh.
- **Network:** positions use a second WebRTC channel with no retransmission (27 bytes per player), and the host sends one batch per tick. Shots, knockback and wins stay on the reliable channel.
- **Loading:** PeerJS downloads only when the multiplayer screen opens.

Measurements and root causes: [docs/levantamento-otimizacao.md](docs/levantamento-otimizacao.md) (Portuguese).

## Run Locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test
```
