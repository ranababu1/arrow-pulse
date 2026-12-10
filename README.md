# arrow-pulse

Tiny stateless Node.js (TypeScript, Fastify) server for the Arrowlock Android game. It tells the game which tournament periods (daily, weekly, monthly) are active right now and gives each one a deterministic seed, so every player gets the same randomised levels. No database, no timers, no background work.

## Endpoints

`GET /health` → `{"ok":true}`

`GET /v1/tournaments` → 200, `Cache-Control: no-store`

```json
{
  "server_time": "2026-12-10T08:15:00Z",
  "tournaments": {
    "daily":   { "period_id": "2026-12-10", "starts_at": "2026-12-10T07:00:00Z", "ends_at": "2026-12-11T07:00:00Z", "seed": "<64 lowercase hex>", "leaderboard_id": null, "closes_at": "2026-12-11T06:00:00Z", "phase": "open" },
    "weekly":  { "period_id": "2026-W50",   "starts_at": "2026-12-06T07:00:00Z", "ends_at": "2026-12-13T07:00:00Z", "seed": "<64 lowercase hex>", "leaderboard_id": null, "closes_at": "2026-12-13T06:00:00Z", "phase": "open" },
    "monthly": { "period_id": "2026-12",    "starts_at": "2026-12-01T07:00:00Z", "ends_at": "2027-01-01T07:00:00Z", "seed": "<64 lowercase hex>", "leaderboard_id": "CgkI...", "closes_at": "2027-01-01T06:00:00Z", "phase": "open" }
  }
}
```

All times are ISO 8601 UTC (`Z`, second precision). Everything else returns `404 {"error":"not_found"}`. CORS allows `GET`. There is no way to override the clock over HTTP.

## Period rules

Periods mirror the Google Play Games Services leaderboard resets. Google documents ([Leaderboards](https://developers.google.com/games/services/common/concepts/leaderboards)): daily leaderboards reset at **UTC-7 ("midnight Pacific Daylight Time") all year long**, and weekly leaderboards reset at midnight between Saturday and Sunday in the same timezone. So the reset offset is a **fixed UTC-7 with no daylight-saving shift**: resets are always 07:00 UTC, and every day is 24 h, even on US DST change days. (During winter this is 23:00 Pacific Standard Time, which is intended. It matches what Google actually does.) The offset lives in one constant, `RESET_OFFSET_HOURS` in `src/period.ts`.

| Tournament | Period | `period_id` |
|---|---|---|
| daily | 00:00 → 00:00 next day (UTC-7) | local date `YYYY-MM-DD` |
| weekly | Sunday 00:00 → next Sunday 00:00 (UTC-7) | `YYYY-Www` (rule below) |
| monthly | 1st 00:00 → 1st of next month 00:00 (UTC-7) | `YYYY-MM` |

An instant exactly on a boundary belongs to the new period.

### Results window (`closes_at`, `phase`)

The last `RESULTS_WINDOW_MINUTES` (60, in `src/period.ts`) of every period is a results window:

- `closes_at` = `ends_at` minus 60 minutes (so 06:00Z for every tournament).
- `phase` is `"open"` while `server_time < closes_at`, and `"results"` while `closes_at <= server_time < ends_at`.
- During the results hour, `period_id`, `seed`, `starts_at` and `ends_at` still describe the period that is closing, so the game shows that period's winners. At `ends_at` (07:00Z) the next period starts in phase `"open"`.

These two fields were added after the first release; clients that ignore them are unaffected.

### Weekly `period_id` rule

`YYYY-Www`, where **YYYY is the calendar year of the week's Saturday** (its last day) and **ww is the week number, with week 1 being the Sunday-start week that contains 1 January of YYYY**. Numbers run `01`–`53`, zero padded.

Every week has exactly one Saturday, so each week gets exactly one id. Ids are unique, strictly increasing as strings, and contiguous (tests walk every week 2020–2035). Example: Sunday 2025-12-28 starts `2026-W01` (it contains 2026-01-01); 2026-12-06 starts `2026-W50`.

### Seed

`seed = lowercase hex HMAC-SHA256(key = SEED_SECRET, message = "<tournament>:<period_id>")`, e.g. message `daily:2026-12-10`. Seeds of future periods can't be predicted without the secret. Keep it private and never change it mid-period (it changes every seed).

### leaderboard_id

`daily` and `weekly`: always `null` (the game uses the built-in daily/weekly spans of the Play Games leaderboard). `monthly`: looked up in `MONTHLY_LEADERBOARDS` by `period_id`, `null` if that month isn't listed.

## Environment variables

| Name | Required | Notes |
|---|---|---|
| `SEED_SECRET` | yes | ≥ 32 chars. The server refuses to start without it. `openssl rand -hex 32` |
| `MONTHLY_LEADERBOARDS` | no | JSON object, `{"2026-12":"CgkI...","2027-01":"CgkI..."}`. Missing or invalid JSON is ignored (one warning at startup, never a crash) |
| `PORT` | no | default `3000`; Hostinger sets it |

See `.env.example`. Never commit a real `.env`.

## Local run

```bash
npm install
npm test
npm run build
SEED_SECRET=$(openssl rand -hex 32) npm start
curl -s localhost:3000/v1/tournaments
```

Requires Node 20+.

## Deploy on Hostinger (Node.js web app from GitHub)

1. hPanel → **Websites → Add website → Node.js Apps** (or **Import Git Repository**), connect GitHub and pick `ranababu1/arrow-pulse`, branch `main`.
2. Framework: **Other / Express**-style; Node version **20** or newer (22 is fine).
3. Build command: `npm run build` (installs happen first via `npm install`; `dist/` is not committed). Start command: `npm start` (or entry file `dist/server.js`).
4. Environment variables: set `SEED_SECRET` (and `MONTHLY_LEADERBOARDS` once you have one).
5. Attach the subdomain **arrowlock.imrn.dev** to this app. In imrn.dev's DNS (it's on Vercel today), add the record Hostinger shows (usually an `A` record for `arrowlock` pointing to the hosting IP). Wait for SSL to issue.
6. Verify: `curl https://arrowlock.imrn.dev/health` and `/v1/tournaments`.

The app is a single light process: no timers, no WebSockets, no workers, so it fits Hostinger's limits.

## Monthly routine

Before each month starts (the game needs the id when the new month begins at 07:00 UTC on the 1st):

1. Play Console → Play Games Services → Leaderboards → create next month's leaderboard (high score, integer, tamper protection on) and publish.
2. Add `"YYYY-MM": "<leaderboard id>"` to `MONTHLY_LEADERBOARDS` in the Hostinger env vars.
3. Restart the app.

If a month is missing, the API returns `leaderboard_id: null` for it; the game should treat that as "no monthly board yet".
