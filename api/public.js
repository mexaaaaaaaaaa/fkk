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

module.exports = async (req, res) => {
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
