// All changes are applied by the simulation; options describe their actual immediate effects.
import { FIRST_DEF, BACK_DEF } from './firstnight.js';
const library = [
  { id:'stranger', npc:'Stranger', title:'A stranger at the gate', text:'A hungry stranger asks for food and offers to help.', options:[
    ['feed','Give the stranger food','give the stranger food','Spend 1 food; gain a friend.', /(?:give|feed|\bge\b|mata).*(?:stranger|främling)/i, {food:-1, ally:'Sten'}, 'The stranger shared a warning and Sten became an ally because I shared food.'],
    ['turn_away','Turn the stranger away','turn the stranger away','Keep your food; the stranger leaves.', /(?:turn|send|drive|avvisa|jaga).*(?:stranger|främling)/i, {}, 'The stranger left because I turned them away.']], ignore:{grudge:1, text:'The stranger told Grim about the cabin because I ignored them; raid risk rose.'}},
  { id:'storm', npc:'Bosse', title:'Storm clouds', text:'A storm is coming. Prepare the wall or save the wood.', options:[
    ['repair','Repair the wall','repair the wall','Spend 2 wood and strengthen the wall.', /(?:repair|fix|laga|reparera).*(?:wall|mur)/i, {wood:-2, wall:1}, 'I reinforced the wall because I prepared for the storm.'],
    ['save_wood','Save the wood','save the wood','Keep the wood; the storm damages the wall.', /(?:save|keep|spara|behåll).*(?:wood|ved)/i, {wall:-1}, 'The storm damaged the wall because I saved the wood.']], ignore:{wall:-1, food:-1, text:'The storm damaged the wall and spoiled food because I ignored it.'}},
  { id:'truce', npc:'Grim', title:'Grim offers a truce', text:'Grim demands food in return for peace.', options:[
    ['tribute','Pay Grim tribute','pay Grim tribute','Spend 2 food; reduce Grim’s grudge.', /(?:pay|tribute|betala|tribut|skatt).*(?:grim|tribute|tribut|skatt)|(?:grim).*(?:tribute|skatt)/i, {food:-2, grudge:-1}, 'Grim eased his grudge because I paid 2 food.'],
    ['refuse','Refuse Grim','refuse Grim','Keep food; Grim’s grudge grows.', /(?:refuse|reject|vägra|avvisa|neka).*(?:grim)/i, {grudge:1}, 'Grim’s grudge grew because I refused his tribute.']], ignore:{grudge:2,text:'Grim’s grudge grew sharply because I ignored his truce offer.'}},
  { id:'sick_sten', npc:'Sten', title:'Sten is sick', text:'Sten needs food to recover.', options:[
    ['help','Give Sten food','give Sten food','Spend 1 food; Sten becomes an ally.', /(?:give|help|feed|\bge\b|hjälp|mata).*(?:sten)/i, {food:-1,ally:'Sten'}, 'Sten became my ally because I gave him food.'],
    ['refuse','Refuse Sten','refuse Sten','Keep food; Sten cannot help.', /(?:refuse|ignore|neka|vägra|ignorera).*(?:sten)/i, {unally:'Sten'}, 'Sten could not help because I refused him food.']], ignore:{unally:'Sten',food:-1,text:'Sten took 1 food and left because I ignored his illness.'}},
  { id:'loan', npc:'Viktor', title:'Viktor offers a loan', text:'Viktor offers supplies now for a debt later.', options:[
    ['borrow','Accept Viktor’s loan','accept Viktor loan','Gain 3 food; owe Viktor a debt.', /(?:accept|take|borrow|\bta\b|acceptera|låna).*(?:viktor|loan|lån)/i, {food:3,debt:true}, 'Viktor lent me 3 food because I accepted his loan; I owe him.'],
    ['decline','Decline Viktor’s loan','decline Viktor loan','Avoid the debt.', /(?:decline|refuse|avböj|neka).*(?:viktor|loan|lån)/i, {}, 'I avoided a debt because I declined Viktor’s loan.']], ignore:{food:-1,text:'Viktor took 1 food as a fee because I ignored his offer.'}},
  { id:'map', npc:'Mira', title:'Mira’s map', text:'Mira offers a map to a hidden stash for wood.', options:[
    ['buy','Buy Mira’s map','buy Mira map','Spend 1 wood; gain 3 scrap.', /(?:buy|trade|köp|handla).*(?:mira|map|karta)/i, {wood:-1,scrap:3}, 'Mira led me to 3 scrap for 1 wood because I bought her map.'],
    ['decline','Decline Mira’s map','decline Mira map','Keep your wood.', /(?:decline|refuse|avböj|neka).*(?:mira|map|karta)/i, {}, 'I kept my wood because I declined Mira’s map.']], ignore:{grudge:1,text:'Mira told Grim about my supplies because I ignored her map offer; raid risk rose.'}},
  { id:'wolf', npc:'Bosse', title:'A wolf near the cabin', text:'A wolf prowls near the stores.', options:[
    ['guard','Guard the cabin','guard the cabin','Drive off the wolf.', /(?:guard|protect|vakta|skydda).*(?:cabin|stuga)/i, {}, 'The wolf fled because I guarded the cabin.'],
    ['bait','Leave food for the wolf','leave food for the wolf','Spend 1 food; the wolf leaves.', /(?:leave|give|lämna|ge).*(?:wolf|varg)/i, {food:-1}, 'The wolf left with 1 food because I fed it.']], ignore:{food:-2,text:'The wolf stole 2 food because I ignored it.'}},
  { id:'scout', npc:'Scout', title:'The caravan scout', text:'A scout offers to exchange wood for food.', options:[
    ['trade','Trade wood with the scout','trade wood with the scout','Spend 2 wood; gain 3 food.', /(?:trade|exchange|handla|byt).*(?:scout|scout|spanare)/i, {wood:-2,food:3}, 'The scout traded 3 food for 2 wood because I accepted the exchange.'],
    ['decline','Decline the scout’s trade','decline scout trade','Keep your wood.', /(?:decline|refuse|avböj|neka).*(?:scout|spanare)/i, {}, 'I kept my wood because I declined the scout’s trade.']], ignore:{food:-1,text:'The scout moved on with 1 food because I ignored the offer.'}},
  FIRST_DEF,
  BACK_DEF,
];
export function pickDilemma(w) {
  const recent = w.dilemmaHistory || [];
  const b = w.actors[0], c = w.cabin.storage;
  const eligible = d => {
    if (d.id === 'storm') return w.cabin.walls > 0;
    if (d.id === 'sick_sten') return !w.actors.find(a => a.name === 'Sten').ally;
    if (d.id === 'truce') return w.grudge > 0;
    if (d.id === 'map' || d.id === 'scout') return c.wood + b.inventory.wood > 0;
    return true;
  };
  const candidates = library.filter(d => !d.hidden && eligible(d) && !recent.slice(-2).includes(d.id));
  return candidates[Math.floor(((w.rng = (Math.imul(w.rng, 1664525) + 1013904223) >>> 0) / 4294967296) * candidates.length)];
}
// Plain yes/no answers pick the first (accept) or second (decline) option, so "decline the offer" works on any card.
const YES = /^(?:i )?(?:accept|agree|say yes|yes|okay|ok|do it|take it|sure)\b/i, NO = /^(?:i )?(?:decline|refuse|reject|say no|no thanks|no|turn (?:it|them|him|her) down|avböj|neka)\b/i;
export function optionFor(thread, text) {
  const d = library.find(x => x.id === thread.dilemmaId);
  const t = text.trim();
  return d?.options.find(o => o[2].toLowerCase() === t.toLowerCase() || o[4].test(text)) || (NO.test(t) ? d?.options[1] : YES.test(t) ? d?.options[0] : undefined);
}
export function definition(thread) { return library.find(d => d.id === thread.dilemmaId); }
export { library };
