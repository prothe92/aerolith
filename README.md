# Aerolith

A 3D platformer about climbing a shattered archipelago and waking the beacon at its summit. Sixty-odd platforms spiral roughly 110 metres into the sky. Built with Three.js, no build step, no external assets.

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

Collect shards scattered up the spire. Twelve of the twenty wake the beacon; the rest are for completionists. Four checkpoints light as you reach them, and the drifter orbs will knock you back, so keep your footing.

Falls cost you a heart and drop you back at the last light, so the climb is a test of patience as much as timing. Most jumps clear with a single held leap, but the long gaps at every ninth tier want a sprint or a second jump.

## Technical notes

- Custom kinematic character controller against yaw-aligned boxes: coyote time, jump buffering, variable jump height, double jump, moving-platform carry.
- Level geometry is generated and then verified by an in-engine solver that simulates every jump between consecutive platforms, so no gap is unmakeable.
- All geometry, materials, sky shader, particles and audio are procedural — the only network dependencies are Three.js and two webfonts.
- `window.render_game_to_text()` and `window.advanceTime(ms)` are exposed for automated playtesting.

## Local development

```bash
python3 -m http.server 5173
# open http://127.0.0.1:5173
```
