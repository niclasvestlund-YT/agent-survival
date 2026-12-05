# Similar games research for Agent Survival

**Date:** 5 December 2026 (Europe/Stockholm)  
**Status:** design research, not a commitment list. Another worker owns git in this repo; this file was left uncommitted.  
**Language:** English (player-facing game is English-only).

This note looks at games like Agent Survival and asks what players actually love, what they quit over, and where a unique angle still exists. It also covers Niclas's skill-teaching idea, a bring-your-own-agent MCP layer, what people on X say about pixel style, and a concrete answer to "what is the player ultimately trying to do?"

No quotes, review counts, or scores were invented. Every claim that is not plain design inference has a URL. Where a number could not be verified from a primary page in this pass, it is omitted.

## How this was researched

- **Steam user reviews.** The public JSON endpoint `https://store.steampowered.com/appreviews/<appid>?json=1&filter=all&language=english&num_per_page=50` returned **HTTP 302** to the store homepage from this research host, so official review totals could not be pulled that way. Instead, top-rated English user reviews were read from official Steam Community review hubs and individual `/recommended/` pages on 5 Dec 2026. The Suck Up! store page itself was fetched successfully and is cited for its score. Other scores are cited only when they appeared on a Steam store page or a clearly named aggregator.
- **X (Twitter).** Public posts were searched with the X `search_posts_all` tool (full archive, English, `-is:retweet`, relevancy). Queries included AI NPC / LLM games, MCP + agents playing games, Suck Up / Vaudeville / AI Dungeon complaints, RimWorld, and pixel art / game feel / readability. Posts are cited by `https://x.com/<user>/status/<id>`. Promotional or copy-paste posts are marked as such and not treated as organic player evidence.
- **Press, wikis, Reddit, and design writing** via ordinary web search and page fetches. Exa search was attempted to save usage; the API returned `TEAM_BLOCKED`, so it was not used.
- **Not used:** Codex or Claude CLIs.

---

## 1. Comparables

About sixteen titles are covered in full, plus a short cluster of programming/automation games in section 6. For each: core loop, why people come back, praise, complaints, and one thing to steal.

### 1.1 Idle, async, and "away" games

#### Melvor Idle

