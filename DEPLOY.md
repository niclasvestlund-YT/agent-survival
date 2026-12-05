# Private deploy: Agent Survival on Fly.io

Nothing here has been deployed. This is the plan plus the files (`Dockerfile`, `fly.toml`, `.dockerignore`, `src/auth.js`, `web/mobile.css`).

## Recommendation: Fly.io, one tiny always-on machine + 1 GB volume

Why: the game is a plain Node server with a `setInterval` world tick and a JSON file for state (`data/world.json`). Fly runs it as-is in a container, keeps it running while nobody is online, and a volume keeps `data/` across restarts and deploys. No code port.

| Option | Verdict |
|---|---|
| **Fly.io** (container + volume) | **Pick.** No port. About $2.34/month, which fits inside the Free plan's $5/month allowance (card needed). |
| Render | Free web services spin down after 15 min without traffic and have no persistent disk, so the world would stop ticking and the state would be lost. Cheapest suitable paid plan: $7/month (512 MB) plus SSD at $0.25/GB/month. [render.com/docs/free](https://render.com/docs/free), [render.com/pricing](https://render.com/pricing) |
| Vercel Pro | Serverless functions cannot run a tick loop. Cron can run once a minute on Pro (Hobby: once a day, imprecise) [vercel.com/docs/cron-jobs/usage-and-pricing](https://vercel.com/docs/cron-jobs/usage-and-pricing), and there is no persistent disk, so `world.json` would have to move to a database or blob store. The sim already has `catchup()` (fast-forwards from `lastSeen`), so this port is possible, but it is a rewrite of the storage layer, not config. |
| Cloudflare Workers + Durable Objects | Also needs a port (storage into the DO's SQLite, ticking via alarms or lazy catch-up). Durable Objects are available on the Free plan (SQLite backend only); paid plan includes 1M requests and 400,000 GB-s per month. [developers.cloudflare.com/durable-objects/platform/pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) Good long-term option, not for tonight. |

### Cost (all from Fly's own pages, USD)
- Machine `shared-cpu-1x`, 256 MB: **$2.19/month** (Ashburn `iad` and Secaucus `ewr`, the cheapest regions; other regions cost different amounts, so check before changing `primary_region`).
- Volume: **$0.15/GB/month**, so 1 GB = $0.15.
- Outbound data: $0.02/GB in North America/Europe (tiny for this game). Shared IPv4, IPv6 and the first 10 certificates are free.
- Total about **$2.34/month**. Free plan: a card on file gives $5 of usage every month, so this normally costs $0. If usage ever goes over $5, the whole month is billed at normal rates. [fly.io/docs/about/pricing](https://fly.io/docs/about/pricing/), [fly.io/docs/about/free-trial](https://fly.io/docs/about/free-trial/)
- Memory: the server used about 90-100 MB RSS in local tests, so 256 MB should fit. If it gets OOM-killed, change `memory` in `fly.toml` to `512mb` ($3.69/month on the same pricing page).
- OpenAI: separate. `gpt-4o-mini` calls are capped at `LLM_BUDGET_USD` (default and maximum $1) and logged in `data/llm-calls.jsonl` on the volume. Without `OPENAI_API_KEY` the game falls back to the rule-based parser.

## Password protection (already in the code)
- `GAME_PASSWORD` (required when `NODE_ENV=production`; the server refuses to start without it). Locally, with it unset, the game runs open and prints a warning.
- Browser: `/login` form, then a signed HttpOnly session cookie (30 days, `Secure` behind HTTPS, `SameSite=Lax`). Changing the password logs everyone out. 8 wrong tries per IP per 10 minutes are blocked.
- Scripts and MCP: `Authorization: Bearer <token>`, where the token is `GAME_MCP_TOKEN` (optional, recommended so the main password is not pasted into AI tools) or `GAME_PASSWORD`.
- It guards every route: pages, static files, `/api/*`, `/mcp`. Only `/login` and `/logout` are open (the login page is self-contained). Unauthenticated browsers get a redirect to `/login`, everything else gets `401`.
- No secrets in git: `.env*` is ignored, and `fly.toml` holds no secrets.

## Exact deploy steps (the owner does these on their own machine, nothing is done yet)
Prereq: a Fly.io account with a card (Free plan, $5/month included).

```bash
brew install flyctl
fly auth login                      # browser sign-in, done by the owner

cd agent-survival-deploy            # branch deploy-prep (or main after merge)
# 1. Pick a unique app name and put it in fly.toml (app = "...") or:
fly launch --no-deploy --copy-config --name YOUR-UNIQUE-NAME --region iad --ha=false

# 2. Persistent storage for data/ (name must match [mounts] in fly.toml)
fly volumes create survival_data --region iad --size 1

# 3. Secrets (stored encrypted at Fly, never in git). Use a long random password.
fly secrets set GAME_PASSWORD='choose-a-long-password' \
                GAME_MCP_TOKEN="$(openssl rand -hex 24)" \
                OPENAI_API_KEY='sk-...' --stage

# 4. Deploy ONE machine (the volume is tied to one machine, so do not scale to 2)
fly deploy --ha=false
fly status
```

Then open `https://YOUR-UNIQUE-NAME.fly.dev`, log in, and on the iPhone use Share, then "Add to Home Screen". To read the MCP token later: you can't (secrets are write-only), so save it in your password manager when you generate it, or set a new one.

### Connect your AI assistants (MCP)
- Claude Code: `claude mcp add --transport http agent-survival https://YOUR-UNIQUE-NAME.fly.dev/mcp --header "Authorization: Bearer <GAME_MCP_TOKEN>"`
- Clients without header support: use the stdio proxy `src/mcp-stdio.js` with env `GAME_URL=https://YOUR-UNIQUE-NAME.fly.dev` and `GAME_TOKEN=<GAME_MCP_TOKEN>`.
- ChatGPT / Claude.ai custom connectors usually expect OAuth; plain bearer tokens may not work there. Not tested.

### Operate
- Logs: `fly logs`. Restart: `fly machine restart`. Update: `git pull && fly deploy --ha=false`.
- After a restart or deploy, the server fast-forwards the world from the last save (`catchup()`), so downtime is not lost, it just plays out in one go.
- Backup: `fly ssh sftp get /app/data/world.json` (or `fly volumes snapshots list`).
- Change a secret: `fly secrets set GAME_PASSWORD=...` (redeploys automatically).
- Stop the cost: `fly apps destroy YOUR-UNIQUE-NAME` (deletes the world too).

## Not verified here
- No Docker or flyctl on this box, so the `Dockerfile` and `fly.toml` are untested. What was tested: `npm ci --omit=dev` plus `NODE_ENV=production` start (refuses without `GAME_PASSWORD`, serves with it), all auth paths with curl, and the UI with Playwright at 390x844 and 1280x800.
- Fly commands and flags are written from the docs and memory; if `fly launch` complains, `fly apps create NAME` followed by the steps above works the same way.
