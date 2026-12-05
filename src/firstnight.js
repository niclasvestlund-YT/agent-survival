// The first night: a brand-new player, no tutorial. Bosse starts nearly out of food, Viktor is at the gate with a
// sack, Mira warns that his scale runs light. Whatever the player decides (trade, trade and count, refuse, or say
// nothing) changes the world before the next morning, and Bosse does one thing the player did not order, always with
// a "because" that traces to the order or to his temperament. Day 2 opens with a thread that wants an answer.
// All logic lives here; sim.js only calls fnInit / fnStep / fnResolve / fnFollowup.
const FIRST_FOOD = 2;
const FIRST_WOOD = 6;
const GATE = { x: 10, y: 16 };
const rnd = (w) => (w.rng = (Math.imul(w.rng, 1664525) + 1013904223) >>> 0) / 4294967296;
const total = (w, k) => w.cabin.storage[k] + w.actors[0].inventory[k];
const foodTotal = (w) => total(w, 'food') + total(w, 'fish');
const take = (w, k, n) => {
  const st = w.cabin.storage, b = w.actors[0];
  const s = Math.min(st[k], n);
  st[k] -= s;
  b.inventory[k] = Math.max(0, b.inventory[k] - (n - s));
};

// "don't trust the guy by the lake" while Viktor's sack is on the table means: deal, but count every piece
const COUNT_RX = /\b(count|check|weigh|inspect|careful|verify|distrust|(?:don'?t|do not|never|not) trust|watch (?:him|viktor))\b/i;
const NO_RX = /^(?!.*\b(?:trust|count|check|weigh|careful)\b).*\b(?:don'?t|do not|never|no|refuse|decline|avoid|skip|send|turn|drive|ignore)\b.*viktor|viktor.*\b(?:away|no|nothing)\b|^(?:no|nope)$/i;
const TRADE_RX = /\b(?:trade|deal|buy|accept|take|swap|barter)\b.*(?:viktor|sack|food|offer)|viktor.*\b(?:trade|deal|sack)\b|^(?:yes|ok|okay|sure|accept)$/i;

export const FIRST_DEF = {
  id: 'fn_viktor',
  hidden: true,
  fn: true,
  ttl: 60,
  npc: 'Viktor',
  title: 'Viktor and his sack',
  short: 'Viktor sells 5 food for 3 wood. Mira: “Count it.”',
  text: 'We are low on food. Viktor is at the gate with a sack: 5 food for 3 wood, he says. Mira, walking past, mutters: "His scale runs light. Count it."',
  options: [
    ['refuse', 'Send Viktor away', 'send Viktor away', 'Keep your wood. We stay short of food.', NO_RX, {}, 'I sent Viktor away because you did not trust his scale.', 'Send away'],
    ['count', 'Trade, but count every piece', 'trade with Viktor and count the food', 'Pay 3 wood; Bosse counts the sack before he accepts it.', COUNT_RX, {}, 'I took Viktor’s sack and counted it because you told me to count.', 'Trade + count'],
    ['trade', 'Trade 3 wood for the sack', 'trade with Viktor', 'Pay 3 wood for what Viktor says is 5 food.', TRADE_RX, {}, 'I took Viktor’s deal because you said yes.', 'Trade'],
  ],
  ignore: { text: 'Viktor left at dusk because nobody answered him.' },
};

const BACK_TEXT = {
  trade: 'Viktor is back with a bigger sack and a wide smile. Yesterday his scale cost us 2 food, and Mira says Grim has been asking what is in our cabin.',
  count: 'Viktor is back, sulking that Bosse counted every piece. The sack is full today. Mira says he cheats anyone who stops watching.',
  refuse: 'Viktor is back with the same sack, and we are still short of food. Mira says he told Grim what we are missing.',
  ignore: 'Viktor is back with the same sack, and we are still short of food. He remembers that nobody answered him.',
};
const SHORT_BACK = {
  trade: 'Back with a bigger sack. Grim is asking questions.',
  count: 'Back, sulking. Mira: “He cheats if you stop watching.”',
  refuse: 'Back. Still hungry. He told Grim.',
  ignore: 'Back. Still hungry. He remembers.',
};
export const BACK_DEF = {
  id: 'fn_back',
  hidden: true,
  fn: true,
  npc: 'Viktor',
  title: 'Viktor is back',
  shortFor: (w) => SHORT_BACK[w.fn?.branch] || SHORT_BACK.ignore,
  text: BACK_TEXT.ignore,
  textFor: (w) => BACK_TEXT[w.fn?.branch] || BACK_TEXT.ignore,
  options: [
    ['again', 'Trade again, and count', 'trade with Viktor and count', 'Pay 3 wood, get 3 food.', /\b(?:trade|deal|buy|accept)\b/i, { wood: -3, food: 3 }, 'Viktor sold me 3 food for 3 wood because I traded with him again.', 'Trade again'],
    ['cut', 'Cut Viktor off for good', 'avoid Viktor', 'Bosse avoids Viktor from now on.', /\b(?:avoid|cut|never|refuse|no)\b/i, {}, 'I cut Viktor off because you told me not to deal with him.', 'Cut him off'],
  ],
  ignore: { food: -1, text: 'Viktor took 1 food as a fee because nobody answered him.' },
};

export function fnInit(w) {
  if (process.env.FIRST_NIGHT === '0') return null;
  const b = w.actors[0], v = w.actors.find((a) => a.name === 'Viktor');
  w.cabin.storage.food = FIRST_FOOD;
  w.cabin.storage.wood = FIRST_WOOD;
  if (w.goal) w.goal.foodHave = FIRST_FOOD;
  b.hunger = 62;
  v.x = GATE.x;
  v.y = GATE.y;
  w.fn = { id: `${w.seed}-${Date.now()}`, branch: null, hold: true };
  w.intro = [
    'I am Bosse. Food is low.',
    'Viktor sells food. Mira says: careful.',
];
  return FIRST_DEF;
}
export function fnFollowup(w) {
  return w.fn && w.fn.branch && !w.fn.followed && w.tick >= 192 ? ((w.fn.followed = true), BACK_DEF) : null;
}
const viktor = (w) => w.actors.find((a) => a.name === 'Viktor');
export function fnResolve(w, d, choice) {
  const f = w.fn;
  if (!f || !d.fn) return;
  if (d.id === 'fn_back') {
    if (choice === 'cut' && !w.actors[0].rules.avoid.includes('Viktor')) w.actors[0].rules.avoid.push('Viktor');
    return;
  }
  f.branch = choice === 'ignore' ? 'ignore' : choice;
  f.decided = w.tick;
  if (choice === 'trade' || choice === 'count') f.deliver = w.tick + 6;
  else {
    f.cons = Math.max(w.tick + 4, 126);
    f.react = w.tick + 2;
    f.hold = false;
  }
}

export function fnStep(w, log) {
  const f = w.fn;
  if (!f || f.done) return;
  const b = w.actors[0], v = viktor(w);
  if (f.hold) v.action = { type: 'wait', remaining: 2 };
  if (w.tick === 54 && !f.branch)
    log(w, 'Mira', 'warned Bosse about Viktor', w.actors.find((a) => a.name === 'Mira'), {
      kind: 'thread',
      because: { what: 'she has been short-changed by his scale before' },
      text: 'Mira warned Bosse that Viktor’s scale runs light because she has been short-changed by it before.',
    });
  if (f.react && w.tick === f.react) {
    const mira = w.actors.find((a) => a.name === 'Mira');
    if (f.branch === 'refuse') {
      // Sent away: Viktor goes straight to Grim, Mira approves and slips Bosse a little food. Raid risk up, stores up a bit.
      w.grudge++;
      w.grudgeOrigin = { what: 'Viktor told Grim the cabin is short of food' };
      w.cabin.storage.food += 1;
      b.rules.trust.viktor = 'low';
      log(w, 'Viktor', 'told Grim the cabin is short of food', v, {
        kind: 'decision',
        because: { what: 'you sent him away' },
        text: 'Viktor told Grim the cabin is short of food because you sent him away, and Mira slipped Bosse 1 food for refusing the light scale.',
      });
    } else {
      // Said nothing: Viktor takes a wood fee for the wasted trip and leaves, nobody holds a grudge.
      take(w, 'wood', 1);
      log(w, 'Viktor', 'took 1 wood as a fee and left', v, {
        kind: 'decision',
        because: { what: 'nobody answered him' },
        text: 'Viktor took 1 wood as a fee for the wasted trip and left because nobody answered him.',
      });
    }
    f.react = 0;
  }
  if (f.deliver && w.tick === f.deliver) {
    if (f.branch === 'count') f.hold = false; // the demand walk below keeps Viktor in place for a visible confrontation
    if (total(w, 'wood') < 3) {
      log(w, 'Viktor', 'left without a deal', v, { kind: 'decision', because: { what: 'we had less than 3 wood' }, text: 'Viktor left without a deal because we had less than 3 wood.' });
      f.branch = 'nowood';
      f.done = true;
      return;
    }
    take(w, 'wood', 3);
    if (f.branch === 'count') {
      w.cabin.storage.food += 5;
      b.rules.trust.viktor = 'low';
      f.sour = true;
      log(w, 'Bosse', 'caught Viktor short-weighing and made him top up the sack', v, {
        kind: 'decision',
        because: { what: 'you told him to count the food' },
        text: 'Bosse counted the sack, caught Viktor 2 short and made him top it up to 5 food because you told him to count the food.',
      });
      f.done = true;
    } else {
      w.cabin.storage.food += 3;
      b.rules.trust.viktor = 'low';
      log(w, 'Viktor', 'short-weighed the sack', v, {
        kind: 'decision',
        because: { what: 'you did not tell Bosse to count it' },
        text: 'Viktor handed over 3 food instead of 5 because you did not tell Bosse to count it.',
      });
      f.walk = w.tick + 2; // Bosse notices the sack is short and walks back to Viktor (visible on the map)
      f.demand = w.tick + 14;
    }
  }
  if (f.walk && w.tick === f.walk) {
    b.plan.unshift({ type: 'walk_to', npc: 'Viktor' });
    b.action = null;
    f.walk = 0;
    f.walked = w.tick;
    log(w, 'Bosse', 'walked after Viktor', b, { kind: 'trait', because: { what: 'he weighed the sack himself and it was 2 short' }, text: 'Bosse walked after Viktor because the sack felt 2 short.' });
  }
  const near = v && Math.abs(b.x - v.x) + Math.abs(b.y - v.y) <= 2;
  if (f.demand && !f.walk && !f.done && (w.tick >= f.demand || (f.walked && w.tick > f.walked + 1 && near && b.action?.type !== 'walk_to')) ) {
    f.hold = false;
    const win = rnd(w) < 0.55;
    if (win) {
      w.cabin.storage.food += 1;
      log(w, 'Bosse', 'went back to Viktor on his own and got 1 food back', v, {
        kind: 'decision',
        because: { what: 'he is stubborn and the sack was 2 short' },
        text: 'Bosse went back to Viktor on his own and got 1 food back because he is stubborn and the sack was 2 short.',
      });
    } else {
      b.hp = Math.max(1, b.hp - 5);
      log(w, 'Bosse', 'went back to Viktor on his own and got shoved away', v, {
        kind: 'decision',
        because: { what: 'he is stubborn and the sack was 2 short' },
        text: 'Bosse went back to Viktor on his own and got shoved away empty-handed because he is stubborn and the sack was 2 short.',
      });
    }
    f.done = true;
  }
  if (f.cons && w.tick === f.cons) {
    const why = f.branch === 'ignore' ? 'you never answered Viktor' : 'you sent Viktor away';
    if (foodTotal(w) <= 0) {
      const steps = [{ type: 'steal_from', npc: 'Mira', cause: `${why} and the cabin ran out of food` }];
      b.plan.unshift(...steps);
      b.action = null;
      log(w, 'Bosse', 'went looking for food on his own', b, {
        kind: 'decision',
        because: { what: `${why} and the cabin ran out of food` },
        text: `Bosse went looking for food on his own because ${why} and the cabin ran out of food.`,
      });
    } else
      log(w, 'Bosse', 'made do with his own catch', b, {
        kind: 'decision',
        because: { what: `${why} and he did not wait for anyone to feed him` },
        text: `Bosse made do with the fish he caught himself because ${why} and he did not wait for anyone to feed him.`,
      });
    f.done = true;
  }
}
