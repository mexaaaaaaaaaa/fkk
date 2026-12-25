// GET /api/guilds
// Servers the logged-in user can manage (ADMINISTRATOR or MANAGE_GUILD),
// annotated with whether the Petalnodes bot is present in each one.
// Response: { guilds: [{ id, name, icon, member_count, bot_present,
// owner }], bot_available } — bot_available=false means bot_present
// could not be verified, not that the bot is absent.
"use strict";

const lib = require("./_lib");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return lib.sendError(res, 405, "Method not allowed.");
  }
  if (!lib.guardRequestSize(req, res)) return;
  const { origin } = lib.requestOrigin(req);
  if (!lib.onlyQueryParams(new URL(req.url, origin), [])) {
    return lib.sendError(res, 400, "Unexpected query parameters.");
  }
  const session = await lib.requireSession(req, res);
  if (!session) return;
  if (!await lib.rateLimitOk(req, "guilds", 60, 60 * 1000, session.uid)) {
    return lib.tooMany(res, req);
  }

  let adminGuilds;
  try {
    adminGuilds = await lib.fetchAdminGuilds(session.at);
  } catch (err) {
    return lib.sendError(res, err.status || 502, err.message,
      "admin guilds load failed: " + err.message);
  }

  // Bot guilds, for the bot_present flag and real member counts.
  // If the bot API is unreachable the list still loads, but
  // bot_available=false tells the UI not to present bot_present=false
  // as fact ("bot not added" would be a guess).
  const botGuilds = new Map();
  let botAvailable = false;
  try {
    const botRes = await lib.botFetch("/api/guilds?_actor_id=" +
      encodeURIComponent(String(session.uid)));
    if (botRes.ok) {
      botAvailable = true;
      const rows = Array.isArray(botRes.data)
        ? botRes.data
        : (botRes.data && Array.isArray(botRes.data.guilds) ? botRes.data.guilds : []);
      rows.forEach((g) => { if (g && g.id) botGuilds.set(String(g.id), g); });
    } else {
      console.error("bot /api/guilds status", botRes.status);
    }
  } catch (err) {
    console.error("bot /api/guilds failed", err.message);
  }

  const out = adminGuilds.map((g) => {
    const bot = botGuilds.get(String(g.id));
    return {
      id: g.id,
      name: g.name,
      icon: g.icon || null,
      member_count: bot && bot.member_count !== undefined
        ? bot.member_count
        : (g.approximate_member_count !== undefined ? g.approximate_member_count : null),
      bot_present: !!bot,
      owner: !!g.owner
    };
  });
  out.sort((a, b) => (b.bot_present - a.bot_present) || a.name.localeCompare(b.name));
  lib.sendJson(res, 200, { guilds: out, bot_available: botAvailable });
};
