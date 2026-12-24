// POST /api/guild-setup { guild_id, action? }
// Runs server setup on the bot (for example auto-detecting channels).
// Same admin verification as guild-config, then proxies to the bot API
// at /api/guild/<id>/setup.
"use strict";

const lib = require("./_lib");

module.exports = async (req, res) => {
  if (req.method !== "POST") return lib.sendJson(res, 405, { error: "Method not allowed." });
  const session = lib.getSession(req);
  if (!session) return lib.sendJson(res, 401, { error: "Please log in with Discord first." });

  const body = await lib.readJsonBody(req);
  if (!body) return lib.sendJson(res, 400, { error: "Request body must be a valid JSON object." });
  if (body.action !== undefined && body.action !== "auto_detect") {
    return lib.sendJson(res, 400, { error: "Unknown setup action." });
  }
  const guildId = String((body && body.guild_id) || "");
  if (!lib.isSnowflake(guildId)) {
    return lib.sendJson(res, 400, { error: "A valid guild_id is required." });
  }

  let isAdmin;
  try {
    isAdmin = await lib.assertGuildAdmin(session, guildId);
  } catch (err) {
    return lib.sendJson(res, err.status || 502, { error: err.message });
  }
  if (!isAdmin) {
    return lib.sendJson(res, 403, { error: "You need Administrator or Manage Server permission in that server." });
  }

  try {
    const payload = body.action ? { action: body.action } : {};
    const botRes = await lib.botFetch("/api/guild/" + guildId + "/setup", {
      method: "POST",
      body: payload
    });
    return lib.proxyBotResponse(res, botRes);
  } catch (err) {
    console.error("guild-setup proxy failed", err.message);
    return lib.sendJson(res, 502, { error: "Could not reach the bot API. Please try again shortly." });
  }
};
