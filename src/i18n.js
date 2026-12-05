// English is the shipped locale. Keys are stable so further locales can be added.
export const LANG = 'en';
const strings = {
  day: 'Day {day} {time}',
  temperament: 'Stubborn, greedy, afraid of Grim',
  caravan: 'The caravan',
  winter: 'Winter is coming',
  winterHint: 'Cold nights drain more energy. Gather food and firewood and strengthen the wall.',
  event: 'Event',
};
export function t(key, vars = {}) {
  return (strings[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
}
