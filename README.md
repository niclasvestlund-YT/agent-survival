# Agent Survival

**A survival game you play by giving orders in plain words. You never steer your guy; he lives his own life, and the world keeps going while you are away.**

> **"Chop wood and build a wall, but don't trust the guy by the lake."**
> *(Original Swedish: "hugg ved och bygg en mur, men lita inte på killen vid sjön".)*
>
> A perfectly ordinary order that reveals the whole world: who lives by the lake, why you don't trust him, and what the wall is for. Every surprise you read when you come back should be traceable to something *you* chose.

You own one little survivor, **Bosse**, in a small 2D pixel world (forest, lake, mountain, ruined town, your cabin). You tell him what to do in plain words. He interprets the order through his temperament (stubborn, greedy, afraid of Grim), answers in character, and gets on with it. Actions take real in-game time. When you log off, the world keeps ticking: Viktor trades (or cheats), Mira scavenges (or steals), Sten can become an ally, Grim holds a grudge and raids. Every in-game day brings a dilemma (a stranger at the gate, a storm coming, Grim offers a truce). When you come back you get a short "while you were away" report with a reason for every surprise, a caravan that arrives on day 4 as the shared goal, and one open thread that expires.

| | |
|---|---|
| ![day](docs/screenshots/art-1-dag.png) | ![report](docs/screenshots/art-2-rapport.png) |
| ![caravan](docs/screenshots/art-3-karavan.png) | ![night](docs/screenshots/art-4-natt-rad.png) |

(The game is in English. Orders may also be given in Swedish. `docs/screenshots/art-mobile.png` shows the mobile layout.)

## How it works

- **The simulation is deterministic rules in code** (`src/sim.js`, seeded RNG, 1 tick = 10 in-game minutes). The event log is the source of truth.
- **The LLM only does two things:** turn a plain-words order into a plan from a fixed action list (`src/llm.js`), and optionally rewrite the already-factual report lines in Bosse's voice. It can never change world state, and its prose is validated against the event log (names and numbers must appear in the facts), otherwise a Swedish template is used.
- **The LLM is optional.** Without `OPENAI_API_KEY` (or with `LLM_DISABLED=1`) a keyword parser and template reports work fully offline.
- **Hard spend cap:** every call is logged to `data/llm-calls.jsonl` and the total is capped at `LLM_BUDGET_USD` (default and maximum `1`). A full 3-day playtest costs well under one cent with `gpt-4o-mini`.
- **Play through your own AI:** an MCP server (`/mcp`, or stdio) lets ChatGPT, Claude, Claude Code and others talk to Bosse, so your own subscription does the thinking.

## Teach Bosse skills

A skill is plain data: **name + trigger + steps from the allowed action list**. Bosse runs it on his own while you are away, bent by his temperament (stubborn: grumbles before using a brand-new skill; afraid of Grim: skips skills that go east while Grim holds a grudge).

```
Lake fishing: when food < 3 and it is day, walk to lake, fish x3, return
Pickpocket:   walk to lake, steal from Viktor x2, return home
```

- **Teach by doing:** give Bosse two orders in a row and the HUD offers *Save these orders as a skill?*
- **Teach in words:** type it in the Skills panel (`POST /api/skills/teach`, or MCP `teach_skill`). The LLM parses it, a regex fallback works offline, and the same validator checks every skill against the rules (unknown actions, places or people are rejected).
- **Practice:** each use raises the practice level (1-5); low levels fail more often and every failure says *because*.
- **Paths and title:** skills belong to paths (thief, trader, builder, angler, scavenger). A title emerges from what Bosse actually uses (`Bosse the Thief`). Stealing is risky (witnesses, catch chance, beating, Grim grudge) and builds notoriety; NPCs react: Viktor charges thieves a surcharge, Mira offers to team up, Grim may hold back from raiding.
- **Reports:** `Used Lake fishing x2: +4 fish` (repeated uses merge into one line).

Code: `src/skills.js` (validation, parsing, titles), runtime hooks in `src/sim.js`, HUD in `web/render/skills.js`, tests in `test/skills.test.js`.

## Night plan

Write a standing plan in plain words: *"guard north side, flee if Grim brings 3+"* (LLM parse with a regex fallback; MCP `set_night_plan`, `POST /api/nightplan`, or just type it as an order). It costs 3 usage once and then holds every night until you clear it.

- At 16:40 Grim's tracks show which side the raid will come from and how many; the raid is launched at dusk and walks to that side of the cabin.
- From 18:00 Bosse takes his post and keeps it. Guard the right side and the raid turns back; guard the wrong side and you lose supplies; get outnumbered (3+) without a flee rule and Bosse is hurt; flee in time and he is unharmed but the cabin is robbed.
- Temperament bends the plan: afraid of Grim, he bolts one raider earlier while Grim holds a grudge.
- The morning report always says plainly **"Your plan held: ..."** or **"Plan broke because ..."**.

## Build near the cabin

Pick **Wall**, **Trap** or **Field** in the Build bar and click a tile within 6 tiles of the cabin (hover shows a green or red ghost with the reason). Placing is instant and costs 1 usage plus materials from the stores (wall 2 wood, trap 2 wood + 1 stone, field 2 wood; `POST /api/build` or MCP `place_structure`).

- Walls block movement in the A* grid (Bosse and the NPCs path around them) and you can never wall the cabin in. On the raid side, 2+ wall segments can turn a raid back, and a raid smashes one segment.
- A trap on the side the raid comes from catches the raiders once (75%), then is spent.
- A field matures in 12 hours, then yields 2 food each dawn (the report says why).

