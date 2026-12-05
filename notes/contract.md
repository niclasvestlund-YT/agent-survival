# API contract for pass C/D (src <-> web)
- POST /api/order -> {ok, message, plan, rules, source, reply} where `reply` = Bosse's short in-character answer in Swedish stating how he interpreted the order (colored by temperament), e.g. "Jag handlar med Viktor om han betalar först. Inga fler lån."
- GET /api/state adds: `temperament: {traits:["stubborn","greedy","afraid_of_grim"], text:"Envis, snål, rädd för Grim"}`, `goal: {id:"caravan", name:"Karavanen", arrivesTick, arrivesClock, foodNeeded, foodHave, goodsNeeded, goodsHave, status:"waiting|joined|missed"}`, `thread: null | {id, text, expiresTick, expiresClock, options:["...short suggested replies..."]}`.
- GET /api/report -> {report (2-4 short Swedish lines of key moments, each traceable: says WHY e.g. "Viktor fuskade för att du underbjöd honom i tisdags"), lines:[{text, because}], thread (same shape as state.thread or null), count, source}

## Round 3 additions (backward compatible: only ADD fields, never rename/remove; an art worktree consumes /api/state)
- All server-generated clock strings become Swedish: `Dag 3 14:00` (instead of `Day 3 14:00`). Keep tick numbers unchanged.
- thread.options: Swedish short replies; thread gets `stakes: {answer:"text", ignore:"text"}` (human-readable consequences) and `resolvedLast`.
- report gets `dramatic: null | {kind:"caravan", outcome:"full|partial|missed", title, text, reward, because}` when the caravan arrives; goal gets `outcome`, `reward`, and `next: {id:"winter", name:"Vintern kommer", hint, deadlineTick, deadlineClock, needs:{...}, have:{...}}` once the caravan is resolved (state.goal stays the caravan until resolved, then state.goal.next exists; also add top-level state.nextGoal mirroring it).
- order reply stays `reply`; add `report.lines[].kind` in {raid, theft, good, thread, caravan, quiet}.

## Round 4 additions (still backward compatible: only ADD)
- Dilemmas reuse `state.thread` (single active thread) with `thread.kind: "dilemma"|"offer"`, `thread.title`, `thread.options: [{label, order, hint}]` (strings still allowed for old offers), `thread.stakes`, `thread.createdTick/expiresTick`, `thread.where {x,y}` (where it happens, for the camera). Each in-game day creates at least one dilemma (stranger at the gate, storm coming, Grim offers a truce, Sten is sick, ...) with 2-3 Swedish options; ignoring has its own outcome; Bosse's temperament reacts (event + reply text). Resolution events carry `because` {choice id, text}.
- Report lines get `where: {x, y}` and `tick` (from the event) so the UI can pan the map to the moment; report also gets `moments: [{tick, where, label}]` (2-3 key moments for replay).
- Every logged event already has `where {x,y}` and `tick`; live raids/dilemmas set `state.focus = {x, y, tick, kind, label}` for ~30 ticks so the client can auto-pan.
