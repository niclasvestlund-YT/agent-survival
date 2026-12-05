# CLAUDE.md

Read `AGENTS.md` first: it has the architecture, the rules and the review checklist. The essentials:

- Simulation in `src/sim.js` is the source of truth; the LLM (`src/llm.js`) only parses orders and narrates, and never changes state.
- Reports are factual: every surprise has a `because`. LLM prose must validate against the event facts or fall back to a template.
- LLM spend cap is $1 total, logged to `data/llm-calls.jsonl`; `LLM_DISABLED=1` must keep the whole game working.
- Keep `/api/state` backward compatible; keep `web/render/map.js` in sync with `src/sim.js` regions; the game ships in English only (string tables; parser accepts Swedish and English orders).
- Never commit secrets or anything under `data/` (except `data/world.sample.json`). No `.github/workflows` without asking.
- Verify with `npm test`, then `LLM_DISABLED=1 SEED=3 ANSWER=1 node scripts/playtest2.js`.

When reviewing, walk the checklist in `AGENTS.md` and report findings by file and line.
