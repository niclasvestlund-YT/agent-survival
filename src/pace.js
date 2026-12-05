// Pace: how game time maps to real time. The point of the game is that Bosse lives while you are away, so a game day
// is hours long, not minutes. TICK_MS (milliseconds per tick) overrides everything for dev and demos.
//   DAY_HOURS    real hours per game day after the first day (default 3). A tick is a game ten minutes.
//   FIRST_TICK_MS  ms per tick during the first game day, so a new player sees their first night in about 25 minutes (default 10000)
//   FREEZE_DAYS  the world stops after this many game days without the player (default 3), and resumes when they return
export const FIRST_DAY_END = 192;
export function paceConfig() {
  return {
    override: Number(process.env.TICK_MS) || 0,
    dayHours: Number(process.env.DAY_HOURS) || 3,
    firstMs: Number(process.env.FIRST_TICK_MS) || 10000,
    freezeDays: Number(process.env.FREEZE_DAYS) || 3,
  };
}
export function tickMs(tick) {
  const c = paceConfig();
  if (c.override) return Math.max(100, c.override);
  if (tick < FIRST_DAY_END) return Math.max(100, c.firstMs);
  return Math.max(100, (c.dayHours * 3600 * 1000) / 144);
}
/** How long (real ms) the world keeps running without the player. */
export function freezeMs() {
  const c = paceConfig();
  const day = c.override ? c.override * 144 : c.dayHours * 3600 * 1000;
  return c.freezeDays * day;
}
/** How many ticks have passed during `ms` of real time, starting at `tick`. */
export function ticksFor(tick, ms) {
  let n = 0;
  while (ms > 0 && n < 100000) {
    ms -= tickMs(tick + n);
    if (ms >= 0) n++;
  }
  return n;
}
/** Real-time view for the client and MCP: how long a day takes, and whether the world is paused for absence. */
export function paceView(w, now = Date.now()) {
  const c = paceConfig();
  const away = now - (w.lastVisit || now);
  return {
    dayHours: c.override ? (c.override * 144) / 3600000 : c.dayHours,
    tickMs: tickMs(w.tick),
    frozen: away >= freezeMs(),
    freezesInHours: Math.max(0, (freezeMs() - away) / 3600000),
  };
}
