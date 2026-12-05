# Bug Night (prototype)

A tower-defence / survivor-crew prototype next to the main game. Direct control, almost no text.

**Run:** `npm run bugnight` then open http://localhost:8820/ (or `node prototypes/bug-night/serve.mjs`). Desktop first; tap works too.
**Static build / Vercel:** `node scripts/bugnight-site.mjs /workspace/bugnight-site` writes a relative-path static site (no build step); live test link https://bug-night.vercel.app/
**Tune/verify:** `npm run bugnight:bot` (idle vs casual vs active bots, seeds 1-8) and `npm test` (test/bugnight.test.js).

## Play
- Day (60 s, 80 s on night 1): collect **usage chips** (cyan 3, gold 6 far out, green 2 close; far ones sit near the edges where lurker bugs sleep), build, upgrade. The top card previews tonight: sides, bug / fast / tank counts. Red dots show the route bugs will take, so you can see what a gap in a wall does.
- Night: bugs pour in from the previewed edges and path to the core. Walls cost more to break than a detour costs to walk, so a **gap makes a chokepoint**; fully closing a side makes them chew through (stone 90 hp vs wood 30).
- Click a unit (or Tab) to select, **click** ground to move, a chip to gather, a bug to attack, a damaged wall/turret/core to repair, a blueprint to build. Right click always orders. Idle crew finish blueprints and fight what is close.
- Keys: `1` wall (◆2), `2` turret (◆6, range circle while placing), `3` upgrade (wall to stone ◆4; turret lv2 ◆8, lv3 ◆14), `Q` Rally (bugs near Bosse chase him), `W` Quick repair, `Space` start the night, `Tab` cycle crew, `Esc` cancel, `R` restart, `M` mute.
- Bosse is the hero: he levels from kills (more hp, damage, bigger/faster abilities) and comes back at dawn if he falls. The others are permanent losses.
- Dawn drama (one line, two buttons, 18 s then the second option): Viktor pockets chips, someone is bitten, a stranger asks to join.
- Lose when the core falls or the whole crew is gone. Score = nights survived (best is kept in localStorage).

## Bot numbers (nights survived, seeds 1-8)
See the bottom of this file after each tuning run; current: idle 1.4 (dies on night 2-3), casual 5.0, active 8.5.

Assets are reused from `web/render/assets` (tiles, characters, fire, ogg sounds). Rules live in `sim.js` (pure, deterministic); `game.js` is only input and drawing.
