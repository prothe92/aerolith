# Aerolith

A small 3D platformer about climbing a shattered archipelago and waking the beacon at its summit. Built with Three.js, no build step, no external assets.

**Play:** https://prothe92.github.io/aerolith/

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| `Space` | Jump (press again in the air to double jump) |
| Mouse drag / arrow keys | Orbit camera |
| Mouse wheel | Camera distance |
| `Esc` / `P` | Pause |
| `M` | Mute |
| `R` | Return to last checkpoint |
| `F3` | Performance overlay |

Touch: on-screen stick plus a jump button; drag the right side of the screen to look.

## The climb

Collect shards scattered across the islands. Eight of the twelve wake the beacon; the remaining four are for completionists. Checkpoints light as you reach them, and the drifter orbs will knock you back, so keep your footing.

## Technical notes

- Custom kinematic character controller against yaw-aligned boxes: coyote time, jump buffering, variable jump height, double jump, moving-platform carry.
- All geometry, materials, sky shader, particles and audio are procedural — the only network dependencies are Three.js and two webfonts.
- `window.render_game_to_text()` and `window.advanceTime(ms)` are exposed for automated playtesting.

## Local development

```bash
python3 -m http.server 5173
# open http://127.0.0.1:5173
```