## Run it

Requires Node 24.

```sh
npm install
npm start                 # http://localhost:8787
npm test                  # fast offline smoke tests
npm run playtest          # a 3-day scripted session, offline (writes notes/session-playtest-offline.md)
```

Optional environment variables:

| Variable | Meaning |
|---|---|
| `PORT` (8787), `TICK_MS` (5000) | HTTP port; real milliseconds per 10-minute tick |
| `OPENAI_API_KEY` | enables LLM order parsing and report prose (`gpt-4o-mini`) |
| `LLM_DISABLED=1` | never call an LLM |
| `LLM_BUDGET_USD` | lower the spend cap (max 1) |
| `GAME_PASSWORD` | password-protect everything (pages, API, MCP); required when `NODE_ENV=production` |
| `GAME_MCP_TOKEN` | separate bearer token for MCP clients (else the password is used) |

State persists in `data/world.json` (untracked). Delete it to reset. The server catches up elapsed time on restart, which is how "away" works. `POST /api/ff {"hours":10}` fast-forwards for testing. See `DEPLOY.md` for a private Fly.io deploy.

## Connect an AI over MCP

Tools: `status`, `give_order(text)`, `look_around`, `read_report`, `list_skills`, `teach_skill(text | skill)`, `set_night_plan(text)`, `place_structure(type, x, y)`.

### Usage (Bosse's brain power)

Everything you tell Bosse draws from one **Usage** pool (24 per in-game day, shown in the HUD, refilled at midnight), just like an AI agent's quota. An order costs 1, using a skill 1, saving a skill 2, teaching a skill or setting a night plan 3. Skills and plans cost more up front but then run for free, so smart standing instructions beat many micro-orders. Answering a dilemma is always free. MCP calls draw from the same pool, so your own AI is an advisor and skill author, never a source of extra actions. When it runs low, Bosse says so ("I'm running low on usage: 2 commands left tonight"). The physical stakes (food, wood, winter) stay separate. `status` and `look_around` report the current usage.

```sh
# Claude Code, with the server running locally
claude mcp add --transport http agent-survival http://localhost:8787/mcp
# or stdio (proxies the running HTTP server)
claude mcp add agent-survival -- node /path/to/agent-survival/src/mcp-stdio.js
```

If `GAME_PASSWORD` is set, add `--header "Authorization: Bearer <token>"`. Then ask: *"How is Bosse doing?"* or *"Tell him to chop wood and build a wall, but not to trust Viktor."*

## Status

A playable prototype, not a finished game. It works: orders, temperament, standing rules, delayed consequences with `because` links, walking raiders, a caravan goal with full/partial/missed outcomes and a winter goal after it, expiring open threads, English UI with a string table, A* pathfinding, sound, smooth pixel renderer, password auth. Not yet: real choice density (many days feel quiet), richer report prose, multiplayer, seasons that end in winter. See `AGENTS.md` for the design rules and a review checklist.

## License

Code: MIT (`LICENSE`). Art: CC0 packs by Pixel-boy/AAA (Ninja Adventure) and Kenney, credited in `ASSETS.md`.

## Season goal: get through winter (parked, off by default)

This is parked behind `SEASON=1` (issue #22) while the first night gets polished.

Winter starts on Day 10 (tick 1296) and lasts four cold nights. Each night burns 3 wood and 2 food from the cabin; a missing wood costs 6 health, a missing food 3, and weak walls (below level 2) 10 per missing level. Fields freeze. The morning report says plainly why a night hurt ("because the cabin was 3 wood short").

- If the camp holds, the season ends with a **score** (survived 100, plus food, firewood, walls, fields, allies, skills, caravan).
- If Bosse dies (hunger, cold, scavenging), the game writes a short **eulogy** from what he did (title, best skill, thefts) and orders stop working until you start a new season (`POST /api/newseason`, or the button in the HUD). His skills carry over at half practice, as a legacy.

Code: `src/winter.js`, hooked with one call in `sim.js` (`seasonStep`). Tests: `test/winter.test.js`.

## The first night, pace, threat (review round)

- **First night.** A new world starts with 1 food. Viktor is at the gate with a sack (5 food for 3 wood) and Mira warns that his scale runs light. Trade, trade and count, send him away, or say nothing: each changes the world before morning (short-weighed sack and Bosse stubbornly going back, a caught cheat, Viktor telling Grim, a wood fee), Bosse acts on his own with a because, and day 2 opens with a Viktor thread. Bosse introduces himself in the chat; no tutorial. "Don't trust the guy by the lake" while the card is open means deal, but count. `src/firstnight.js`, results in `playtest/FIRST-NIGHT.md`.
- **Pace.** A game day is 3 real hours (`DAY_HOURS`), the first day runs at 10 s per tick (`FIRST_TICK_MS`), the world freezes after 3 game days without the player (`FREEZE_DAYS`) and resumes on return, and thread expiry is in real hours. `TICK_MS` overrides everything for dev and demos. `src/pace.js`.
- **Night plan and threat.** Honest held / partly held / broke verdicts with a because, Bosse really guards, and Grim learns (grows when he wins, avoids Bosse's post, probes weak walls, counts how many it takes to make Bosse run). `src/threat.js`, `playtest/NIGHTPLAN.md`.
- **Winter** is a real test now: `playtest/WINTER.md`.
