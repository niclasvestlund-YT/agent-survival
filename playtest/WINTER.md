# Winter: before / after

Reviewer finding: winter was harmless. "Fish once a day plus the first dilemma option" survived with 176 points and zero walls.

Method: `node scripts/winter-eval.js`, 8 seeds, played to day 16, three player styles. "none" = no orders at all (the away player). "fish-daily" = one fish order a day. "diligent" = fish, chop, mine and build walls daily. The default routine (engine-fixes) already fishes when food is low and repairs walls, which is why even "none" is not helpless.

| Player | Before (4 nights, flat needs) | After |
|---|---|---|
| none | not measured (idle Bosse starved to death by day 10 under the old routine) | survived 3/8, avg score of survivors 124, avg hurt nights 1.5, deaths on days 14,14,14,14,14 |
| fish-daily | survived, 175 to 185 points, 40 hp at worst, zero walls | survived 7/8, avg score of survivors 171, avg hurt nights 1.9, deaths on days 14 |
| diligent | survived, about 185 to 209 points | survived 8/8, avg score of survivors 174, avg hurt nights 1.5, deaths on days - |

What changed (`src/winter.js`)
- Five cold nights, and the cold deepens: night n burns 10+4n wood and 3+n food and needs wall level 1+n (capped at 5). Missing wood costs 9 hp each, missing food 6, each missing wall level 20, and a weakened Bosse (under 50 hp) takes 1.5x (frostbite).
- The lake is iced over (fishing succeeds 40% of the time and yields 3, not 5) and the axe is slow (half yield), so stores must be built before the frost. Fields freeze.
- Grim is bolder in winter (+1 raider).
- The score rewards preparation: survived 60, plus half of health, 10 per unhurt night, food, firewood, walls, fields, allies, skills, caravan.
- Honest limit: with the improved default routine, a no-orders Bosse survives 3 of 8 seasons and dies on the last night (day 14) in the rest; one fish order a day gets 7 of 8 through, a diligent player 8 of 8. The spread between styles is real but modest: scripted orders add about 50 points, not more survival, which still needs tuning.
