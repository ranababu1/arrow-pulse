# Changelog

## 1.0.0 - 2026-12-10

### Added
- `GET /v1/tournaments` with daily, weekly and monthly periods, HMAC-SHA256 seeds and monthly leaderboard ids from `MONTHLY_LEADERBOARDS`.
- `GET /health`, JSON 404s, GET CORS.
- Periods aligned to Google Play Games Services leaderboard resets (fixed UTC-7).
- Weekly `period_id` rule `YYYY-Www` (year of the week's Saturday, week 1 contains 1 January).
- Tests for boundaries, DST days, year rollover, seeds, env parsing and responses.
- README with Hostinger deployment steps and the monthly routine.
