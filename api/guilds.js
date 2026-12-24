// GET /api/guilds
// Servers the logged-in user can manage (ADMINISTRATOR or MANAGE_GUILD),
// annotated with whether the Petalnodes bot is present in each one.
// Response: [{ id, name, icon, member_count, bot_present }]
"use strict";

const lib = require("./_lib");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return lib.sendJson(res, 405, { error: "Method not allowed." });
  }
  const session = lib.getSession(req);
  if (!session) return lib.sendJson(res, 401, { error: "Please log in with Discord first." });

  let adminGuilds;
  try {
    adminGuilds = await lib.fetchAdminGuilds(session.at);
  } catch (err) {
    return lib.sendJson(res, err.status || 502, { error: err.message });
  }

  // Bot guilds, for the bot_present flag and real member counts.
  // If the bot API is unreachable the list still loads, with
  // bot_present=false everywhere; the setup form will surface the error.
  const botGuilds = new Map();
  try {
    const botRes = await lib.botFetch("/api/guilds");
    const rows = Array.isArray(botRes.data)
      ? botRes.data
      : (botRes.data && Array.isArray(botRes.data.guilds) ? botRes.data.guilds : []);
    rows.forEach((g) => { if (g && g.id) botGuilds.set(String(g.id), g); });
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
      bot_present: !!bot
    };
  });
  out.sort((a, b) => (b.bot_present - a.bot_present) || a.name.localeCompare(b.name));
  lib.sendJson(res, 200, out);
};