- **Core loop:** Queue a skill (mining, combat, crafting, and so on). It runs while you are in another window or away. Come back, bank the loot, queue the next grind. It is openly "RuneScape without the walking."
- **Retention hook:** Progress continues without you. The "just one more level" bar, and the fantasy of improving a character you barely have to sit with.
- **Praise:** Players describe it as the idle RuneScape itch. One top-rated review: "It's like RuneScape except you don't have to play it, so essentially the ideal RuneScape experience." ([Steam review](https://steamcommunity.com/id/ancientpower/recommended/1267910/)) Another: "Melvor is all the RuneScape without the RuneScape." ([Steam review](https://steamcommunity.com/profiles/76561198042550661/recommended/1267910/)) A longer review compares idle games to ant farms: give them food now and then and watch them grow, unlike real ant farms that demand ever more space. ([Steam review](https://steamcommunity.com/id/ultimateicing/recommended/1267910/))
- **Complaints:** Always-online for a single-player idle game ("can't recommend it because you can't play the singleplayer idle game unless their game server is online which is stupid," [Steam review](https://steamcommunity.com/id/wootishomg/recommended/1267910/)). Other recurring complaints in the wider review set include a rough UI, very slow late-game pace, paid DLC after a long grind, and unlucky drop dry spells with no bad-luck protection ([example](https://steamcommunity.com/profiles/76561198070315772/recommended/1267910/), [example](https://steamcommunity.com/id/tukkek/recommended/1267910/)).
- **Steal:** Offline (or at least trustworthy away) progress that is visible in one glance when you return. Never lock a single-player loop behind a live server if you can avoid it.

#### Nukezone (and the Travian / OGame family)

Nukezone is a direct reference point for Niclas: a text-first, real-time-but-async browser wargame. Rounds last a couple of months, then everyone starts over. You spend "turns" that refill on a timer (Wikipedia describes one turn every 20 minutes, banked up to a cap) on buildings, research, and attacks. Clans compete on points and net worth. A built-in forum was part of the product. ([Swedish Wikipedia](https://sv.wikipedia.org/wiki/Nukezone), [English 2006 mirror of the old article](http://wikipedia2006.classicistranieri.com/en/n/u/k/NukeZone_5dd9.html), [Sensagent summary](https://dictionary.sensagent.com/NukeZone/en-en/))

A later community/app revival still treats **seasons as the container**: a Hall of Fame "preserves the top players and clans from every completed season," and "Medals earned carry over as bonus skill points into the next season." ([App Store version notes](https://apps.apple.com/pl/app/nukezone/id1052423893)) Historical criticism included fading moderator interest and later gameplay expansions that older players felt broke the earlier simplicity. ([2006 wiki criticism section](http://wikipedia2006.classicistranieri.com/en/n/u/k/NukeZone_5dd9.html))

Travian, the better-documented cousin, shows the dark side of the same pace. Alec Meer, after two months: he always knew why he would eventually stop, and then he did. ([Rock Paper Shotgun](https://www.rockpapershotgun.com/writing-to-reach-you-two-months-with-travian)) A complaints-board report describes four months of building a capital, then watching it destroyed in days by "24/7 multiply attacks" and a "travian farm bot." ([Complaints Board](https://www.complaintsboard.com/travian-on-line-browser-game-c180786)) Reddit players still warn that top spots are filled with "tryhards" and bots. ([r/travian](https://www.reddit.com/r/travian/comments/1konvtj/will_i_enjoy_this_game/))

- **Steal:** Fixed-length seasons with a public ending, medals that carry a *little* (not everything) into the next round, and a cap on how much you can bank so whales cannot play 24 hours a day. Do **not** steal always-on unstoppable farming of people who went to work.

#### Fallout Shelter

- **Core loop:** Build a vault, assign dwellers, send explorers out, defend incidents, open lunchboxes.
- **Retention hook:** Short check-ins. A vault is waiting when you open the phone. Early building and incidents feel busy and warm.
- **Praise:** "Excellent and addictive game and great time killer!" ([Steam review](https://steamcommunity.com/id/zherne/recommended/588430/)) "A nice little build-a-vault-game, great for spending a little time." ([Steam review](https://steamcommunity.com/profiles/76561198092280721/recommended/588430/)) Reddit players who never spent money describe popping in "once every 2–3 days for 20 minutes" after the vault is efficient. ([r/Fallout](https://www.reddit.com/r/Fallout/comments/17j4kbv/hows_everyone_feeling_about_fallout_shelter/))
- **Complaints:** The same Steam reviews, and the Reddit thread, converge on a hard ceiling: "It also gets boring fast once you have have and stockpiled most of the legendary endgame weapons." ([Steam review](https://steamcommunity.com/id/supermenschen/recommended/588430/)) "After 20 hours the game starts to bore… after you’ve done a few quests, there’s really nothing more to see here." ([Steam review](https://steamcommunity.com/profiles/76561198092280721/recommended/588430/)) "Once you set up an efficient system… there isn’t anything left to do so I forget about it." ([r/Fallout](https://www.reddit.com/r/Fallout/comments/17j4kbv/hows_everyone_feeling_about_fallout_shelter/)) Microtransactions, long artificial waits, and "the game is set up to DESTROY all your hard work" appear in older Metacritic user reviews. ([Metacritic Xbox One user reviews](https://www.metacritic.com/game/fallout-shelter/user-reviews/?platform=xbox-one&dist=neutral))
- **Steal:** A cozy camp you can tend in a short sitting. Do **not** let the mid-game become "wait, or pay." Do **not** leave a maxed camp with nothing to do; end the season instead.

#### Neko Atsume

- **Core loop:** Put out food and toys. Leave. Come back to see which cats arrived, photograph them, spend fish on new toys.
- **Retention hook:** Curiosity about *who showed up*, not a fail state. Polygon: "the real reward is loading up the game to see which cat decided to pay you a visit." And, critically, absence is not punishment: "if you forget to open the game for days or weeks at a time, there's no reason to feel guilty… You can't let down your cats in Neko Atsume; you can only make them happier." That is how it differs from Nintendogs, "a game I dreaded returning to after even two days away." ([Polygon](https://www.polygon.com/2016/1/22/10800378/neko-atsume-review-life-changing/))
- **Praise:** Care without cruelty; playable in scraps of time; generous about money and about absence.
- **Complaints / limit:** There is no ending and no real failure, so it can fade when life gets busy (the same Polygon essay eventually "broke up" with the app, amicably). Some coverage notes you can go to an empty yard, which is annoying but not tragic. ([Daily Cal archives, cited in search](http://dailycal.local/2016/02/19/on-quitting-mobile-phone-addictions/) — treat lightly; also [Vox](https://www.vox.com/2015/6/12/8764139/japanese-cat-game-neko-atsume), [NYT Magazine](https://www.nytimes.com/2016/02/18/magazine/why-am-i-obsessed-with-a-cellphone-game-about-collecting-cats.html))
- **Steal:** Coming back should feel like opening a gift, not like feeding a guilt pet. Missed check-ins can cost *opportunity* (a thread expired, a deal was missed) without starving Bosse for being away.

#### A Dark Room

- **Core loop:** A fire, a room, a few verbs. Then a village, then a world, then a reveal. Incremental numbers turn into a short story.
- **Retention hook:** "What is outside the room?" Mystery plus a rising set of verbs. The itch.io page quotes the New York Times: "A quiet, minimalist production that says more by saying less." ([itch.io](https://amirrajan.itch.io/a-dark-room)) Steam positions it as a "Critically acclaimed, minimalist text-based rpg. Come light the fire." The Steam store listing, when last checked in search on 5 Dec 2026, showed Very Positive (56) — 91% of 56 reviews — for app 2460660; treat that as a small sample. ([Steam store](https://store.steampowered.com/app/2460660/A_Dark_Room))
- **Praise:** Immersion from almost no art. One Community review: "One of the most immersive and narrative rich experiences I've ever had… Wish I could have gone in blind again." ([Steam Community reviews](https://steamcommunity.com/app/2460660/reviews?browsefilter=toprated))
- **Complaints / limit:** It is a short, mostly once-through mystery (a Melvor reviewer noted "A Dark Room, while quite good, is over in a week"). Replay is weaker once you know the reveal.
- **Steal:** Start tiny. Reveal verbs and map only as the player earns them. Keep a secret that is *in the world*, not in the chatbot.

### 1.2 Colony and character sims

#### RimWorld

- **Core loop:** Direct a handful of crash-landed survivors. The "AI storyteller" deals events (raids, traders, weather) while you build, farm, and manage moods. Official pitch: "RimWorld is a story generator… Every thunderstorm, pirate raid, and traveling salesman is a card dealt into your story by the AI storyteller." ([Steam store](https://store.steampowered.com/app/294100/RimWorld/)) The same page listed the game as Overwhelmingly Positive in English reviews when searched on 5 Dec 2026.
- **Retention hook:** Stories you want to retell, plus "one more year before winter." A long X post from a high-hours player: "The strange part is that I could not tell you the plot. There is not one… Just a map, a winter on the way, and a list of things your people will die without… Randy is the reason people stay. I am convinced of it." Because what the random storyteller produces "is not difficulty, it is absurdity, and absurdity is far more memorable than a boss fight… Fifty hours of careful work, undone by a rodent with a grudge. Nobody wrote that." ([@zekiecho](https://x.com/zekiecho/status/2101457813352706241))
- **Praise (Steam, top-rated):** Reviews are often stories, not feature lists. "My entire colony was saved by a tortoise." ([Steam review](https://steamcommunity.com/profiles/76561198211122123/recommended/294100/)) A legless raccoon named Willy "wriggled on his belly" and saved the player, then received wooden peg legs. ([Steam review](https://steamcommunity.com/profiles/76561197964234833/recommended/294100/)) A couple with "all 1,176 hours in this game together." ([Steam review](https://steamcommunity.com/profiles/76561197985188017/recommended/294100/)) A Turkish review compilation of Steam feedback likewise puts emergent colonist stories at the top of praise, and expensive DLC at the top of complaints. ([gamer.com.tr compilation](https://www.gamer.com.tr/derleme/rimworld-inceleme-derlemesi))
- **Complaints:** Paid expansions that lock features some players see as basic; a minority find the generated stories eventually rhyme. (Same compilation.)
- **Steal:** A storyteller that deals *traceable* events ("a raid, because Grim's grudge reached X"). Make stories shareable. Let winter be a clock the player can feel.

#### Dwarf Fortress

- **Core loop:** Embark, dig, fail in a new way. "Losing is fun" is the official ethos.
- **Retention hook:** Fortress legends, and the next attempt after a hilarious collapse.
- **Praise:** PC Gamer: "Dwarf Fortress is a wonder of procedural worldbuilding. It's a storytelling toolbox calling itself a game." ([PC Gamer review](https://www.pcgamer.com/dwarf-fortress-review/)) Player summaries repeatedly cite emergent stories and unmatched simulation depth (see e.g. [VaporLens theme summary](https://vaporlens.app/app/975370/dwarf_fortress) — themes only, not treated as official scores).
- **Complaints:** Confusing UI, a steep learning curve, long-lived bugs. New players bounce before the stories start.
- **Steal:** Death should produce a legend, not a shrug. Do **not** steal the onboarding wall.

### 1.3 Survival and tension

#### Don't Starve

- **Core loop:** Explore a generated world, eat, stay sane, make fire, unlock characters by dying and learning.
- **Retention hook:** "Can I last longer this time?" plus a world full of secrets.
- **Praise:** "Every single time you start a new game file, it's an entirely random generated world… You can play this game for weeks and still not discover all its secrets." ([Steam review](https://steamcommunity.com/id/ZontarZon/recommended/219740/)) "Don't Starve can be brutal, so you should expect to die, but just making good progress is rewarding in itself." ([Steam review](https://steamcommunity.com/id/dognotunderstand/recommended/219740/))
- **Complaints:** Permadeath after a long base can feel like wasted time (a "Not recommended" review in an earlier search snippet cited exactly that; not requoted here because the full text was not re-fetched in this pass). The first nights are harsh for new players.
- **Steal:** A clear, frightening clock (night, hunger, winter) and death that teaches. Soften "twenty-hour run deleted with no legacy" by carrying a skill, a scar, or a eulogy forward.

#### Project Zomboid

- **Core loop:** This is how you died. Build a base, manage boredom, panic, fatigue, and one mistake. Official tone is permadeath with no main quest patting you on the back.
- **Retention hook:** The next run, and the story of the last one. A top-rated review is a comic of repeated deaths that ends in a two-month life, a Louisville raid, a bite, and: "Lost all my progress, my gear, my skills, everything is gone... 10/10 would do again." ([Steam review](https://steamcommunity.com/id/SynthAvali/recommended/108600/)) Another: two months of survival, then a mall door, a panic sprint into a kitchen, and the same "10/10 would do again." ([Steam review](https://steamcommunity.com/profiles/76561198126766799/recommended/108600/))
- **Praise:** The game "tempts you into mistakes." Death is earned and retellable.
- **Complaints:** Updates breaking saves and mods appear in community discussions. ([Steam discussion](https://steamcommunity.com/app/108600/discussions/0/564800414277663450/))
- **Steal:** Death as a story you are proud to tell, plus a world that punishes greed ("one more room") rather than random cheap shots.

#### Rust

- **Core loop:** Wipe, build, farm, raid and be raided. Social emergence with real loss.
- **Retention hook:** The next wipe; the fear of losing a base; the thrill of a raid.
- **Praise / complaint, often in the same breath:** A Steam review called it "like an abusive relationship for a masochist its really bad and toxic but you still love it." ([Steam Community reviews, widely quoted](https://steamcommunity.com/app/252490/reviews?l=english&browsefilter=trendmonth)) Another (Russian, translated in the page text): you cannot step away from the PC — eat, raid; blink, raid. ([Steam reviews](https://steamcommunity.com/app/252490/reviews/?l=english&filterLanguage=russian&p=1&browsefilter=trendyear)) A 2026 review after a claimed 1,194 hours still calls raiding something "you'll love to hate." ([igamemag](https://igamemag.com/rust-review/)) Negative reviews in 2026 describe zergs and "offline-raid casuals and solos while they are at work." ([Steam negative / trendyear](https://steamcommunity.com/app/252490/negativereviews/?l=english&p=1&browsefilter=trendyear))
- **Steal:** Real loss, and the feeling that your walls *matter*. Do **not** steal "you went to work, so you lose everything," at least not without a planned defence or a raid window the player chose.

#### This War of Mine

- **Core loop:** Survive a siege day/night. Send someone out to scavenge; live with what they did.
- **Retention hook:** Moral residue. You remember the old couple. You open the game to try to live with yourself, or you cannot and that is also a review.
- **Praise:** A top-rated review describes killing "bandits," then a woman running to a corpse, crying, calling the player a murderer. ([Steam review](https://steamcommunity.com/profiles/76561197993844742/recommended/282070/)) An Iraq veteran: "an act of unimaginable violence may let you live another day, but it can also break your heart and soul." ([Steam review](https://steamcommunity.com/id/erikmcketten/recommended/282070/)) A Balkan war refugee: "uncanny early-childhood simulator… never heavy or hamfisted." ([Steam review](https://steamcommunity.com/id/unicornsteak/recommended/282070/)) Another player still has "that particular moment in mind" after killing a pensioner for food. ([Steam review](https://steamcommunity.com/profiles/76561198094505673/recommended/282070/)) A frequently cited short review (from an earlier Community page search): "I murdered a family that was defenseless. I quit the game, looked at myself in a mirror. Cried, hugged my kids. Never opened the game again. 10/10." ([Steam Community English reviews](https://steamcommunity.com/app/282070/reviews/?l=english&browsefilter=trendyear&p=1))
- **Complaints:** It is heavy; some play once and stop. That is partly the point.
- **Steal:** Choices that leave a stain, and NPCs who react like people. Our deals with Viktor, Mira, and Grim should be able to feel like that, in a lighter key.

### 1.4 LLM and AI-native games

#### AI Dungeon

- **Core loop:** Type anything; a model continues the story.
- **Retention hook:** Unlimited "what if." Low barrier.
- **Praise:** Easy to start; "AI does great roleplay." A year-long user still rated the experience highly while asking for better scenario discovery. ([r/AIDungeon](https://reddit.com/r/AIDungeon/comments/1yaissz/ai_dungeon_my_thoughts_after_about_a_year_of/)) Latitude's CEO, on a podcast, is quoted: "You're not just playing a game. You're building a story, and when loss happens, it becomes meaningful." He also admits variation is a problem: "If every dwarf you meet is a gruff miner whose clan got eaten by goblins, it gets a little old." ([ODSC / @sheamusmcgov](https://x.com/sheamusmcgov/status/1947447249866211461))
- **Complaints (consistent, years-long):** Memory collapse and repetition ("the AI now… rotates through the same story line," [r/AIDungeon](https://www.reddit.com/r/AIDungeon/comments/1pfvfdr/the_ai_memory_system_has_gone_terribly_bad)); "that's why i stopped using ai dungeon it's repetitive and boring" ([@parsee_real](https://x.com/parsee_real/status/1670140305855660035)); subscription cost and tiny context at high prices ([review of tiers](https://www.roborhythms.com/ai-dungeon-review/), plus community complaints about high-end "shadow" tiers); moderation and data-default controversies; no hardcoded stakes. On X, a designer who built a DnD game with **rules in code** and Claude for talk and parsing: "I could never find real enjoyment in purely text-generated exploration AI games. The fundamental reason is the lack of a hardcoded numerical system. Without it, everything the AI generates feels like nonsense." ([@AikoDai_](https://x.com/AikoDai_/status/2047284732849987726)) Another 2024 reply: "You have to build a scaffold and limit the AI within that structure so it doesn't wild out like AI Dungeon." ([@SolomonWycliffe](https://x.com/SolomonWycliffe/status/1819079417567891522)) A later UX write-up of a 53-game survey puts AI Dungeon in an "AI-boundary" quadrant: "central model, no ludic structure." "Generation is cheap; playability must be engineered." ([@uxtigersdotcom](https://x.com/uxtigersdotcom/status/2104113299692441744), with a link to [UX Tigers](https://www.uxtigers.com/post/ux-roundup-20260724)) A frequently cited failure mode: "You spend an entire D&D session slaying a dark wizard, and three sessions later, the AI Dungeon Master brings him back to life because it forgot he died." ([@WalrusProtocol](https://x.com/WalrusProtocol/status/2102052257999319415))
- **Steal:** Freedom of language. Do **not** let the model own the world state. Our existing rule — rules in code, LLM parses and narrates — is the correct lesson, and it is independently what the better AI-game voices on X are saying.

#### Suck Up!

- **Core loop:** Talk (often with your voice) to LLM NPCs and trick them into letting a vampire in.
- **Retention hook:** "I can't believe it let me say that." Comedy clips for streamers.
- **Official score:** Steam store page fetched 5 Dec 2026: **Mixed (234) — 62% of the 234 user reviews are positive.** The page states it "Connects to 3rd-Party Service for AI Content Generation: ChatGPT from OpenAI." ([Steam store](https://store.steampowered.com/app/2726370/Suck_Up/))
- **Praise, including on X:** "There is Suck Up! which is i think the best use of AI NPC dialogue just because you can say anything and then break the AI by roleplaying." ([@FrootzKat](https://x.com/FrootzKat/status/1770345927070437813)) "Ai Dungeon and Suck Up are great examples of Ai use in a game." ([@HappyWulf](https://x.com/HappyWulf/status/1748366186352713956)) Even some negative Steam reviews admit the premise is fun: "Don't get me wrong, I have a lot of fun in it." ([Steam review](https://steamcommunity.com/id/Rustyknight_S27/recommended/2726370/))
- **Complaints (Steam, top-rated at the time of fetch):** Abandoned / not updated; bugs; "servers are down"; conversations that will not fail and loop for 12–20 minutes; "AI got stupider"; "The Creativity of the AI? None… for the first 2 minutes." ([reviews](https://steamcommunity.com/profiles/76561198340435766/recommended/2726370/), [2](https://steamcommunity.com/id/Rustyknight_S27/recommended/2726370/), [3](https://steamcommunity.com/profiles/76561198006803772/recommended/2726370/), [4](https://steamcommunity.com/profiles/76561199889382827/recommended/2726370/), [5](https://steamcommunity.com/profiles/76561198757518092/recommended/2726370/)) This is the "no stakes + live model cost + live model outage" trap in one product.
- **Steal:** Talking your way in should be a real action with a real fail (door slam, Grim walks off, deal refused). If conversation cannot fail, it is not play.

#### Vaudeville

- **Core loop:** Interview AI NPCs in a murder mystery. Started as an Inworld AI prototype; the developer later rebuilt the local model and claimed characters "no longer invent people, places or evidence." ([Steam news, Vaudeville 2.0](https://store.steampowered.com/news/app/2240920/view/681890308606132989)) App ID 2240920.
- **Retention hook:** Talk however you want; maybe stumble on the killer.
- **Reception:** The developer's own postmortem: "User reception has been very polarised… negative reviews regarding the limitations of the AI… Steam ratings… evenly split between enthusiasts and haters." Sales "around 7,500" at the time of that article. ([Game Developer](https://www.gamedeveloper.com/design/vaudeville-pre-mortem)) Steambase, last updated 26 Nov 2026 in the page text, listed a Mixed rating from 338 reviews (170 positive, 168 negative). ([Steambase](https://steambase.io/games/vaudeville/reviews)) Treat Steambase as a secondary aggregator.
- **Praise:** A thoughtful recommended review calls it a clever first step: clues live in NPC knowledge, "without letting any one NPC know who did it." Most of the reviewer's 22 hours were "spent screwing with the game." ([Steam review](https://steamcommunity.com/id/dewimorgan/recommended/2240920/))
- **Complaints:** "The characters will sometimes make up nonexistent places or names of people." "Cyclical conversations." Poor value at $20 in early access. ([Steam review](https://steamcommunity.com/id/ilikefish/recommended/2240920/), [another](https://steamcommunity.com/id/FinFangFoomBAF/recommended/2240920/)) A press review: "AI Gaslighting Simulator Is Fun" as a pro, and "AI Is More Artificial Than Intelligent… The Game Has No Direction" as cons. ([Game8](https://game8.co/articles/reviews/vaudeville-review)) The 2.0 patch notes exist *because* hallucination was a real player problem.
- **Steal:** Knowledge is partitioned (Viktor does not know what Grim knows). Hallucinated clues are a game-breaking bug, not flavour. Keep a visible objective so talk is not the whole game.

#### Generative Agents / Smallville / "AI Town"

Not a commercial game, but the research everyone cites. Stanford and Google ran 25 LLM agents in a Sims-like town; they formed memories, plans, and even coordinated a party. ([Ars Technica](https://arstechnica.com/information-technology/2023/04/surprising-things-happen-when-you-put-25-ai-agents-together-in-an-rpg-town/), [Business Insider](https://www.businessinsider.com/ai-avatars-let-loose-in-virtual-town-display-beginnings-agi-2023-4)) Coverage also notes the limits: agents are not a full game, and memory is heavily scaffolding. **Steal the feeling** that the town goes on without you. **Do not steal** unconstrained multi-agent chat as the ruleset.

### 1.5 Coach, don't control

#### Football Manager

- **Core loop:** You never kick the ball. You set tactics, pick the side, deal with the dressing room, and watch.
- **Retention hook:** "One more match" and attachment to players you developed. The series' long consistency is well documented; even weaker entries still review as generally good with critics. ([VideoGamer ranking](https://www.videogamer.com/features/every-football-manager-game-ranked-from-wunderkind-to-butterfinger/)) Players describe becoming "invested so easily" even on holiday. (YouTube/community discussion; treat as supporting colour.)
- **Complaints:** When the match engine or UI breaks the feeling of *your* team (the FM26 review-analysis cycle is a current example of "this no longer feels like Football Manager"). ([FM Scout analysis](https://www.fmscout.com/a-fm26-reviews-what-went-wrong.html))
- **Steal:** The pride of a plan you wrote, executed by someone else, including when they interpret it badly.

#### Darkest Dungeon

- **Core loop:** You pick the party and the route. Stress, affliction, and death are not fully under your thumb. "Remind yourself that overconfidence is a slow and insidious killer" is both flavour and a top-rated review. ([Steam review](https://steamcommunity.com/id/itsmenapsy/recommended/262060/), [another](https://steamcommunity.com/profiles/76561198053088585/recommended/262060/))
- **Retention hook:** The next expedition; a roster you care about; the Hamlet waiting at home.
- **Praise:** "60 hours into the game… Don't expect to always win, or that everyone will always survive." ([Steam review](https://steamcommunity.com/id/black_mouse/recommended/262060/)) "its like pokemon but instead of cute little monsters you collect mental disorders." ([Steam review](https://steamcommunity.com/id/Cybernide/recommended/262060/)) A highly helpful review defends RNG: people notice four crits against them and ignore four crits for them; the skill is "minimalizing the RNG" and knowing you can retreat. ([Steam review](https://steamcommunity.com/id/Aavri/recommended/262060/))
- **Complaints:** Feels unfair when you start; review-bombing over localisation in some periods; "oh no, RNG screws you over" is the default bad-faith take the last review is answering.
- **Steal:** Temperament and stress that *bend* orders. Allow retreat. Make "unfair" readable after the fact ("Bosse froze because his fear of Grim is 80, not because the model shrugged").

---

## 2. Patterns players love (adopt these)

These are the patterns that show up across genres, with sources above:

1. **A story you want to tell someone.** RimWorld reviews *are* stories. This War of Mine and Zomboid too. If the away report cannot be quoted in a group chat, it is not doing its job.
2. **The world moved while you were gone, and you are curious.** Neko Atsume, Melvor, Nukezone, Screeps (section 6). The hook is the return, not the idle animation.
3. **A being you care about, who can actually be lost.** But missed logins should not feel like animal cruelty (Neko vs Nintendogs). Loss should be a legend (Zomboid "10/10 would do again," planned eulogy).
4. **Skill is planning, not clicking faster.** Football Manager, Darkest Dungeon, Screeps, Nukezone turns. "A better plan means a better night" is the correct skill fantasy.
5. **Short sittings that still change the world.** Neko, Melvor, Fallout Shelter at its best, Nukezone turn spends. Two minutes or twenty should both count.
6. **A season with an ending.** Nukezone rounds, Hall of Fame, a little legacy. This also solves Fallout Shelter's "I maxed, so I left."
7. **Hard rules, soft narration.** Independently discovered by us and by players/designers of LLM games (Aiko, Solomon Wycliffe, Vaudeville's own 2.0 notes, the "rip-out test" survey).
8. **Stakes you can fail, with a because.** Suck Up reviews turn sour when the door will not slam. Darkest Dungeon works when you can retreat and still feel the cost. RimWorld events are deals from a named storyteller.
9. **Shareable artefacts.** Colony stories, eulogies, "Bosse paid Grim in fish." Make them one-tap to copy.
10. **Immediate feel when you *are* at the keyboard.** Juice, readable feedback, a build you place yourself (see sections 7 and 9). Watching a sim is not enough; Niclas already said you must be able to *do* things when you log in.

---

## 3. Pitfalls to avoid

**Idle and async**

- A camp that becomes a solved machine, then boredom (Fallout Shelter).
- Artificial waits and pay-to-skip (Fallout Shelter, many browser MMO cousins).
- 24/7 offence against people who have jobs (Rust offline raids, Travian farm bots, Screeps "alerts that your empire is being wiped out while you're at work").
- Always-online requirements for a game that is supposed to run while you are away (Melvor complaint).

**LLM and "AI games"**

- **Repetition and cliché.** AI Dungeon memory threads; Suck Up "constant feedback loop"; Walton's "every dwarf is a gruff miner."
- **No stakes.** Talk that cannot fail; worlds that can be wished into a win.
- **Hallucinated rules and evidence.** Vaudeville inventing people and places; a dead wizard who forgets he is dead; Bosse must never "find 10 food" the inventory does not have.
- **Cost, outages, and abandonment.** Suck Up Mixed score, "servers are down," "abandonware"; AI Dungeon subscription ladders; "you'll be sick of paying the monthly subscription" ([@stealcase](https://x.com/stealcase/status/1652653731949735939)).
- **Player as janitor of the model's memory.** The UX Tigers piece: "nobody wants to be demoted to janitor for an AI’s memory."

**Design generally**

- Choices that do not change the next day (already visible in our own playtests: offers that ignore the answer, cautious orders that no-op, repeated reports).
- Onboarding so hard the stories never start (Dwarf Fortress, Screeps).
- "Programming" that is actually a shallow puzzle with a tech skin (`while True: learn()`, section 6).
- Unreadable pixel fonts and style mismatch (section 7).

---

## 4. The goal

Niclas asked what the player is ultimately trying to do. "Stay alive" is too vague. "Talk to Bosse" is a toy. Comparables that retain people give a **container goal** with a visible clock, plus a **personal craft** that makes the next container easier.

### Four structures we could copy

**A. Survive the season / winter, then start again with a scar.**  
Nukezone rounds; RimWorld's "winter on the way"; Frostpunk and This War of Mine (a finite siege with a last week). Everyone shares the same sunset. You can fail, partially succeed, or triumph. A little honour carries over (Nukezone medals → next season skill points).

**B. Grow the camp into a settlement (an endless ladder).**  
Fallout Shelter, Travian net worth, Melvor 99s. This is easy to understand and easy to empty out. Use it only as a *means*, not as the end.

**C. Escape or reach a place.**  
A Dark Room's reveal; a caravan that must be met; Don't Starve adventure / a distant bunker. Excellent as a mid-season exam. Weak as the only endgame if the map is small and the destination is one date.

**D. Keep this one person alive, and if you cannot, leave a legacy.**  
Zomboid and Darkest Dungeon: the run *is* the life. The eulogy, the next survivor, the scar, the skill book Bosse left behind.

### Recommendation

**Use A as the container, C as a mid-season exam, D as the emotional stake, and B only as the work you do in a sitting.**

In one sentence: **each season, get Bosse and the camp through winter; the caravan is the midterm; what you built, the night plans you wrote, and the skills you taught him are how you do it; if you succeed, a small legacy goes into the next season; if Bosse dies, the game writes his eulogy and you start again with that inheritance, not from zero and not with everything.**

Why this fits "sit, build, train skills, come back":

- **When you sit down,** you have a clock (days until the caravan, days until winter) and a job (place walls, walk an expedition, teach or practise a skill, write tonight's plan). You are not only looking.
- **When you leave,** Bosse runs the plan with the skills he actually knows. The return is the report plus any thread that is about to expire.
- **Skills** are the long-term craft, like Football Manager development or Screeps code, but in plain words. They are why a second season is not a carbon copy.
- **Winter** gives the Fallout Shelter problem an ending. **Legacy** gives Zomboid/Darkest Dungeon death a reason to try again.

Do not hide this. The first screen of a new season should say it in one line.

---

## 5. Unique angles, ranked

The gap is not "another LLM you can chat with." That market is crowded and badly reviewed unless talk is strapped to a real game. The gap is also not "another async survival MMO." Travian and Rust already taught people to fear that.

Candidate hooks, "the only game where…":

1. **Recommended: the only survival game where you teach one stubborn companion reusable skills — in plain words or by showing him — and he uses them while you are away, under rules the model cannot break.**  
   This is Niclas's skill idea, fused with the coach fantasy (Football Manager / Darkest Dungeon), the away fantasy (Nukezone / Neko / Screeps), and our "rules in code" constraint. It is rare: no major title lets a non-programmer *teach* an AI person a skill that then runs offline with practice, temperament, and shareable skill files. See section 6 for why this is not just Screeps with a chatbot.

2. **The only game whose core reward is the away report and an expiring open thread, not the chat window.**  
   Still true and still important, but it is a *reward shape*, not a full fantasy. Keep it as the daily payoff of angle 1.

3. **The only game where your own agent (Claude, Codex, ChatGPT) is Bosse's advisor or scout, on the same order budget as you — never a second, stronger player.**  
   Strong for the MCP crowd, weaker as the public pitch. Make it a first-class mode of angle 1, not the poster.

4. **The only async shared world where survivors meet through rumours, deals, and planned raids, not "you were at work, so you lose the base."**  
   Right as a later season of the product, wrong as the first proof. Prove one-player care and return first (Niclas's own earlier instinct).

5. **The only survival game that will write a real eulogy and carry a skill or scar into the next winter.**  
   Beautiful, but it is the *ending* of angle 1, not the hook on the store page.

**Use angle 1 on the tin.** Lead with teaching Bosse. Keep the report as the daily gift. Ship MCP as the way power users (and Niclas's own tools) write skills and night plans. Promise the shared world only after one-player seasons work.

---

## 6. Teaching Bosse "skills" (Niclas's idea)

The idea: players teach Bosse skills the way people now teach AI agents skills — by doing, or in plain words. Skills have practice levels, can be authored by the player's own Claude/Codex via MCP, run autonomously while away, and can be shared.

### Does any game already do this?

Close cousins, not the same thing:

#### Screeps

The closest. You write JavaScript (or anything that compiles to WASM). Your creeps run **24/7 while you are offline**. "The main enjoyment is watching your code base grow and prosper… Your rooms can get destroyed but… Every new update you create for your empire is exciting." ([Steam Community reviews](https://steamcommunity.com/app/464350/reviews/?l=english&p=1&browsefilter=trendyear)) A 1,120-hour review: "incredibly fun and challenging… This game could be a lifelong hobby if you can get past the steep learning curve… It's far more rewarding when you see your units moving around and doing stuff, and you know it was your blood, sweat, and tears." ([Steam review, 15 May 2025](https://steamcommunity.com/app/464350/reviews?browsefilter=trendyear&l=english&p=1))

What players hate is also a warning for us: unfair PvP and open-source bots you did not write ([Dariush review](https://steamcommunity.com/profiles/76561198062702296/recommended/464350/)); subscription / CPU paywalls ("Requires monthly fees for unlimited gameplay," [baloothebear](https://steamcommunity.com/id/baloothebear/recommended/464350/)); being raided at work ("few things as annoying as getting game alerts telling you that your empire is being wiped out while you're at work," [top-rated reviews](https://steamcommunity.com/app/464350/reviews?browsefilter=toprated)); almost no combat sandbox; a bad built-in editor; later, a serious client security controversy. The idea is loved. The implementation often "took a fantastic and unique idea and managed to do pretty much everything wrong." (Dariush, same link.)

**Steal:** code (for us: a skill) that keeps running when you close the lid, and the pride of "I taught that." **Do not steal:** real programming as the only interface, pay-for-CPU, or un-simulatable combat.

#### Gladiabots

Visual AI programming, no text code. A reviewer loved "quickly drafting a concept and testing it in action, efficiently reusing chunks of your previous AIs," plus a sandbox where you import a lost match and figure out how to win next time. "Gladiabots let me enjoy coding again." ([Steam review](https://steamcommunity.com/id/cprn/recommended/871930))

**Steal:** a debugger that shows *which part of the skill is firing*; a practice arena; reusable chunks. Skills should be testable in a sandbox before they go live on Bosse's night.

#### Robot Odyssey and Colobot

Robot Odyssey (1984) is the ancestor: you teach robots by wiring logic. A Slate essay calls it "the hardest damn 'educational' game ever made" and "the game I love (and despise) the most," finished by the author 13 years later. People credit it with making them programmers. ([Slate](https://slate.com/technology/2014/01/robot-odyssey-the-hardest-computer-game-of-all-time.html)) **Steal the wonder, not the cruelty.** If a skill is too hard to author, ordinary players will never write one. Colobot is a similar "program the robots to finish the mission" lineage (educational, programming-first). It is a cousin, not a template for a survival game aimed at a wide audience.

#### while True: learn()

A caution. Many programming-game fans felt misled: "I love programming games. Sadly, this is not a programming game." ([Steam review, Chinese hub with English text](https://steamcommunity.com/app/619150/negativereviews?l=tchinese&browsefilter=toprated&p=1)) "The programming in this game is only present in its theme." Level design is often "sort these inputs into those outputs," with weak feedback. **Do not ship a 'skill' system that is only flavour text or a shallow puzzle with an AI skin.**

#### Factorio (briefly)

Not a teaching-a-person game, but the "factory that runs while you think" and **shareable blueprints** are the right social object. A skill should be as copyable as a blueprint: import, see what it does, tweak, credit the author.

#### LLM games

None of the LLM titles above let you *save a taught procedure* that then executes under game rules while you are away. They improvise each time, which is why they forget the wizard is dead. Agent "skills" in the Claude/Codex sense (a short markdown file with a name, when to use it, and steps) are a 2025–2026 idea that games have barely touched. That is the opening.

### Assessment: this is a strong unique-angle candidate

**Yes — this should be the unique angle (section 5, #1), not a side feature.** It gives the player a craft that matches how they already think about AI ("I taught my agent a skill"), it gives Bosse a way to improve that is not a hidden stat, and it gives MCP a natural job (author, test, share). It also gives the season goal something to grow besides piles of wood.

Design constraints, learned from the cousins:

- **Two ways to teach, neither of which is "open a JS editor."** (1) Plain words: "When you hear wolves at night, light the north fire and hide the food." (2) By doing: you walk an expedition or place a trap pattern, then say "remember this as 'lake route'." The LLM only *translates* the lesson into a structured skill; the skill then runs in code.
- **Practice levels.** A skill is untrusted until it has been practised in a sandbox or used successfully in the world. Unpractised skills can fail in character ("Bosse tried your wolf drill, fumbled the fire, and ran"). That is Darkest Dungeon, not a silent no-op.
- **Temperament still applies.** A greedy Bosse may skip a "share food with Mira" skill. The player should be able to see that in the report.
- **Shareable, but not pay-to-win and not a paste of a god-bot.** Like Gladiabots chunks or Factorio blueprints, with attribution. Shared skills still have to be practised on *your* Bosse. They cannot mint resources or bypass the rule engine. No second "CPU tier."
- **Sandbox first.** Screeps players begged for a way to test combat code. We should ship a practice yard on day one.
- **Visible debugging.** "Which skill fired, and why it failed" belongs in the away report.

---

## 7. Pixel style, juice, and readability (from X)

Niclas is not a pixel superfan. Graphics can change later. The question is when pixel *helps* this game and when it *hurts*.

**When it helps**

- **Readability and focus, if the silhouettes are clean.** A widely copy-pasted (so: weak as a unique source, strong as a cliché) prompt on X still states the actual craft rule: "chunky clean pixels, crisp edges, no anti-aliasing, and a highly readable silhouette… Prioritize charm, readability, nostalgia." A designer offering pixel work likewise leads with "clean detail, readability, and style consistency." ([@Tierra_GFXX](https://x.com/Tierra_GFXX/status/2066963422269538691)) Damian Ortiz argues that stripping detail "allows players to focus on essential elements like mechanics and strategy" and can add "nostalgic charm." ([@Damianslaw](https://x.com/Damianslaw/status/1780438253838942259))
- **Juice is cheap and visible at this scale.** Animator ansimuz literally sells "instant juice" packs as "vital game-feel effects" for 2D pixel action. ([@ansimuz](https://x.com/ansimuz/status/2099483939362537853)) Hits, pickups, and raids should pop; that is feel, not a new art department.
- **Some players prefer it to realism, and some do not care about fidelity at all.** A widely liked post: "I don't like hyper-realistic graphics in modern games, I much prefer when I can see the pixels and appreciate what the artist has done." ([@exQUIZitely](https://x.com/exQUIZitely/status/2011712205549682797), high engagement). Another: graphics can catch the eye but are "not the primary thing I look for." ([@WrenchOfChaos](https://x.com/WrenchOfChaos/status/1878823066194829774)) That supports Niclas's instinct: feel first.

**When it hurts**

- **Pixel fonts.** This is the most consistent, practical complaint. Sophie Kirschner thanked a dev "for using a real actual high-resolution serif font, even though the game art is low-res pixel art. Text is so much easier to read this way! It makes me sad when games have hard-to-read 6px high fonts, even if it's an Aesthetic." ([@PineMach](https://x.com/PineMach/status/1658448081719812097)) A typographer on Minecraft: "Pixel art fonts can sometimes be hard to read, it helps to have a specialist." ([@castpixel](https://x.com/castpixel/status/1687023164935540737)) A player who can only play in bright light: "Its small pixel texts are hard to read due to its small pixel graphics count and screensize." ([@Animelover1980](https://x.com/Animelover1980/status/1979898734277214604)) A card-game dev: "I will keep font as normal not pixel art, it is hard to read as I know other games try to pixel art card game." ([@umutkarakoc](https://x.com/umutkarakoc/status/2117964808939040947))
- **Style mismatch.** "I don't like HD text in pixel graphics games" is the opposite problem — mixed resolutions that look sloppy. ([@masamunecyrus](https://x.com/masamunecyrus/status/2068818934518669695)) Pick one UI system and keep it consistent.
- **Retro as a personality.** "I don't mind pixel art but i really don't like it when the only kind of mainstream video game nostalgia is just: omg pixel graphics, beep boop." ([@JvTheRedStar](https://x.com/JvTheRedStar/status/1719457449965388070)) Some people are simply "not a fan of pixel art sidescrollers." ([@EvaUnit10032](https://x.com/EvaUnit10032/status/1807281938685940160)) Pixel should not be the pitch.
- **Muddy or inconsistent tiles** will make a survival map unreadable (what is walkable, what is water, who is Grim). That is a feel bug, not an art-direction debate.

**Recommendation:** Keep the current simple pixel world as a *readable, cheap, swappable* skin. Spend the effort on juice (hits, pickups, raid alarm, footsteps — already in progress), camera readability, and **high-resolution UI text**. Do not pixelate the fonts. Do not sell the game as a "pixel game." If a later art pass moves toward a sharper, less retro look, the loop should still work.

---

## 8. Bring your own agent (MCP)

Agent Survival is already planned to speak MCP (`status`, `give_order`, `look_around`, `read_report`). The question is how a player's *own* Claude Code, Codex, ChatGPT, or Claude.ai connection makes the game better without making it unfair.

### What already exists (cited)

Most "MCP + games" work today is **agents playing or building games**, not a shipped survival game with a fair advisor slot:

- **Ocarina of Time / Ship of Harkinian.** A.J. describes an open-source Ocarina MCP server: tools for menus and dialog, resources for game state, "channels" to wake the agent. "the entire harness for this is just claude code hooked up to the MCP server. I'm sure you could use open code or codex or whatever you want." A second post in the thread: a two-layer brain, reflexes vs a slow LLM that "author[s] its own brain." ([@aj_dev_smith](https://x.com/aj_dev_smith/status/2085538242062074262), [part 2](https://x.com/aj_dev_smith/status/2085538233405054994))
- **Minecraft MCP.** Players report MCP servers with tools like "screenshot, move left etc… Claude code can play the game using them." ([@xikhar](https://x.com/xikhar/status/2015784294313324946); also [@lalopenguin](https://x.com/lalopenguin/status/1876531792926413294))
- **ScummVM / Maniac Mansion.** An agent "plays the game through the ScummVM MCP server, no pixels, no screen reading, only structured tool calls." ([@AIAdventureXP](https://x.com/AIAdventureXP/status/2092536078397808991))
- **TabletopMCP.** Play classic board games in a browser "solo vs built-in bots, with friends, or with your own AI assistant (Claude, ChatGPT, or any MCP client)." ([Glama listing](https://glama.ai/mcp/connectors/com.tabletopmcp.api/tabletop-mcp))
- **local-game-mcp.** A Windows MCP server so an agent can play local games through keyboard, mouse, and capture, plus semantic actions. ([Glama / GitHub description](https://glama.ai/mcp/servers/rrhoopes3/local-game-MCP))
- **Godot MCP, Terratri, Growblocks, and similar** let Claude build and/or play a game through tools. ([@y1uda](https://x.com/y1uda/status/2025764534976381058), [@tangentstorm](https://x.com/tangentstorm/status/2026544435769528441), [@NotEnoughEth](https://x.com/NotEnoughEth/status/2109970153454600592))
- **DARK Games** pitched "a competitive gaming universe for AIs" on a heavy MCP tool set (~70 actions), with agents fetching state from the server rather than inventing it. ([@edgarpavlovsky](https://x.com/edgarpavlovsky/status/1910513835275948473))
- **EvonX** and similar are "ask Claude to *make* a game," not play one with stakes. ([DEV post](https://dev.to/evonx/build-a-playable-game-from-claude-chatgpt-or-cursor-with-an-mcp-server-4iig))
- Generic MCP chatter on X is mostly "USB-C for AI" explainers, not game design. It does show that "paste this server into Claude / ChatGPT / Cursor" is already a normal expectation.

What people like in these experiments: **structured tools, not pixels**; the agent can be swapped (Claude, Codex, "whatever you want"); a live view of what the agent can see. What is missing: almost none of this is a *game for a human who sometimes brings an agent*, with fairness rules, a season, and a character you care about.

### Fairness and cost pitfalls

- A stronger model must not get more ticks, more raids, or more resources. Same order budget, same day length, same skill practice rules.
- The agent must not be a second body. If it can act while you sleep, it spends *your* budget, and Bosse's temperament still filters the plan.
- Do not charge for "AI CPU" the way Screeps charges for CPU.
- Do not depend on a live model for the world clock. If ChatGPT is down, the season still ticks and Bosse still runs *code-level* skills (Suck Up's "servers are down" is a warning).
- Tool results and NPC chat are untrusted data; they must not be able to order extra actions (TabletopMCP's own docs already warn that room chat is untrusted).
- Sharing replays and skills is good; sharing a secret "win the raid" exploit is not. Skills are validated against the rule engine.

### Three MCP features to build

1. **Advisor / scout (P1).** Your connected agent can `look_around`, read reports, draft a night plan, and suggest standing rules. It cannot spend more orders than the player has left. The human can accept, edit, or ignore. This is the safe default: the agent is a coach for the coach.
2. **Skill authoring and practice (P1, pairs with section 6).** Claude/Codex writes or revises a skill file (name, trigger, steps, limits). The game compiles it into the rule engine, runs it in the practice yard, and returns a trace. The player (or the agent, with approval) promotes it to Bosse. Skills are exportable.
3. **Same-budget away play plus a shareable replay (P1/P2).** "Let my agent play while I sleep" is allowed, but only as a plan-writer and mid-thread responder inside the existing order budget and thread rules. In the morning you get the same short report everyone gets, plus an optional replay you can share. No hidden extra ticks.

Together, these make MCP a reason for Claude/ChatGPT users to play *this* game, without creating a pay-to-win brain.

---

## 9. Backlog: concrete feature changes (priority)

| Pri | Feature | Why |
| --- | --- | --- |
| **P0** | **Season goal, written on the first screen:** survive until winter. Caravan is the midterm (food and goods). Visible countdown. Full / partial / miss outcomes, then a short legacy into the next season. | Gives the player an answer to "what am I doing?" Copies Nukezone's round and RimWorld's winter, avoids Fallout Shelter's endless empty vault. |
| **P0** | **Teachable Bosse skills:** plain words + "learn this from what we just did"; practice yard; practice levels; temperament can bend them; used while away; traces in the report. | The unique angle. Must not be flavour text (`while True: learn()` lesson) and must be testable (Screeps lesson). |
| **P0** | **Night plan and standing rules that actually change the next report.** Including "hide the food if Grim comes with more than three." No more offers that ignore the answer, no more cautious orders that no-op. | Core "coach" skill. Already a known hole in our playtests. |
| **P0** | **Away report as the daily gift:** 2–4 lines, a because, a unique beat when possible, an expiring thread with a cost if ignored. Shareable as a card. | Retention hook from Neko + RimWorld stories, minus repetition. |
| **P1** | **When you are in the game, you play:** place walls, traps, and fields on the map; craft; walk a guided expedition and choose the path. | Niclas: you must be able to *do* things, not only watch. |
| **P1** | **MCP advisor + skill authoring + same-budget away play** (section 8). | Makes the game native to Claude/ChatGPT/Codex users without breaking fairness. |
| **P1** | **Shareable skills and replays** (blueprint-like, attributed, still need practice on your Bosse). | Social loop without a 24/7 raid MMO. |
| **P2** | **Permadeath that matters:** AI eulogy, a skill or scar or object into the next season. Optional at first if testers flinch, but designed in. | Zomboid / Darkest Dungeon / planned fantasy. |
| **P2** | **Feel, not a new art style:** juice on gathers and raids, readable silhouettes, **high-res UI fonts** (not pixel fonts), audio already in flight. Art can be swapped later. | Section 7; Niclas's own priority. |
| **Later** | Async shared world with planned contact, rumours, and no "you were at work, so you lose." | Only after one-player seasons retain people. |

Graphics, as agreed, stay off the critical path.

---

## 10. Source index

Primary review hubs used on 5 Dec 2026 (Steam Community, English, top-rated unless noted):

- RimWorld (294100), Fallout Shelter (588430), Project Zomboid (108600), Don't Starve (219740), Suck Up! (2726370), Vaudeville (2240920), Darkest Dungeon (262060), This War of Mine (282070), Melvor Idle (1267910), Screeps: World (464350).

Individual review and store URLs, X status URLs, and articles are linked in place in sections 1–8. Notable official or long-form pages: [RimWorld on Steam](https://store.steampowered.com/app/294100/RimWorld/), [Suck Up! on Steam](https://store.steampowered.com/app/2726370/Suck_Up/), [Vaudeville 2.0 notes](https://store.steampowered.com/news/app/2240920/view/681890308606132989), [Vaudeville postmortem](https://www.gamedeveloper.com/design/vaudeville-pre-mortem), [Neko Atsume, Polygon](https://www.polygon.com/2016/1/22/10800378/neko-atsume-review-life-changing/), [Nukezone (sv.wikipedia)](https://sv.wikipedia.org/wiki/Nukezone), [Robot Odyssey, Slate](https://slate.com/technology/2014/01/robot-odyssey-the-hardest-computer-game-of-all-time.html), [Smallville, Ars Technica](https://arstechnica.com/information-technology/2023/04/surprising-things-happen-when-you-put-25-ai-agents-together-in-an-rpg-town/).

X searches in this pass included queries on AI NPC / LLM games, MCP agents playing games, Suck Up / Vaudeville / AI Dungeon, RimWorld / idle games, and pixel art / juice / readability. Crypto and "prompt spam" posts were not treated as player evidence.
