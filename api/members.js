// Owner-only Member Backup endpoints.
// Every request must carry header X-Dashboard-Token matching the
// DASHBOARD_TOKEN environment variable (the same token the owner types
// into the hidden #control admin login). Nothing here is reachable with
// a normal Discord login session.
//
// GET  /api/members?action=count   -> bot GET  /api/members/count
// GET  /api/members?action=guilds  -> bot GET  /api/guilds (restore targets)
// POST /api/members { action: "restore", guild_id }
//                                  -> bot POST /api/members/restore
"use strict";

const crypto = require("crypto");
const lib = require("./_lib");

function tokenOk(req) {
  const expected = process.env.DASHBOARD_TOKEN || "";
  const given = req.headers["x-dashboard-token"] || "";
  if (!expected || !given) return false;
  const a = Buffer.from(String(given));
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = async (req, res) => {
  if (!tokenOk(req)) {
    return lib.sendJson(res, 401, { error: "Owner dashboard token required." });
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
