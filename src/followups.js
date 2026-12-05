// Delayed consequences of dilemma answers (issues #3, #7). Data only: sim.js applies them as rules (applyLater).
// Each entry fires `after` ticks (all within ~2 in-game days) after the player answered (or let the card expire),
// and its log line names the player's choice in `because`. Every dilemma has at least one follow-up, and ignoring
// always has one that hurts. Declining is the safe default and mostly has none.
const L = (after, who, effect, because, text, hint) => ({ after, who, effect, because, text, hint });
export const LATER = {
  stranger: {
    feed: L(70, 'Stranger', { food: 2 }, 'you fed the stranger at the gate', 'The stranger came back with 2 food because you fed him at the gate.', 'He may repay you tomorrow.'),
    ignore: L(60, 'Stranger', { wood: -1 }, 'you ignored the stranger at the gate', 'The stranger came back and took 1 wood because you ignored him at the gate.'),
  },
  storm: {
    repair: L(70, 'Bosse', { wood: 1 }, 'you repaired the wall before the storm', 'I salvaged 1 wood from the storm debris because you repaired the wall in time.', 'Storm debris may yield wood.'),
    ignore: L(50, 'Bosse', { food: -1 }, 'you ignored the storm warning', 'Damp got into the stores and spoiled 1 food because you ignored the storm warning.'),
  },
  truce: {
    tribute: L(1, 'Grim', { raidHold: 144 }, 'you paid Grim tribute', 'Grim will leave the cabin alone tonight because you paid him tribute.', 'Grim keeps away for a night.'),
    refuse: L(60, 'Grim', { food: -1 }, 'you refused Grim’s truce', 'Grim’s gang spoiled 1 food at the lake because you refused his truce.'),
    ignore: L(60, 'Grim', { food: -2 }, 'you ignored Grim’s truce offer', 'Grim’s gang raided the pantry for 2 food because you ignored his truce offer.'),
  },
  sick_sten: {
    help: L(60, 'Sten', { food: 1 }, 'you gave Sten food when he was sick', 'Sten brought 1 food back because you gave him food when he was sick.', 'Sten may return the favour.'),
    refuse: L(60, 'Sten', { grudge: 1 }, 'you refused to feed sick Sten', 'Sten told Grim the cabin is unfriendly because you refused to feed him.'),
    ignore: L(60, 'Sten', { food: -1, grudge: 1 }, 'you ignored sick Sten', 'Sten left with another 1 food and told Grim the cabin is careless because you ignored him when he was sick.'),
  },
  loan: {
    borrow: L(90, 'Viktor', { food: -2, settleDebt: true }, 'you accepted Viktor’s loan', 'Viktor collected 2 food to settle the loan because you accepted it. He trusts you less if you borrow again.', 'Viktor will collect 2 food within two days.'),
    ignore: L(80, 'Viktor', { food: -1 }, 'you ignored Viktor’s offer', 'Viktor took another 1 food from the porch as a fee because you ignored his offer.'),
  },
  map: {
    buy: L(60, 'Mira', { scrap: 1 }, 'you bought Mira’s map', 'Mira’s map led to a second cache with 1 scrap because you bought it.', 'The map may pay off twice.'),
    ignore: L(70, 'Grim', { grudge: 1 }, 'you ignored Mira’s map offer', 'Grim grew bolder because you ignored Mira’s map offer and she told him the cabin is unwatched.'),
  },
  wolf: {
    bait: L(80, 'Wolf', { food: -1 }, 'you fed the wolf', 'The wolf came back and took 1 more food because you fed it last time.', 'It may come back for more.'),
    ignore: L(60, 'Wolf', { food: -1 }, 'you ignored the wolf', 'The wolf came back for 1 more food because you ignored it.'),
  },
  scout: {
    trade: L(70, 'Scout', { scrap: 1 }, 'you traded with the caravan scout', 'The scout left 1 scrap on the porch because you traded with him.', 'The scout may leave a gift.'),
    ignore: L(60, 'Scout', { scrap: -1 }, 'you ignored the caravan scout', 'The scout left word with the caravan that the cabin is unfriendly: 1 scrap was lost on the road because you ignored him.'),
  },
  rats: {
    seal: L(60, 'Bosse', { food: 1 }, 'you sealed the larder', 'The sealed larder kept 1 extra food fresh because you sealed it.', 'Sealing keeps the food fresh.'),
    let_be: L(70, 'Bosse', { food: -1 }, 'you let the rats be', 'The rats came back for 1 more food because you let them be.'),
    ignore: L(60, 'Bosse', { food: -1 }, 'you ignored the rats', 'The rats came back for 1 more food because you ignored them.'),
  },
  woodpile: {
    haul: L(70, 'Bosse', { wood: 1 }, 'you hauled the woodpile clear', 'I found 1 dry log under the pile because you hauled it clear.', 'Dry logs may turn up.'),
    ignore: L(60, 'Bosse', { wall: -1 }, 'you ignored the spark in the woodpile', 'The scorched wall weakened because you ignored the spark in the woodpile.'),
  },
  peddler: {
    swap: L(60, 'Peddler', { scrap: 1 }, 'you swapped scrap with the peddler', 'The peddler came back and left 1 scrap as thanks because you swapped with him.', 'He may come back with a gift.'),
    ignore: L(60, 'Peddler', { food: -1 }, 'you ignored the peddler', 'The peddler spread word that the cabin is careless, and 1 food went missing because you ignored him.'),
  },
  tracks: {
    follow: L(70, 'Bosse', { stone: 1 }, 'you followed the tracks', 'I found 1 stone dropped by the lookout because you followed his tracks.', 'You may find what he left behind.'),
    stay: L(70, 'Grim', { grudge: 1 }, 'you stayed put and let Grim’s lookout watch', 'Grim grew bolder because you stayed put while his lookout watched the cabin.'),
    ignore: L(60, 'Grim', { food: -1 }, 'you ignored the tracks by the stream', 'Grim’s lookout slipped in for 1 food because you ignored the tracks by the stream.'),
  },
  toll: {
    pay: L(70, 'Guard', { stone: 1 }, 'you paid the caravan guard’s toll', 'The guard slipped me 1 more stone because you paid the toll.', 'The guard may be generous next time.'),
    ignore: L(60, 'Guard', { food: -1 }, 'you ignored the caravan guard', 'The guard took 1 more food because you ignored him.'),
  },
  traveller: {
    tend: L(70, 'Traveller', { scrap: 1 }, 'you tended to the wounded traveller', 'The traveller sent 1 scrap by a messenger because you tended to him.', 'He may send thanks.'),
    ignore: L(60, 'Traveller', { grudge: 1 }, 'you ignored the wounded traveller', 'The traveller told Grim where the cabin is because you ignored him.'),
  },
  draught: {
    patch: L(70, 'Bosse', { food: 1 }, 'you patched the draught', 'The warm cabin kept 1 food from spoiling because you patched the draught.', 'A warm cabin keeps food fresh.'),
    burn: L(70, 'Bosse', { wall: -1 }, 'you burned wood instead of patching the wall', 'The wall weakened again because you burned wood instead of patching it.'),
    ignore: L(60, 'Bosse', { food: -1 }, 'you ignored the cold draught', 'Cold spoiled 1 food because you ignored the draught.'),
  },
  net: {
    buy_net: L(70, 'Viktor', { food: 1 }, 'you bought Viktor’s net', 'Viktor’s net caught 1 more food overnight because you bought it.', 'The net keeps paying.'),
    ignore: L(60, 'Viktor', { scrap: -1 }, 'you ignored Viktor’s net offer', 'Viktor kept a deposit of 1 scrap because you ignored his net offer.'),
  },
  stray: {
    feed_dog: L(50, 'Stray dog', { raidHold: 144 }, 'you fed the stray dog', 'The dog’s barking kept Grim away tonight because you fed it.', 'It may warn you about raiders.'),
    ignore: L(60, 'Stray dog', { food: -1 }, 'you ignored the stray dog', 'The dog came back for 1 more food because you ignored it.'),
  },
  watchtower: {
    build_post: L(60, 'Sten', { raidHold: 144 }, 'you funded Sten’s lookout', 'Sten spotted raiders early and Grim turned back tonight because you funded the lookout.', 'The lookout may turn a raid back.'),
    ignore: L(60, 'Sten', { stone: -1 }, 'you ignored Sten’s lookout idea', 'Sten took another 1 stone because you ignored his lookout idea.'),
  },
};
export const laterFor = (dilemmaId, choice) => LATER[dilemmaId]?.[choice] || null;
