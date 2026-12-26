// GET /api/health — dashboard + bot health check for uptime monitors.
// Real check: asks the bot API for stats with a short timeout and
// reports ok/degraded honestly. No secrets, no member data.
"use strict";
const lib = require("./_lib");
module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return lib.sendError(res, 405, "Method not allowed.");
  }
  res.setHeader("Cache-Control", "no-store");
  const started = Date.now();
  let bot = { ok: false };
  try {
    const r = await lib.botFetch("/api/stats");
    bot = { ok: !!(r.ok && r.data && r.data.online),
            commands: r.data && r.data.commands,
            guilds: r.data && r.data.guilds };
  } catch (e) {
    bot = { ok: false, error: "bot api unreachable" };
  }
  const body = { ok: bot.ok, dashboard: "ok", bot,
                 checked_in_ms: Date.now() - started,
                 version: "20261226part3" };
  return lib.sendJson(res, bot.ok ? 200 : 503, body);
};
