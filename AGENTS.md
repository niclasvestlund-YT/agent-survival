# AGENTS.md — Agent Survival

Guidance for coding agents (Codex, Claude Code, others) working on or reviewing this repo. `CLAUDE.md` points here.

## What this is
A persistent 2D pixel survival sandbox. The player owns ONE character (Bosse), gives orders in plain words, never steers directly, and the world keeps simulating while they are away. Pitch and run instructions: `README.md`.

## Architecture
```
src/sim.js        deterministic simulation: world state, actors, NPC routines, raids, threads, caravan goal, event log
src/world.js      load/save data/world.json, order() and readReport() glue, catch-up for offline time
src/llm.js        order parsing (LLM or keyword fallback), report prose + validation, spend log and cap
src/server.js     HTTP server: static files, JSON API, MCP over streamable HTTP (/mcp); wrapped by auth
src/auth.js       optional password / bearer-token guard for EVERY route
src/mcp-stdio.js  stdio MCP server that proxies the HTTP API
web/art.html + web/render/*   the renderer (pixel art, camera, lighting, HUD, audio, juice) -> served at /
src/path.js       A* pathfinding on the solid-tile grid (web/render/map.js) used by sim movement
src/dilemmas.js   daily dilemma library
src/build.js      walls/traps/fields: validation, dynamic A* grid, fields (web/render/build.js is the UI)
- `src/winter.js`: season goal. Winter start, cold nights, score, eulogy, legacy.
src/nightplan.js  night plan parsing/validation (rules for posts, raids, flee live in sim.js)
src/usage.js      the shared Usage pool (costs, midnight refill); every player/MCP command must spend from it
src/skills.js     skill validation, plain-words parser, titles (pure; rules stay in sim.js)
src/i18n.js       string table (English is the only shipped language)
playtest/         5-seed playtest critic, METRICS.md, ROADMAP.md
web/render/map.js static layout of the world; MUST mirror regions/POIs in src/sim.js (keep in sync)
scripts/          smoke.js (npm test), playtest*.js (scripted sessions), final-shots.js/art-shots.js (screenshots)
notes/            design contract (contract.md) and recorded playtest outputs
```
Time: 1 tick = 10 in-game minutes, 144 ticks per day. The map is 40x28 tiles; one sim tile = one 16px art tile.

## Rules that must not be broken
1. **The simulation in code is the source of truth.** World state changes only through rules in `src/sim.js`. The event log is the record of what happened.
2. **The LLM only parses orders and narrates.** It picks from the fixed action list (validated with a zod schema; invalid steps are dropped) and may reword report lines. It never changes state, never invents events, gold, doors or memories.
3. **Reports must be factual and traceable.** Every notable event (raid, theft, cheat, favor, ally help, caravan outcome) carries a `because` that points to a player choice or earlier event. No unexplained random raids; a raid needs a stated trigger. LLM prose is accepted only if every name/number is in the supplied facts, otherwise the template line is used.
4. **LLM spend is capped at $1 total** (`LLM_BUDGET_USD`, never above 1), every call is logged to `data/llm-calls.jsonl`, and `LLM_DISABLED=1` must always give a fully working game (keyword parser + templates). Do not raise the cap or add a second paid provider without an explicit decision.
5. **Keep `/api/state` backward compatible:** add fields, never rename or remove (the art renderer and MCP clients consume it).
6. **Auth covers everything** (`guard()` wraps the whole request handler: pages, `/render/`, assets, `/api`, `/mcp`). Do not add routes outside it. Never serve files outside `web/`.
7. **Secrets never go in git.** No keys, tokens or passwords in code, notes, logs or screenshots. `data/` is untracked except `data/world.sample.json`. No `.github/workflows` without an explicit decision.
8. **Determinism:** same seed + same orders => same world. Use the seeded RNG in `sim.js`, never `Math.random()` in simulation code.
9. **The game ships in English only.** Player-facing text goes through the string tables (`src/i18n.js`, web strings) so other languages can be added later; the order parser still accepts Swedish and English orders.

## Run and test
```sh
npm install
npm start                      # http://localhost:8787
npm test                       # scripts/smoke.js: determinism, caps, rule persistence, caravan outcome, English report text
LLM_DISABLED=1 SEED=3 ANSWER=1 node scripts/playtest2.js   # 3-day scripted session, prints orders, replies, reports, event facts
SEED=9 ANSWER=0 LLM_DISABLED=1 node scripts/playtest2.js   # same seed family, ignoring open threads
node scripts/final-shots.js    # needs playwright + chromium; screenshots both renderers into OUT_DIR
```
Before sending a change: `npm test`, one offline playtest for two seeds, and load `/` in a browser (or the screenshot script) to check the UI still renders. If you change regions or POIs, update `web/render/map.js` too.

## Review checklist
Use this when reviewing a PR or the whole repo.
- [ ] Sim changes: still deterministic? Any new randomness uses the seeded RNG? Do new events log a `because` and English `text`?
- [ ] Orders: is every new action in the allowed-action enum, zod schema, keyword fallback (Swedish and English) and the LLM prompt? Can the LLM-only path change state? (It must not.)
- [ ] Report validation: can LLM prose smuggle in a name, number or event that is not in the facts?
- [ ] Spend: does any new code path call a model without going through the budget check and the call log?
- [ ] API/state compatibility: any renamed/removed field? Art renderer and MCP tools still work?
- [ ] Auth: any new route or static dir reachable without `guard()`? Path traversal in the static handler?
- [ ] Secrets/data: anything under `data/`, `.env*`, logs or screenshots that should not be public?
- [ ] Game feel: does a new mechanic create a real player choice that has a traceable consequence within 1–2 days? (See "Known gaps".)
- [ ] Tests: `npm test` green; offline playtest for two seeds still shows a defended/escalated raid, a thread consequence and a caravan outcome.
- [ ] Code health: the sim files were auto-formatted from one-liners and are still large functions; flag opportunities to split `sim.js` (actors, raids, threads, goals) without changing behaviour.

## Known gaps (good review targets)
- Few real choices per day; many days are quiet. Open threads need stronger stakes and variety.
- LLM report rewrite is conservative (it usually reproduces the template line); lively prose needs a better validator, not a looser one.
- NPC pathfinding ignores terrain; raiders walk straight toward the cabin.
- `sim.js` is one large module; no unit tests beyond `scripts/smoke.js`.
- Single player, single character, no seasons yet (winter is only a goal hint).
