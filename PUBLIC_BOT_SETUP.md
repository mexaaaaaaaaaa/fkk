# Petalnodes Public Bot Dashboard — Setup

The dashboard is now a public bot dashboard, not only an owner control
center:

- **Public landing** — hero with **Add to Discord** and **Login with
  Discord**, features, commands and live stats.
- **#servers** — after Discord login, server owners see the servers they
  manage, add the bot to servers that do not have it yet, and open a setup
  form per server (bot nickname, avatar URL, welcome message, channel
  pickers, feature toggles, auto-detect channels).
- **#verify?guild=<server id>** — member verification page. The verify
  button inside Discord should link here.
- **#control** — hidden owner admin (dashboard token), unchanged, plus a
  **Member Backup** section in the Backups module and a **Ticket
  transcripts** list in the Tickets module.
- **/transcript/<token>** — public page for one closed ticket's HTML
  transcript. The link is token-based: anyone who has the link can view
  that transcript, no login needed.

Architecture: the static site (index.html / style.css / app.js) plus Vercel
serverless functions in `api/`. The functions hold every secret; the
browser never receives the Discord client secret, the dashboard token, or
any user's Discord access token. The Discord token lives inside an
AES-256-GCM encrypted, HMAC-signed, httpOnly session cookie.

## Environment variables (Vercel project settings)

| Variable | What it is |
|---|---|
| `DISCORD_CLIENT_ID` | Discord application client ID (Developer Portal → your app → OAuth2). |
| `DISCORD_CLIENT_SECRET` | Discord application client secret. Server-side only. |
| `DASHBOARD_TOKEN` | Same token as `DASHBOARD_TOKEN` in the bot `.env`. Used by the functions to call the bot API, and to guard the owner-only member-backup endpoint. |
| `SESSION_SECRET` | Long random string used to encrypt and sign session cookies. Generate one, e.g. `openssl rand -hex 32`. Changing it logs everyone out. |
| `BOT_API_URL` | Bot HTTP API base URL. Default: `http://us1.rackyard.cloud:1189`. |

Set them for Production (and Preview if you test there), then redeploy.
Never put any of these values in the frontend code or in git.

## Discord Developer Portal setup

1. Open https://discord.com/developers/applications and select the
   Petalnodes bot application.
2. Go to **OAuth2 → General** and add **both** redirect URIs (add every
   domain the dashboard is served from):
   - `https://bot.petalnodes.cloud/api/auth/callback`
   - `https://<your-vercel-domain>.vercel.app/api/auth/callback`
   The callback builds the redirect URI from the request host, so each
   domain you use must be listed here exactly, or Discord will reject the
   login with "Invalid OAuth2 redirect_uri".
3. Copy the **Client ID** and **Client Secret** from the same page into
   the Vercel env vars above.

## OAuth scopes and why

Login requests three scopes, and Discord shows all of them on the consent
screen — nothing is hidden from the user:

- `identify` — read the user's Discord profile (id, username, avatar) so
  the dashboard can show who is logged in.
- `guilds` — read the list of servers the user is in, so the dashboard
  can show only servers where they have Administrator or Manage Server
  permission, and verify that permission again on every settings save.
- `guilds.join` — lets the bot add the user to a server. This powers
  verification and the member-backup restore: after a member verifies,
  the bot stores their tokens (server-side, in the bot database) so they
  can be re-added automatically if a server is ever lost and restored
  into a new one. Users can revoke this any time in Discord under
  Settings → Authorized Apps.

## Bot invite permissions

The **Add to Discord** button uses:

```
https://discord.com/oauth2/authorize?client_id=1566821386130030642&permissions=8&scope=bot%20applications.commands
```

`permissions=8` is Administrator, which the anti-nuke, moderation, ticket
and setup systems rely on (managing channels/roles, banning, etc.). If
you ever want a least-privilege invite instead, generate a new permission
integer in the Developer Portal (OAuth2 → URL Generator) and update the
link in `index.html` and `app.js` (`BOT_INVITE_URL`). The client id in
the link is the bot application id; this is a static page, so it is
written directly in those two places.

## How the flows work

**Server owner:** Add to Discord → pick server → Login with Discord →
`#servers` lists manageable servers → servers without the bot show an
"Add bot" button (pre-selected to that server); servers with the bot open
the setup form. Saving calls `POST /api/guild-config`, which re-verifies
admin permission against Discord before proxying to the bot API
`POST /api/guild/<id>/config`. **Auto-detect channels** calls
`POST /api/guild-setup`, proxied to `POST /api/guild/<id>/setup`.

