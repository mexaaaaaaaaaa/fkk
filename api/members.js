// Owner-only Member Backup endpoints.
// Discord session required; only the bot owner (BOT_OWNER_ID env, or the
// home guild owner reported by the bot API) may use these.
//
// GET  /api/members?action=count   -> bot GET  /api/members/count
// GET  /api/members?action=guilds  -> bot GET  /api/guilds (restore targets)
// POST /api/members { action: "restore", guild_id }
//                                  -> bot POST /api/members/restore
"use strict";

const lib = require("./_lib");
const { isBotOwner } = require("./console-proxy");

module.exports = async (req, res) => {
  const session = lib.getSession(req);
  if (!session) return lib.sendJson(res, 401, { error: "Please log in with Discord first." });
  if (!(await isBotOwner(session))) {
    return lib.sendJson(res, 403, { error: "Member backup is available to the bot owner only." });
  }
  const { origin } = lib.requestOrigin(req);
  const url = new URL(req.url, origin);

  try {
    if (req.method === "GET") {
      const action = url.searchParams.get("action") || "count";
      if (action === "count") {
        return lib.proxyBotResponse(res, await lib.botFetch("/api/members/count"));
      }
      if (action === "guilds") {
        return lib.proxyBotResponse(res, await lib.botFetch("/api/guilds"));
      }
      return lib.sendJson(res, 400, { error: "Unknown action." });
    }
    if (req.method === "POST") {
      const body = await lib.readJsonBody(req);
      if (!body) return lib.sendJson(res, 400, { error: "Request body must be a valid JSON object." });
      if (body.action === "restore") {
        const guildId = String(body.guild_id || "");
        if (!lib.isSnowflake(guildId)) {
          return lib.sendJson(res, 400, { error: "Choose a target server first." });
        }
        return lib.proxyBotResponse(res, await lib.botFetch("/api/members/restore", {
          method: "POST",
          body: { guild_id: guildId }
        }));
      }
      return lib.sendJson(res, 400, { error: "Unknown action." });
    }
    return lib.sendJson(res, 405, { error: "Method not allowed." });
  } catch (err) {
    console.error("members proxy failed", err.message);
    return lib.sendJson(res, 502, { error: "Could not reach the bot API. Please try again shortly." });
  }
};
