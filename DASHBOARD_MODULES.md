# Dashboard Modules

Public landing: plans, features, commands preview, live stats when API is reachable,
doodle-style footer. Admin login with dashboard token opens the Control Center.

Modules: Overview, Bot, Commands (search, category filter, per-command enable/disable),
Features (real toggles), Tickets (list, close, claim), Welcome (editor, preview, save, test),
Embeds (builder, live preview, send), Moderation (cases, ban/kick/timeout/unban),
Security (anti-nuke, captcha, raid mode), Automod (filters, bad words), Roles,
Leveling, Giveaways, Suggestions, Logs, Analytics, Economy, Automations
(custom commands, scheduled, social feeds, FAQ), Backups, AI, Settings
(plans editor, announce, panel, setup all).

## Honest limitations
- Authentication is a dashboard token, not Discord OAuth2. OAuth2 needs a Discord
  application client secret and redirect setup that only the owner can create.
- Feature toggles: automod, antinuke, captcha, raidmode, leveling and welcome are
  handler-gated in the bot. Economy, giveaways, suggestions, starboard, counting,
  social, AI/FAQ, custom commands, scheduled, tickets and moderation toggles persist
  state in the database but their handlers are not yet gated by the toggle.
- Backups module triggers panel setup; full server structure backup/restore runs
  through the Discord commands !serverbackup and !serverrestore.
- AI module shows FAQ entries; there is no external AI provider configured.
- Analytics uses only real database counters; command execution counting starts
  from this version, older executions are not recorded.