**Member verification:** the bot's verify button links to
`https://bot.petalnodes.cloud/#verify?guild=<server id>&nonce=<one-time nonce>`. The page
explains the consent in plain English, then sends the member through
Discord OAuth. On callback the functions call the bot API
`POST /api/verify/complete {guild_id, user_id, nonce}` and
`POST /api/members/store {user_id, access_token, refresh_token,
expires_in, guild_id, nonce}` (the same one-time nonce in both,
per the bot's HARDENING.md contract; omitted only for older
nonce-less links) (with the `X-Dashboard-Token` header), then land
on `#verify-done`.

**Member backup (owner):** in `#control` → Backups → Member Backup you
see how many verified members are stored, pick a target server the bot
is in, and restore. The browser sends your dashboard token to
`/api/members`, which checks it against `DASHBOARD_TOKEN` before proxying
to the bot's `/api/members/count` and `/api/members/restore`. A normal
Discord login session cannot use this endpoint.

**Ticket transcripts:** when a ticket is closed, the bot saves its HTML
transcript and gives it a random token. The transcript is hosted on this
dashboard at `https://bot.petalnodes.cloud/transcript/<token>` (a
`vercel.json` rewrite sends that to the `api/transcript.js` function,
which validates the token format and fetches the ready-made HTML from
the bot API `GET /transcript/<token>` at `BOT_API_URL`, returning it
unchanged; an unknown or malformed token shows a clean 404 page).

The link is **public and token-based**: there is no login on that page,
so **anyone who has the link can view that transcript** — exactly like
an unlisted share link. Treat each link like a password for that ticket:
send it only to the people who should see the conversation (for example
the ticket owner and staff), and do not post transcript links in public
channels. The page is marked `noindex` and sends no referrer, so search
engines and external sites do not pick the token up, but that does not
make a shared link private again.

In `#control` → Tickets, the **Ticket transcripts** section lists the
saved transcripts (channel, server, date) from the bot API
`GET /api/transcripts`, loaded through the existing `/botapi` proxy with
your dashboard token header, so only the owner admin can see the list.
**View** opens `/transcript/<token>` in a new tab.

## Bot API endpoints this dashboard expects

- `GET /api/guilds` — `[{id, name, icon, member_count}]`
- `GET /api/guild/<id>/config` — current settings plus
  `channels_available: [{id, name}]` for the channel dropdowns
- `POST /api/guild/<id>/config` — `{nickname, avatar_url,
  welcome_message, channels: {welcome, rules, announcements, chat,
  commands, tickets, logs}, features: {...}}`
- `POST /api/guild/<id>/setup` — `{action: "auto_detect"}`
- `POST /api/verify/complete` — `{guild_id, user_id, nonce}`
- `POST /api/members/store` — `{user_id, access_token, refresh_token,
  expires_in, guild_id, nonce}`
- `GET /api/members/count` — `{count}`
- `POST /api/members/restore` — `{guild_id}`
- `GET /api/transcripts` — list for the owner Tickets module:
  `[{token, channel_name, guild_name, created_at}]` (the dashboard also
  accepts `channel`/`guild`/`closed_at` style field names)
- `GET /transcript/<token>` — the transcript HTML itself, served as-is
  by `api/transcript.js`; 404 when the token is unknown

All of them are called with header `X-Dashboard-Token: <DASHBOARD_TOKEN>`,
except `GET /transcript/<token>`: that one is public by design, because
the unguessable token in the link is the credential (see Ticket
transcripts above). Tokens must be URL-safe (`A-Z a-z 0-9 _ -`) and
16–128 characters long; the dashboard rejects anything else before it
ever reaches the bot.

## Notes and limitations

- Sessions last 7 days. There is no token refresh for the dashboard
  session itself; when the Discord access token expires, server lists
  will fail with a clear error and the user logs in again. (The bot
  stores refresh tokens for member restore separately.)
- If the bot API is unreachable, `#servers` still lists the user's
  servers but marks the bot as not added; opening setup shows the real
  error.
- The bot API is reached over plain HTTP at `BOT_API_URL` from the
  serverless functions (same as the existing `/botapi` rewrite). Putting
  the bot API behind HTTPS would be a worthwhile hardening step.
