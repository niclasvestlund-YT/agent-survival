# Night plan and threat: before / after

Reviewer finding: "Guard north, flee if 3+" gave the same report 11 nights running; Bosse fled early out of fear, got robbed, never guarded once, yet the report said "Your plan held".

Method: `scripts/nightplan-eval.js` logic, 5 seeds x 11 nights, one standing plan `guard north side, flee if Grim brings 3+`, no other orders (the player is away). Measured from the morning verdict events. Raw JSON below.

| Measure | Before (commit 8608a3a) | After |
|---|---|---|
| Verdicts "held" / "partly" / "broke" | 32 / 0 / 13 (10 nights without any verdict) | 5 / 26 / 14 (the 10 nights without verdict are nights 10 and 11 in all 5 seeds: an idle Bosse now starves to death by day 10, see the first-night note) |
| Nights a fled-from raid was reported as "Your plan held" | all of them (29) | 0 (reported "partly held", or "broke" when Bosse ran from fewer raiders than the rule says) |
| Share of the night Bosse stood on his post | 59% | 87% |
| Distinct (side, size, outcome) raid combos per 11 nights | 7.2 | 8.0, and sizes now climb 1 to 5 while sides rotate away from his post |
| Longest run of identical verdict text (digits ignored) | 6 | 4, and the verdict now names the side, count, cause and the streak ("3 nights in a row of running; Grim has noticed...") |

Before: `{"held":32,"partly":0,"broke":13,"none":10,"nights":55,"longestIdenticalVerdictRun":6,"raids":46,"fledNights":29,"avgDistinctRaidsPer11Nights":7.2,"avgOnPost":0.59}`

After: `{"held":5,"partly":26,"broke":14,"none":10,"nights":55,"longestIdenticalVerdictRun":4,"raids":50,"fledNights":29,"avgDistinctRaidsPer11Nights":8,"avgOnPost":0.87}`

What changed
- **Honest grading** (`writeVerdict`): held = the plan was carried out and the raid turned back (or nothing came and he kept his post 60%+ of the night); partly = carried out but the stores paid (fled as ordered, or kept the post only 30 to 60%); broke = wrong side, outnumbered, unguarded, or Bosse ran from fewer raiders than the rule says because he is afraid of Grim.
- **Bosse really guards**: the bug was that a routine `wait` (the idle action once he holds 10 wood) was exempt from the dusk override, so he waited in the forest all night. An idle wait is now replaced by the guard duty.
- **Escalating, adaptive threat** (`src/threat.js`): Grim's level grows when he wins (+0.7), when turned away (+0.4) and on quiet nights (+0.2). He avoids the side Bosse stood on, goes back to a side that worked, tries a new side after being turned back, prefers sides with no wall or trap, and brings exactly the number that makes Bosse run once Bosse has fled. The tracks forecast says why ("Grim saw where Bosse stood and avoids the north side").
- Tests: `test/threat.test.js` (variety, post avoidance, honest grades, real guarding).
