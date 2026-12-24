// Generic console proxy: Discord session + guild-admin check server-side,
// then call bot API with DASHBOARD_TOKEN env. Browser never sees token.
// Owner-only modules (anti-nuke settings, panic, Warden, extra owners) are
// enforced by the bot API against _actor_id, which is set here from the
// Discord session — the browser cannot forge it. A plain guild
// Administrator gets a 403 from the bot for those writes.
// GET/POST /api/console-proxy?path=/api/overview&guild_id=<id>
"use strict";
const lib = require("./_lib");

const GET_PATHS = new Set([
  "/api/config", "/api/overview", "/api/commands", "/api/features",
  "/api/tickets", "/api/transcripts", "/api/moderation", "/api/logs",
  "/api/analytics", "/api/economy", "/api/giveaways", "/api/suggestions",
  "/api/roles", "/api/leveling", "/api/automations", "/api/plans",
  "/api/music/state", "/api/serverpage"
]);
const POST_PATHS = new Set([
  "/api/config/welcome", "/api/config/antinuke", "/api/config/extraowners",
  "/api/config/automod",
  "/api/config/captcha", "/api/config/raidmode", "/api/config/autorole", "/api/config/leveling", "/api/plans",
  "/api/announce", "/api/setup", "/api/panel", "/api/commands/toggle",
  "/api/features", "/api/tickets/action", "/api/moderation/action",
  "/api/embed/send", "/api/welcome/test", "/api/music/control", "/api/serverpage"
]);
const CONSOLE_SECTIONS = new Set([
  "panic", "antibetray", "imageblock", "warden", "containers",
  "voicehubs", "serverlog", "backups"
]);

function allowedPath(method, path) {
  const m = /^\/api\/console\/([a-z]+)$/.exec(path);
  if (m) return CONSOLE_SECTIONS.has(m[1]);
  return method === "GET" ? GET_PATHS.has(path) : POST_PATHS.has(path);
}

async function isBotOwner(session) {
  const envOwner = process.env.BOT_OWNER_ID || "";
  if (envOwner) return String(session.uid) === String(envOwner);
  try {
    const botRes = await lib.botFetch("/api/guilds");
    const rows = botRes.data && Array.isArray(botRes.data.guilds) ? botRes.data.guilds : [];
    const home = rows.find((g) => g && g.is_home) || rows[0];
    return !!(home && home.owner_id && String(home.owner_id) === String(session.uid));
  } catch (e) { return false; }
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
  const path = url.searchParams.get("path") || "";
  const guildId = url.searchParams.get("guild_id") || "";
  if (!allowedPath(req.method, path)) {
    return lib.sendJson(res, 400, { error: "That console endpoint is not available." });
  }
  if (!lib.isSnowflake(guildId)) {
    return lib.sendJson(res, 400, { error: "Choose a server first." });
  }
  let isAdmin;
  try { isAdmin = await lib.assertGuildAdmin(session, guildId); }
  catch (err) { return lib.sendJson(res, err.status || 502, { error: err.message }); }
  if (!isAdmin) {
    return lib.sendJson(res, 403, { error: "You need Administrator or Manage Server permission in that server." });
  }
  try {
    if (req.method === "GET") {
      const botRes = await lib.botFetch(path + "?guild_id=" + encodeURIComponent(guildId) +
        "&_actor_id=" + encodeURIComponent(String(session.uid)));
      return lib.proxyBotResponse(res, botRes);
    }
    const body = await lib.readJsonBody(req);
    if (!body) return lib.sendJson(res, 400, { error: "Request body must be a valid JSON object." });
    body.guild_id = guildId;
    body._actor_id = String(session.uid);
    const botRes = await lib.botFetch(path, { method: "POST", body });
    return lib.proxyBotResponse(res, botRes);
  } catch (err) {
    console.error("console proxy failed", err.message);
    return lib.sendJson(res, 502, { error: "Could not reach the bot API. Please try again shortly." });
  }
};
module.exports.isBotOwner = isBotOwner;
module.exports.allowedPath = allowedPath;
