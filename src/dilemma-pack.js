// Extra daily dilemmas (issue B). Same tuple format as the library in dilemmas.js:
// options: [id, label, order text, hint, regex, effect, result text]; `when(w)` makes a card conditional on world state.
// Delayed follow-ups live in followups.js. Effects are applied by sim.js (resolveDilemma / applyLater).
const have = (w, k) => w.cabin.storage[k] + w.actors[0].inventory[k];
export const EXTRA = [
  { id: 'rats', npc: 'Bosse', title: 'Rats in the larder', text: 'Something is gnawing at the food stores.',
    when: (w) => have(w, 'food') >= 4,
    options: [
      ['seal', 'Seal the larder', 'seal the larder', 'Spend 1 wood; the rats are kept out.', /(?:seal|close|cover|block).*(?:larder|food|stores)/i, { wood: -1 }, 'The larder stayed safe because I sealed it.'],
      ['let_be', 'Let the rats be', 'let the rats be', 'Lose 1 food, keep your wood.', /(?:let|leave).*(?:rats|them)/i, { food: -1 }, 'The rats ate 1 food because I let them be.'],
    ], ignore: { food: -3, text: 'The rats ruined 3 food because I did not answer.' } },
  { id: 'woodpile', npc: 'Bosse', title: 'A spark in the woodpile', text: 'A spark has landed in the woodpile.',
    when: (w) => have(w, 'wood') >= 6,
    options: [
      ['haul', 'Haul the wood away', 'haul the wood away', 'Spend 1 wood; the rest is saved.', /(?:haul|move|drag).*(?:wood|pile)/i, { wood: -1 }, 'I saved the woodpile because I hauled it clear.'],
      ['watch', 'Let it burn out', 'let it burn out', 'Lose 3 wood, no effort.', /(?:let|watch).*(?:burn)/i, { wood: -3 }, 'Three logs burned because I let the fire burn out.'],
    ], ignore: { wood: -4, text: 'The fire took 4 logs because I did not answer.' } },
  { id: 'peddler', npc: 'Peddler', title: 'A peddler on the road', text: 'A peddler offers 2 stone for a piece of scrap.',
    when: (w) => have(w, 'scrap') >= 1,
    options: [
      ['swap', 'Swap scrap for stone', 'swap scrap for stone', 'Spend 1 scrap; gain 2 stone.', /(?:swap|trade|buy).*(?:stone|scrap|peddler)/i, { scrap: -1, stone: 2 }, 'The peddler gave me 2 stone for 1 scrap because I took the swap.'],
      ['wave_off', 'Wave him off', 'wave the peddler off', 'Keep your scrap.', /(?:wave|send).*(?:peddler|off|away)/i, {}, 'I kept my scrap because I waved the peddler off.'],
    ], ignore: { scrap: -1, text: 'The peddler lifted 1 scrap because I did not answer.' } },
  { id: 'tracks', npc: 'Bosse', title: 'Tracks by the stream', text: 'Fresh boot prints lead towards Grim’s side of the woods.',
    when: (w) => w.grudge >= 1,
    options: [
      ['follow', 'Follow the tracks', 'follow the tracks', 'Spend 1 food on the trip; scare off Grim’s lookout.', /(?:follow|track).*(?:tracks|prints)?/i, { food: -1, grudge: -1 }, 'Grim’s lookout ran because I followed his tracks.'],
      ['stay', 'Stay at the cabin', 'stay at the cabin', 'Nothing changes.', /(?:stay|ignore).*(?:cabin|home)/i, {}, 'I stayed at the cabin because I did not follow the tracks.'],
    ], ignore: { grudge: 1, text: 'Grim’s lookout watched the cabin all week because I did not answer.' } },
  { id: 'toll', npc: 'Guard', title: 'A caravan guard', text: 'A caravan guard hints that goods are worth more to those who pay a toll.',
    when: (w) => w.goal?.status === 'waiting' && have(w, 'food') >= 2,
    options: [
      ['pay', 'Pay the toll: 2 food for 2 stone', 'pay the toll', 'Spend 2 food; gain 2 stone for the caravan.', /(?:pay|give).*(?:toll|guard)/i, { food: -2, stone: 2 }, 'The guard handed me 2 stone for 2 food because I paid the toll.'],
      ['refuse_toll', 'Refuse the toll', 'refuse the toll', 'Keep your food.', /(?:refuse|decline).*(?:toll|guard)/i, {}, 'I kept my food because I refused the toll.'],
    ], ignore: { food: -1, text: 'The guard took 1 food as a toll because I did not answer.' } },
  { id: 'traveller', npc: 'Traveller', title: 'A wounded traveller', text: 'A wounded traveller asks for food and a place by the fire.',
    when: (w) => have(w, 'food') >= 2,
    options: [
      ['tend', 'Tend to the traveller', 'tend to the traveller', 'Spend 1 food; gain 2 scrap as thanks.', /(?:tend|help|feed).*(?:traveller|traveler|wounded)/i, { food: -1, scrap: 2 }, 'The traveller left 2 scrap because I tended to him.'],
      ['send_on', 'Send him on his way', 'send the traveller on', 'Keep your food.', /(?:send|turn).*(?:traveller|traveler|him)/i, {}, 'The traveller moved on because I sent him away.'],
    ], ignore: { food: -1, text: 'The traveller took 1 food and left because I did not answer.' } },
  { id: 'draught', npc: 'Bosse', title: 'A cold draught', text: 'The wind finds the gaps in the cabin wall.',
    when: (w) => w.cabin.walls <= 1 && have(w, 'wood') >= 2,
    options: [
      ['patch', 'Patch the gaps', 'patch the gaps', 'Spend 2 wood; strengthen the wall.', /(?:patch|fix|seal).*(?:gaps|wall|draught)/i, { wood: -2, wall: 1 }, 'The wall is tighter because I patched the gaps.'],
      ['burn', 'Burn extra wood for warmth', 'burn extra wood', 'Spend 3 wood; the wall stays weak.', /(?:burn).*(?:wood|warmth)/i, { wood: -3 }, 'We stayed warm because I burned 3 wood.'],
    ], ignore: { wall: -1, wood: -2, text: 'The draught loosened the wall and the damp rotted 2 wood because I did not answer.' } },
  { id: 'net', npc: 'Viktor', title: 'Viktor’s fishing net', text: 'Viktor offers a fishing net that pays for itself in fish.',
    when: (w) => have(w, 'wood') >= 2,
    options: [
      ['buy_net', 'Buy the net for 2 wood', 'buy the net', 'Spend 2 wood; gain 3 food now.', /(?:buy|take).*(?:net)/i, { wood: -2, food: 3 }, 'Viktor’s net brought in 3 food because I bought it.'],
      ['pass_net', 'Pass on the net', 'pass on the net', 'Keep your wood.', /(?:pass|decline|refuse).*(?:net)/i, {}, 'I kept my wood because I passed on the net.'],
    ], ignore: { wood: -1, text: 'Viktor charged 1 wood for the walk because I did not answer.' } },
  { id: 'stray', npc: 'Stray dog', title: 'A stray dog', text: 'A thin stray dog watches the cabin from the treeline.',
    when: (w) => have(w, 'food') >= 2,
    options: [
      ['feed_dog', 'Feed the dog', 'feed the dog', 'Spend 1 food; it may warn you about raiders.', /(?:feed|take in).*(?:dog)/i, { food: -1 }, 'The dog stays near the cabin because I fed it.'],
      ['shoo', 'Shoo it away', 'shoo the dog away', 'Keep your food.', /(?:shoo|chase).*(?:dog|away)/i, {}, 'The dog ran off because I shooed it away.'],
    ], ignore: { food: -1, text: 'The dog stole 1 food because I did not answer.' } },
  { id: 'watchtower', npc: 'Sten', title: 'Sten’s lookout idea', text: 'Sten offers to share the work of a lookout post for some stone.',
    when: (w) => have(w, 'stone') >= 2,
    options: [
      ['build_post', 'Fund the lookout with 2 stone', 'fund the lookout', 'Spend 2 stone; raiders will be spotted earlier.', /(?:fund|build|pay).*(?:lookout|post)/i, { stone: -2 }, 'Sten raised a lookout because I funded it.'],
      ['no_post', 'Keep the stone', 'keep the stone', 'Keep your stone.', /(?:keep|save).*(?:stone)/i, {}, 'I kept my stone because I did not fund the lookout.'],
    ], ignore: { stone: -1, text: 'Sten took 1 stone for his trouble because I did not answer.' } },
];
