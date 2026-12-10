# Changelog

## Unreleased

### Fixed
- README example for the weekly tournament now shows `closes_at` and `phase`.

## 1.1.0 - 2026-12-10

### Added
- `closes_at` (ends_at minus 1 hour) and `phase` (`open` / `results`) on every tournament in `GET /v1/tournaments`, for a 1-hour winners window before each reset. Window length is `RESULTS_WINDOW_MINUTES` in `src/period.ts`.
- Tests for the 05:59:59Z, 06:00:00Z, 06:59:59Z and 07:00:00Z boundaries of daily, weekly and monthly periods.

## 1.0.0 - 2026-12-10

### Added
- `GET /v1/tournaments` with daily, weekly and monthly periods, HMAC-SHA256 seeds and monthly leaderboard ids from `MONTHLY_LEADERBOARDS`.
- `GET /health`, JSON 404s, GET CORS.
- Periods aligned to Google Play Games Services leaderboard resets (fixed UTC-7).
- Weekly `period_id` rule `YYYY-Www` (year of the week's Saturday, week 1 contains 1 January).
- Tests for boundaries, DST days, year rollover, seeds, env parsing and responses.
- README with Hostinger deployment steps and the monthly routine.
