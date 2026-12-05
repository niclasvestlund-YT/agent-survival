# Fabel-bot regression (lazy vs smart, full season)

Lazy: order `fish` once a day, always take the first dilemma option, never order walls or a night plan.
Smart: night plan (guard the cabin, flee at 3+), teach a fishing skill, build or repair walls, keep food and wood up, pick the dilemma option with the better survival effect.
Seeds 101 and 202, `LLM_DISABLED=1`, through winter end (or death). Winter/threat/pace were not changed in this harness.

| seed | style | outcome | score | days lived | end hp | end food | end wood | walls | wall jobs (any source) | unique / report lines (novelty) | score parts |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 101 | lazy | survived | 152 | 14 | 0 | 5 | 0 | 4 | 2 | 32/40 (80%) | survived:60, health:0, unhurt_nights:30, food:5, firewood:0, walls:32, fields:0, allies:10, skills:0, caravan:15 |
| 101 | smart | died | 0 | 12 | 0 | 5 | 6 | 4 | 2 | 28/34 (82%) | — |
| 202 | lazy | survived | 190 | 14 | 53 | 8 | 0 | 5 | 4 | 34/40 (85%) | survived:60, health:27, unhurt_nights:30, food:8, firewood:0, walls:40, fields:0, allies:10, skills:0, caravan:15 |
| 202 | smart | died | 0 | 12 | 0 | 5 | 2 | 4 | 3 | 29/34 (85%) | — |

## Per-day (walls / food / hp / new report lines)

### seed 101 lazy — survived, score 152

| day | walls | food | wood | hp | report lines |
|---|---|---|---|---|---|
| 1 | 0 | 1 | 6 | 100 | 1 |
| 2 | 4 | 4 | 16 | 100 | 3 |
| 3 | 4 | 10 | 19 | 100 | 3 |
| 4 | 5 | 13 | 18 | 100 | 3 |
| 5 | 5 | 18 | 21 | 100 | 3 |
| 6 | 4 | 20 | 21 | 100 | 3 |
| 7 | 4 | 27 | 19 | 100 | 3 |
| 8 | 4 | 30 | 19 | 100 | 3 |
| 9 | 4 | 35 | 21 | 100 | 3 |
| 10 | 4 | 37 | 20 | 100 | 3 |
| 11 | 4 | 32 | 11 | 100 | 3 |
| 12 | 4 | 25 | 14 | 100 | 3 |
| 13 | 4 | 17 | 15 | 100 | 3 |
| 14 | 4 | 13 | 11 | 80 | 3 |

### seed 101 smart — died, score 0

| day | walls | food | wood | hp | report lines |
|---|---|---|---|---|---|
| 1 | 0 | 1 | 6 | 100 | 1 |
| 2 | 3 | 4 | 6 | 100 | 3 |
| 3 | 4 | 14 | 13 | 100 | 3 |
| 4 | 4 | 17 | 17 | 100 | 3 |
| 5 | 3 | 16 | 17 | 100 | 3 |
| 6 | 4 | 20 | 21 | 100 | 3 |
| 7 | 4 | 19 | 19 | 100 | 3 |
| 8 | 3 | 19 | 21 | 100 | 3 |
| 9 | 5 | 17 | 21 | 100 | 3 |
| 10 | 5 | 16 | 23 | 100 | 3 |
| 11 | 4 | 11 | 9 | 100 | 3 |
| 12 | 4 | 8 | 4 | 46 | 3 |

### seed 202 lazy — survived, score 190

