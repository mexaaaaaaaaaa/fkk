// GET /api/public?path=stats|commands
// The only two bot reads the public pages need, proxied server-side with
// a strict allowlist. This replaces the old public /botapi/* rewrite,
// which exposed the whole bot API (and its plain-HTTP origin) to anyone.
// The dashboard token, when configured, stays server-side; the response
// is the public stats / command list only.
//
// Responses are cached briefly (per-instance + CDN headers): the landing
// page polls stats every 30s per visitor, and that must not become one
// bot API call per visitor. Stats stay <=15s old, commands <=5min.
"use strict";

const lib = require("./_lib");

const PUBLIC_PATHS = {
  stats: { path: "/api/stats", ttlMs: 15 * 1000,
           cacheControl: "public, s-maxage=15, stale-while-revalidate=30" },
  commands: { path: "/api/commands", ttlMs: 5 * 60 * 1000,
              cacheControl: "public, s-maxage=300, stale-while-revalidate=600" }
};
const cache = new Map();    // name -> { exp, status, data }
const inflight = new Map(); // name -> Promise

// Part 2 endpoints folded in here: the Hobby plan caps a deployment
// at 12 serverless functions and this project is already at 12, so
// /api/health, /api/flags and /api/error-report rewrite to
// /api/public?path=health|flags|error-report (see vercel.json).
async function handleHealth(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const started = Date.now();
  let bot = { ok: false };
  try {
    const r = await lib.botFetch("/api/stats");
    bot = { ok: !!(r.ok && r.data && r.data.online),
            commands: r.data && r.data.commands,
            guilds: r.data && r.data.guilds };
  } catch (e) { bot = { ok: false, error: "bot api unreachable" }; }
  return lib.sendJson(res, bot.ok ? 200 : 503,
    { ok: bot.ok, dashboard: "ok", bot,
      checked_in_ms: Date.now() - started, version: "20261226part3" });
}
async function handleErrorReport(req, res) {
  if (!lib.guardRequestSize(req, res)) return;
  if (!await lib.rateLimitOk(req, "error-report", 30, 60 * 1000)) {
    return lib.tooMany(res, req);
  }
  const body = await lib.readJsonBody(req);
  if (!body || typeof body !== "object") {
    return lib.sendError(res, 400, "Invalid error report.");
  }
  const clean = (v, n) => String(v == null ? "" : v)
    .replace(/[\r\n\t]/g, " ").slice(0, n);
  const entry = { type: "client_error", error_id: lib.errorId(),
    kind: clean(body.kind, 40) || "error",
    message: clean(body.message, 300),
    page: clean(body.page, 120), version: clean(body.version, 40) };
  console.error("[client-error] " + JSON.stringify(entry));
  return lib.sendJson(res, 202, { ok: true, error_id: entry.error_id });
}

module.exports = async (req, res) => {
  const { origin: earlyOrigin } = lib.requestOrigin(req);
  const earlyUrl = new URL(req.url, earlyOrigin);
  const earlyPath = earlyUrl.searchParams.get("path") || "";
  if (earlyPath === "error-report") {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return lib.sendError(res, 405, "Method not allowed.");
    }
    return handleErrorReport(req, res);
  }
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return lib.sendError(res, 405, "Method not allowed.");
  }
  if (!lib.guardRequestSize(req, res)) return;
  if (!await lib.rateLimitOk(req, "public", 120, 60 * 1000)) return lib.tooMany(res, req);
  const { origin } = lib.requestOrigin(req);
  const url = new URL(req.url, origin);
  if (!lib.onlyQueryParams(url, ["path"])) {
    return lib.sendError(res, 400, "Unexpected query parameters.");
  }
  const name = url.searchParams.get("path") || "";
  if (name === "flags") {
    res.setHeader("Cache-Control",
      "public, s-maxage=60, stale-while-revalidate=300");
    return lib.sendJson(res, 200, { flags: lib.featureFlags() });
  }
  if (name === "health") return handleHealth(req, res);
  const target = PUBLIC_PATHS[name];
  if (!target) return lib.sendError(res, 400, "Unknown public endpoint.");

  const hit = cache.get(name);
  if (hit && Date.now() < hit.exp) {
    return lib.proxyBotResponse(res,
      { ok: true, status: hit.status, data: hit.data },
      { cacheControl: target.cacheControl });
  }
  try {
    if (!inflight.has(name)) {
      inflight.set(name, lib.botFetch(target.path)
        .finally(() => inflight.delete(name)));
    }
    const botRes = await inflight.get(name);
    if (botRes.ok && botRes.data && typeof botRes.data === "object" &&
        !botRes.data.error) {
      cache.set(name, {
        exp: Date.now() + target.ttlMs, storedAt: Date.now(),
        status: botRes.status, data: botRes.data
      });
    }
    // Stale-if-error: a bot outage serves the last real payload (still
    // labelled with its normal cache headers) instead of an error page
    // hero — but only within 10 minutes, never ancient numbers.
    if (!botRes.ok && hit && Date.now() - hit.storedAt < 10 * 60 * 1000) {
      res.setHeader("X-Petalnodes-Cache", "stale");
      return lib.proxyBotResponse(res,
        { ok: true, status: hit.status, data: hit.data },
        { cacheControl: target.cacheControl });
    }
    return lib.proxyBotResponse(res, botRes,
      { cacheControl: target.cacheControl });
  } catch (err) {
    if (hit && Date.now() - hit.storedAt < 10 * 60 * 1000) {
      res.setHeader("X-Petalnodes-Cache", "stale");
      return lib.proxyBotResponse(res,
        { ok: true, status: hit.status, data: hit.data },
        { cacheControl: target.cacheControl });
    }
    return lib.sendError(res, 502,
      "Could not reach the bot API. Please try again shortly.",
      "public proxy failed: " + err.message);
  }
};
