// POST /api/guild-setup { guild_id, action? }
// Runs server setup on the bot (for example auto-detecting channels).
// Same admin verification as guild-config, then proxies to the bot API
// at /api/guild/<id>/setup.
"use strict";

const lib = require("./_lib");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return lib.sendError(res, 405, "Method not allowed.");
  }
  const session = await lib.requireSession(req, res);
  if (!session) return;
  if (!lib.csrfOk(req) || !lib.jsonContentTypeOk(req)) {
    return lib.sendError(res, 403, "Request blocked: it did not come from this site.");
  }
  if (!lib.guardRequestSize(req, res)) return;
  if (!await lib.rateLimitOk(req, "guild-setup", 60, 60 * 1000, session.uid)) {
    return lib.tooMany(res, req);
  }

  const { origin } = lib.requestOrigin(req);
  if (!lib.onlyQueryParams(new URL(req.url, origin), [])) {
    return lib.sendError(res, 400, "Unexpected query parameters.");
  }
  const body = await lib.readJsonBody(req);
  if (!body) return lib.sendError(res, 400, "Request body must be a valid JSON object.");
  for (const key of Object.keys(body)) {
    if (key !== "guild_id" && key !== "action") {
      return lib.sendError(res, 400, "Unexpected field in request body.");
    }
  }
  if (body.action !== undefined && body.action !== "auto_detect") {
    return lib.sendError(res, 400, "Unknown setup action.");
  }
  const guildId = String((body && body.guild_id) || "");
  if (!lib.isSnowflake(guildId)) {
    return lib.sendError(res, 400, "A valid guild_id is required.");
  }

  let isAdmin;
  try {
    isAdmin = await lib.assertGuildAdmin(session, guildId);
  } catch (err) {
    return lib.sendError(res, err.status || 502, err.message,
      "guild admin check failed: " + err.message);
  }
  if (!isAdmin) {
    return lib.sendError(res, 403, "You need Administrator or Manage Server permission in that server.");
  }

  try {
    const payload = body.action ? { action: body.action } : {};
    payload.guild_id = guildId;
    payload._actor_id = String(session.uid);
    const botRes = await lib.botFetch("/api/guild/" + guildId + "/setup", {
      method: "POST",
      body: payload
    });
    return lib.proxyBotResponse(res, botRes);
  } catch (err) {
    return lib.sendError(res, 502,
      "Could not reach the bot API. Please try again shortly.",
      "guild-setup proxy failed: " + err.message);
  }
};
