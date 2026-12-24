// GET  /api/guild-config?guild_id=<id>   — load one server's bot config
// POST /api/guild-config { guild_id, ...config } — save it
// The logged-in user must be an administrator (or have Manage Server) in
// that guild; this is verified against Discord on every request before
// proxying to the bot API at /api/guild/<id>/config.
"use strict";

const lib = require("./_lib");

// Only the fields the setup form sends are forwarded to the bot, each
// type/length checked. Unknown keys are dropped, not proxied.
function validateConfig(body) {
  const out = {};
  if (body.nickname !== undefined) {
    if (typeof body.nickname !== "string" || body.nickname.length > 32) return null;
    out.nickname = body.nickname;
  }
  if (body.avatar_url !== undefined) {
    if (typeof body.avatar_url !== "string" || body.avatar_url.length > 2048) return null;
    if (body.avatar_url) {
      let u;
      try { u = new URL(body.avatar_url); } catch (e) { return null; }
      if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    }
    out.avatar_url = body.avatar_url;
  }
  if (body.welcome_message !== undefined) {
    if (typeof body.welcome_message !== "string" || body.welcome_message.length > 4000) return null;
    out.welcome_message = body.welcome_message;
  }
  if (body.channels !== undefined) {
    if (!body.channels || typeof body.channels !== "object" || Array.isArray(body.channels)) return null;
    const entries = Object.entries(body.channels);
    if (entries.length > 32) return null;
    out.channels = {};
    for (const [k, v] of entries) {
      if (!/^[A-Za-z0-9_]{1,32}$/.test(k)) return null;
      if (v !== null && v !== "" && !lib.isSnowflake(String(v))) return null;
      out.channels[k] = v ? String(v) : null;
    }
  }
  if (body.features !== undefined) {
    if (!body.features || typeof body.features !== "object" || Array.isArray(body.features)) return null;
    const entries = Object.entries(body.features);
    if (entries.length > 64) return null;
    out.features = {};
    for (const [k, v] of entries) {
      if (!/^[A-Za-z0-9_]{1,48}$/.test(k) || typeof v !== "boolean") return null;
      out.features[k] = v;
    }
  }
  return Object.keys(out).length ? out : null;
}

module.exports = async (req, res) => {
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return lib.sendJson(res, 405, { error: "Method not allowed." });
  }
  const session = lib.getSession(req);
  if (!session) return lib.sendJson(res, 401, { error: "Please log in with Discord first." });

  const { origin } = lib.requestOrigin(req);
  const url = new URL(req.url, origin);
  let guildId = url.searchParams.get("guild_id") || "";
  let body = null;
  if (req.method === "POST") {
    body = await lib.readJsonBody(req);
    if (!body) return lib.sendJson(res, 400, { error: "Request body must be a valid JSON object." });
    if (!guildId) guildId = String(body.guild_id || "");
  }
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
    if (req.method === "GET") {
      const botRes = await lib.botFetch("/api/guild/" + guildId + "/config");
      return lib.proxyBotResponse(res, botRes);
    }
    if (req.method === "POST") {
      const payload = validateConfig(body);
      if (!payload) return lib.sendJson(res, 400, { error: "Invalid settings payload." });
      // Actor from the Discord session (never the browser body): the bot
      // enforces owner-only modules (e.g. the anti-nuke feature toggle)
      // against this id.
      payload._actor_id = String(session.uid);
      const botRes = await lib.botFetch("/api/guild/" + guildId + "/config", {
        method: "POST",
        body: payload
      });
      return lib.proxyBotResponse(res, botRes);
    }
  } catch (err) {
    console.error("guild-config proxy failed", err.message);
    return lib.sendJson(res, 502, { error: "Could not reach the bot API. Please try again shortly." });
  }
};
