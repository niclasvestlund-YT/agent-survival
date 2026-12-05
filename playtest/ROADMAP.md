# Agent Survival: playtest roadmap

Source: 5 scripted playthroughs x 4 in-game days (seeds 101-505) driven through the real HTTP API (seed 505 through MCP), `LLM_DISABLED=1`, so **LLM spend was $0**. Raw logs: `playtest/logs/`. Numbers: `playtest/METRICS.md`, `playtest/metrics.json`. Reproduce: `npm run playtest:critic` (uses port 8795; 8791 was taken by something else on the box).

Orders in the playtests are English, with three Swedish ones mixed in (`prata med Sten`, `fiska`, `hugg ved`); all three parsed correctly. Report text quoted below is shown as the game currently emits it (Swedish, with English glosses) because the English translation of the game text was still in progress when this ran.

Honest limits: the "player" is a script, not a human, and nobody has felt any of this yet. With the LLM off, order parsing is the regex fallback, so the order-parsing findings (#2) will be milder with the LLM on (untested here). The five seeds are close to one world (see #4). "Traced to player choice" is a text heuristic on the `because` string. One run per seed. Treat this as a bug-and-pacing report, not proof of fun.

## What was measured

| seed | style | orders (per day) | surprising report lines | traced to player / world state / generic | Bosse idle or waiting | ticks with zero food | raid events (with item loss) | min Bosse hp | caravan |
|---|---|---|---|---|---|---|---|---|---|
| 101 | cautious | 19 (4.8) | 19 | 4 / 10 / 5 | 61% | 36% | 11 (6) | 83 | missed, 0/10 food, 3/6 goods |
| 202 | greedy | 20 (5.0) | 22 | 5 / 14 / 3 | 46% | 0% | 8 (0) | 100 | full, 10/10, 6/6 |
| 303 | social | 18 (4.5) | 24 | 4 / 15 / 5 | 43% | 0% | 10 (1) | 100 | partial, 10/10, 3/6 |
| 404 | ignores threads, 1 order | 1 (0.3) | 12 | 4 / 6 / 2 | 79% | 37% | 9 (6) | 83 | missed, 0/10, 3/6 |
| 505 | offline 40h + 48h, via MCP | 10 (2.5) | 7 | 1 / 6 / 0 | 58% | 10% | 11 (6) | 100 | missed, 0/10, 3/6 |

- Across all five: 84 surprising report lines; **21% traced to a player choice, 61% to world state only, 18% generic** ("ett tidigare möte eller ett tillfälle").
- Report repetition: 121 report lines but only **32 distinct after stripping names and numbers**; the top two are "NPC told NPC that NPC found # food at the crate" (13x) and "NPC stole # food because the cabin was unguarded" (12x).
- Thread outcomes: the thread schedule is the same in every run (Mira, Sten, Viktor, Mira on days 1-4) with identical text; accept/decline/ignore only change a line of text. Ignoring everything produced 3 raid events/day on days 2-4, exactly the same as declining everything.
- Wood hit the 30 cap on day 2 in every run and stayed there; walls went 0 to 2 at most and decayed back.
- Pathfinding side effect: Bosse spends 16-52% of ticks walking; detours added about 12-45% walking time versus the straight line (`playtest/baseline-straightline.txt`).

## Top 10 improvements (ranked by fun-impact / effort)

1. **Give Bosse a survival-sensible default routine.** When nothing is queued he only chops wood, then waits at the 30-wood cap. Evidence: food hit 0 by day 3 in the runs where the player never ordered fishing (101, 404) and stayed at 0 for 36-37% of ticks, hunger 100, hp down to 83; the greedy and social players who ordered fish never starved. The first thing a returning player sees must not be "I starved while you were away." Effort: low (extend `routine()`: fish if food < 3, store, repair walls, vary work).
2. **Make every order produce a clear, honest reply and effect.** 11 of 19 orders in the cautious run were no-ops or "I wait": "decline the offer" and "store items" became `wait`, and "never go out at night", "keep 3 food", "do not trust Viktor" produced an empty plan and the reply "Jag avstår tills vidare" (I'll hold off), so the player can't tell whether the rule stuck. The player can't tell whether the order worked. Reply with what the rule now means ("Okay, I'll stay inside at night") and add the missing phrases. "chop wood" also queues two chop steps and replies "I chop wood and chop wood". Effort: low (more with the LLM parser, which this run did not exercise).
3. **Make thread answers change something measurable.** Today accept/decline/ignore are flavor text and ignoring costs nothing visible (3 raid events/day either way). Give each choice a concrete stat or relationship consequence that shows up two days later and in the report. This is the core hook. Effort: medium.
4. **Vary the world per seed.** Across five seeds only Grim's raid nights differ; NPC schedules, thread order, Mira's "found 3 food at the crate", and prices are identical. Randomise NPC schedules, traits and thread order from the seed so day 2 differs between players. Effort: medium.
5. **De-duplicate and rank report lines.** 32 distinct lines out of 121, and low-value gossip ("told X that Y found 3 food") fills the four-line cap. Show a line only if it changed a relationship, resource or open thread, and fold repeats ("Mira stole again, third time"). Effort: low.
6. **Make causes name the player's decision.** Only 21% of surprising lines trace to a player action; most say "because the cabin was unguarded". Carry the order id or choice into the cause and say it ("...because I wasn't ordered to guard last night; you sent me to the lake"). Effort: medium.
7. **Telegraph the caravan.** Three of five runs missed it with 0/10 food, and nothing in the reports said how far off they were. Add a progress line in every report ("4/10 food, 1.5 days left") and graded rewards (partial already exists but is rare: 1 of 5). Effort: low.
8. **Stop the temperament from punishing caution.** "Stubborn" fired on 9 of 19 cautious orders, and 3 of 4 "guard tonight" orders were refused ("afraid of Grim: say it again"). The cautious player lost an item in 6 of 11 raids; the greedy one in 0 of 8, because Sten defended. Show the refusal reason up front, let a repeated or reasoned order succeed, and make the quirks learnable. Effort: low-medium.
9. **Escalate the threat instead of repeating it.** Raid-kind events run 2-3 per day, every day, at the same hour, whatever the player did. Give one threat that grows (more raiders, winter) and a visible countdown. Effort: medium.
10. **Write a real away report.** After 40 hours away the report was 4 lines for 583 events. Rank by importance, add a one-line "day summary" per day away, and replay the two or three key moments on the map. Effort: medium.

Not on the list but worth noting: wood is useless once capped (a sink such as fuel or trade is needed), and thread expiry (24 h) is shorter than a normal offline stretch (40 h in seed 505).

## Three bold ideas (only possible with an LLM)

1. **NPCs that remember you in words.** Each NPC keeps a short ledger of what it knows ("Bosse haggled me down on Tuesday; he helped Sten with the roof"), and the LLM writes their offers and replies from it. Gossip becomes real: Mira tells Grim *what you said*, not a number. Risk: cost and drift; keep the ledger to about 10 facts per NPC and let rules decide outcomes, with the LLM only choosing wording and which fact to bring up.
2. **Bosse writes a diary and argues with you.** The away report becomes his nightly diary entry in his own voice, shaped by his temperament ("You told me not to trust Viktor. I traded with him anyway because I was hungry. Your fault, a little."). Players can reply in the margin, and the reply becomes a rule. This turns the report from a log into the reason to come back, and fixes #2 and #6 together.
3. **Rumours between players' worlds.** Each world publishes anonymised rumours about its Bosse ("a man at a lake who never pays first"). Other players' NPCs repeat them and the caravan carries them, so the world reacts to another player's reputation without any real-time PvP, servers or cheating. Risk: moderation of LLM text, so use only rule-generated facts that the LLM paraphrases.
