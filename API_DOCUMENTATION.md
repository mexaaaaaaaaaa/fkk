# Petalnodes Bot API (dashboard view)

The browser only ever talks to the dashboard's own Vercel functions
under `/api/*`. Those functions hold the Discord session (sealed
httpOnly cookie) and call the bot API server-side with the
`X-Dashboard-Token` header from the `DASHBOARD_TOKEN` env var.
There is no public `/botapi` rewrite.

## Dashboard functions

- `GET /api/auth/login[?guild=<id>[&nonce=<verify nonce>]]` — Discord
  OAuth2 start (state + PKCE S256; `guilds.join` scope only for
  verification). The bot's one-time verify nonce is sealed into the
  OAuth cookie and forwarded by the callback in both bot bodies
  (`/api/verify/complete` and `/api/members/store`); a malformed or
  guild-less nonce is a 400.
- `GET /api/auth/callback` — code exchange, session cookie issued.
  State is one-time (cookie cleared + server-side claim).
- `POST /api/auth/logout` — revokes Discord tokens, clears session.
- `GET /api/auth/me` — current user, or 401.
- `GET /api/guilds` — servers the user can manage + bot presence
  (`bot_available:false` when the bot API did not answer).
- `GET/POST /api/guild-config`, `POST /api/guild-setup` — per-guild
  setup form data/save (guild-admin checked).
- `GET /api/public?path=stats|commands` — public allowlist proxy.
- `GET/POST /api/console-proxy?path=<bot path>&guild_id=<id>` — the
  console gateway. Session + guild-admin check, CSRF checks on POST,
  per-endpoint body allowlists; body `guild_id`/`_actor_id` are
  discarded and replaced from the query + session.
- `GET /api/security-ops?guild_id=<id>` — Security Operations Center
  aggregate (session + guild-admin revalidated): recorded incidents
  and permission changes classified from the bot's recorded
  `mod_history` (`/api/logs`), gateway/latency/module states
  (`/api/overview`), backup/database status (console `backups`),
  protection section states, music queue, and dashboard-instance
  failed-auth / permission-denied / rate-limit counts (recent detail
  bot-owner only). A bot source that does not answer is
  `sources.<name>:false` with that block `null` — never guessed.
  Tracked incidents and the bot API's own security counts are read
  fresh through the console proxy from the bot's
  `GET /api/security/incidents` (`incidents[]`, `counts`,
  `api_security{counts,recent}`), so the SOC ack/contain/close
  buttons (`POST /api/security/incidents/transition`, strict
  open → acknowledged → contained → closed, bot 403/404/409 errors
  surfaced as-is, no optimistic update) always re-read real state.
  10s per-guild server cache (admin check runs before any cached
  payload is served).
- `GET /transcript/:token` — transcript page (token is the credential).

All dashboard functions enforce: strict query schema (unknown or
duplicated parameters are 400), strict body schema on writes (unknown
keys are 400; identity keys `guild_id`/`_actor_id`/`actor_id` are
discarded and replaced from query + session), request-size limits
(512KB body counted in bytes, declared oversize 413, URL >4KB 414),
Origin/Sec-Fetch-Site/Referer CSRF checks + JSON content type on
POSTs, per-endpoint rate limits with `Retry-After`, security headers
on every API response (CSP `default-src 'none'`, frame denial,
nosniff, no-referrer, COOP/CORP, HSTS), and generic errors with an
`error_id` (detail only in server logs, secrets redacted).

## Bot endpoints reached through the console proxy

Reads: `/api/config`, `/api/overview`, `/api/commands`,
`/api/features`, `/api/tickets`, `/api/transcripts`,
`/api/moderation`, `/api/logs`, `/api/analytics`, `/api/economy`,
`/api/giveaways`, `/api/suggestions`, `/api/roles` (includes
`autorole_role_ids`), `/api/leveling`, `/api/automations`,
`/api/plans`, `/api/music/state`, `/api/serverpage`,
`/api/security/incidents` (optional validated `status`, `page`,
`per_page`, `incident_id` params), `/api/profile` (required
validated `user_id` param; full profile fields, `null` for fields
the bot has not stored — the UI omits those), and console
sections `/api/console/{panic,antibetray,imageblock,warden,
containers,voicehubs,serverlog,backups}`. Leveling/economy/
analytics top rows carry enriched `username`/`display_name`/
`avatar_url`; giveaways carry `host_name` and enriched winners
(`entrants` may be `null`); music tracks carry an enriched
requester. Extra GET params are allowlisted per endpoint in the
proxy; anything else is a 400 and identity params are never
accepted from the browser.

Writes (allowlisted + schema-validated in `api/console-proxy.js`):
`/api/config/welcome`, `/api/config/antinuke`,
`/api/config/extraowners`, `/api/config/automod`,
`/api/config/autorole`, `/api/config/captcha`,
`/api/config/raidmode`, `/api/config/leveling`, `/api/plans`,
`/api/announce`, `/api/setup`, `/api/panel`,
`/api/commands/toggle`, `/api/features`, `/api/tickets/action`,
`/api/moderation/action`, `/api/embed/send`, `/api/welcome/test`,
`/api/music/control`, `/api/serverpage`,
`/api/security/incidents/transition` (`{incident_id, status}` with
status `acknowledged|contained|closed`; `guild_id`/`_actor_id`
injected server-side from the query + Discord session, client-sent
identity keys discarded), and the console sections above.

### Auto-role contract

`POST /api/config/autorole` accepts exactly one of:

- `{ "role_ids": ["<id>", ...] }` — replace the whole auto-role set
  (max 25; empty array clears it), or
- `{ "action": "add" | "remove", "role_id": "<id>" }` — adjust one.

Response: `{ guild_id, autorole_role_ids, role_ids }` — the set the
bot actually saved. The bot rejects roles it cannot safely grant;
nothing is saved in that case. Ambiguous bodies (bare `role_id`,
both forms, neither) are rejected with 400 by the proxy before the
bot is called.

## Configuration (env)

- `SESSION_SECRET` — **required, at least 32 random characters.**
  Missing/weak fails closed: startup logs a clear configuration
  error and session-backed endpoints return 500 (not a misleading
  401) until it is fixed. The value is never logged or sent out.
- `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` — OAuth app.
- `BOT_API_URL`, `DASHBOARD_TOKEN` — bot API origin + shared token.
- `BOT_OWNER_ID` — optional explicit bot-owner user id.
- Rate limiting: set `KV_REST_API_URL` + `KV_REST_API_TOKEN`
  (Vercel KV) or `UPSTASH_REDIS_REST_URL` +
  `UPSTASH_REDIS_REST_TOKEN` (Upstash Redis) for a **shared**
  fixed-window limit across all serverless instances.
  **Limitation:** with neither pair set — or if the KV store is
  unreachable — the limit falls back to a per-instance in-memory
  map, so the effective limit is roughly (limit × warm instance
  count). That is an abuse brake, not a hard quota.
