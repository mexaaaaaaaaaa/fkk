# Petalnodes Bot API

Base: bot HTTP API (BOT_API_PORT, default 8080). Dashboard reaches it through the
Vercel `/botapi` proxy rewrite. Every endpoint requires header
`X-Dashboard-Token: <DASHBOARD_TOKEN>` when DASHBOARD_TOKEN is set in bot .env.
Write endpoints return 403 when DASHBOARD_TOKEN is not set.

## Read endpoints
- GET /api/stats — online, guild, members, channels, roles, commands, open tickets
- GET /api/plans — plan rows from DB
- GET /api/config — welcome text, antinuke, automod, captcha, raidmode, plans, channels
- GET /api/overview — guild, uptime, latency, tickets, cases, command counter, features
- GET /api/commands — all commands auto-discovered (name, aliases, category, usage, enabled, executions)
- GET /api/features — feature states
- GET /api/tickets — ticket rows + open/closed/claimed counts
- GET /api/moderation — mod cases, warnings, appeals
- GET /api/logs — recent cases, mod history, joins, tickets
- GET /api/analytics — message totals, top chatters, voice seconds, command usage, economy total
- GET /api/economy — top balances, total coins, accounts
- GET /api/giveaways, /api/suggestions, /api/roles, /api/leveling, /api/automations

## Write endpoints
- POST /api/config/welcome {text}
- POST /api/config/antinuke {enabled, limit}
- POST /api/config/automod {enabled, antilink, antiinvite, badwords[]}
- POST /api/config/captcha {enabled}
- POST /api/config/raidmode {enabled}
- POST /api/plans {key, title, description, price}
- POST /api/announce {channel: announcements|updates, title, message}
- POST /api/setup {} — refresh all panels
- POST /api/panel {channel_id, title, description}
- POST /api/commands/toggle {name, enabled} — disabled commands are blocked in on_message (owner bypass)
- POST /api/features {key, enabled}
- POST /api/tickets/action {channel_id, action: close|claim}
- POST /api/moderation/action {action: ban|kick|timeout|unban, user_id, reason, duration}
- POST /api/embed/send {channel_id, title, description, color, footer, image, thumbnail, fields[]}
- POST /api/welcome/test {}
