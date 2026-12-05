# Fix-pass playtests

## LLM enabled

# Playtest

Order: gather wood and build a wall, but don't trust the guy by the lake
Plan (llm): [{"type":"chop_wood"},{"type":"build_wall"}]; rules: {"avoid":[],"trust":{"viktor":"low"}}; Order queued.

Order: go fish at the lake and trade fish for stone with Viktor
Plan (llm): [{"type":"walk_to","region":"lake"},{"type":"fish"},{"type":"trade_with","npc":"Viktor","give":"fish","want":"stone"}]; rules: {"avoid":[],"trust":{}}; Order queued.

Order: guard the cabin tonight
Plan (llm): [{"type":"guard_cabin","ticks":60,"tonight":true}]; rules: {"avoid":[],"trust":{}}; Order queued.

Simulated through Day 4 03:00; away for 10 hours from Day 3 17:00.

## Key events
- Day 1 10:00: Bosse built wall (level 1)
- Day 1 19:20: Bosse traded with Viktor
- Day 1 21:50: Grim raided the cabin and stole supplies
- Day 3 21:20: Grim raided the cabin and stole supplies

## Away report
I kept busy while you were away, boss. Grim raided the cabin and stole supplies. I also made a journey 14 times, chopped wood 12 times.

Bosse: 

## LLM disabled

# Playtest

Order: gather wood and build a wall, but don't trust the guy by the lake
Plan (fallback): [{"type":"chop_wood"},{"type":"chop_wood"},{"type":"build_wall"}]; rules: {"avoid":[],"trust":{"viktor":"low"}}; Order queued.

Order: go fish at the lake and trade fish for stone with Viktor
Plan (fallback): [{"type":"fish"},{"type":"fish"},{"type":"trade_with","npc":"Viktor","give":"fish","want":"stone"}]; rules: {"avoid":[],"trust":{}}; Order queued.

Order: guard the cabin tonight
Plan (fallback): [{"type":"guard_cabin","ticks":60,"tonight":true}]; rules: {"avoid":[],"trust":{}}; Order queued.

Simulated through Day 4 03:00; away for 10 hours from Day 3 17:00.

## Key events
- Day 1 10:20: Bosse built wall (level 1)
- Day 1 20:00: Bosse traded with Viktor
- Day 1 21:50: Grim raided the cabin and stole supplies
- Day 3 21:20: Grim raided the cabin and stole supplies

## Away report
I kept busy while you were away, boss. Grim raided the cabin and stole supplies. I also made a journey 13 times, chopped wood 13 times.

Bosse: 

The old call log did not record validation failures, so the exact previous fallback reason cannot be recovered. Guard plans now normalize tonight to 60 ticks before validation; future fallback reasons are logged without prompts or credentials. The latest report call used 86 input tokens.

Screenshots use a separate deterministic seed 11: the midday view and the later guarded raid are snapshots from the same simulation; the report covers the interval between them. The screenshots were inspected.