| day | walls | food | wood | hp | report lines |
|---|---|---|---|---|---|
| 1 | 0 | 1 | 6 | 100 | 1 |
| 2 | 4 | 4 | 16 | 100 | 3 |
| 3 | 4 | 10 | 19 | 100 | 3 |
| 4 | 5 | 15 | 20 | 100 | 3 |
| 5 | 5 | 21 | 30 | 100 | 3 |
| 6 | 4 | 25 | 33 | 100 | 3 |
| 7 | 4 | 27 | 33 | 100 | 3 |
| 8 | 4 | 31 | 32 | 100 | 3 |
| 9 | 4 | 34 | 30 | 100 | 3 |
| 10 | 4 | 36 | 30 | 100 | 3 |
| 11 | 4 | 30 | 20 | 100 | 3 |
| 12 | 4 | 27 | 20 | 100 | 3 |
| 13 | 4 | 19 | 13 | 100 | 3 |
| 14 | 4 | 13 | 12 | 80 | 3 |

### seed 202 smart — died, score 0

| day | walls | food | wood | hp | report lines |
|---|---|---|---|---|---|
| 1 | 0 | 1 | 6 | 100 | 1 |
| 2 | 3 | 4 | 6 | 100 | 3 |
| 3 | 4 | 10 | 13 | 100 | 3 |
| 4 | 4 | 16 | 19 | 100 | 3 |
| 5 | 3 | 15 | 21 | 100 | 3 |
| 6 | 4 | 16 | 19 | 100 | 3 |
| 7 | 4 | 19 | 17 | 100 | 3 |
| 8 | 3 | 18 | 18 | 100 | 3 |
| 9 | 4 | 17 | 22 | 100 | 3 |
| 10 | 5 | 16 | 17 | 100 | 3 |
| 11 | 5 | 11 | 5 | 100 | 3 |
| 12 | 4 | 8 | 6 | 37 | 3 |

## Does lazy clearly do worse?

- Seed 101: lazy survived 152 (walls 4, routine/order wall jobs 2) vs smart died 0 (walls 4). Smart did not clearly beat lazy — see notes.
- Seed 202: lazy survived 190 (walls 5, routine/order wall jobs 4) vs smart died 0 (walls 4). Smart did not clearly beat lazy — see notes.

## Notes (mechanics that let lazy coast)

Lazy does **not** do worse than smart on either seed. Winter, threat and pace were left untouched (the main worker owns those). These are the mechanics that let Fabel's lazy strategy survive, and that made a "smarter" policy die.

1. **The default routine is a strong autonomous player.** Lazy never ordered a wall, but Bosse still repaired/built to wall level 4–5 (2–4 wall jobs) and, on seed 202, upgraded the cabin so the wood cap reached 30. By the morning of day 10 (winter's start) lazy had 37/36 food and 20/30 wood. Fabel's original 176-with-zero-walls run was from before this routine and before the harder winter.

2. **A daily "fish" order plus the first dilemma option actually fills the pantry.** The first option is often the immediately generous one (Viktor's loan is +3 food, the scout trades wood for food, feeding the stranger wins an ally). Smart declined some of those when the score favoured "no debt", and often spent the daily order on walls or wood instead of fish. At winter's start smart had only 16 food on both seeds.

3. **A standing night plan crowds out night chopping.** Smart's "guard the cabin, flee at 3+" puts Bosse on post from 18:00, so the routine no longer chops in the evening. Lazy has no plan, so Bosse gathers at night and arrives at each cold night with more firewood. Winter now burns 14 / 18 / 22 / 26 / 30 wood per night and halves the axe in frost, so that missing pile is fatal.

4. **Smart still reached wall 4–5 and then died on a winter night** (day 12, after night 2) with 4–6 wood left. The first winter snapshot where health dropped was day 12 (hp 46 and 37). Lazy took damage later (day 14 dawn hp 80) but lived to the end, scores 152 and 190.

Report novelty stayed high for both (80–85% unique lines over a 14-day season) after the report-dedupe work; that part of Fabel's review looks improved.

The fair conclusion for the reviewer: "order fish once a day, first dilemma, never build walls" is no longer a zero-wall run, because Bosse now builds and stocks on his own. Punishing that policy means either letting a standing "don't build walls" rule bind the routine, or making winter bite even a well-stocked unplanned camp. Both are design calls, not done here.
