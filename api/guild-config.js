// GET  /api/guild-config?guild_id=<id>   — load one server's bot config
// POST /api/guild-config { guild_id, ...config } — save it
// The logged-in user must be an administrator (or have Manage Server) in
// that guild; this is verified against Discord on every request before
// proxying to the bot API at /api/guild/<id>/config.
"use strict";

const lib = require("./_lib");

// Only the fields the setup form sends are forwarded to the bot, each
// type/length checked. Unknown keys are dropped, not proxied.
const CONFIG_KEYS = new Set(["guild_id", "nickname", "avatar_url",
  "welcome_text", "welcome_message", "channels", "features"]);
function validateConfig(body) {
  for (const key of Object.keys(body)) {
    if (!CONFIG_KEYS.has(key)) return null;
  }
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
      // https only: the bot downloads this URL server-side.
      if (u.protocol !== "https:") return null;
    }
    out.avatar_url = body.avatar_url;
  }
  // The bot reads welcome_text; accept the legacy welcome_message name
  // from older clients but always forward welcome_text.
  const welcomeText = body.welcome_text !== undefined ? body.welcome_text : body.welcome_message;
  if (welcomeText !== undefined) {
    if (typeof welcomeText !== "string" || welcomeText.length > 2000) return null;
    out.welcome_text = welcomeText;
  }
  if (body.channels !== undefined) {
    if (!body.channels || typeof body.channels !== "object" || Array.isArray(body.channels)) return null;
    const entries = Object.entries(body.channels);
    if (entries.length > 32) return null;
    out.channels = {};
    for (const [k, v] of entries) {
      if (!/^[A-Za-z0-9_-]{1,32}$/.test(k)) return null;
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
    return lib.sendError(res, 405, "Method not allowed.");
  }
  const session = await lib.requireSession(req, res);
  if (!session) return;
  if (req.method === "POST" && (!lib.csrfOk(req) || !lib.jsonContentTypeOk(req))) {
    return lib.sendError(res, 403, "Request blocked: it did not come from this site.");
  }
  if (!lib.guardRequestSize(req, res)) return;
  if (!await lib.rateLimitOk(req, "guild-config", 120, 60 * 1000, session.uid)) {
    return lib.tooMany(res, req);
  }

  const { origin } = lib.requestOrigin(req);
  const url = new URL(req.url, origin);
  if (!lib.onlyQueryParams(url, ["guild_id"])) {
    return lib.sendError(res, 400, "Unexpected query parameters.");
  }
  let guildId = url.searchParams.get("guild_id") || "";
  let body = null;
  if (req.method === "POST") {
    body = await lib.readJsonBody(req);
    if (!body) return lib.sendError(res, 400, "Request body must be a valid JSON object.");
    // Query and body naming different guilds is ambiguous — reject it
    // instead of silently picking one.
    if (guildId && body.guild_id !== undefined &&
        String(body.guild_id) !== guildId) {
      return lib.sendError(res, 400, "guild_id does not match the request.");
    }
    if (!guildId) guildId = String(body.guild_id || "");
  }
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
    if (req.method === "GET") {
      const botRes = await lib.botFetch("/api/guild/" + guildId +
        "/config?_actor_id=" + encodeURIComponent(String(session.uid)));
      return lib.proxyBotResponse(res, botRes);
    }
    if (req.method === "POST") {
      const payload = validateConfig(body);
      if (!payload) return lib.sendError(res, 400, "Invalid settings payload.");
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
    return lib.sendError(res, 502,
      "Could not reach the bot API. Please try again shortly.",
      "guild-config proxy failed: " + err.message);
  }
};
