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
  const session = await lib.requireSession(req, res);
  if (!session) return;
  if (req.method === "POST" && (!lib.csrfOk(req) || !lib.jsonContentTypeOk(req))) {
    return lib.sendError(res, 403, "Request blocked: it did not come from this site.");
  }
  if (!await lib.rateLimitOk(req, "members", 60, 60 * 1000, session.uid)) {
    return lib.tooMany(res, req);
  }
  if (!(await isBotOwner(session))) {
    return lib.sendError(res, 403, "Member backup is available to the bot owner only.");
  }
  const { origin } = lib.requestOrigin(req);
  const url = new URL(req.url, origin);

  try {
    if (req.method === "GET") {
      const action = url.searchParams.get("action") || "count";
      if (action === "count") {
        return lib.proxyBotResponse(res, await lib.botFetch(
          "/api/members/count?_actor_id=" + encodeURIComponent(String(session.uid))));
      }
      if (action === "guilds") {
        return lib.proxyBotResponse(res, await lib.botFetch(
          "/api/guilds?_actor_id=" + encodeURIComponent(String(session.uid))));
      }
      return lib.sendError(res, 400, "Unknown action.");
    }
    if (req.method === "POST") {
      const body = await lib.readJsonBody(req);
      if (!body) return lib.sendError(res, 400, "Request body must be a valid JSON object.");
      if (body.action === "restore") {
        const guildId = String(body.guild_id || "");
        if (!lib.isSnowflake(guildId)) {
          return lib.sendError(res, 400, "Choose a target server first.");
        }
        return lib.proxyBotResponse(res, await lib.botFetch("/api/members/restore", {
          method: "POST",
          body: { guild_id: guildId, _actor_id: String(session.uid) }
        }));
      }
      return lib.sendError(res, 400, "Unknown action.");
    }
    return lib.sendError(res, 405, "Method not allowed.");
  } catch (err) {
    return lib.sendError(res, 502,
      "Could not reach the bot API. Please try again shortly.",
      "members proxy failed: " + err.message);
  }
};
