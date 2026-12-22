# VOIDKICK

Low-gravity 3D FPS recoil parkour built with **Three.js + TypeScript + Vite**.

Propel yourself across floating monoliths and moving platforms over the void using weapon recoil. Touching **any block at any angle** reloads your arsenal and enables a new jump or wall-jump.

## Modes
- **SOLO · CONTEST:** Shared flight energy across equipped weapons + controlled aerodynamics.
- **SOLO · SPEED:** Independent magazines and uncapped air momentum for pure speedrunning.
- **MULTIPLAYER RACE:** P2P rooms (WebRTC via PeerJS). No timer: first to the portal wins. Shoot rivals to knock them into the void; falling sends you back to the start.

## Arsenal
- **SNIPER (`×1`):** The final gamble. Colossal recoil, drains every weapon and locks air control until you touch a block. Hit or die.
- **REVÓLVER (`×1`):** Heavy 1-shot hand-cannon.
- **SHOTGUN (`×2`):** Double-shot impulse, brutal point-blank knockback.
- **PISTOLA (`×10`):** Agile taps to save falls and harass rivals.
- **PULSE SMG (`×16`):** Rapid pulses for aerial curves.

## Controls
| Key | Action |
| --- | --- |
| `WASD` | Move / Air-strafe |
| `SPACE` | Jump / Universal Wall-Jump |
| `SHIFT` / `C` | Slide |
| `LMB` | Fire / Recoil Boost / Push rivals |
| `RMB` / `Q` / `1-2` / `Scroll` | Switch Weapon |
| `E` / `Z` / `MMB` | Sniper scope |
| `R` | Restart (solo) / Respawn (multiplayer) |
| `T` | Toggle Light / Dark Theme |

## Multiplayer
1. One player clicks **CRIAR SALA** and shares the 4-letter code (or **COPIAR LINK**).
2. Others enter the code and click **ENTRAR**.
3. The host picks the map and starts the race.

## Run Locally
```bash
npm install
npm run dev
```
